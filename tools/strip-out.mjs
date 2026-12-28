// Draws a few strips and writes them to the output as text.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'strips-')), { status } = spawnSync(process.execPath, ['tools/gallery.mjs', '--only', process.argv[2], '--out', out], { stdio: 'inherit' });
for (const name of readdirSync(out, { recursive: true })) if (name.endsWith('.png')) { console.log(`PICTURE ${name}`); for (const line of readFileSync(join(out, name)).toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`); }
process.exitCode = status;
await import('./weigh-stills.mjs');
