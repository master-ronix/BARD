import type { RoleMapping } from '../services/role-reconciler.js';
/** Read the mapping out of the guild's module config, with every axis defaulted to "not managed". */
export declare function mappingFromConfig(config: Readonly<Record<string, unknown>>): RoleMapping;
export declare const bardStatusCommand: import("@quixotic_mnemonics/swastik").CommandDeclaration;
