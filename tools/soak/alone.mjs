// The preview with everyone on screen, left alone for two minutes at a time (tools/livecheck.mjs), again and again
// with another seed: whether anyone runs into an error on its own or with the others.
//   node tools/soak/alone.mjs [--for <seconds>] [--seed <number>]     (60 seconds, seed 1)
// Exit code 1 when anyone did, with what plays that run again.
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readOptions } from './options.mjs';

const { for: seconds = 60, seed = 1 } = readOptions('node tools/soak/alone.mjs [--for <seconds>] [--seed <number>]', { for: 'seconds', seed: 'seed' }, process.argv.slice(2));
const until = Date.now() + seconds * 1000, bad = [];
let runs = 0;
// (Each number has 100 seeds of its own: 7 plays 700 to 799.)
for (; runs < 100 && (!runs || Date.now() < until); runs++) {
  const one = (seed % 1e7) * 100 + runs;
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, '../livecheck.mjs'), '120000', 'natural'],
    { env: { ...process.env, SEED: String(one) }, encoding: 'utf8' });
  if (status === 0) continue;
  bad.push(one);
  console.log(`--- SEED=${one} node tools/livecheck.mjs 120000 natural\n${stdout}${stderr}`);
}
console.log(`${runs} runs of two minutes, ${bad.length} with an error`);
process.exitCode = bad.length ? 1 : 0;
