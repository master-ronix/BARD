export declare const manifest: {
    readonly name: "bard";
    readonly version: "1.1.0";
    readonly description: "Mirrors a member's roles to their live Discord presence, voice state and custom status.";
    readonly tier: "marketplace";
    readonly devUsername: "master-ronix";
    readonly visibility: "public";
    readonly ui: {
        readonly displayName: "BARD";
        readonly icon: "dumby_bard";
        readonly iconAsset: "assets/icon.png";
        readonly accent: "#F00070";
    };
    readonly marketplaceCategory: "community";
    readonly intents: readonly ["GuildPresences", "GuildMembers", "GuildVoiceStates"];
    readonly partials: readonly [];
    readonly commands: readonly [{
        readonly name: "bard-status";
        readonly description: "Show BARD's role mapping and last reconciliation for this server";
        readonly guildOnly: true;
        readonly ephemeral: true;
    }, {
        readonly name: "bard-sync";
        readonly description: "Reconcile every member's roles now instead of waiting for the next event";
        readonly guildOnly: true;
        readonly requiresDefer: true;
    }];
    readonly events: readonly ["presenceUpdate", "voiceStateUpdate", "guildMemberAdd", "guildMemberUpdate"];
    readonly repositories: readonly [];
    readonly jobs: readonly [];
    readonly tasks: readonly [];
    readonly routes: readonly [];
    readonly middleware: readonly [];
    readonly components: readonly [];
    readonly migrations: readonly [];
    readonly locales: readonly ["en-US"];
    readonly config: {
        readonly gamingRoleId: null;
        readonly watchingRoleId: null;
        readonly streamingRoleId: null;
        readonly listeningRoleId: null;
        readonly humanVoiceRoleId: null;
        readonly botVoiceRoleId: null;
        readonly statusMatchRoleId: null;
        readonly statusKeywords: readonly [];
        readonly manageBots: false;
    };
    readonly eventsCatalog: readonly [];
    readonly render: {
        readonly contract: "blocks";
    };
};
export default manifest;
