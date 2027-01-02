// What somebody does with skins for a companion they made themselves, and what they see of it, for tests that know only what is promised
// (skins-in-drawing-from-outside*.test.mjs). How a skin looks is read from the companion's file: every square of every drawing in it.
import assert from 'node:assert/strict';
import { world } from './skin-hosts.mjs';                     // (first: it brings what the engine needs of a page while it loads)
import { settle } from './skin-windows.mjs';
import { A, C, designOf, hex, ID, NAME, put, rowsOf, shade, small, tinted } from './drawn-skins.mjs';
import { animated } from './made-plays.mjs';
import { skinId } from './made-skins.mjs';
import { limbDrawings } from '../../engine/drawings.js';
import { inkAt } from '../../engine/ink.js';
import { readKept } from '../../engine/made-file.js';
import { lookFor } from '../../engine/skins.js';
import { openColoring } from '../../maker/coloring.js';
import { addSkin, keepPlay } from '../../maker/source.js';

export const HOSTS = ['preview', 'app'], [ONE, TWO, THREE, FOUR] = [1, 2, 3, 4].map(skinId);

// ---------- what is seen ----------
// The color of each square of each drawing a companion has, and of its parts, in one of its skins.
export function seenIn(design, skin) {
  assert.ok(skin === 'original' || design.skins?.[skin], `the companion has no skin ${skin}`);
  const look = lookFor(design, skin), { body } = look.design ?? design, { side } = body, out = {};
  const looks = (view, word) => Object.entries(view?.variants ?? {}).map(([name, { art }]) => [`${word}.${name}`, art]);
  for (const [name, art] of [['front', body.art], ['side', side?.art], ...looks(body, 'front'), ...looks(side, 'side'), ...limbDrawings(body)]) {
    if (art) out[name] = art.map((row, r) => [...row].map((ch, c) => (ch === '.' ? '.' : look.color(`@${ch}`, c, r, 0, inkAt(body, name, c, r)).toLowerCase())).join(' '));
  }
  for (const [part, of] of [['legs', 'legs'], ['feet', 'legs'], ['arms', 'arms'], ['hands', 'arms']]) if (body[of]?.color) out[part] = look.color(`@${part}`, 0, 0, 0).toLowerCase();
  if (body.eyes?.style !== 'none') out.eyes = { ...look.eyes };
  return out;
}
export function companionIn(w, id = ID) {
  const { design, source, problem, locked } = readKept(w.made().get(id), { source: true });
  assert.equal(problem, undefined);
  assert.ok(!locked, 'its file can be written again');
  return { design, source };
}
export const seen = (w, skin, id = ID) => seenIn(companionIn(w, id).design, skin);
// (The design's drawings begin where something is painted. small() has no empty edge, so there it's the drawing's own place.)
export const colorAt = (w, skin, [c, r], id = ID) => seen(w, skin, id).front[r].split(' ')[c];

// ---------- what is done ----------
export async function worldWith(kind, source = small(), { isNew = false } = {}) {
  const w = world(kind), one = await w.open();
  if (source) await put(one, source, { isNew });
  return { w, one };
}
export const ok = answer => { assert.equal(answer?.refused, undefined, JSON.stringify(answer?.refused)); assert.ok(answer); return answer; };
export const sent = async (window, asked) => { await window.drafts.flush(); return asked; };

// The editor of skins, for a new one or for one that is there. skin(does): what it gives after that.
export async function editing(window, { id = ID, skin, name = 'Sunset' } = {}) {
  const { id: its, editor, from } = ok(await window.skins.open(id, skin ? { skin } : {})), it = openColoring(editor.design, editor.skin ? { skin: editor.skin } : { id: its, name });
  return { id: its, from, editor, skin: does => { does(it); return it.result(); } };
}
export const inColor = n => it => it.choose(A, hex(n));
export async function makes(window, n, { id = ID, name = 'Sunset', skin, does = inColor(n) } = {}) {
  const work = await editing(window, { id, skin, name });
  return ok(await window.skins.use(id, work.id, { skin: work.skin(does), name }));
}
// The editor of drawings. keeps: after a change, uses: "Use it".
export const keeps = async (window, source, { id = ID, name = NAME } = {}) => ok(await sent(window, window.drafts.keep(id, source, name)));
export const uses = (window, source, { id = ID, name = NAME } = {}) => window.drafts.use(id, { design: designOf(source, name), source, name });
export async function used(window, source) {
  assert.equal((await keeps(window, source)).became, 'kept');
  assert.deepEqual(await uses(window, source), { id: ID, became: 'kept' });
}

// The list of the deleted ones: the row of that skin (n: the one with that color), and what bringing it back answers.
export const rowOf = async (window, skin, n) => (await rowsOf(window)).find(one => one.id === skin && (n === undefined || shade(one.source.skin) === n));
export async function brings(window, skin, n) {
  const row = await rowOf(window, skin, n);
  assert.ok(row, `the list has ${skin}`);
  return window.drafts.restoreDeleted(row);
}

// ---------- to color ----------
// A skin with a bit of everything: other colors for the body and the belly, single squares, and one of a leg.
export const rich = it => { it.choose(A, '#7a1fa2'); it.choose(C, '#ff8fb0'); it.paint('front', [[2, 1], [3, 1], [3, 3]], '#ffd700'); it.paint('leg', [[0, 1]], '#00b894'); };
export const withRich = (source = small()) => addSkin(source, tinted(source, 0, ONE, { name: 'Party', does: rich }));
export function withAnimation(source, as, n) {
  const { source: next, problem } = keepPlay(source, animated(source, as, n));
  assert.equal(problem, null);
  return next;
}
export { settle };
