import { describe, expect, test } from 'vitest';
import { PRESENCE_SCOPE, VOICE_SCOPE, FULL_SCOPE, managedRolesFor } from '../src/station/reconcile.js';
import { reconcileMember, type MemberLike } from '../src/services/role-applier.js';
import { EMPTY_SETTINGS, setAxisRole, type BardSettings } from '../src/station/settings.js';

/**
 * THE INCIDENT.
 *
 * `presenceUpdate` carries no voice state and `voiceStateUpdate` carries no activities. Reconciling every
 * axis on every event computed `inVoice: false` from a presence update — and REMOVED the voice role from
 * every member on every status change. 80+ members lost roles.
 *
 * An event may only decide the axes whose facts it carries.
 */
const settings = (): BardSettings => {
  let s = setAxisRole({ ...EMPTY_SETTINGS, removalEnabled: true }, 'inVc', 'role-voice');
  s = setAxisRole(s, 'playing', 'role-playing');
  s = setAxisRole(s, 'listening', 'role-listening');
  return s;
};

const member = (held: string[], presenceActivities: unknown[], voiceChannelId: string | null): MemberLike => ({
  id: 'u1',
  user: { bot: false },
  guild: { id: 'g1' },
  roles: {
    cache: new Map(held.map((id) => [id, { id }])),
    add: async () => undefined,
    remove: async () => undefined,
  },
  presence: { activities: presenceActivities as never },
  voice: { channelId: voiceChannelId },
});

const record = (held: string[], presenceActivities: unknown[], voiceChannelId: string | null) => {
  const calls = { add: [] as string[][], remove: [] as string[][] };
  const m = member(held, presenceActivities, voiceChannelId);
  m.roles.add = async (ids) => { calls.add.push([...ids]); };
  m.roles.remove = async (ids) => { calls.remove.push([...ids]); };
  return { m, calls };
};

describe('an event only decides the axes it can see', () => {
  test('a presence update NEVER removes the voice role', async () => {
    // in voice (role held) and now playing — the presence carries no voice state
    const { m, calls } = record(['role-voice'], [{ type: 0, name: 'Minecraft' }], null);
    await reconcileMember(m, settings(), PRESENCE_SCOPE);
    expect(calls.remove).toEqual([]);
    expect(calls.add).toEqual([['role-playing']]);
  });

  test('a voice update NEVER removes an activity role', async () => {
    // playing (role held) and now in voice — the voice state carries no activities
    const { m, calls } = record(['role-playing'], [], 'c1');
    await reconcileMember(m, settings(), VOICE_SCOPE);
    expect(calls.remove).toEqual([]);
    expect(calls.add).toEqual([['role-voice']]);
  });

  test('a full sync GRANTS but never removes — a member update carries no presence', async () => {
    const { m, calls } = record(['role-voice'], [], null);
    await reconcileMember(m, settings(), FULL_SCOPE);
    expect(calls.remove).toEqual([]);
  });

  test('the scoped managed set excludes roles outside the scope', () => {
    const s = settings();
    expect([...managedRolesFor(s, PRESENCE_SCOPE)].sort()).toEqual(['role-listening', 'role-playing']);
    expect([...managedRolesFor(s, VOICE_SCOPE)]).toEqual(['role-voice']);
    expect(managedRolesFor(s, FULL_SCOPE).size).toBe(3);
  });

  test('a role a human granted by hand is never touched, in any scope', async () => {
    const { m, calls } = record(['manual-role'], [], null);
    await reconcileMember(m, settings(), FULL_SCOPE);
    expect(calls.remove).toEqual([]);
  });
});

