// What a person can see of a companion and of the pictures of its animations, and whose each square of a picture is: for tests of
// what carries a new color into animations that are there already (maker/carry-plays.js), written without looking at how it works.
//
//   seen(design, view, { key, play, i, eyes })     what the engine draws: a Map "column,row" -> color, counted from its middle and the ground
//   restShift(before, after, view)                 how much further the same square of the companion stands since: [columns, rows]
//   begun(source, { way, as, view, n, does })      { source, book }: the source with one more animation, begun in the editor, and a book of it. does(hand):
//                                                  what somebody does in it by hand (handIn). Null: there is no such beginning
//   wentOn(source, book, does)                     the same for one that is there and is opened again
//   changesOf(book, before, after, source, by)     what is different in the pictures of `source` from those of `after`, each square with what is wrong
//                                                  about it (null: nothing), and what is on the companion now, could be seen there and isn't
//   taken(book, changes, by)                       the book after that, about the companion as it is then
//   ELSEWHERE, isByHand(picture)                   what it says of a stroke that is on another square of the companion than it should be, and whether somebody did something in a picture
//   skinsIn(book, before, after, source, changes, by)      whether each of its squares looks right in each skin
//   ask(carry, after, ms, begun)                   the answer in the end, asked as often as it takes
//   person(name), PEOPLE                           a companion somebody drew: one of each kind
//   faults(answer, before, after)                  what an answer says that isn't so, or what can't be done with its source: a list of words
//
// A book is { id, as, view, way, pictures: [{ squares, gone }] }. squares: "column,row" -> { from, color }, counted from the middle and the lowest
// row of the picture (0). from: the squares of the companion at rest it can be (nearly always one: rows that are alike can't be told apart), null
// for what somebody put there. gone: "column,row" -> the same of what was there until somebody took it away. Which one it is comes from the
// beginnings (readyPictures), and is held against the colors of the picture.
import './pretend-runtime.mjs';                                // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { standsAtRest, underLimb } from '../../engine/at-rest.js';
import { limbColors } from '../../engine/arms.js';
import { readyPictures } from '../../engine/beginnings.js';
import { asDrawing } from '../../engine/block.js';
import { cleanDesign } from '../../engine/design-check.js';
import { withoutPlays } from '../../engine/lay-plays.js';
import { colorOf } from '../../engine/pixels.js';
import { shapeIn } from '../../engine/play-pictures.js';
import { buildCompanion } from '../../engine/rig.js';
import { lookFor } from '../../engine/skins.js';
import { figureOf } from '../../engine/standing.js';
import { isTooLong, readDraft, readMade, writeDraft, writeMade } from '../../engine/made-file.js';
import { same } from '../../engine/made-source.js';
import { createPlayWork } from '../../maker/editor/play-work.js';
import { build } from '../../maker/plans/free.js';
import { foundAgain } from '../../maker/guess.js';
import { cleanSource, followsNow, keepPlay, paint, playToOpen, resize, viewOf } from '../../maker/source.js';
import { drawing, marked } from './drawn-sources.mjs';
import { playId } from './made-plays.mjs';
import { winners } from './strokes.mjs';

export const frozen = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
export const at = (c, r) => `${c},${r}`, place = text => text.split(',').map(Number);
export const further = (text, [dc, dr]) => { const [c, r] = place(text); return at(c + dc, r + dr); };
export const shifted = (squares, by) => new Map([...squares].map(([one, value]) => [further(one, by), value]));
export const differing = (one, other) => [...new Set([...one.keys(), ...other.keys()])].filter(spot => one.get(spot) !== other.get(spot));

const answers = new WeakMap();
export const answerOf = source => { if (!answers.has(source)) answers.set(source, build(source, { name: 'Pebble' })); return answers.get(source); };
export const make = source => { const { design, problem } = answerOf(source); assert.ok(design, `it can be built (${problem})`); return design; };
export const restsNow = source => answerOf(source).plays ?? [];   // [{ id, why }]

// ---------- what is seen ----------
export function seen(design, view, { key = 'original', play = null, i = 0, eyes = 'center' } = {}) {
  const look = lookFor(design, key), worn = look.design || design, { design: still, pose } = standsAtRest(worn, view), out = new Map();
  const { layers } = buildCompanion(still, { ...pose, eyes, eyeColors: look.eyes, ...(play && { variant: play.steps[i][0], ...shapeIn(design, play, i) }) }, 0);
  const put = (c, r, [, , tag, ink]) => out.set(at(c, r), colorOf(tag, c, r, 0, look, ink).slice(0, 7).toLowerCase());
  for (const { px, limb } of layers) if (px) for (const q of px) put(q[0], q[1], q); else for (const [c, r, one] of underLimb(limb)) put(c, r, limb.px[one]);
  return out;
}
const rests = new WeakMap();                                   // design -> view -> it at rest
export function rest(design, view) {
  if (!rests.has(design)) rests.set(design, {});
  return (rests.get(design)[view] ??= seen(design, view));
}
export const lowest = squares => Math.max(...[...squares.keys()].map(one => place(one)[1]));
// (Its middle in the middle, its lowest row is `low`. A picture stands as low as the companion's lowest square at rest.)
const inPlace = (art, low, colorAt) => new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[at(c - Math.floor(row.length / 2), low - art.length + 1 + r), colorAt(ch)]]))));
export function colorsNow(source, design = make(source)) {
  const { body } = asDrawing(design), named = { ...body.palette, ...limbColors(body) }, follows = followsNow(source, body);
  return ch => (Object.hasOwn(follows, ch) && Object.hasOwn(named, follows[ch]) ? named[follows[ch]] : source.colors[ch]).slice(0, 7).toLowerCase();
}
export const playIn = (source, id) => source.plays?.find(play => play.id === id);
export function picturesOf(source, id, design = make(source)) {
  const color = colorsNow(source, design);
  return playIn(source, id).pictures.map(({ art }) => inPlace(art, 0, color));
}
// The same as the engine draws them (from the ground on), or null when it doesn't play.
export function playedOf(design, id, more = {}) {
  const play = design.plays?.find(one => one.id === id);
  return play ? play.steps.map((_, i) => seen(design, play.view, { ...more, play, i })) : null;
}

