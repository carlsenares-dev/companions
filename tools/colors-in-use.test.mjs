// The one rule about the colors of a drawing, whatever is done to it: a color that nothing has any more is gone, with its letter and its
// name (tidy in maker/source.js). So nothing can get the letter, the name and a skin's color of something that isn't there. A color is
// there as long as the drawing, a part of it or a picture of an animation is painted in it, or as long as something in a picture goes along
// with it. One that leaves the drawing and stays only in pictures isn't that thing any more: it has another name from then on.
// Every function of maker/source.js is asked by chance, and one that is new there has to be named here, or a test fails.
//   node --test tools/colors-in-use.test.mjs        RUNS=2000 for more drawings by chance, SEED=100 for others
import './lib/pretend-runtime.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptied, laid, pieceAt, pieceOf } from '../maker/editor/selection.js';
import { build } from '../maker/plans/free.js';
import * as source from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { hex, small } from './lib/drawn-skins.mjs';
import { anyAdded, anySource, anyWalker, marked, NONE } from './lib/drawn-sources.mjs';
import { animated, anyPlays, everyMoment, flat } from './lib/made-plays.mjs';
import { coloredFor, skinId } from './lib/made-skins.mjs';

const { begun, cleanSource, KINDS, PAINT_LETTERS, PARTS, viewOf } = source;
const RUNS = Number(process.env.RUNS) || 200, SEED = Number(process.env.SEED) || 0, STEPS = 30;
const same = (a, b) => { try { assert.deepEqual(a, b); return true; } catch { return false; } };
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };

// Every letter something is drawn in: rows of squares, and what a part beside the drawing says of its color ("@K", "@~K").
function lettersIn(value, isArt = false) {
  if (typeof value === 'string') return isArt ? [...value].filter(ch => ch !== '.') : value[0] === '@' && !value.endsWith('main') ? [value.at(-1)] : [];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, one]) => lettersIn(one, isArt || /^(art|artR|sideArt)$/.test(key)));
}
const drawnIn = ({ front, side }) => new Set(lettersIn([front, side ?? {}])), sorted = letters => [...new Set(letters)].filter(ch => PAINT_LETTERS.includes(ch)).sort().join('');
const needed = drawing => sorted([...drawnIn(drawing), ...lettersIn(drawing.plays ?? []), ...Object.entries(drawing.follows ?? {}).flat().filter(ch => ch.length === 1)]);
// A drawing to begin with: only the colors that are in use, each with a name.
const start = drawing => { const letters = needed(drawing); return frozen(begun({ ...drawing, colors: Object.fromEntries(Object.entries(drawing.colors).filter(([ch]) => letters.includes(ch))) })); };
function fits(was, next, what) {
  assert.deepEqual([sorted(Object.keys(next.colors)), sorted(Object.keys(next.names ?? {}))], [needed(next), needed(next)], `${what}: the colors, and the names, are those in use`);
  assert.deepEqual(cleanSource(next), next, `${what}: it can be read back as it is`);
  if (was === next) return;
  assert.ok(!same(was, next), `${what}: nothing is different, and it is another object`);
  const [had, has] = [was, next].map(drawnIn);
  for (const ch of had) if (!has.has(ch) && next.names?.[ch]) assert.notEqual(next.names[ch], was.names[ch], `${what}: ${ch} has left the drawing, and pictures have it under its name`);
}

