import { describe, expect, test } from 'vitest';
import { GAMES, gameFor, AXES, BOT_AXES } from '../src/station/axes.js';
import { statusAdvertisesServer } from '../src/services/role-reconciler.js';
import {
  EMPTY_SETTINGS,
  MAX_KEYWORDS,
  MAX_KEYWORD_LENGTH,
  addKeyword,
  parseSettings,
  removeKeyword,
  setAxisRole,
  setGameRole,
  toggleAxis,
} from '../src/station/settings.js';

describe('the axis catalogue', () => {
  test('every axis id is unique', () => {
    expect(new Set(AXES.map((a) => a.id)).size).toBe(AXES.length);
  });
  test('a bot has exactly one axis — whether it is in a call', () => {
    expect(BOT_AXES.map((a) => a.id)).toEqual(['inVc']);
  });

  test('the catalogue has no duplicated behaviour — one axis per distinct state', () => {
    // 'vibing' and 'chilling' were two names for a custom-status match, which the vanity keywords cover.
    expect(AXES.map((a) => a.id)).toEqual(['inVc', 'playing', 'streaming', 'watching', 'listening', 'vanity']);
  });
});

describe('game detection', () => {
  test('matches case-insensitively and by substring', () => {
    expect(gameFor('Minecraft')?.id).toBe('minecraft');
    expect(gameFor('Minecraft 1.21')?.id).toBe('minecraft');
  });
  test('refuses anything it does not know', () => {
    expect(gameFor('Terraria')).toBeUndefined();
    expect(gameFor('   ')).toBeUndefined();
  });
  test('the catalogue is non-empty', () => {
    expect(GAMES.length).toBeGreaterThan(0);
  });
});

describe('parsing a config row', () => {
  test('an empty row yields the defaults, never a throw', () => {
    expect(parseSettings({})).toEqual(EMPTY_SETTINGS);
  });
  test('a partial row keeps what it has and defaults the rest', () => {
    const s = parseSettings({ axes: { inVc: { enabled: true, roleId: 'r1' } } });
    expect(s.axes['inVc']).toEqual({ enabled: true, roleId: 'r1' });
    expect(s.vanity.keywords).toEqual([]);
  });
  test('junk in a key is treated as absent rather than trusted', () => {
    const s = parseSettings({ axes: { inVc: 'nonsense' }, vanity: { keywords: [1, 'ok', null] } });
    expect(s.axes['inVc']).toEqual({ enabled: false });
    expect(s.vanity.keywords).toEqual(['ok']);
  });
});

describe('toggling', () => {
  test('flips one axis and leaves its siblings alone', () => {
    // assigning a role enables the axis, so one toggle turns it OFF
    const before = setAxisRole(EMPTY_SETTINGS, 'inVc', 'r1');
    const after = toggleAxis(before, 'inVc', false);
    expect(after.axes['inVc']).toEqual({ enabled: false, roleId: 'r1' });
  });
  test('a bot axis toggles in its own bucket, never the member one', () => {
    const after = toggleAxis(EMPTY_SETTINGS, 'inVc', true);
    expect(after.botAxes['inVc']).toEqual({ enabled: true });
    expect(after.axes['inVc']).toBeUndefined();
  });
  test('toggling twice returns to the start', () => {
    const once = toggleAxis(EMPTY_SETTINGS, 'playing', false);
    expect(toggleAxis(once, 'playing', false).axes['playing']?.enabled).toBe(false);
  });
});

describe('roles', () => {
  test('setting a role keeps the enabled flag', () => {
    const on = toggleAxis(EMPTY_SETTINGS, 'watching', false);
    expect(setAxisRole(on, 'watching', 'r9').axes['watching']).toEqual({ enabled: true, roleId: 'r9' });
  });
  test('clearing a role keeps the axis but drops the role', () => {
    const withRole = setAxisRole(EMPTY_SETTINGS, 'watching', 'r9');
    const cleared = setAxisRole(withRole, 'watching', undefined);
    expect(cleared.axes['watching']?.roleId).toBeUndefined();
    expect(cleared.axes['watching']?.enabled).toBe(true);
  });
  test('a game role is stored under the game, not under the axes', () => {
    const s = setGameRole(EMPTY_SETTINGS, 'minecraft', 'r5');
    expect(s.games['minecraft']).toEqual({ enabled: true, roleId: 'r5' });
    expect(s.axes['minecraft']).toBeUndefined();
  });
});

describe('vanity keywords', () => {
  test('adds a trimmed, lowercased keyword', () => {
    const r = addKeyword(EMPTY_SETTINGS, '  Vibing  ');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.settings.vanity.keywords).toEqual(['vibing']);
  });
  test('refuses an empty word', () => {
    expect(addKeyword(EMPTY_SETTINGS, '   ').ok).toBe(false);
  });
  test('refuses a duplicate', () => {
    const first = addKeyword(EMPTY_SETTINGS, 'vibing');
    if (!first.ok) throw new Error('unreachable');
    expect(addKeyword(first.settings, 'VIBING').ok).toBe(false);
  });
  test('refuses one over the character limit', () => {
    expect(addKeyword(EMPTY_SETTINGS, 'x'.repeat(MAX_KEYWORD_LENGTH + 1)).ok).toBe(false);
    expect(addKeyword(EMPTY_SETTINGS, 'x'.repeat(MAX_KEYWORD_LENGTH)).ok).toBe(true);
  });
  test('refuses past the list limit', () => {
    let s = EMPTY_SETTINGS;
    for (let i = 0; i < MAX_KEYWORDS; i += 1) {
      const r = addKeyword(s, `w${i}`);
      if (r.ok) s = r.settings;
    }
    expect(addKeyword(s, 'one-too-many').ok).toBe(false);
  });
  test('removes only the named keyword', () => {
    let s = EMPTY_SETTINGS;
    for (const w of ['a', 'b', 'c']) {
      const r = addKeyword(s, w);
      if (r.ok) s = r.settings;
    }
    expect(removeKeyword(s, 'b').vanity.keywords).toEqual(['a', 'c']);
  });
});

describe('vanity keywords may be phrases', () => {

  test('a two-word keyword matches the same two words in a status', () => {
    expect(statusAdvertisesServer('Bangwing IN', ['bangwing in'])).toBe(true);
  });

  test('it still needs the whole phrase, in order', () => {
    expect(statusAdvertisesServer('bangwing', ['bangwing in'])).toBe(false);
    expect(statusAdvertisesServer('in bangwing', ['bangwing in'])).toBe(false);
  });

  test('word boundaries still hold', () => {
    expect(statusAdvertisesServer('innovative', ['nova'])).toBe(false);
    expect(statusAdvertisesServer('repping Nova tonight', ['nova'])).toBe(true);
  });

  test('case and extra spacing do not matter', () => {
    expect(statusAdvertisesServer('  BANGWING    in  ', ['Bangwing In'])).toBe(true);
  });
});
