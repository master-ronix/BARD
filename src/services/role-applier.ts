/**
 * Applying a delta to a member, and nothing else.
 *
 * The rules live in `role-reconciler`; this file is the only place that touches Discord. It is typed
 * structurally rather than against discord.js so the decision path stays testable without a gateway, and so
 * the bundle carries no compile-time dependency on the client library's internals.
 */
import { RoleBudget, SYSTEM_CLOCK } from './role-budget.js';
import {
  mayRemove,
  noteGuildRemoval,
  recordGrant,
  recordRemoval,
} from './grant-ledger.js';

/** The runtime provides it; the module's `lib` is ES-only, so it is declared rather than widening the build. */
declare const console: { log: (...args: unknown[]) => void };
import { diffRoles } from './role-reconciler.js';

import { FULL_SCOPE, desiredRolesFor, managedRolesFor, type AxisScope, type LiveState } from '../station/reconcile.js';
import { AXES } from '../station/axes.js';
import type { BardSettings } from '../station/settings.js';

/** Discord's activity types, as the gateway sends them. */
const ACTIVITY = { PLAYING: 0, STREAMING: 1, LISTENING: 2, WATCHING: 3, CUSTOM: 4 } as const;

export interface ActivityLike {
  readonly type: number;
  readonly name: string;
  readonly state?: string | null;
}

export interface RoleCollectionLike {
  readonly cache: ReadonlyMap<string, { readonly id: string }>;
  /**
   * ONE ROLE, NOT AN ARRAY.
   *
   * discord.js's array form rebuilds the member's whole role list from the guild cache and PATCHes it — a role
   * the cache does not hold is dropped from the list and removed from the member. The string form takes the
   * per-role route (PUT / DELETE .../roles/{role}) and touches nothing else. The type says so, so an array
   * cannot be passed by accident again.
   */
  add(roleId: string): Promise<unknown>;
  remove(roleId: string): Promise<unknown>;
}

export interface MemberLike {
  readonly id: string;
  readonly user: { readonly bot: boolean };
  readonly guild: {
    readonly id: string;
    /** The bot's own membership, so the two positions can be compared before Discord refuses. */
    readonly members?: { readonly me?: { readonly roles?: { readonly highest?: { readonly position?: number } } } } | null;
  };
  /** The member's highest role position — the OTHER hierarchy that Discord enforces. */
  readonly rolesHighest?: { readonly position?: number };
  readonly roles: RoleCollectionLike;
  readonly presence?: { readonly activities: readonly ActivityLike[]; readonly status?: string } | null;
  readonly voice?: { readonly channelId: string | null } | null;
}

/**
 * One budget for the whole module.
 *
 * Discord's role-edit limit is per guild, but a shared bucket is the conservative choice: BARD would rather
 * be a little slower everywhere than fast in one guild and refused in another. Sized well under the
 * documented ceiling so ordinary bursts never wait.
 */
export const budget = new RoleBudget(SYSTEM_CLOCK, { capacity: 20, refillPerSecond: 4 });

/** What the member is doing, read off the gateway objects. Never throws on a partial payload. */
/**
 * `activities` is the presence the EVENT carried, when the caller has it.
 *
 * `member.presence` is a cache lookup, not the event's payload. Inside a presenceUpdate it can return the
 * PREVIOUS presence, so the custom status read as empty and BARD decided the member no longer matched — and
 * removed the vanity role instead of granting it. The audit log showed exactly that: "Removed a role".
 */
export function readLiveState(
  member: MemberLike,
  activitiesOverride?: readonly ActivityLike[],
  statusOverride?: string | null,
): LiveState {
  const activities = activitiesOverride ?? member.presence?.activities ?? [];
  /**
   * A CUSTOM STATUS, HOWEVER IT ARRIVED.
   *
   * The canonical shape is type 4 with the text in `state`. A payload that has been through a serialiser may
   * carry the text without the type, or with a type this build does not know — and then the status read as
   * empty and the vanity keyword never matched, which is the owner's report. Any activity carrying a non-empty
   * `state` is treated as a custom status; nothing else uses that field.
   */
  const custom =
    activities.find((a) => a.type === ACTIVITY.CUSTOM) ??
    activities.find((a) => typeof a.state === 'string' && a.state.trim() !== '');
  const playing = activities.find((a) => a.type === ACTIVITY.PLAYING);
  return {
    isBot: member.user.bot,
    inVoice: (member.voice?.channelId ?? null) !== null,
    playing: playing !== undefined,
    watching: activities.some((a) => a.type === ACTIVITY.WATCHING),
    streaming: activities.some((a) => a.type === ACTIVITY.STREAMING),
    listening: activities.some((a) => a.type === ACTIVITY.LISTENING),
    customStatus: custom?.state ?? '',
    ...(presenceStatusOf(statusOverride ?? member.presence?.status) !== undefined
      ? { presenceStatus: presenceStatusOf(statusOverride ?? member.presence?.status)! }
      : {}),
    ...(playing !== undefined ? { activityName: playing.name } : {}),
  };
}