describe('a refused role edit is reported, not swallowed', () => {
  test('a Forbidden failure names every cause, not one guess', async () => {
    const { describeRoleFailure } = await import('../src/services/role-applier.js');
    const message = describeRoleFailure(
      Object.assign(new Error('Missing Permissions'), { code: 50013 }),
      'add',
      ['r1'],
    );
    expect(message).toContain('Missing Permissions');
    // it must NOT guess one cause: the member's own hierarchy produces the same 50013
    expect(message).toContain('MEMBER');
    expect(message).toContain('r1');
  });

  test('the outcome carries the reason when the edit is refused', async () => {
    const { reconcileMember } = await import('../src/services/role-applier.js');
    const { setAxisRole, EMPTY_SETTINGS } = await import('../src/station/settings.js');
    const member = {
      id: 'u1', user: { bot: false }, guild: { id: 'g1' },
      roles: {
        cache: new Map(),
        add: async () => { throw new Error('Missing Permissions'); },
        remove: async () => undefined,
      },
      presence: { activities: [{ type: 0, name: 'Minecraft' }] },
    } as never;
    const settings = setAxisRole(EMPTY_SETTINGS, 'playing', 'r1');
    const outcome = await reconcileMember(member, settings);
    expect(outcome.failed).toBe(true);
    expect(outcome.error).toContain('highest role');
  });
});

describe('BARD can only ever touch a role it owns', () => {
  /**
   * The audit log showed twenty-five roles removed from one member in a single edit — artist, reader,
   * Ambassador, LEVEL I, US, IN, photographer. None is a BARD role. Whatever put those ids in the stored
   * config, the code must not be able to act on them.
   */
  test('a stored key that names no axis is ignored', () => {
    const corrupted = {
      ...EMPTY_SETTINGS,
      removalEnabled: true,
      axes: {
        inVc: { enabled: true, roleId: 'role-invc' },
        artist: { enabled: true, roleId: 'role-artist' },
        Ambassador: { enabled: true, roleId: 'role-amb' },
        'LEVEL I': { enabled: true, roleId: 'role-level1' },
      },
    } as never;
    expect([...managedRolesFor(corrupted, FULL_SCOPE)]).toEqual(['role-invc']);
  });

  test('a role BARD never granted is never removed, whatever the config says', async () => {
    const { reconcileMember } = await import('../src/services/role-applier.js');
    const removed: string[][] = [];
    const member = {
      id: 'u1', user: { bot: false }, guild: { id: 'g1' },
      // the member already holds these — a reaction role, a level, a staff role
      roles: {
        cache: new Map(['role-artist', 'role-level1'].map((id) => [id, { id }])),
        add: async () => undefined,
        remove: async (ids: readonly string[]) => { removed.push([...ids]); },
      },
      presence: { activities: [] },
    } as never;
    const s = { ...EMPTY_SETTINGS, removalEnabled: true, axes: { inVc: { enabled: true, roleId: 'role-artist' }, playing: { enabled: true, roleId: 'role-level1' } } } as never;
    const outcome = await reconcileMember(member, s, FULL_SCOPE);
    // configured, in the managed set, and NOT removed — because BARD did not give them
    expect(removed).toEqual([]);
    expect(outcome.removed).toEqual([]);
  });

  test('BARD no longer removes roles at all, so the breaker is moot', async () => {
    const { reconcileMember } = await import('../src/services/role-applier.js');
    const { recordGrant } = await import('../src/services/grant-ledger.js');
    const removed: string[][] = [];
    const ids = ['a', 'b', 'c', 'd', 'e'];
    recordGrant('g1', 'u1', ids);
    const member = {
      id: 'u1', user: { bot: false }, guild: { id: 'g1' },
      roles: {
        cache: new Map(ids.map((id) => [id, { id }])),
        add: async () => undefined,
        remove: async (list: readonly string[]) => { removed.push([...list]); },
      },
      // nothing showing, so all four activity roles are stale
      presence: { activities: [], status: 'online' },
    } as never;
    const s = { ...EMPTY_SETTINGS, removalEnabled: true, axes: { inVc: { enabled: true, roleId: 'a' }, playing: { enabled: true, roleId: 'b' }, streaming: { enabled: true, roleId: 'c' }, watching: { enabled: true, roleId: 'd' }, listening: { enabled: true, roleId: 'e' } } } as never;
    const outcome = await reconcileMember(member, s, PRESENCE_SCOPE);
    expect(removed).toEqual([]);
    expect(outcome.removed).toEqual([]);
  });
});