// ---------- where the same square is ----------
// How far `one` has to go so that as much as can be of it lies on the same color in `other`. Of several the nearest to `likely`.
function bestShift(one, other, tries, likely) {
  let best = null;
  const far = ([c, r]) => Math.abs(c - likely[0]) + Math.abs(r - likely[1]);
  for (const by of tries.sort((a, b) => far(a) - far(b))) {
    let bad = 0;
    for (const [spot, color] of one) { if (other.get(further(spot, by)) !== color) bad++; if (best && bad >= best.bad) break; }
    if (!best || bad < best.bad) best = { by, bad };
    if (!best.bad) break;
  }
  return best;
}
const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
const around = ([c, r], n, m = n) => range(-n, n).flatMap(dc => range(-m, m).map(dr => [c + dc, r + dr]));
const inArt = ({ colors }, art) => new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[at(c, r), colors[ch].toLowerCase()]]))));
// From the rows of its source to where it stands.
const stands = new WeakMap();
function standsAt(source, view) {
  if (!stands.has(source)) stands.set(source, {});
  return (stands.get(source)[view] ??= (() => {
    const painted = inArt(source, viewOf(source, view).art), cs = [...painted.keys()].map(one => place(one)[0]), first = Math.min(...cs), wide = Math.max(...cs) - first + 1, likely = [-first - Math.floor(wide / 2), lowest(rest(make(source), view)) - lowest(painted)];
    return bestShift(painted, rest(make(source), view), around(likely, 6, 16), likely).by;
  })());
}
function artShift(before, after, view) {
  const [one, other] = [before, after].map(source => viewOf(source, view).art), [wide, high] = [other[0].length - one[0].length, other.length - one.length];
  return wide || high ? bestShift(inArt(before, one), inArt(after, other), range(Math.min(0, wide), Math.max(0, wide)).flatMap(c => range(Math.min(0, high), Math.max(0, high)).map(r => [c, r])), [0, 0]).by : [0, 0];
}
export function restShift(before, after, view) {
  const [one, other] = [before, after].map(source => viewOf(source, view)?.art);
  if (!one || !other) return bestShift(rest(make(before), view), rest(make(after), view), around([0, 0], 5), [0, 0]).by;
  const grew = artShift(before, after, view), [from, to] = [before, after].map(source => standsAt(source, view));
  return [0, 1].map(i => to[i] + grew[i] - from[i]);
}

// Its ready arms and legs, squares at rest, one list for each. They aren't painted, and stand at the edge of the drawing: when that gets wider, they go
// further out by themselves. (On a side made from the front all of them do.)
const ready = (source, view) => {
  const { arms, legs } = figureOf(make(source), view).parts, from = viewOf(source, view) ?? source.front;
  return Object.entries({ arms, legs }).flatMap(([part, list]) => (from[part].how === 'added' || !viewOf(source, view) ? list : []));
};
// For each of their squares how far it went, when the companion stands `by` further.
function limbsMoved(before, after, view, by) {
  const [had, has] = [before, after].map(source => ready(source, view)), out = new Map(), first = limb => Math.min(...limb.map(q => q.c));
  if (had.length === has.length) had.forEach((limb, i) => { for (const q of limb) out.set(at(q.c, q.r), first(has[i]) - first(limb) - by[0]); });
  return out;
}
// What is painted now where nothing was painted: the squares it has when it stands, counted as before -> their colors. (Also where a ready arm was, and
// what is painted otherwise under one: it isn't seen on the companion, and is in a picture in which that arm stays where it was.)
function paintedNew(before, after, view) {
  if (!viewOf(before, view) || !viewOf(after, view)) return new Map([...strokeColors(before, after)].filter(Boolean).map((color, i) => [`nowhere ${i}`, color]));
  const [one, other] = [before, after].map(source => inArt(source, viewOf(source, view).art)), grew = artShift(before, after, view), to = standsAt(before, view);
  const [under, over] = [before, after].map(source => new Set(ready(source, view).flat().map(q => at(q.c, q.r)))), now = standsAt(after, view).map((v, i) => v + grew[i]);
  const isHidden = spot => under.has(further(spot, to)) || over.has(further(spot, now));
  return new Map([...shifted(other, grew.map(v => -v))].filter(([spot, color]) => !one.has(spot) || (one.get(spot) !== color && isHidden(spot))).map(([spot, color]) => [further(spot, to), color]));
}