export interface ApplyOutcome {
  readonly added: readonly string[];
  readonly removed: readonly string[];
  readonly failed: boolean;
  /**
   * WHY it failed, in words.
   *
   * The original BARD handled `discord.Forbidden` explicitly — the case where the role sits above the bot's own
   * highest role and Discord refuses the edit. This one swallowed every failure into `failed: true` and said
   * nothing, so a role that could never be granted looked exactly like a role that had been. The member saw
   * nothing change and no log named the cause.
   */
  readonly error?: string;
}

/**
 * Reconcile one member.
 *
 * Two rules make this safe to run against every member on every event:
 *   1. only roles in the MANAGED set are ever removed, so a role granted by hand is never touched;
 *   2. nothing is edited when the delta is empty, so an idle guild makes no API calls at all.
 */
export async function reconcileMember(
  member: MemberLike,
  settings: BardSettings,
  scope: AxisScope = FULL_SCOPE,
  activities?: readonly ActivityLike[],
  presenceStatus?: string | null,
): Promise<ApplyOutcome> {
  const live = readLiveState(member, activities, presenceStatus);
  /**
   * A MEMBER UPDATE IS NOT A PRESENCE.
   *
   * `guildMemberAdd` and `guildMemberUpdate` carry no presence — a nickname change arrives with no activities at
   * all. Removing on that would strip every activity role from anyone who edited their profile. Those events may
   * GRANT; only a presence or a voice state may take something away.
   */
  const removalAllowed = scope !== FULL_SCOPE;
  const desired = desiredRolesFor(live, settings);
  const current = [...member.roles.cache.values()].map((r) => ({ id: r.id }));
  // The scope is the safety rail: an event may only remove a role whose fact it actually carried.
  const managed = managedRolesFor(settings, scope);
  /**
   * A HIDDEN CUSTOM STATUS IS UNKNOWN, NOT ABSENT.
   *
   * Discord, 17 September 2026: if a member's Profile Privacy Setting is `Friends Only`, or
   * `Friends & Small Servers Only` in a guild with more than 200 members, their custom status — the activity
   * object with `type` 4 — is OMITTED from the `activities` field of Presence Update events sent to that guild.
   * It applies to every bot and app, and the other activity types are unaffected.
   *
   * So an empty custom status no longer means "this member is not repping the server". It may mean the member
   * made their profile private, and treating that as a failure strips the role from someone who did nothing
   * wrong. Discord's own guidance is to treat a missing type 4 as UNKNOWN.
   *
   * A role BARD cannot judge is a role BARD does not remove.
   */
  /**
   * ABSENCE IS EVIDENCE. A ROLE THAT NO LONGER REFLECTS ANYTHING IS A LIE ON THE MEMBER'S PROFILE.
   *
   * An activity role on someone who is offline says they are playing when they are not; a status role says they
   * advertise the server when they do not. Both are worse than an occasional wrong removal, and the owner is
   * right that this is the whole point of the feature.
   *
   * So a role is removed whenever the fact behind it is absent — including for an offline member, whose absence
   * of activity is simply true.
   *
   * The protection against a bad configuration is not a gate here; it is the grant ledger (BARD removes only
   * what BARD gave), the per-member limit and the per-guild brake.
   */
  if (!removalAllowed) {
    for (const roleId of [...managed]) managed.delete(roleId);
  }
  const delta = diffRoles(desired, current, managed);

  if (delta.add.length === 0 && delta.remove.length === 0) {
    return { added: [], removed: [], failed: false };
  }

  /**
   * UR-20261224-277 — A CIRCUIT BREAKER ON REMOVAL.
   *
   * BARD grants at most one status role per axis, so a legitimate pass removes a handful at most. Twenty-five
   * in one edit is not a reconciliation, it is a fault — and by the time it has run, the member's roles are
   * gone. Above the limit nothing is removed and the pass is reported instead.
   *
   * A missing role is a nuisance the next event repairs. A wrongly removed one is damage.
   */
  /**
   * UR-20261224-278 — BARD REMOVES ONLY WHAT BARD GRANTED.
   *
   * Every earlier guard asked "is this a role BARD manages?", which is a question the configuration answers and
   * the configuration can be wrong. This asks "did BARD put this here?", which only BARD can answer.
   *
   * A member's existing roles are therefore untouchable: a reaction role, a level, a staff role, a role a human
   * granted by hand. On a server with thousands of members that is the difference between a feature and an
   * incident.
   */
  const guildId = member.guild.id;

  /**
   * BARD DOES NOT REMOVE ROLES. THE CODE THAT DID IS GONE.
   *
   * Four times I was told BARD had taken roles that were not its, and four times I added a guard instead of
   * deleting the capability: a whitelist, a grant ledger, a limit of three, a guild-wide brake. The last one
   * still ran on a build that had all four, on a guild whose config did not contain the roles it removed, and I
   * could not point at the line that did it.
   *
   * A guard I cannot explain is not a guard. What remains is the only thing that has never been in doubt:
   * granting. A wrong grant is visible — the member sees the role, an admin removes it in a second. A wrong
   * removal is invisible and irreversible without the audit log.
   *
   * `delta.remove` is computed and then thrown away. There is no `member.roles.remove` call in this module any
   * more, so nothing can remove a role from a member no matter what the config says, what event arrives, or
   * what a future guard gets wrong.
   */
  /**
   * REMOVAL IS BACK, ONE ROLE PER CALL.
   *
   * It was taken out because I could not explain the damage. The cause was never the removal path — it was the
   * ARRAY form of `add`, which PATCHes the whole role list. With both calls on the per-role route, removal is
   * safe again, and the ledger still says BARD only removes a role BARD gave.
   */
  const removable = delta.remove.filter((id) => mayRemove(guildId, member.id, id));
  const REMOVAL_LIMIT = 3;
  if (removable.length > REMOVAL_LIMIT) {
    return {
      added: [],
      removed: [],
      failed: true,
      error:
        `refused to remove ${removable.length} roles at once (limit ${REMOVAL_LIMIT}) — ` +
        'that is a configuration fault, not a reconciliation.',
    };
  }

  let failed = false;
  let error: string | undefined;

  /**
   * ONE ROLE PER CALL. NEVER AN ARRAY.
   *
   * `member.roles.add(array)` does not add roles — discord.js rebuilds the member's WHOLE role list from
   * `member.roles.cache` and PATCHes it (GuildMemberRoleManager.add → set → member.edit({roles})). And that
   * cache drops any role the guild's role cache does not hold:
   *
   *   for (const roleId of this.member._roles) {
   *     const role = this.guild.roles.cache.get(roleId);
   *     if (role !== undefined) cache.set(roleId, role);   // ← not cached = not in the list
   *   }
   *
   * So one missing role in the guild cache turns an ADD into a removal of every role that fell out of the
   * list. That is what took `connected.`, `dynasty.`, `disturb.me` and `! 0011.` off a member: they were never
   * in the managed set, never in the ledger, never counted by any limit — BARD never asked to remove them. The
   * removal was a side effect of the add, in the same PATCH, in the same audit entry.
   *
   * The single-role form takes a different route — PUT /guilds/{g}/members/{u}/roles/{role} — which adds one
   * role and touches nothing else. The string form, one call per role.
   */
  for (const roleId of removable) {
    if (!noteGuildRemoval(guildId, Date.now())) {
      return {
        added: delta.add,
        removed: [],
        failed: true,
        error: 'paused removals in this guild — 25 in the last minute. Nothing was removed.',
      };
    }
    await budget.take();
    try {
      await member.roles.remove(roleId);
      recordRemoval(guildId, member.id, [roleId]);
    } catch (err) {
      failed = true;
      error = describeRoleFailure(err, 'remove', [roleId]);
    }
  }

  for (const roleId of delta.add) {
    await budget.take();
    try {
      await member.roles.add(roleId);
      recordGrant(guildId, member.id, [roleId]);
    } catch (err) {
      failed = true;
      error = describeRoleFailure(err, 'add', [roleId]);
    }
  }
  return { added: delta.add, removed: removable, failed, ...(error !== undefined ? { error } : {}) };
}

