// What somebody colors on their companion once it has animations, carried into the pictures of those: a nose they gave it is missing in each of
// them, and they'd have to color it there again and again. Nothing here asks or shows anything.
//
//   const carry = openCarry(before, { build });
//   carry.look(after, ms)
//
//   before, after    the companion as it was and as it is now, two sources (source.js). after has the animations. Nothing in either is changed
//   build            the build step for them (plans/free.js), handed in as this knows none itself
//   ms               how long to look, at most, but for the piece that is going on then: it's all done in pieces of a few ms. (A build is one.)
//
// look gives undefined while there is more to do: ask again with the same `after`. Another one begins anew, and nothing of the one before stays.
// What takes longest is where each square of the companion went in each picture. That is found once and kept, also for the next `after`, so ask
// the same carry for as long as `before` is the same. It can be left at any time. In the end it's one of these, and the same object each time:
//
//   { none }                 there is nothing to carry. "same": nothing was done to the companion that its animations don't have by now, or
//                            it has none. "nowhere": something was, and it has a sure place in none of the pictures. "different": so much is
//                            different that nobody can say which square is which
//   { source, plays, squares }     source: `after` with all of it in, as one step, just as cleanSource gives it back. plays: the animations
//                            that something goes into or would have, [{ id, pictures: [{ i, art, squares }], left: [{ i, why, squares }] }].
//                            i: the picture's number. art: its rows in the letters of `source`, all of those with something new in them.
//                            squares: how many. left: what doesn't go in, once for each reason in a picture:
//                              unsure   nobody can say where in that picture it goes
//                              theirs   somebody colored that place differently there
//                              colors   there is no letter left for one of its colors
//                              size     the picture would be larger than one may be, or, flying, than the companion's drawing
//
// What was done to it is seen on what is built: it as it stands (engine/standing.js) before and after, from each view its animations have, square by
// square in the colors one sees, counted from its middle and the ground. So it doesn't matter how it was done, nor which view of the source
// it was done in: most drawings have no side of their own, and walks are only seen from there. Another kind of body, another side (drawn or not), and ready or marked eyes, legs,
// arms or hanging parts that are somewhere else or shaped in another way are "different". Their colors aren't, nor are parts found by themselves. On a side the build step made from
// the front other squares can change with a stroke, so there only what has a color of the stroke in front is carried.
//
// What hangs together of all that is one thing: a nose, a horn, a stripe. For each thing and each picture:
//   - A square of a picture is changed only if it's that same square of the companion as it was, in the color it had. What somebody did
//     there stays ("theirs"). What can't be seen in a picture (an arm lies over it, its row is gone) isn't missing there either: nothing is said of it.
//   - It goes in when at least half of what can be seen of it has a place there, else none of it ("unsure"). The squares of an eye go in all or not at all:
//     an eye with one of them missing isn't found any more, and stares.
//   - An animation has a thing already when at least half of what can be seen of it is there in the new colors in one of its pictures, also up to NEAR squares
//     further on. Then it goes into none of them: somebody has moved it, or erased it in one of them on purpose. So nothing is carried twice,
//     and what was carried in part stays as it is. A color changed as a whole goes along in the pictures by itself (changeColor), and says nothing here.
//
// Which square is which: engine/play-paint.js knows it for each colored square of a picture, laid by itself into the companion as it was, picked
// or not. What is new beside it (a horn, a tail) goes where the squares went that it touches and that belong to the same part, if they
// all went the same way.
//
// When something is carried into an animation, all its pictures get the same rows and columns at the same edges, as many as it takes for the
// companion to stand where it stood and for all that is new to have room.
//
// Pure: nothing from the browser.

import { limbColors } from '../engine/arms.js';
import { readyPictures } from '../engine/beginnings.js';
import { mainOf } from '../engine/at-rest.js';
import { layPlays, withoutPlays } from '../engine/lay-plays.js';
import { LARGEST, PAINT_LETTERS, PARTS, isObject } from '../engine/made-source.js';
import { LIMBS } from '../engine/own-file.js';
import { whichSquares } from '../engine/play-paint.js';
import { standingFigure } from '../engine/standing.js';
import { followsNow, keepPlay, playToOpen, resize, viewOf } from './source.js';

const EMPTY = '.', HALF = 0.5, NEAR = 3;                       // (NEAR: how far somebody can have moved a thing in a picture, for it to be that one)
const VIEWS = ['front', 'side'];

