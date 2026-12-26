# BARD — renderer, grammar, and the defects that shaped them

This document records what BARD's interface must obey, what broke while building it, and why each fix took the
shape it did. It exists because the same class of fault recurred across a dozen deploys, and because the
knowledge that would have prevented it was scattered through code comments rather than written down.

---

## 1. The grammar rule

**Grammar is decided by the FINAL PREDICATED STATE of the surface, not by a flag on the command.**

| Final state | Grammar | What it carries |
|---|---|---|
| Public page | **Standard** | banner, identity band, accent, blocks, footer |
| Private message | **Notice** | one compact message — no banner, no band, no accent, no footer, no pre-built blocks |

A command's first reply **cannot** be private: the deferral is public and its visibility cannot be changed
afterwards. A **follow-up can** be private. So a public panel plus a private confirmation is two messages, and
only the second may wear the notice grammar.

### The fact that settles it

Discord's own documentation:

> "The ephemeral flag will be ignored, and the value you provided in the initial defer response will be
> preserved, as **an existing message's ephemeral state cannot be changed**."

and, on the first follow-up after a deferral:

> "`flags` can be set to `64` to mark the message as ephemeral, except when it is the first followup message to
> a deferred Interactions Response. In that case, the `flags` field will be ignored."

**Consequence:** a module that sends its private confirmation from inside `execute` has it swallowed into the
public panel. The host must send it *after* the final render. Implemented in `command-router.ts`
(`followUp` declared by the module, sent by the host after `editFinalWithFallback`).

---

## 2. The block vocabulary

A module's `blocks` are **`RenderBlock`** — discriminated by `kind`:

```ts
| { kind: 'text'; content: string }
| { kind: 'section'; content: string; accessory: PageActionButton | { thumbnail } }
| { kind: 'row'; buttons: readonly PageActionButton[] }
| { kind: 'entitySelect'; selectType: 'role' | … ; customId: string }
```

**Not Components V2**, which is discriminated by `type` (10, 9, 1). Both dispatch paths — a page's blocks
through `splitPageBlocks`, a component's through `host.renderBlocks` — go through `CoreRenderer.render`, and it
understands only `kind`.

An unrecognised block is **silently discarded**. There is no error, no warning: the page renders empty and the
framework falls back to stringifying the page data. That is the `[object Object]` class of failure.

### Two properties of a control

- `customId` is **camelCase** on a `RenderBlock` accessory (`custom_id` is the Components V2 spelling).
- `emojiName` is the icon's name; the renderer resolves it to `emoji: { name, id }` via `resolveSlot`. A
  component handler has no emoji helper — it does not need one, because the name travels in the block.

---

## 3. The page contract

`page-data.ts`:

```ts
if (typeof rendered === 'object' && rendered !== null && 'blocks' in rendered) {
  const { data, blocks } = rendered;
  return { ...data, blocks };
}
// otherwise: treat it as plain page data
```

A page **must** return `{ data, blocks }`. A bare array is an object without a `blocks` property, so it takes
the fallback path and is stringified.

A page does **not** receive the command's data. `ModulePageReadModel` has no `data` field. A page reads what it
needs itself.

---

## 4. The command contract

`command-router.ts`:

```ts
const declaredPageData = (declaredResponse as { data?: … } | null)?.data;
…(Array.isArray(declaredPageData?.['blocks']) ? splitPageBlocks(…) : {})
```

**The command's returned `data` is what is rendered.** A command that returns its own state object attaches no
blocks and that object is stringified into the panel.

Two consequences that cost real deploys:

1. A command that writes configuration and then returns the page data the provider rendered **before** the
   write returns a stale panel. It must rebuild from the settings it just saved.
2. A `data` object needs both keys: `blocks` (drawn) and `lines` (read by `renderStructured`, which handles
   `title` / `lines` / `groups`). Without `lines`, `genericSections` does `String(first[1])` on the blocks
   array.

---

## 5. The ephemeral branch

```ts
if (input.ephemeral === true) {
  components.push(textDisplay(sections.join('\n\n')));   // was: blocks ignored entirely
}
```

