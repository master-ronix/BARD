# BARD — presence-driven role synchronisation

A Dumby Suite module. Keeps a member's roles in step with what they are *currently doing*: playing,
watching, streaming, listening, sitting in voice, or advertising the server in their custom status.

Five independent axes, one invariant — **the role set equals the function of current state**.

| | |
|---|---|
| Tier | `marketplace` — opt-in, disabled by default, guild-scoped |
| Package | `@quixotic_mnemonics/module-bard` |
| Intents | `GuildPresences`, `GuildMembers`, `GuildVoiceStates` |
| Storage | none. The guild's own module config is the whole state |
| Capabilities | baseline only — no SQL, no repository, no job, no task |

## Why it holds no storage

A role mirror needs no table. Everything BARD knows is either in Discord (the member's roles and presence)
or in the guild's module config (the mapping). A module that stores nothing cannot corrupt anything, and
there is no cache to fall out of step with the truth. That is a deliberate design choice, not a gap.

## The two rules that make it safe to run on any member

1. **Only managed roles are removed.** `diffRoles` removes a role only if it is in the guild's mapping.
   A role a human granted by hand is never touched, even when it is not in the desired set. The original
   bot removed its five roles from every member unconditionally, which silently erased manual grants.
2. **An unmapped axis is left alone.** A guild that maps only gaming never has its voice roles stripped.

## Status keywords match whole words

The original matched the guild name as a *substring*, so a guild called "Nova" granted the role to anyone
whose status contained "innovative", and any status that was a substring of the guild name matched. BARD
matches whole words only and refuses a keyword shorter than three characters.

## Prerequisites — outside this repository

- **`GuildPresences` and `GuildMembers` are privileged.** The host now accepts a module-declared privileged
  intent and warns at boot (`gateway-privileged-intents-requested`), but the intent must *also* be enabled
  for the application in the **Discord Developer Portal**. Without it the gateway closes `4014` and BARD
  receives no events.
- The host raises its presence and voice-state caches (bounded at 500) only because BARD declares these
  intents. A host that has not been updated to accept module-declared privileged intents will refuse to
  load this module — that refusal is the `code-gap` closed by `UR-20261128-251`.

## Layout

```
manifest.json            the contract: tier, intents, commands, config schema
src/index.ts             defineModule — manifest, commands, pages
src/commands/            two commands, no business logic
src/pages/               render surfaces for each command
src/services/
  role-reconciler.ts     the rules, as pure functions (no Discord, no clock)
  role-budget.ts         a token bucket, not a sleep
locales/en-US.json
tests/                   vitest
```

## Verified

- Type-checks against `@quixotic_mnemonics/swastik` with `strict`, `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`.
- `manifest.json` parses against the SDK's `moduleManifestSchema` (`.strict()`).
- 19 assertions over the pure services executed and passing: whole-word status matching, per-axis mapping,
  the managed-role guard, idempotence, and the budget's refill and capacity behaviour.

**Not verified here:** no live guild was run. The adapter from a discord.js event to these rules, and the
role edits themselves, are unexercised — they need a running host.

## Commands

- `/bard-status` — the mapping this server has configured and the last reconciliation
- `/bard-sync` — reconcile every member now, against the role budget

Both require `MOD` and above.
