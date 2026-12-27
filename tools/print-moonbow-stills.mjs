import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

for (const flags of [[], ['--check']]) {
  const { status, error } = spawnSync(process.execPath, ['tools/stills.mjs', '--only', 'artemis', ...flags], { stdio: 'inherit' });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}
for (const name of ['stills.png', 'stills.json']) {
  console.log(`PICTURE ${name}`);
  const file = readFileSync(`companions/artemis/${name}`);
  for (const part of file.toString('base64').match(/.{1,2000}/g)) console.log(`P:${part}`);
}
