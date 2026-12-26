import { describe, expect, test } from 'vitest';
import { PRESENCE_SCOPE, desiredRolesFor, managedRolesFor, toRoleMapping } from '../src/station/reconcile.js';
import { readLiveState, reconcileMember, type MemberLike } from '../src/services/role-applier.js';
import { EMPTY_SETTINGS, setAxisRole, setGameRole, toggleAxis, type BardSettings } from '../src/station/settings.js';

const base = (over: Partial<BardSettings> = {}): BardSettings => ({ ...EMPTY_SETTINGS, removalEnabled: true, removalEnabled: true, ...over });
const state = (over: Record<string, unknown> = {}) => ({
  isBot: false, inVoice: false, playing: false, watching: false,
  streaming: false, listening: false, customStatus: '', ...over,
});

describe('settings become a mapping', () => {
  test('a role only applies when the axis is BOTH enabled and mapped', () => {
    // configured but switched off by hand — the only way to be mapped and inert now that assigning enables
    const off = { ...base(), axes: { playing: { enabled: false, roleId: 'r1' } } };
    expect(toRoleMapping(off).gamingRoleId).toBeNull();
    expect(desiredRolesFor(state({ playing: true }), off).size).toBe(0);

    const on = setAxisRole(base(), 'playing', 'r1');               // assigning enables it
    expect(desiredRolesFor(state({ playing: true }), on).has('r1')).toBe(true);
  });
});

describe('what a member should hold', () => {
  test('each axis contributes independently', () => {
    let s = base();
    s = setAxisRole(s, 'inVc', 'v1');
    s = setAxisRole(s, 'streaming', 's1');
    expect([...desiredRolesFor(state({ inVoice: true, streaming: true }), s)].sort()).toEqual(['s1', 'v1']);
  });

  test('a game role applies only for the game they are running', () => {
    let s = base();
    s = setGameRole(s, 'minecraft', 'mc1');
    s = { ...s, games: { minecraft: { enabled: true, roleId: 'mc1' } } };
    // the work is suspended: no per-game role is desired, for any game
    expect(desiredRolesFor(state({ playing: true, activityName: 'Minecraft' }), s).has('mc1')).toBe(false);
    expect(desiredRolesFor(state({ playing: true, activityName: 'Terraria' }), s).has('mc1')).toBe(false);
  });

  test('the vanity role needs an enabled axis, a role, and a matching keyword', () => {
    const s: BardSettings = { ...base(), vanity: { enabled: true, roleId: 'van1', keywords: ['nova'] } };
    expect(desiredRolesFor(state({ customStatus: 'repping Nova tonight' }), s).has('van1')).toBe(true);
    expect(desiredRolesFor(state({ customStatus: 'innovative' }), s).has('van1')).toBe(false);
    const off = { ...s, vanity: { ...s.vanity, enabled: false } };
    expect(desiredRolesFor(state({ customStatus: 'nova' }), off).has('van1')).toBe(false);
  });

  test('a bot never receives the vanity role', () => {
    const s: BardSettings = { ...base(), vanity: { enabled: true, roleId: 'van1', keywords: ['nova'] } };
    expect(desiredRolesFor(state({ isBot: true, customStatus: 'nova' }), s).has('van1')).toBe(false);
  });

  test('the managed set is every configured role, and nothing else', () => {
    let s = base();
    s = setAxisRole(s, 'playing', 'r1');
    s = setGameRole(s, 'minecraft', 'mc1');          // GAMING SUSPENDED — not managed
    // a vanity role is read from `axes.vanity`, which is where /station writes it
    s = setAxisRole(s, 'vanity', 'van1');
    s = { ...s, vanity: { enabled: true, keywords: ['nova'] } } as never;
    expect([...managedRolesFor(s)].sort()).toEqual(['r1', 'van1']);
    // and with NO keywords it is not configured at all
    const noKeywords = { ...s, vanity: { enabled: true, keywords: [] } } as never;
    expect([...managedRolesFor(noKeywords)].sort()).toEqual(['r1']);
  });
});

