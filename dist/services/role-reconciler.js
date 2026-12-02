/**
 * The reconciliation rules, as pure functions.
 *
 * BARD's whole job is "the role set must equal the function of current state". Every decision that can be
 * made without Discord is made here, so it can be tested without a gateway, a guild or a clock — and so
 * the event handlers carry no business logic at all.
 */
/**
 * Does a custom status advertise the server?
 *
 * The original matched `serverName in status or status in serverName` plus any server-name word of three
 * characters as a SUBSTRING, so a guild called "Nova" granted the role to anyone whose status contained
 * "innovative", and a status of "a" matched any name containing it. This matches whole words only, needs a
 * keyword of real length, and refuses a status that is nothing but punctuation.
 */
export function statusAdvertisesServer(customStatus, keywords) {
    const status = customStatus.trim().toLowerCase();
    if (status.length === 0)
        return false;
    // Word-boundary match, so "nova" does not fire on "innovative" and "boys" does not fire on "boysenberry".
    const words = new Set(status.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 0));
    return keywords.some((raw) => {
        const keyword = raw.trim().toLowerCase();
        if (keyword.length < 3)
            return false; // a two-letter keyword matches half the language
        return words.has(keyword);
    });
}
/**
 * The role ids a member SHOULD hold, given their live facts and the guild's mapping.
 * Only mapped roles appear; an unmapped axis is left alone rather than being stripped.
 */
export function desiredRoleIds(facts, mapping) {
    const desired = new Set();
    const add = (id) => {
        if (id !== null && id.length > 0)
            desired.add(id);
    };
    if (facts.playing)
        add(mapping.gamingRoleId);
    if (facts.watching)
        add(mapping.watchingRoleId);
    if (facts.streaming)
        add(mapping.streamingRoleId);
    if (facts.listening)
        add(mapping.listeningRoleId);
    // Voice: bots and humans are separated by mapping, and a guild that does not manage bots keeps their
    // voice role out of the desired set entirely — never removed, because it was never ours to remove.
    if (facts.inVoice) {
        if (facts.isBot) {
            if (mapping.manageBots)
                add(mapping.botVoiceRoleId);
        }
        else {
            add(mapping.humanVoiceRoleId);
        }
    }
    if (!facts.isBot && statusAdvertisesServer(facts.customStatus, mapping.statusKeywords)) {
        add(mapping.statusMatchRoleId);
    }
    return desired;
}
/**
 * The change set.
 *
 * `managed` is the guard that makes this safe to run on any member: BARD removes a role ONLY if that role
 * is one BARD manages. A role a human granted by hand is never touched, even if it is not in `desired`.
 * That is the invariant the original lacked — it removed its five roles from every member unconditionally,
 * which silently erased a manual grant of the same role.
 */
export function diffRoles(desired, current, managed) {
    const currentIds = new Set(current.map((role) => role.id));
    const add = [];
    const remove = [];
    for (const id of desired)
        if (!currentIds.has(id))
            add.push(id);
    for (const id of currentIds) {
        if (managed.has(id) && !desired.has(id))
            remove.push(id);
    }
    // Deterministic order so a retry sends the same requests in the same sequence.
    add.sort();
    remove.sort();
    return { add, remove };
}
/** Every role id the mapping manages — the `managed` guard above. */
export function managedRoleIds(mapping) {
    const ids = [
        mapping.gamingRoleId,
        mapping.watchingRoleId,
        mapping.streamingRoleId,
        mapping.listeningRoleId,
        mapping.humanVoiceRoleId,
        mapping.botVoiceRoleId,
        mapping.statusMatchRoleId,
    ].filter((id) => id !== null && id.length > 0);
    return new Set(ids);
}
/** Is anything mapped at all? A guild with no mapping is untouched, not stripped. */
export function isConfigured(mapping) {
    return managedRoleIds(mapping).size > 0;
}
//# sourceMappingURL=role-reconciler.js.map