import type { CommandDeclaration, ModulePage, SwastikModule } from '@quixotic_mnemonics/swastik';
import { bardComponents } from './components/bard.components.js';
import { bardEvents } from './events/bard.events.js';
export interface BardModule extends SwastikModule {
    readonly commands: readonly CommandDeclaration[];
    readonly pages: readonly ModulePage[];
    readonly components: typeof bardComponents;
    readonly events: typeof bardEvents;
}
declare const _default: SwastikModule<unknown>;
export default _default;
