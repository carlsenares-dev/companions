import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
for (const args of [[], ['--check']]) {
  const { status } = spawnSync(process.execPath, ['tools/stills.mjs', '--only', 'hermes', ...args], { stdio: 'inherit' });
  if (status !== 0) throw Error('Could not refresh the menu pictures');
}
console.log('STILLS', JSON.stringify(JSON.parse(readFileSync('companions/hermes/stills.json', 'utf8'))));
console.log('PICTURE companions/hermes/stills.png');
for (const line of readFileSync('companions/hermes/stills.png').toString('base64').match(/.{1,2000}/g)) console.log('P:' + line);
