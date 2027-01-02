// Where the pixels of a drawing are after somebody changed it: which of today's squares were there when it was colored.
//
//   whereNow(on, rows)  → { places, like }
//   sameInPlace(on, rows)  → the same, of what is there after one move of the whole in the same color: a quick look, nothing else
//
//   on, rows   the drawing as it was colored and as it is today: rows of letters, up to 48 x 48, "." is an empty square
//   places     for each of today's squares, row by row, the one of `on` that it was (row * width + column), or -1: it's new.
//              No square of `on` is two of today's
//   like       how much of the two is the same: 0 to 1
//
// It's for a companion somebody made and changes themselves, one stroke after the other, with a skin of theirs beside it. A
// square is the one it was:
//   - when it's in the same place in the same color. The place is counted from where most of the drawing is now, so a hat on
//     top or a row less moves nothing
//   - when it was moved with what is around it: that is for carry.js to find. It finds more than that, a new edge that looks like
//     the old one. So a part only counts as moved when it is where it couldn't be otherwise, and is gone where it was (movedParts)
//   - when all of its area got another color, also the color of what is beside it. So no pixel changes its paint when a color
//     is changed, two become one or an area is filled. A color painted over a part of an area is something else: a belly on a
//     body is new. How that is told apart: see recolored
// So one more stroke changes little in what is found, and drawing on never loses all of it at once.
//
// Known limit: a body in one color that is two columns wider or narrower on one side only looks like one that changed on both, and its
// paint is a column beside where it was. Nothing in the drawing tells the two apart.
//
// Pure, and nothing given to it is changed. The newest ones are kept: all skins of a companion are asked for after each stroke,
// and mostly several were colored on the same drawing. Read what comes out, don't write to it.

import { matchOf, piecesOf, sameOutline } from './carry.js';

const REACH = 9;                        // how far carry.js looks for a square, to every side
const LARGEST = 48;
const EMPTY = 46;                       // "."
const OLD = 16;

const KEPT = 64, kept = new Map();
export function whereNow(on, rows) {
  const both = JSON.stringify([on, rows]), known = kept.get(both) ?? find(on, rows);
  kept.delete(both); kept.set(both, known);
  if (kept.size > KEPT) kept.delete(kept.keys().next().value);
  return known;
}

export function sameInPlace(on, rows) {
  const from = gridOf(on), to = gridOf(rows), { x, y } = bestMove(from, to, REACH), was = placed(from, [x, y]);
  return found(from, to, was, Int16Array.from(to.letters, (letter, at) => (letter && isInPlace(was, to, at) ? placeIn(was, to, at) : -1)));
}

function find(on, rows) {
  const from = gridOf(on), to = gridOf(rows), before = placed(from, moveOf(from, to, on, rows)), was = recolored(before, to);
  const match = couldHaveMoved(was, to) ? matchOf(textOf(was), rows) : [], places = new Int16Array(to.letters.length).fill(-1), taken = new Uint8Array(was.letters.length);
  const take = (at, place) => { if (places[at] < 0 && place >= 0 && !taken[place]) { places[at] = place; taken[place] = 1; } };
  for (const at of movedParts(was, to, match)) take(at, match[at]);
  to.letters.forEach((letter, at) => { if (letter && isInPlace(was, to, at)) take(at, placeIn(was, to, at)); });
  match.forEach((place, at) => take(at, place));
  return found(from, to, before, places);
}
// places: for each of today's squares its place in that frame (placed), or -1.
function found(from, to, frame, places) {
  let n = 0;
  places.forEach((place, at) => { if (place >= 0) { n++; places[at] = (Math.floor(place / frame.w) + frame.top) * from.w + place % frame.w + frame.left; } });
  return { places, like: n / (Math.max(from.squares, to.squares) || 1) };
}

// A drawing's letters as numbers, row by row, 0 for an empty square. sums: how many squares there are above and to the left of
// each corner (squaresIn).
export function gridOf(rows) {
  const h = rows.length, w = rows[0].length, letters = new Uint16Array(w * h), sums = new Uint16Array((w + 1) * (h + 1));
  let squares = 0;
  rows.forEach((row, r) => {
    for (let c = 0, before = 0; c < w; c++) {
      const code = row.charCodeAt(c);
      if (code !== EMPTY) { letters[r * w + c] = code; squares++; before++; }
      sums[(r + 1) * (w + 1) + c + 1] = sums[r * (w + 1) + c + 1] + before;
    }
  });
  return { w, h, letters, squares, sums };
}
// How many squares of it are in a box, from one column and row up to another, which aren't in it.
export const squaresIn = ({ w, sums }, c0, r0, c1, r1) => sums[r1 * (w + 1) + c1] - sums[r0 * (w + 1) + c1] - sums[r1 * (w + 1) + c0] + sums[r0 * (w + 1) + c0];
const textOf = ({ w, h, letters }) => Array.from({ length: h }, (_, r) => Array.from(letters.subarray(r * w, (r + 1) * w), code => (code ? String.fromCharCode(code) : '.')).join(''));

