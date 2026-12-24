/**
 * The panels, in the renderer's own block vocabulary (`kind`, not `type`).
 *
 * Every control is icon-only and carries the invoker's id in its customId, because the component adapter
 * reads `params[0]` as the invoker and refuses a control whose id does not match the person pressing it —
 * `component-invoker-mismatch`, which is why no button worked.
 */
import { AXES, BOT_AXES, GAMES, type Axis } from './axes.js';
import { MAX_KEYWORDS, MAX_KEYWORD_LENGTH, vanityAxis, type BardSettings } from './settings.js';

export interface PageActionButton {
  readonly customId?: string;
  /**
   * OPTIONAL, and OMITTED rather than empty for an icon-only control.
   *
   * Discord rejects an empty label with 50035 `accessory.label[BASE_TYPE_REQUIRED]` and refuses the WHOLE
   * message — which is why pressing a toggle changed nothing and why the vanity page fell back to raw text.
   */
  readonly label?: string;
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
/**
 * The toggle carries the STATE, not the axis.
 *
 * The axis icon already prefixes the name in the text, so repeating it on the button said the same thing
 * twice. The button shows a check when the axis is on and a bar when it is off, on green and red
 * respectively — one glance, no reading.
 */
/**
 * AN ICON-ONLY BUTTON OMITS `label`. It does not send an empty one.
 *
 * Discord answers 50035 `accessory.label[BASE_TYPE_REQUIRED]` and rejects the ENTIRE message. That single empty
 * string is why pressing a toggle did nothing — the edit was refused, so the panel never changed — and why the
 * vanity page fell back to raw text with `:bard_vanity:` showing literally: its blocks were refused too.
 */
const toggle = (
  ctx: RenderCtx,
  axis: Axis,
  on: boolean,
  bots: boolean,
  hasRole: boolean,
): PageActionButton => ({
  customId: `bard:toggle:${ctx.invokerId}:${axis.id}${bots ? ':bots' : ''}`,
  style: on ? 3 : 4,
  emojiName: on ? 'bard_toggle_on' : 'bard_toggle_off',
  /**
   * DISABLED WHEN THERE IS NOTHING TO SWITCH.
   *
   * Pressing a row that reads "no role" changed the stored flag but not what the panel shows — the display
   * depends on a role existing — so the button appeared stuck. A control that cannot change anything is
   * disabled and grey, which says so without a word.
   */
  ...(hasRole ? {} : { disabled: true }),
});

/**
 * The axis line.
 *
 * The icon is a `:name:` TOKEN in the text, which the renderer resolves through `resolveText` — the same
 * registry the buttons use. So every listed name is prefixed by its own icon, not only the controls.
 */
const axisLine = (axis: Axis, setting: { enabled: boolean; roleId?: string } | undefined): string =>
  `:${axis.emojiName}: **${axis.label}** · ${roleOf(setting?.roleId)}`;

/**
 * An axis is LIVE only when it is switched on AND has a role to grant.
 *
 * The panel showed a green check beside four axes reading "no role": the switch was on, but there was nothing
 * for BARD to assign, so the row promised an effect it could not have. A control that says "working" while
 * doing nothing is the same class of lie as the role-beside-a-red-switch that shipped earlier — in reverse.
 */
const isLive = (setting: { enabled: boolean; roleId?: string } | undefined): boolean =>
  setting?.enabled === true && setting?.roleId !== undefined;

export function stationBlocks(settings: BardSettings, ctx: RenderCtx): RenderBlock[] {
  // ONE title. The frame already names the module; a second "BARD", a description and a page heading
  // beneath it is three ways of saying the same thing.
  const blocks: RenderBlock[] = [text('**Station**')];
  for (const axis of AXES) {
    const setting = settings.axes[axis.id];
    blocks.push({
      kind: 'section',
      content: axisLine(axis, setting),
      accessory: toggle(ctx, axis, isLive(setting), false, setting?.roleId !== undefined),
    });
  }
  // NO HEADING FOR THE BOT AXIS. The panel lists exactly the fields `/station` offers, in the same order,
  // with nothing between them — a section title for a single row was a second hierarchy for one item.
  {
    for (const axis of BOT_AXES) {
      const setting = settings.botAxes[axis.id];
      blocks.push({
        kind: 'section',
        content: axisLine(axis, setting),
        accessory: toggle(ctx, axis, isLive(setting), true, setting?.roleId !== undefined),
      });
    }
  }
  return blocks;
}

/**
 * GAMING IS AN UPCOMING FEATURE.
 *
 * The work is suspended, so the surface says so rather than offering controls that half work: a Role button
 * that opened a picker, and per-game roles that were granted from an activity name. A feature that is not ready
 * should read as not ready, not as a broken one.
 *
 * No controls are emitted, so no customId is reachable — `bard:game:` and `bard:gamerole:` cannot be pressed.
 * The stored per-game roles are left alone, not deleted: they are still the member's roles.
 */
export function gamingBlocks(_settings: BardSettings, _ctx: RenderCtx): RenderBlock[] {
  return [
    text('**Gaming**'),
    text(
      '**Upcoming feature.** Per-game roles are not available yet — the work is paused, and nothing here ' +
        'assigns or removes a role.\n\n' +
        '-# Your existing activity roles (Playing, Streaming, Watching, Listening) are unaffected and keep working.',
    ),
  ];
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
  const role = vanityAxis(settings)?.roleId;
  // THE SAME ROW LANGUAGE AS THE STATION PANEL: one heading, then rows. A sentence under a heading, then a
  // counter, then a hint, read as a different document beside the panel it sits next to.
  const blocks: RenderBlock[] = [
    text('**Vanity**'),
    {
      kind: 'section',
      content: `:bard_vanity: **Role** · ${roleOf(role)} · ${keywords.length}/${MAX_KEYWORDS} keywords`,
      accessory: {
        customId: `bard:vanity:add:${ctx.invokerId}:`,
        style: 1,
        emojiName: 'bard_list',
      },
    },
  ];
  if (keywords.length === 0) {
    blocks.push(text('-# No keywords yet — press the list to add one.'));
    return blocks;
  }
  for (const word of keywords) {
    blocks.push({
      kind: 'section',
      content: `\`${word}\``,
      accessory: {
        customId: `bard:vanity:del:${ctx.invokerId}:${encodeURIComponent(word)}`,
        style: 4,
        emojiName: 'bard_delete',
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
        style: 3,
        disabled: true,
        ...(axis !== undefined ? { emojiName: axis.emojiName } : { label: '✓' }),
      },
    });
  }
  blocks.push(text('-# Open `/station` with no options to see the panel.'));
  return blocks;
}

/**
 * The role picker for one game, as an INLINE select.
 *
 * A modal cannot carry an entity select: Discord rejects the whole form with "That control's form carries an
 * input Discord will not accept", which is exactly what the panel showed. The select lives in the message.
 */

/** Kept for callers that still build a modal; not used by the gaming flow. */
export function roleSelectModal(
  customId: string,
  title: string,
  input: {
    readonly customId: string;
    readonly label: string;
    readonly description?: string;
    readonly placeholder?: string;
    readonly required?: boolean;
  },
): Record<string, unknown> {
  /**
   * A LABEL (type 18), NOT AN ACTION ROW.
   *
   * Discord has accepted selects in modals since September 2025, but only inside a Label. Wrapped in an action
   * row the whole modal is refused — 50035, "That control's form carries an input Discord will not accept" —
   * which is the error the panel showed, and why this was replaced with an inline select. It was the wrapper,
   * not the select.
   */
  return {
    custom_id: customId,
    title,
    components: [
      {
        type: 18,
        label: input.label,
        ...(input.description !== undefined ? { description: input.description } : {}),
        component: {
          type: 6,
          custom_id: input.customId,
          ...(input.placeholder !== undefined ? { placeholder: input.placeholder } : {}),
          max_values: 1,
          ...(input.required !== undefined ? { required: input.required } : {}),
        },
      },
    ],
  };
}