// Squares are counted from the middle column and from the ground up (the lowest square of the companion is in row 0, what is over it below 0), each as
// one number. A way from one to another is the difference of the two.
const WIDE = 1024, MIDDLE = 512, at = (c, r) => (r + MIDDLE) * WIDE + c + MIDDLE, colOf = n => n % WIDE - MIDDLE, rowOf = n => Math.floor(n / WIDE) - MIDDLE;
const AROUND = [-1, 1, -WIDE, WIDE, -WIDE - 1, 1 - WIDE, WIDE - 1, WIDE + 1], BESIDE = AROUND.slice(0, 4);
const solid = color => color.slice(0, 7).toLowerCase();

export function openCarry(before, { build }) {
  const was = companion(before, build), found = new Map();     // found: a picture as it was seen on that companion -> where its squares come from
  let now = null;                                              // { after, work, answer }
  return {
    look(after, ms = Infinity) {
      if (now?.after !== after) now = { after, work: carried(was, found, after, build), answer: undefined };
      const until = performance.now() + ms;
      while (!now.answer) {
        const { done, value } = now.work.next();
        if (done) now.answer = value;
        else if (performance.now() >= until) return undefined;
      }
      return now.answer;
    },
  };
}

// A source and what is built of it, each worked out when it's asked for first.
//   design()       without animations and skins, or null
//   ready(view)    the pictures of the ready animations it can begin with (engine/beginnings.js), each made once
//   figure(view)   as it stands, or null: { art, colors, follows, under, wide: how wide its main drawing is, high, squares: number -> { color, ch, part } }
function companion(source, build) {
  const figures = new Map(), ready = new Map();
  let design;
  const its = {
    source,
    design() { if (design === undefined) { const { plays, follows, skins, ...rest } = source; design = build({ ...rest, picks: {} }, { name: 'Unnamed' }).design ?? null; } return design; },
    figure(view) {
      if (!figures.has(view)) figures.set(view, figureIn(its.design(), view, source.colors));
      return figures.get(view);
    },
    ready(view) {
      if (!ready.has(view)) ready.set(view, once(readyPictures(its.design(), view, { colors: source.colors })));
      return ready.get(view);
    },
  };
  return its;
}
// The same as an iterable that can be gone through again and again.
function once(all) {
  const made = [];
  return { * [Symbol.iterator]() { for (let i = 0; ; i++) { if (i === made.length) { const { done, value } = all.next(); if (done) return; made.push(value); } yield made[i]; } } };
}
function figureIn(design, view, colors) {
  const figure = design && standingFigure(design, view, { colors });
  if (!figure) return null;
  const { art, parts } = figure, main = mainOf(design, view), left = -Math.floor(art[0].length / 2), top = 1 - art.length, squares = new Map();
  art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== EMPTY) squares.set(at(c + left, r + top), { ch, color: solid(figure.colors[ch]), part: 'body' }); }));
  for (const [kind, list] of Object.entries(parts)) list.forEach((part, i) => { for (const [c, r] of part) Object.assign(squares.get(at(c + left, r + top)), { part: kind, eye: kind === 'eyes' ? i : undefined }); });
  return { ...figure, wide: main[0].length, high: main.length, squares };
}

// ---------- all of it, piece by piece ----------
function* carried(was, found, after, build) {
  const { plays = [] } = after, before = was.source;
  if (!plays.length) return { none: 'same' };
  if (!isAlike(before, after)) return { none: 'different' };
  const is = companion(after, build), views = VIEWS.filter(view => plays.some(play => play.view === view)), done = new Map();
  if (!was.design()) return { none: 'different' };
  yield;
  if (!is.design()) return { none: 'different' };
  yield;
  for (const view of new Set([...(isMade(after, 'side') ? ['front'] : []), ...views])) { done.set(view, doneIn(was, is, view, view === 'side' && isMade(after, view) ? done.get('front') : null)); yield; }
  const changes = views.map(view => done.get(view));
  if (changes.every(one => !one || !one.things.length)) return { none: changes.some(one => !one) ? 'different' : 'same' };

  const shown = colorsNow(was, is), answers = [], left = new Set(changes.flatMap(one => one?.things ?? []));
  let source = after, count = 0;
  for (const play of plays) {
    const change = done.get(play.view);
    if (!change?.things.length) continue;
    const pictures = [];
    for (const { art } of play.pictures) { const { its, isNew } = pictureOf(was, found, play, art, shown); pictures.push(its); if (isNew) yield; }
    const into = intoPlay(was, play, pictures, change, shown), one = { id: play.id, pictures: [], left: into.left };
    for (const thing of into.has) left.delete(thing);
    if (into.goes.some(squares => squares.size)) {
      const got = kept(source, play, into.goes, change, was, is);
      yield;
      if (got.why) into.goes.forEach((squares, i) => { if (squares.size) one.left.push({ i, why: got.why, squares: squares.size }); });
      else { source = got.source; one.pictures = got.pictures; count += got.pictures.reduce((n, { squares }) => n + squares, 0); }
    }
    if (one.pictures.length || one.left.length) answers.push(one);
  }
  return count ? { source, plays: answers, squares: count } : { none: left.size ? 'nowhere' : 'same' };
}
// Whether a view was made by the build step.
const isMade = (source, view) => viewOf(source, view) === null && !source.faces;

