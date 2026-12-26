/**
 * A guild's BARD settings, and the merge rules that keep them coherent.
 *
 * Shape is deliberately flat-ish and fully optional: a guild that has configured nothing has `{}`, and every
 * reader applies its own default. That is what lets the module ship without a migration.
 */
export interface AxisSetting {
  readonly enabled: boolean;
  readonly roleId?: string;
}

export interface VanitySetting {
  readonly enabled: boolean;
  readonly roleId?: string;
  readonly keywords: readonly string[];
}

export interface BardSettings {
  readonly axes: Readonly<Record<string, AxisSetting>>;
  /** Bot-specific voice role, the axis the original codebase carried and this one keeps. */
  readonly botAxes: Readonly<Record<string, AxisSetting>>;
  readonly vanity: VanitySetting;
  readonly games: Readonly<Record<string, AxisSetting>>;
  /**
   * WHETHER BARD MAY TAKE A ROLE AWAY AT ALL.
   *
   * OFF by default. Granting is safe — a wrong grant is a role a member can see and an admin can remove. Taking
   * one away is not: it is invisible to the member, irreversible without the audit log, and it has already hit
   * this server twice. So removal is a deliberate opt-in per guild, set with `/station removal:true`.
   */
  readonly removalEnabled: boolean;
}

export const EMPTY_SETTINGS: BardSettings = {
  removalEnabled: true,
  axes: {},
  botAxes: {},
  vanity: { enabled: false, keywords: [] },
  games: {},
};

const asRecord = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

const asAxis = (v: unknown): AxisSetting => {
  const r = asRecord(v);
  const roleId = typeof r['roleId'] === 'string' && r['roleId'] !== '' ? r['roleId'] : undefined;
  return { enabled: r['enabled'] === true, ...(roleId !== undefined ? { roleId } : {}) };
};

/** Read a guild's settings out of whatever the config row holds. Never throws; absent means default. */
export function parseSettings(raw: Readonly<Record<string, unknown>>): BardSettings {
  const axesRaw = asRecord(raw['axes']);
  const botRaw = asRecord(raw['botAxes']);
  const gamesRaw = asRecord(raw['games']);
  const vanityRaw = asRecord(raw['vanity']);
  const keywords = Array.isArray(vanityRaw['keywords'])
    ? (vanityRaw['keywords'] as unknown[]).filter((k): k is string => typeof k === 'string' && k.trim() !== '')
    : [];
  const pick = (source: Record<string, unknown>): Record<string, AxisSetting> => {
    const out: Record<string, AxisSetting> = {};
    for (const [k, v] of Object.entries(source)) out[k] = asAxis(v);
    return out;
  };
  return {
    removalEnabled: raw['removalEnabled'] !== false,
    axes: pick(axesRaw),
    botAxes: pick(botRaw),
    vanity: { ...asAxis(vanityRaw), keywords },
    games: pick(gamesRaw),
  };
}

/** The config patch that flips one axis. Read-merge-write is the host's job; this is the leaf. */
export function toggleAxis(settings: BardSettings, id: string, bots: boolean): BardSettings {
  const bucket = bots ? settings.botAxes : settings.axes;
  const current = bucket[id] ?? { enabled: false };
  const next: AxisSetting = { ...current, enabled: !current.enabled };
  return bots
    ? { ...settings, botAxes: { ...settings.botAxes, [id]: next } }
    : { ...settings, axes: { ...settings.axes, [id]: next } };
}

/**
 * Assigning a role ENABLES the axis.
 *
 * An axis needs both a role and `enabled: true` to do anything, and `/station`'s options only ever set the
 * role. So a guild could configure every field, watch the panel say "In voice · @invoc", join a channel, and
 * get nothing — because the switch beside it was still off and nothing said so.
 *
 * Configuring a role is a statement of intent; the toggle is how you suspend it. The panel still shows the
 * state and the toggle still turns it off.
 */
