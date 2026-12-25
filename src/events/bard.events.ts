/**
 * The gateway handlers.
 *
 * Each reads the guild's settings and hands the member to the applier. They carry no rules of their own — the
 * decisions are pure functions, so a handler that looks wrong is a wiring bug rather than a logic bug.
 */
import { vanityAxis, parseSettings } from '../station/settings.js';
import {
  FULL_SCOPE,
  PRESENCE_SCOPE,
  VOICE_SCOPE,
  managedRolesFor,
  type AxisScope,
} from '../station/reconcile.js';
import { statusAdvertisesServer } from '../services/role-reconciler.js';
import { readLiveState } from '../services/role-applier.js';

/** The runtime provides it; the module's `lib` is ES-only, so it is declared here rather than widening the build. */
declare const console: { log: (...args: unknown[]) => void };
import type { ActivityLike } from '../services/role-applier.js';
import { reconcileMember, type MemberLike } from '../services/role-applier.js';
import { configSurface } from '../station/writer.js';

async function reconcile(
  member: MemberLike | null | undefined,
  scope: AxisScope,
  activities?: readonly ActivityLike[],
  presenceStatus?: string,
): Promise<void> {
  if (member === null || member === undefined) return;
  const surface = configSurface();
  /**
   * UR-20261224-279 — SAY WHAT WAS DECIDED, BEFORE ANY EARLY RETURN.
   *
   * Every question about the vanity role reduces to "did BARD read the status, and did it match?", and no log
   * answered it. This line is placed FIRST on purpose: if it is absent, the handler did not run at all — one
   * fact, not three possibilities. `surface=none` means the config writer was unavailable, which is the other
   * silent early return.
   *
   * It prints the member's custom status, the one piece of user content needed to answer the question. Remove
   * this once the behaviour is settled.
   */
  console.log(
    `bard-vanity member=${member.id} guild=${member.guild.id} surface=${surface === undefined ? 'none' : 'ok'}`,
  );
  if (surface === undefined) return;
  const guildId = member.guild.id;
  let settings;
  try {
    settings = parseSettings(await surface.read(guildId));
  } catch {
    return; // an unreadable config is not a reason to touch a member's roles
  }
  console.log(
    `bard-vanity-decision member=${member.id} enabled=${String(vanityAxis(settings)?.enabled === true)} ` +
      `role=${vanityAxis(settings)?.roleId ?? 'none'} keywords=${JSON.stringify(settings.vanity.keywords)} ` +
      `status=${JSON.stringify(readLiveState(member, activities).customStatus)} ` +
      `match=${String(
        statusAdvertisesServer(
          readLiveState(member, activities, presenceStatus).customStatus,
          settings.vanity.keywords,
        ),
      )}`,
  );
  // NOT `managedRolesFor(...).size === 0`: that set is empty whenever removal is off, and this guard would
  // then skip the GRANT too. reconcileMember already no-ops on an empty delta.

  const outcome = await reconcileMember(member, settings, scope, activities, presenceStatus);
  // A refused role edit is an ERROR, not a quiet no-op. Thrown here so the host records it as
  // `module-event-error` with the reason — the original handled `Forbidden` by name, and this is the
  // equivalent: the member's role could not be granted and the log says why.
  if (outcome.failed && outcome.error !== undefined) {
    throw new Error(outcome.error);
  }
}

export interface ModuleEventHandler {
  readonly event: string;
  readonly once?: boolean;
  readonly sheddable?: boolean;
  readonly handle: (...args: readonly unknown[]) => Promise<void> | void;
}

/**
 * The member a payload carries.
 *
 * Discord does NOT hand every event a member. `presenceUpdate` gives two PRESENCES and `voiceStateUpdate` gives
 * two VOICE STATES; both carry the member one level down, as `.member`. Only `guildMemberUpdate` and
 * `guildMemberAdd` give a member directly.
 *
 * The first version of this looked for `roles` on the payload itself, which a presence and a voice state do not
 * have — so two of the four handlers silently did nothing, and no status role was ever assigned. The shape is
 * read here, in one place, because it is the difference between a bot that works and one that looks like it does.
 */
/**
 * THE ACTIVITIES THE EVENT CARRIED.
 *
 * `member.presence` is a cache lookup and can return the previous presence inside a presenceUpdate, so the
 * custom status read as empty and the vanity role was REMOVED rather than granted. The presence argument is
 * the payload; its own `activities` is the truth.
 */
const activitiesOf = (...candidates: readonly unknown[]): readonly ActivityLike[] | undefined => {
  for (const candidate of candidates) {
    if (candidate === null || typeof candidate !== 'object') continue;
    const activities = (candidate as { activities?: unknown }).activities;
    if (Array.isArray(activities)) return activities as readonly ActivityLike[];
  }
  return undefined;
};

/** The presence STATUS the event carried — online, idle, dnd or offline. */
const statusOf = (...candidates: readonly unknown[]): string | undefined => {
  for (const candidate of candidates) {
    if (candidate === null || typeof candidate !== 'object') continue;
    const status = (candidate as { status?: unknown }).status;
    if (typeof status === 'string') return status;
  }
  return undefined;
};

const memberOf = (...candidates: readonly unknown[]): MemberLike | undefined => {
  for (const candidate of candidates) {
    if (candidate === null || typeof candidate !== 'object') continue;
    const record = candidate as { member?: unknown; roles?: unknown; guild?: unknown };
    // A presence or a voice state carries the member one level down.
    const nested = record.member;
    if (nested !== null && nested !== undefined && typeof nested === 'object' && 'roles' in (nested as object)) {
      return nested as MemberLike;
    }
    // A member payload carries its roles directly.
    if ('roles' in record && 'guild' in record) return candidate as MemberLike;
  }
  return undefined;
};

export const bardEvents: readonly ModuleEventHandler[] = [
  {
    // The newest presence wins: `presenceUpdate` gives old and new, and the new is the truth.
    event: 'presenceUpdate',
    handle: async (...args) => {
      // A presence carries activities and a custom status. It carries NO voice state, so it may not
      // decide the voice role — doing that stripped the voice role from every member on every change.
      await reconcile(
        memberOf(args[1], args[0]),
        PRESENCE_SCOPE,
        activitiesOf(args[1], args[0]),
        statusOf(args[1], args[0]),
      );
    },
  },
  {
    event: 'voiceStateUpdate',
    handle: async (...args) => {
      // A voice state carries no activities, so it may not decide an activity role.
      await reconcile(memberOf(args[1], args[0]), VOICE_SCOPE);
    },
  },
  {
    event: 'guildMemberUpdate',
    handle: async (...args) => {
      await reconcile(memberOf(args[1], args[0]), FULL_SCOPE);
    },
  },
  {
    // A join must not be dropped: nothing else fires for this member until they change state, so a shed
    // join leaves them with no roles at all.
    event: 'guildMemberAdd',
    handle: async (...args) => {
      await reconcile(memberOf(args[0], args[1]), FULL_SCOPE);
    },
  },
];