// ---------- whether they are one companion ----------
// Whether both are the same kind of body with the same parts: see above. A drawing that got other edges since has its marks somewhere else.
function isAlike(before, after) {
  if (before.kind !== after.kind || before.faces !== after.faces || before.side?.from !== after.side?.from) return false;
  return VIEWS.every(view => {
    const [one, other] = [before, after].map(source => viewOf(source, view));
    if (!one) return true;
    const [a, b] = [[one, before], [other, after]].map(([{ art }, { colors }]) => new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === EMPTY ? [] : [[at(c, r), solid(colors[ch])]])))));
    const way = wayBetween(a, b), left = colOf(way + at(0, 0)), top = rowOf(way + at(0, 0)), right = other.art[0].length - one.art[0].length - left, bottom = other.art.length - one.art.length - top;
    const moved = viewOf(resize(before, view, { left, top, right, bottom }), view);
    return PARTS.every(part => isSamePart(moved[part], other[part], before.colors, after.colors));
  });
}
// (A color is the same when it has the same letter or looks the same. Boxes that were found can be others.)
function isSamePart(one, other, was, is) {
  if (one.how !== other.how) return false;
  if (one.how === 'auto') return true;
  const isColor = value => typeof value === 'string' && value[0] === '@';
  const alike = (a, b) => a === b || (isColor(a) && isColor(b)) || (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => alike(v, b[i]))
    : isObject(a) && isObject(b) ? Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(key => Object.hasOwn(b, key) && (/^(art|artR|sideArt)$/.test(key) ? shapeOf(a[key]) === shapeOf(b[key]) : alike(a[key], b[key]))) : false);
  return alike(one, other);
}
const shapeOf = art => JSON.stringify(art).replace(/[^[\],".]/g, '#');

// The way from one of these to the other, both a Map from a square to its color, with which the fewest squares differ: a square that isn't there counts twice,
// one in another color once. Of several the shortest.
const FAR = 24, WAYS = Array.from({ length: (2 * FAR + 1) ** 2 }, (_, i) => [i % (2 * FAR + 1) - FAR, Math.floor(i / (2 * FAR + 1)) - FAR]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)).map(([c, r]) => r * WIDE + c);
function wayBetween(one, other) {
  const squares = [...one];
  let best = 0, least = Infinity;
  for (const way of WAYS) {
    // (Each square of the other one that none of these lies on isn't there either.)
    let n = 2 * (other.size - one.size);
    for (let i = 0; i < squares.length && n < least; i++) { const there = other.get(squares[i][0] + way); if (there === undefined) n += 4; else if (there !== squares[i][1]) n++; }
    if (n < least) { least = n; best = way; }
    if (!least) break;
  }
  return best;
}

// ---------- what was done to it ----------
// Whether a letter is the same thing in both sources ("names" in engine/made-source.js).
const isSameThing = (ch, was, is) => Object.hasOwn(was.colors, ch) && Object.hasOwn(is.colors, ch) && was.names?.[ch] === is.names?.[ch];

// Whether a view shows limbs of that kind that were added, so nobody can color them square by square: what is new where one was lies on the body.
const isReady = (source, view, kind) => [view, 'front'].some(one => viewOf(source, one)?.[kind]?.how === 'added');

// What was done to a companion as it's seen from a view: { way: from where a square of it was to where that is now, stays, colors, things } or null, so much
// is different.
//   things   what hangs together of it, also at a corner: [{ kind, squares }]. squares: a square as it is counted now -> { from, to, along, isOver }:
//            what it was and what it is, a square of a figure (figureIn) each, or null, the color that what was there has by now, and whether
//            it lies where a ready limb was. kind: "whole", a color that was changed as a whole, "gone", where nothing is any more, or "new"
//   stays(n) whether a square of it as it was is still that one
//   colors   the new colors and the rows they are in, "." where something is gone
// front: the same for the front, where this view was made of that. Then only what has one of its new colors, in that row, counts.
function doneIn(was, is, view, front) {
  const [one, other] = [was, is].map(its => its.figure(view));
  if (!one || !other) return null;
  const colorsOf = figure => new Map([...figure.squares].map(([n, { color }]) => [n, color])), way = wayBetween(colorsOf(one), colorsOf(other)), changes = new Map(), became = new Map();
  const along = ({ ch, color }) => (isSameThing(ch, was.source, is.source) ? solid(is.source.colors[ch]) : color);
  let apart = 0, all = other.squares.size;
  for (const [n, from] of one.squares) {
    const to = other.squares.get(n + way) ?? null;
    if (from.color !== to?.color) changes.set(n + way, { from, to, along: along(from), isOver: !!to && from.part !== to.part && isReady(is.source, view, from.part) });
    if (!to) { apart++; all++; continue; }
    if (!became.has(from.color)) became.set(from.color, new Map());
    const its = became.get(from.color);
    its.set(to.color, (its.get(to.color) ?? 0) + 1);
  }
  for (const [n, to] of other.squares) if (!one.squares.has(n - way)) { apart++; changes.set(n, { from: null, to }); }
  // (One color that all became another one says nothing about which square is which.)
  for (const its of became.values()) { const counts = [...its.values()]; apart += counts.reduce((a, b) => a + b, 0) - Math.max(...counts); }
  if (apart > all * HALF) return null;
  // (Ready limbs stand at the drawing's edge, so they are further out where a tail makes that wider. Nobody did that to them, and they stay where they are.)
  const moved = new Set([...changes.values()].filter(({ from, to }) => !from && isReady(is.source, view, to.part)).map(({ to }) => to.part)), nameOf = (n, { to }) => `${rowOf(n)} ${to?.color ?? EMPTY}`;
  const kindOf = ({ to, along }) => (!to ? 'gone' : along === to.color ? 'whole' : 'new');
  for (const [n, change] of changes) if (moved.has((change.to ?? change.from).part) || (front && !front.colors.has(nameOf(n, change)))) changes.delete(n);
  // Whether a square of it is still that one: not where a ready limb was that stands further out by now.
  const stays = n => { const [from, to] = [one.squares.get(n), other.squares.get(n + way)]; return from?.color === to?.color && (from?.part === to?.part || !isReady(is.source, view, from.part)); };
  return { way, stays, colors: new Set([...changes].map(one => nameOf(...one))), things: together(changes, kindOf) };
}
function together(changes, kindOf) {
  const left = new Map(changes), out = [];
  for (const [first, change] of changes) {
    if (!left.delete(first)) continue;
    const kind = kindOf(change), squares = new Map([[first, change]]);
    for (const [n] of squares) for (const by of AROUND) { const next = left.get(n + by); if (next && kindOf(next) === kind) { left.delete(n + by); squares.set(n + by, next); } }
    out.push({ kind, squares });
  }
  return out;
}

// ---------- a picture ----------
// letter -> { was, is }: the color a letter of the pictures shows in on the companion as it was, and as it is. One that is something else by now, or is
// new, has the one it shows in now, also on the companion as it was.
function colorsNow(was, is) {
  const { source: before } = was, { source: after } = is, bodies = [was, is].map(its => its.design().body), [namedThen, namedNow] = bodies.map(body => ({ ...body.palette, ...limbColors(body) }));
  const follows = followsNow(after, bodies[1]), lookNow = ch => solid(namedNow[follows[ch]] ?? after.colors[ch]), known = new Map();
  // The pictures as somebody would have seen them on the companion as it was: with its colors, and going along with what they went along with.
  const colors = Object.fromEntries(Object.keys(after.colors).map(ch => [ch, isSameThing(ch, before, after) ? before.colors[ch] : lookNow(ch)]));
  const goals = Object.entries({ ...after.follows, ...Object.fromEntries(Object.entries(before.follows ?? {}).filter(([ch]) => isSameThing(ch, before, after))) }).filter(([ch, to]) => Object.hasOwn(colors, ch) && (LIMBS.includes(to) || isSameThing(to, before, after)));
  const followed = followsNow({ colors, follows: Object.fromEntries(goals), front: before.front }, bodies[0]);
  return ch => { if (!known.has(ch)) known.set(ch, { was: solid(namedThen[followed[ch]] ?? colors[ch]), is: lookNow(ch) }); return known.get(ch); };
}

// Where the squares of the companion as it was are in a picture of an animation, and whether that was worked out now: { its, isNew }. its: null when nobody
// can say, else { left, top: the picture's first square, shows: its squares -> the color each had, ways: [{ goes: a square of the companion -> the one in
// the picture, of: those of the picture that are some square of the companion -> the part that's of }] }, more than one where nobody can say which of some rows is gone.
const LAID = 'my-000000000000';
function pictureOf(was, found, { as, view }, art, shown) {
  const isFlying = as === 'fly' && was.source.kind === 'floats', letters = new Map(), letterOf = color => { if (!letters.has(color)) letters.set(color, PAINT_LETTERS[letters.size]); return letters.get(color); };
  const seen = art.map(row => [...row].map(ch => (ch === EMPTY ? EMPTY : letterOf(shown(ch).was))).join('')), key = [view, isFlying, ...seen, ...letters.keys()].join(' ');
  if (found.has(key)) return { its: found.get(key), isNew: false };
  found.set(key, laidIn(was, isFlying, view, seen, Object.fromEntries([...letters].map(([color, ch]) => [ch, color]))));
  return { its: found.get(key), isNew: true };
}
function laidIn(was, isFlying, view, seen, colors) {
  const figure = was.figure(view);
  if (!figure) return null;
  // (One that rests is laid in all the same: for another moment, and as wide in odd or even as it takes.)
  const { left, top, fits } = placeOfPicture(isFlying, seen, figure), art = seen[0].length % 2 === figure.wide % 2 ? seen : seen.map(row => row + EMPTY), one = { art, ms: 100 };
  const { design, left: refused } = layPlays(was.design(), [{ id: LAID, name: 'One', view, ...(fits ? { as: 'fly', pictures: [one, one] } : { as: 'idle', times: 1, pictures: [one] }) }], { colors });
  if (refused.length) return null;
  const [{ corner, w, ways }] = whichSquares(design, () => was.ready(view)), lowest = corner[1] - top, numberOf = ({ c, r }) => at(c, r - lowest), inPicture = i => at(left + i % w, top + Math.floor(i / w));
  const shows = new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === EMPTY ? [] : [[inPicture(r * w + c), colors[ch]]]))));
  return { left, top, shows, ways: ways.map(from => {
    const goes = new Map(), of = new Map(), far = (n, m) => Math.hypot(colOf(n) - colOf(m), rowOf(n) - rowOf(m));
    from.forEach((all, i) => {
      if (!all?.length) return;
      const n = inPicture(i);
      of.set(n, figure.squares.get(numberOf(all[0]))?.part);
      // (Where it can be one of several it's the nearest.)
      const [its] = all.map(numberOf).filter(m => !goes.has(m) || far(m, n) < far(m, goes.get(m))).sort((a, b) => far(a, n) - far(b, n));
      if (its !== undefined) goes.set(its, n);
    });
    return { goes, of };
  }) };
}

