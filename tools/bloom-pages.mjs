// Return Persephone's small move pictures and the measured table of poses with the gallery.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' });
function send(file) {
  console.log('PICTURE ' + file);
  for (const piece of readFileSync(file).toString('base64').match(/.{1,2000}/g)) console.log('P:' + piece);
}
run('tools/stills.mjs', '--only', 'persephone');
send('companions/persephone/stills.json');
send('companions/persephone/stills.png');
run('tools/stills.mjs', '--check', '--only', 'persephone');
run('tools/look-groups.mjs', '--only', 'persephone');
send('engine/look-groups-data.js');
