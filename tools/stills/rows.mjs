// Which pictures there have to be, and what each of them was made of (tools/stills.mjs). Without a browser.
//   ids, designs        everybody of ours
//   movesFor(id)        the moves on its tab Moves that can be played there, each once: [{ key, label, group }] in their order
//   stampOf(id, key)    a few letters that change when its drawing, the move's own code or the moment somebody chose does. Names
//                       and comments don't count. (Not noticed: a change in what several moves share.)
//   wrongIn(id, list, size)   what is wrong with its stills.json and the size of its stills.png, in words
//   lostPicks(picks)    the names in the picks that nobody has: such a line would do nothing, and nobody would notice
//   picks               tools/stills-picks.json: { scale: { id: 3 }, everybody: { key: moment }, each: { id: { key: moment } } }.
//                       A moment is 1.9 (seconds after it began), "20%-45%" (the best one in that part of the move) or null: no
//                       picture, on purpose
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HIGH, WIDE } from './moment.js';

globalThis.document ??= { createElement: () => ({ getContext: () => ({}) }) };   // (engine/companion.js wants a canvas while it loads, and draws nothing here)
const { movesOf } = await import('../../ui/menu/pages/moves-list.js'), { loadAbilities, ultrasOf } = await import('../../engine/abilities.js');
const { attackStyle, sleepStyle, walkStyle } = await import('../../engine/catalog.js'), { createShowMe } = await import('../../runtime/showme.js');
const { showsHere } = await import('../../maker/scene-keys.js');

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
export const ids = JSON.parse(read('companions/index.json'));
export const designs = Object.fromEntries(ids.map(id => [id, JSON.parse(read(`companions/${id}/design.json`))]));
export const picks = { scale: {}, everybody: {}, each: {}, ...JSON.parse(read('tools/stills-picks.json')) };
await loadAbilities(designs);

// (A host with everything a move can need: the list is as long as it gets.)
const { api: showMe } = createShowMe({ companion: id => ({ design: designs[id] }), weather: true }, null), host = { showMe, getOptions: () => ({ events: {} }) };
export function movesFor(id) {
  const seen = new Set();
  return movesOf(host, { design: designs[id] }).flatMap(({ key: group, rows }) => rows.map(({ key, label }) => ({ key, label, group }))).filter(({ key }) => !seen.has(key) && seen.add(key));
}

export const pickOf = (id, key) => (!showsHere(id, key) ? null : Object.hasOwn(picks.each[id] ?? {}, key) ? picks.each[id][key] : picks.everybody[key]);

// ---------- what one is made of ----------
const WORDS = new Set(['id', 'name', 'group', 'kind', 'about', 'label', 'moves', 'outfits', 'skins', 'does', 'fight', 'evil']);   // (what a design says that isn't seen on these pictures)
export const drawingOf = design => JSON.stringify(design, (key, value) => (WORDS.has(key) ? undefined : value));
export const codeIn = text => text.replace(/^\s*\/\/.*$|\s\/\/ .*$/gm, '').replace(/\blabel:\s*(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")/g, '').replace(/\s+/g, ' ');   // (without its comments and its name)
const codes = new Map();
function codeOf(name) {
  if (!codes.has(name)) {
    const file = `engine/abilities/${name}.js`;
    codes.set(name, existsSync(new URL(`../../${file}`, import.meta.url)) ? codeIn(read(file)) : '');
  }
  return codes.get(name);
}
// The files in engine/abilities/ a move has for itself.
export function filesOf({ moves = {}, fight = {}, ...design }, key) {
  const style = attackStyle({ ...design, moves });
  if (key.startsWith('attack.')) return [style, key.split('.').slice(2).join('.')];
  return { near: [walkStyle({ moves })], nap: [sleepStyle({ ...design, moves })], 'pests:bug': [style], pointer: [moves.pointer], weather: moves.weather ?? [], 'fight.ultra': ultrasOf({ fight }) }[key] ?? [key];
}
const drawings = new Map();
export function stampOf(id, key) {
  if (!drawings.has(id)) drawings.set(id, drawingOf(designs[id]));
  const parts = [drawings.get(id), key === 'fight.evil' ? JSON.stringify(designs[id].evil ?? null) : '', ...filesOf(designs[id], key).filter(Boolean).map(codeOf), JSON.stringify([pickOf(id, key) ?? 0, picks.scale[id] ?? 0])];
  return createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 8);
}

export function wrongIn(id, list, { width, height }) {
  if (!list) return ['has none'];
  const wanted = movesFor(id), places = Object.values(list).map(({ at }) => at).filter(at => at !== null), wrong = [];
  if (width !== places.length * WIDE || (width && height !== HIGH) || !places.every((at, i) => at === i)) wrong.push("stills.png isn't the one stills.json was written with");
  for (const { key } of wanted) {
    if (!list[key]) wrong.push(`${key} is missing`);
    else if (list[key].of !== stampOf(id, key)) wrong.push(`${key} is out of date`);
    else if (list[key].at === null && pickOf(id, key) !== null) wrong.push(`${key} has no picture`);
  }
  return [...wrong, ...Object.keys(list).filter(key => !wanted.some(one => one.key === key)).map(key => `${key} isn't one of its moves any more`)];
}
const has = (id, key) => movesFor(id).some(one => one.key === key);
export const lostPicks = ({ scale = {}, everybody = {}, each = {} } = picks) => [
  ...new Set([scale, each].flatMap(Object.keys).filter(id => !designs[id]).map(id => `no companion is called ${id}`)),
  ...Object.entries(each).filter(([id]) => designs[id]).flatMap(([id, its]) => Object.keys(its).filter(key => !has(id, key)).map(key => `${id} has no ${key}`)),
  ...Object.keys(everybody).filter(key => !ids.some(id => has(id, key))).map(key => `nobody has ${key}`)];