// ---------- what goes into an animation ----------
// change: what was done, as seen from its view. pictures: where the squares are in each (pictureOf). Gives { goes: for each picture a Map from a square of it, counted on the
// companion as it was, to what comes there (the `to` of a change), left: as in the answer, has: the things that it has already }.
function intoPlay(was, play, pictures, change, shown) {
  const { things } = change, figure = was.figure(play.view), has = new Set(), goes = pictures.map(() => new Map()), left = [];
  const looks = pictures.map((its, i) => its && lookedAt(its, play.pictures[i].art, change, figure, shown));
  for (const thing of things) {
    const all = looks.map(look => look?.get(thing));
    if (all.some(one => one?.has)) { has.add(thing); continue; }
    all.forEach((one, i) => {
      if (!one) { left.push({ i, why: 'unsure', squares: thing.squares.size }); return; }
      for (const [n, to] of one.goes) goes[i].set(n, to);
      for (const [why, squares] of Object.entries(one.left)) if (squares) left.push({ i, why, squares });
      if (one.isDone) has.add(thing);
    });
  }
  return { goes, left: summed(left), has };
}
function summed(left) {
  const all = new Map();
  for (const { i, why, squares } of left) { const key = `${i} ${why}`, one = all.get(key); if (one) one.squares += squares; else all.set(key, { i, why, squares }); }
  return [...all.values()].sort((a, b) => a.i - b.i);
}

