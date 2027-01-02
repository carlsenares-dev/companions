// What somebody colors on their companion once it has animations, carried into the pictures of those: a nose they gave it is missing in each of
// them, and they'd have to color it there again and again. Nothing here asks or shows anything.
//
//   const carry = openCarry(before, { build });
//   carry.look(after, ms, begun)
//
//   before, after    the companion as it was and as it is now, two sources (source.js). after has the animations. Nothing in either is changed
//   build            the build step for them (plans/free.js), handed in as nothing here says how a companion is built
//   ms               how long to look, at most, but for the piece that is going on then: it's all done in pieces of a few ms. (A build is one.)
//   begun(id)        for an animation that was begun, or begun anew, since `before`: the source of the step that did it, so the companion it was begun
//                    on. That can be `after`. undefined for any other. It's asked at the first look at an `after`, and that answer holds for all
//                    later ones at the same
//
// look gives undefined while there is more to do: ask again with the same `after`. Another one begins anew, and nothing of the one before stays.
// What takes longest is where each square of the companion went in each picture. That is found once and kept, also for the next `after`, so ask
// the same carry for as long as `before` is the same. It can be left at any time. In the end it's one of these, and the same object each time:
//
//   { none }                 there is nothing to carry. "same": nothing was done to the companion that its animations don't have by now, or
//                            it has none. "nowhere": something was, and it has a sure place in none of the pictures. "different": so much is
//                            different from `before` that nobody can say which square is which
//   { source, plays, squares }     source: `after` with all of it in, as one step, just as cleanSource gives it back. plays: the animations
//                            that something goes into or would have, [{ id, pictures: [{ i, art, squares }], left: [{ i, why, squares }] }].
//                            i: the picture's number. art: its rows in the letters of `source`, all of those with something new in them.
//                            squares: how many. left: what doesn't go in, once for each reason in a picture:
//                              unsure   nobody can say where in that picture it goes, or on which companion the animation was begun
//                              theirs   somebody colored that place differently there
//                              colors   there is no letter left for one of its colors
//                              size     the picture would be larger than one may be, or, flying, than the companion's drawing, or there is no room left
//                                       for it: the animation would play no more
//
// Each animation is held against the companion it was begun on: the one begun names, or else `before`, if that has the animation. What was done since
// is what it lacks. One that neither has, or that was begun on another kind of body, is held against `before` and stays as it is: what it lacks is
// "unsure".
//
// What was done to it is seen on what is built: it as it stands (engine/standing.js) before and after, from each view its animations have, square by
// square in the colors one sees, counted from its middle and the ground. So it doesn't matter how it was done, nor in which view of the source:
// most drawings have no side of their own, and walks are only seen from there. Another kind of body, another side (drawn or not), and ready or
// marked eyes, legs, arms or hanging parts that are somewhere else or shaped in another way are "different". Their colors aren't, nor are parts found
// by themselves. On a side the build step made from the front other squares can change with a stroke, so there only what has a color of the stroke in
// front is carried, and the body stays as wide as it is in the pictures, its eyes where they are. What was colored beside an eye stays beside it.
//
// What hangs together of all that is one thing: a nose, a horn, a stripe. For each thing and each picture:
//   - A square of a picture is changed only if it's that same square of the companion as it was, in the color it had. What somebody did there stays
//     ("theirs"). What can't be seen in a picture (an arm lies over it, its row is gone) isn't missing there either: nothing is said of it.
//   - It goes in when at least half of what can be seen of it has a place there, else none of it ("unsure"). The squares of an eye go in all or not
//     at all: an eye with one of them missing isn't found any more, and stares.
//   - An animation has a thing already when at least half of what can be seen of it is there in the new colors in one of its pictures, also up to NEAR
//     squares further on. Then it goes into none of them: somebody has moved it, or erased it in one of them on purpose. So nothing is carried twice,
//     and what was carried in part stays as it is. A color changed as a whole goes along in the pictures by itself (changeColor), and says nothing here.
//
// Which square is which: engine/play-paint.js knows it for each colored square of a picture, laid by itself into the companion as it was, picked
// or not. A picture that is nearly a ready one says by that what somebody colored in it, also in a color of the companion: that is never changed.
// And a row of its body of which most isn't in a picture is gone there. What is new beside it (a horn, a tail) goes where the squares went that it
// touches, those of the same part first, if they all went the same way, and nowhere when it wouldn't touch there what it touches on the companion.
// In a picture somebody turned over, or drew anew as something else, nobody can say it, so it stays as it is ("unsure").
//
// Ready arms and legs stand at the edge of its drawing, so a tail or a wider body moves them further out by itself, and what is colored under the body
// moves the legs down. They go there in the pictures too, with whatever has moved them, unless something is in their way or they lie over the body: then
// they stay, and what is new lies over them.
//
// When something is carried into an animation, all its pictures get the same rows and columns at the same edges, as many as it takes for the
// companion to stand where it stood and for all that is new to have room. Its feet are as high as they were in each picture. To the side it goes as far
// as the squares of the companion it was begun on did since, wherever it stands: what somebody shifted by hand stays shifted by as much. Only when each
// of its pictures has gone that far already, held against the same one then, somebody has put them there by hand, and it stays.
//
// Pure: nothing from the browser.

import { limbColors } from '../engine/arms.js';
import { readyPictures } from '../engine/beginnings.js';
import { mainOf } from '../engine/at-rest.js';
import { layPlays } from '../engine/lay-plays.js';
import { LARGEST, PAINT_LETTERS, PARTS, isObject, same } from '../engine/made-source.js';
import { LIMBS } from '../engine/own-file.js';
import { whichSquares } from '../engine/play-paint.js';
import { standingFigure } from '../engine/standing.js';
import { restingOn } from './plans/plays.js';
import { followsNow, keepPlay, playToOpen, resize, viewOf } from './source.js';

const EMPTY = '.', HALF = 0.5, NEAR = 3;                       // (NEAR: how far somebody can have moved a thing in a picture, for it to be that one)
const VIEWS = ['front', 'side'], ROOMY = 32;                   // (ROOMY: so many colors leave a letter for each that a build adds)

// Squares are counted from the middle column and from the ground up (the lowest square of the companion is in row 0, what is over it below 0), each as
// one number. A way from one to another is the difference of the two.
const WIDE = 1024, MIDDLE = 512, at = (c, r) => (r + MIDDLE) * WIDE + c + MIDDLE, colOf = n => n % WIDE - MIDDLE, rowOf = n => Math.floor(n / WIDE) - MIDDLE;
const AROUND = [-1, 1, -WIDE, WIDE, -WIDE - 1, 1 - WIDE, WIDE - 1, WIDE + 1], BESIDE = AROUND.slice(0, 4);
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const solid = color => color.slice(0, 7).toLowerCase();

export function openCarry(before, { build }) {
  const known = new Map();                                     // a source -> its companion, for all that animations are held against, and the one now
  const companionOf = source => { if (!known.has(source)) known.set(source, companion(source, build)); return known.get(source); };
  let now = null;                                              // { after, work, answer }
  return {
    look(after, ms = Infinity, begun = () => undefined) {
      if (now?.after !== after) {
        const isThen = new Set(before.plays?.map(({ id }) => id)), froms = new Map((after.plays ?? []).map(({ id }) => [id, begun(id) ?? (isThen.has(id) ? before : null)]));
        const needed = new Set([before, after, ...froms.values()]);
        for (const source of known.keys()) if (!needed.has(source)) known.delete(source);
        now = { after, work: carried(companionOf, before, after, froms, build), answer: undefined };
      }
      const until = performance.now() + ms;
      while (!now.answer) {
        let step;
        try { step = now.work.next(); } catch (error) { now = null; throw error; }   // (A build that fails: the next look begins again.)
        if (step.done) now.answer = step.value;
        else if (performance.now() >= until) return undefined;
      }
      return now.answer;
    },
  };
}

