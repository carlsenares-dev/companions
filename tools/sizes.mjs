#!/usr/bin/env node
// How large everything is that the companions do of their own accord, as their abilities say it (`size` in engine/abilities.js), and
// who has little that is small.
//   node tools/sizes.mjs              a line for each: kind, name, alone, with one friend, who has it
//   node tools/sizes.mjs <id>,<id>    only what these have
import { readFile } from 'node:fs/promises';
import { allAbilities, partsOf, sized, both, ownThings, quiet } from './lib/sizes.mjs';

const root = new URL('../', import.meta.url), json = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const everyone = await json('companions/index.json'), only = process.argv[2]?.split(',') ?? null;
for (const id of only ?? []) if (!everyone.includes(id)) { console.error(`No companion called ${id}.\nUsage: node tools/sizes.mjs [<id>,<id>...]`); process.exit(2); }

const abilities = await allAbilities(), owners = new Map(), small = new Map();
for (const id of everyone) {
  const things = ownThings(await json(`companions/${id}/design.json`), abilities);
  small.set(id, quiet(things));
  for (const { kind, name } of things) owners.set(`${kind} ${name}`, [...(owners.get(`${kind} ${name}`) ?? []), id]);
}
const count = {}, lines = [];
for (const [name, ability] of abilities) for (const { kind, size } of sized(name) ? partsOf(ability) : []) {
  const has = owners.get(`${kind} ${name}`) ?? [];
  if (only && !has.some(id => only.includes(id))) continue;
  const said = size == null ? ['?', '?'] : both(size).map(s => s ?? '-');
  lines.push([kind, name, ...said, has.join(' ') || '-'].join('\t'));
  const all = [...new Set(said)].join(' / ');
  (count[kind] ??= {})[all] = (count[kind][all] ?? 0) + 1;
}
console.log(['kind', 'name', 'alone', 'with one friend', 'who'].join('\t') + '\n' + lines.sort().join('\n') + '\n');
for (const [kind, sizes] of Object.entries(count)) console.log(`${kind}: ${Object.entries(sizes).sort((a, b) => b[1] - a[1]).map(([size, n]) => `${n} ${size}`).join(', ')}`);
const named = list => list.length ? list.join(' ') : 'nobody', few = n => (only ?? everyone).filter(id => small.get(id).length === n);
console.log(`\nNo small thing of its own (${few(0).length}): ${named(few(0))}`);
console.log(`Only one (${few(1).length}): ${named(few(1).map(id => `${id} (${small.get(id)[0]})`))}`);