// One picture: thing -> { has: whether it's there already, isDone: whether all that can be seen of it is, goes: a Map as above, left: { unsure, theirs } }.
function lookedAt({ left, top, shows, ways }, art, change, figure, shown) {
  const { things, way } = change;
  const now = new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === EMPTY ? [] : [[at(left + c, top + r), shown(ch).is]])))), out = new Map();
  // (Where nobody can say which of some rows is gone: the way with most of what was done.)
  const all = things.flatMap(({ squares }) => [...squares.keys()].map(n => n - way)), seen = ways.map(one => all.filter(n => one.goes.has(n)).length), its = ways[seen.indexOf(Math.max(...seen))], taken = new Set();
  for (const thing of things) {
    const states = new Map(), places = placesOf(thing, change, figure, its);
    for (const [n, { from, to, along, isOver }] of thing.squares) {
      const there = places.get(n), old = from?.color, wants = to?.color, [then, is] = [shows, now].map(colors => colors.get(there));
      const state = there === undefined ? 'unsure' : there === HIDDEN ? 'hidden' : then === wants && is === wants ? 'has' : is === wants ? 'done' : (then === old && (is === old || is === along)) || (isOver && then === is) ? 'goes' : 'theirs';
      if (state === 'has') taken.add(there);
      states.set(n, state);
    }
    // (Beside nothing in that picture: what it touches on the companion is somewhere else.)
    const goes = [...states].filter(([, state]) => state === 'goes').map(([n]) => places.get(n)), isOn = n => AROUND.some(by => now.has(n + by));
    if (thing.kind === 'new' && goes.length && ![...places.values()].some(isOn)) for (const [n, state] of states) if (state === 'goes') states.set(n, 'unsure');
    out.set(thing, { states, places });
  }
  for (const [thing, { states, places }] of out) {
    const count = what => [...states.values()].filter(state => state === what).length, n = states.size - count('hidden'), good = count('goes') + count('done') + count('has');
    const one = { has: n > 0 && (count('has') >= n * HALF || (thing.kind === 'new' && isNearBy(thing, places, n))), isDone: n > 0 && count('done') + count('has') === n, goes: new Map(), left: { unsure: 0, theirs: 0 } };
    if (n && good < n * HALF) one.left[count('theirs') >= count('unsure') ? 'theirs' : 'unsure'] = n - count('done') - count('has');
    else {
      const eyes = new Map();                                  // an eye -> why it can't go in
      for (const [m, state] of states) { const { to } = thing.squares.get(m); if (to?.eye !== undefined && /unsure|theirs/.test(state)) eyes.set(to.eye, state); }
      for (const [m, state] of states) {
        const { to } = thing.squares.get(m), why = state === 'goes' ? eyes.get(to?.eye) : state;
        if (state === 'goes' && !why) one.goes.set(places.get(m), to); else if (why === 'unsure' || why === 'theirs') one.left[why]++;
      }
    }
    out.set(thing, one);
  }
  return out;

  // Whether at least half of it is somewhere near, in its colors, and nothing else of the companion or of what was done.
  function isNearBy({ squares }, places, n) {
    const its = [...squares].flatMap(([m, { to }]) => (Number.isInteger(places.get(m)) ? [[places.get(m), to.color]] : []));
    for (let r = -NEAR; r <= NEAR; r++) for (let c = -NEAR; c <= NEAR; c++) {
      const found = its.filter(([m, color]) => { const there = m + r * WIDE + c; return shows.get(there) === color && now.get(there) === color && !isTaken(there); }).length;
      if (found && found >= n * HALF) return true;
    }
    return false;
  }
  function isTaken(n) { return its.of.has(n) || taken.has(n); }
}

