#!/usr/bin/env node
// Finds out which drawings of a companion its moves show quickly one after the other, for engine/look-groups-data.js:
// a skin somebody colored has paint on all of those or on none (engine/own-skin.js).
//   node tools/look-groups.mjs                  every companion, one on each processor (long: for a machine nobody works at)
//   node tools/look-groups.mjs --only ghost     just this one (or ghost,medusa), one after the other, into the table there is
//   node tools/look-groups.mjs --print          every companion, and the table is printed, too (for a machine far away)
//   node tools/look-groups.mjs --check          whether the table follows the sources: only compares, plays nothing
//
// Each move Show me knows is played in the real runtime (lib/live.mjs) with a skin that has another color for each
// drawing, so what is painted tells which drawings show, also those of a copy or a turn. Noted are, for each view:
//   - two looks (poses, and drawings for a size) when both show within a second of each other
//   - a look and the main drawing when the look goes and comes back within a second with the main drawing between: a wing
//     that flaps. (Next to a move's first and last look the main drawing always shows; that alone counts for nothing, or
//     every look would be in one group with it.)
// and all that hang together are one group. What a look has only behind the body isn't seen here.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const TIMES = 2;                        // how often each move is played, each time with other chances
const QUICK = 1000;                     // ms
const LONGEST = 5 * 60000;              // ms after which a move is given up
const root = new URL('../', import.meta.url), output = new URL('engine/look-groups-data.js', root);

// ---------- playing one companion ----------

// The pairs of drawings that belong together, from what shows when. see(keys, now): the drawings of one frame.
export function watcher() {
  const last = new Map(), pairs = new Map(), viewOf = key => /^[a-z]+/.exec(key)[0];
  let before = new Set();
  const pair = (a, b) => { const two = [a, b].sort(); pairs.set(two.join(' '), two); };
  return {
    pairs,
    see(keys, now) {
      const shown = new Set(keys);
      for (const key of shown) {
        const main = viewOf(key);
        if (key === main) continue;
        for (const [other, at] of last) if (other !== key && other !== main && viewOf(other) === main && now - at <= QUICK) pair(key, other);
        for (const other of shown) if (other !== key && other !== main && viewOf(other) === main) pair(key, other);
        const gone = last.get(key);
        if (gone !== undefined && !before.has(key) && now - gone <= QUICK && last.get(main) > gone) pair(key, main);
      }
      for (const key of shown) last.set(key, now);
      before = shown;
    },
    // Another move: what was seen before it says nothing.
    forget() { last.clear(); before = new Set(); },
  };
}

// Pairs as groups, everything in a fixed order.
export function grouped(pairs) {
  const groups = new Map();
  for (const two of pairs) {
    const whole = new Set(two.flatMap(key => [...(groups.get(key) ?? [key])]));
    for (const key of whole) groups.set(key, whole);
  }
  return [...new Set(groups.values())].map(group => [...group].sort()).sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

async function measure(id) {
  const { live, ids, designs } = await import('./lib/live.mjs');
  const design = designs[id], { body } = design, SKIN = 'my-each0drawing', keys = [];
  // One color and one letter for each drawing.
  const ink = { colors: {}, plain: {}, drawings: {} }, keyOf = new Map();
  const add = (key, drawing) => {
    if (!drawing?.art) return;
    const letter = String.fromCharCode(0x4e00 + keys.length), color = `#01${(keys.length + 1).toString(16).padStart(4, '0')}`;
    keys.push(key); keyOf.set(color, key);
    ink.colors[letter] = color;
    ink.drawings[key] = drawing.art.map(row => letter.repeat(row.length));
  };
  for (const [view, part] of [['front', body], ['side', body.side], ['left', body.side?.left]]) {
    add(view, part);
    for (const [look, drawing] of Object.entries(part?.variants ?? {})) add(`${view}.${look}`, drawing);
    for (const [size, drawing] of Object.entries(part?.sized ?? {})) add(`${view}@${size}`, drawing);
  }
  if (keys.length < 2) return { groups: [], moves: 0, failed: [] };
  design.skins = { ...design.skins, [SKIN]: { label: 'Each drawing', colors: {}, ink } };

  const context = Object.getPrototypeOf(document.createElement('canvas').getContext('2d')), fill = Object.getOwnPropertyDescriptor(context, 'fillStyle');
  let shown = new Set();
  Object.defineProperty(context, 'fillStyle', { ...fill, set(color) {
    const key = typeof color === 'string' ? keyOf.get(color.slice(0, 7)) : undefined;
    if (key) shown.add(key);
    fill.set.call(this, color);
  } });

  const watch = watcher(), failed = [];
  let moves = 0;
  for (let time = 0; time < TIMES; time++) {
    const world = await live(ids, { size: 4, seed: `looks ${id} ${time}`, home: null, options: { companions: [id], gatherings: 'never' } });
    try {
      world.runtime.setCompanion(id, { skin: SKIN });
      world.runtime.on('frame', () => { watch.see(shown, world.now); shown = new Set(); });
      await world.play(1500);
      for (const { key } of world.runtime.showMe.list(id)) {
        watch.forget();
        let over = null;
        world.runtime.showMe.play(id, key).then(result => { over = result; });
        try { await world.until(() => over, LONGEST); } catch { over = { played: false, reason: 'endless' }; }
        if (over.played) moves++; else if (time === 0) failed.push(`${key} (${over.reason})`);
        await world.play(300);
      }
      failed.push(...world.errors.map(error => `an error: ${error.message}`));
    } finally { await world.close(); }
  }
  Object.defineProperty(context, 'fillStyle', fill);
  return { groups: grouped(watch.pairs.values()), moves, failed };
}

// ---------- the table ----------

// What a companion's groups follow from: its design, and all code that plays. (The fit itself reads the table.) Of the measured
// reach of the idle animations the numbers count, not of which sources they are.
const APART = new Set(['engine/look-groups-data.js', 'engine/own-skin.js', 'engine/own-file.js', 'engine/carry.js']);
function stamps(ids) {
  const files = dir => readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.m?js$/.test(e.name) ? [`${dir}/${e.name}`] : []));
  const code = createHash('sha256'), read = path => readFileSync(new URL(path, root), 'utf8').replace(/^\/\/ Source SHA-256: .*$/m, '');
  for (const path of [...files('engine'), ...files('runtime'), 'preview/gallery/random.js', 'tools/lib/live.mjs', 'tools/look-groups.mjs'].filter(path => !APART.has(path)).sort()) code.update(path).update('\0').update(read(path)).update('\0');
  const all = code.digest('hex');
  return Object.fromEntries(ids.map(id => [id, createHash('sha256').update(all).update(read(`companions/${id}/design.json`)).digest('hex').slice(0, 16)]));
}