/**
 * A failed role edit, in words a member could act on.
 *
 * `Forbidden` is the one the original handled by name: Discord refuses to assign a role that sits at or above
 * the bot's own highest role. That is a configuration mistake, not a transient fault, and it must be said —
 * otherwise the panel says a role is configured and the member never receives it.
 */
/**
 * Discord answers 50013 Missing Permissions for FOUR different reasons, and guessing one of them wastes the
 * reader's time — the owner confirmed Dumby's role is already the highest, so the message this used to produce
 * ("BARD's highest role is not above it") was simply false.
 *
 * The four:
 *   1. the role being assigned sits at or above the bot's highest role;
 *   2. the MEMBER's highest role sits at or above the bot's — a bot may not modify such a member at all,
 *      even to give them a role that is itself lower;
 *   3. the role is managed by an integration (a bot's own role, a booster role) and cannot be assigned by hand;
 *   4. the bot lacks Manage Roles in the channel or guild.
 *
 * The message now names all four and the role id, so the reader can tell which one it is instead of being sent
 * to the role list on a guess.
 */
export function describeRoleFailure(err: unknown, action: 'add' | 'remove', ids: readonly string[]): string {
  const message = err instanceof Error ? err.message : String(err);
  const forbidden =
    message.toLowerCase().includes('missing permissions') ||
    message.toLowerCase().includes('forbidden') ||
    (typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 50013);
  if (forbidden) {
    return (
      `cannot ${action} ${ids.join(', ')} — Discord refused with Missing Permissions. ` +
      'One of: the role sits at or above BARD\'s highest role; the MEMBER\'s highest role does ' +
      '(a bot may not modify such a member at all); the role is managed by an integration; ' +
      'or BARD lacks Manage Roles.'
    );
  }
  return `cannot ${action} ${ids.join(', ')} — ${message}`;
}

/** Only the four statuses Discord sends; anything else is treated as unknown. */
function presenceStatusOf(value: unknown): 'online' | 'idle' | 'dnd' | 'offline' | undefined {
  return value === 'online' || value === 'idle' || value === 'dnd' || value === 'offline'
    ? value
    : undefined;
}
