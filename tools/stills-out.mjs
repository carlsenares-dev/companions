// Makes the small pictures and writes them to the output as text.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'stills-')), { status } = spawnSync(process.execPath, ['tools/stills.mjs', ...process.argv.slice(2), '--out', out], { stdio: 'inherit' });
for (const name of readdirSync(out, { recursive: true })) if (/\.(png|json)$/.test(name)) { const file = readFileSync(join(out, name)); console.log(`PICTURE ${name} ${createHash('sha256').update(file).digest('hex')}`); for (const line of file.toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`); }
process.exitCode = status;
