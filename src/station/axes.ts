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
  /**
   * The name of BARD's OWN uploaded icon for this axis (`ui.icons`), resolved by the framework to a custom
   * emoji at render time. No unicode glyph is used anywhere in the interface.
   */
  readonly emojiName: string;
  readonly kind: AxisKind;
  /** True when the axis applies to bots as well as people. */
  readonly forBots: boolean;
}

export const AXES: readonly Axis[] = [
  { id: 'inVc', label: 'In voice', emojiName: 'bard_voice', kind: 'voice', forBots: false },
  { id: 'playing', label: 'Playing', emojiName: 'bard_playing', kind: 'activity', forBots: false },
  { id: 'streaming', label: 'Streaming', emojiName: 'bard_streaming', kind: 'activity', forBots: false },
  { id: 'watching', label: 'Watching', emojiName: 'bard_watching', kind: 'activity', forBots: false },
  { id: 'listening', label: 'Listening', emojiName: 'bard_listening', kind: 'activity', forBots: false },
  { id: 'vanity', label: 'Vanity', emojiName: 'bard_vanity', kind: 'vanity', forBots: false },
] as const;

/**
 * THE BOT AXES.
 *
 * A bot has one state BARD cares about: whether it is in a call. The old catalogue mirrored the human axes
 * for bots — voice and playing — which put a second "In voice" and a second "Playing" in the panel and two
 * duplicated fields in `/station` for a distinction nobody has.
 */
export const BOT_AXES: readonly Axis[] = [
  { id: 'inVc', label: 'Bot in call', emojiName: 'bard_botcall', kind: 'voice', forBots: true },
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
  readonly emojiName: string;
  /** Every activity name that means this game. */
  readonly matches: readonly string[];
}

export const GAMES: readonly Game[] = [
  { id: 'minecraft', label: 'Minecraft', emojiName: 'bard_minecraft', matches: ['minecraft'] },
] as const;

export function gameFor(activityName: string): Game | undefined {
  const needle = activityName.trim().toLowerCase();
  if (needle === '') return undefined;
  return GAMES.find((g) => g.matches.some((m) => needle === m || needle.includes(m)));
}

/** The two statuses the original bot matched by name, kept as data rather than as a matcher. */
export const STATUS_AXES = new Set(['vibing', 'chilling']);
