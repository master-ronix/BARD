import { describe, expect, test } from 'vitest';
import {
  desiredRoleIds,
  diffRoles,
  isConfigured,
  managedRoleIds,
  statusAdvertisesServer,
  type PresenceFacts,
  type RoleMapping,
} from '../src/services/role-reconciler.js';

const mapping: RoleMapping = {
  gamingRoleId: 'g',
  watchingRoleId: 'w',
  streamingRoleId: 's',
  listeningRoleId: 'l',
  humanVoiceRoleId: 'hv',
  botVoiceRoleId: 'bv',
  statusMatchRoleId: 'st',
  statusKeywords: ['nova', 'team'],
  manageBots: false,
};

const facts = (over: Partial<PresenceFacts> = {}): PresenceFacts => ({
  isBot: false,
  inVoice: false,
  playing: false,
  watching: false,
  streaming: false,
  listening: false,
  customStatus: '',
  ...over,
});

describe('statusAdvertisesServer', () => {
  test('matches a whole keyword', () => {
    expect(statusAdvertisesServer('playing on Nova tonight', ['nova'])).toBe(true);
  });
  test('does not match a substring of a longer word', () => {
    expect(statusAdvertisesServer('innovative ideas', ['nova'])).toBe(false);
    expect(statusAdvertisesServer('boysenberry jam', ['boys'])).toBe(false);
  });
  test('refuses a keyword shorter than three characters', () => {
    expect(statusAdvertisesServer('a', ['a'])).toBe(false);
  });
  test('refuses an empty status', () => {
    expect(statusAdvertisesServer('   ', ['nova'])).toBe(false);
  });
});

describe('desiredRoleIds', () => {
  test('an unmapped axis contributes nothing', () => {
    const partial = { ...mapping, gamingRoleId: null };
    expect(desiredRoleIds(facts({ playing: true }), partial).size).toBe(0);
  });
  test('each activity maps independently', () => {
    expect([...desiredRoleIds(facts({ playing: true, streaming: true }), mapping)].sort()).toEqual(['g', 's']);
  });
  test('bots take the bot voice role only when the guild manages bots', () => {
    expect(desiredRoleIds(facts({ isBot: true, inVoice: true }), mapping).size).toBe(0);
    expect([...desiredRoleIds(facts({ isBot: true, inVoice: true }), { ...mapping, manageBots: true })]).toEqual(['bv']);
  });
  test('a bot never receives the status role', () => {
    expect(desiredRoleIds(facts({ isBot: true, customStatus: 'nova' }), mapping).size).toBe(0);
  });
});

describe('diffRoles', () => {
  const managed = managedRoleIds(mapping);
  test('adds what is missing and removes only what it manages', () => {
    const delta = diffRoles(new Set(['g']), [{ id: 'g' }, { id: 'w' }, { id: 'manual' }], managed);
    expect(delta.add).toEqual([]);
    expect(delta.remove).toEqual(['w']);
  });
  test('a manually granted role is never removed', () => {
    const delta = diffRoles(new Set<string>(), [{ id: 'manual' }], managed);
    expect(delta.remove).toEqual([]);
  });
  test('an empty mapping manages nothing', () => {
    expect(managedRoleIds({ ...mapping, gamingRoleId: null, watchingRoleId: null, streamingRoleId: null, listeningRoleId: null, humanVoiceRoleId: null, botVoiceRoleId: null, statusMatchRoleId: null }).size).toBe(0);
  });
  test('is idempotent: the same inputs give the same, sorted delta', () => {
    const a = diffRoles(new Set(['s', 'g']), [], managed);
    const b = diffRoles(new Set(['g', 's']), [], managed);
    expect(a).toEqual(b);
    expect(a.add).toEqual(['g', 's']);
  });
});

describe('isConfigured', () => {
  test('false when nothing is mapped', () => {
    expect(isConfigured({ ...mapping, gamingRoleId: null, watchingRoleId: null, streamingRoleId: null, listeningRoleId: null, humanVoiceRoleId: null, botVoiceRoleId: null, statusMatchRoleId: null })).toBe(false);
  });
  test('true when one axis is mapped', () => {
    expect(isConfigured(mapping)).toBe(true);
  });
});
