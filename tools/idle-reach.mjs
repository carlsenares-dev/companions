#!/usr/bin/env node
// Generate the idle picker's companion-pixel envelope using real actions and drawing.
//   node tools/idle-reach.mjs                 every companion (many minutes)
//   node tools/idle-reach.mjs --only duck     just this one (or duck,snail), into the table there is. The
//                                             table's stamp stays as it was: --check still asks for a full run.
//   node tools/idle-reach.mjs --check         whether the table follows the sources
//   node tools/idle-reach.mjs --check <file>  the same, and when it doesn't, the new table goes there (GitHub: one measuring for both)
// Companions made from a plan (engine/plans.js) share one entry under the plan's name.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { applyPlan } from '../engine/plans.js';
import { build } from '../maker/plans/player.js';
import { normalize, readSkin } from '../maker/skin/read.js';
import { TEST_SKINS } from './skin/test-skins.mjs';

const root = new URL('../', import.meta.url), output = new URL('engine/idle-reach-data.js', root);
const args = process.argv.slice(2);
const only = args[0] === '--only' && args.length === 2 ? args[1].split(',') : null;
const check = args[0] === '--check' && args.length <= 2, newTable = check ? args[1] : null;
if (args.length && !only && !check) throw new Error('Usage: node tools/idle-reach.mjs [--check [file] | --only id,id]');
const read = path => readFile(new URL(path, root), 'utf8');
const ids = JSON.parse(await read('companions/index.json'));
const designs = Object.fromEntries(await Promise.all(ids.map(async id => [id, JSON.parse(await read(`companions/${id}/design.json`))])));
// A plan's body always has the same measures, so one stands for all: the courier, whose hood goes as far
// out around the head as the plan allows.
const plans = { player: applyPlan(build(readSkin(normalize(TEST_SKINS.courier.draw()))).design) };
for (const [plan, design] of Object.entries(plans)) {
  if (designs[plan]) throw new Error(`The companion "${plan}" has a plan's name`);
  designs[plan] = { id: plan, name: plan, ...design };
}
const keys = [...ids, ...Object.keys(plans)];

// Stamp all engine sources and designs, even if a code change happens to keep these sampled
// bounds identical. A new branch must get a fresh recording. No mtime/platform dependence.
async function sources(dir) {
  const entries = await readdir(new URL(dir, root), { withFileTypes: true });
  return (await Promise.all(entries.map(e => e.isDirectory() ? sources(`${dir}/${e.name}`)
    : /\.(js|json|mjs)$/.test(e.name) ? [`${dir}/${e.name}`] : []))).flat();
}
const files = [...await sources('engine'), ...await sources('companions'), ...await sources('tools/lib'),
  ...await sources('maker'), ...await sources('tools/skin'), 'tools/idle-reach.mjs', 'preview/gallery/random.js'].filter(p => !['engine/idle-reach-data.js', 'engine/look-groups-data.js'].includes(p)).sort();   // (the groups only say how a skin of one's own is colored)
const hash = createHash('sha256');
for (const path of files) hash.update(path).update('\0').update(await read(path)).update('\0');
const stamp = hash.digest('hex');
if (check) {
  const actual = await readFile(output, 'utf8').catch(() => '');
  if (!actual.includes(`// Source SHA-256: ${stamp}\n`)) {
    console.error('Idle reach sources changed. Run node tools/idle-reach.mjs');
    if (!newTable) process.exit(1);
  }
}
const formNames = new Set();
for (const path of files.filter(p => p.startsWith('engine/abilities/'))) {
  const code = await read(path);
  for (const match of code.matchAll(/\.form\s*(?:===?|!==?)\s*['"]([\w-]+)['"]|\bshift\([^,]+,\s*['"]([\w-]+)['"]/g))
    formNames.add(match[1] || match[2]);
}

// Follow ability helpers too, but stop at the shared engine. These recordings have one cast
// member and one surface: cross-companion and topology-dependent branches have no finite
// envelope in that fixture. Fail closed for those contexts, instead of treating a no-op as
// their reach. This is inferred from code, never a hand-maintained list of move names.
async function contexts(id, seen = new Set()) {
  if (seen.has(id)) return { solo: false, local: true };
  seen.add(id);
  const code = (await read(`engine/abilities/${id}.js`)).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  let solo = /\bcast\b|hooks\.(?:playWith|takeAlong)/.test(code);
  let local = !/\b(?:chooseSpot|spots|discoverLedges|windowList|hangSpot|writing)\b/.test(code);
  for (const m of code.matchAll(/from\s+['"]\.\/([^'"]+)\.js['"]/g)) {
    const c = await contexts(m[1], seen); solo ||= c.solo; local &&= c.local;
  }
  return { solo, local };
}

let recordings = 0;
const withIdles = keys.filter(id => designs[id].moves?.idle?.length), measured = new Map();
for (const id of only || []) if (!withIdles.includes(id)) throw new Error(`"${id}" has no idles to measure`);
const pending = only ? [...only] : [...withIdles];
async function consume() {
  while (pending.length) {
    const id = pending.shift();
    const result = await new Promise((resolve, reject) => {
      const worker = new Worker(new URL('./lib/measure-idles.mjs', import.meta.url),
        { workerData: { designs, id, forms: [...formNames] } });
      let received = false;
      worker.once('message', result => { received = true; resolve(result); });
      worker.once('error', reject);
      worker.once('exit', code => { if (code || !received) reject(new Error(`${id}: worker exited ${code}`)); });
    });
    measured.set(id, result.entries); recordings += result.recordings;
    process.stderr.write(`${id}: ${Object.keys(result.entries).length} idles\n`);
  }
}
// CPU workers only; no browser, network or listening sockets. Order never changes the output.
await Promise.all(Array.from({ length: 4 }, consume));
const before = only ? await readFile(output, 'utf8') : '';
const table = only ? JSON.parse(before.slice(before.indexOf('IDLE_REACH = ') + 13, before.lastIndexOf(';'))) : {};
for (const id of keys) if (measured.has(id)) {
  table[id] = measured.get(id);
  for (const [move, bounds] of Object.entries(table[id])) Object.assign(bounds, await contexts(move));
}
const written = only ? before.match(/Source SHA-256: (\w+)/)[1] : stamp;
const data = `// Generated by node tools/idle-reach.mjs. Do not edit.\n// Body + stage props, excluding the particle layer. Bounds in companion pixels.\n// Source SHA-256: ${written}\nexport const IDLE_REACH = ${JSON.stringify(table, null, 2)};\n`;
if (check) {
  const actual = await readFile(output, 'utf8').catch(() => '');
  if (actual !== data) {
    console.error('Idle reach table is stale. Run node tools/idle-reach.mjs'); process.exitCode = 1;
    if (newTable) await writeFile(newTable, data);
  } else console.log(`Idle reach table matches (${recordings} recordings).`);
} else {
  await writeFile(output, data);
  console.log(`Wrote ${fileURLToPath(output)} (${recordings} recordings).`);
}
