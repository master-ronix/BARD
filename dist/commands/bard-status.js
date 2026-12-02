import { defineCommand } from '@quixotic_mnemonics/swastik';
/** Read the mapping out of the guild's module config, with every axis defaulted to "not managed". */
export function mappingFromConfig(config) {
    const id = (key) => {
        const value = config[key];
        return typeof value === 'string' && value.length > 0 ? value : null;
    };
    const keywords = config['statusKeywords'];
    return {
        gamingRoleId: id('gamingRoleId'),
        watchingRoleId: id('watchingRoleId'),
        streamingRoleId: id('streamingRoleId'),
        listeningRoleId: id('listeningRoleId'),
        humanVoiceRoleId: id('humanVoiceRoleId'),
        botVoiceRoleId: id('botVoiceRoleId'),
        statusMatchRoleId: id('statusMatchRoleId'),
        statusKeywords: Array.isArray(keywords) ? keywords.filter((k) => typeof k === 'string') : [],
        manageBots: config['manageBots'] === true,
    };
}
export const bardStatusCommand = defineCommand({
    name: 'bard-status',
    description: 'Show BARD\u2019s role mapping and last reconciliation for this server',
    pages: ['bard-status'],
    guildOnly: true,
    ephemeral: true,
    permissions: { rbac: 'MOD' },
    execute: (_interaction, context) => ({
        page: 'bard-status',
        data: {
            mapping: mappingFromConfig(context.config),
            lastSyncAt: context.lastSyncAt ?? null,
            lastSyncMembers: context.lastSyncMembers ?? 0,
            lastSyncFailures: context.lastSyncFailures ?? 0,
        },
    }),
});
//# sourceMappingURL=bard-status.js.map