// Where the squares of a thing are in a picture: square -> the one there, HIDDEN (something of the companion lies over it, or its row is gone), or undefined.
const HIDDEN = 'hidden', REACH = 3;                            // (REACH: how far away the squares are that say where one of them went, when those beside it can't)
function placesOf({ squares }, { way, stays }, figure, { goes, of }) {
  const out = new Map(), isHere = n => figure.squares.has(n), partOf = n => figure.squares.get(n).part;
  // The ways that squares went which are so far from some, of a part: a Set.
  const waysAt = (some, far, part) => { const all = new Set(); for (const n of some) for (let r = -far; r <= far; r++) for (let c = -far; c <= far; c++) { const m = n + r * WIDE + c; if (isHere(m) && goes.has(m) && stays(m) && (!part || partOf(m) === part)) all.add(goes.get(m) - m); } return all; };
  const nearest = (some, part) => { for (let far = 1; far <= REACH; far++) { const ways = waysAt(some, far, part); if (ways.size) return ways; } return new Set(); };
  // (over: what lies over a ready limb does so in the pictures too.)
  const place = (n, ways, over) => { const all = [...ways].map(by => n + by), free = all.filter(m => !of.has(m) || goes.get(n) === m || (over && of.get(m) === over)); return !all.length ? undefined : !free.length ? HIDDEN : all.length === 1 ? all[0] : undefined; };
  // Whether the row of a square was left out (a companion that lands is lower by one): most of what else is in it, of that part, isn't there either.
  const isRowGone = n => { let all = 0, there = 0; for (const [m, { part }] of figure.squares) if (rowOf(m) === rowOf(n) && part === partOf(n) && !squares.has(m + way)) { all++; if (goes.has(m)) there++; } return there < all * HALF; };
  // What was there: where it went, or, when it isn't in the picture, where it would be by those around it.
  const fresh = new Set();
  for (const [m, { from, isOver }] of squares) { const n = m - way; if (from && !isOver) out.set(m, goes.get(n) ?? (isRowGone(n) ? HIDDEN : place(n, nearest([n], from.part)))); else fresh.add(n); }
  // What is new beside it, a piece of one part at a time.
  for (const first of fresh) {
    const part = squares.get(first + way).to.part, piece = new Set([first]);
    for (const n of piece) for (const by of AROUND) if (fresh.has(n + by) && squares.get(n + by + way).to.part === part) piece.add(n + by);
    const own = [...piece].some(n => AROUND.some(by => isHere(n + by) && stays(n + by) && partOf(n + by) === part)) ? part : undefined, ways = nearest(piece, own);
    for (const n of piece) {
      fresh.delete(n);
      const { from, isOver } = squares.get(n + way);
      out.set(n + way, place(n, ways.size === 1 ? ways : nearest([n], own), isOver && from.part));
    }
  }
  return out;
}