describe('reading the gateway payload', () => {
  test('activity types map to the facts', () => {
    const member = {
      id: 'u1', user: { bot: false }, guild: { id: 'g1' }, roles: { cache: new Map(), add: async () => {}, remove: async () => {} },
      presence: { activities: [ { type: 0, name: 'Minecraft' }, { type: 3, name: 'a film' }, { type: 4, name: 'Custom Status', state: 'vibing' } ] },
      voice: { channelId: 'c1' },
    } as MemberLike;
    const s = readLiveState(member);
    expect(s.playing).toBe(true);
    expect(s.watching).toBe(true);
    expect(s.inVoice).toBe(true);
    expect(s.customStatus).toBe('vibing');
    expect(s.activityName).toBe('Minecraft');
  });

  test('a member with no presence at all reads as idle rather than throwing', () => {
    const member = { id: 'u1', user: { bot: false }, guild: { id: 'g1' }, roles: { cache: new Map(), add: async () => {}, remove: async () => {} } } as MemberLike;
    expect(readLiveState(member).playing).toBe(false);
  });
});

describe('applying a delta', () => {
  const fakeMember = (held: string[]) => {
    const calls: { add: string[][]; remove: string[][] } = { add: [], remove: [] };
    const member: MemberLike = {
      id: 'u1', user: { bot: false }, guild: { id: 'g1' },
      roles: {
        cache: new Map(held.map((id) => [id, { id }])),
        add: async (id: string) => { calls.add.push([id]); },
        remove: async (id: string) => { calls.remove.push([id]); },
      },
      presence: { activities: [{ type: 0, name: 'Minecraft' }] },
    };
    return { member, calls };
  };

  test('adds what is missing', async () => {
    let s = base();
    s = setAxisRole(s, 'playing', 'r1');
    const { member, calls } = fakeMember([]);
    await reconcileMember(member, s);
    expect(calls.add).toEqual([['r1']]);
  });

  test('never removes a role it does not manage', async () => {
    let s = base();
    s = setAxisRole(s, 'playing', 'r1');
    const { member, calls } = fakeMember(['manual-role']);
    await reconcileMember(member, s);
    expect(calls.remove).toEqual([]);
    expect(calls.add).toEqual([['r1']]);
  });

  test('removes a managed role the member should no longer hold', async () => {
    let s = base();
    s = setAxisRole(s, 'playing', 'r1');
    const { member, calls } = fakeMember(['r1']);
    // BARD granted it in this process, so BARD may take it back
    const { recordGrant } = await import('../src/services/grant-ledger.js');
    recordGrant('g1', member.id, ['r1']);
    // ACTIVITY IS VISIBLE and the member is positively not playing: watching something else. An EMPTY
    // activities array would be indistinguishable from Activity Sharing hiding it, and would remove nothing.
    member.presence = { activities: [{ type: 3, name: 'YouTube' }], status: 'online' };
    await reconcileMember(member, s, PRESENCE_SCOPE);
    expect(calls.remove).toEqual([['r1']]);
  });

  test('an empty delta makes no API calls at all', async () => {
    const { member, calls } = fakeMember([]);
    await reconcileMember(member, EMPTY_SETTINGS);
    expect(calls.add).toEqual([]);
    expect(calls.remove).toEqual([]);
  });
});

describe('configuring a role is enough — the axis switches on', () => {
  /**
   * The bug the owner hit: `/station in-voice:@role` wrote the role but left `enabled: false`, so the axis did
   * nothing, the panel showed the role as if configured, and joining voice assigned nothing.
   */
  test('setAxisRole enables the axis', () => {
    const s = setAxisRole(EMPTY_SETTINGS, 'inVc', 'r1');
    expect(s.axes['inVc']).toEqual({ enabled: true, roleId: 'r1' });
  });

  test('setGameRole enables the game', () => {
    const s = setGameRole(EMPTY_SETTINGS, 'minecraft', 'mc1');
    expect(s.games['minecraft']).toEqual({ enabled: true, roleId: 'mc1' });
  });

  test('a role set from /station is actually granted when the member is in voice', () => {
    const s = setAxisRole(EMPTY_SETTINGS, 'inVc', 'r1');
    expect(desiredRolesFor(state({ inVoice: true }), s).has('r1')).toBe(true);
  });

  test('clearing the role keeps the axis but stops granting it', () => {
    const cleared = setAxisRole(setAxisRole(EMPTY_SETTINGS, 'inVc', 'r1'), 'inVc', undefined);
    expect(desiredRolesFor(state({ inVoice: true }), cleared).has('r1')).toBe(false);
  });

  test('the toggle can still switch a configured axis off', () => {
    const off = toggleAxis(setAxisRole(EMPTY_SETTINGS, 'inVc', 'r1'), 'inVc', false);
    expect(off.axes['inVc']?.enabled).toBe(false);
    expect(desiredRolesFor(state({ inVoice: true }), off).size).toBe(0);
  });
});
