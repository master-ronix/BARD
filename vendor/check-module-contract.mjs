#!/usr/bin/env node
/**
 * The module contract, checkable in the MODULE's own repository — DOC-208.
 *
 * WHY THIS EXISTS. `DOC-131` records that the seven module guards in this framework exit 0 having asserted
 * nothing, because the module sources are not in this repository's CI and never can be: a workflow here
 * cannot read five other private repositories without a secret this CI does not have. The right answer is
 * the one the corpus already implies — **a module's contract is asserted in the module's own repository**,
 * where the source is and where the token already exists.
 *
 * So this is a TOOL, not a CI step of this repository. A module repository calls it on its own manifest and
 * fails its own build. It lives here because the contract does: one definition, one implementation, and the
 * module repos cannot drift from it.
 *
 * USAGE
 *   node apps/main/scripts/check-module-contract.mjs <path/to/manifest.json> [--tag v1.2.3] [--first-party]
 *
 *   --tag         the release tag being published; the version must match it, or the release is mislabelled
 *   --first-party declares that this module ships inside the image (the five core modules and hello-world);
 *                 it is then allowed to omit `devUsername`, which every other module must carry
 *
 * Exit 0 = the manifest may be published. Exit 1 = it may not, and every reason is printed.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** The reserved slugs, mirrored from `module-id.ts`. Kept in step by the guard that reads both. */
const RESERVED = new Set([
  'dumby',
  'system',
  'core',
  'shared',
  'framework',
  'platform',
  'swastik',
  'twill',
  'pixel',
  'bccm',
  'mdis',
  'admin',
  'administrator',
  'official',
  'moderator',
  'staff',
  'support',
  'owner',
  'root',
  'security',
  'auth',
  'internal',
  'module',
  'modules',
  'tier',
  'build',
  'deploy',
  'licence',
  'license',
  'selftest',
  'configuration',
  'dashboard',
  'hello-world',
  'info',
  'marketplace',
]);

const TIERS = new Set(['core', 'standard', 'marketplace', 'admin']);
const CATEGORIES = new Set(['audio', 'community', 'security', 'integrations', 'utility']);
const VISIBILITY = new Set(['public', 'unlisted', 'private']);
const NAME_RE = /^[a-z][a-z0-9-]*$/;
const SEMVER_RE = /^\d+\.\d+\.\d+$/;

const args = process.argv.slice(2);
const manifestPath = args.find((a) => !a.startsWith('--'));
const tagIndex = args.indexOf('--tag');
const tag = tagIndex === -1 ? undefined : args[tagIndex + 1];
const firstParty = args.includes('--first-party');

if (manifestPath === undefined) {
  console.error('usage: check-module-contract.mjs <manifest.json> [--tag v1.2.3] [--first-party]');
  process.exit(2);
}

const path = resolve(manifestPath);
if (!existsSync(path)) {
  console.error(`FAIL — ${path} does not exist`);
  process.exit(1);
}

let manifest;
try {
  manifest = JSON.parse(readFileSync(path, 'utf8'));
} catch (err) {
  console.error(
    `FAIL — ${path} is not valid JSON: ${err instanceof Error ? err.message : String(err)}`,
  );
  process.exit(1);
}

const failures = [];
const bad = (rule, message) => failures.push(`${rule} — ${message}`);
const ok = (label) => console.log(`ok   — ${label}`);

// ── identity ────────────────────────────────────────────────────────────────
const name = typeof manifest.name === 'string' ? manifest.name : '';
if (name === '') bad('name', 'missing');
else if (!NAME_RE.test(name)) bad('name', `"${name}" is not lowercase-kebab (^[a-z][a-z0-9-]*$)`);
// The reserved set exists so no DEVELOPER can claim the framework's names. The framework itself holds
// them, so `--first-party` exempts the five — which is the whole reason the set contains them.
else if (!firstParty && RESERVED.has(name)) {
  bad('name', `"${name}" is reserved — the platform refuses to assign it to a developer`);
} else ok(`name "${name}" is a ${firstParty ? 'first-party' : 'claimable'} slug`);

// ── version ─────────────────────────────────────────────────────────────────
const version = typeof manifest.version === 'string' ? manifest.version : '';
if (!SEMVER_RE.test(version)) bad('version', `"${version}" is not semver (\\d+.\\d+.\\d+)`);
else if (tag !== undefined && tag.replace(/^v/, '') !== version) {
  bad(
    'version',
    `the manifest says ${version} but the release tag says ${tag} — the asset is mislabelled`,
  );
} else ok(`version ${version}${tag === undefined ? '' : ` matches tag ${tag}`}`);

// ── description ─────────────────────────────────────────────────────────────
const description = typeof manifest.description === 'string' ? manifest.description : '';
if (description.length === 0) bad('description', 'missing');
else if (description.length > 120)
  bad('description', `${description.length} characters, the limit is 120`);
else ok(`description is ${description.length} characters`);

