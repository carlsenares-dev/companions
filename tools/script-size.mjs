// The exact sizes of the website's script and of some of its files, packed.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
const folder = mkdtempSync(join(tmpdir(), 'size-')), { stdout, stderr } = spawnSync(process.execPath, ['web/build.mjs', '--out', join(folder, 'c.js')], { encoding: 'utf8', maxBuffer: 1 << 28 });
const size = file => gzipSync(readFileSync(file)).length;
console.log(stdout.split('\n').slice(0, 3).join('\n'), stderr.slice(0, 1500));
console.log('script', size(join(folder, 'c.js')));
for (const name of readdirSync(join(folder, 'companions')).sort()) if (/^(fights|made)-.*\.js$/.test(name) && !/^made-(?!player)/.test(name)) console.log(name, size(join(folder, 'companions', name)));