const HEAD = `// Generated by node tools/look-groups.mjs. Do not edit.
// Which drawings of a companion its moves show quickly one after the other, by their keys (ink.js). A skin somebody
// colored has paint on all drawings of a group or on none (own-skin.js).
export const LOOK_GROUPS = `;
const write = (table, stamped) => `${HEAD}{${Object.entries(table).map(([id, groups]) => `\n  ${JSON.stringify(id)}: [${groups.map(group => `\n    ${JSON.stringify(group).replaceAll('","', '", "')}`).join(',')}],`).join('')}${Object.keys(table).length ? '\n' : ''}};
// What was measured, and of which sources:\n${Object.entries(stamped).map(([id, stamp]) => `//   ${id} ${stamp}\n`).join('')}`;

async function main(given) {
  const print = given.at(-1) === '--print', args = print ? given.slice(0, -1) : given;
  const ids = JSON.parse(readFileSync(new URL('companions/index.json', root), 'utf8')), now = stamps(ids);
  const before = readFileSync(output, 'utf8'), measured = Object.fromEntries([...before.matchAll(/^\/\/ {3}(\S+) ([\da-f]{16})$/gm)].map(([, id, stamp]) => [id, stamp]));
  if (args[0] === '--check' && args.length === 1) {
    const stale = ids.filter(id => measured[id] !== now[id]), gone = Object.keys(measured).filter(id => !ids.includes(id));
    if (stale.length || gone.length) {
      console.error(`The table of looks shown together is not of today's sources for ${stale.length + gone.length} companions (${[...stale, ...gone].slice(0, 5).join(', ')}${stale.length + gone.length > 5 ? ', ...' : ''}). Run node tools/look-groups.mjs`);
      process.exitCode = 1;
    } else console.log(`The table of looks shown together follows the sources (${ids.length} companions).`);
    return;
  }
  const only = args[0] === '--only' && args.length === 2 ? args[1].split(',') : null;
  if (!only && args.length) throw new Error('Usage: node tools/look-groups.mjs [--check | --only id,id] [--print]');
  for (const id of only ?? []) if (!ids.includes(id)) throw new Error(`There is no companion "${id}".`);

  const { LOOK_GROUPS } = only ? await import(output) : { LOOK_GROUPS: {} }, found = new Map(), waiting = [...(only ?? ids)];
  const one = id => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { lookGroupsOf: id } });
    let result = null;
    worker.once('message', message => { result = message; });
    worker.once('error', reject);
    worker.once('exit', code => (result ? resolve(result) : reject(new Error(`${id}: ended with ${code}`))));
  });
  const next = async () => {
    while (waiting.length) {
      const id = waiting.shift(), start = Date.now(), { groups, moves, failed } = await one(id);
      found.set(id, groups);
      console.log(`${id}: ${moves} moves in ${((Date.now() - start) / 1000).toFixed(0)} s, groups of ${groups.map(group => group.length).join(', ') || 'none'}${failed.length ? `; not played: ${failed.join(', ')}` : ''}`);
    }
  };
  await Promise.all(Array.from({ length: only ? 1 : availableParallelism() }, next));

  const table = {}, stamped = {};
  for (const id of ids) {
    const groups = found.get(id) ?? LOOK_GROUPS[id] ?? [];
    if (groups.length) table[id] = groups;
    if (found.has(id)) stamped[id] = now[id]; else if (only && measured[id]) stamped[id] = measured[id];
  }
  writeFileSync(output, write(table, stamped));
  console.log(`Wrote ${fileURLToPath(output)}`);
  if (print) console.log(readFileSync(output, 'utf8'));
}

if (!isMainThread && workerData?.lookGroupsOf) parentPort.postMessage(await measure(workerData.lookGroupsOf));
else if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
