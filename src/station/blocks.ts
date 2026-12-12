/**
 * The panels, in the renderer's own block vocabulary.
 *
 * THIS IS THE CONTRACT THAT COST THE MOST TO LEARN. A module's `blocks` are `RenderBlock` — discriminated by
 * `kind` ('text' | 'section' | 'row' | 'select' | 'entitySelect') — and NOT Components V2, which is what the
 * SDK's `textDisplay`/`section`/`button` builders produce.
 *
 * Both paths go through `CoreRenderer.render`: a page's blocks through `splitPageBlocks`, a component's
 * through `host.renderBlocks`. A Components-V2 block is recognised by neither, so the framework drew nothing
 * and fell back to stringifying the page data — `[object Object]` under the default media block, three times
 * in production.
 *
 * A module may not import `RenderBlock` from `apps/main`, so the shapes are restated here. They are structural
 * and the adapter validates them.
 */
import { GAMES } from './axes.js';
import { MAX_KEYWORDS, MAX_KEYWORD_LENGTH, type BardSettings } from './settings.js';

export interface PageActionButton {
  readonly customId?: string;
  readonly label: string;
  readonly style?: 1 | 2 | 3 | 4 | 5;
  readonly disabled?: boolean;
  /** An OBJECT, not a string — a bare emoji string is rejected by the button builder. */
  readonly emoji?: { readonly name: string; readonly id?: string };
  readonly url?: string;
}

export type RenderBlock =
  | { readonly kind: 'text'; readonly content: string }
  | {
      readonly kind: 'section';
      readonly content: string;
      readonly accessory: PageActionButton | { readonly thumbnail: string; readonly description?: string };
    }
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

const text = (content: string): RenderBlock => ({ kind: 'text', content });
const state = (on: boolean): string => (on ? '🟢 on' : '⚪ off');
const role = (id: string | undefined): string => (id === undefined ? 'no role' : `<@&${id}>`);

const toggle = (id: string, on: boolean, bots: boolean): PageActionButton => ({
  customId: `bard:toggle:${id}${bots ? ':bots' : ''}`,
  label: on ? 'Disable' : 'Enable',
  style: on ? 3 : 2,
});

export function stationBlocks(settings: BardSettings): RenderBlock[] {
  const blocks: RenderBlock[] = [
    text('Toggle what BARD mirrors. A role set on an axis is what gets assigned.'),
  ];
  for (const axis of AXES_FOR_STATION) {
    const setting = settings.axes[axis.id];
    const on = setting?.enabled === true;
    blocks.push({
      kind: 'section',
      content: `${axis.emoji} **${axis.label}** — ${state(on)} · ${role(setting?.roleId)}`,
      accessory: toggle(axis.id, on, false),
    });
  }
  const bots = BOT_AXES;
  if (bots.length > 0) {
    blocks.push(text('**Bots** — the same axes, for bot accounts'));
    for (const axis of bots) {
      const setting = settings.botAxes[axis.id];
      const on = setting?.enabled === true;
      blocks.push({
        kind: 'section',
        content: `${axis.emoji} **${axis.label}** (bots) — ${state(on)} · ${role(setting?.roleId)}`,
        accessory: toggle(axis.id, on, true),
      });
    }
  }
  blocks.push(text('Set roles with `/station` options. Per-game roles live in `/gaming`; keywords in `/vanity`.'));
  return blocks;
}

export function gamingBlocks(settings: BardSettings): RenderBlock[] {
  const blocks: RenderBlock[] = [
    text('Pick a game to give it a role. The button opens that game\u2019s role picker.'),
  ];
  for (const game of GAMES) {
    const setting = settings.games[game.id];
    const configured = setting?.roleId !== undefined;
    blocks.push({
      kind: 'section',
      content: `${game.emoji} **${game.label}** — ${configured ? `<@&${setting?.roleId}>` : 'no role'}`,
      accessory: {
        customId: `bard:game:${game.id}`,
        label: configured ? 'Change role' : 'Set role',
        style: 1,
      },
    });
  }
  return blocks;
}

/** The role picker for one game, appended below the list when a game is chosen. */
export function gameRolePicker(gameId: string, label: string): RenderBlock {
  return {
    kind: 'entitySelect',
    selectType: 'role',
    customId: `bard:gamerole:${gameId}`,
    placeholder: `Role for ${label}`,
    maxValues: 1,
  };
}

export function vanityBlocks(settings: BardSettings): RenderBlock[] {
  const keywords = settings.vanity.keywords;
  const blocks: RenderBlock[] = [
    {
      kind: 'section',
      content: `Grant ${role(settings.vanity.roleId)} when a member\u2019s custom status carries one of these.`,
      accessory: { customId: 'bard:vanity:add:', label: 'List', style: 1 },
    },
    text(`${keywords.length}/${MAX_KEYWORDS} keywords · up to ${MAX_KEYWORD_LENGTH} characters each`),
  ];
  if (keywords.length === 0) {
    blocks.push(text('_No keywords yet. Press **List** to add the first one._'));
  }
  for (const word of keywords) {
    blocks.push({
      kind: 'section',
      content: `\`${word}\``,
      accessory: {
        customId: `bard:vanity:del:${encodeURIComponent(word)}`,
        label: '',
        style: 4,
        emoji: { name: '🗑️' },
      },
    });
  }
  return blocks;
}

import { AXES } from './axes.js';
const AXES_FOR_STATION = AXES.filter((a) => a.kind !== 'game' && a.kind !== 'vanity');
const BOT_AXES = AXES.filter((a) => a.forBots);