// ---------- where most of it is now ----------

// How far the whole drawing moved, [columns, rows]: most squares lie on their own letter then, and on any at all.
function moveOf(from, to, on, rows) {
  if (sameOutline(on, rows)) return [0, 0];
  // (Further than near by only where it has to be: something high was put on top in one stroke. Where most of it fits near by as
  // well, only to where all of it does: a cap in the colors of the body under it is no body.)
  const near = bestMove(from, to, REACH), all = 2 * from.squares, isMost = near.score >= 1.5 * Math.min(from.squares, to.squares) && Math.max(Math.abs(near.x), Math.abs(near.y)) < REACH;
  const isIt = isMost && (near.score === all || from.squares > to.squares), { x, y } = isIt ? near : bestMove(from, to, LARGEST - 1, isMost ? { ...near, score: all - 1, length: 0 } : near);
  return [x, y];
}
// The move of the whole, up to `reach` squares to every side, with which it lies best: two for each square on its own letter, one for
// each on another. Of two that are as good the one with which it stands on the same ground, then the one in the middle, then the
// shorter one: a body in one color that is a row higher got that row on top, and one that is wider on both sides got wider
// there. best: one to begin with, only better ones count.
function bestMove(from, to, reach, best = { x: 0, y: 0, score: -1, length: 0 }) {
  for (let y = -Math.min(reach, from.h - 1); y <= Math.min(reach, to.h - 1); y++) for (let x = -Math.min(reach, from.w - 1); x <= Math.min(reach, to.w - 1); x++) {
    const c0 = Math.max(0, x), r0 = Math.max(0, y), c1 = Math.min(to.w, from.w + x), r1 = Math.min(to.h, from.h + y);
    // (It can't be better than with all that is there on its own letter.)
    if (2 * Math.min(squaresIn(to, c0, r0, c1, r1), squaresIn(from, c0 - x, r0 - y, c1 - x, r1 - y)) < best.score) continue;
    let score = 0;
    // (No question is asked at each square, that's quicker: countAt in carry.js.)
    for (let r = r0; r < r1; r++) for (let c = c0, a = (r - y) * from.w + c - x, b = r * to.w + c; c < c1; c++, a++, b++) {
      const one = from.letters[a], other = to.letters[b], isBoth = (-one >>> 31) & (-other >>> 31);
      score += isBoth + (isBoth & (((one ^ other) - 1) >>> 31));
    }
    const length = 8192 * Math.abs(y - (to.h - from.h)) + LARGEST * Math.abs(2 * x - (to.w - from.w)) + Math.abs(x);
    if (score > best.score || (score === best.score && length < best.length)) best = { x, y, score, length };
  }
  return best;
}
// The drawing as it was, in a frame in which that move is [x, y]: 0, or less where it moved up or left and carry.js can still
// see that far. left, top: which column and row of the drawing the frame begins with.
function placed({ w, h, letters }, [right, down]) {
  const [x, y] = [right, down].map(by => Math.max(-REACH, Math.min(0, by))), left = x - right, top = y - down;
  const out = { x, y, left, top, w: Math.min(LARGEST, w - left), h: Math.min(LARGEST, h - top) };
  out.letters = new Uint16Array(out.w * out.h);
  for (let r = Math.max(0, -top); r < out.h; r++) for (let c = Math.max(0, -left); c < out.w; c++) out.letters[r * out.w + c] = letters[(r + top) * w + c + left];
  return out;
}
// The place in that frame a square of today has, or -1. And the other way.
function placeIn({ x, y, w, h }, to, at) {
  const c = at % to.w - x, r = Math.floor(at / to.w) - y;
  return c < w && r < h ? r * w + c : -1;
}
// Whether a square of today has the letter that was in its place.
function isInPlace(was, to, at) {
  const place = placeIn(was, to, at);
  return place >= 0 && was.letters[place] === to.letters[at];
}
function squareAt({ x, y, w }, to, place) {
  const c = place % w + x, r = Math.floor(place / w) + y;
  return c >= 0 && r >= 0 && c < to.w && r < to.h ? r * to.w + c : -1;
}

