// Draws a few strips (or one companion's small pictures: stills <id>) and writes them to the output as text, every line numbered, all of it twice.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [what, id] = process.argv.slice(2), stills = what === 'stills', out = stills ? `companions/${id}` : mkdtempSync(join(tmpdir(), 'strips-'));
const { status } = spawnSync(process.execPath, stills ? ['tools/stills.mjs', '--only', id] : ['tools/gallery.mjs', '--only', what, '--out', out], { stdio: 'inherit' });
const names = stills ? ['stills.png', 'stills.json'] : readdirSync(out, { recursive: true }).filter(name => name.endsWith('.png'));
for (const again of [0, 1]) for (const name of names) {
  const bytes = readFileSync(join(out, name)), lines = bytes.toString('base64').match(/.{1,1500}/g);
  console.log(`PICTURE2 ${name} ${lines.length} ${createHash('sha256').update(bytes).digest('hex')}`);
  lines.forEach((line, i) => console.log(`Q:${name}:${i}:${line.length}:${line}`));
}
process.exitCode = status;