/**
 * Switch an axis on or off, for the state the panel DISPLAYS.
 *
 * The panel shows an axis as live only when it is enabled AND has a role. If the toggle simply flipped
 * `enabled`, an axis that was enabled with no role would display as off, and pressing it would turn it off —
 * the button would appear to do nothing. So the press sets the displayed state, which is what the member is
 * looking at.
 */
export function setAxisEnabled(
  settings: BardSettings,
  id: string,
  enabled: boolean,
  bots = false,
): BardSettings {
  const bucket = bots ? settings.botAxes : settings.axes;
  const current = bucket[id] ?? { enabled: false };
  const next: AxisSetting =
    current.roleId === undefined ? { enabled } : { enabled, roleId: current.roleId };
  return bots
    ? { ...settings, botAxes: { ...settings.botAxes, [id]: next } }
    : { ...settings, axes: { ...settings.axes, [id]: next } };
}

export function setAxisRole(settings: BardSettings, id: string, roleId: string | undefined): BardSettings {
  const current = settings.axes[id] ?? { enabled: false };
  const next: AxisSetting =
    roleId === undefined ? { enabled: current.enabled } : { enabled: true, roleId };
  return { ...settings, axes: { ...settings.axes, [id]: next } };
}

/** Assigning a game's role enables it, for the same reason as an axis. */
export function setGameRole(settings: BardSettings, gameId: string, roleId: string | undefined): BardSettings {
  const current = settings.games[gameId] ?? { enabled: false };
  const next: AxisSetting =
    roleId === undefined ? { enabled: current.enabled } : { enabled: true, roleId };
  return { ...settings, games: { ...settings.games, [gameId]: next } };
}

export const MAX_KEYWORD_LENGTH = 40;
export const MAX_KEYWORDS = 25;

export type KeywordResult =
  | { readonly ok: true; readonly settings: BardSettings; readonly added: string }
  | { readonly ok: false; readonly reason: string };

/** Add a vanity keyword, with the limits enforced in one place so the panel and the handler agree. */
export function addKeyword(settings: BardSettings, raw: string): KeywordResult {
  const word = raw.trim().toLowerCase();
  if (word === '') return { ok: false, reason: 'That is empty.' };
  if (word.length > MAX_KEYWORD_LENGTH) {
    return { ok: false, reason: `Keywords are at most ${MAX_KEYWORD_LENGTH} characters.` };
  }
  if (settings.vanity.keywords.includes(word)) {
    return { ok: false, reason: `\`${word}\` is already on the list.` };
  }
  if (settings.vanity.keywords.length >= MAX_KEYWORDS) {
    return { ok: false, reason: `The list holds ${MAX_KEYWORDS} keywords. Remove one first.` };
  }
  return {
    ok: true,
    added: word,
    settings: { ...settings, vanity: { ...settings.vanity, keywords: [...settings.vanity.keywords, word] } },
  };
}

export function removeKeyword(settings: BardSettings, word: string): BardSettings {
  return {
    ...settings,
    vanity: { ...settings.vanity, keywords: settings.vanity.keywords.filter((k) => k !== word) },
  };
}

/**
 * THE VANITY AXIS HAS TWO HOMES AND THEY DIVERGED.
 *
 * `/station vanity:@role` writes through `setAxisRole`, which stores it at `settings.axes.vanity` — and the
 * station PANEL reads it from there, so the row showed "@The Dragons" and a green switch.
 *
 * The reconciler read `settings.vanity.roleId` — a separate top-level object that only ever held the keywords.
 * So the panel said configured and the handler said `enabled=false role=none`, and the role was never granted.
 *
 * One accessor, used by both. `settings.axes.vanity` wins; the old top-level field is read only as a fallback
 * so a config written before this fix still works.
 */
export function vanityAxis(settings: BardSettings): AxisSetting | undefined {
  const fromAxes = settings.axes['vanity'];
  if (fromAxes?.roleId !== undefined) return fromAxes;
  if (settings.vanity.roleId !== undefined) {
    return { enabled: settings.vanity.enabled, roleId: settings.vanity.roleId };
  }
  return fromAxes;
}
