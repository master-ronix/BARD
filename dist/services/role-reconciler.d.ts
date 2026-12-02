/**
 * The reconciliation rules, as pure functions.
 *
 * BARD's whole job is "the role set must equal the function of current state". Every decision that can be
 * made without Discord is made here, so it can be tested without a gateway, a guild or a clock — and so
 * the event handlers carry no business logic at all.
 */
/** Which role in the guild answers to which kind of presence. Absent or null means "not managed". */
export interface RoleMapping {
    readonly gamingRoleId: string | null;
    readonly watchingRoleId: string | null;
    readonly streamingRoleId: string | null;
    readonly listeningRoleId: string | null;
    readonly humanVoiceRoleId: string | null;
    readonly botVoiceRoleId: string | null;
    readonly statusMatchRoleId: string | null;
    /** Words that count as advertising the server in a custom status. Matched on word boundaries. */
    readonly statusKeywords: readonly string[];
    /** Whether BARD manages bot members' voice role as well as humans'. */
    readonly manageBots: boolean;
}
/** The part of a member's live state the mapping is a function of. */
export interface PresenceFacts {
    readonly isBot: boolean;
    readonly inVoice: boolean;
    readonly playing: boolean;
    readonly watching: boolean;
    readonly streaming: boolean;
    readonly listening: boolean;
    /** The custom status text, already read from the member. Empty when unset. */
    readonly customStatus: string;
}
/** A minimal role shape — the id is all reconciliation needs. */
export interface RoleRef {
    readonly id: string;
}
/**
 * Does a custom status advertise the server?
 *
 * The original matched `serverName in status or status in serverName` plus any server-name word of three
 * characters as a SUBSTRING, so a guild called "Nova" granted the role to anyone whose status contained
 * "innovative", and a status of "a" matched any name containing it. This matches whole words only, needs a
 * keyword of real length, and refuses a status that is nothing but punctuation.
 */
export declare function statusAdvertisesServer(customStatus: string, keywords: readonly string[]): boolean;
/**
 * The role ids a member SHOULD hold, given their live facts and the guild's mapping.
 * Only mapped roles appear; an unmapped axis is left alone rather than being stripped.
 */
export declare function desiredRoleIds(facts: PresenceFacts, mapping: RoleMapping): Set<string>;
/** What to add and what to remove, from the desired set, the member's current roles and the managed set. */
export interface RoleDelta {
    readonly add: readonly string[];
    readonly remove: readonly string[];
}
/**
 * The change set.
 *
 * `managed` is the guard that makes this safe to run on any member: BARD removes a role ONLY if that role
 * is one BARD manages. A role a human granted by hand is never touched, even if it is not in `desired`.
 * That is the invariant the original lacked — it removed its five roles from every member unconditionally,
 * which silently erased a manual grant of the same role.
 */
export declare function diffRoles(desired: ReadonlySet<string>, current: readonly RoleRef[], managed: ReadonlySet<string>): RoleDelta;
/** Every role id the mapping manages — the `managed` guard above. */
export declare function managedRoleIds(mapping: RoleMapping): Set<string>;
/** Is anything mapped at all? A guild with no mapping is untouched, not stripped. */
export declare function isConfigured(mapping: RoleMapping): boolean;
