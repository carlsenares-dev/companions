// Draws Clawd's small pictures of the moves and writes them to the output as text.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'stills-')), { status } = spawnSync(process.execPath, ['tools/stills.mjs', '--only', 'clawd', '--out', out], { stdio: 'inherit' });
console.log('PICTURE stills.png');
for (const line of readFileSync(join(out, 'clawd', 'stills.png')).toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`);
process.exitCode = status;
