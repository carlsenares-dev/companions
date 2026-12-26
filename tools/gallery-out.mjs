// Makes the whole gallery anew and writes its index and the pictures of the gods' fights to the output as text.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const { status, stdout } = spawnSync(process.execPath, ['tools/gallery.mjs'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, GALLERY_TIMEOUT: '1500' }, maxBuffer: 1 << 26 });
console.log(stdout);
const all = [...stdout.matchAll(/^(?:new|changed) +gallery\/(\S+)$/gm)].map(m => m[1]);
for (const name of all) if (/^animations\/clash-|^README\.md$|ultra|clawd/.test(name)) { console.log(`PICTURE ${name}`); for (const line of readFileSync(`gallery/${name}`).toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`); }
process.exitCode = status;
