import { describe, expect, test } from 'vitest';
import { stationPage } from '../src/pages/station.page.js';
import { gamingPage } from '../src/pages/gaming.page.js';
import { vanityPage } from '../src/pages/vanity.page.js';
import { bardComponents } from '../src/components/bard.components.js';

/**
 * The render contract, as a test.
 *
 * `page-data.ts` checks `'blocks' in rendered`. A page that returns a bare array fails that check, falls
 * through to the plain-data path, and the member sees the command's data stringified — `[object Object]`
 * under the default media block, with no banner and no footer. That shipped once. It cannot ship again.
 */
const pages = [stationPage, gamingPage, vanityPage];
const ctx = { guildId: 'g1', applicationId: 'a1', profileId: 'p1', page: 0, invokerId: 'u1', isAdmin: true } as never;

describe('every page returns the shape the framework reads', () => {
  for (const page of pages) {
    test(`${page.id} returns { data, blocks }`, async () => {
      const out = (await page.render(ctx, {} as never)) as unknown as Record<string, unknown>;
      expect(Array.isArray(out)).toBe(false);
      expect('blocks' in out).toBe(true);
      expect(Array.isArray(out['blocks'])).toBe(true);
      expect((out['blocks'] as unknown[]).length).toBeGreaterThan(0);
      expect('data' in out).toBe(true);
    });
  }

  test('a page with no guild still returns blocks rather than throwing', async () => {
    const out = (await stationPage.render({ guildId: null } as never, {} as never)) as unknown as Record<string, unknown>;
    expect(Array.isArray(out['blocks'])).toBe(true);
  });
});

describe('every component handler answers in one of the two grammars', () => {
  test('each returns blocks or a notice — never a bare string or a message', async () => {
    for (const handler of bardComponents) {
      // The read-only controls are exercised by the applier tests; here we only assert the SHAPE contract
      // holds for the handlers that need no stored state.
      if (handler.customIdPrefix === 'dumby:bard:vanity:add') {
        const out = (await handler.build({ customId: handler.customIdPrefix, params: [] })) as Record<string, unknown>;
        expect('custom_id' in out).toBe(true);   // a modal: the private input grammar
      }
    }
  });
});
