import { describe, expect, test, vi, afterEach } from 'vitest';
import {
  roleCacheDrift,
  reportRoleCacheDrift,
  resetRoleCacheDriftReports,
} from '../src/services/role-cache-drift.js';
import { reconcileMember } from '../src/services/role-applier.js';
import { EMPTY_SETTINGS } from '../src/station/settings.js';
import { PRESENCE_SCOPE } from '../src/station/reconcile.js';
import { clearLedger, recordGrant } from '../src/services/grant-ledger.js';

/**
 * ROLE CACHE DRIFT — a member holds a role the guild's role cache does not.
 *
 * discord.js builds `member.roles.cache` by keeping only the ids `guild.roles.cache` holds, and the array
 * form of `roles.add` / `roles.remove` rebuilt the whole role list from that cache and PATCHed it. The
 * per-role route is immune; this reports the condition so a cache that is behind the gateway stops being
 * silent.
 */

afterEach(() => {
  resetRoleCacheDriftReports();
  vi.restoreAllMocks();
});

const member = (held: string[], cached: string[]) => ({
  id: 'u1',
  _roles: held,
  guild: { id: 'g1', roles: { cache: new Map(cached.map((id) => [id, { id }])) } },
});

describe('roleCacheDrift', () => {
  test('names the ids the member holds and the guild cache lacks', () => {
    expect(roleCacheDrift(member(['r1', 'r2', 'r3'], ['r1', 'r3']))).toEqual(['r2']);
  });

  test('an empty list when the cache is complete', () => {
    expect(roleCacheDrift(member(['r1', 'r2'], ['r1', 'r2']))).toEqual([]);
  });

  test('undefined when the shape is not there — a shape that cannot be read is not a claim', () => {
    expect(roleCacheDrift({ id: 'u1', guild: { id: 'g1' } })).toBeUndefined();
    expect(roleCacheDrift({ id: 'u1', _roles: ['r1'], guild: { id: 'g1' } })).toBeUndefined();
    expect(roleCacheDrift({ id: 'u1', _roles: ['r1'], guild: { id: 'g1', roles: {} } })).toBeUndefined();
    expect(roleCacheDrift({ id: 'u1', _roles: 'r1', guild: { id: 'g1', roles: { cache: new Map() } } })).toBeUndefined();
  });
});

describe('reportRoleCacheDrift', () => {
  test('logs one line per guild, and the line carries the member, the guild and the missing ids', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    reportRoleCacheDrift(member(['r1', 'r2'], ['r1']));
    reportRoleCacheDrift(member(['r1', 'r2'], ['r1']));
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]?.[0])).toContain('bard-role-cache-drift');
    expect(String(log.mock.calls[0]?.[0])).toContain('missing=[r2]');
  });

  test('says nothing when the cache is complete or the shape is absent', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    reportRoleCacheDrift(member(['r1'], ['r1']));
    reportRoleCacheDrift({ id: 'u1', guild: { id: 'g1' } });
    expect(log).not.toHaveBeenCalled();
  });

  test('a diagnostic does not break the event it describes', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const hostile = {
      id: 'u1',
      _roles: ['r1'],
      guild: {
        id: 'g1',
        get roles(): never {
          throw new Error('boom');
        },
      },
    };
    expect(() => reportRoleCacheDrift(hostile)).not.toThrow();
    expect(log).not.toHaveBeenCalled();
  });
});

describe('a drifted member is still reconciled one role per call', () => {
  test('the missing role is reported and the writes stay per-role', async () => {
    clearLedger();
    recordGrant('g1', 'u1', ['role-playing']);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const calls: string[] = [];
    const drifted = {
      id: 'u1',
      user: { bot: false },
      // The member holds role-gone; the guild cache does not know it.
      _roles: ['role-playing', 'role-gone'],
      guild: { id: 'g1', roles: { cache: new Map([['role-playing', { id: 'role-playing' }]]) } },
      roles: {
        cache: new Map([['role-playing', { id: 'role-playing' }]]),
        add: async (arg: unknown) => { calls.push(`add:${typeof arg}:${String(arg)}`); },
        remove: async (arg: unknown) => { calls.push(`remove:${typeof arg}:${String(arg)}`); },
      },
      presence: { activities: [{ type: 3, name: 'YouTube' }], status: 'online' },
    } as never;
    const settings = {
      ...EMPTY_SETTINGS,
      axes: {
        playing: { enabled: true, roleId: 'role-playing' },
        watching: { enabled: true, roleId: 'role-watching' },
      },
    } as never;

    await reconcileMember(drifted, settings, PRESENCE_SCOPE);

    expect(String(log.mock.calls[0]?.[0])).toContain('missing=[role-gone]');
    expect(calls).toEqual(['remove:string:role-playing', 'add:string:role-watching']);
  });
});