An ephemeral descriptor **skipped the identity band, the footer, and every block**. A panel whose content is
blocks arrived as one line of text. This is why "grammar broken" reports kept recurring: the surface was being
rendered by the notice grammar while carrying page content.

Fixed: an ephemeral card renders its blocks when it has them, and its sections when it does not. The frame still
differs — that is the point of the two grammars.

---

## 6. The role-stripping incident

**The most damaging defect in this module's history.** Members lost roles BARD had no business touching, for
three weeks across the 2.x–5.x series. It had two causes, and the second one was under the first the whole
time.

### 6.1 The first cause — an event decided axes whose facts it did not carry (fixed 2026-12-15, v4.0.0)

`presenceUpdate` delivers a member with **no voice state**. `voiceStateUpdate` delivers one with **no
activities**. The reconciler ran every axis on every event, so:

- a presence change computed `inVoice: false` → **removed the voice role**
- a voice change computed `playing: false` → **removed the activity role**

Each event stripped the roles whose facts it did not carry, and the next event re-added them. To the member this
looked like BARD removing their roles and later restoring them.

**Fix:** an event declares the axes it can decide — `PRESENCE_SCOPE`, `VOICE_SCOPE`, `FULL_SCOPE` — and the
managed set is filtered by that scope. A role can only be removed by an event that actually saw its fact.

### 6.2 The second cause — the array form of `roles.add` / `roles.remove` (fixed 2026-12-26, v5.10.0)

Every guard above was looking at `delta` — BARD's model of what the operation meant. The damage was in the wire
format of the call. discord.js 14.27, `GuildMemberRoleManager`:

```js
// add(array)          newRoles = [...new Set(resolvedRoles.concat(...this.cache.keys()))];
// remove(array)       newRoles = this.cache.filter(role => !resolvedRoles.includes(role.id));
return this.set(newRoles, reason);        // set() → this.member.edit({ roles, reason }) → ONE PATCH, whole list

// and this.cache is built by DROPPING what the guild cache lacks:
for (const roleId of this.member._roles) {
  const role = this.guild.roles.cache.get(roleId);
  if (role !== undefined) cache.set(roleId, role);
}
```

So `member.roles.add(['vibing.'])` did not add a role. It rebuilt the member's **entire** role list from the
guild role cache and PATCHed it. Any role missing from that cache fell out of the list, and Discord removed it —
`connected.`, `dynasty.`, `disturb.me`, `! 0011.`, none of which was ever in the managed set, the ledger, or
any limit.

**Why no guard could see it:** the roles were never in `delta.remove`. BARD never asked to remove them; the
removal was a side effect of the ADD, in the same PATCH.

**Fix:** one role per call, always the string form, which takes the per-role route
(`PUT`/`DELETE /guilds/{g}/members/{u}/roles/{role}`) and touches nothing else. The `RoleCollectionLike` type
takes `string`, not `string[]`, so an array cannot be passed by accident again.

### 6.3 The audit-log signature

A useful forensic rule, from the incident's own logs:

> **One audit entry carrying both `01 Added a role` and `02 Removed some roles` = one PATCH = a full-list
> replace.**

When a removal shows up that you did not request, check whether it has its own entry or is a diff riding an
add event. If it is the latter, suspect a collection-replacing library call before you suspect your own
removal code. The per-role route issues separate PUT/DELETE calls and therefore separate entries — so "one
entry, both halves" now points specifically at a collection-replacing call.

**Invariant, tested:** BARD only ever removes a role BARD granted; every write is one role per call; a
hand-granted role is untouched in every scope.

### 6.4 The generalisable heuristic

> For any library call that takes a collection and claims incremental semantics, **verify it is not
> implemented as a full replace**. `add(array)` reading as "add these" while meaning "replace with these plus
> the cached remainder" is exactly the shape of bug that lives below the abstraction line — and every guard
> you add above it is structurally blind to it.

---

## 7. The banner that never changed

Four consecutive releases replaced `assets/banner.png`. The panel kept showing the old image.

The file was correct every time. The **URL** was the problem:

