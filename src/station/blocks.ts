import { button, section, separator, textDisplay, type Component } from '@quixotic_mnemonics/swastik';
import { AXES, GAMES } from './axes.js';
import { MAX_KEYWORDS, MAX_KEYWORD_LENGTH, type BardSettings } from './settings.js';

/**
 * The panels, as block builders.
 *
 * A page renders them and a component handler re-renders the SAME blocks after a change, so the first render
 * and the thousandth cannot drift apart — which is the defect UR-20261124-203 records for handlers that
 * answered with a message instead of blocks.
 */
const on = (v: boolean): string => (v ? '🟢 on' : '⚪ off');
const role = (id: string | undefined): string => (id === undefined ? 'no role' : `<@&${id}>`);

export function stationBlocks(settings: BardSettings): Component[] {
  const blocks: Component[] = [
    textDisplay('### Station\nToggle what BARD mirrors. A role set on an axis is what gets assigned.'),
    separator(true),
  ];
  for (const axis of AXES) {
    if (axis.kind === 'game' || axis.kind === 'vanity') continue;
    const setting = settings.axes[axis.id];
    const enabled = setting?.enabled === true;
    blocks.push(
      section(
        `${axis.emoji} **${axis.label}** — ${on(enabled)} · ${role(setting?.roleId)}`,
        button(`dumby:bard:toggle:${axis.id}`, enabled ? 'Disable' : 'Enable', enabled ? 3 : 2),
      ),
    );
  }
  const botAxes = AXES.filter((a) => a.forBots);
  if (botAxes.length > 0) {
    blocks.push(separator(true), textDisplay('**Bots** — the same axes, for bot accounts'));
    for (const axis of botAxes) {
      const setting = settings.botAxes[axis.id];
      const enabled = setting?.enabled === true;
      blocks.push(
        section(
          `${axis.emoji} **${axis.label}** (bots) — ${on(enabled)} · ${role(setting?.roleId)}`,
          button(`dumby:bard:toggle:${axis.id}:bots`, enabled ? 'Disable' : 'Enable', enabled ? 3 : 2),
        ),
      );
    }
  }
  blocks.push(
    separator(true),
    textDisplay('Set roles with `/station` options. Per-game roles live in `/gaming`; keywords in `/vanity`.'),
  );
  return blocks;
}

export function gamingBlocks(settings: BardSettings): Component[] {
  const blocks: Component[] = [
    textDisplay('### Gaming\nPick a game to give it a role. The button opens that game\u2019s role picker.'),
    separator(true),
  ];
  for (const game of GAMES) {
    const setting = settings.games[game.id];
    const configured = setting?.roleId !== undefined;
    blocks.push(
      section(
        `${game.emoji} **${game.label}** — ${configured ? `<@&${setting?.roleId}>` : 'no role'}`,
        button(`dumby:bard:game:${game.id}`, configured ? 'Change role' : 'Set role', 1),
      ),
    );
  }
  return blocks;
}

export function vanityBlocks(settings: BardSettings): Component[] {
  const keywords = settings.vanity.keywords;
  const blocks: Component[] = [
    section(
      `### Vanity\nGrant ${role(settings.vanity.roleId)} when a member\u2019s custom status carries one of these.`,
      button('dumby:bard:vanity:add', 'List', 1),
    ),
    textDisplay(`${keywords.length}/${MAX_KEYWORDS} keywords · up to ${MAX_KEYWORD_LENGTH} characters each`),
    separator(true),
  ];
  if (keywords.length === 0) {
    blocks.push(textDisplay('_No keywords yet. Press **List** to add the first one._'));
  }
  for (const word of keywords) {
    blocks.push(
      section(
        `\`${word}\``,
        button(`dumby:bard:vanity:del:${encodeURIComponent(word)}`, '', 4, false, '🗑️'),
      ),
    );
  }
  return blocks;
}
