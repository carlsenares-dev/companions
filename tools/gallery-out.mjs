// Makes the gallery anew and writes the pictures that changed to the output as text.
import { spawnSync, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const { status } = spawnSync(process.execPath, ['tools/gallery.mjs'], { stdio: 'inherit', env: { ...process.env, GALLERY_TIMEOUT: '1500' } });
const changed = execFileSync('git', ['status', '--porcelain', '--', 'gallery'], { encoding: 'utf8' }).split('\n').filter(Boolean).map(l => l.slice(3));
console.log(`CHANGED ${changed.length}: ${changed.join(' ')}`);
for (const name of changed) if (name.endsWith('.png')) { console.log(`PICTURE ${name}`); for (const line of readFileSync(name).toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`); }
process.exitCode = status;