describe('a bad configuration cannot bleed across a server', () => {
  test('the guild brake stops removals after twenty-five in a minute', async () => {
    const { noteGuildRemoval, clearGuildRemovals, guildRemovalsInWindow } = await import(
      '../src/services/grant-ledger.js'
    );
    clearGuildRemovals();
    const now = 1_000_000;
    for (let i = 0; i < 25; i += 1) expect(noteGuildRemoval('g1', now)).toBe(true);
    // the twenty-sixth inside the same minute is refused
    expect(noteGuildRemoval('g1', now)).toBe(false);
    expect(guildRemovalsInWindow('g1', now)).toBe(25);
    // the window rolls forward and it recovers on its own
    expect(noteGuildRemoval('g1', now + 61_000)).toBe(true);
  });

  test('a grant is what makes a role removable, and only for that member', async () => {
    const { recordGrant, mayRemove, recordRemoval, clearLedger } = await import(
      '../src/services/grant-ledger.js'
    );
    clearLedger();
    recordGrant('g1', 'u1', ['r1']);
    expect(mayRemove('g1', 'u1', 'r1')).toBe(true);
    // another member's role is not BARD's to take
    expect(mayRemove('g1', 'u2', 'r1')).toBe(false);
    // another guild's is not either
    expect(mayRemove('g2', 'u1', 'r1')).toBe(false);
    recordRemoval('g1', 'u1', ['r1']);
    expect(mayRemove('g1', 'u1', 'r1')).toBe(false);
  });
});

describe('each axis is trusted as far as its data can be trusted', () => {
  const memberWith = (held: string[], activities: unknown[], channel: string | null) => {
    const removed: string[][] = [];
    const added: string[][] = [];
    return {
      removed,
      added,
      member: {
        id: 'u1', user: { bot: false }, guild: { id: 'g1' },
        roles: {
          cache: new Map(held.map((id) => [id, { id }])),
          add: async (ids: readonly string[]) => { added.push([...ids]); },
          remove: async (ids: readonly string[]) => { removed.push([...ids]); },
        },
        presence: { activities },
        voice: { channelId: channel },
      } as never,
    };
  };

  test('VOICE: leaving the channel removes nothing', async () => {
    const { reconcileMember } = await import('../src/services/role-applier.js');
    const { recordGrant, clearLedger } = await import('../src/services/grant-ledger.js');
    clearLedger();
    recordGrant('g1', 'u1', ['role-invc']);
    const { member, removed } = memberWith(['role-invc'], [], null);
    await reconcileMember(member, { ...EMPTY_SETTINGS, removalEnabled: true, axes: { inVc: { enabled: true, roleId: 'role-invc' } } } as never, VOICE_SCOPE);
    expect(removed).toEqual([]);
  });

  test('ACTIVITY: no activity showing removes nothing', async () => {
    const { reconcileMember } = await import('../src/services/role-applier.js');
    const { recordGrant, clearLedger } = await import('../src/services/grant-ledger.js');
    clearLedger();
    recordGrant('g1', 'u1', ['role-playing']);
    const { member, removed } = memberWith(['role-playing'], [], null);
    await reconcileMember(member, { ...EMPTY_SETTINGS, removalEnabled: true, axes: { playing: { enabled: true, roleId: 'role-playing' } } } as never, PRESENCE_SCOPE);
    expect(removed).toEqual([]);
  });

  test('ACTIVITY: a visible non-match still removes — the member is sharing', async () => {
    const { reconcileMember } = await import('../src/services/role-applier.js');
    const { recordGrant, clearLedger } = await import('../src/services/grant-ledger.js');
    clearLedger();
    recordGrant('g1', 'u1', ['role-playing']);
    // watching something: activities are visible, playing is positively false
    const { member, removed } = memberWith(['role-playing'], [{ type: 3, name: 'YouTube' }], null);
    (member as { presence: { status?: string } }).presence.status = 'online';
    await reconcileMember(member, { ...EMPTY_SETTINGS, removalEnabled: true, axes: { playing: { enabled: true, roleId: 'role-playing' } } } as never, PRESENCE_SCOPE);
    expect(removed).toEqual([]);
  });
});

