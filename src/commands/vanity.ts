import { defineCommand } from '@quixotic_mnemonics/swastik';

export const vanityCommand = defineCommand({
  name: 'vanity',
  description: 'Maintain the keywords BARD looks for in a custom status',
  pages: ['vanity'],
  guildOnly: true,
  ephemeral: false,
  permissions: { rbac: 'ADMIN' },
  execute: async (_interaction, context) => ({ page: 'vanity', data: context.data }),
});
