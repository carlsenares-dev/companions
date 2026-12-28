// Draws a few strips, and the small pictures of one companion's moves, and writes them to the output as text.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'strips-')), run = (...args) => spawnSync(process.execPath, args, { stdio: 'inherit' }).status;
const prints = (name, file) => { console.log(`PICTURE ${name}`); for (const line of readFileSync(file).toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`); };
let status = run('tools/gallery.mjs', '--only', process.argv[2], '--out', out);
for (const name of readdirSync(out, { recursive: true })) if (name.endsWith('.png')) prints(name, join(out, name));
const who = process.argv[3];
status ||= run('tools/stills.mjs', '--only', who);
prints('stills.png', `companions/${who}/stills.png`);
console.log(`STILLS ${who}: ${readFileSync(`companions/${who}/stills.json`, 'utf8').split('\n').filter(line => line.includes('fight.ultra')).join('')}`);
process.exitCode = status;
