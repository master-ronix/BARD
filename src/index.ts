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

/**
 * BARD — presence-driven role synchronisation.
 *
 * THE EXPORTS BELOW ARE NAMED ON PURPOSE, AND THE DEFAULT IS NOT WHAT LOADS THEM.
 *
 * The host imports this bundle and reads `pkg.commands`, `pkg.pages`, `pkg.components`, `pkg.events` and the
 * lifecycle hooks off the module NAMESPACE — `swastik-loader.ts` copies each one by name and has no
 * `default` fallback. A bundle that exports only `default` therefore loads as a manifest with nothing
 * attached: `/station` was deployed, the install announced it, and every invocation answered
 * UNKNOWN_COMMAND, because the registry had never received a command.
 *
 * So both shapes are exported: the named bindings the host reads, and a default for anything that imports
 * the module as a value.
 */
export const manifest = manifestJson as unknown as ModuleManifest;
export const commands: readonly CommandDeclaration[] = [stationCommand, gamingCommand, vanityCommand];
export const pages: readonly ModulePage[] = [stationPage, gamingPage, vanityPage];
export const components = bardComponents;
export const events = bardEvents;

/**
 * Captured once, because a command handler and a component handler receive no container. Without this the
 * panels would render and every toggle would be a display.
 */
export const onLoad = async (container: unknown): Promise<void> => {
  captureWriter(container);
};

export interface BardModule extends SwastikModule {
  readonly commands: readonly CommandDeclaration[];
  readonly pages: readonly ModulePage[];
  readonly components: typeof bardComponents;
  readonly events: typeof bardEvents;
}

const bardModule: BardModule = { manifest, commands, pages, components, events, onLoad };

export default defineModule(bardModule);
