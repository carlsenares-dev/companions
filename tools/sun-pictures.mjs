// Make the menu strip and report the updated look groups.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
for (const script of ['stills', 'look-groups']) {
  const { status } = spawnSync(process.execPath, ['tools/' + script + '.mjs', '--only', 'apollo'], { stdio: 'inherit' });
  if (status) process.exitCode = status;
}
for (const line of readFileSync('engine/look-groups-data.js', 'utf8').split('\n')) if (line.includes('apollo')) console.log('GROUPS ' + line);
for (const name of ['stills.json', 'stills.png']) {
  console.log('PICTURE ' + name);
  for (const line of readFileSync('companions/apollo/' + name).toString('base64').match(/.{1,2000}/g)) console.log('P:' + line);
}
const check = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-timeout=60000', 'tools/stills.test.mjs', 'tools/look-groups.test.mjs'], { stdio: 'inherit' });
if (check.status) process.exitCode = check.status;
