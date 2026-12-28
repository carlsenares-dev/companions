import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

for (const args of [[], ['--check']]) {
  const { status } = spawnSync(process.execPath, ['tools/stills.mjs', '--only', 'cupid', ...args], { stdio: 'inherit' });
  if (status !== 0) process.exit(1);
}
console.log('STILLS');
console.log(readFileSync('companions/cupid/stills.json', 'utf8'));
console.log('PICTURE stills.png');
for (const line of readFileSync('companions/cupid/stills.png').toString('base64').match(/.{1,2000}/g)) console.log('P:' + line);
