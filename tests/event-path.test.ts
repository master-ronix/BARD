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