```ts
`https://${publicDomain}/modules/${name}/${banner}`
```

A stable URL, served with `cache-control: public, max-age=86400`. Discord caches media by URL, so the CDN kept
returning the first image it ever fetched. The accent changed immediately in the same releases, because a colour
travels in the payload rather than behind a URL — that asymmetry was the answer.

**Fix:** the URL carries the module version as a cache key. A new banner ships in a new release; a new release
has a new version; the URL moves and Discord fetches the new image.

---

## 8. Icons

The framework's own icons — `dumby_home`, `dumby_module`, the notice marks — are **monochrome white outline art
on transparent, 256×256, one stroke weight**.

BARD's were coloured tiles with filled glyphs: a different visual language in the same message. Redrawn as white
outline art at 256×256 with a 15px stroke — microphone, controller, broadcast arcs, screen with a play mark,
headphones, tag, joystick, and the two toggle marks.

A toggle carries the **state**, not the axis: a check when live, a bar when not. The axis icon already prefixes
the name in the text.

---

## 9. Parity with the original BARD

The original is 619 lines of `discord.py` with one hardcoded guild and eight role ids. Compared function by
function:

| Original | Here | Verdict |
|---|---|---|
| `safe_add_role` / `safe_remove_role` | `reconcileMember` | Equivalent, and scoped |
| `discord.Forbidden` handled by name | `describeRoleFailure` | **Restored** — a refused edit now names the hierarchy and is raised so the host logs it |
| `get_guild_role` (id → role) | role ids in config | Equivalent |
| `is_human_member` | `LiveState.isBot` | Equivalent |
| `status_matches_server` — substring both ways | vanity keywords, whole-word | **Better** — the original matched `server_name in status or status in server_name`, so "Nova" matched "innovative" |
| `cleanup_roles_on_startup` | **none** | **Missing, and not implementable from a module** — it needs to enumerate guild members, which a module has no capability to do. The original could because it held a client. |
| `update_activity_roles` | `desiredRolesFor` | Equivalent |
| `update_voice_channel_role` | `desiredRolesFor` | Equivalent, plus per-bot handling |
| `update_status_role` | vanity block | Equivalent |
| `on_presence_update` | `presenceUpdate` handler | **Better** — the original recomputed everything from a presence that carries no voice state |
| `on_voice_state_update` | `voiceStateUpdate` handler | **Better** — same reason, in reverse |
| `on_member_join` / `on_member_update` | `guildMemberAdd` / `guildMemberUpdate` | Equivalent |
| `on_error` | host `module-event-error` | Equivalent — a thrown handler is logged with its reason |
| asyncio queue for rate limiting | `RoleBudget` token bucket | Equivalent |
| hardcoded guild + role ids | per-guild config, admin commands | **Better** |

Two original behaviours are deliberately absent: the unconditional startup sweep (above), and the hardcoded
single guild.

## 10. Known gaps

| Gap | State |
|---|---|
| Startup sweep | **not implementable from a module** — no member enumeration capability |
| Select inside a modal | Discord rejects the form ("input Discord will not accept"). Avoided, not solved. |
| Grammar as a general renderer principle | implemented for follow-ups; not encoded as a rule the renderer enforces. |
| Live verification | the acting path is proven by test, not by observation on a server. |

---

## 11. What to check when something is wrong

| Symptom | Line to look for |
|---|---|
| Is it the new build? | `module-fetch: <slug>` · `module-volume-loaded` |
| Did the event arrive? | `module-event <name> module=<slug>` |
| Did the command run? | `command-invocation` · `command-executed` · `command-execution-error` |
| Is the message invalid? | `render-rejected` · `page-render-failed` · `page-rendered-empty` |
| Did the control answer? | `component-invoker-mismatch` · `module-component-prefix-refused` |
| Did an icon upload? | `module-emoji-upload` · `module-emoji-upload-failed` |
| Was the banner dropped? | `module-banner-skipped` · `banner-url-dropped` |
| Is the guild role cache behind the gateway? | `bard-role-cache-drift` (once per guild, with the missing ids) |

Postgres, Redis, build and HTTP logs have never answered a question about this module.