// A source and what is built of it, each worked out when it's asked for first.
//   design()       without animations and skins, or null
//   ready(view)    the pictures of the ready animations it can begin with (engine/beginnings.js), each made once
//   figure(view)   as it stands, or null: { art, colors, follows, under, wide: how wide its main drawing is, high, squares: number -> { color, ch,
//                  part, which: which of those }, rows: row -> the numbers in it, drawn(n): the color of its main drawing there, whatever lies over it }
//   found          a picture as it was seen on it -> where its squares come from (pictureOf)
function companion(source, build) {
  const figures = new Map(), ready = new Map();
  let design;
  const its = {
    source, found: new Map(),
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
  // (With nearly all letters in use a color that has none shows in the nearest there. This one has room for each.)
  const real = Object.keys(colors).length > ROOMY ? standingFigure(design, view, { colors: {} }) : figure;
  const { art, parts } = figure, main = mainOf(design, view), left = -Math.floor(art[0].length / 2), top = 1 - art.length, squares = new Map();
  art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== EMPTY) squares.set(at(c + left, r + top), { ch, color: solid(real.colors[real.art[r][c]]), part: 'body' }); }));
  for (const [kind, list] of Object.entries(parts)) list.forEach((part, i) => { for (const [c, r] of part) Object.assign(squares.get(at(c + left, r + top)), { part: kind, which: i }); });
  const rows = new Map();
  for (const n of squares.keys()) { const r = rowOf(n); if (!rows.has(r)) rows.set(r, []); rows.get(r).push(n); }
  const named = { ...design.body.palette, ...limbColors(design.body) };
  const drawn = n => {
    const ch = main[rowOf(n) + main.length - 1 + figure.under]?.[colOf(n) + Math.floor(main[0].length / 2)] ?? EMPTY;
    return ch === EMPTY ? undefined : solid(named[ch] ?? '');
  };
  return { ...figure, wide: main[0].length, high: main.length, squares, rows, drawn };
}