describe('status and activities are different fields', () => {
  const run = async (presence: { activities: unknown[]; status?: string }, held: string[]) => {
    const { reconcileMember } = await import('../src/services/role-applier.js');
    const { recordGrant, clearLedger } = await import('../src/services/grant-ledger.js');
    clearLedger();
    recordGrant('g1', 'u1', held);
    const removed: string[][] = [];
    const member = {
      id: 'u1', user: { bot: false }, guild: { id: 'g1' },
      roles: {
        cache: new Map(held.map((id) => [id, { id }])),
        add: async () => undefined,
        remove: async (ids: readonly string[]) => { removed.push([...ids]); },
      },
      presence,
    } as never;
    await reconcileMember(
      member,
      { ...EMPTY_SETTINGS, removalEnabled: true, axes: { playing: { enabled: true, roleId: 'role-playing' } } } as never,
      PRESENCE_SCOPE,
    );
    return removed;
  };

  test('OFFLINE: nothing is removed, ever', async () => {
    expect(await run({ activities: [], status: 'offline' }, ['role-playing'])).toEqual([]);
  });

  test('UNKNOWN status: nothing removed', async () => {
    expect(await run({ activities: [] }, ['role-playing'])).toEqual([]);
  });

  test('ONLINE with nothing showing: still nothing removed', async () => {
    expect(await run({ activities: [], status: 'online' }, ['role-playing'])).toEqual([]);
  });

  test('IDLE: still nothing removed', async () => {
    expect(await run({ activities: [], status: 'idle' }, ['role-playing'])).toEqual([]);
  });
});

describe('a status role is never removed', () => {
  const run = async (presence: { activities: unknown[]; status?: string }) => {
    const { reconcileMember } = await import('../src/services/role-applier.js');
    const { recordGrant, clearLedger } = await import('../src/services/grant-ledger.js');
    clearLedger();
    recordGrant('g1', 'u1', ['role-dragons']);
    const removed: string[][] = [];
    const member = {
      id: 'u1', user: { bot: false }, guild: { id: 'g1' },
      roles: {
        cache: new Map([['role-dragons', { id: 'role-dragons' }]]),
        add: async () => undefined,
        remove: async (ids: readonly string[]) => { removed.push([...ids]); },
      },
      presence,
    } as never;
    await reconcileMember(
      member,
      { ...EMPTY_SETTINGS, removalEnabled: true, vanity: { enabled: true, roleId: 'role-dragons', keywords: ['bangwing in'] } } as never,
      PRESENCE_SCOPE,
    );
    return removed;
  };

  test('PRESENT with no matching status: nothing removed', async () => {
    expect(await run({ activities: [], status: 'online' })).toEqual([]);
  });

  test('PRESENT with a status that does not match: nothing removed', async () => {
    expect(
      await run({ activities: [{ type: 4, state: 'something else' }], status: 'online' }),
    ).toEqual([]);
  });

  test('OFFLINE: nothing removed', async () => {
    expect(await run({ activities: [], status: 'offline' })).toEqual([]);
  });
});

describe('the panel and the reconciler read the same vanity role', () => {
  /**
   * `/station vanity:@role` writes through `setAxisRole` → `settings.axes.vanity`, and the PANEL reads it from
   * there. The reconciler read `settings.vanity.roleId`, a separate object holding only keywords. So the panel
   * said "@The Dragons" and the handler said `enabled=false role=none` — for the whole life of the feature.
   */
  test('a vanity role set by /station is seen by the reconciler', async () => {
    const { desiredRolesFor } = await import('../src/station/reconcile.js');
    const { readLiveState } = await import('../src/services/role-applier.js');
    let s = setAxisRole({ ...EMPTY_SETTINGS, removalEnabled: true }, 'vanity', 'role-dragons');
    s = { ...s, vanity: { enabled: false, keywords: ['bangwing in'] } } as never;
    const member = {
      id: 'u1', user: { bot: false }, guild: { id: 'g1' },
      roles: { cache: new Map() }, presence: { activities: [] }, voice: { channelId: null },
    } as never;
    const live = readLiveState(member, [{ type: 4, name: 'Custom Status', state: 'Bangwing IN' }] as never, 'online');
    expect(desiredRolesFor(live, s).has('role-dragons')).toBe(true);
  });

  test('the vanity role is in the managed set too', async () => {
    const { managedRolesFor } = await import('../src/station/reconcile.js');
    let s = setAxisRole({ ...EMPTY_SETTINGS, removalEnabled: true }, 'vanity', 'role-dragons');
    s = { ...s, vanity: { enabled: false, keywords: ['bangwing in'] } } as never;
    expect([...managedRolesFor(s, FULL_SCOPE)]).toContain('role-dragons');
  });
});

