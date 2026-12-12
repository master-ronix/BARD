import { beforeEach, describe, expect, test } from 'vitest';
import { captureWriter, CONFIG_WRITER_TOKEN } from '../src/station/writer.js';
import { stationCommand } from '../src/commands/station.js';
import { gamingCommand } from '../src/commands/gaming.js';
import { vanityCommand } from '../src/commands/vanity.js';

/**
 * THE CONTRACT THAT COST SEVEN DEPLOYS.
 *
 * `command-router.ts` renders a page from the COMMAND'S RETURNED `data`:
 *
 *   const declaredPageData = (declaredResponse as { data?: ... })?.data;
 *   ...(Array.isArray(declaredPageData?.['blocks']) ? splitPageBlocks(declaredPageData['blocks']) : {})
 *
 * A command that returns its own state object instead of `{ blocks }` attaches nothing, and the framework
 * stringifies that object into the panel — `[object Object]` under the default media block, with no banner,
 * identity band or footer. Every earlier fix (the return shape, the module context, the block vocabulary) was
 * necessary and none of them could help while the command was not returning blocks at all.
 */
const fakeSurface = {
  read: async () => ({}),
  write: async () => undefined,
};

beforeEach(() => {
  captureWriter({ tryResolve: (token: symbol) => (token === CONFIG_WRITER_TOKEN ? fakeSurface : undefined) });
});

const interaction = { options: { getRole: () => null } } as never;
const context = { identity: { guildId: 'g1' }, config: {}, module: {} } as never;

const commands = [
  { name: 'station', command: stationCommand },
  { name: 'gaming', command: gamingCommand },
  { name: 'vanity', command: vanityCommand },
];

describe("a command's returned data carries the blocks the router renders", () => {
  for (const { name, command } of commands) {
    test(`/${name} returns data.blocks as a non-empty array`, async () => {
      const result = (await command.execute(interaction, context)) as unknown as {
        page?: string;
        data?: { blocks?: unknown };
      };
      expect(result.page).toBe(name);
      expect(Array.isArray(result.data?.blocks)).toBe(true);
      expect((result.data?.blocks as unknown[]).length).toBeGreaterThan(0);
    });

    test(`/${name} carries lines as well as blocks, and nothing else`, async () => {
      const result = (await command.execute(interaction, context)) as unknown as { data?: Record<string, unknown> };
      const keys = Object.keys(result.data ?? {}).sort();
      // BOTH are required. `blocks` is drawn; `lines` is what the page LAYOUT reads. Without `lines`,
      // `derivePageSections` falls through to `genericSections`, which does `String(first[1])` on the blocks
      // array — twelve `[object Object]`s joined by commas. Without `blocks`, there is nothing to draw.
      expect(keys).toEqual(['blocks', 'lines']);
      expect(Array.isArray(result.data?.['lines'])).toBe(true);
      expect((result.data?.['lines'] as string[]).every((l) => typeof l === 'string' && l.trim() !== '')).toBe(true);
    });
  }
});