// ---------- all of it, piece by piece ----------
// froms: an animation's id -> the source it's held against, or null.
function* carried(companionOf, before, after, froms, build) {
  const { plays = [] } = after;
  if (!plays.length) return { none: 'same' };
  if (!isAlike(before, after)) return { none: 'different' };
  const was = companionOf(before), is = companionOf(after), views = VIEWS.filter(view => plays.some(play => play.view === view));
  if (!was.design()) return { none: 'different' };
  yield;
  if (!is.design()) return { none: 'different' };
  yield;
  // The companion of a source, or null when that is another kind of one. And what was done since one, as seen from a view. Each is worked out once.
  const alike = new Map([[before, was], [after, is]]), dones = new Map();
  function* alikeOf(source) {
    if (!alike.has(source)) { const its = isAlike(source, after) ? companionOf(source) : null; alike.set(source, its?.design() ? its : null); yield; }
    return alike.get(source);
  }
  function* doneSince(its, view) {
    if (!dones.has(its)) dones.set(its, { shown: colorsNow(its, is) });
    const all = dones.get(its), front = view === 'side' && isMade(after, view) ? yield* doneSince(its, 'front') : null;
    if (all[view] === undefined) { all[view] = doneIn(its, is, view, front); yield; }
    return all[view];
  }
  const isNothing = change => !change?.things.length, changes = [], those = [];
  for (const view of views) changes.push(yield* doneSince(was, view));
  const none = changes.includes(null) ? 'different' : 'same';
  if (none === 'different' && changes.every(isNothing)) return { none };
  for (const play of plays) {
    const from = froms.get(play.id), its = from && (yield* alikeOf(from)), change = its && (yield* doneSince(its, play.view));
    those.push(change ? { play, was: its, change, isSure: true } : { play, was, change: yield* doneSince(was, play.view), isSure: false });
  }
  if (those.every(({ change }) => isNothing(change))) return { none };

  const answers = [], left = new Set(those.flatMap(({ change }) => change?.things ?? []));
  let source = after, count = 0;
  for (const { play, was, change, isSure } of those) {
    if (isNothing(change)) continue;
    const looks = [], figure = was.figure(play.view), { shown } = dones.get(was);
    for (const { art } of play.pictures) {
      const { its, isNew } = pictureOf(was, play, art, shown);
      if (isNew) yield;
      looks.push(its && lookedAt(its, art, change, figure, shown));
      yield;
    }
    const into = intoPlay(change.things, looks), one = { id: play.id, pictures: [], left: into.left };
    for (const thing of into.has) left.delete(thing);
    if (into.goes.some(squares => squares.size)) {
      const got = isSure ? kept(source, play, into, change, was, is) : { why: 'unsure' };
      yield;
      if (got.why) one.left = summed([...one.left, ...into.goes.flatMap((squares, i) => (squares.size ? [{ i, why: got.why, squares: squares.size }] : []))]);
      else { source = got.source; one.pictures = got.pictures; count += got.pictures.reduce((n, { squares }) => n + squares, 0); }
    }
    if (one.pictures.length || one.left.length) answers.push(one);
  }
  // (Larger pictures take more room. One that played and would rest for that stays as it was, and when another one would, the last of those that got larger.)
  const into = answers.filter(one => one.pictures.length), rested = into.length ? yield* restsIn(after, build) : [];
  while (into.length) {
    const rests = (yield* restsIn(source, build)).filter(id => !rested.includes(id));
    if (!rests.length) break;
    const [one] = into.splice(into.findLastIndex(({ id }) => rests.includes(id)), 1);
    const its = plays.find(({ id }) => id === one.id), rowsOf = ({ pictures }) => pictures.map(({ art }) => art), put = keepPlay(source, { play: its, colors: after.colors, follows: after.follows }).source;
    source = { ...put, plays: put.plays.map(play => (play.id === its.id && same(rowsOf(play), rowsOf(its)) ? its : play)) };   // (as before, so the same object)
    one.left = summed([...one.left, ...one.pictures.map(({ i, squares }) => ({ i, why: 'size', squares }))]);
    count -= one.pictures.reduce((n, { squares }) => n + squares, 0);
    one.pictures = [];
  }
  return count ? { source, plays: answers, squares: count } : { none: left.size ? 'nowhere' : 'same' };
}
// Which of its animations can't play: their ids. (Laid in as the build step does it, only one by one: all of them at once can take too long.)
function* restsIn(source, build) {
  const { plays, ...rest } = source, { design } = build(rest, { name: 'Unnamed' });
  yield;
  return (yield* restingOn(design, source)).map(({ id }) => id);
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
    const way = wayBetween(...[[one, before], [other, after]].map(([{ art }, { colors }]) => squaresIn(art, 0, 0, ch => solid(colors[ch])))), left = colOf(way + at(0, 0)), top = rowOf(way + at(0, 0));
    const right = other.art[0].length - one.art[0].length - left, bottom = other.art.length - one.art.length - top;
    const moved = viewOf(resize(before, view, { left, top, right, bottom }), view);
    return PARTS.every(part => isSamePart(moved[part], other[part]));
  });
}
// (It can have other colors. Boxes that were found can be others, or none: legs and hanging parts are looked for once it had another kind of body
// in between, also where nobody had asked for them.)
function isSamePart(one, other) {
  const isFound = ({ how }) => how === 'auto' || how === 'none';
  if (isFound(one) && isFound(other)) return true;
  if (one.how !== other.how) return false;
  const isColor = value => typeof value === 'string' && /^[@#]/.test(value), isArt = key => /^(art|artR|sideArt)$/.test(key);
  const alike = (a, b) => {
    if (a === b || (isColor(a) && isColor(b))) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => alike(v, b[i]));
    if (!isObject(a) || !isObject(b) || Object.keys(a).length !== Object.keys(b).length) return false;
    return Object.keys(a).every(key => Object.hasOwn(b, key) && (isArt(key) ? shapeOf(a[key]) === shapeOf(b[key]) : alike(a[key], b[key])));
  };
  return alike(one, other);
}
// The squares of a drawing whose first one lies there -> what `of` says of their letters.
const squaresIn = (art, left, top, of) => new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === EMPTY ? [] : [[at(left + c, top + r), of(ch)]]))));
const shapeOf = art => JSON.stringify(art).replace(/[^[\],".]/g, '#');

// The way from one of these to the other, both a Map from a square to its color, with which the fewest squares differ: a square that isn't there counts twice,
// one in another color once. Of several the shortest.
const FAR = 24, WAYS = range(-FAR, FAR).flatMap(r => range(-FAR, FAR).map(c => [c, r])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)).map(([c, r]) => r * WIDE + c);
function wayBetween(one, other) {
  const squares = [...one];
  let best = 0, least = Infinity;
  for (const way of WAYS) {
    // (Each square of the other one that none of these lies on isn't there either.)
    let n = 2 * (other.size - one.size);
    for (let i = 0; i < squares.length && n < least; i++) {
      const there = other.get(squares[i][0] + way);
      if (there === undefined) n += 4; else if (there !== squares[i][1]) n++;
    }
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

// What is drawn of a companion as it's seen from a view, without its ready arms and legs: those stand at its edges, and say nothing about where the rest of
// it is by now. (The build step puts a part of some legs into the body: they are what is under the drawing's last row.)
function bodyOf({ source, figure }, view) {
  const one = figure(view), rows = (viewOf(source, view) ?? source.front).art.flatMap((row, r) => (/[^.]/.test(row) ? [r] : [])), last = rows.at(-1) - rows[0] + 1 - one.high - one.under;
  return [...one.squares].filter(([n, { part }]) => !(part === 'arms' && isReady(source, view, part)) && !(rowOf(n) > last && isReady(source, view, 'legs')));
}
// What was done to a companion as it's seen from a view: { way: from where a square of it was to where that is now, stays, isChanged, colors, on,
// things, limbs } or null, so much is different.
//   things   what hangs together of it, also at a corner: [{ kind, squares, touches }].
//            kind: "whole", a color that was changed as a whole, "gone", where nothing is any more, or "new".
//            squares: a square as it is counted now -> { from, to, along, isOver }: what it was and what it is, a square of a figure (figureIn) each,
//            or null, the color that what was there has by now, and whether it lies where a ready limb was.
//            touches: where it touches the companion, [a square of it, the step to the one beside that]: at an edge, or else at a corner
//   stays(n) whether a square of it as it was is still that one. isChanged(n): whether one, as it is counted now, isn't as it was
//   colors   the new colors and the rows they are in, "." where something is gone. on: those of them that came to a square it had already
//   limbs    the ready ones that stand further out by now (movedOut)
// front: the same for the front, where this view was made of that. Then only what has one of its new colors, in that row, counts.
function doneIn(was, is, view, front) {
  const [one, other] = [was, is].map(its => its.figure(view));
  if (!one || !other) return null;
  const colorsOf = its => new Map(bodyOf(its, view).map(([n, { color }]) => [n, color])), way = wayBetween(colorsOf(was), colorsOf(is));
  const changes = new Map(), became = new Map();                // (became: a color -> what its squares have now -> how many of them)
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
  // (Ready limbs stand at the drawing's edge, so they are further out where a tail makes that wider. Nobody did that to them, nor to what they lay
  // over: see movedOut.)
  const placesIn = ({ squares }, kind, by) => [...squares].flatMap(([n, { part }]) => (part === kind ? [n + by] : [])).sort().join();
  const ready = PARTS.filter(kind => isReady(is.source, view, kind)), moved = ready.filter(kind => placesIn(one, kind, way) !== placesIn(other, kind, 0));
  const isMoved = (n, { from, to, along }) => (moved.includes(to?.part) && along !== to.color) || (moved.includes(from?.part) && (!to || one.drawn(n - way) === to.color));
  const nameOf = (n, { to }) => `${rowOf(n)} ${to?.color ?? EMPTY}`, kindOf = ({ to, along }) => (!to ? 'gone' : along === to.color ? 'whole' : 'new');
  // (What is new under one of them counts as if that weren't there: a tail is whole, also where an arm lies over it.)
  for (const [n, change] of changes) {
    const under = moved.includes(change.to?.part) ? other.drawn(n) : undefined;
    const shows = under && under !== one.drawn(n - way) && [...other.squares.values()].find(({ part, color }) => part === 'body' && color === under);
    if (shows) changes.set(n, { ...change, to: shows, isOver: moved.includes(change.from?.part) });
  }
  if (front) for (const [n, change] of besideEyes(one, other, way, along, (n, to) => front.on.has(nameOf(n, { to })))) if (change) changes.set(n, change); else changes.delete(n);
  for (const [n, change] of changes) if (isMoved(n, change) || (front && !front.colors.has(nameOf(n, change)))) changes.delete(n);
  // Whether a square of it is still that one: not where a ready limb was that stands further out by now.
  const stays = n => { const [from, to] = [one.squares.get(n), other.squares.get(n + way)]; return from?.color === to?.color && (from?.part === to?.part || !isReady(is.source, view, from.part)); };
  const found = together(changes, kindOf, other.squares), things = front ? found.map(thing => closer(thing, one, way, ready)) : found;
  const colors = new Set([...changes].map(one => nameOf(...one))), on = new Set([...changes].filter(([, { from, to }]) => from?.part === 'body' && to).map(one => nameOf(...one)));
  return { way, stays, isChanged: n => changes.has(n), colors, on, things, limbs: movedOut(one, other, way, things, moved) };
}
// On a side made from the front the eyes can be further back or ahead by now: they make room for what is painted between them, and stand near the front of a
// wider body. The pictures keep them where they are. So what was colored beside one, all that hangs together, is as near to it there as it is on the
// companion: each square of that is held against the one that is now as far from its nearest eye. No eye that is still there is painted over.
// isOnIt(n, to): whether something in that color was done on the companion itself in front, in that row. (What is beside it goes by the body: closer.)
// Gives a Map: a square -> what was done there (from, to and along), or null, nothing.
function besideEyes(one, other, way, along, isOnIt) {
  const out = new Map(), ways = range(-2 * REACH, 2 * REACH).sort((a, b) => Math.abs(a) - Math.abs(b));
  // (The nearest first, and none where another one is: one that somebody colored a square of isn't the one beside it.)
  const all = one.parts.eyes.map((_, i) => [...one.squares].filter(([, { part, which }]) => part === 'eyes' && which === i)).filter(its => its.length), eyes = [], taken = new Set();
  for (const by of ways) for (const its of all) {
    const [[first]] = its, isIt = !eyes.some(eye => eye.its[0] === first + way) && !taken.has(first + by) && its.every(([n, was]) => other.squares.get(n + way + by)?.color === along(was));
    if (isIt) { eyes.push({ its: its.map(([n]) => n + way), by }); for (const [n] of its) taken.add(n + by); }
  }
  if (!eyes.some(({ by }) => by)) return out;
  const stood = new Set(eyes.flatMap(({ its }) => its)), stands = new Set(eyes.flatMap(({ its, by }) => its.map(n => n + by))), left = new Set([...other.squares].flatMap(([n, to]) => (isOnIt(n, to) && !stands.has(n) ? [n] : [])));
  for (const first of left) {
    const piece = new Set([first]);
    for (const n of piece) for (const by of AROUND) if (left.has(n + by)) piece.add(n + by);
    for (const n of piece) left.delete(n);
    if ([...piece].some(n => BESIDE.some(by => stands.has(n + by)))) for (const n of piece) out.set(n, null);
  }
  const isBeside = new Set(out.keys()), farFrom = (n, its) => Math.min(...its.map(m => Math.max(Math.abs(colOf(m) - colOf(n)), Math.abs(rowOf(m) - rowOf(n)))));
  for (const [was, from] of isBeside.size ? one.squares : []) {
    const n = was + way, { by } = eyes.reduce((a, b) => (farFrom(n, b.its) < farFrom(n, a.its) ? b : a));
    // (At the end of a row it's the last one there.)
    const now = (other.rows.get(rowOf(n)) ?? []).reduce((a, b) => (Math.abs(b - n - by) < Math.abs(a - n - by) ? b : a), Infinity), to = other.squares.get(now);
    if (isBeside.has(now) && from.color !== to.color) out.set(n, { from, to, along: along(from), isOver: false });
  }
  for (const n of stood) out.set(n, null);
  return out;
}
// The ready limbs of those kinds that stand further to a side by now, or legs that are higher or lower under the body, whole and as they were: [{ squares:
// a Map from each of its squares to what it is now, by: how far, takes: a Set, where they are now, isLower: whether they are higher or lower, things: what
// moved them, so what is beside them now, or between them and where they were }].
function movedOut(one, other, way, things, kinds) {
  const its = ({ squares }, kind, i) => [...squares].filter(([, { part, which }]) => part === kind && which === i).sort(([a], [b]) => a - b);
  return kinds.flatMap(kind => one.parts[kind].flatMap((_, i) => {
    const [was, is] = [one, other].map(figure => its(figure, kind, i)), by = was.length && was.length === is.length ? is[0][0] - was[0][0] - way : 0;
    const isWhole = was.every(([n, { color }], k) => is[k]?.[0] === n + way + by && is[k][1].color === color), isLower = rowOf(by + at(0, 0)) !== 0;
    if (!by || !isWhole) return [];
    const [over, under] = [rowOf(was[0][0] + way), rowOf(is[0][0])].sort((a, b) => a - b), isBetween = n => rowOf(n) >= over && rowOf(n) < under;
    const those = things.filter(({ squares }) => (isLower ? [...squares.keys()].some(isBetween) : is.some(([n]) => AROUND.some(step => squares.has(n + step)))));
    return those.length ? [{ squares: new Map(was.map(([n], k) => [n, is[k][1]])), by, takes: new Set(is.map(([n]) => n)), isLower, things: those }] : [];
  }));
}
// A side made from the front can be wider by now under what is new beside it. The pictures keep the one there was, so it goes as much closer, each row
// that touches the body by as much as is missing there (or each column, where it's on top).
function closer(thing, { squares: was }, way, ready) {
  if (thing.kind !== 'new') return thing;
  const isBody = its => !!its && !(ready.includes(its.part) && /^(arms|legs)$/.test(its.part)), farFrom = ([n, by]) => range(0, REACH).find(k => isBody(was.get(n - way + by * (k + 1))));
  const gaps = thing.touches.map(one => ({ n: one[0], by: one[1], far: farFrom(one) })).filter(({ far }) => far !== undefined).sort((a, b) => a.far - b.far);
  if (!gaps.at(-1)?.far) return thing;
  const [{ by, far }] = gaps, lineOf = Math.abs(by) === 1 ? rowOf : colOf, steps = new Map(), squares = new Map(), movedTo = n => n + (steps.get(lineOf(n)) ?? by * far);
  for (const gap of gaps) if (gap.by === by && !steps.has(lineOf(gap.n))) steps.set(lineOf(gap.n), by * gap.far);
  for (const [n, { to }] of thing.squares) { const from = was.get(movedTo(n) - way) ?? null; squares.set(movedTo(n), { from, to, along: from?.color, isOver: !!from }); }
  return [...squares.values()].some(({ from }) => isBody(from)) ? thing : { ...thing, squares, touches: thing.touches.map(([n, step]) => [movedTo(n), step]) };
}
// What hangs together of the changes, one kind at a time. stands: the squares of the companion now.
function together(changes, kindOf, stands) {
  const left = new Map(changes), out = [];
  for (const [first, change] of changes) {
    if (!left.delete(first)) continue;
    const kind = kindOf(change), squares = new Map([[first, change]]);
    for (const [n] of squares) for (const by of AROUND) {
      const next = left.get(n + by);
      if (next && kindOf(next) === kind) { left.delete(n + by); squares.set(n + by, next); }
    }
    const touching = steps => [...squares.keys()].flatMap(n => steps.filter(by => !squares.has(n + by) && stands.has(n + by)).map(by => [n, by]));
    out.push({ kind, squares, touches: [touching(BESIDE), touching(AROUND)].find(all => all.length) ?? [] });
  }
  return out;
}

// ---------- a picture ----------
// letter -> { was, is }: the color a letter of the pictures shows in on the companion as it was, and as it is. One that is something else by now, or is
// new, has the one it shows in now, also on the companion as it was.
function colorsNow(was, is) {
  const { source: before } = was, { source: after } = is, bodies = [was, is].map(its => its.design().body);
  const [namedThen, namedNow] = bodies.map(body => ({ ...body.palette, ...limbColors(body) }));
  const follows = followsNow(after, bodies[1]), lookNow = ch => solid(namedNow[follows[ch]] ?? after.colors[ch]), known = new Map();
  // The pictures as somebody would have seen them on the companion as it was: with its colors, and going along with what they went along with.
  const colors = Object.fromEntries(Object.keys(after.colors).map(ch => [ch, isSameThing(ch, before, after) ? before.colors[ch] : lookNow(ch)]));
  const goals = { ...after.follows, ...Object.fromEntries(Object.entries(before.follows ?? {}).filter(([ch]) => isSameThing(ch, before, after))) };
  const still = Object.entries(goals).filter(([ch, to]) => Object.hasOwn(colors, ch) && (LIMBS.includes(to) || isSameThing(to, before, after)));
  const followed = followsNow({ colors, follows: Object.fromEntries(still), front: before.front }, bodies[0]);
  return ch => {
    if (!known.has(ch)) known.set(ch, { was: solid(namedThen[followed[ch]] ?? colors[ch]), is: lookNow(ch) });
    return known.get(ch);
  };
}

// Where the squares of the companion as it was are in a picture of an animation, and whether that was worked out now: { its, isNew }.
// its: null when nobody can say, else { left, top: the picture's first square, shows: its squares -> the color each had, theirs: those of them that
// somebody colored, as far as that can be told (coloredIn), ways: [{ goes: a square of the companion -> the one in the picture, of: those of the
// picture that are some square of the companion -> that one }] }, more than one way where nobody can say which of some rows is gone.
const LAID = 'my-000000000000';
function pictureOf(was, { as, view }, art, shown) {
  const { found } = was, isFlying = as === 'fly' && was.source.kind === 'floats', letters = new Map();
  const letterOf = color => { if (!letters.has(color)) letters.set(color, PAINT_LETTERS[letters.size]); return letters.get(color); };
  const seen = art.map(row => [...row].map(ch => (ch === EMPTY ? EMPTY : letterOf(shown(ch).was))).join('')), key = [view, isFlying, ...seen, ...letters.keys()].join(' ');
  if (found.has(key)) return { its: found.get(key), isNew: false };
  found.set(key, laidIn(was, isFlying, view, seen, Object.fromEntries([...letters].map(([color, ch]) => [ch, color]))));
  return { its: found.get(key), isNew: true };
}
// The runs of one color in the rows of some squares, [column, row, name] each: name -> [[row, from, to: the column after its last]].
function runsOf(squares) {
  const runs = new Map();
  for (const [c, r, name] of squares.sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
    if (!runs.has(name)) runs.set(name, []);
    const its = runs.get(name), last = its.at(-1);
    if (last?.[0] === r && last[2] === c) last[2]++; else its.push([r, c, c + 1]);
  }
  return runs;
}
// Whether a picture still is the companion, whatever else is in it. Somebody can turn one over, or draw another one in its colors: a ball, or it lying on its
// side. So it's laid over the companion in the way in which most of its squares have the color they have there, and turned over it mustn't have more of them.
// And with what is over one of its rows and what is under that a step apart, as in a hop or where somebody shifted its upper half, enough of the companion
// has to be there: all its eyes and HALF of it, as something large can lie over the rest, or it can sink into the ground. Or at least STILL of it and either
// half its eyes or SOME of what else isn't in its main color, unless that's only a FEW squares. (Eyes can be shut, and a belly that was colored later isn't in
// it yet. A ball as large as the companion has neither. Eyes in its main color say nothing.)
const STILL = 0.72, NEARLY = 0.9, SOME = 0.25, FEW = 4, SIDE = 256, STEPS = [-SIDE - 1, -SIDE, 1 - SIDE, -1, 0, 1, SIDE - 1, SIDE, SIDE + 1], laidOut = new Uint8Array(SIDE * SIDE), votes = new Int16Array(SIDE * SIDE);
function isStillIt({ squares }, { left, top }, art, colors) {
  const names = new Map(), spot = (c, r) => (r + SIDE / 2) * SIDE + c + SIDE / 2, h = art.length, w = art[0].length;
  laidOut.fill(0);
  for (const [n, { color }] of squares) { if (!names.has(color)) names.set(color, names.size + 1); laidOut[spot(colOf(n), rowOf(n))] = names.get(color); }
  const seen = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === EMPTY ? [] : [[c, r, names.get(colors[ch]) ?? -1]])));
  // The best way to lay it, the shortest of several: { fits: how many of its squares have their color there, by }. Counted for all ways at once, a run of one
  // color in a row held against each of that color there: from way to way it's one square more, then as many, then one less.
  const its = runsOf([...squares].map(([n, { color }]) => [colOf(n), rowOf(n), names.get(color)]));
  const best = turned => {
    let fits = 0, by = 0, far = 0;
    votes.fill(0);
    for (const [name, runs] of runsOf(seen.map(([c, r, name]) => { const [x, y] = turned(c, r); return [left + x, top + y, name]; }))) for (const [r, from, to] of runs) for (const [y, start, end] of its.get(name) ?? []) {
      const row = spot(1, y - r);
      votes[row + start - to]++; votes[row + start - from]--; votes[row + end - to]--; votes[row + end - from]++;
    }
    for (let r = 0; r < SIDE; r++) for (let c = 0, more = 0, n = 0; c < SIDE; c++) {
      more += votes[r * SIDE + c]; n += more;
      const way = Math.abs(r - SIDE / 2) + Math.abs(c - SIDE / 2);
      if (n > fits || (n && n === fits && way < far)) { fits = n; far = way; by = r * SIDE + c - spot(0, 0); }
    }
    return { fits, by };
  };
  const { fits: most, by } = best((c, r) => [c, r]);
  if (best((c, r) => [w - 1 - c, r]).fits > most || best((c, r) => [c, h - 1 - r]).fits > most) return false;
  // For each step how many squares fit from the top down to each row, of all that count.
  const counts = new Map(), of = color => counts.get(color) ?? 0;
  for (const { color } of squares.values()) counts.set(color, of(color) + 1);
  const main = names.get([...names.keys()].reduce((most, color) => (of(color) > of(most) ? color : most))), those = [...squares].map(([n, its]) => ({ ...its, at: spot(colOf(n), rowOf(n)) }));
  const notMain = those.filter(({ color }) => names.get(color) !== main);
  const [eyes, others] = [true, false].map(isEye => new Set(notMain.filter(({ part }) => (part === 'eyes') === isEye).map(({ at }) => at)));
  const fits = isCounted => STEPS.map(step => {
    const out = new Array(h + 1).fill(0);
    for (const [c, r, name] of seen) { const at = spot(left + c, top + r) + by + step; if (laidOut[at] === name && isCounted(at)) out[r + 1]++; }
    for (let r = 1; r <= h; r++) out[r] += out[r - 1];
    return out;
  });
  const [ofAll, ofEyes, ofOthers] = [() => true, at => eyes.has(at), at => others.has(at)].map(fits);
  return STEPS.some((_, a) => STEPS.some((_, b) => {
    const there = (down, r) => down[a][r] + down[b][h] - down[b][r], hasEyes = (r, share) => eyes.size && there(ofEyes, r) >= eyes.size * share;
    return range(0, h).some(r => (there(ofAll, r) >= squares.size * HALF && hasEyes(r, NEARLY))
      || (there(ofAll, r) >= squares.size * STILL && (others.size < FEW || there(ofOthers, r) >= others.size * SOME || hasEyes(r, HALF))));
  }));
}
function laidIn(was, isFlying, view, seen, colors) {
  const figure = was.figure(view);
  if (!figure) return null;
  // (One that rests is laid in all the same: for another moment, and as wide in odd or even as it takes.)
  const { left, top, fits } = placeOfPicture(isFlying, seen, figure), art = seen[0].length % 2 === figure.wide % 2 ? seen : seen.map(row => row + EMPTY);
  if (!isStillIt(figure, { left, top }, art, colors)) return null;
  const layIn = rows => {
    const one = { art: rows, ms: 100 }, moment = fits ? { as: 'fly', pictures: [one, one] } : { as: 'idle', times: 1, pictures: [one] };
    const { design, left: refused } = layPlays(was.design(), [{ id: LAID, name: 'One', view, ...moment }], { colors });
    return refused.length ? null : whichSquares(design, () => was.ready(view))[0];
  };
  const laid = layIn(art);
  if (!laid) return null;
  const { corner, w } = laid, lowest = corner[1] - top, numberOf = ({ c, r }) => at(c, r - lowest), inPicture = i => at(left + i % w, top + Math.floor(i / w));
  const shows = new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === EMPTY ? [] : [[inPicture(r * w + c), colors[ch]]]))));
  const waysOf = ({ ways }) => ways.map(from => {
    const goes = new Map(), of = new Map(), far = (n, m) => Math.hypot(colOf(n) - colOf(m), rowOf(n) - rowOf(m));
    from.forEach((all, i) => {
      if (!all?.length) return;
      // (Where it can be one of several it's the nearest.)
      const n = inPicture(i), those = all.map(numberOf).sort((a, b) => far(a, n) - far(b, n)), its = those.find(m => !goes.has(m) || far(m, n) < far(m, goes.get(m)));
      of.set(n, those[0]);
      if (its !== undefined) goes.set(its, n);
    });
    return { goes, of };
  });
  const ways = waysOf(laid), theirs = coloredIn(figure, shows, ways, was.ready(view), numberOf);
  // (Without those that looked like one of its squares it's plain which is which.)
  const again = ways.some(({ of }) => [...theirs].some(n => of.has(n))) && layIn(art.map((row, r) => [...row].map((ch, c) => (theirs.has(inPicture(r * w + c)) ? EMPTY : ch)).join('')));
  return { left, top, shows, theirs, ways: (again ? waysOf(again) : ways).map(way => withoutGone(figure, way)) };
}
// What somebody colored by hand in a picture that is nearly a ready one: all that has another color there, also one of the companion's. (A pixel in the
// color of a row that is missing in that picture looks like one of that row.) But not a row of the body or a limb that they moved: most of that is somewhere else.
const ALIKE = 0.85;                                            // (as much of a ready picture has to be there: as in play-paint.js)
function coloredIn({ squares, rows }, shows, ways, ready, numberOf) {
  // (Nobody did where all of it is the companion's, each row of the body whole or not there. Another row than in a ready one of now can be
  // missing: which one that is goes by what was colored on the companion since.)
  const isAsBegun = ({ of }) => {
    const there = new Map();
    for (const m of of.values()) if (squares.get(m).part === 'body') there.set(rowOf(m), (there.get(rowOf(m)) ?? 0) + 1);
    // (A shoe somebody colored like the trousers looks like the leg a row further down: then the lowest row of that leg is nowhere.)
    const legs = new Map(), isThere = new Set(of.values());
    for (const [m, { part, which }] of squares) if (part === 'legs') legs.set(which, [...(legs.get(which) ?? []), m]);
    const hasFeet = [...legs.values()].every(leg => {
      const foot = Math.max(...leg.map(rowOf));
      return !leg.some(m => isThere.has(m)) || leg.every(m => rowOf(m) !== foot || isThere.has(m));
    });
    return of.size === shows.size && hasFeet && [...there].every(([r, many]) => many === ofBody({ squares, rows }, r).length);
  };
  if (ways.some(isAsBegun)) return new Set();
  let its = null, least = Infinity;
  for (const one of ready) {
    const there = new Map([...one.squares.values()].map(q => [numberOf(q), one.colors[q.ch]])), gone = [...there].filter(([n, color]) => shows.get(n) !== color).length, others = gone + [...shows.keys()].filter(n => !there.has(n)).length;
    if (others < least && others <= there.size * (1 - ALIKE)) [its, least] = [there, others];
    if (!least) break;
  }
  if (!its || !least) return new Set();
  const out = new Set([...shows.keys()].filter(n => shows.get(n) !== its.get(n))), sizeOf = ({ part, which }, r) => (part === 'body' ? ofBody({ squares, rows }, r).length : [...squares.values()].filter(q => q.part === part && q.which === which).length);
  for (const { of } of ways) {
    const pieces = new Map();                                  // a row of the body or a limb, and how far it went -> those squares of it, and one of the companion's
    for (const n of out) {
      if (!of.has(n)) continue;
      const m = of.get(n), { part, which } = squares.get(m), key = `${part} ${part === 'body' ? rowOf(m) : which} ${n - m}`;
      if (!pieces.has(key)) pieces.set(key, { m, all: [] });
      pieces.get(key).all.push(n);
    }
    for (const { m, all } of pieces.values()) if (all.length > sizeOf(squares.get(m), rowOf(m)) * HALF) for (const n of all) out.delete(n);
  }
  return out;
}
// A row of the body of which most isn't in a picture is gone there: what looks like a square of it is one of another row, or somebody's own.
function withoutGone(figure, { goes, of }) {
  const isBody = m => figure.squares.get(m).part === 'body', there = new Map();
  for (const m of of.values()) if (isBody(m)) there.set(rowOf(m), (there.get(rowOf(m)) ?? 0) + 1);
  const gone = new Set([...there].filter(([r, many]) => many < ofBody(figure, r).length * HALF).map(([r]) => r));
  for (const [n, m] of of) if (isBody(m) && gone.has(rowOf(m))) { of.delete(n); if (goes.get(m) === n) goes.delete(m); }
  return { goes, of };
}
const ofBody = ({ squares, rows }, r) => rows.get(r).filter(m => squares.get(m).part === 'body');

