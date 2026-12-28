import { picture } from './picture-patch.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'strips-')), { status } = spawnSync(process.execPath, ['tools/gallery.mjs', '--only', process.argv[2], '--out', out], { stdio: 'inherit' });
for (const name of readdirSync(out, { recursive: true })) if (name.endsWith('.png')) picture(out, name);
process.exitCode = status;
