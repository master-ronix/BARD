/**
 * The `/bard-status` surface.
 *
 * A page receives the invocation CONTEXT, not the command's data: `execute` returns `{ page, data }` and the
 * renderer draws the data, so a page exists for a surface that composes its own content. BARD's status is
 * entirely command data, so this page is the fallback surface — it states which server it is for and never
 * invents a mapping it cannot read.
 */
export declare const bardStatusPage: import("@quixotic_mnemonics/swastik").ModulePage;