// ---------- what goes into an animation ----------
// things: what was done, as seen from its view. looks: what is said of them in each picture (lookedAt), or null.
// Gives { goes: for each picture a Map from a square of it, counted on the companion as it was, to what comes there (the `to` of a change),
// limbs: for each a Map from a square to the letter that comes there, or a `to` as well, left: as in the answer, has: the things that it has already }.
function intoPlay(things, looks) {
  const has = new Set(), goes = looks.map(() => new Map()), left = [];
  for (const thing of things) {
    const all = looks.map(look => look?.said.get(thing));
    if (all.some(one => one?.has) || all.every(one => one?.isGone)) { has.add(thing); continue; }     // (A row that isn't there can look like a gap, but not in all.)
    all.forEach((one, i) => {
      if (!one) { left.push({ i, why: 'unsure', squares: thing.squares.size }); return; }
      for (const [n, to] of one.goes) goes[i].set(n, to);
      for (const [why, squares] of Object.entries(one.left)) if (squares) left.push({ i, why, squares });
      if (one.isDone) has.add(thing);
    });
  }
  // (Not when what moved it doesn't go in, nor when something else goes where it would stand.)
  const limbs = looks.map((look, i) => {
    const isMoved = ({ things }) => things.some(thing => !has.has(thing) && look.said.get(thing).goes.size), isFree = ({ squares }) => [...squares].every(([n, letter]) => letter === EMPTY || !goes[i].has(n));
    return new Map((look?.limbs ?? []).filter(one => isMoved(one) && isFree(one)).flatMap(({ squares, under }) => [...squares, ...[...under].filter(([n]) => !goes[i].get(n))]));
  });
  return { goes, limbs, left: summed(left), has };
}
function summed(left) {
  const all = new Map();
  for (const { i, why, squares } of left) {
    const name = `${i} ${why}`, one = all.get(name);
    if (one) one.squares += squares; else all.set(name, { i, why, squares });
  }
  return [...all.values()].sort((a, b) => a.i - b.i);
}

