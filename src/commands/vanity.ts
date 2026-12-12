import { defineCommand } from '@quixotic_mnemonics/swastik';
import { parseSettings } from '../station/settings.js';
import { requireSurface } from '../station/writer.js';
import { vanityBlocks } from '../station/blocks.js';

export const vanityCommand = defineCommand({
  name: 'vanity',
  description: 'Maintain the keywords BARD looks for in a member\u2019s custom status',
  pages: ['vanity'],
  guildOnly: true,
  ephemeral: true,
  permissions: { rbac: 'ADMIN' },
  execute: async (_interaction, context) => {
    const guildId = context.identity.guildId ?? '';
    const settings = parseSettings(await requireSurface().read(guildId));
    // BOTH keys, and both are required:
    //
    // `blocks` is what the router splits and the renderer draws. `lines` is what the page LAYOUT reads —
    // `derivePageSections` -> `renderStructured` handles title/lines/groups, and a page it does not know
    // falls through to `genericSections`, which does `String(first[1])`. Returning `blocks` alone therefore
    // stringified the array into one text display: twelve `[object Object]`s joined by commas.
    //
    // The blocks reach the renderer through the router's fallback, which keeps whatever `splitPageBlocks`
    // produced; `lines` only supplies a valid section so the layout has something to read.
    return {
      page: 'vanity',
      data: { blocks: vanityBlocks(settings), lines: ["Keywords BARD looks for in a member's custom status."] },
    };
  },
});
