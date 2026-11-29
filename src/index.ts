import { defineModule } from '@quixotic_mnemonics/swastik';
import type {
  CommandDeclaration,
  ModuleManifest,
  ModulePage,
  SwastikModule,
} from '@quixotic_mnemonics/swastik';
import { bardStatusCommand } from './commands/bard-status.js';
import { bardSyncCommand } from './commands/bard-sync.js';
import { bardStatusPage } from './pages/bard-status.page.js';
import { bardSyncPage } from './pages/bard-sync.page.js';
import manifestJson from '../manifest.json' with { type: 'json' };

/**
 * The module object the loader consumes.
 *
 * `SwastikModule` declares the lifecycle hooks and the manifest; the loader additionally reads `commands`,
 * `pages`, `events`, `jobs` and `tasks` off the object it is handed (`LoadedModule`). Widening the type here
 * rather than casting at the call site keeps every field checked against the SDK's own declarations.
 */
export interface BardModule extends SwastikModule {
  readonly commands: readonly CommandDeclaration[];
  readonly pages: readonly ModulePage[];
}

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
const bardModule: BardModule = {
  manifest: manifestJson as unknown as ModuleManifest,
  commands: [bardStatusCommand, bardSyncCommand],
  pages: [bardStatusPage, bardSyncPage],
};

export default defineModule(bardModule);