// One picture: { said, limbs }.
//   said    thing -> { has: whether it's there already, isGone: whether there is nothing where it was, for what is gone, isDone: whether all that can be seen of it is, goes: a Map as above, left: { unsure, theirs } }
//   limbs   those that go further out in it, [{ things, squares: a square of the picture -> the letter that comes there, under: -> the `to` that comes there unless
//           something else does }]
// (Where nobody can say which of some rows is gone it's looked at in each way: the one with most of what was done in it counts, or, with none, the one with most
// of its places and least of what somebody did there.)
function lookedAt(picture, art, change, figure, shown) {
  const { left, top, ways } = picture, now = squaresIn(art, left, top, ch => shown(ch).is);
  let best = null;
  for (const its of ways) {
    const limbs = limbsIn(picture, art, now, change, figure, its), out = statesIn(picture, now, change, figure, its, limbs);
    const all = [...out.values()].flatMap(({ states }) => [...states.values()]), count = (...what) => all.filter(state => what.includes(state)).length;
    const there = count('has'), sure = there + count('done', 'goes') - count('theirs');
    if (!best || there > best.there || (there === best.there && sure > best.sure)) best = { limbs, out, there, sure };
  }
  return { said: new Map([...best.out].map(([thing, its]) => [thing, saidOf(thing, its)])), limbs: best.limbs };
}
// How the body went in a picture: as most of it did, or most of what is seen of it in some rows of that, if there is any.
function wayOfBody(of, figure, isIn = () => false) {
  const ways = new Map(), all = [...of].filter(([, m]) => figure.squares.get(m).part === 'body'), near = all.filter(([n]) => isIn(rowOf(n)));
  for (const [n, m] of near.length ? near : all) ways.set(n - m, (ways.get(n - m) ?? 0) + 1);
  return [...ways].reduce((most, one) => (one[1] > most[1] ? one : most), [0, 0])[0];
}
// The limbs that stand further out, where nothing else is in their way there: they go there in the picture too, with the letters they have. Not when
// one lies over the body, as nobody knows what color that would show in then. Legs go down or up together or not at all.
function limbsIn({ left, top, shows }, art, now, { limbs, way: on }, figure, { goes, of }) {
  if (!limbs.length) return [];
  const all = limbs.flatMap(({ squares, by, takes, isLower, things }) => {
    const those = [...of].filter(([n, m]) => squares.has(m) && now.has(n)).map(([n]) => n), isIt = new Set(those);
    if (!those.length) return [];
    // (Where a row was left out the body didn't come down beside its feet.)
    const rows = those.map(rowOf), way = wayOfBody(of, figure, r => r >= Math.min(...rows) - 1 && r <= Math.max(...rows));
    // (Where the body is no more, as nobody else did anything there.)
    const isLeft = n => of.has(n) && takes.has(of.get(n) + on) && shows.get(n) === figure.squares.get(of.get(n)).color;
    // (Under a row of the body that was left out nothing of it lies there: short legs stand in its place.)
    const isGone = r => { const its = ofBody(figure, r); return isLower && its.length > 0 && !its.some(m => goes.has(m)); };
    const canGo = those.every(n => isIt.has(n + by) || !now.has(n + by) || isLeft(n + by)) && !those.some(n => !isIt.has(n - by) && figure.drawn(n - way) && !isGone(rowOf(n - way)));
    return [{ canGo, isLower, things, under: isLower ? shown({ squares, by }, isIt) : new Map(), squares: new Map([...those.map(n => [n, EMPTY]), ...those.map(n => [n + by, art[rowOf(n) - top][colOf(n) - left]])]) }];
  });
  const isStuck = all.some(one => one.isLower && !one.canGo);
  return all.filter(one => one.canGo && !(one.isLower && isStuck));

  // What the body lay over of legs that go down, where they show now: a square of the picture -> what comes there.
  function shown({ squares, by }, isIt) {
    const out = new Map();
    for (const [m, to] of squares) {
      const beside = [1, 2, 3].map(r => m + r * WIDE).find(m => squares.has(m) && isIt.has(goes.get(m))), n = beside && goes.get(beside) - beside + m;
      if (beside && figure.squares.get(of.get(n))?.part === 'body' && (isIt.has(n + by) || !now.has(n + by))) out.set(n + by, to);
    }
    return out;
  }
}
// thing -> { states: a square of it -> "has", "done", "goes", "theirs", "unsure" or "hidden", places: the one in the picture, near: whether it's
// somewhere near, isGone: of what is gone, whether there is nothing where it was }
function statesIn({ shows, theirs }, now, { things, way, ...change }, figure, where, limbs) {
  const out = new Map(), taken = new Set(), went = wayOfBody(where.of, figure) - way;
  for (const thing of things) {
    // (What moves a limb goes where that was, and it lies over what is under it in its new place.)
    const its = limbs.filter(one => one.things.includes(thing)), comes = new Map(its.flatMap(({ squares }) => [...squares])), isLeft = m => comes.get(m) === EMPTY;
    const states = new Map(), places = placesOf(thing, { way, ...change }, figure, where, comes, its.some(one => one.isLower));
    for (const [n, { from, to, along, isOver }] of thing.squares) {
      const there = places.get(n), old = from?.color, wants = to?.color, [then, is] = [shows, now].map(colors => colors.get(there));
      const isAsItWas = () => (then === old && (is === old || is === along)) || ((isOver || isLeft(there)) && then === is && then === figure.squares.get(where.of.get(there))?.color);
      const state = there === undefined ? 'unsure' : there === HIDDEN ? 'hidden' : is === wants ? (then === wants ? 'has' : 'done') : isAsItWas() && !theirs.has(there) ? 'goes' : 'theirs';
      if (state === 'has') taken.add(there);
      states.set(n, state);
    }
    // (It touches nothing in that picture as it does on the companion: what it touches there is somewhere else.)
    const isOn = ([n, by]) => places.get(n) === HIDDEN || now.has(places.get(n) + by);
    if (thing.kind === 'new' && thing.touches.length && !thing.touches.some(isOn)) for (const [n, state] of states) if (state === 'goes') states.set(n, 'unsure');
    out.set(thing, { states, places, near: false });
  }
  for (const [thing, one] of out) {
    one.near = thing.kind === 'new' && (isAlready(thing) || isNearBy(thing, one));
    one.isGone = thing.kind === 'gone' && isAlready(thing);
  }
  return out;

  // Whether all of it is just where it is on the companion, whatever limb it's taken for there: in one that was begun later its arm stands further out
  // already, and what is new beside that arm would be looked for even further out.
  function isAlready({ squares }) {
    const isBody = n => /^(body|eyes)$/.test(figure.squares.get(where.of.get(n))?.part);
    return [...squares].every(([m, { to }]) => shows.get(m + went) === to?.color && now.get(m + went) === to?.color && !isBody(m + went));
  }
  // Whether at least half of it is somewhere near, in its colors, and nothing else of the companion or of what was done.
  function isNearBy({ squares }, { states, places }) {
    const those = [...squares].flatMap(([m, { to }]) => (Number.isInteger(places.get(m)) ? [[places.get(m), to.color]] : []));
    const most = those.length - Math.max(1, [...states.values()].filter(state => state !== 'hidden').length * HALF);   // (this many of them can be missing)
    const isIt = (n, color) => shows.get(n) === color && now.get(n) === color && !where.of.has(n) && !taken.has(n);
    const isThere = way => { let gone = 0; for (const [n, color] of those) if (!isIt(n + way, color) && ++gone > most) return false; return most >= 0; };
    return range(-NEAR, NEAR).some(r => range(-NEAR, NEAR).some(c => isThere(r * WIDE + c)));
  }
}
function saidOf(thing, { states, places, near, isGone }) {
  const all = [...states.values()], count = (...what) => all.filter(state => what.includes(state)).length, n = all.length - count('hidden'), good = count('goes', 'done', 'has');
  const one = { has: n > 0 && (count('has') >= n * HALF || near), isGone, isDone: n > 0 && count('done', 'has') === n, goes: new Map(), left: { unsure: 0, theirs: 0 } };
  if (n && good < n * HALF) { one.left[count('theirs') >= count('unsure') ? 'theirs' : 'unsure'] = n - count('done', 'has'); return one; }
  const eyes = new Map();                                      // an eye -> why it can't go in
  for (const [m, state] of states) { const { to } = thing.squares.get(m); if (to?.part === 'eyes' && /unsure|theirs/.test(state)) eyes.set(to.which, state); }
  for (const [m, state] of states) {
    const { to } = thing.squares.get(m), why = state === 'goes' ? (to?.part === 'eyes' ? eyes.get(to.which) : undefined) : state;
    if (state === 'goes' && !why) one.goes.set(places.get(m), to); else if (why === 'unsure' || why === 'theirs') one.left[why]++;
  }
  return one;
}

