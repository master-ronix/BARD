import { defineCommand } from '@quixotic_mnemonics/swastik';
import { parseSettings, setAxisRole, type BardSettings } from '../station/settings.js';
import { stationBlocks } from '../station/blocks.js';
import { requireSurface } from '../station/writer.js';

interface RoleInteraction {
  readonly options: {
    getRole(name: string): { readonly id: string } | null;
    getBoolean?(name: string): boolean | null;
  };
  /** The member who ran the command — every control's customId must carry them. */
  readonly user?: { readonly id: string };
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
  options: [
    ...FIELDS.map((f) => ({
      name: f.option,
      description: `Role to grant when a member is ${f.label.toLowerCase()}`,
      type: 8,
      required: false,
    })),
    {
      name: 'removal',
      description: 'Allow BARD to REMOVE a role it granted when the status no longer matches (off by default)',
      type: 5,
      required: false,
    },
  ],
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

    // the removal switch: off unless the admin sets it
    const removal = interaction.options.getBoolean?.('removal') ?? null;
    let removalChanged = false;
    if (removal !== null) {
      next = { ...next, removalEnabled: removal };
      removalChanged = true;
    }

    // NOTHING FILLED — show the panel.
    if (applied.length === 0 && !removalChanged) {
      return { page: 'station', data: context.data };
    }

    // SOMETHING FILLED — assign, then answer with the PANEL REBUILT FROM THE NEW SETTINGS.
    //
    // The old code returned `context.data`, which the provider had rendered BEFORE this write. So the panel
    // came back showing the roles as they were — configured and stale — and the change looked like it had not
    // happened. Rebuilding from `next` is the whole fix: configure, then refresh the interface with the result.
    await surface.write(guildId, next as unknown as Record<string, unknown>);
    return {
      page: 'station',
      data: {
        blocks: stationBlocks(next, { invokerId: interaction.user?.id ?? '' }),
        lines: [
          removalChanged
            ? `Role removal is now ${removal === true ? 'ON' : 'OFF'}.`
            : 'Configure BARD’s status roles.',
        ],
      },
    };
  },
});
