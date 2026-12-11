import { definePage } from '@quixotic_mnemonics/swastik';
import { stationBlocks } from '../station/blocks.js';
import { EMPTY_SETTINGS, parseSettings } from '../station/settings.js';
import { configSurface } from '../station/writer.js';

/**
 * The `/station` panel.
 *
 * TWO THINGS ABOUT THIS CONTRACT, both of which cost a production deploy to learn:
 *
 * 1. `render` MUST return `{ data, blocks }`, not blocks alone. `page-data.ts` checks `'blocks' in rendered`
 *    and, when it is absent, falls through to the plain-data path — which stringifies the command's data and
 *    renders `[object Object]` under the default media block. A bare array is not an object with a `blocks`
 *    key, so it takes that path and logs `page-rendered-empty`.
 * 2. A page does NOT receive the command's data: `read` is the framework's read model and carries no `data`
 *    field. The page reads the guild's settings itself, through the surface the module captured in `onLoad`.
 */
export const stationPage = definePage({
  id: 'station',
  render: async (context) => {
    const surface = configSurface();
    const settings =
      surface === undefined || context.guildId === null || context.guildId === undefined
        ? EMPTY_SETTINGS
        : parseSettings(await surface.read(context.guildId));
    return { data: {}, blocks: stationBlocks(settings) };
  },
});
