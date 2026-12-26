/**
 * ROLE CACHE DRIFT — a member holds a role the guild's role cache does not.
 *
 * discord.js builds `member.roles.cache` from `member._roles` and keeps only the ids the guild cache holds:
 *
 *   for (const roleId of this.member._roles) {
 *     const role = this.guild.roles.cache.get(roleId);
 *     if (role !== undefined) cache.set(roleId, role);   // ← not cached = not in the list
 *   }
 *
 * That filter is why the array form of `roles.add` / `roles.remove` stripped servers: it rebuilds the whole
 * role list from this cache and PATCHes it. The per-role route BARD takes now — PUT / DELETE
 * `.../members/{u}/roles/{role}` — reads no list and names one role, so it is immune.
 *
 * The condition is still worth knowing about. It means the guild's role cache is behind the gateway — a
 * `GUILD_ROLE_CREATE` missed across a reconnect is the usual cause — and any code that iterates a member's
 * roles, this module's or anyone's, is reading a shorter list than the member actually holds.
 *
 * This REPORTS and does not repair. `guild.roles.fetch()` would, and it is a network call on the event path
 * that would run for every member of every event; the line is what tells an operator to look. One line per
 * guild per process, because the condition is a property of the guild's cache and not of the member.
 */

/** The runtime provides it; the module's `lib` is ES-only, so it is declared rather than widening the build. */
declare const console: { log: (...args: unknown[]) => void };

/**
 * The two fields discord.js keeps out of the public surface: `member._roles` is the raw id list the gateway
 * sent, and `guild.roles.cache` is what the guild believes it has. Both are optional here on purpose — a
 * shape that cannot be read is answered with `undefined`, never with a claim.
 */
export interface DriftMemberLike {
  readonly id?: string;
  readonly _roles?: unknown;
  readonly guild?:
    | {
        readonly id?: string;
        readonly roles?: { readonly cache?: unknown } | null;
      }
    | null;
}

/** Guilds already reported in this process. A drift line per event per member is noise, not a signal. */
const reported = new Set<string>();

/**
 * The role ids the member holds that the guild's role cache does not.
 *
 * `undefined` means the shape could not be read — an older discord.js, a partial, a fake in a test — and is
 * distinct from `[]`, which means the cache is complete. Nothing is inferred from a shape that is not there.
 */
export function roleCacheDrift(member: DriftMemberLike): readonly string[] | undefined {
  const held = member._roles;
  const cache = member.guild?.roles?.cache as { has?: unknown } | undefined;
  if (!Array.isArray(held)) return undefined;
  if (cache === undefined || cache === null || typeof cache.has !== 'function') return undefined;
  const has = (cache as { has(id: string): boolean }).has.bind(cache);
  return held.filter((id): id is string => typeof id === 'string' && !has(id));
}

/** Log the drift once per guild, and never throw: a diagnostic may not break the event it describes. */
export function reportRoleCacheDrift(member: DriftMemberLike): void {
  let missing: readonly string[] | undefined;
  try {
    missing = roleCacheDrift(member);
  } catch {
    return;
  }
  if (missing === undefined || missing.length === 0) return;
  const guildId = member.guild?.id ?? '';
  if (reported.has(guildId)) return;
  reported.add(guildId);
  console.log(
    `bard-role-cache-drift member=${member.id ?? '?'} guild=${guildId} missing=[${missing.join(',')}] ` +
      '— held by the member and absent from the guild role cache; a full-list role PATCH would drop them',
  );
}

/** Tests only — a fresh process has an empty set. */
export function resetRoleCacheDriftReports(): void {
  reported.clear();
}