// What gives another drawing: (drawing, by chance, a number of its own) -> the next one.
const STEP = {
  paint: (now, { squares, color, view, chance }) => source.paint(now, view, squares(), chance(0.3) ? null : color()),
  fill: (now, { square, color, view }) => source.fill(now, view, square(), color()),
  lay: (now, { squares, square, color, view, chance }) => source.lay(now, view, { cells: squares().map(([c, r]) => [c, r, color()]) }, chance(0.7) ? [0, 0] : square()) ?? now,
  move: (now, { box, view, whole }) => source.move(now, view, box(), whole(-6, 6), whole(-6, 6)),
  flip: (now, { box, view, one }) => source.flip(now, view, box(), one(['across', 'down'])),
  shift: (now, { view, whole }) => source.shift(now, view, whole(-3, 3), whole(-3, 3)),
  resize: (now, { view, whole }) => source.resize(now, view, { left: whole(-3, 2), top: whole(-3, 2), right: whole(-3, 2), bottom: whole(-3, 2) }),
  // (Often one in a color that nothing else has.)
  setPart(now, q) {
    const part = q.one(PARTS), size = q.size(), letters = Object.keys(now.colors), next = source.setPart(now, q.view, part, q.one([NONE, marked(q.box()), { how: 'auto', boxes: [] }, anyAdded(part, size, letters, q)]));
    const own = q.chance(0.5) && source.withPartColors(now, anyAdded(part, size, ['X'], q), { X: q.color() }), got = own && source.setPart(own.source, q.view, part, own.part);
    return got && got !== own.source ? got : next;
  },
  setSide: (now, { one }) => source.setSide(now, one([{ from: 'front' }, { from: 'plain' }, { from: 'drawn' }, { from: 'drawn' }])),
  setKind: (now, { one }) => source.setKind(now, one(KINDS)),
  setFirm: now => source.setFirm(now, !now.firm),
  setFacing: (now, { chance }) => source.setFacing(now, chance(0.7)),
  changeColor: (now, { letter, color }) => source.changeColor(now, letter(), color()),
  mergeColors: (now, { letter }) => source.mergeColors(now, letter(), letter()),
  begun: now => source.begun(now),
  addSkin: (now, { n }) => source.addSkin(now, (now.skins?.length ?? 0) < 2 && coloredFor(now, n)),
  replaceSkin: (now, { one, n }) => { const { id } = one(now.skins ?? []) ?? {}, next = id && coloredFor(now, n, { id }); return next ? source.replaceSkin(now, next) : now; },
  renameSkin: (now, { one, n }) => source.renameSkin(now, one(now.skins ?? [])?.id, `Called ${n}`),
  removeSkin: (now, { one }) => source.removeSkin(now, one(now.skins ?? [])?.id),
  withSkins: (now, { one }) => source.withSkins(now, one([now.skins ?? [], []])),
  pickMove: (now, { one }) => source.pickMove(now, one(['walk', 'sleep', 'attack', 'idle']), one([null, 'liedown', one(now.plays ?? [])?.id])),
  // (Begun in the editor of animations; kept again, with other colors or without one of them; or as a file could have it, going along with anything.)
  keepPlay(now, { one, letter, color, n, chance }) {
    const old = one(now.plays ?? []), { design } = build(now), colors = { ...now.colors };
    if (old && chance(0.6)) {
      for (let i = 0; i < 2; i++) colors[letter()] = color();
      const [from, to] = [one(lettersIn(old)), letter()], pictures = old.pictures.map(its => ({ ...its, art: its.art.map(row => row.replaceAll(from, to)) }));
      return source.keepPlay(now, { play: chance(0.7) ? { ...old, pictures } : old, colors, follows: chance(0.5) ? now.follows : {} }).source;
    }
    if (chance(0.3)) { const [a, b, c] = [letter(), letter(), one([...PAINT_LETTERS])]; colors[c] ??= color(); return source.keepPlay(now, { play: flat('sleep', [Array(6).fill((a + b + c).repeat(2))], { n }), colors, follows: { [a]: letter(), [c]: letter() } }).source; }
    const answer = design && (now.plays?.length ?? 0) < 4 && animated(now, one(['walk', 'fly', 'sleep', 'attack', 'idle']), n);
    return answer ? source.keepPlay(now, answer).source : now;
  },
  pickPlay: (now, { one, chance }) => source.pickPlay(now, one(now.plays ?? [])?.id, chance(0.5)),
  renamePlay: (now, { one, n }) => source.renamePlay(now, one(now.plays ?? [])?.id, `Called ${n}`),
  removePlay: (now, { one }) => source.removePlay(now, one(now.plays ?? [])?.id),
  // withPartColors gives a drawing the colors of a part that only comes with the next call (setPart). So the whole of it is asked: a piece that
  // is cut or copied, from here or from another drawing, and pasted. (Two steps: [the drawing in between, the next one].)
  withPartColors(now, { box, square, view, chance, others }) {
    const from = chance(0.3) ? others() : now, area = from === now ? box() : [0, 0, 47, 47], piece = pieceOf(from, view, area), [w, h] = [now.front.art[0].length, now.front.art.length], left = from === now && chance(0.6) ? emptied(now, view, area) : now;
    fits(now, left, 'emptied');
    const at = chance(0.4) ? piece?.at : square(), cut = piece && pieceAt(piece, at, [w, h]);
    return [left, (cut && laid(left, view, cut, cut.at)) || left];
  },
};
// Those of them that can be the end of a color. (They come more often.)
const ENDS = ['paint', 'fill', 'lay', 'move', 'shift', 'resize', 'setPart', 'setSide', 'setFacing', 'mergeColors', 'keepPlay', 'removePlay', 'withPartColors'], LUCK = [...Object.keys(STEP), ...ENDS, ...ENDS];
// And what gives something else, or hands on what it got.
const OTHERS = ['emptySource', 'cleanSource', 'partIn', 'viewOf', 'lettersUsed', 'hasRoomFor', 'partColors', 'thingsIn', 'withLegs', 'withMoreLegs', 'missingIn', 'waitingIn', 'counted', 'uncounted', 'pickedOf', 'followsNow', 'playToOpen', 'createHistory'];