// ---------- the animation with it ----------
// The source with all of that in this animation, { source, pictures }, or { why }. goes: as above.
function kept(source, play, goes, { way }, was, is) {
  const figure = is.figure(play.view), frame = frameFor(play, goes, way, was.figure(play.view), figure, was.source.kind === 'floats');
  if (!frame) return { why: 'size' };
  const { w, h, dc, dr, isAnother } = frame, letterOf = lettersFor(source, play, figure, is);
  const pictures = play.pictures.map((one, i) => {
    if (!isAnother && !goes[i].size) return one;
    const cells = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => one.art[r - dr]?.[c - dc] ?? EMPTY));
    for (const [n, to] of goes[i]) { const [c, r] = frame.cell(n); cells[r][c] = to ? letterOf(to.ch) : EMPTY; }
    const { head } = one, clamp = (v, most) => Math.min(most, Math.max(0, v));
    return { ...one, art: cells.map(row => row.join('')), ...(head && { head: { cols: head.cols.map(c => clamp(c + dc, w - 1)), top: clamp(head.top + dr, h - 1) } }) };
  });
  if (letterOf.isFull) return { why: 'colors' };
  const got = keepPlay(source, { play: { ...play, pictures }, colors: letterOf.colors, follows: letterOf.follows });
  if (got.problem) return { why: 'colors' };
  // (What is as before stays the same object.)
  const all = got.source.plays.map(one => (one.id === play.id ? { ...one, pictures: one.pictures.map((its, i) => (!isAnother && !goes[i].size ? play.pictures[i] : its)) } : one)), { pictures: now } = all.find(({ id }) => id === play.id);
  return { source: { ...got.source, plays: all }, pictures: goes.flatMap((squares, i) => (squares.size ? [{ i, art: now[i].art, squares: squares.size }] : [])) };
}

