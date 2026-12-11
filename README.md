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

- Only **managed** roles are removed; a role granted by hand is never touched.
- An **unmapped** axis is left alone, never stripped.
- Status keywords match **whole words**, so a guild called "Nova" does not match "innovative".
- A role **above the bot** is refused at store time rather than promised and lost at restore time.

## Verified

- 37 tests: the axis catalogue, game detection, config parsing (including junk input), toggling, role
  assignment, and the keyword limits.
- Typecheck against `@quixotic_mnemonics/swastik` under `strict`, `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`; `manifest.json` satisfies the module contract; the bundle loads with
  3 commands, 3 pages and 6 component handlers.

**Not verified:** no live guild was run. The gateway path from a Discord presence to the reconciler, and the
role edits themselves, are unexercised — they need a running host.
