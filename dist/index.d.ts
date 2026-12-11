import type { CommandDeclaration, ModuleManifest, ModulePage, SwastikModule } from '@quixotic_mnemonics/swastik';
import { bardComponents } from './components/bard.components.js';
import { bardEvents } from './events/bard.events.js';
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
export declare const manifest: ModuleManifest;
export declare const commands: readonly CommandDeclaration[];
export declare const pages: readonly ModulePage[];
export declare const components: readonly import("./components/bard.components.js").BardComponentHandler[];
export declare const events: readonly import("./events/bard.events.js").ModuleEventHandler[];
/**
 * Captured once, because a command handler and a component handler receive no container. Without this the
 * panels would render and every toggle would be a display.
 */
export declare const onLoad: (container: unknown) => Promise<void>;
export interface BardModule extends SwastikModule {
    readonly commands: readonly CommandDeclaration[];
    readonly pages: readonly ModulePage[];
    readonly components: typeof bardComponents;
    readonly events: typeof bardEvents;
}
declare const _default: SwastikModule<unknown>;
export default _default;
