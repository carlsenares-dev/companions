import { picture } from './picture-patch.mjs';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const id = process.argv[2], { status } = spawnSync(process.execPath, ['tools/stills.mjs', '--only', id], { stdio: 'inherit' });
picture('companions/' + id, 'stills.png');
console.log('STILLS START');
console.log(readFileSync('companions/' + id + '/stills.json','utf8').trimEnd());
console.log('STILLS END');
process.exitCode = status;
