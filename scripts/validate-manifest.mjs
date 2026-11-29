import { readFileSync } from 'node:fs';
import { moduleManifestSchema } from '@quixotic_mnemonics/swastik/manifest';
const path = process.argv[2];
const raw = JSON.parse(readFileSync(path, 'utf8'));
const parsed = moduleManifestSchema.safeParse(raw);
if (!parsed.success) {
  console.log('INVALID');
  for (const i of parsed.error.issues) console.log(` - ${i.path.join('.')}: ${i.message}`);
  process.exit(1);
}
console.log(`VALID  name=${parsed.data.name} tier=${parsed.data.tier} intents=[${parsed.data.intents.join(',')}] commands=${parsed.data.commands.length}`);
