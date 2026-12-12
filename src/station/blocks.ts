/**
 * The panels, in the renderer's own block vocabulary (`kind`, not `type`).
 *
 * Every control is icon-only and carries the invoker's id in its customId, because the component adapter
 * reads `params[0]` as the invoker and refuses a control whose id does not match the person pressing it —
 * `component-invoker-mismatch`, which is why no button worked.
 */
import { AXES, GAMES, type Axis, type Game } from './axes.js';
import { MAX_KEYWORDS, MAX_KEYWORD_LENGTH, type BardSettings } from './settings.js';

export interface PageActionButton {
  readonly customId?: string;
  readonly label: string;
  readonly style?: 1 | 2 | 3 | 4 | 5;
  readonly disabled?: boolean;
  readonly emoji?: { readonly name: string; readonly id?: string };
  /**
   * The icon's NAME. The renderer resolves it to `emoji: { name, id }` on the way in (`resolveSlot`), so a
   * control carries the same icon on its first render and on every re-render — a component handler has no
   * emoji helper, and this is why it does not need one.
   */
  readonly emojiName?: string;
  readonly url?: string;
}

export type RenderBlock =
  | { readonly kind: 'text'; readonly content: string }
  | { readonly kind: 'section'; readonly content: string; readonly accessory: PageActionButton | { readonly thumbnail: string } }
  | { readonly kind: 'row'; readonly buttons: readonly PageActionButton[] }
  | {
      readonly kind: 'entitySelect';
      readonly selectType: 'user' | 'role' | 'mentionable' | 'channel';
      readonly customId: string;
      readonly placeholder?: string;
      readonly minValues?: number;
      readonly maxValues?: number;
      readonly disabled?: boolean;
    };

/**
 * What a panel needs from its context: only who is looking.
 *
 * Every control's customId carries the invoker, because the component adapter reads `params[0]` as the invoker
 * and refuses a control whose id does not match the person pressing it.
 */
export interface RenderCtx {
  readonly invokerId: string;
}

const text = (content: string): RenderBlock => ({ kind: 'text', content });
const roleOf = (id: string | undefined): string => (id === undefined ? 'no role' : `<@&${id}>`);

/**
 * The toggle.
 *
 * Icon-only, with the STATE carried by colour: green when the axis is on, red when it is off. The label is
 * empty on purpose — a word beside a switch that already says on or off is noise.
 */
const toggle = (ctx: RenderCtx, axis: Axis, on: boolean, bots: boolean): PageActionButton => ({
  customId: `bard:toggle:${ctx.invokerId}:${axis.id}${bots ? ':bots' : ''}`,
  label: '',
  style: on ? 3 : 4,
  emojiName: axis.emojiName,
});

const axisLine = (axis: Axis, setting: { enabled: boolean; roleId?: string } | undefined): string =>
  `**${axis.label}** · ${roleOf(setting?.roleId)}`;

export function stationBlocks(settings: BardSettings, ctx: RenderCtx): RenderBlock[] {
  const blocks: RenderBlock[] = [
    text('**BARD**'),
    text('-# Mirror a member’s roles to their live presence.'),
    text('**Station**'),
  ];
  for (const axis of AXES.filter((a) => a.kind !== 'game' && a.kind !== 'vanity')) {
    const setting = settings.axes[axis.id];
    blocks.push({
      kind: 'section',
      content: axisLine(axis, setting),
      accessory: toggle(ctx, axis, setting?.enabled === true, false),
    });
  }
  const botAxes = AXES.filter((a) => a.forBots);
  if (botAxes.length > 0) {
    blocks.push(text('**Bots**'));
    for (const axis of botAxes) {
      const setting = settings.botAxes[axis.id];
      blocks.push({
        kind: 'section',
        content: axisLine(axis, setting),
        accessory: toggle(ctx, axis, setting?.enabled === true, true),
      });
    }
  }
  blocks.push(text('-# Roles are set with `/station`’s options · per-game roles in `/gaming` · keywords in `/vanity`'));
  return blocks;
}

export function gamingBlocks(settings: BardSettings, ctx: RenderCtx): RenderBlock[] {
  const blocks: RenderBlock[] = [
    text('**BARD**'),
    text('-# A role for each game BARD can detect.'),
    text('**Gaming**'),
  ];
  for (const game of GAMES) {
    const setting = settings.games[game.id];
    blocks.push({
      kind: 'section',
      content: `**${game.label}** · ${roleOf(setting?.roleId)}`,
      accessory: {
        customId: `bard:game:${ctx.invokerId}:${game.id}`,
        label: '',
        style: setting?.roleId === undefined ? 2 : 3,
        emojiName: game.emojiName,
      },
    });
  }
  return blocks;
}

export function gameRolePicker(gameId: string, label: string, ctx: RenderCtx): RenderBlock {
  return {
    kind: 'entitySelect',
    selectType: 'role',
    customId: `bard:gamerole:${ctx.invokerId}:${gameId}`,
    placeholder: `Role for ${label}`,
    maxValues: 1,
  };
}

export function vanityBlocks(settings: BardSettings, ctx: RenderCtx): RenderBlock[] {
  const keywords = settings.vanity.keywords;
  const blocks: RenderBlock[] = [
    text('**BARD**'),
    text(`-# Grant ${roleOf(settings.vanity.roleId)} when a custom status carries one of these.`),
    text('**Vanity**'),
    {
      kind: 'section',
      content: `**${keywords.length}/${MAX_KEYWORDS}** keywords · up to ${MAX_KEYWORD_LENGTH} characters`,
      accessory: { customId: `bard:vanity:add:${ctx.invokerId}:`, label: 'List', style: 1 },
    },
  ];
  if (keywords.length === 0) blocks.push(text('-# No keywords yet. Press **List** to add the first one.'));
  for (const word of keywords) {
    blocks.push({
      kind: 'section',
      content: `\`${word}\``,
      accessory: {
        customId: `bard:vanity:del:${ctx.invokerId}:${encodeURIComponent(word)}`,
        label: '',
        style: 4,
        emoji: { name: '🗑️' },
      },
    });
  }
  return blocks;
}

/** The private confirmation a filled `/station` answers with, instead of re-sending the panel. */
export function stationConfirmationBlocks(
  applied: readonly { label: string; roleId: string }[],
  ctx: RenderCtx,
): RenderBlock[] {
  const blocks: RenderBlock[] = [
    text('**BARD**'),
    text(`-# ${applied.length} role${applied.length === 1 ? '' : 's'} updated`),
  ];
  for (const row of applied) {
    const axis = AXES.find((a) => a.label === row.label);
    blocks.push({
      kind: 'section',
      content: `**${row.label}** · <@&${row.roleId}>`,
      accessory: {
        label: '',
        style: 3,
        disabled: true,
        ...(axis !== undefined ? { emojiName: axis.emojiName } : { label: '✓' }),
      },
    });
  }
  blocks.push(text('-# Open `/station` with no options to see the panel.'));
  return blocks;
}
