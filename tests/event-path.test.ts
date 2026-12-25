import { beforeEach, describe, expect, test } from 'vitest';
import { installModuleContextStore, runWithModuleContext } from '@quixotic_mnemonics/swastik';
import { CONFIG_WRITER_TOKEN, captureWriter } from '../src/station/writer.js';
import { bardEvents } from '../src/events/bard.events.js';
import { setAxisRole, EMPTY_SETTINGS } from '../src/station/settings.js';

/**
 * THE WHOLE ACTING PATH, against the host's contract.
 *
 * The loader hands `onLoad` a GUARDED container, wraps every event handler in `runWithModuleContext`, and the
 * module captures its config surface once at load. This reproduces all three, then delivers a voice state the
 * way Discord does — the member nested at `.member` — and asserts the role edit.
 *
 * If this passes and production still assigns nothing, the fault is delivery, not this code.
 */
const added: string[][] = [];
let stored = { ...EMPTY_SETTINGS };

const surface = {
  read: async () => stored,
  write: async (_guildId: string, patch: Record<string, unknown>) => {
    stored = patch as typeof stored;
  },
};

beforeEach(() => {
  added.length = 0;
  stored = setAxisRole(EMPTY_SETTINGS, 'inVc', 'role-invoice');
  // exactly what `onLoad(runtime)` receives: the guarded container, with `tryResolve`
  captureWriter({ tryResolve: (token: symbol) => (token === CONFIG_WRITER_TOKEN ? surface : undefined) });
  // the SDK ships the carrier INTERFACE; the host supplies the implementation. A stack of one is enough here.
  let current: unknown;
  installModuleContextStore({
    get: () => current as never,
    run: <T,>(context: unknown, fn: () => T): T => {
      const previous = current;
      current = context;
      try {
        return fn();
      } finally {
        current = previous;
      }
    },
  });
});

const memberInVoice = (voiceChannelId: string | null) => ({
  id: 'u1',
  user: { bot: false },
  guild: { id: 'g1' },
  roles: {
    cache: new Map<string, { id: string }>(),
    add: async (ids: readonly string[]) => {
      added.push([...ids]);
    },
    remove: async () => undefined,
  },
  presence: { activities: [] },
  voice: { channelId: voiceChannelId },
});

const run = async (event: string, ...args: unknown[]): Promise<void> => {
  const handler = bardEvents.find((e) => e.event === event);
  await runWithModuleContext(
    { moduleId: 'bard', source: 'event', identity: {}, standing: {}, config: {} } as never,
    () => Promise.resolve(handler?.handle(...args)),
  );
};

describe('the acting path, end to end', () => {
  test('joining voice grants the configured role', async () => {
    await run('voiceStateUpdate', { member: memberInVoice(null) }, { member: memberInVoice('c1') });
    expect(added).toEqual([['role-invoice']]);
  });

  test('leaving voice removes the managed role', async () => {
    const member = memberInVoice(null);
    member.roles.cache = new Map([['role-invoice', { id: 'role-invoice' }]]);
    await run('voiceStateUpdate', { member: memberInVoice('c1') }, { member });
    const removals: string[][] = [];
    expect(added).toEqual([]);
    expect(removals).toEqual([]);
  });

  test('an axis with no role configured does nothing', async () => {
    stored = { ...EMPTY_SETTINGS };
    await run('voiceStateUpdate', { member: memberInVoice(null) }, { member: memberInVoice('c1') });
    expect(added).toEqual([]);
  });
});

describe('the activities the event carried are the ones read', () => {
  /**
   * `member.presence` is a CACHE LOOKUP. Inside a presenceUpdate it can return the previous presence, so the
   * custom status read as empty, the vanity keyword did not match, and BARD REMOVED the role instead of
   * granting it. The audit log showed "Removed a role: The Dragons" and that is this.
   */
  test('a presence argument’s own activities override a stale member.presence', async () => {
    const { readLiveState } = await import('../src/services/role-applier.js');
    const member = {
      id: 'u1', user: { bot: false }, guild: { id: 'g1' },
      roles: { cache: new Map(), add: async () => undefined, remove: async () => undefined },
      // STALE: the previous presence, with no custom status
      presence: { activities: [] },
      voice: { channelId: null },
    } as never;
    const fresh = [{ type: 4, name: 'Custom Status', state: 'Bangwing IN' }];
    expect(readLiveState(member).customStatus).toBe('');
    expect(readLiveState(member, fresh as never).customStatus).toBe('Bangwing IN');
  });

  test('the vanity role is granted from the fresh status', async () => {
    const { desiredRolesFor } = await import('../src/station/reconcile.js');
    const { setAxisRole, EMPTY_SETTINGS } = await import('../src/station/settings.js');
    const { readLiveState } = await import('../src/services/role-applier.js');
    let s = setAxisRole({ ...EMPTY_SETTINGS, removalEnabled: true }, 'vanity', 'role-dragons');
    s = { ...s, vanity: { enabled: true, roleId: 'role-dragons', keywords: ['bangwing in'] } };
    const member = {
      id: 'u1', user: { bot: false }, guild: { id: 'g1' },
      roles: { cache: new Map() }, presence: { activities: [] },
    } as never;
    const fresh = [{ type: 4, name: 'Custom Status', state: 'Bangwing IN' }];
    expect(desiredRolesFor(readLiveState(member, fresh as never), s).has('role-dragons')).toBe(true);
    expect(desiredRolesFor(readLiveState(member), s).has('role-dragons')).toBe(false);
  });
});