// ---------- an animation, and whose each square is ----------
// Each square of a beginning with those of the companion at rest it can be (nearly always one), or null: nobody can say.
function whoseIn(source, design, view, pictures) {
  const stood = rest(design, view), ready = [...readyPictures(design, view, { colors: source.colors })].flatMap(one => [one.squares, ...one.others()].map(squares => ({ squares, colors: one.colors })));
  // (A square of its drawing by its place there, and a part without a drawing by its name.)
  const nameOf = ({ place: its, tag }) => (its ? `${its.key} ${its.c} ${its.r}` : tag), its = new Map();
  for (const q of ready[0]?.squares.values() ?? []) its.set(nameOf(q), [...its.get(nameOf(q)) ?? [], at(q.c, q.r)]);
  const same = ({ squares, colors }, picture) => squares.size === picture.size && [...squares.values()].every(q => picture.get(at(q.c, q.r)) === colors[q.ch]);
  const out = pictures.map(picture => {
    const plain = rowGone(stood, picture);
    if (plain) return new Map([...plain].map(([spot, from]) => [spot, [from, ...alikes(stood, from)]]));
    const all = ready.filter(one => same(one, picture)).map(one => new Map([...one.squares.values()].map(q => [at(q.c, q.r), its.get(nameOf(q)) ?? []])));
    return all.length ? new Map([...picture.keys()].map(spot => [spot, [...new Set(all.flatMap(one => one.get(spot)))]])) : null;
  });
  return out.every(Boolean) ? out : null;
}
// The companion as it stands, further up or down, also with a row or two gone and all above them so much lower.
function rowGone(stood, squares) {
  const rows = [...new Set([...stood.keys()].map(one => place(one)[1]))].sort((a, b) => a - b);
  for (const less of [0, 1, 2]) for (const low of range(-6, 2)) for (const row of less ? rows : [Infinity]) {
    const from = new Map();
    let fits = true;
    for (const [spot, color] of stood) {
      const [c, r] = place(spot);
      if (r >= row && r < row + less) continue;
      const to = at(c, r + low + (r < row && less ? less : 0));
      if (squares.get(to) !== color) { fits = false; break; }
      from.set(to, spot);
    }
    if (fits && from.size === squares.size) return from;
  }
  return null;
}
// Rows of the companion at rest that are alike, as nobody can say which of them is gone in a picture: the same column, up to five rows further.
function alikes(stood, spot) {
  const [c, r] = place(spot), row = y => [...stood].filter(([one]) => place(one)[1] === y).map(([one, color]) => `${place(one)[0]} ${color}`).sort().join(), its = row(r), out = [];
  for (const way of [-1, 1]) for (let y = r + way; Math.abs(y - r) <= 5 && row(y) === its; y += way) out.push(at(c, y));
  return out;
}

export function begun(source, { way = 'hop', as = 'idle', view = 'front', n = 1, id = playId(n), does, pick } = {}) {
  const design = withoutPlays(make(source)), work = createPlayWork({ ...playToOpen(source, make(source)), id, as, name: `Animation ${n}` });
  if (!work.moments().some(one => one.as === as && one.why === null)) return null;
  work.look(view);
  if (work.state().view !== view || !work.ways().some(one => one.id === way)) return null;
  work.begin(way);
  const low = lowest(rest(design, view)), first = onGrid(work), whose = whoseIn(source, design, view, first.map(squares => shifted(squares, [0, low])));
  if (!whose) return null;
  const pictures = first.map((squares, i) => ({ squares: new Map([...squares].map(([spot, color]) => [spot, { from: whose[i].get(further(spot, [0, low])), color }])), gone: new Map() }));
  return written(source, work, { id, as, view, way, pictures }, does, pick);
}
export function wentOn(source, book, does) {
  const work = createPlayWork(playToOpen(source, make(source), book.id));
  return written(source, work, { ...book, pictures: book.pictures.map(one => ({ ...one, squares: new Map(one.squares), gone: new Map(one.gone) })) }, does);
}
const onGrid = work => { const { pictures, colors } = work.row(); return pictures.map(({ art }) => inPlace(art, 0, ch => colors[ch].slice(0, 7).toLowerCase())); };
// Null: what was done to it can't be kept (nothing is left of a picture).
function written(source, work, book, does, pick) {
  if (work.state().mirror) work.mirror();
  does?.(handIn(work, book.pictures));
  const wrote = onGrid(work);
  assert.equal(wrote.length, book.pictures.length);
  book.pictures.forEach(({ squares }, i) => assert.deepEqual(differing(colorsIn(squares), wrote[i]), [], `the book says of picture ${i} what the editor shows`));
  const { out } = work.result(), kept = out && keepPlay(source, out, pick === undefined ? {} : { pick });
  return kept && !kept.problem ? { source: kept.source, book } : null;
}
const colorsIn = squares => new Map([...squares].map(([spot, { color }]) => [spot, color]));

// What somebody does by hand, written into the book too. spots: "column,row", as in the book.
function handIn(work, pictures) {
  const gridOf = spot => { const [c, r] = place(spot), [w, h] = work.size(); return [c + Math.floor(w / 2), r + h - 1]; };
  const isIn = spot => { const [c, r] = gridOf(spot), [w, h] = work.size(); return c >= 0 && r >= 0 && c < w && r < h; };
  const middle = spot => gridOf(spot).map(v => v + 0.5);
  const put = (i, spots, color) => {
    const { squares, gone } = pictures[i];
    work.show(i); work.tool(color ? 'pencil' : 'eraser');
    for (const spot of spots.filter(isIn)) {
      const was = squares.get(spot);
      if (color) work.choose(color);
      work.press(gridOf(spot));
      if (!color) { if (was) { squares.delete(spot); if (was.from) gone.set(spot, was); } } else if (was?.color !== color) {
        // (What is there again in the color it had is what it was: nobody could tell.)
        const its = gone.get(spot) ?? was;
        squares.set(spot, { from: its?.color === color ? its.from : null, color });
        if (was?.from && !gone.has(spot)) gone.set(spot, was);
        if (its?.color === color) gone.delete(spot);
      }
    }
  };
  return {
    work, pictures, isIn, count: () => pictures.length, squares: i => pictures[i].squares,
    // The squares of a picture where these squares of the companion are.
    at: (i, ...from) => { const all = new Set(from.flat()); return [...pictures[i].squares].filter(([, one]) => all.has(one.from?.[0])).map(([spot]) => spot); },
    color: put, erase: (i, spots) => put(i, spots, null),
    // What lies in a box (a corner, the other one) is moved by [columns, rows], over what is there.
    lift(i, [one, other], by) {
      const [[a, b], [c, d]] = [place(one), place(other)], isInside = spot => { const [x, y] = place(spot); return x >= Math.min(a, c) && x <= Math.max(a, c) && y >= Math.min(b, d) && y <= Math.max(b, d); };
      const { squares, gone } = pictures[i], all = [...squares].filter(([spot]) => isInside(spot));
      if (![one, other].every(isIn) || !all.every(([spot]) => isIn(further(spot, by)))) return false;
      if (all.length > 1 && all.length < squares.size) pictures[i].cuts = [...pictures[i].cuts ?? [], by];
      work.show(i); work.tool('select'); work.down(middle(one)); work.move([middle(other)]); work.up(); work.nudge(by); work.confirm(null); work.unselect(); work.tool('pencil');
      for (const [spot] of all) squares.delete(spot);
      // (One that lands on another in the same color could be either of them.)
      for (const [spot, it] of all) { const to = further(spot, by), was = squares.get(to); squares.set(to, was?.color === it.color && was.from && it.from ? { ...it, from: [...new Set([...it.from, ...was.from])] } : it); }
      for (const [spot, it] of all) if (!squares.has(spot) && it.from && all.length === 1) gone.set(spot, it);
      return true;
    },
    // All of a picture turned over: "across" (left and right) or "down".
    flip(i, way) {
      const { squares } = pictures[i], [w, h] = work.size(), all = [...squares];
      work.show(i); work.tool('select'); work.down([0.5, 0.5]); work.move([[w - 0.5, h - 0.5]]); work.up(); work.flip(way); work.unselect(); work.tool('pencil');
      squares.clear();
      for (const [spot, it] of all) { const [c, r] = place(spot); squares.set(way === 'across' ? at(w - 1 - 2 * Math.floor(w / 2) - c, r) : at(c, 1 - h - r), it); }
    },
    // All of a picture anew: Map "column,row" -> color.
    anew(i, drawing) {
      put(i, [...pictures[i].squares.keys()], null);
      for (const [spot, color] of drawing) put(i, [spot], color);
    },
    // A copy of a picture behind it.
    copy(i) { work.add(i); pictures.splice(i + 1, 0, { ...pictures[i], squares: new Map(pictures[i].squares), gone: new Map(pictures[i].gone) }); },
  };
}

