import { defineModule } from '@quixotic_mnemonics/swastik';
import { bardStatusCommand } from './commands/bard-status.js';
import { bardSyncCommand } from './commands/bard-sync.js';
import { bardStatusPage } from './pages/bard-status.page.js';
import { bardSyncPage } from './pages/bard-sync.page.js';
import manifestJson from './manifest.generated.js';
/**
 * BARD — presence-driven role synchronisation, as a marketplace module.
 *
 * Isolation: this module holds no capability beyond the baseline. It has no table, no repository, no job
 * and no task; its entire state is the guild's own module config, and its entire effect is role edits made
 * through the gateway the framework hands it. A role mirror needs no storage, and a module that stores
 * nothing cannot corrupt anything.
 *
 * The event handlers are registered with the module so the loader can wire them (§15.1).
 */
const bardModule = {
    manifest: manifestJson,
    commands: [bardStatusCommand, bardSyncCommand],
    pages: [bardStatusPage, bardSyncPage],
};
export default defineModule(bardModule);
//# sourceMappingURL=index.js.map