// Where the squares of a thing are in a picture: square -> the one there, HIDDEN (something of the companion lies over it, or its row is gone), or undefined.
// comes: what a limb that it moves leaves, or takes: a square there -> "." or a letter. isRoom: whether it makes the legs go down or up.
const HIDDEN = 'hidden', REACH = 3;                            // (REACH: how far away the squares are that say where one of them went, when those beside it can't)
const RINGS = [BESIDE, range(-REACH, REACH), ...range(1, REACH).map(far => range(-far, far).flatMap(r => range(-far, far).map(c => r * WIDE + c)))];
function placesOf({ squares }, { way, stays, isChanged }, figure, { goes, of }, comes, isRoom) {
  const out = new Map(), isHere = n => figure.squares.has(n), partOf = n => figure.squares.get(n)?.part;
  // The ways that the squares went which are nearest to some, of a part: a Set. Those beside it at an edge say it first, then those
  // in its row (where a row was left out what is over it came down, and what is under it didn't), then all around it.
  const waysAt = (some, steps, part) => new Set(some.flatMap(n => steps.map(by => n + by)).filter(m => isHere(m) && goes.has(m) && (!part || partOf(m) === part)).map(m => goes.get(m) - m));
  const nearest = (some, part) => { for (const steps of RINGS) { const ways = waysAt([...some], steps, part); if (ways.size) return ways; } return new Set(); };
  // (over: what lies over a ready limb does so in the pictures too.)
  const place = (n, ways, over) => {
    const isFree = m => (comes.has(m) ? comes.get(m) === EMPTY : !of.has(m) || goes.get(n) === m || (over && partOf(of.get(m)) === over));
    const all = [...ways].map(by => n + by);
    if (all.length && !all.some(isFree)) return HIDDEN;
    return all.length === 1 ? all[0] : undefined;
  };
  // Whether the row of a square was left out (a companion that lands is lower by one): most of what else is in it, of that part and as
  // it was, isn't there either. Where all of it was colored: what is over it came down onto what is under it, unless the legs make room for it there.
  const rows = new Map(), inRow = (r, what) => (figure.rows.get(r) ?? []).filter(m => !isChanged(m + way) && what(figure.squares.get(m)));
  const isRowGone = (n, part) => {
    const r = rowOf(n), key = `${r} ${part}`;
    if (!rows.has(key)) {
      const all = inRow(r, its => its.part === part), there = all.filter(m => goes.has(m)).length, wentTo = next => [...new Set(inRow(next, () => true).filter(m => goes.has(m)).map(m => rowOf(goes.get(m))))];
      const [over, under] = all.length ? [] : [r - 1, r + 1].map(wentTo);
      rows.set(key, all.length ? there < all.length * HALF : !isRoom && over.length === 1 && under.length === 1 && under[0] - over[0] === 1);
    }
    return rows.get(key);
  };
  // What was there: where it went, or, when it isn't in the picture, where it would be by those around it: of its own part, unless that isn't
  // there at all (all of its feet have another color by now).
  const parts = new Set([...goes.keys()].filter(stays).map(partOf)), fresh = new Set();
  for (const [m, { from, isOver }] of squares) {
    const n = m - way;
    if (!from || isOver) fresh.add(n);
    else out.set(m, goes.get(n) ?? (isRowGone(n, from.part) ? HIDDEN : place(n, nearest([n], parts.has(from.part) ? from.part : undefined))));
  }
  // What is new beside it, a piece of one part at a time.
  for (const first of fresh) {
    const part = squares.get(first + way).to.part, piece = new Set([first]);
    for (const n of piece) for (const by of AROUND) if (fresh.has(n + by) && squares.get(n + by + way).to.part === part) piece.add(n + by);
    // (What makes room for itself over the legs stands on those where the row of the body it touches was left out: the body came down, and it didn't.)
    const isBesideOwn = n => AROUND.some(by => isHere(n + by) && stays(n + by) && partOf(n + by) === part && !(isRoom && isRowGone(n + by, part))), own = [...piece].some(isBesideOwn) ? part : undefined;
    const ways = nearest(piece, own);
    for (const n of piece) {
      fresh.delete(n);
      const { from, isOver } = squares.get(n + way);
      out.set(n + way, isRowGone(n, own) ? HIDDEN : place(n, ways.size === 1 ? ways : nearest([n], own), isOver && from.part));
    }
  }
  return out;
}

