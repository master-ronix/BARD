import { textInputModal } from '@quixotic_mnemonics/swastik';
import { gameFor, GAMES } from '../station/axes.js';
import { gameRolePicker, gamingBlocks, stationBlocks, vanityBlocks, roleSelectModal } from '../station/blocks.js';
import {
  addKeyword,
  parseSettings,
  removeKeyword,
  setGameRole,
  setAxisEnabled,
  MAX_KEYWORD_LENGTH,
  type BardSettings,
} from '../station/settings.js';
import { requireSurface } from '../station/writer.js';
import { axisIsLive } from '../station/reconcile.js';

/**
 * The controls behind the three panels.
 *
 * EVERY customId carries the invoker as its FIRST segment after the prefix — `bard:toggle:<userId>:<axis>`.
 * The adapter reads `params[0]` as the invoker and refuses a control whose id does not match the person
 * pressing it (`component-invoker-mismatch`), which is why no button in the first build did anything.
 */
export interface BardComponentHandler {
  readonly customIdPrefix: string;
  readonly ack?: 'update' | 'ephemeral' | 'none';
  readonly permissions?: { readonly rbac?: 'RESTRICTED' | 'MEMBER' | 'HELPER' | 'MOD' | 'ADMIN' | 'OWNER' };
  readonly deniedReason?: string;
  readonly build: (invocation: {
    readonly customId: string;
    readonly params: readonly string[];
    readonly invokerId?: string;
    readonly guildId?: string;
    readonly values?: readonly string[];
    readonly fields?: Readonly<Record<string, string>>;
  }) => Promise<unknown>;
}

const blocks = (b: readonly unknown[]) => ({ blocks: b });

const readSettings = async (guildId: string): Promise<BardSettings> =>
  parseSettings(await requireSurface().read(guildId));

const write = async (guildId: string, settings: BardSettings): Promise<void> => {
  await requireSurface().write(guildId, settings as unknown as Record<string, unknown>);
};

/** `params[0]` is the invoker, so the payload starts at index 1. */
const payload = (params: readonly string[], index: number): string | undefined => params[index];

export const bardComponents: readonly BardComponentHandler[] = [
  {
    customIdPrefix: 'bard:toggle:',
    ack: 'update',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Managing BARD’s axes needs Administrator.',
    build: async (invocation) => {
      const invoker = invocation.invokerId ?? invocation.params[0] ?? '';
      const axis = payload(invocation.params, 1);
      const bots = invocation.params[2] === 'bots';
      const guildId = invocation.guildId ?? '';
      if (axis === undefined) return { notice: 'That control names no axis.' };
      const current = await readSettings(guildId);
      const bucket = bots ? current.botAxes : current.axes;
      const live = axisIsLive(bucket[axis]);
      // press the state the panel is SHOWING, not the raw flag
      const next = setAxisEnabled(current, axis, !live, bots);
      await write(guildId, next);
      return blocks(stationBlocks(next, { invokerId: invoker }));
    },
  },
  {
    customIdPrefix: 'bard:game:',
    ack: 'update',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Per-game roles need Administrator.',
    build: async (invocation) => {
      const invoker = invocation.invokerId ?? invocation.params[0] ?? '';
      const gameId = payload(invocation.params, 1);
      const game = GAMES.find((g) => g.id === gameId);
      if (gameId === undefined || game === undefined) return { notice: 'That game is not one BARD detects.' };
      // THE MODAL. The select belongs inside a Label; in an action row Discord refused the whole form, which
      // is what made this look like modals cannot hold selects at all.
      return roleSelectModal(`bard:gamerole:${invoker}:${gameId}`, `Role for ${game.label}`, {
        customId: 'role',
        label: `${game.label} role`,
        description: 'Granted while a member is playing this game.',
        placeholder: 'Choose a role',
        required: true,
      });
    },
  },
  {
    customIdPrefix: 'bard:gamerole:',
    ack: 'update',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Per-game roles need Administrator.',
    build: async (invocation) => {
      const invoker = invocation.invokerId ?? invocation.params[0] ?? '';
      const gameId = payload(invocation.params, 1);
      const roleId = invocation.values?.[0];
      const guildId = invocation.guildId ?? '';
      if (gameId === undefined || roleId === undefined) return { notice: 'No role was picked.' };
      const next = setGameRole(await readSettings(guildId), gameId, roleId);
      await write(guildId, next);
      return {
        notice: `${gameFor(gameId)?.label ?? gameId} now grants that role.`,
      };
    },
  },
  {
    customIdPrefix: 'bard:vanity:add:',
    ack: 'none',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Maintaining keywords needs Administrator.',
    build: async (invocation) => {
      const invoker = invocation.invokerId ?? invocation.params[0] ?? '';
      return textInputModal(`bard:vanity:save:${invoker}:`, 'Add a vanity keyword', {
        customId: 'word',
        label: 'Word or phrase to detect in a custom status',
        style: 'short',
        required: true,
        maxLength: MAX_KEYWORD_LENGTH,
        placeholder: 'e.g. vibing',
      });
    },
  },
  {
    customIdPrefix: 'bard:vanity:save:',
    ack: 'update',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Maintaining keywords needs Administrator.',
    build: async (invocation) => {
      const invoker = invocation.invokerId ?? invocation.params[0] ?? '';
      const guildId = invocation.guildId ?? '';
      const current = await readSettings(guildId);
      const result = addKeyword(current, invocation.fields?.['word'] ?? '');
      if (!result.ok) return { notice: result.reason };
      try {
        await write(guildId, result.settings);
      } catch (err) {
        // THE KEYWORD WAS NOT SAVED, SO SAY SO. A failed write used to propagate as a generic module error
        // while the list still looked as though the word had been added, and the role then failed to match.
        return {
          notice: `BARD could not save that keyword: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
      return blocks(vanityBlocks(result.settings, { invokerId: invoker }));
    },
  },
  {
    customIdPrefix: 'bard:vanity:del:',
    ack: 'update',
    permissions: { rbac: 'ADMIN' },
    deniedReason: 'Maintaining keywords needs Administrator.',
    build: async (invocation) => {
      const invoker = invocation.invokerId ?? invocation.params[0] ?? '';
      const raw = payload(invocation.params, 1);
      const guildId = invocation.guildId ?? '';
      if (raw === undefined) return { notice: 'That control names no keyword.' };
      const next = removeKeyword(await readSettings(guildId), decodeURIComponent(raw));
      await write(guildId, next);
      return blocks(vanityBlocks(next, { invokerId: invoker }));
    },
  },
];
