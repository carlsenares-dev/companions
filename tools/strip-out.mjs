// Write gallery strips to a text log. For a selection of attacks, also compare all pest frames by their pixel digests.
//   node tools/strip-out.mjs strips duel-attacks --attack bident,pinch
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [, , command, ids, ...options] = process.argv;
if (command !== 'strips' || !ids) throw new Error('Expected strips and a comma-separated list of strip ids');
const out = mkdtempSync(join(tmpdir(), 'strips-'));
const child = spawnSync(process.execPath, ['tools/gallery.mjs', '--only', ids, '--out', out, ...options], { stdio: 'inherit', timeout: 285000 });
if (child.status !== 0) throw child.error ?? new Error('No strips');
for (const name of readdirSync(out, { recursive: true })) if (name.endsWith('.png')) {
  console.log(`PICTURE ${name}`);
  for (const line of readFileSync(join(out, name)).toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`);
}
