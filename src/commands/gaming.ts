import { defineCommand } from '@quixotic_mnemonics/swastik';

export const gamingCommand = defineCommand({
  name: 'gaming',
  description: 'Give each detected game its own role',
  pages: ['gaming'],
  guildOnly: true,
  ephemeral: false,
  permissions: { rbac: 'ADMIN' },
  execute: async (_interaction, context) => ({ page: 'gaming', data: context.data }),
});
