import { describe, expect, test } from 'vitest';
import manifest from '../src/manifest.generated.js';
import { stationBlocks, gamingBlocks, vanityBlocks } from '../src/station/blocks.js';
const ctx = { invokerId: 'u1' };
import { EMPTY_SETTINGS } from '../src/station/settings.js';

/**
 * The customId contract.
 *
 * The loader refuses a prefix that is not lowercase segments terminated by a colon, and refuses any prefix in
 * the framework's `dumby:` namespace unless the module is first-party. BARD declares its own `devUsername`, so
 * every one of its six prefixes was refused at load and every control was dead — five `module-component-prefix-refused`
 * errors in production.
 *
 * This asserts the two things that were wrong: the shape, and that every control a panel emits actually starts
 * with a prefix the manifest declares.
 */
const declared = manifest.components as readonly string[];
const PREFIX_RULE = /^[a-z0-9][a-z0-9-]*(:[a-z0-9][a-z0-9-]*)*:$/;

function customIdsOf(blocks: readonly unknown[]): string[] {
  const ids: string[] = [];
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (typeof node !== 'object' || node === null) return;
    const rec = node as Record<string, unknown>;
    // RenderBlock uses `customId`; a Components-V2 block would use `custom_id`. Both are collected so the
    // test keeps working whichever vocabulary the panel is written in.
    if (typeof rec['customId'] === 'string') ids.push(rec['customId']);
    if (typeof rec['custom_id'] === 'string') ids.push(rec['custom_id']);
    Object.values(rec).forEach(walk);
  };
  blocks.forEach(walk);
  return ids;
}

describe('component prefixes', () => {
  test('every declared prefix matches the framework rule', () => {
    for (const prefix of declared) expect(prefix).toMatch(PREFIX_RULE);
  });

  test('no prefix claims the framework namespace', () => {
    for (const prefix of declared) expect(prefix.startsWith('dumby:')).toBe(false);
  });

  test('every control a panel emits starts with a declared prefix', () => {
    const settings = { ...EMPTY_SETTINGS, vanity: { enabled: true, roleId: 'r1', keywords: ['vibing', 'nova'] } };
    const ids = [
      ...customIdsOf(stationBlocks(settings, ctx)),
      ...customIdsOf(gamingBlocks(settings, ctx)),
      ...customIdsOf(vanityBlocks(settings, ctx)),
    ];
    expect(ids.length).toBeGreaterThan(0);
    const orphans = ids.filter((id) => !declared.some((p) => id.startsWith(p)));
    expect(orphans).toEqual([]);
  });
});

describe('the block vocabulary', () => {
  /**
   * `RenderBlock` is discriminated by `kind`; Components V2 is discriminated by `type`. The renderer understands
   * only the first. A panel written in the second draws NOTHING and the framework stringifies the page data —
   * `[object Object]`, which shipped three times before this test existed.
   */
  test('every block a panel emits uses `kind`, never `type`', () => {
    const settings = { ...EMPTY_SETTINGS, vanity: { enabled: true, roleId: 'r1', keywords: ['vibing'] } };
    const all = [...stationBlocks(settings, ctx), ...gamingBlocks(settings, ctx), ...vanityBlocks(settings, ctx)];
    const kinds = new Set(['text', 'section', 'row', 'select', 'entitySelect']);
    for (const block of all as readonly Record<string, unknown>[]) {
      expect(typeof block['kind']).toBe('string');
      expect(kinds.has(block['kind'] as string)).toBe(true);
      expect(block['type']).toBeUndefined();
    }
  });

  test('a section accessory is a button object, and its emoji is an object not a string', () => {
    const settings = { ...EMPTY_SETTINGS, vanity: { enabled: true, roleId: 'r1', keywords: ['vibing'] } };
    for (const block of vanityBlocks(settings, ctx) as readonly Record<string, unknown>[]) {
      if (block['kind'] !== 'section') continue;
      const accessory = block['accessory'] as Record<string, unknown>;
      // An icon-only control OMITS the label. Sending '' is what made Discord refuse the whole message
      // (50035 accessory.label[BASE_TYPE_REQUIRED]), so the assertion must not require one.
      expect(accessory['label'] === undefined || typeof accessory['label'] === 'string').toBe(true);
      if (accessory['emoji'] !== undefined) expect(typeof accessory['emoji']).toBe('object');
    }
  });
});
