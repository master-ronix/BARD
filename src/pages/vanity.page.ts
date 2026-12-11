import { definePage } from '@quixotic_mnemonics/swastik';
import { vanityBlocks } from '../station/blocks.js';
import { EMPTY_SETTINGS, type BardSettings } from '../station/settings.js';

export interface VanityPageData { readonly settings: BardSettings; }

export const vanityPage = definePage({
  id: 'vanity',
  render: async (_context, read) => {
    const data = (read as { data?: VanityPageData }).data;
    return vanityBlocks(data?.settings ?? EMPTY_SETTINGS);
  },
});
