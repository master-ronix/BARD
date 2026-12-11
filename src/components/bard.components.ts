import { actionRow, roleSelect, textInputModal } from '@quixotic_mnemonics/swastik';
import { gameFor, GAMES } from '../station/axes.js';
import { gamingBlocks, stationBlocks, vanityBlocks } from '../station/blocks.js';
import {
  addKeyword,
  parseSettings,
  removeKeyword,
  setGameRole,
  toggleAxis,
  MAX_KEYWORD_LENGTH,
  type BardSettings,
} from '../station/settings.js';
import { requireSurface } from '../station/writer.js';

/**
 * The controls behind the three panels.
 *
 * Every handler answers with BLOCKS rather than a message, so the framework frames the re-render exactly as
 * it framed the first render (UR-20261124-203). A change that cannot be applied answers with a notice
 * instead, which is the private grammar the owner asked for on every mutation.
 */
export interface BardComponentHandler {
  readonly customIdPrefix: string;
  readonly ack?: 'update' | 'ephemeral' | 'none';
  readonly permissions?: { readonly rbac?: 'RESTRICTED' | 'MEMBER' | 'HELPER' | 'MOD' | 'ADMIN' | 'OWNER' };
  readonly deniedReason?: string;
  readonly build: (invocation: {
    readonly customId: string;
    readonly params: readonly string[];
    readonly guildId?: string;
    readonly values?: readonly string[];
    readonly fields?: Readonly<Record<string, string>>;
  }) => Promise<unknown>;
}

const blocks = (b: readonly unknown[]) => ({ blocks: b });

async function readSettings(guildId: string): Promise<BardSettings> {
  return parseSettings(await requireSurface().read(guildId));
}

async function write(guildId: string, settings: BardSettings): Promise<void> {
  await requireSurface().write(guildId, settings as unknown as Record<string, unknown>);
}

export const bardComponents: readonly BardComponentHandler[] = [
  {
    customIdPrefix: 'dumby:bard:toggle:',
    ack: 'update',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Managing BARD\u2019s axes needs Administrator.',
    build: async (invocation) => {
      const axis = invocation.params[0];
      const bots = invocation.params[1] === 'bots';
      const guildId = invocation.guildId ?? '';
      if (axis === undefined) return { notice: 'That control names no axis.' };
      const next = toggleAxis(await readSettings(guildId), axis, bots);
      await write(guildId, next);
      return blocks(stationBlocks(next));
    },
  },
  {
    customIdPrefix: 'dumby:bard:game:',
    ack: 'update',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Per-game roles need Administrator.',
    build: async (invocation) => {
      const gameId = invocation.params[0];
      const game = GAMES.find((g) => g.id === gameId);
      if (gameId === undefined || game === undefined) return { notice: 'That game is not one BARD detects.' };
      return blocks([
        ...gamingBlocks(await readSettings(invocation.guildId ?? '')),
        actionRow([roleSelect(`dumby:bard:gamerole:${gameId}`, { placeholder: `Role for ${game.label}` })]),
      ]);
    },
  },
  {
    customIdPrefix: 'dumby:bard:gamerole:',
    ack: 'update',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Per-game roles need Administrator.',
    build: async (invocation) => {
      const gameId = invocation.params[0];
      const roleId = invocation.values?.[0];
      const guildId = invocation.guildId ?? '';
      if (gameId === undefined || roleId === undefined) return { notice: 'No role was picked.' };
      const next = setGameRole(await readSettings(guildId), gameId, roleId);
      await write(guildId, next);
      return blocks([
        { type: 10, content: `**${gameFor(gameId)?.label ?? gameId}** now grants <@&${roleId}>.` },
        ...gamingBlocks(next),
      ]);
    },
  },
  {
    customIdPrefix: 'dumby:bard:vanity:add',
    ack: 'none',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Maintaining keywords needs Administrator.',
    build: async () =>
      textInputModal('dumby:bard:vanity:save', 'Add a vanity keyword', {
        customId: 'word',
        label: 'Word or phrase to detect in a custom status',
        style: 'short',
        required: true,
        maxLength: MAX_KEYWORD_LENGTH,
        placeholder: 'e.g. vibing',
      }),
  },
  {
    customIdPrefix: 'dumby:bard:vanity:save',
    ack: 'update',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Maintaining keywords needs Administrator.',
    build: async (invocation) => {
      const guildId = invocation.guildId ?? '';
      const current = await readSettings(guildId);
      const result = addKeyword(current, invocation.fields?.['word'] ?? '');
      if (!result.ok) return { notice: result.reason };
      await write(guildId, result.settings);
      return blocks(vanityBlocks(result.settings));
    },
  },
  {
    customIdPrefix: 'dumby:bard:vanity:del:',
    ack: 'update',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Maintaining keywords needs Administrator.',
    build: async (invocation) => {
      const guildId = invocation.guildId ?? '';
      const raw = invocation.params[0];
      if (raw === undefined) return { notice: 'That control names no keyword.' };
      const next = removeKeyword(await readSettings(guildId), decodeURIComponent(raw));
      await write(guildId, next);
      return blocks(vanityBlocks(next));
    },
  },
];
