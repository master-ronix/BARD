import { definePage } from '@quixotic_mnemonics/swastik';
import { gamingBlocks } from '../station/blocks.js';
import { EMPTY_SETTINGS, type BardSettings } from '../station/settings.js';

export interface GamingPageData { readonly settings: BardSettings; }

export const gamingPage = definePage({
  id: 'gaming',
  render: async (_context, read) => {
    const data = (read as { data?: GamingPageData }).data;
    return gamingBlocks(data?.settings ?? EMPTY_SETTINGS);
  },
});
