// Takes the pictures of the settings sheet's pages and writes them to the output as text.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'sheet-')), { status } = spawnSync(process.execPath, ['web/test/sheet.mjs', '--only', 'looks', '--shots', out], { stdio: 'inherit' });
for (const name of readdirSync(out)) { console.log(`PICTURE ${name}`); for (const line of readFileSync(join(out, name)).toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`); }
process.exitCode = status;
