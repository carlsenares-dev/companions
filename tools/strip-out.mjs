// Draws a few strips and writes them to the output as text.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'strips-')), { status } = spawnSync(process.execPath, ['tools/gallery.mjs', '--only', process.argv[2], '--out', out], { stdio: 'inherit' });
for (const name of readdirSync(out, { recursive: true })) if (name.endsWith('.png')) {
  const patch = spawnSync('git', ['diff', '--binary', '--no-index', '/dev/null', name], { cwd: out, encoding: 'utf8', maxBuffer: 4000000 });
  if (patch.status !== 1 || !patch.stdout.includes('GIT binary patch')) throw new Error(patch.stderr);
  console.log('PICTURE', name, readFileSync(join(out, name)).length);
  for (const line of patch.stdout.match(/[\s\S]{1,2000}/g)) console.log('G:' + JSON.stringify(line));
}
process.exitCode = status;