// ---------- parts that were moved ----------

// Whether there can be any: a letter of which a square is new here and one is gone there. (Mostly somebody drew over something in
// another color, and then there is none. Looking for them is most of the time all of this takes.)
function couldHaveMoved(was, to) {
  const gone = new Set();
  was.letters.forEach((letter, place) => { if (letter && to.letters[squareAt(was, to, place)] !== letter) gone.add(letter); });
  return gone.size > 0 && to.letters.some((letter, at) => letter && gone.has(letter) && !isInPlace(was, to, at));
}
// The squares of today that carry.js found in another place than their own and that did move. They are looked at by parts, those
// that lie together and went the same way: a part was moved when some of it isn't what was there before, and about as much of it
// is gone from where it was. An edge that is new by a row less is all of the same letters as before in its place, and one that is
// new by a row more still has the old one below it. What is beside a moved arm often seems to go along: an area of one letter in
// which nothing is new and nothing is gone stayed.
function movedParts(was, to, match) {
  const ways = new Uint16Array(to.letters.length), moved = new Uint16Array(to.letters.length);
  match.forEach((place, at) => {
    if (place < 0 || place === placeIn(was, to, at)) return;
    ways[at] = 1 + (Math.floor(at / to.w) - Math.floor(place / was.w) + LARGEST) * 2 * LARGEST + at % to.w - place % was.w + LARGEST;
  });
  const isNew = at => !isInPlace(was, to, at), isGone = at => { const now = squareAt(was, to, match[at]); return now < 0 || to.letters[now] !== was.letters[match[at]]; };
  for (const part of piecesOf({ w: to.w, h: to.h, letters: ways }, true)) {
    const n = part.filter(isNew).length;
    if (n && 2 * part.filter(isGone).length >= n) for (const at of part) moved[at] = to.letters[at];
  }
  return piecesOf({ w: to.w, h: to.h, letters: moved }, false).filter(area => area.some(at => isNew(at) || isGone(at))).flat();
}

// ---------- areas that got another color ----------

// The drawing as it was, with today's letters where only the color is another one. That is so for an area (squares of one
// letter that touch side by side) when hardly any of it still has the old color: one of 16 squares, somebody may have painted
// with that color since. Then it's the color most of its edge has, for a belly painted on it since leaves the edge as it was. A
// belly on a body that has its own color still leaves more than that, if it's only the edge.
// And what covers an area with much of what is around it is no color of that area: of all squares that touch and got that
// letter, three of four have to be in areas that got it.
function recolored(before, to) {
  const { w, h, letters } = before, now = new Uint16Array(letters.length), changed = new Uint16Array(letters.length), got = new Uint16Array(letters.length);
  let isChanged = false;
  letters.forEach((letter, place) => {
    const at = letter ? squareAt(before, to, place) : -1;
    now[place] = at < 0 ? 0 : to.letters[at];
    if (now[place] && now[place] !== letter) { changed[place] = now[place]; isChanged = true; }
  });
  if (!isChanged) return before;
  for (const area of piecesOf(before, false)) {
    const letter = letters[area[0]], there = area.filter(place => now[place]), old = there.filter(place => now[place] === letter).length;
    if (OLD * old > there.length) continue;
    const edge = new Map(), isIn = (c, r) => c >= 0 && r >= 0 && c < w && r < h && letters[r * w + c] === letter;
    for (const place of area) {
      const c = place % w, r = (place - c) / w;
      if (now[place] && !(isIn(c - 1, r) && isIn(c + 1, r) && isIn(c, r - 1) && isIn(c, r + 1))) edge.set(now[place], (edge.get(now[place]) ?? 0) + 1);
    }
    edge.delete(letter);
    const [color] = [...edge].reduce((most, one) => (one[1] > most[1] ? one : most), [0, 0]);
    if (color) for (const place of area) if (now[place] === color) got[place] = color;
  }
  const out = letters.slice();
  for (const stroke of piecesOf({ w, h, letters: changed }, false)) {
    const own = stroke.filter(place => got[place]);
    if (4 * own.length >= 3 * stroke.length) for (const place of own) out[place] = got[place];
  }
  return { ...before, letters: out };
}
