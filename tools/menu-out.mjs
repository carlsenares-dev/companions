import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

for (const args of [[], ['--check']]) {
  const { status } = spawnSync(process.execPath, ['tools/stills.mjs', '--only', 'cupid', ...args], { stdio: 'inherit' });
  if (status !== 0) process.exit(1);
}
for (const kind of ['png', 'json']) {
  console.log('MENU ' + kind);
  for (const line of readFileSync('companions/cupid/stills.' + kind).toString('base64').match(/.{1,2000}/g)) console.log(kind + ':' + line);
}