// ---------- the animation with it ----------
// The source with all of that in this animation, { source, pictures }, or { why }. goes, limbs: as above. was: the companion it's held against.
function kept(source, play, { goes, limbs }, { way }, was, is) {
  const { plays: then, kind } = was.source, figure = is.figure(play.view), frame = frameFor(play, then?.find(({ id }) => id === play.id), goes, limbs, way, was.figure(play.view), figure, kind === 'floats');
  if (!frame) return { why: 'size' };
  const { w, h, dc, isAnother } = frame, letterOf = lettersFor(source, play, figure, is);
  const pictures = play.pictures.map((one, i) => {
    if (!isAnother && !goes[i].size) return one;
    const dr = frame.drs[i], cells = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => one.art[r - dr]?.[c - dc] ?? EMPTY));
    const put = (n, letter) => { const [c, r] = frame.cell(n, i); if (cells[r]?.[c]) cells[r][c] = letter; };
    for (const [n, letter] of limbs[i]) put(n, letter.color ? letterOf(letter) : letter);
    for (const [n, to] of goes[i]) put(n, to ? letterOf(to) : EMPTY);
    const { head } = one, clamp = (v, most) => Math.min(most, Math.max(0, v));
    return { ...one, art: cells.map(row => row.join('')), ...(head && { head: { cols: head.cols.map(c => clamp(c + dc, w - 1)), top: clamp(head.top + dr, h - 1) } }) };
  });
  if (letterOf.isFull) return { why: 'colors' };
  const got = keepPlay(source, { play: { ...play, pictures }, colors: letterOf.colors, follows: letterOf.follows });
  if (got.problem) return { why: 'colors' };
  // (What is as before stays the same object.)
  const now = got.source.plays.find(({ id }) => id === play.id).pictures.map((one, i) => (!isAnother && !goes[i].size ? play.pictures[i] : one));
  return {
    source: { ...got.source, plays: got.source.plays.map(one => (one.id === play.id ? { ...one, pictures: now } : one)) },
    pictures: goes.flatMap((squares, i) => (squares.size ? [{ i, art: now[i].art, squares: squares.size }] : [])),
  };
}

