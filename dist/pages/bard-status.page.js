import { definePage } from '@quixotic_mnemonics/swastik';
/**
 * The `/bard-status` surface.
 *
 * A page receives the invocation CONTEXT, not the command's data: `execute` returns `{ page, data }` and the
 * renderer draws the data, so a page exists for a surface that composes its own content. BARD's status is
 * entirely command data, so this page is the fallback surface — it states which server it is for and never
 * invents a mapping it cannot read.
 */
export const bardStatusPage = definePage({
    id: 'bard-status',
    render: async (context) => ({
        title: 'BARD — role mapping',
        lines: [
            `Server: ${context.guildId ?? 'direct message'}`,
            'BARD mirrors roles to live presence. Use /bard-status to see the mapping this server has configured.',
        ],
    }),
});
//# sourceMappingURL=bard-status.page.js.map