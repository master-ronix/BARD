/**
 * The gateway handlers.
 *
 * Each reads the guild's settings and hands the member to the applier. They carry no rules of their own — the
 * decisions are pure functions, so a handler that looks wrong is a wiring bug rather than a logic bug.
 */
import { parseSettings } from '../station/settings.js';
import { managedRolesFor } from '../station/reconcile.js';
import { reconcileMember, type MemberLike } from '../services/role-applier.js';
import { configSurface } from '../station/writer.js';

async function reconcile(member: MemberLike | null | undefined): Promise<void> {
  if (member === null || member === undefined) return;
  const surface = configSurface();
  if (surface === undefined) return;
  const guildId = member.guild.id;
  let settings;
  try {
    settings = parseSettings(await surface.read(guildId));
  } catch {
    return; // an unreadable config is not a reason to touch a member's roles
  }
  if (managedRolesFor(settings).size === 0) return;
  await reconcileMember(member, settings);
}

export interface ModuleEventHandler {
  readonly event: string;
  readonly once?: boolean;
  readonly sheddable?: boolean;
  readonly handle: (...args: readonly unknown[]) => Promise<void> | void;
}

/** The member a payload carries, tolerating the several shapes Discord sends. */
const memberOf = (...candidates: readonly unknown[]): MemberLike | undefined => {
  for (const candidate of candidates) {
    if (candidate !== null && typeof candidate === 'object' && 'roles' in candidate && 'guild' in candidate) {
      return candidate as MemberLike;
    }
  }
  return undefined;
};

export const bardEvents: readonly ModuleEventHandler[] = [
  {
    // The newest presence wins: `presenceUpdate` gives old and new, and the new is the truth.
    event: 'presenceUpdate',
    sheddable: true,
    handle: async (...args) => {
      await reconcile(memberOf(args[1], args[0]));
    },
  },
  {
    event: 'voiceStateUpdate',
    sheddable: true,
    handle: async (...args) => {
      await reconcile(memberOf(args[1], args[0]));
    },
  },
  {
    event: 'guildMemberUpdate',
    sheddable: true,
    handle: async (...args) => {
      await reconcile(memberOf(args[1], args[0]));
    },
  },
  {
    // A join must not be dropped: nothing else fires for this member until they change state, so a shed
    // join leaves them with no roles at all.
    event: 'guildMemberAdd',
    handle: async (...args) => {
      await reconcile(memberOf(args[0], args[1]));
    },
  },
];
