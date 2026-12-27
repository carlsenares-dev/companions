// Return the small menu pictures and their row numbers along with the checks.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { wrongIn } from './stills/rows.mjs';
import { sizeOf } from './stills/png.mjs';

const out = mkdtempSync(join(tmpdir(), 'menu-'));
const { status } = spawnSync(process.execPath, ['tools/stills.mjs', '--only', 'anubis', '--out', out], { stdio: 'inherit' });
if (status !== 0) process.exit(1);
const issues = wrongIn('anubis', JSON.parse(readFileSync(join(out, 'anubis', 'stills.json'))), sizeOf(readFileSync(join(out, 'anubis', 'stills.png'))));
console.log('Anubis menu check', issues);
if (issues.length) process.exitCode = 1;
for (const name of ['stills.json', 'stills.png', 'moments.png']) {
  console.log('PICTURE ' + name);
  for (const line of readFileSync(join(out, 'anubis', name)).toString('base64').match(/.{1,2000}/g)) console.log('P:' + line);
}
