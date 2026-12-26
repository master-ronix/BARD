# BARD — presence-driven role synchronisation

A Dumby Suite module. Keeps a member's roles in step with what they are doing: in voice, playing,
streaming, watching, listening, gaming, or a keyword in their custom status.

| | |
|---|---|
| Tier | `marketplace` — opt-in, disabled by default, guild-scoped |
| Package | `@quixotic_mnemonics/module-bard` |
| Intents | `GuildPresences`, `GuildMembers`, `GuildVoiceStates` |
| Storage | none of its own — the guild's module config is the whole state |
| Capability | `config.write` (read-modify-write), plus the baseline |

## The three surfaces

**`/station`** — the panel. One Section per axis with its toggle in-line after the state it changes.
Roles are set from the command's optional role fields, which is why they are options rather than a control:
Discord allows one select per row, and nine axes cannot share one message.

```
/station in-voice:@Voice playing:@Playing streaming:@Live watching:@Watching
         listening:@Music vibing:@Vibing chilling:@Chilling vanity:@Vanity in-voice-bots:@BotVoice
```

**`/gaming`** — one row per detected game. The button opens that game's role picker.

**`/vanity`** — the keyword list. **List** opens a modal to add a word; every keyword carries a red,
icon-only trash button.

## Grammar

Controls sit in-line via `section(text, button)`, which is the only grammar that puts a control after its
own text rather than in a row beneath a list of labels. Mutations answer with **blocks**, so the re-render is
framed exactly as the first render was; a change that cannot be applied answers with a **notice**, the
private grammar.

## What the panels cannot do

A component handler receives no container, so the module captures its config surface once in `onLoad` and
every handler writes through it. Without `config.write` granted by the deployment, the panels render and
every toggle is a display — the failure the module refuses to hide: `requireSurface()` throws rather than
silently doing nothing.

## Rules

- BARD removes only a role **BARD granted** — the grant ledger, not the configuration, is the source of truth.
  At most three removals in one pass, and 25 a minute for the guild, then removal pauses by itself.
- **One role per call, never an array.** `member.roles.add(array)` / `remove(array)` PATCH the member's whole
  role list, rebuilt from the guild role cache — and every role that cache lacks is dropped. That is the
  role-stripping incident; see `docs/RENDERER-AND-GRAMMAR.md` §6.
- An **unmapped** axis is left alone, never stripped.
- Status keywords match **whole words**, so a guild called "Nova" does not match "innovative".
- A role **above the bot** is refused at store time rather than promised and lost at restore time.

## Verified

- 118 tests: the axis catalogue, game detection, config parsing (including junk input), toggling, role
  assignment, the keyword limits, the settings→mapping bridge, gateway payload reading, the per-role write
  guard, and the role-cache drift report.
- Typecheck against `@quixotic_mnemonics/swastik` under `strict`, `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`; `manifest.json` satisfies the module contract; the bundle loads with
  3 commands, 3 pages, 6 component handlers and 4 gateway handlers.

## The acting half

Four gateway handlers reconcile a member on the events that can change their state:

| event | why |
|---|---|
| `presenceUpdate` | playing, watching, streaming, listening, custom status |
| `voiceStateUpdate` | joined or left a voice channel |
| `guildMemberUpdate` | nickname or role edits, so a hand-granted managed role is re-evaluated |
| `guildMemberAdd` | nothing else fires for a new member until they change state |

Two rules keep this safe to run against every member: **BARD removes only what BARD granted** — the grant
ledger, not the configuration — and **an empty delta makes no API calls**, so an idle guild costs nothing.
Every role write is one role per call on the per-role route. Role edits pass through a token bucket
(20 burst, 4/second) rather than a fixed sleep.

A member holding a role the guild's role cache does not is reported once per guild as
`bard-role-cache-drift` — that condition is what the array form turned into a removal.

**Not verified:** no live guild was run. `readLiveState` is tested against gateway-shaped payloads and
`reconcileMember` against a fake member, but the real Discord round trip — and the role edits themselves —
are unexercised. They need a running host.
