// Draws some strips (strips a,b,c) or some companions' small pictures (stills a,b) and writes those that are no longer as they are saved to the
// output as text, every line numbered, all of it twice.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { comparePixels } from '../preview/gallery/compare.js';
import { decodePng } from '../web/test/png.mjs';
const [what, names] = process.argv.slice(2), pictures = [];
let status = 0;
const run = (...more) => { const done = spawnSync(process.execPath, more, { stdio: 'inherit' }); status ||= done.status ?? 1; };
if (what === 'stills') {
  const files = names.split(',').flatMap(id => ['stills.png', 'stills.json'].map(name => `companions/${id}/${name}`)), was = new Map(files.map(file => [file, readFileSync(file)]));
  run('tools/stills.mjs', '--only', names);
  for (const file of files) if (!readFileSync(file).equals(was.get(file))) pictures.push([file, readFileSync(file)]);
} else if (what === 'moments') for (const id of names.split(',')) {
  const out = mkdtempSync(join(tmpdir(), 'moments-'));
  run('tools/stills.mjs', '--only', id, '--out', out);
  pictures.push([`moments/${id}.png`, readFileSync(join(out, id, 'moments.png'))]);
} else for (const name of names.split(',')) {
  const out = mkdtempSync(join(tmpdir(), 'strips-'));
  run('tools/gallery.mjs', '--only', name, '--out', out);
  for (const one of readdirSync(out, { recursive: true }).filter(one => one.endsWith('.png'))) {
    const saved = `gallery/animations/${one}`, bytes = readFileSync(join(out, one)), is = existsSync(saved) ? comparePixels(decodePng(readFileSync(saved)), decodePng(bytes)) : 'new';
    console.log(`${saved}: ${is}`);
    if (is === 'new' || is === 'changed') pictures.push([saved, bytes]);
  }
}
for (const again of [0, 1]) for (const [name, bytes] of pictures) {
  const lines = bytes.toString('base64').match(/.{1,1500}/g);
  console.log(`PICTURE2 ${name} ${lines.length} ${createHash('sha256').update(bytes).digest('hex')}`);
  lines.forEach((line, i) => console.log(`Q:${name}:${i}:${line.length}:${line}`));
}
process.exitCode = status;