// ── tier, and the rules each tier carries ───────────────────────────────────
const tier = typeof manifest.tier === 'string' ? manifest.tier : '';
if (!TIERS.has(tier)) bad('tier', `"${tier}" is not one of ${[...TIERS].join(', ')}`);
else ok(`tier "${tier}"`);

if (tier === 'marketplace') {
  const category = manifest.marketplaceCategory;
  if (!CATEGORIES.has(category)) {
    bad(
      'marketplace.category',
      `a marketplace module must declare one of ${[...CATEGORIES].join(', ')}; it declares ${JSON.stringify(category)}`,
    );
  } else ok(`marketplaceCategory "${category}"`);
} else if (manifest.marketplaceCategory != null) {
  bad('marketplace.category', `only a marketplace module may declare one; this is "${tier}"`);
}

// ── the developer's credit ──────────────────────────────────────────────────
const devUsername = manifest.devUsername;
if (firstParty) {
  if (devUsername !== undefined) {
    bad(
      'devUsername',
      'a first-party module credits the framework; declaring one would name an account',
    );
  } else ok('first-party: devUsername absent, which is what absence MEANS');
} else if (typeof devUsername !== 'string' || devUsername === '') {
  bad('devUsername', 'a third-party module must name the developer account that owns it');
} else ok(`devUsername "${devUsername}"`);

// ── devId must NOT be here ──────────────────────────────────────────────────
if (Object.hasOwn(manifest, 'devId')) {
  bad(
    'devId',
    'the manifest speaks the developer USERNAME, never the id — the schema is strict and this key is refused',
  );
}

// ── visibility ──────────────────────────────────────────────────────────────
if (!VISIBILITY.has(manifest.visibility)) {
  bad('visibility', `"${String(manifest.visibility)}" is not one of ${[...VISIBILITY].join(', ')}`);
} else ok(`visibility "${manifest.visibility}"`);

// ── commands ────────────────────────────────────────────────────────────────
const commands = Array.isArray(manifest.commands) ? manifest.commands : [];
const seen = new Set();
for (const command of commands) {
  const commandName = typeof command?.name === 'string' ? command.name : '';
  if (commandName === '') bad('commands', 'a command entry has no name');
  else if (!NAME_RE.test(commandName)) bad('commands', `"${commandName}" is not lowercase-kebab`);
  else if (seen.has(commandName)) bad('commands', `"${commandName}" is declared twice`);
  else seen.add(commandName);
}
if (commands.length === 0) ok('commands: none declared — a module may be events or services only');
else if (failures.every((f) => !f.startsWith('commands'))) {
  ok(`${commands.length} command(s), all uniquely named: ${[...seen].join(', ')}`);
}

// ── the packed layout ───────────────────────────────────────────────────────
//
// DOC-224. A manifest can satisfy every rule above and still produce an asset the deploy flow refuses, because
// the refusal is about the TARBALL, not the manifest. `normaliseBundleLayout` in fetch-module-releases.mjs
// bridges exactly one npm layout — `dist/index.js` becomes the root `index.js` — and accepts nothing else. A
// module whose `main` is `dist/src/index.js` packs to `package/dist/src/index.js`, the normaliser looks for
// `package/dist/index.js`, finds nothing, and the module is reported `missing` at boot: a layout fault reported
// as an absence, in a log an author may never read.
//
// The three marketplace modules declared exactly that. This check exists so their repositories catch it before
// a tag is cut, rather than at the deploy.
{
  const packagePath = join(dirname(path), 'package.json');
  if (!existsSync(packagePath)) {
    ok('packed layout: no package.json beside the manifest, so `main` cannot be checked here');
  } else {
    let pkg = null;
    try {
      pkg = JSON.parse(readFileSync(packagePath, 'utf8'));
    } catch (err) {
      bad(
        'layout',
        `package.json is not valid JSON: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    if (pkg !== null) {
      // Absent `main` is npm's default of `index.js` at the package root, which is already the layout the deploy
      // flow reads. Only a DECLARED main can be wrong.
      const main = typeof pkg.main === 'string' ? pkg.main.replace(/^\.\//, '') : undefined;
      if (main === undefined) {
        ok(
          'packed layout: no `main` declared, so npm defaults to index.js at the root — the layout the deploy flow reads',
        );
      } else if (main === 'index.js' || main === 'dist/index.js') {
        ok(`packed layout: \`main: ${main}\` is a layout the deploy flow can bridge`);
      } else {
        bad(
          'layout',
          `\`main: ${main}\` packs to package/${main}, and the deploy flow reads only package/manifest.json + package/index.js, bridging package/dist/index.js and nothing deeper — set "rootDir": "src" with "outDir": "dist" and main "dist/index.js", or copy dist/src/index.js to dist/index.js after the build`,
        );
      }
    }
  }
}

// ── the summary ─────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`\n${failures.length} contract failure(s) in ${path}:`);
  for (const failure of failures) console.error(`  FAIL ${failure}`);
  process.exit(1);
}
console.log(`\nOK: ${name}@${version} satisfies the module contract`);