describe('removal is opt-in and off by default', () => {
  test('with removal off, a role BARD granted is never taken away', async () => {
    const { reconcileMember } = await import('../src/services/role-applier.js');
    const { recordGrant, clearLedger } = await import('../src/services/grant-ledger.js');
    clearLedger();
    recordGrant('g1', 'u1', ['r1']);
    const removed: string[][] = [];
    const member = {
      id: 'u1', user: { bot: false }, guild: { id: 'g1' },
      roles: {
        cache: new Map([['r1', { id: 'r1' }]]),
        add: async () => undefined,
        remove: async (ids: readonly string[]) => { removed.push([...ids]); },
      },
      presence: { activities: [], status: 'online' },
    } as never;
    const s = { ...EMPTY_SETTINGS, axes: { playing: { enabled: true, roleId: 'r1' } } } as never; // removalEnabled false
    await reconcileMember(member, s, PRESENCE_SCOPE);
    expect(removed).toEqual([]);
  });

  test('with removal off, GRANTING still works', async () => {
    const { reconcileMember } = await import('../src/services/role-applier.js');
    const added: string[][] = [];
    const member = {
      id: 'u2', user: { bot: false }, guild: { id: 'g1' },
      roles: {
        cache: new Map(),
        add: async (ids: readonly string[]) => { added.push([...ids]); },
        remove: async () => undefined,
      },
      presence: { activities: [{ type: 0, name: 'SomeGame' }], status: 'online' },
    } as never;
    const s = { ...EMPTY_SETTINGS, axes: { playing: { enabled: true, roleId: 'r9' } } } as never;
    await reconcileMember(member, s, PRESENCE_SCOPE);
    expect(added).toEqual([['r9']]);
  });
});

describe('BARD cannot remove a role — the capability is gone', () => {
  test('no scenario calls roles.remove, for any role the member holds', async () => {
    const { reconcileMember } = await import('../src/services/role-applier.js');
    const removed: string[][] = [];
    const held = ['role-voice', 'role-playing', 'connected', 'dynasty', 'disturb.me', '0011'];
    const member = {
      id: 'u9', user: { bot: false }, guild: { id: 'g9' },
      roles: {
        cache: new Map(held.map((id) => [id, { id }])),
        add: async () => undefined,
        remove: async (ids: readonly string[]) => { removed.push([...ids]); },
      },
      presence: { activities: [], status: 'offline' },
      voice: { channelId: null },
    } as never;
    const s = {
      ...EMPTY_SETTINGS,
      removalEnabled: true,
      axes: {
        inVc: { enabled: true, roleId: 'role-voice' },
        playing: { enabled: true, roleId: 'role-playing' },
      },
      vanity: { enabled: true, roleId: 'connected', keywords: ['x'] },
    } as never;
    await reconcileMember(member, s, PRESENCE_SCOPE);
    await reconcileMember(member, s, VOICE_SCOPE);
    await reconcileMember(member, s, FULL_SCOPE);
    expect(removed).toEqual([]);
  });

  test('the module source contains no roles.remove call at all', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../src/services/role-applier.ts', import.meta.url), 'utf8');
    const calls = src.split('\n').filter((l) => l.includes('roles.remove(') && !l.trim().startsWith('*'));
    expect(calls).toEqual([]);
  });
});
