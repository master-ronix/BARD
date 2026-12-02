import { definePage } from '@quixotic_mnemonics/swastik';
/** `/bard-sync` returns a page that states what the sweep does, not a claim that it has finished. */
export const bardSyncPage = definePage({
    id: 'bard-sync',
    render: async () => ({
        title: 'BARD — reconciliation',
        lines: [
            'A full reconciliation has been queued for this server.',
            'Members are processed against the role budget, so a large guild converges over a few minutes.',
        ],
    }),
});
//# sourceMappingURL=bard-sync.page.js.map