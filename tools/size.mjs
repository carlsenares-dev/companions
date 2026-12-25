// How big the website's part for the fights is, and the script.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const r = spawnSync(process.execPath, ['web/build.mjs', '--out', '/tmp/size/c.js'], { encoding: 'utf8' });
console.log(r.stdout, r.stderr);
for (const f of ['c.js', ...readdirSync('/tmp/size/companions').filter(n => n.startsWith('fights-')).map(n => `companions/${n}`)]) { const b = readFileSync(`/tmp/size/${f}`); console.log('== size', f, b.length, gzipSync(b).length); }
