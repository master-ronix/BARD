import { definePage } from '@quixotic_mnemonics/swastik';
import { gamingBlocks } from '../station/blocks.js';
import { EMPTY_SETTINGS, parseSettings } from '../station/settings.js';
import { configSurface } from '../station/writer.js';

/** Returns `{ data, blocks }` — see the note in `station.page.ts` for why that shape is mandatory. */
export const gamingPage = definePage({
  id: 'gaming',
  render: async (context) => {
    const surface = configSurface();
    const settings =
      surface === undefined || context.guildId === null || context.guildId === undefined
        ? EMPTY_SETTINGS
        : parseSettings(await surface.read(context.guildId));
    return { data: {}, blocks: gamingBlocks(settings) };
  },
});