// Whether each picture of an animation stands so many columns further to the right than it did then, whatever else is different in it.
function isAsideBy(by, then, pictures, was) {
  const squaresOf = ({ art }) => squaresIn(art, placeOfPicture(false, art, was).left, -art.length, ch => ch);
  return !!by && then?.pictures.length === pictures.length && pictures.every((one, i) => colOf(wayBetween(squaresOf(then.pictures[i]), squaresOf(one)) + at(0, 0)) === by);
}

// How large the pictures are then: { w, h, dc, drs: how many columns there are more at the left, and for each picture how many rows at the top, isAnother:
// whether that is anything else than before, cell(n, i): the column and the row of a square in one }, or null when that can't be. then: the animation as
// it was on the companion it's held against, if that is known.
function frameFor({ as, pictures }, then, goes, limbs, way, was, is, floats) {
  const [{ art }] = pictures, wide = art[0].length, high = art.length, { left, top, fits } = placeOfPicture(as === 'fly' && floats, art, was);
  // (stands: as far as it goes when it stays where it is, as the middle of the companion was another one then.)
  const all = colOf(way + at(0, 0)), stands = placeOfPicture(false, art, is).left - left, by = !fits && isAsideBy(all - stands, then, pictures, was) ? stands : all;
  const isFull = !fits && as === 'fly' && floats && wide === is.wide && high === is.high && left + by === -Math.floor(wide / 2), down = isFull ? 1 - high - is.under - top : rowOf(way + at(0, 0));
  // (From which column and row to which there is something to see in any of them.)
  let [c0, c1, r0, r1] = [Infinity, -Infinity, Infinity, -Infinity];
  const downs = pictures.map(({ art }, i) => {
    const before = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === EMPTY ? [] : [at(left + c, top + r)]))), shows = new Set(before);
    for (const [n, to] of goes[i]) if (to) shows.add(n); else shows.delete(n);
    for (const [n, letter] of limbs[i]) if (letter !== EMPTY) shows.add(n); else if (!goes[i].get(n)) shows.delete(n);
    // It's taller or lower by now, and stands on the ground: in a picture only as far as that shows there, so that its feet stay as high as they are.
    const lowest = all => Math.max(...[...all].map(rowOf)), lower = shows.size && before.length ? lowest(before) - lowest(shows) : 0;
    const its = fits || isFull ? down : Math.min(Math.max(lower, Math.min(0, down)), Math.max(0, down));
    for (const n of shows) { const [c, r] = [colOf(n) + by, rowOf(n) + its]; c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
    return its;
  });
  const frame = (w, x, h, last) => {
    const y = last - h + 1, dc = left + by - x, drs = downs.map(its => top + its - y);
    if (w > LARGEST || h > LARGEST || c0 < x || c1 >= x + w || r0 < y || r1 > last) return null;
    return { w, h, dc, drs, isAnother: w !== wide || h !== high || dc !== 0 || drs.some(dr => dr !== 0), cell: (n, i) => [colOf(n) + by - x, rowOf(n) + downs[i] - y] };
  };
  if (fits || isFull) return frame(is.wide, -Math.floor(is.wide / 2), is.high, -is.under);
  // As wide in odd or even as its drawing is now, and around all that was there or, when that is too much, around all there is to see.
  const around = (from, to, first) => { let w = 2 + is.wide % 2; while (-Math.floor(w / 2) > from || w - 1 - Math.floor(w / 2) < to) w += 2; return frame(w, -Math.floor(w / 2), 1 - first, 0); };
  return around(Math.min(c0, left + by), Math.max(c1, left + by + wide - 1), Math.min(r0, top + Math.min(...downs))) ?? around(c0, c1, r0);
}
// Where the first square of a picture lies on a companion, and whether it's drawn in the place of its drawing (flying): { left, top, fits }.
function placeOfPicture(isFlying, art, { wide, high, under }) {
  const w = art[0].length, fits = isFlying && w === wide && art.length === high;
  return { left: -Math.floor((fits ? w : w + (w + wide) % 2) / 2), top: 1 - art.length - (fits ? under : 0), fits };
}

// The letter in an animation for a square of the companion as it stands: the same thing in the same color, and going along with the same. The function has what
// keepPlay is given with that, and isFull, whether a letter was missing.
function lettersFor(source, { id, pictures }, figure, is) {
  const { colors: here, follows: were = {} } = source, its = new Set(pictures.flatMap(({ art }) => art).join('').replaceAll(EMPTY, '')), known = new Map();
  const goalOf = goal => (Object.hasOwn(here, goal) || LIMBS.includes(goal) ? goal : undefined);
  // (One that nothing has, or else one that isn't in this animation.)
  const free = () => {
    const { later } = playToOpen(source, is.design(), id), all = [...PAINT_LETTERS].filter(one => !its.has(one)), fresh = all.filter(one => !Object.hasOwn(here, one));
    return fresh.find(one => !later.includes(one)) ?? fresh[0] ?? all[0];
  };
  const letterOf = ({ ch, color }) => {
    const name = `${ch} ${color}`;
    if (known.has(name)) return known.get(name);
    const isReal = solid(figure.colors[ch]) === color, goal = isReal ? goalOf(figure.follows[ch]) : undefined;
    const { colors, follows } = letterOf, isIt = one => solid(colors[one]) === color && goalOf(follows[one]) === goal;
    const letter = [ch, ...its].find(one => its.has(one) && isIt(one)) ?? (its.has(ch) || !isReal ? free() : ch);
    if (letter === undefined) letterOf.isFull = true;
    else if (!its.has(letter)) { its.add(letter); colors[letter] = color; if (goal) follows[letter] = goal; else delete follows[letter]; }
    known.set(name, letter ?? EMPTY);
    return known.get(name);
  };
  return Object.assign(letterOf, { colors: { ...here }, follows: { ...were }, isFull: false });
}
