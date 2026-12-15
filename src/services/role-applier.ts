/**
 * Applying a delta to a member, and nothing else.
 *
 * The rules live in `role-reconciler`; this file is the only place that touches Discord. It is typed
 * structurally rather than against discord.js so the decision path stays testable without a gateway, and so
 * the bundle carries no compile-time dependency on the client library's internals.
 */
import { RoleBudget, SYSTEM_CLOCK } from './role-budget.js';
import { diffRoles } from './role-reconciler.js';
import { FULL_SCOPE, desiredRolesFor, managedRolesFor, type AxisScope, type LiveState } from '../station/reconcile.js';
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
  add(ids: readonly string[]): Promise<unknown>;
  remove(ids: readonly string[]): Promise<unknown>;
}

export interface MemberLike {
  readonly id: string;
  readonly user: { readonly bot: boolean };
  readonly guild: { readonly id: string };
  readonly roles: RoleCollectionLike;
  readonly presence?: { readonly activities: readonly ActivityLike[] } | null;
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
export function readLiveState(member: MemberLike): LiveState {
  const activities = member.presence?.activities ?? [];
  const custom = activities.find((a) => a.type === ACTIVITY.CUSTOM);
  const playing = activities.find((a) => a.type === ACTIVITY.PLAYING);
  return {
    isBot: member.user.bot,
    inVoice: (member.voice?.channelId ?? null) !== null,
    playing: playing !== undefined,
    watching: activities.some((a) => a.type === ACTIVITY.WATCHING),
    streaming: activities.some((a) => a.type === ACTIVITY.STREAMING),
    listening: activities.some((a) => a.type === ACTIVITY.LISTENING),
    customStatus: custom?.state ?? '',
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
): Promise<ApplyOutcome> {
  const desired = desiredRolesFor(readLiveState(member), settings);
  const current = [...member.roles.cache.values()].map((r) => ({ id: r.id }));
  // The scope is the safety rail: an event may only remove a role whose fact it actually carried.
  const delta = diffRoles(desired, current, managedRolesFor(settings, scope));

  if (delta.add.length === 0 && delta.remove.length === 0) {
    return { added: [], removed: [], failed: false };
  }

  let failed = false;
  let error: string | undefined;
  if (delta.remove.length > 0) {
    await budget.take();
    try {
      await member.roles.remove(delta.remove);
    } catch (err) {
      failed = true;
      error = describeRoleFailure(err, 'remove', delta.remove);
    }
  }
  if (delta.add.length > 0) {
    await budget.take();
    try {
      await member.roles.add(delta.add);
    } catch (err) {
      failed = true;
      error = describeRoleFailure(err, 'add', delta.add);
    }
  }
  return { added: delta.add, removed: delta.remove, failed, ...(error !== undefined ? { error } : {}) };
}

/**
 * A failed role edit, in words a member could act on.
 *
 * `Forbidden` is the one the original handled by name: Discord refuses to assign a role that sits at or above
 * the bot's own highest role. That is a configuration mistake, not a transient fault, and it must be said —
 * otherwise the panel says a role is configured and the member never receives it.
 */
export function describeRoleFailure(err: unknown, action: 'add' | 'remove', ids: readonly string[]): string {
  const message = err instanceof Error ? err.message : String(err);
  const forbidden =
    message.toLowerCase().includes('missing permissions') ||
    message.toLowerCase().includes('forbidden') ||
    (typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 50013);
  if (forbidden) {
    return (
      `cannot ${action} ${ids.join(', ')} — BARD's highest role is not above it. ` +
      'Move BARD\'s role higher in the role list, or choose a role below it.'
    );
  }
  return `cannot ${action} ${ids.join(', ')} — ${message}`;
}
