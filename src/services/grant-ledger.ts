/**
 * WHAT BARD ITSELF HANDED OUT.
 *
 * The rule this file exists to enforce: BARD may remove a role ONLY if BARD gave it. A role a member already
 * held — a reaction role, a staff role, a level, anything a human or another bot granted — is never BARD's to
 * take back, no matter what the stored configuration says.
 *
 * Every previous safety measure asked "is this role one BARD manages?". That question is answered by config,
 * and config can be wrong. This one asks "did BARD put this here?", which only BARD can answer, and it cannot
 * answer yes by accident.
 *
 * The ledger is process-local. After a restart it is empty, so BARD removes nothing until it has granted
 * something in that process. The cost is that a role granted before a restart lingers until the next
 * grant/removal cycle; the benefit is that a bad configuration cannot strip a server.
 */

/** `${guildId}:${memberId}` → the role ids BARD granted and may therefore take back. */
const ledger = new Map<string, Set<string>>();

const keyOf = (guildId: string, memberId: string): string => `${guildId}:${memberId}`;

/** Record roles BARD has just granted. Only these become removable. */
export function recordGrant(guildId: string, memberId: string, roleIds: readonly string[]): void {
  if (roleIds.length === 0) return;
  const key = keyOf(guildId, memberId);
  const held = ledger.get(key) ?? new Set<string>();
  for (const id of roleIds) held.add(id);
  ledger.set(key, held);
}

/** May BARD take this role back? Only if it was the one that gave it. */
export function mayRemove(guildId: string, memberId: string, roleId: string): boolean {
  return ledger.get(keyOf(guildId, memberId))?.has(roleId) === true;
}

/** Forget roles BARD has taken back, so the ledger tracks what it currently holds. */
export function recordRemoval(guildId: string, memberId: string, roleIds: readonly string[]): void {
  const held = ledger.get(keyOf(guildId, memberId));
  if (held === undefined) return;
  for (const id of roleIds) held.delete(id);
  if (held.size === 0) ledger.delete(keyOf(guildId, memberId));
}

/** Every role BARD granted this member and has not taken back. */
export function grantedFor(guildId: string, memberId: string): readonly string[] {
  return [...(ledger.get(keyOf(guildId, memberId)) ?? [])];
}

/** Test seam. Never called by the module itself. */
export function clearLedger(): void {
  ledger.clear();
}

/**
 * A GUILD-WIDE BRAKE.
 *
 * The per-member limit stops one bad pass. It does not stop a bad configuration bleeding across a server one
 * role per member: five hundred members, one removal each, is five hundred removals and no single pass over the
 * limit. This counts removals per guild in a rolling window and stops all of them once the ceiling is reached.
 *
 * A halted guild recovers on its own: the window rolls forward, and a role BARD should have removed is removed
 * on a later pass. Nothing is lost by stopping.
 */
const REMOVALS_PER_GUILD = 25;
const WINDOW_MS = 60_000;
const removals = new Map<string, number[]>();

/** Record a removal and say whether the guild is still under its ceiling. */
export function noteGuildRemoval(guildId: string, now: number): boolean {
  const stamps = (removals.get(guildId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (stamps.length >= REMOVALS_PER_GUILD) {
    removals.set(guildId, stamps);
    return false;
  }
  stamps.push(now);
  removals.set(guildId, stamps);
  return true;
}

/** How many removals this guild has made inside the current window. */
export function guildRemovalsInWindow(guildId: string, now: number): number {
  return (removals.get(guildId) ?? []).filter((t) => now - t < WINDOW_MS).length;
}

/** Test seam. */
export function clearGuildRemovals(): void {
  removals.clear();
}
