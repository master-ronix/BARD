import { defineCommand } from '@quixotic_mnemonics/swastik';
import { parseSettings, setAxisRole, type BardSettings } from '../station/settings.js';
import { requireSurface } from '../station/writer.js';

interface RoleInteraction {
  readonly options: { getRole(name: string): { readonly id: string } | null };
}

/** Every optional field, and the axis it configures. */
const FIELDS = [
  { option: 'in-voice', label: 'In voice', axis: 'inVc', bots: false },
  { option: 'playing', label: 'Playing', axis: 'playing', bots: false },
  { option: 'streaming', label: 'Streaming', axis: 'streaming', bots: false },
  { option: 'watching', label: 'Watching', axis: 'watching', bots: false },
  { option: 'listening', label: 'Listening', axis: 'listening', bots: false },
  { option: 'vibing', label: 'Vibing', axis: 'vibing', bots: false },
  { option: 'chilling', label: 'Chilling', axis: 'chilling', bots: false },
  { option: 'vanity', label: 'Vanity', axis: 'vanity', bots: false },
  { option: 'in-voice-bots', label: 'In voice (bots)', axis: 'inVc', bots: true },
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
        next = { ...next, botAxes: { ...next.botAxes, [field.axis]: { enabled: axis.enabled, roleId: picked.id } } };
      } else {
        next = setAxisRole(next, field.axis, picked.id);
      }
      applied.push({ label: field.label, roleId: picked.id });
    }

    // NOTHING FILLED — show the panel.
    if (applied.length === 0) {
      return { page: 'station', data: context.data };
    }

    // SOMETHING FILLED — assign, then answer with the confirmation, never the panel.
    await surface.write(guildId, next as unknown as Record<string, unknown>);
    return {
      page: 'station',
      data: {
        lines: [
          `**BARD · ${applied.length} role${applied.length === 1 ? '' : 's'} updated**`,
          ...applied.map((row) => `**${row.label}** · <@&${row.roleId}>`),
          '-# Open `/station` with no options to see the panel.',
        ],
      },
    };
  },
});