test('every function of a drawing is asked here', () => {
  assert.deepEqual([...Object.keys(STEP), ...OTHERS].sort(), Object.keys(source).filter(name => typeof source[name] === 'function').sort());
});

test(`${RUNS} drawings by chance: after each function the colors, and their names, are those in use`, () => {
  const gone = {}, renamed = {};
  for (let seed = SEED; seed < SEED + RUNS; seed++) {
    const random = randomFrom(seedOf(`colors in use ${seed}`)), chance = p => random() < p, whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)];
    const drawing = i => [() => small(), () => anySource(i), () => anyWalker(i), () => anyPlays(i, anySource(i)), () => everyMoment(small())][i % 5]();
    let now = start(drawing(seed)), n = 100 * (seed + 1);
    fits(now, now, `${seed}, at first`);
    for (let step = 0; step < STEPS; step++) {
      const view = chance(0.4) && viewOf(now, 'side') ? 'side' : 'front', { art } = now[view], [w, h] = [art[0].length, art.length], letters = Object.keys(now.colors), square = () => [whole(0, w - 1), whole(0, h - 1)];
      const box = () => { const [[a, b], [c, d]] = [square(), square()]; return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; };
      // (Often a color it has, and all squares of one: so it goes.)
      const letter = () => one(letters) ?? 'A', color = () => (letters.length && chance(0.5) ? now.colors[letter()] : hex(whole(0, 0xffffff)));
      const squares = () => { const ch = letter(); return chance(0.6) ? art.flatMap((row, r) => [...row].flatMap((it, c) => (it === ch ? [[c, r]] : []))) : Array.from({ length: whole(1, 6) }, square); };
      const name = one(LUCK), got = STEP[name](now, { chance, whole, one, view, square, squares, box, letter, color, size: () => [w, h], n: n++, others: () => start(drawing(whole(0, 99))) }), what = `${seed}, step ${step}: ${name}`, [was, next] = Array.isArray(got) ? got : [now, got];
      assert.ok(next?.front, `${what} gives a drawing`);
      fits(was, next, what);
      const [had, has] = [now, next].map(drawnIn), left = letters.filter(ch => had.has(ch) && !has.has(ch));
      if (Object.keys(now.colors).some(ch => !Object.hasOwn(next.colors, ch))) gone[name] = (gone[name] ?? 0) + 1;
      if (left.some(ch => Object.hasOwn(next.colors, ch))) renamed[name] = (renamed[name] ?? 0) + 1;
      now = frozen(next);
    }
  }
  // Each of those was the end of one, and those that change the drawing also of one that an animation has.
  if (RUNS >= 100) assert.deepEqual(ENDS.filter(name => !gone[name] || (!renamed[name] && !/Play$/.test(name))), [], JSON.stringify({ gone, renamed }));
});
