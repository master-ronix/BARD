import { describe, expect, test } from 'vitest';
import { bardEvents } from '../src/events/bard.events.js';

/**
 * Every handler must find the member in the payload Discord actually sends.
 *
 * `presenceUpdate` gives two Presences and `voiceStateUpdate` gives two Voice States; both carry the member at
 * `.member`. Looking for `roles` on the payload itself found nothing, so two of the four handlers did nothing
 * and no status role was ever assigned.
 */
const seen: string[] = [];
const store = {
  read: async () => {
    seen.push('read');
    return { axes: { inVc: { enabled: true, roleId: 'r1' } } };
  },
  write: async () => undefined,
};
// the module captures its surface in onLoad
import { captureWriter, CONFIG_WRITER_TOKEN } from '../src/station/writer.js';
captureWriter({ tryResolve: (t: symbol) => (t === CONFIG_WRITER_TOKEN ? store : undefined) });

const member = (id: string) => ({
  id,
  user: { bot: false },
  guild: { id: 'g1' },
  roles: { cache: new Map(), add: async () => undefined, remove: async () => undefined },
  presence: { activities: [] },
  voice: { channelId: 'c1' },
});

describe('the member is found in every payload shape', () => {
  test('presenceUpdate: a Presence carries its member at .member', async () => {
    seen.length = 0;
    const handler = bardEvents.find((e) => e.event === 'presenceUpdate');
    await handler?.handle({ member: member('u1') }, { member: member('u1') });
    expect(seen.length).toBeGreaterThan(0);
  });

  test('voiceStateUpdate: a VoiceState carries its member at .member', async () => {
    seen.length = 0;
    const handler = bardEvents.find((e) => e.event === 'voiceStateUpdate');
    await handler?.handle({ member: member('u1') }, { member: member('u1') });
    expect(seen.length).toBeGreaterThan(0);
  });

  test('guildMemberUpdate: a member payload carries its roles directly', async () => {
    seen.length = 0;
    const handler = bardEvents.find((e) => e.event === 'guildMemberUpdate');
    await handler?.handle(member('u1'), member('u1'));
    expect(seen.length).toBeGreaterThan(0);
  });

  test('guildMemberAdd: likewise', async () => {
    seen.length = 0;
    const handler = bardEvents.find((e) => e.event === 'guildMemberAdd');
    await handler?.handle(member('u1'));
    expect(seen.length).toBeGreaterThan(0);
  });

  test('a payload with no member is skipped, not thrown on', async () => {
    seen.length = 0;
    const handler = bardEvents.find((e) => e.event === 'presenceUpdate');
    await handler?.handle(null, undefined);
    expect(seen.length).toBe(0);
  });
});
