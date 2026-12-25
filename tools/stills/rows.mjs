// Which pictures there have to be, and what each of them was made of (tools/stills.mjs). Without a browser.
//   ids, designs        everybody of ours
//   movesFor(id)        the moves on its tab Moves that can be played there, each once: [{ key, label, group }] in their order
//   stampOf(id, key)    a few letters that change when its drawing, the move's own code or the moment somebody chose does. Names
//                       and comments don't count. (Not noticed: a change in what several moves share.)
//   picks               tools/stills-picks.json: { scale: { id: 3 }, everybody: { key: moment }, each: { id: { key: moment } } }.
//                       A moment is 1.9 (seconds after it began), "20%-45%" (the best one in that part of the move) or null: no
//                       picture, on purpose
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

globalThis.document ??= { createElement: () => ({ getContext: () => ({}) }) };   // (engine/companion.js wants a canvas while it loads, and draws nothing here)
const { movesOf } = await import('../../ui/menu/pages/moves-list.js'), { loadAbilities } = await import('../../engine/abilities.js');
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
const drawingOf = design => JSON.stringify(design, (key, value) => (WORDS.has(key) ? undefined : value));
const codes = new Map();
function codeOf(name) {
  if (!codes.has(name)) {
    const file = `engine/abilities/${name}.js`;
    codes.set(name, existsSync(new URL(`../../${file}`, import.meta.url)) ? read(file).replace(/^\s*\/\/.*$|\s\/\/ .*$/gm, '').replace(/\blabel:\s*(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")/g, '').replace(/\s+/g, ' ') : '');
  }
  return codes.get(name);
}
// The files in engine/abilities/ a move has for itself.
function filesOf({ moves = {}, fight = {}, ...design }, key) {
  const style = attackStyle({ ...design, moves });
  if (key.startsWith('attack.')) return [style, key.split('.').slice(2).join('.')];
  return { near: [walkStyle({ moves })], nap: [sleepStyle({ ...design, moves })], 'pests:bug': [style], pointer: [moves.pointer], weather: moves.weather ?? [], 'fight.ultra': [fight.ultra] }[key] ?? [key];
}
const drawings = new Map();
export function stampOf(id, key) {
  if (!drawings.has(id)) drawings.set(id, drawingOf(designs[id]));
  const parts = [drawings.get(id), key === 'fight.evil' ? JSON.stringify(designs[id].evil ?? null) : '', ...filesOf(designs[id], key).filter(Boolean).map(codeOf), JSON.stringify([pickOf(id, key) ?? 0, picks.scale[id] ?? 0])];
  return createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 8);
}
