export declare const manifest: {
    readonly name: "bard";
    readonly version: "2.1.1";
    readonly description: "Mirror a member's roles to their live presence, voice, games and custom status.";
    readonly tier: "marketplace";
    readonly devUsername: "master-ronix";
    readonly visibility: "public";
    readonly ui: {
        readonly displayName: "BARD";
        readonly icon: "dumby_bard";
        readonly iconAsset: "assets/icon.png";
        readonly accent: "#F09010";
    };
    readonly marketplaceCategory: "community";
    readonly intents: readonly ["GuildPresences", "GuildMembers", "GuildVoiceStates"];
    readonly partials: readonly [];
    readonly commands: readonly [{
        readonly name: "station";
        readonly description: "Configure status roles and open the station panel";
        readonly guildOnly: true;
        readonly ephemeral: true;
    }, {
        readonly name: "gaming";
        readonly description: "Give each detected game its own role";
        readonly guildOnly: true;
        readonly ephemeral: true;
    }, {
        readonly name: "vanity";
        readonly description: "Maintain the keywords BARD looks for in a custom status";
        readonly guildOnly: true;
        readonly ephemeral: true;
    }];
    readonly events: readonly ["presenceUpdate", "voiceStateUpdate", "guildMemberAdd", "guildMemberUpdate"];
    readonly repositories: readonly [];
    readonly jobs: readonly [];
    readonly tasks: readonly [];
    readonly routes: readonly [];
    readonly middleware: readonly [];
    readonly components: readonly ["dumby:bard:toggle:", "dumby:bard:game:", "dumby:bard:gamerole:", "dumby:bard:vanity:add", "dumby:bard:vanity:save", "dumby:bard:vanity:del:"];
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
