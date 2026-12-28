// Makes one companion's small pictures again and writes them to the output as text.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const id = process.argv[2], { status } = spawnSync(process.execPath, ['tools/stills.mjs', '--only', id], { stdio: 'inherit' });
for (const name of ['stills.png', 'stills.json']) { console.log(`PICTURE ${name}`); for (const line of readFileSync(`companions/${id}/${name}`).toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`); }
process.exitCode = status;
