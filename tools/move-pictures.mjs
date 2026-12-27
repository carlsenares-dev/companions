// Return the small move pictures, their index and the measured looks for one companion.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
function run(name, ...args) {
  const { status } = spawnSync(process.execPath, ['tools/' + name + '.mjs', ...args], { stdio: 'inherit' });
  if (status !== 0) process.exitCode = 1;
  return status === 0;
}
const id = 'aphrodite';
if (run('stills', '--only', id)) {
  console.log('PICTURE stills.png');
  for (const line of readFileSync('companions/aphrodite/stills.png').toString('base64').match(/.{1,2000}/g)) console.log('P:' + line);
  for (const row of readFileSync('companions/aphrodite/stills.json', 'utf8').trimEnd().split('\n')) console.log('INDEX ' + row);
  run('stills', '--only', id, '--check');
}
if (run('look-groups', '--only', id)) {
  const table = readFileSync('engine/look-groups-data.js', 'utf8');
  for (const row of table.split('\n')) if (row.startsWith('//   aphrodite ')) console.log('STAMP ' + row);
  console.log('LOOKS ' + JSON.stringify((await import('../engine/look-groups-data.js')).LOOK_GROUPS[id]));
}
if (run('strings')) console.log('ENGLISH ' + JSON.parse(readFileSync('i18n/source/en.json', 'utf8'))['ability.heartquake']);
