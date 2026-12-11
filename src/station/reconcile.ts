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
    statusMatchRoleId: roleOf(settings, 'vibing') ?? roleOf(settings, 'chilling'),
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

/** Every role BARD may ever touch in this guild — the only set it is allowed to REMOVE. */
export function managedRolesFor(settings: BardSettings): Set<string> {
  const managed = new Set<string>();
  for (const bucket of [settings.axes, settings.botAxes, settings.games]) {
    for (const setting of Object.values(bucket)) {
      if (setting.roleId !== undefined) managed.add(setting.roleId);
    }
  }
  if (settings.vanity.roleId !== undefined) managed.add(settings.vanity.roleId);
  return managed;
}

/** Games the panel can render, re-exported so an event handler needs one import. */
export const SUPPORTED_GAMES = GAMES;
