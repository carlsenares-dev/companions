#!/usr/bin/env node
// Keeps the main drawings of every release, in tools/released-drawings.json: people have colored them, and
// tools/own-skin-gate.test.mjs shows that their paint still fits ours of today.
//   node tools/released-drawings.mjs 1.2.0      with each release: adds what is drawn otherwise than in the release before.
//                                               The same version again: its drawings are taken anew.
// Kept for a companion are its front, its side, a left side drawn by itself and every step of its idle animation ("cycle").
// "0" stands for the time before the first release. Nobody has colored those drawings yet, so `node tools/released-drawings.mjs 0`
// may take them anew at any time until then, and the first release replaces them.
// A companion that isn't in the repository any more is taken out.
//
// The file: { id: [{ "version", "drawings": { key: rows } }, ...] }, the oldest first; keys as in engine/ink.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { asDrawing } from '../engine/block.js';
import { drawingOf } from '../engine/drawings.js';

const root = new URL('../', import.meta.url), file = new URL('tools/released-drawings.json', root);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
export const companions = () => new Map(read('companions/index.json').map(id => [id, read(`companions/${id}/design.json`)]));
export const released = () => read('tools/released-drawings.json');

// The main drawings of a design, by their keys. (Clawd's body is a block: of that it's the drawing people color, block.js.)
export function mainDrawings(design) {
  const { body } = asDrawing(design), keys = ['front', 'side', 'left'].flatMap(view => [view, ...(body.cycle?.variants ?? []).filter(Boolean).map(look => `${view}.${look}`)]);
  return Object.fromEntries(keys.map(key => [key, body.kind === 'art' && drawingOf(body, key)?.map(row => row.replaceAll(' ', '.'))]).filter(([, rows]) => rows));
}

// The kept ones with a release added to them.
export function withRelease(kept, designs, version) {
  const out = {};
  for (const [id, design] of designs) {
    const before = (kept[id] ?? []).filter(one => one.version !== version && one.version !== '0'), drawings = mainDrawings(design);
    const same = JSON.stringify(before.at(-1)?.drawings) === JSON.stringify(drawings);
    const all = same || !Object.keys(drawings).length ? before : [...before, { version, drawings }];
    if (all.length) out[id] = all;
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [version, ...more] = process.argv.slice(2);
  if (!/^\d+(\.\d+){0,2}$/.test(version ?? '') || more.length) { console.error('Usage: node tools/released-drawings.mjs <version>'); process.exit(2); }
  let kept = {};
  try { kept = released(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const next = withRelease(kept, companions(), version), added = Object.values(next).filter(all => all.at(-1).version === version).length;
  writeFileSync(file, `{\n${Object.entries(next).map(([id, all]) => `${JSON.stringify(id)}: [\n${all.map(one => `  ${JSON.stringify(one)}`).join(',\n')}]`).join(',\n')}\n}\n`);
  console.log(`${added} of ${Object.keys(next).length} companions have drawings of ${version} now.`);
}
