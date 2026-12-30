// Only for trying: some parts of the live test in the place of the long run.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
const arg = name => process.argv[process.argv.indexOf(name) + 1], here = import.meta.dirname, parts = readFileSync(path.join(here, 'parts.txt'), 'utf8').trim();
let red = 0;
for (let turn = 1; turn <= 3; turn++) {
  console.log(`== turn ${turn}`);
  const { status } = spawnSync('node', [path.join(here, 'run.mjs'), '--app', arg('--app'), '--out', path.join(arg('--out'), String(turn)), '--only', parts, '--all'], { stdio: 'inherit' });
  if (status) red++;
}
process.exit(red ? 1 : 0);
