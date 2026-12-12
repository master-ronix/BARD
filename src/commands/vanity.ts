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
    return { page: 'vanity', data: { blocks: vanityBlocks(settings) } };
  },
});
