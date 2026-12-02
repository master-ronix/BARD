import type { CommandDeclaration, ModulePage, SwastikModule } from '@quixotic_mnemonics/swastik';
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
declare const _default: SwastikModule<unknown>;
export default _default;
