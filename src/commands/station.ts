import { defineCommand } from '@quixotic_mnemonics/swastik';
import { parseSettings, setAxisRole, type BardSettings } from '../station/settings.js';
import { requireSurface } from '../station/writer.js';

interface RoleInteraction {
  readonly options: { getRole(name: string): { readonly id: string } | null };
  /**
   * One private follow-up. The command's first reply is a PUBLIC page — the panel — and a public defer cannot
   * be made private afterwards. The confirmation is therefore a follow-up, which is the only route to a
   * message the channel cannot see.
   */
  followUp?(payload: { content: string; flags: number }): Promise<unknown>;
}

/** Discord's EPHEMERAL message flag. */
const EPHEMERAL = 1 << 6;

/** Every optional field, and the axis it configures. */
const FIELDS = [
  { option: 'in-voice', label: 'In voice', axis: 'inVc', bots: false },
  { option: 'playing', label: 'Playing', axis: 'playing', bots: false },
  { option: 'streaming', label: 'Streaming', axis: 'streaming', bots: false },
  { option: 'watching', label: 'Watching', axis: 'watching', bots: false },
  { option: 'listening', label: 'Listening', axis: 'listening', bots: false },
  { option: 'vanity', label: 'Vanity', axis: 'vanity', bots: false },
  { option: 'bot-in-call', label: 'Bot in call', axis: 'inVc', bots: true },
] as const;

export const stationCommand = defineCommand({
  name: 'station',
  description: 'Configure BARD’s status roles, or open the station panel',
  pages: ['station'],
  guildOnly: true,
  /**
   * PRIVATE, and it must stay private: a filled `/station` answers with a confirmation listing every role it
   * assigned, and a confirmation that announces a guild's role configuration to the channel is not a
   * confirmation, it is a disclosure. The panel is private for the same reason.
   */
  ephemeral: false,
  permissions: { rbac: 'ADMIN' },
  options: FIELDS.map((f) => ({
    name: f.option,
    description: `Role to grant when a member is ${f.label.toLowerCase()}`,
    type: 8,
    required: false,
  })),
  execute: async (rawInteraction, context) => {
    const interaction = rawInteraction as unknown as RoleInteraction;
    const guildId = context.identity.guildId ?? '';
    const surface = requireSurface();
    const current = parseSettings(await surface.read(guildId));

    const applied: { label: string; roleId: string }[] = [];
    let next: BardSettings = current;
    for (const field of FIELDS) {
      const picked = interaction.options.getRole(field.option);
      if (picked === null) continue;
      if (field.bots) {
        const axis = next.botAxes[field.axis] ?? { enabled: false };
        // assigning a role enables the axis, exactly as the member axes do
        next = { ...next, botAxes: { ...next.botAxes, [field.axis]: { enabled: true, roleId: picked.id } } };
      } else {
        next = setAxisRole(next, field.axis, picked.id);
      }
      applied.push({ label: field.label, roleId: picked.id });
    }

    // NOTHING FILLED — show the panel.
    if (applied.length === 0) {
      return { page: 'station', data: context.data };
    }

    // SOMETHING FILLED — assign, confirm privately, then show the panel.
    //
    // THE CONFIRMATION IS A FOLLOW-UP, NOT THE REPLY. The reply is the panel, and it is public, so it wears
    // the standard grammar. The confirmation is private, so it wears the NOTICE grammar: no accent, no band,
    // no footer, no blocks — one compact message the channel cannot see.
    await surface.write(guildId, next as unknown as Record<string, unknown>);
    const confirmation = [
      `**${applied.length} role${applied.length === 1 ? '' : 's'} updated**`,
      ...applied.map((row) => `**${row.label}** · <@&${row.roleId}>`),
    ].join('\n');
    // DECLARED, NOT SENT. Discord fixes a message's ephemeral state at the first response, and the first
    // follow-up after a defer is treated as an edit of that response — so a follow-up sent from here had its
    // flag ignored and was swallowed into the public panel. The host sends this AFTER the panel is rendered,
    // which makes it a genuine second message and lets the ephemeral flag apply.
    return {
      page: 'station',
      data: context.data,
      followUp: { content: confirmation, ephemeral: true },
    };
  },
});
