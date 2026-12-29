// The built files, in bytes of gzip.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, mkdtempSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = join(mkdtempSync(join(tmpdir(), 'sizes-')), 'companions.js');
const { status, stdout, stderr } = spawnSync(process.execPath, ['web/build.mjs', '--out', out], { encoding: 'utf8' });
console.log(stdout.slice(0, 4000), stderr.slice(0, 2000), status);
for (const file of readdirSync(join(out, '..'), { recursive: true })) if (/\.js$/.test(file) && /(^companions|fights|showme|menu|together|made|pests)/.test(file)) console.log('@size', file.replace(/-[\dA-Z]{6,}/, ''), gzipSync(readFileSync(join(out, '..', file))).length, gzipSync(readFileSync(join(out, '..', file)), { level: 9 }).length);
process.exitCode = status;
