/**
 * `/bard-sync` asks the service to reconcile every member now.
 *
 * The command does not do the work: it returns the page and the module's onLoad-registered hook performs
 * the sweep. That keeps the three-layer rule intact — a command may not reach a repository, a gateway or
 * a queue — and it means the sweep has exactly one entry point.
 */
export declare const bardSyncCommand: import("@quixotic_mnemonics/swastik").CommandDeclaration;
