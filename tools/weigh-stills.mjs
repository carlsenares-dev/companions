// Make Anubis's menu strip and check it on the same machine.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
for (const options of [[], ['--check']]) {
  execFileSync(process.execPath, ['tools/stills.mjs', '--only', 'anubis', ...options], { stdio: 'inherit' });
}
console.log('MENU ' + JSON.stringify(JSON.parse(readFileSync('companions/anubis/stills.json', 'utf8'))));
console.log('PICTURE stills.png');
for (const line of readFileSync('companions/anubis/stills.png').toString('base64').match(/.{1,2000}/g)) console.log('P:' + line);
