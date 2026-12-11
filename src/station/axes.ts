/**
 * The axis catalogue — one source of truth for what BARD can mirror.
 *
 * Every surface reads this: the `/station` panel, the slash options, the reconciler, the handler table. A
 * second list anywhere is a list that can disagree, so there is exactly one.
 */

export type AxisKind = 'voice' | 'activity' | 'status' | 'vanity' | 'game';

export interface Axis {
  /** The config key AND the customId segment. Stable: changing it orphans a guild's settings. */
  readonly id: string;
  readonly label: string;
  /** A unicode emoji, so the panel needs no uploaded artwork to render. */
  readonly emoji: string;
  readonly kind: AxisKind;
  /** True when the axis applies to bots as well as people. */
  readonly forBots: boolean;
}

export const AXES: readonly Axis[] = [
  { id: 'inVc', label: 'In voice', emoji: '🔊', kind: 'voice', forBots: true },
  { id: 'playing', label: 'Playing', emoji: '🎮', kind: 'activity', forBots: true },
  { id: 'streaming', label: 'Streaming', emoji: '📡', kind: 'activity', forBots: false },
  { id: 'watching', label: 'Watching', emoji: '📺', kind: 'activity', forBots: false },
  { id: 'listening', label: 'Listening', emoji: '🎧', kind: 'activity', forBots: false },
  { id: 'gaming', label: 'Gaming', emoji: '🕹️', kind: 'game', forBots: false },
  { id: 'vibing', label: 'Vibing', emoji: '✨', kind: 'status', forBots: false },
  { id: 'chilling', label: 'Chilling', emoji: '🌙', kind: 'status', forBots: false },
  { id: 'vanity', label: 'Vanity', emoji: '🏷️', kind: 'vanity', forBots: false },
] as const;

export function axisById(id: string): Axis | undefined {
  return AXES.find((a) => a.id === id);
}

/** The axes that carry their own role, configured from `/station`'s optional fields. */
export const ROLE_AXES: readonly Axis[] = AXES.filter((a) => a.kind !== 'game');

/**
 * Games BARD can detect, and the ones it will grow into.
 *
 * Detection is by activity name, matched case-insensitively against the Discord application name the
 * member is running. `minecraft` is the one that exists today; the list is the catalogue the `/gaming`
 * panel renders, so adding a game is adding a row here and nothing else.
 */
export interface Game {
  readonly id: string;
  readonly label: string;
  readonly emoji: string;
  /** Every activity name that means this game. */
  readonly matches: readonly string[];
}

export const GAMES: readonly Game[] = [
  { id: 'minecraft', label: 'Minecraft', emoji: '⛏️', matches: ['minecraft'] },
] as const;

export function gameFor(activityName: string): Game | undefined {
  const needle = activityName.trim().toLowerCase();
  if (needle === '') return undefined;
  return GAMES.find((g) => g.matches.some((m) => needle === m || needle.includes(m)));
}

/** The two statuses the original bot matched by name, kept as data rather than as a matcher. */
export const STATUS_AXES = new Set(['vibing', 'chilling']);
