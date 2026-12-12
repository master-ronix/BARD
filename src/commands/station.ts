import { defineCommand } from '@quixotic_mnemonics/swastik';
import { parseSettings, setAxisRole, type BardSettings } from '../station/settings.js';
import { requireSurface } from '../station/writer.js';
import { stationBlocks } from '../station/blocks.js';

/** The Discord interaction surface this command uses. Narrowed, because the SDK hands `unknown`. */
interface RoleInteraction {
  readonly options: { getRole(name: string): { readonly id: string } | null };
}

const ROLE_OPTIONS = [
  { name: 'in-voice', description: 'Role for members in a voice channel' },
  { name: 'playing', description: 'Role for members playing anything' },
  { name: 'streaming', description: 'Role for members streaming' },
  { name: 'watching', description: 'Role for members watching' },
  { name: 'listening', description: 'Role for members listening to Spotify' },
  { name: 'vibing', description: 'Role for members whose status says vibing' },
  { name: 'chilling', description: 'Role for members whose status says chilling' },
  { name: 'vanity', description: 'Role granted for a vanity keyword' },
  { name: 'in-voice-bots', description: 'Role for BOT accounts in a voice channel' },
] as const;

const AXIS_OF: Readonly<Record<string, { axis: string; bots: boolean }>> = {
  'in-voice': { axis: 'inVc', bots: false },
  playing: { axis: 'playing', bots: false },
  streaming: { axis: 'streaming', bots: false },
  watching: { axis: 'watching', bots: false },
  listening: { axis: 'listening', bots: false },
  vibing: { axis: 'vibing', bots: false },
  chilling: { axis: 'chilling', bots: false },
  vanity: { axis: 'vanity', bots: false },
  'in-voice-bots': { axis: 'inVc', bots: true },
};

export const stationCommand = defineCommand({
  name: 'station',
  description: 'Configure BARD\u2019s status roles and open the station panel',
  pages: ['station'],
  guildOnly: true,
  /**
   * THE PANEL IS NOT EPHEMERAL, AND THAT IS NOT A STYLE CHOICE.
   *
   * `render()` does `if (input.ephemeral === true) { components.push(textDisplay(sections.join('\n\n'))); }`
   * — an ephemeral card renders its SECTIONS and drops every BLOCK, and it skips the title band too. A panel
   * whose whole content is blocks therefore came back as one line of text with no chrome, which is what shipped
   * for several deploys while I looked everywhere except this flag.
   *
   * The spec asks for private EPHEMERAL CONFIRMATIONS on every change. Those are the component handlers, which
   * answer with `{ notice }` and are sent privately. The panel itself is a public, framed card, like every other
   * page in this suite.
   */
  ephemeral: false,
  permissions: { rbac: 'ADMIN' },
  options: ROLE_OPTIONS.map((o) => ({
    name: o.name,
    description: o.description,
    type: 8, // Discord ApplicationCommandOptionType.Role
    required: false,
  })),
  execute: async (rawInteraction, context) => {
    const interaction = rawInteraction as unknown as RoleInteraction;
    const guildId = context.identity.guildId ?? '';
    const surface = requireSurface();
    const current = parseSettings(await surface.read(guildId));

    const passed: Record<string, string> = {};
    for (const option of ROLE_OPTIONS) {
      const picked = interaction.options.getRole(option.name);
      if (picked !== null) passed[option.name] = picked.id;
    }

    let next: BardSettings = current;
    const changed: string[] = [];
    for (const [name, roleId] of Object.entries(passed)) {
      const map = AXIS_OF[name];
      if (map === undefined) continue;
      if (map.bots) {
        const currentAxis = next.botAxes[map.axis] ?? { enabled: false };
        next = {
          ...next,
          botAxes: { ...next.botAxes, [map.axis]: { enabled: currentAxis.enabled, roleId } },
        };
      } else {
        next = setAxisRole(next, map.axis, roleId);
      }
      changed.push(name);
    }
    if (changed.length > 0) {
      await surface.write(guildId, next as unknown as Record<string, unknown>);
    }

    // THE COMMAND'S RETURNED `data` IS WHAT THE ROUTER RENDERS.
    //
    // `command-router.ts` does `const declaredPageData = declaredResponse?.data` and then reads
    // `declaredPageData['blocks']`. A command that returns its own state object instead — `{ settings }` —
    // attaches no blocks, and the framework stringifies that object into the panel: `[object Object]`.
    // BOTH keys, and both are required:
    //
    // `blocks` is what the router splits and the renderer draws. `lines` is what the page LAYOUT reads —
    // `derivePageSections` -> `renderStructured` handles title/lines/groups, and a page it does not know
    // falls through to `genericSections`, which does `String(first[1])`. Returning `blocks` alone therefore
    // stringified the array into one text display: twelve `[object Object]`s joined by commas.
    //
    // The blocks reach the renderer through the router's fallback, which keeps whatever `splitPageBlocks`
    // produced; `lines` only supplies a valid section so the layout has something to read.
    return {
      page: 'station',
      data: { blocks: stationBlocks(next), lines: ['Toggle what BARD mirrors, and set the role each axis grants.'] },
    };
  },
});
