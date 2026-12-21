/**
 * The bridge between a guild's settings and the reconciler's rules.
 *
 * The reconciler is deliberately dumb: it knows a `RoleMapping` and a set of facts. This module turns the
 * panel's settings into that mapping, adds the two things the panel knows and the reconciler does not — the
 * per-game role and the vanity keyword — and returns one desired set.
 *
 * Keeping the conversion here means the reconciler keeps its own tests unchanged, and the settings shape can
 * grow without rewriting rules that are already proven.
 */
import { GAMES, gameFor } from './axes.js';
import type { BardSettings } from './settings.js';
import {
  desiredRoleIds,
  statusAdvertisesServer,
  type PresenceFacts,
  type RoleMapping,
} from '../services/role-reconciler.js';

/** A role applies only when the axis is both ENABLED and mapped; one without the other manages nothing. */
const roleOf = (settings: BardSettings, id: string): string | null => {
  const axis = settings.axes[id];
  if (axis === undefined || axis.enabled !== true || axis.roleId === undefined) return null;
  return axis.roleId;
};

const botRoleOf = (settings: BardSettings, id: string): string | null => {
  const axis = settings.botAxes[id];
  if (axis === undefined || axis.enabled !== true || axis.roleId === undefined) return null;
  return axis.roleId;
};

/** The settings, as the reconciler's vocabulary. */
export function toRoleMapping(settings: BardSettings): RoleMapping {
  return {
    // The reconciler's `gamingRoleId` is the "playing anything" role — the axis the panel calls
    // `playing`. Per-game roles are handled separately, by `desiredRolesFor`, because a member playing
    // Minecraft and a member playing Terraria hold the same playing role and different game roles.
    gamingRoleId: roleOf(settings, 'playing'),
    watchingRoleId: roleOf(settings, 'watching'),
    streamingRoleId: roleOf(settings, 'streaming'),
    listeningRoleId: roleOf(settings, 'listening'),
    humanVoiceRoleId: roleOf(settings, 'inVc'),
    botVoiceRoleId: botRoleOf(settings, 'inVc'),
    // A custom-status match is the VANITY role, handled below by keyword. There is no separate axis
    // for 'vibing' or 'chilling': they were two names for one behaviour and doubled the panel.
    statusMatchRoleId: null,
    statusKeywords: settings.vanity.keywords,
    manageBots: settings.botAxes['inVc']?.enabled === true,
  };
}

/** What the member is currently doing, as the reconciler's facts. */
export interface LiveState {
  readonly isBot: boolean;
  readonly inVoice: boolean;
  readonly playing: boolean;
  readonly watching: boolean;
  readonly streaming: boolean;
  readonly listening: boolean;
  readonly customStatus: string;
  /** The name of the activity they are playing, when there is one. */
  readonly activityName?: string;
}

export function toFacts(state: LiveState): PresenceFacts {
  return {
    isBot: state.isBot,
    inVoice: state.inVoice,
    playing: state.playing,
    watching: state.watching,
    streaming: state.streaming,
    listening: state.listening,
    customStatus: state.customStatus,
  };
}

/**
 * Every role this member should hold, right now.
 *
 * Three sources, one set: the axis rules, the per-game role for the activity they are running, and the
 * vanity role when their custom status advertises a keyword. A role that is configured but whose axis is
 * disabled contributes nothing — the panel's toggle is the switch, not the presence of a role id.
 */
export function desiredRolesFor(state: LiveState, settings: BardSettings): Set<string> {
  const desired = desiredRoleIds(toFacts(state), toRoleMapping(settings));

  if (state.activityName !== undefined) {
    const game = gameFor(state.activityName);
    if (game !== undefined) {
      const setting = settings.games[game.id];
      if (setting?.enabled === true && setting.roleId !== undefined) desired.add(setting.roleId);
    }
  }

  if (settings.vanity.enabled && settings.vanity.roleId !== undefined && !state.isBot) {
    if (statusAdvertisesServer(state.customStatus, settings.vanity.keywords)) {
      desired.add(settings.vanity.roleId);
    }
  }

  return desired;
}

/**
 * THE AXES AN EVENT CAN SPEAK FOR.
 *
 * This is the fix for the incident that stripped 80+ members' roles.
 *
 * `presenceUpdate` carries a member with NO voice state, and `voiceStateUpdate` carries one with NO
 * activities. Reconciling every axis on every event therefore computed `inVoice: false` from a presence
 * update and `playing: false` from a voice update — and removed the roles whose facts the event simply did
 * not carry. The member lost their voice role on every presence change and their activity role on every
 * voice change.
 *
 * An event may only decide the axes whose facts it actually carries. Everything else is left exactly as it
 * is: not added, not removed.
 */
export type AxisScope = ReadonlySet<string>;

/** Everything — a full sync, for a join or an explicit refresh. */
export const FULL_SCOPE: AxisScope = new Set(['*']);

/** What a presence update can decide: activities, custom status, and the per-game roles. */
export const PRESENCE_SCOPE: AxisScope = new Set([
  'playing', 'streaming', 'watching', 'listening', 'vibing', 'chilling', 'vanity', 'games',
]);

/** What a voice update can decide: the voice axis, for members and for bots. */
export const VOICE_SCOPE: AxisScope = new Set(['inVc', 'botInVc']);

export const axisIsLive = (setting: { enabled: boolean; roleId?: string } | undefined): boolean =>
  setting?.enabled === true && setting?.roleId !== undefined;

const inScope = (scope: AxisScope, id: string): boolean => scope.has('*') || scope.has(id);

/**
 * Every role BARD may touch — and only those, restricted to the axes this event can speak for.
 *
 * The scope is what stops an event from removing a role whose fact it did not carry.
 */
export function managedRolesFor(settings: BardSettings, scope: AxisScope = FULL_SCOPE): Set<string> {
  const managed = new Set<string>();
  for (const [id, setting] of Object.entries(settings.axes)) {
    if (setting.roleId !== undefined && inScope(scope, id)) managed.add(setting.roleId);
  }
  for (const [id, setting] of Object.entries(settings.botAxes)) {
    if (setting.roleId !== undefined && inScope(scope, `bot${id.charAt(0).toUpperCase()}${id.slice(1)}`)) {
      managed.add(setting.roleId);
    }
  }
  for (const setting of Object.values(settings.games)) {
    if (setting.roleId !== undefined && inScope(scope, 'games')) managed.add(setting.roleId);
  }
  // A vanity role with NO keywords is not configured — there is nothing to match against, so BARD must not
  // treat a member as failing the test and strip the role. An add that silently failed to persist left
  // exactly that state, and the audit log showed BARD removing the role instead of granting it.
  if (
    settings.vanity.roleId !== undefined &&
    settings.vanity.keywords.length > 0 &&
    inScope(scope, 'vanity')
  ) {
    managed.add(settings.vanity.roleId);
  }
  return managed;
}

/** Games the panel can render, re-exported so an event handler needs one import. */
export const SUPPORTED_GAMES = GAMES;
