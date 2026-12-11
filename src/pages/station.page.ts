import { definePage } from '@quixotic_mnemonics/swastik';
import { stationBlocks } from '../station/blocks.js';
import { EMPTY_SETTINGS, type BardSettings } from '../station/settings.js';

export interface StationPageData { readonly settings: BardSettings; }

export const stationPage = definePage({
  id: 'station',
  render: async (_context, read) => {
    const data = (read as { data?: StationPageData }).data;
    return stationBlocks(data?.settings ?? EMPTY_SETTINGS);
  },
});
