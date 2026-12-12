import { beforeEach, describe, expect, test } from 'vitest';
import { captureWriter, CONFIG_WRITER_TOKEN } from '../src/station/writer.js';
import { stationCommand } from '../src/commands/station.js';
import { gamingCommand } from '../src/commands/gaming.js';
import { vanityCommand } from '../src/commands/vanity.js';

/**
 * What a command returns is what the router renders, and the router reads `declaredResponse.data.blocks`.
 *
 * A page builds the blocks (it is the only place that knows the invoker and can resolve icons); the command
 * passes that page data through untouched when it has nothing of its own to say. A filled `/station` returns a
 * CONFIRMATION instead, never the panel.
 */
const fakeSurface = { read: async () => ({}), write: async () => undefined };

beforeEach(() => {
  captureWriter({ tryResolve: (token: symbol) => (token === CONFIG_WRITER_TOKEN ? fakeSurface : undefined) });
});

const pageData = { blocks: [{ kind: 'text', content: 'x' }], lines: ['summary'] };
const interaction = { options: { getRole: () => null } } as never;
const context = { identity: { guildId: 'g1' }, config: {}, module: {}, data: pageData } as never;

describe('a command passes the page data through, unchanged', () => {
  for (const [name, command] of [['gaming', gamingCommand], ['vanity', vanityCommand]] as const) {
    test(`/${name} returns the page's blocks and lines`, async () => {
      const out = (await command.execute(interaction, context)) as unknown as { page?: string; data?: Record<string, unknown> };
      expect(out.page).toBe(name);
      expect(out.data?.['blocks']).toEqual(pageData.blocks);
      expect(out.data?.['lines']).toEqual(pageData.lines);
    });
  }

  test('/station with no options returns the panel', async () => {
    const out = (await stationCommand.execute(interaction, context)) as unknown as { data?: Record<string, unknown> };
    expect(out.data?.['blocks']).toEqual(pageData.blocks);
  });
});

describe('/station with options answers with a confirmation, not the panel', () => {
  test('the reply lists every assigned role and carries no blocks', async () => {
    const withRoles = {
      options: {
        getRole: (name: string) =>
          name === 'in-voice' ? { id: 'r-voice' } : name === 'playing' ? { id: 'r-play' } : null,
      },
    } as never;
    const out = (await stationCommand.execute(withRoles, context)) as unknown as {
      data?: { lines?: string[]; blocks?: unknown };
    };
    expect(out.data?.['blocks']).toBeUndefined();
    const text = (out.data?.['lines'] ?? []).join('\n');
    expect(text).toContain('2 roles updated');
    expect(text).toContain('<@&r-voice>');
    expect(text).toContain('<@&r-play>');
  });
});
