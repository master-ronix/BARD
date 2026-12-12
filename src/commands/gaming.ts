import { defineCommand } from '@quixotic_mnemonics/swastik';
import { parseSettings } from '../station/settings.js';
import { requireSurface } from '../station/writer.js';
import { gamingBlocks } from '../station/blocks.js';

export const gamingCommand = defineCommand({
  name: 'gaming',
  description: 'Give each detected game its own role',
  pages: ['gaming'],
  guildOnly: true,
  ephemeral: true,
  permissions: { rbac: 'ADMIN' },
  execute: async (_interaction, context) => {
    const guildId = context.identity.guildId ?? '';
    const settings = parseSettings(await requireSurface().read(guildId));
    return { page: 'gaming', data: { blocks: gamingBlocks(settings) } };
  },
});
