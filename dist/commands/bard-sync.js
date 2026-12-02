import { defineCommand } from '@quixotic_mnemonics/swastik';
/**
 * `/bard-sync` asks the service to reconcile every member now.
 *
 * The command does not do the work: it returns the page and the module's onLoad-registered hook performs
 * the sweep. That keeps the three-layer rule intact — a command may not reach a repository, a gateway or
 * a queue — and it means the sweep has exactly one entry point.
 */
export const bardSyncCommand = defineCommand({
    name: 'bard-sync',
    description: 'Reconcile every member\u2019s roles now instead of waiting for the next event',
    pages: ['bard-sync'],
    guildOnly: true,
    requiresDefer: true,
    permissions: { rbac: 'MOD' },
    execute: () => ({ page: 'bard-sync', data: {} }),
});
//# sourceMappingURL=bard-sync.js.map