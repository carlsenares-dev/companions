import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const { status } = spawnSync(process.execPath, ['tools/stills.mjs', '--only', 'bastet'], { stdio: 'inherit' });
if (status !== 0) throw new Error('stills failed');
for (const name of ['stills.json', 'stills.png']) {
  console.log('PICTURE ' + name);
  for (const line of readFileSync('companions/bastet/' + name).toString('base64').match(/.{1,2000}/g)) console.log('P:' + line);
}