// ---------- what carrying did ----------
export const ELSEWHERE = 'that square of the companion has another color now';
// Whether somebody did something in a picture of a book.
export const isByHand = ({ squares, gone, cuts = [] }) => cuts.length > 0 || gone.size > 0 || [...squares.values()].some(({ from }) => !from);
// Every square that is seen otherwise in `source` than in `after`: { i, spot, was, now, why }, why: null, or what is wrong about it. And missing: what is
// on the companion now and could be seen in a picture but isn't: { i, spot, from, was, wanted }. The book is about `before`. by: how much further all of
// the companion stands (restShift).
// On a side that is made from the front (isMade) a stroke moves other squares, too, so only the colors of the stroke can be told there.
// How much further the pictures of an animation go.
const goesBy = (before, after, view, by = restShift(before, after, view)) => by.map((v, i) => v + (i ? lowest(rest(make(before), view)) - lowest(rest(make(after), view)) : 0));
export function changesOf(book, before, after, source, by = restShift(before, after, book.view)) {
  const { id, view } = book, [stood, stands] = [before, after].map(one => rest(make(one), view)), low = lowest(stood), isMade = !viewOf(after, view);
  const middle = picturesOf(after, id);
  if (playIn(after, id) === playIn(source, id)) return { changed: [], missing: [], wrong: [], to: [0, 0], tos: middle.map(() => [0, 0]), isLeft: true };
  // (What a letter was before: a color that was changed as a whole is changed in the pictures by itself.)
  const letters = Object.fromEntries(Object.entries(after.colors).map(([ch, color]) => [ch, before.names?.[ch] === after.names?.[ch] ? before.colors[ch] ?? color : color])), had = picturesOf({ ...after, colors: letters }, id, make(before));
  const raw = picturesOf(source, id), usual = goesBy(before, after, view, by);
  const to = isMade ? bestShift(all(middle), all(raw), around(usual, 3), usual).by : usual;
  // (Its feet stay as high as they were in each picture. So what somebody drew anew stays on the ground, and where ready legs go down with what is colored
  // under the body the rest of a picture goes up as far as the companion, or less far. Also where a side has got the front's legs since, as its own don't
  // come out under the body any more. On a made side nobody can say it from the front.)
  const legs = (viewOf(after, view) ?? after.front).legs?.how === 'added' || (view === 'side' && answerOf(after).notes.includes('side-legs')), far = isMade ? [usual[1] - 3, usual[1] + 3] : [Math.min(0, to[1]), Math.max(0, to[1])], isAnew = i => ![...book.pictures[i].squares.values()].some(({ from }) => from?.length);
  const tos = middle.map((squares, i) => (isMade || legs || isAnew(i) ? leastOther(squares, raw[i], range(...far).map(r => [to[0], r]), to) : to));
  const next = raw.map((squares, i) => shifted(squares, tos[i].map(v => -v)));
  const changed = [], missing = [], is = from => stands.get(further(from, by)) ?? null, strokes = isMade ? strokeColors(before, after) : null;
  const limbs = limbsMoved(before, after, view, by), painted = paintedNew(before, after, view), alike = one => [one, ...alikes(stood, one)], isNew = one => alike(one).some(q => (!stood.has(q) && is(q) === now) || painted.get(q) === now);
  let now;
  book.pictures.forEach(({ squares, gone, cuts = [] }, i) => {
    const beside = cuts.flatMap(by => [by, by.map(v => -v)]), ways = [...new Map([...squares].flatMap(([spot, { from }]) => (from ?? []).map(one => { const [a, b] = place(spot), [c, r] = place(one); return [at(a - c, b - r), [c - a, r - b]]; }))).values()];
    // (What of an arm can't be seen when it stands is known to nobody: from is an empty list there.)
    const isLimb = one => !!one?.from && one.from.every(from => limbs.has(from)), outward = [...new Set(limbs.values())].filter(Boolean), isPart = spot => outward.some(by => { const one = squares.get(further(spot, [-by, 0])); return isLimb(one) && one.color === now; });
    const comes = spot => (isMade && strokes.has(now) && (!gone.has(spot) || isLimb(gone.get(spot)))) || ways.some(way => isNew(further(spot, way))) || isPart(spot);
    // (In a row that is missing in the picture nothing new can be seen. It can lie one row higher or lower then.)
    const rows = new Set([...squares.values()].flatMap(({ from }) => (from ?? []).map(one => place(one)[1]))), besideGone = one => [-1, 1].map(way => further(one, [0, way])).filter(q => stood.has(q) && !rows.has(place(q)[1]));
    // (What somebody put beside it in the same color goes along with it: nobody could tell the two apart.)
    const goesAlong = spot => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(way => { const next2 = further(spot, way); return squares.get(next2)?.from && had[i].get(next2) === had[i].get(spot) && next[i].get(next2) === now; });
    // (An arm that goes further out has as many squares there as before, but for those that something new lies over, or that are gone on the companion, too.)
    const tints = new Set([...squares].filter(([, one]) => isLimb(one)).map(([spot]) => middle[i].get(spot))), count = all => [...all.values()].filter(color => tints.has(color)).length;
    const isWhole = count(next[i]) + differing(middle[i], next[i]).filter(spot => tints.has(middle[i].get(spot)) && painted.size && [...painted.values()].includes(next[i].get(spot))).length + Math.max(0, count(stood) - count(stands)) >= count(middle[i]);
    for (const spot of differing(middle[i], next[i])) {
      const was = middle[i].get(spot) ?? null, old = gone.get(spot), its = squares.get(spot)?.from === null && old && old.from.some(from => stood.get(from) === had[i].get(spot)) ? old : squares.get(spot);
      now = next[i].get(spot) ?? null;
      let why = null;
      if (was) {
        const likely = its?.from?.flatMap(alike).filter(from => stood.get(from) === had[i].get(spot));
        if (!its) why = 'nobody knows that square';
        else if (!its.from) why = goesAlong(spot) ? null : 'somebody put that there';
        else if (isLimb(its) && outward.length && !isWhole && !comes(spot)) why = 'a part of an arm or a leg is gone';
        else if (likely.some(from => is(from) === now || painted.get(from) === now)) why = null;   // (what the rule is: that same square, as it is now)
        else if (isLimb(its) && comes(spot)) why = null;             // (what is new lies over an arm that is in its way)
        else if (isLimb(its) && outward.length) why = null;
        else if (!likely.length) why = 'it had another color than the companion there';
        else if (isWhole && (isPart(spot) || (outward.length && tints.has(now) && likely.some(from => is(from) === now)))) why = null;   // (an arm that goes further out in front of the body)
        else if (isMade ? !strokes.has(now) : ![...likely, ...likely.flatMap(from => [...beside.map(by => further(from, by)), ...besideGone(from)]).filter(from => stood.get(from) === had[i].get(spot))].some(from => is(from) === now)) why = ELSEWHERE;
      } else if (!comes(spot) && !(isMade && isWhole && tints.has(now))) why = gone.has(spot) ? 'somebody took that away' : 'nothing new of the companion is there';
      changed.push({ i, spot, was, now, why });
    }
    if (!isMade) for (const [spot, { from }] of squares) {
      if (!from?.length || isLimb({ from }) || new Set(from.map(is)).size > 1) continue;
      const wanted = is(from[0]), was = middle[i].get(spot) ?? null;
      if (had[i].get(spot) === stood.get(from[0]) && wanted !== was && (next[i].get(spot) ?? null) !== wanted) missing.push({ i, spot, from: from[0], was, wanted });
    }
  });
  return { changed, missing, wrong: changed.filter(({ why }) => why), to, tos, usual };
}
// The one of these ways after which the fewest squares are others. `first` when it's one of several.
const leastOther = (was, now, ways, first) => [first, ...ways].map(by => ({ by, n: differing(was, shifted(now, by.map(v => -v))).length })).reduce((best, one) => (one.n < best.n ? one : best)).by;
const all = pictures => new Map(pictures.flatMap((squares, i) => [...squares].map(([spot, color]) => { const [c, r] = place(spot); return [at(c, r + 1000 * i), color]; })));
// The colors that squares of its front have now and had not before, and null.
export function strokeColors(before, after) {
  const out = new Set([null]), [one, other] = [before, after].map(source => inArt(source, source.front.art)), by = artShift(before, after, 'front');
  for (const [spot, color] of other) if (one.get(further(spot, by.map(v => -v))) !== color) out.add(color);
  return out;
}
// The book after a change, about the companion as it stands since. What is new in a picture is the companion's then.
export function taken(book, before, after, source, { changed, tos }, by) {
  const { id, view } = book, stood = rest(make(before), view), stands = rest(make(after), view), now = picturesOf(source, id);
  return { ...book, pictures: book.pictures.map(({ squares, gone, ...its }, i) => {
    const to = tos[i], news = new Set(changed.filter(one => one.i === i).map(({ spot }) => further(spot, to))), next = new Map(), ways = [...squares].flatMap(([spot, { from }]) => (from ?? []).map(one => [place(spot), place(one)]));
    for (const [spot, { from }] of squares) next.set(further(spot, to), from && from.map(one => further(one, by)));
    const whoNow = (spot, color) => { const [c, r] = place(spot); return [...new Set(ways.map(([[x, y], [q, s]]) => at(q + c - to[0] - x, s + r - to[1] - y)))].filter(q => stood.get(q) !== color).map(q => further(q, by)).filter(q => stands.get(q) === color); };
    return { ...its, squares: new Map([...now[i]].map(([spot, color]) => [spot, { from: news.has(spot) && !next.get(spot)?.some(q => stands.get(q) === color) ? whoNow(spot, color) : next.get(spot) ?? null, color }])),
      gone: new Map([...gone].map(([spot, it]) => [further(spot, to), { ...it, from: it.from.map(one => further(one, by)) }])) };
  }) };
}
export const inTermsOf = (book, by) => (by.some(Boolean) ? { ...book, pictures: book.pictures.map(({ squares, gone, ...its }) => ({ ...its, squares: new Map([...squares].map(([spot, one]) => [spot, { ...one, from: one.from && one.from.map(from => further(from, by)) }])), gone: new Map([...gone].map(([spot, it]) => [spot, { ...it, from: it.from.map(one => further(one, by)) }])) })) } : book);
export const said = list => list.slice(0, 8).map(({ i, spot, was, now, why, wanted }) => `picture ${i}, ${spot}: ${was} ${wanted === undefined ? `became ${now}` : `isn't ${wanted}`}${why ? ` (${why})` : ''}`).join('; ') + (list.length > 8 ? `; and ${list.length - 8} more` : '');

// In each skin a square of a picture looks as the one of the companion it comes from does there: what was carried, and all that did before. What
// somebody put there looks as it did. { asked, other: [words] }, over all animations that play, also from outside of the book's own.
export function skinsIn(book, before, after, source, { changed, tos }, by) {
  const { id, view } = book, design = make(source), low = lowest(rest(design, view)), out = { asked: 0, other: [] }, pictures = taken(book, before, after, source, { changed, tos }, by).pictures;
  // (Without it: as it is now, or when it rests there, as it was before, if nobody has changed it since.)
  const plain = make(after).plays?.some(one => one.id === id) ? after : playIn(before, id) === playIn(after, id) ? before : null;
  for (const key of ['original', ...Object.keys(design.skins ?? {})]) {
    const now = playedOf(design, id, { key }), was = plain && playedOf(make(plain), id, { key }), stands = seen(design, view, { key }), stood = was && seen(make(plain), view, { key }), lay = was && lowest(rest(make(plain), view));
    if (!now) continue;
    book.pictures.forEach(({ squares }, i) => {
      const news = new Set(changed.filter(one => one.i === i).map(({ spot }) => spot)), ask = (spot, got, wanted, words) => { out.asked++; if (!wanted.includes(got)) out.other.push(`${key === 'original' ? 'its own look' : 'a skin'}, picture ${i}, ${spot}: ${got}, not ${[...new Set(wanted)].join(' or ')} (${words})`); };
      for (const spot of new Set([...squares.keys(), ...news])) {
        const here = further(spot, tos[i]), got = now[i].get(further(here, [0, low])), from = squares.get(spot)?.from, had = was?.[i].get(further(spot, [0, lay]));
        if (!pictures[i].squares.has(here)) ask(spot, got, [undefined], 'nothing is there');
        else if (news.has(spot)) { const its = pictures[i].squares.get(here).from; if (its?.length) ask(spot, got, its.map(q => stands.get(q)), 'carried'); } else if (!from) { if (had) ask(spot, got, [had], 'somebody put it there'); } else if (had && from.some(q => stood.get(further(q, plain === after ? by : [0, 0])) === had)) ask(spot, got, [...from.map(q => stands.get(further(q, by))), had], 'as before');
      }
    });
  }
  return out;
}

// ---------- asking ----------
const ID = 'my-000000000001';
export function ask(carry, after, ms = Infinity, begun = undefined, most = 100000) {
  for (let i = 0; i < most; i++) { const answer = carry.look(after, ms, begun); if (answer !== undefined) return answer; }
  throw new Error('There is no end to it');
}
const WHY = ['unsure', 'theirs', 'colors', 'size'], NONE = ['same', 'nowhere', 'different'];
export const namelessly = ({ names, ...source }) => source;
// The same answer, but for the names of new colors, which are given by chance.
export const alike = (one, other) => one.none === other.none && (!!one.none || (one.squares === other.squares && same(one.plays, other.plays) && same(namelessly(one.source), namelessly(other.source))));
export function faults(answer, before, after) {
  const out = [], is = (fine, words) => { if (!fine) out.push(words); };
  if (answer.none !== undefined) { is(NONE.includes(answer.none) && Object.keys(answer).join() === 'none', `it answers ${JSON.stringify(answer)}`); return out; }
  const { source, plays, squares } = answer, whole = n => Number.isInteger(n) && n > 0;
  is(Object.keys(answer).sort().join() === 'plays,source,squares', `it has ${Object.keys(answer)}`);
  is(whole(squares) && squares === plays.flatMap(one => one.pictures).reduce((n, one) => n + one.squares, 0), `${squares} squares in all, and those of the pictures are others`);
  is(new Set(plays.map(({ id }) => id)).size === plays.length, 'an animation is there twice');
  for (const { id, pictures, left } of plays) {
    const [had, has] = [after, source].map(one => playIn(one, id));
    if (!had || !has) { out.push(`${id} is no animation`); continue; }
    is(pictures.length || left.length, `there is nothing to say about ${id}`);
    is(new Set(pictures.map(({ i }) => i)).size === pictures.length && new Set(left.map(({ i, why }) => `${i} ${why}`)).size === left.length, `${id}: the same said twice`);
    for (const { i, art, squares: n } of pictures) is(whole(n) && has.pictures[i] && same(art, has.pictures[i].art), `${id}: picture ${i} isn't the one in the source`);
    for (const { i, why, squares: n } of left) is(whole(n) && had.pictures[i] && WHY.includes(why), `${id}: ${why} in picture ${i}, ${n} squares`);
    const rows = ({ pictures: its, ...play }) => ({ ...play, pictures: its.map(({ art, head, ...one }) => one) });
    is(same(rows(had), rows(has)), `${id}: something else than its pictures is different`);
    if (!pictures.length) is(had === has, `${id}: nothing goes in, and it's another one`);
    // (Where a hat sits goes along with the picture: it's as far from the lowest square of that color next to it. Here: from the middle and the lowest row.)
  }
  const told = new Set(plays.map(({ id }) => id));
  is(source.plays.length === after.plays.length && source.plays.every((play, i) => play.id === after.plays[i].id && (told.has(play.id) || play === after.plays[i])), 'an animation that nothing is said of is another one');
  const besides = ({ plays: a, colors: b, names: c, follows: d, ...its }) => its;
  is(same(besides(source), besides(after)), 'something else than its animations is different');
  const drawn = new Set([after.front, after.side].flatMap(view => [...(view?.art ?? []).join('')]).filter(ch => ch !== '.'));
  is([...drawn].every(ch => source.colors[ch] === after.colors[ch] && source.names?.[ch] === after.names?.[ch]), 'a color of the companion is another one');
  is(same(cleanSource(source), source), 'cleanSource takes something away');
  const { design, notes = [] } = answerOf(source);
  if (!design) { out.push('it can\'t be built'); return out; }
  is(same([...notes], [...answerOf(after).notes ?? []]), 'building it says something else');
  const said = cleanDesign({ ...design, id: ID }, { made: true }).notes;
  is(!said.length, `the engine says of it: ${said}`);
  return [...out, ...filesOf(source, design), ...stoppedIn(before, after, source, new Set(plays.filter(({ pictures }) => pictures.length).map(({ id }) => id)))];
}
// Its file and its draft: written, read and written again. (One that is too long: room.js is asked about that.)
export function filesOf(source, design = make(source)) {
  const text = writeMade({ source, design: { ...design, id: ID } }), draft = writeDraft({ name: 'Pebble', was: null, source }), out = [];
  if ([text, draft].some(isTooLong)) return out;
  const got = readMade(text, { id: ID, source: true }), opened = readDraft(draft);
  if (got.problem || got.locked || !same(got.source, source) || writeMade(got) !== text) out.push(`its file isn't the same when it's opened (${got.problem ?? got.locked})`);
  if (opened.problem || opened.locked || !same(opened.source, source) || writeDraft(opened) !== draft) out.push(`its draft isn't the same when it's opened (${opened.problem ?? opened.locked})`);
  return out;
}
// Animations that something went into: those that played go on, and one that rested rests for the same reason, or plays.
function stoppedIn(before, after, source, filled) {
  const why = (one, id) => (one.plays?.some(play => play.id === id) ? restsNow(one).find(rests => rests.id === id)?.why ?? 'plays' : 'gone'), out = [];
  for (const { id } of source.plays) {
    const [was, is, now] = [before, after, source].map(one => why(one, id));
    if (!(now === is || (filled.has(id) && (now === was || now === 'plays')))) out.push(`${id}: ${was}, then ${is}, and now ${now}`);
    if (filled.has(id) && was === 'plays' && now !== 'plays') out.push(`${id} played before and rests now: ${now}`);
  }
  return out;
}

// ---------- somebody's companions ----------
const COLORS = { B: '#3db4f5', D: '#1f78c2', K: '#1b2a40', W: '#ffffff', P: '#ff8fb0', G: '#4caf50', L: '#8b5a2b' };
const BODY = ['..............', '...BBBBBBBB...', '..BBBBBBBBBB..', '..BBWKBBWKBB..', '..BBKKBBKKBB..', '..BBBBBBBBBB..', '..BBBBBBBBBB..', '.LBBBPPPPBBBL.', '.LBBBPPPPBBBL.', '..BBBBBBBBBB..', '...DD....DD...', '...DD....DD...'];
const SIDE = ['..............', '...BBBBBBBB...', '..BBBBBBBBBB..', '..BBBBBBWKBB..', '..BBBBBBKKBB..', '..BBBBBBBBBB..', '..BBBBBBBBBB..', '..BBBLLBBBPB..', '..BBBLLBBBPB..', '..BBBBBBBBBB..', '....DD.DD.....', '....DD.DD.....'];
const EYES = marked([4, 3, 5, 4], [8, 3, 9, 4]), LEGS = marked([3, 10, 4, 11], [9, 10, 10, 11]), ARMS = marked([1, 7, 1, 8], [12, 7, 12, 8]);
const side = { art: SIDE, eyes: marked([8, 3, 9, 4]), legs: marked([4, 10, 5, 11], [7, 10, 8, 11]), arms: marked([5, 7, 6, 8]) }, onlyBody = rows => rows.slice(0, 10).map(row => row.replace(/[KW]/g, 'B').replace(/[LD]/g, '.'));
const makers = {
  'a painted one': () => drawing(BODY, { kind: 'legs', colors: COLORS, eyes: EYES, legs: LEGS, arms: ARMS, side }),
  'one with ready parts': () => drawing(onlyBody(BODY), { kind: 'legs', colors: { B: COLORS.B, P: COLORS.P }, eyes: { how: 'added', style: 'pupil', at: [[4, 3], [8, 3]], color: '#1b2a40' }, legs: { how: 'added', cols: [3, 9], color: '#1f78c2', length: 2 }, arms: { how: 'added', row: 6, color: '#8b5a2b' } }),
  'one that floats': () => drawing(BODY.slice(0, 10).map(row => row.replace(/L/g, '.')).concat('...G..G..G....', '...G..G..G....'), { kind: 'floats', colors: COLORS, eyes: EYES, hanging: marked([3, 10, 3, 11], [6, 10, 6, 11], [9, 10, 9, 11]) }),
  'one that looks to the right': () => drawing(SIDE, { kind: 'legs', faces: 'right', colors: COLORS, eyes: side.eyes, legs: side.legs, arms: side.arms }),
  'one of a single color': () => drawing(['..BBBB..', '.BBBBBB.', 'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB', '.BBBBBB.'], { colors: { B: COLORS.B } }),
};
// (All of ours, one after another, take some minutes: some of them, always the same ones, but with "all" behind the file's name.)
export const some = (list, many = 28) => (process.argv.includes('all') ? list : winners(list, 'some of them', many));
const people = new Map();
export const PEOPLE = Object.keys(makers);
export const person = name => { if (!people.has(name)) people.set(name, frozen(makers[name]())); return people.get(name); };

// ---------- what somebody could do in a picture ----------
const edge = (its, i, most) => (most ? Math.max : Math.min)(...its.map(q => place(q)[i])), near = (hand, i, at) => [...hand.squares(i).keys()].filter(q => { const [a, b] = [place(q), place(at)]; return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 2; });
const middleOf = its => { const c = Math.round((edge(its, 0) + edge(its, 0, true)) / 2), r = Math.round((edge(its, 1) + edge(its, 1, true)) / 2); return its.toSorted((a, b) => Math.abs(place(a)[0] - c) + Math.abs(place(a)[1] - r) - Math.abs(place(b)[0] - c) - Math.abs(place(b)[1] - r))[0]; };
// does(hand, i, its): in picture i, its squares.
export const DEEDS = {
  'colored a few squares in the middle': (hand, i, its) => hand.color(i, near(hand, i, middleOf(its)), '#efbe51'),
  'erased a few squares in the middle': (hand, i, its) => hand.erase(i, near(hand, i, middleOf(its))),
  'moved one square of its edge outwards': (hand, i, its) => { const at = its.find(q => place(q)[0] === edge(its, 0, true)); if (!hand.lift(i, [at, at], [1, 0])) { hand.work.more('sides'); hand.lift(i, [at, at], [1, 0]); } },
  'shifted its upper half': (hand, i, its) => { hand.work.more('sides'); hand.lift(i, [`${edge(its, 0)},${edge(its, 1)}`, `${edge(its, 0, true)},${place(middleOf(its))[1]}`], [1, 0]); },
  'shifted all of it': (hand, i, its) => { hand.work.more('sides'); hand.lift(i, [`${edge(its, 0)},${edge(its, 1)}`, `${edge(its, 0, true)},${edge(its, 1, true)}`], [-1, 0]); },
  'colored around it in its own color': (hand, i, its) => { hand.work.more('sides'); const c = edge(its, 0, true) + 1; hand.color(i, [-3, -4, -5].map(r => `${c},${r}`), hand.squares(i).get(middleOf(its)).color); },
  'turned it upside down': (hand, i) => hand.flip(i, 'down'),
  'turned it to the other side': (hand, i) => hand.flip(i, 'across'),
  'drew it anew, lying flat': (hand, i, its) => { const [first] = [...hand.squares(i).values()].map(({ color }) => color); void its; hand.anew(i, new Map(Array.from({ length: 24 }, (_, n) => [`${n % 8 - 4},${-Math.floor(n / 8)}`, n === 10 ? '#4caf50' : first]))); },
};

// Drawings ("column,row" -> color) side by side as text, a letter for each color, with a name above each.
export function asText(drawings, names) {
  const all = drawings.flatMap(one => [...one.keys()].map(place)), [l, r, t, b] = [Math.min(...all.map(q => q[0])), Math.max(...all.map(q => q[0])), Math.min(...all.map(q => q[1])), Math.max(...all.map(q => q[1]))], w = Math.max(r - l + 1, ...names.map(one => one.length)) + 3;
  const colors = [...new Set(drawings.flatMap(one => [...one.values()]))], sign = color => (color ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'[colors.indexOf(color)] ?? '?' : '.');
  return [names.map(one => one.padEnd(w)).join(''), ...range(t, b).map(y => drawings.map(one => range(l, r).map(x => sign(one.get(`${x},${y}`))).join('').padEnd(w)).join('') + y), colors.map(color => `${sign(color)} ${color}`).join(', ')].join('\n');
}

// ---------- what makes a companion larger ----------
// { a word for it: the source with that }, in a view it has a drawing of. The colors are ones nobody has, but for the legs.
export function grown(source, view) {
  const drawn = viewOf(source, view), out = {};
  if (!drawn) return out;
  const its = drawn.art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, ch]]))), of = (list, i, most) => (most ? Math.max : Math.min)(...list.map(q => q[i])), [w, h] = [drawn.art[0].length, drawn.art.length];
  const [top, low] = [of(its, 1), of(its, 1, true)], row = Math.round((2 * low + top) / 3), inRow = r => its.filter(q => q[1] === r), middle = Math.round((of(inRow(top), 0) + of(inRow(top), 0, true)) / 2), TINT = '#d1009f';
  const put = (word, squares) => {
    const more = { left: Math.max(0, -of(squares, 0)), top: Math.max(0, -of(squares, 1)), right: Math.max(0, of(squares, 0, true) - w + 1), bottom: Math.max(0, of(squares, 1, true) - h + 1) }, roomy = Object.values(more).some(Boolean) ? resize(source, view, more) : source;
    if (roomy === source && Object.values(more).some(Boolean)) return;
    let next = roomy;
    for (const color of new Set(squares.map(q => q[2] ?? TINT))) next = paint(next, view, squares.filter(q => (q[2] ?? TINT) === color).map(([c, r]) => [c + more.left, r + more.top]), color);
    out[word] = foundAgain(next, view, roomy);
  };
  const [first, last] = [of(inRow(row), 0), of(inRow(row), 0, true)], rows = range(Math.round((2 * top + low) / 3), row);
  put('a horn', [1, 2, 3].map(i => [middle, top - i]));
  put('a high hat', range(1, 8).flatMap(i => [-1, 0, 1].map(c => [middle + c, top - i])));
  put('a tail to the right', [1, 2, 3].map(i => [last + i, row]));
  put('a tail to the left', [1, 2, 3, 4].map(i => [first - i, row]));
  put('one more column on the right', rows.map(r => [of(inRow(r), 0, true) + 1, r]));
  put('one more column at both sides', rows.flatMap(r => [[of(inRow(r), 0, true) + 1, r], [of(inRow(r), 0) - 1, r]]));
  put('two more rows below', inRow(low).flatMap(([c, , ch]) => [1, 2].map(i => [c, low + i, source.colors[ch].toLowerCase()])));
  put('something on the ground beside it', [1, 2].map(i => [of(inRow(low), 0, true) + i, low]));
  return out;
}