// How large the pictures are then: { w, h, dc, dr: how many columns and rows there are more at the left and on top, isAnother: whether that is
// anything else than before, cell(n): the column and the row of a square }, or null when that can't be.
function frameFor({ as, pictures }, goes, way, was, is, floats) {
  const [{ art }] = pictures, wide = art[0].length, high = art.length, { left, top, fits } = placeOfPicture(as === 'fly' && floats, art, was), [by, down] = [colOf(way + at(0, 0)), rowOf(way + at(0, 0))];
  const erased = goes.map(squares => new Set([...squares].filter(([, to]) => !to).map(([n]) => n))), cols = [], rows = [];
  pictures.forEach(({ art }, i) => {
    art.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] !== EMPTY && !erased[i].has(at(left + c, top + r))) { cols.push(left + c + by); rows.push(top + r + down); } });
    for (const [n, to] of goes[i]) if (to) { cols.push(colOf(n) + by); rows.push(rowOf(n) + down); }
  });
  const minOf = list => list.reduce((a, b) => Math.min(a, b), Infinity), maxOf = list => list.reduce((a, b) => Math.max(a, b), -Infinity), [c0, c1, r0, r1] = [minOf(cols), maxOf(cols), minOf(rows), maxOf(rows)];
  const frame = (w, first, h, last) => {
    const x = first, y = last - h + 1, dc = left + by - x, dr = top + down - y;
    return w > LARGEST || h > LARGEST || c0 < x || c1 >= x + w || r0 < y || r1 > last ? null : { w, h, dc, dr, isAnother: w !== wide || h !== high || dc !== 0 || dr !== 0, cell: n => [colOf(n) + by - x, rowOf(n) + down - y] };
  };
  if (fits) return frame(is.wide, -Math.floor(is.wide / 2), is.high, -is.under);
  // As wide in odd or even as its drawing is now, and around all that was there or, when that is too much, around all there is to see.
  const around = (from, to, first) => { let w = 2 + is.wide % 2; while (-Math.floor(w / 2) > from || w - 1 - Math.floor(w / 2) < to) w += 2; return frame(w, -Math.floor(w / 2), 1 - first, 0); };
  return around(Math.min(c0, left + by), Math.max(c1, left + by + wide - 1), Math.min(r0, top + down)) ?? around(c0, c1, r0);
}
// Where the first square of a picture lies on a companion, and whether it's drawn in the place of its drawing (flying): { left, top, fits }.
function placeOfPicture(isFlying, art, { wide, high, under }) {
  const w = art[0].length, fits = isFlying && w === wide && art.length === high;
  return { left: -Math.floor((fits ? w : w + (w + wide) % 2) / 2), top: 1 - art.length - (fits ? under : 0), fits };
}

// The letter in an animation for one of the companion as it stands: the same thing in the same color, and going along with the same. The function has what
// keepPlay is given with that, and isFull, whether a letter was missing.
function lettersFor(source, { id, pictures }, figure, is) {
  const { colors: here, follows: were = {} } = source, its = new Set(pictures.flatMap(({ art }) => art).join('').replaceAll(EMPTY, '')), known = new Map(), goalOf = goal => (Object.hasOwn(here, goal) || LIMBS.includes(goal) ? goal : undefined);
  const letterOf = ch => {
    if (known.has(ch)) return known.get(ch);
    const color = solid(figure.colors[ch]), goal = goalOf(figure.follows[ch]), { colors, follows } = letterOf, isIt = one => solid(colors[one]) === color && goalOf(follows[one]) === goal;
    const free = () => { const { later } = playToOpen(source, is.design(), id), all = [...PAINT_LETTERS].filter(one => !its.has(one)), fresh = all.filter(one => !Object.hasOwn(here, one)); return fresh.find(one => !later.includes(one)) ?? fresh[0] ?? all[0]; };
    const letter = [ch, ...its].find(one => its.has(one) && isIt(one)) ?? (its.has(ch) ? free() : ch);
    if (letter === undefined) letterOf.isFull = true;
    else if (!its.has(letter)) { its.add(letter); colors[letter] = color; if (goal) follows[letter] = goal; else delete follows[letter]; }
    known.set(ch, letter ?? EMPTY);
    return known.get(ch);
  };
  return Object.assign(letterOf, { colors: { ...here }, follows: { ...were }, isFull: false });
}
