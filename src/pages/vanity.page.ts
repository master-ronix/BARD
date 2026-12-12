import { definePage } from '@quixotic_mnemonics/swastik';
import { vanityBlocks } from '../station/blocks.js';
import { EMPTY_SETTINGS, parseSettings } from '../station/settings.js';
import { configSurface } from '../station/writer.js';

/**
 * A page is where the blocks are BUILT, because it is the only place that can resolve a custom emoji
 * (`context.emojiParts`) and knows who is looking (`context.invokerId`, which every control's customId must
 * carry).
 */
export const vanityPage = definePage({
  id: 'vanity',
  render: async (context) => {
    const surface = configSurface();
    const settings =
      surface === undefined || context.guildId === null || context.guildId === undefined
        ? EMPTY_SETTINGS
        : parseSettings(await surface.read(context.guildId));
    const ctx = { invokerId: context.invokerId };
    return { data: { lines: ["Keywords BARD looks for in a member's custom status."] }, blocks: vanityBlocks(settings, ctx) };
  },
});
