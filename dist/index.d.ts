import type { CommandDeclaration, ModulePage, SwastikModule } from '@quixotic_mnemonics/swastik';
import { bardComponents } from './components/bard.components.js';
export interface BardModule extends SwastikModule {
    readonly commands: readonly CommandDeclaration[];
    readonly pages: readonly ModulePage[];
    readonly components: typeof bardComponents;
}
declare const _default: SwastikModule<unknown>;
export default _default;
