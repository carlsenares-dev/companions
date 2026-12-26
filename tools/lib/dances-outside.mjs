// Animations somebody makes for a companion they drew, and a book of them, for tests of dances from outside: what was made, for which
// moment, under which name and with which pictures, kept beside what the modules say of it. In colors, since a letter can be another one later.
//
//   byChance(text)                    { whole(lo, hi), one(list), chance(p), color() }: the same text, the same numbers
//   people                            [[name, source]]: five companions somebody drew (tools/maker)
//   made(source, as, { … })           what an editor gives for a new animation: { play, colors, follows }. It begins with one of the beginnings and
//                                     has a few squares in colors of its own. Null: that body has no such beginning
//   opened(source, id)                the same for one that is there
//   noted(out)                        a page of the book: { as, name, view, back, ms, grids }
//   pageOf(source, id)                the page that says what the source has under that id, or null
//   roundOf(ms, back)                 how long one round is, the way back counted in
//   saved(source, name)               the text of the companion's file. read(text): what opens of it
//   answerOf(source)                  what the companion is then: { design, plays: [{ id, why }] of those that wait }. Kept, since many ask
import './pretend-runtime.mjs';                                // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { begin } from '../../engine/beginnings.js';
import { airborne } from '../../engine/catalog.js';
import { withoutPlays } from '../../engine/lay-plays.js';
import { readMade, writeMade } from '../../engine/made-file.js';
import { cleanSource, PAINT_LETTERS } from '../../engine/made-source.js';
import { standingFigure } from '../../engine/standing.js';
import { build } from '../../maker/plans/free.js';
import { playToOpen } from '../../maker/source.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

export const idFor = n => `my-${String(n).padStart(12, '0')}`, COMPANION = idFor(1);
export const WAYS = ['still', 'breathe', 'hop', 'wave'];
export function byChance(text) {
  const random = randomFrom(seedOf(text)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  return { random, whole, one: list => list[whole(0, list.length - 1)], chance: p => random() < p, color: () => `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}` };
}
export const people = await Promise.all(['bit', 'clawd', 'dachshund', 'jellyfish', 'lamp'].map(async who => [who, cleanSource(JSON.parse(await readFile(new URL(`../maker/${who}.json`, import.meta.url), 'utf8')))]));

const answers = new WeakMap();
export function answerOf(source) {
  if (!answers.has(source)) answers.set(source, build(source, { name: 'Pebble' }));
  return answers.get(source);
}
export const roundOf = (ms, back = false) => [...ms, ...(back ? ms.slice(1, -1) : [])].reduce((all, one) => all + one, 0);
export const painted = (art, colors) => art.map(row => [...row].map(ch => (ch === '.' ? null : colors[ch].toLowerCase())));

const NUMBER = { walk: { stride: 8 }, idle: { times: 1 }, attack: { hit: 0 } };
export function made(source, as, { id, name = 'Sway', way = 'still', view = 'front', by = byChance(id), squares = 2, ms = null } = {}) {
  const design = withoutPlays(answerOf(source).design), figure = standingFigure(design, view, { colors: source.colors });
  const begun = figure && begin(way, figure, { design, view, floats: airborne(design), as });
  if (!begun) return null;
  const free = [...PAINT_LETTERS].filter(ch => !Object.hasOwn(figure.colors, ch) && !Object.hasOwn(source.colors, ch)).slice(0, 2), colors = { ...figure.colors, ...Object.fromEntries(free.map(ch => [ch, by.color()])) };
  const pictures = begun.pictures.map((picture, i) => {
    const art = picture.art.map(row => [...row]), drawn = picture.art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]])));
    if (free.length) for (let k = 0; k < squares; k++) { const [c, r] = by.one(drawn); art[r][c] = by.one(free); }
    return { ...picture, art: art.map(row => row.join('')), ...(ms && { ms: ms[i % ms.length] }) };
  });
  return { play: { id, name, ...NUMBER[as], ...begun, pictures }, colors, follows: { ...figure.follows } };
}
export function opened(source, id) {
  const { play, colors, follows } = playToOpen(source, answerOf(source).design, id);
  return structuredClone({ play, colors, follows });
}
export const noted = ({ play: { name, as, view, back = false, pictures }, colors }) => ({ as, name, view, back, ms: pictures.map(({ ms }) => ms), grids: pictures.map(({ art }) => painted(art, colors)) });
export function pageOf(source, id) {
  const play = source.plays?.find(one => one.id === id);
  return play ? noted({ play, colors: source.colors }) : null;
}

export const saved = (source, name = 'Pebble', { design } = answerOf(source)) => writeMade({ source, design: { ...design, id: COMPANION, name } });
export const read = text => readMade(text, { id: COMPANION, source: true });
// It opens as it was saved, nothing of it is locked, and written again it is the same text.
export function opens(source, about = '') {
  const text = saved(source), got = read(text);
  assert.deepEqual([got.problem, !!got.locked], [undefined, false], `${about}: its file opens and isn't locked`);
  assert.deepEqual(got.source, source, `${about}: the file has the same drawing`);
  assert.equal(writeMade(got), text, `${about}: written again it is the same file`);
  return got;
}
