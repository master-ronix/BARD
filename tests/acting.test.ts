import { describe, expect, test } from 'vitest';
import { desiredRolesFor, managedRolesFor, toRoleMapping } from '../src/station/reconcile.js';
import { readLiveState, reconcileMember, type MemberLike } from '../src/services/role-applier.js';
import { EMPTY_SETTINGS, setAxisRole, setGameRole, toggleAxis, type BardSettings } from '../src/station/settings.js';

const base = (over: Partial<BardSettings> = {}): BardSettings => ({ ...EMPTY_SETTINGS, ...over });
const state = (over: Record<string, unknown> = {}) => ({
  isBot: false, inVoice: false, playing: false, watching: false,
  streaming: false, listening: false, customStatus: '', ...over,
});

describe('settings become a mapping', () => {
  test('a role only applies when the axis is BOTH enabled and mapped', () => {
    const mapped = setAxisRole(base(), 'playing', 'r1');           // mapped, not enabled
    expect(toRoleMapping(mapped).gamingRoleId).toBeNull();
    const on = toggleAxis(mapped, 'playing', false);                // now enabled too
    expect(desiredRolesFor(state({ playing: true }), on).has('r1')).toBe(true);
    expect(desiredRolesFor(state({ playing: true }), mapped).size).toBe(0);
  });
});

describe('what a member should hold', () => {
  test('each axis contributes independently', () => {
    let s = base();
    s = toggleAxis(setAxisRole(s, 'inVc', 'v1'), 'inVc', false);
    s = toggleAxis(setAxisRole(s, 'streaming', 's1'), 'streaming', false);
    expect([...desiredRolesFor(state({ inVoice: true, streaming: true }), s)].sort()).toEqual(['s1', 'v1']);
  });

  test('a game role applies only for the game they are running', () => {
    let s = base();
    s = setGameRole(s, 'minecraft', 'mc1');
    s = { ...s, games: { minecraft: { enabled: true, roleId: 'mc1' } } };
    expect(desiredRolesFor(state({ playing: true, activityName: 'Minecraft' }), s).has('mc1')).toBe(true);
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
    s = setGameRole(s, 'minecraft', 'mc1');
    s = { ...s, vanity: { enabled: true, roleId: 'van1', keywords: [] } };
    expect([...managedRolesFor(s)].sort()).toEqual(['mc1', 'r1', 'van1']);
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
        add: async (ids) => { calls.add.push([...ids]); },
        remove: async (ids) => { calls.remove.push([...ids]); },
      },
      presence: { activities: [{ type: 0, name: 'Minecraft' }] },
    };
    return { member, calls };
  };

  test('adds what is missing', async () => {
    let s = base();
    s = toggleAxis(setAxisRole(s, 'playing', 'r1'), 'playing', false);
    const { member, calls } = fakeMember([]);
    await reconcileMember(member, s);
    expect(calls.add).toEqual([['r1']]);
  });

  test('never removes a role it does not manage', async () => {
    let s = base();
    s = toggleAxis(setAxisRole(s, 'playing', 'r1'), 'playing', false);
    const { member, calls } = fakeMember(['manual-role']);
    await reconcileMember(member, s);
    expect(calls.remove).toEqual([]);
    expect(calls.add).toEqual([['r1']]);
  });

  test('removes a managed role the member should no longer hold', async () => {
    let s = base();
    s = toggleAxis(setAxisRole(s, 'playing', 'r1'), 'playing', false);
    const { member, calls } = fakeMember(['r1']);
    member.presence = { activities: [] };            // no longer playing
    await reconcileMember(member, s);
    expect(calls.remove).toEqual([['r1']]);
  });

  test('an empty delta makes no API calls at all', async () => {
    const { member, calls } = fakeMember([]);
    await reconcileMember(member, EMPTY_SETTINGS);
    expect(calls.add).toEqual([]);
    expect(calls.remove).toEqual([]);
  });
});
