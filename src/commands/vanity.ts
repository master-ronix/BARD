import { defineCommand } from '@quixotic_mnemonics/swastik';
import { parseSettings } from '../station/settings.js';
import { requireSurface } from '../station/writer.js';
import { vanityBlocks } from '../station/blocks.js';

export const vanityCommand = defineCommand({
  name: 'vanity',
  description: 'Maintain the keywords BARD looks for in a member\u2019s custom status',
  pages: ['vanity'],
  guildOnly: true,
  /**
   * THE PANEL IS NOT EPHEMERAL, AND THAT IS NOT A STYLE CHOICE.
   *
   * `render()` does `if (input.ephemeral === true) { components.push(textDisplay(sections.join('\n\n'))); }`
   * — an ephemeral card renders its SECTIONS and drops every BLOCK, and it skips the title band too. A panel
   * whose whole content is blocks therefore came back as one line of text with no chrome, which is what shipped
   * for several deploys while I looked everywhere except this flag.
   *
   * The spec asks for private EPHEMERAL CONFIRMATIONS on every change. Those are the component handlers, which
   * answer with `{ notice }` and are sent privately. The panel itself is a public, framed card, like every other
   * page in this suite.
   */
  ephemeral: false,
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
