import { defineModule } from '@quixotic_mnemonics/swastik';
import type { CommandDeclaration, ModuleManifest, ModulePage, SwastikModule } from '@quixotic_mnemonics/swastik';
import { stationCommand } from './commands/station.js';
import { gamingCommand } from './commands/gaming.js';
import { vanityCommand } from './commands/vanity.js';
import { stationPage } from './pages/station.page.js';
import { gamingPage } from './pages/gaming.page.js';
import { vanityPage } from './pages/vanity.page.js';
import { bardComponents } from './components/bard.components.js';
import { bardEvents } from './events/bard.events.js';
import { captureWriter } from './station/writer.js';
import manifestJson from './manifest.generated.js';

export interface BardModule extends SwastikModule {
  readonly commands: readonly CommandDeclaration[];
  readonly pages: readonly ModulePage[];
  readonly components: typeof bardComponents;
  readonly events: typeof bardEvents;
}

/**
 * BARD — presence-driven role synchronisation.
 *
 * `/station` toggles the axes and sets their roles, `/gaming` gives each detected game a role, `/vanity`
 * maintains the keywords that grant a role from a custom status.
 *
 * `onLoad` captures the config surface once: a command handler and a component handler receive no
 * container, so without this the panels could render but never save.
 */
const bardModule: BardModule = {
  manifest: manifestJson as unknown as ModuleManifest,
  commands: [stationCommand, gamingCommand, vanityCommand],
  pages: [stationPage, gamingPage, vanityPage],
  components: bardComponents,
  events: bardEvents,
  onLoad: async (container) => {
    captureWriter(container);
  },
};

export default defineModule(bardModule);
