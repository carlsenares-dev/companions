import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const file = 'engine/abilities/overflow.js';
const source = readFileSync(file, 'utf8');
try {
  for (const [test, before, after] of [
    ['ability comes', "stand: 'beside', play", "stand: 'beside'"],
    ['the ninth bit', 'caught = strike(foe);', 'caught = strike(foe); strike(foe);'],
    ['the ninth bit', '10 - sign*i', '9 - sign*i'],
    ['the ninth bit', 'hop(arc) *', 'Math.min(1, 1.1*hop(arc)) *'],
    ['opens the guard', 'knockout: true', 'knockout: false'],
    ['one strike each', 'if (caught && present())', 'if (struck)'],
    ['Bit lands', 'bit.y = byte.y + dy;', ''],
    ['bottom cell', 'high(foe) + r', '0 + r'],
    ['both orders', 'owner: bit', 'owner: null'],
    ['taking away', 'props.delete(prop);', ''],
    ['opens the guard', 'if (t >= HIT && !struck)', 'if (false)'],
  ]) {
    if (!source.includes(before)) throw new Error(before);
    writeFileSync(file,source.replace(before,after));
    const r = spawnSync(process.execPath,['--test','--test-name-pattern='+test,'tools/duo-bit-byte.test.mjs'],{encoding:'utf8'});
    console.log(test,before, r.status, r.stdout.split('failing tests:').at(-1).slice(0,600),r.stderr.slice(0,200));
    if (r.status !== 1 || !r.stdout.includes('AssertionError')) process.exitCode = 1;
    writeFileSync(file,source);
  }
} finally { writeFileSync(file,source); }
