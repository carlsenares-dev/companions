// What can be found in a painted drawing without asking: its eyes from one tap, its mouth, its legs, arms and
// hanging parts, and where a hat sits. Each says whether it's sure; an editor only asks when it isn't, and everything
// can be corrected (source.js). Boxes are [first column, first row, last column, last row], both ends included.
// Pure: an art is a list of rows of letters, "." is nothing.
//
// How often they are right, on the companions of companions/ with their limbs and eyes painted in
// (node tools/lib/painted-companions.mjs; "near": all of it within one square):
//   eyes from one tap   of 139: 113 right, 16 near, 10 wrong. Sure 125 times, 121 of them right or near
//   mouth               of 77 with two eyes: 12 right, none wrong, 65 not found. Of 55 with two eyes and no mouth 2 get
//                       one. (It says nothing rather than something wrong: a nose and a mouth look alike.)
//   legs                of 105: 96 right or near, 9 wrong. Always sure. (Of 47 without legs 12 have something that looks like
//                       some: tentacles, a skirt. It's only asked for a drawing that should have legs.)
//   arms                of 52: 21 right, 3 near, 1 wrong, 27 not found. Of 100 without arms at their sides 3 get some
//   where a hat sits    of 144: 78 right, 49 near, 17 wrong (its middle and its row). Sure 90 times, 83 right or near
// Hanging parts have nothing there to compare with.

import { MOST } from '../engine/made-source.js';
import { viewOf } from './source.js';

const SOLID = ch => ch !== undefined && ch !== '.';
// The painted stretches of a row, [[first column, last column], ...].
export function runs(row) {
  const out = [];
  for (let c = 0; c < row.length; c++) {
    if (row[c] === '.') continue;
    if (out.length && out.at(-1)[1] === c - 1) out.at(-1)[1] = c; else out.push([c, c]);
  }
  return out;
}
const widthOf = ([a, b]) => b - a + 1;
const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
const widest = row => runs(row).reduce((best, run) => (!best || widthOf(run) > widthOf(best) ? run : best), null);
const touches = ([a, b], [c, d]) => a <= d && c <= b;
export const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
// The spots of a drawing, [[column, row], ...] each: squares of one color that touch, at a corner too.
export function spotsOf(cells) {
  const left = cells.map(row => [...row]), spots = [];
  left.forEach((row, r) => row.forEach((ch, c) => {
    if (!SOLID(ch)) return;
    const squares = [], take = (x, y) => { if (left[y]?.[x] === ch) { left[y][x] = '.'; squares.push([x, y]); } };
    take(c, r);
    for (const [x, y] of squares) for (const [dx, dy] of AROUND) take(x + dx, y + dy);
    spots.push(squares);
  }));
  return spots;
}

// ---------- eyes ----------
const SMALL = 0.07;                                            // an eye's colors each cover less than this of what is painted,
const SPOT = 12;                                               // or are in spots of at most so many squares: 3 x 4, or 4 x 4 without its corners
const SHADES = 8;                                              // the most colors an eye has
const TRIES = 16;                                              // how many squares of the old eyes are looked at for new ones
// The squares beside one, in a drawing W wide whose squares are in one list. (Past its edge: none there.)
const beside = (at, W, x = at % W) => [x > 0 ? at - 1 : -1, x < W - 1 ? at + 1 : -1, at - W, at + W];

// A drawing to look for eyes in: its squares in one list, how many squares each color has, and the colors that cover little:
// less than `few` of what is painted.
function readEyes(art, few = SMALL) {
  const count = new Map(), squares = [...art.join('')];
  for (const ch of squares) if (ch !== '.') count.set(ch, (count.get(ch) || 0) + 1);
  const all = squares.filter(ch => ch !== '.').length;
  return { W: art[0].length, H: art.length, squares, count, small: new Set([...count.keys()].filter(ch => count.get(ch) < few * all)) };
}
// Whether a square could be one of an eye. The colors of an eye cover little of a drawing, but eyes don't get smaller with their
// body: on one of 90 squares two of 2 x 3 are 13 %. So a color that covers more is fine as well where its spot is no larger than an
// eye and has something around all of it (at the edge it's an ear, a hand or hair), and there is no more of it than two such spots.
function canBe({ W, squares, count, small }, from) {
  const ch = squares[from];
  if (small.has(ch)) return true;
  if (!(count.get(ch) <= 2 * SPOT)) return false;
  const spot = new Set([from]);
  for (const at of spot) for (const next of beside(at, W)) {
    if (squares[next] === ch) spot.add(next);
    if (!SOLID(squares[next]) || spot.size > SPOT) return false;
  }
  return true;
}
// The eye at a tapped square: { box, twin, sure }, or null where nothing is painted. It grows from there, one color
// after the other that touches it, over those an eye can have. Of what it could be then it's the largest that isn't too
// large for an eye and is there a second time beside it, with the same picture or its mirror image: what differs is the light
// on a brow or a mask. twin: that one, or null. sure: there is one, and neither is at the drawing's edge, where ears, hands and hair
// come in pairs, too. In what is too large for an eye to begin with (a thin line across the drawing) it's the square alone.
export const eyeAt = (art, [c, r]) => (SOLID(art[r]?.[c]) ? eyeIn(readEyes(art), c, r) : null);
// Whether a square could be one at all. One of the body couldn't.
export const couldBeEye = (art, [c, r]) => SOLID(art[r]?.[c]) && canBe(readEyes(art), r * art[0].length + c);
// Whether any square could.
export function couldHaveEyes(art) {
  const drawing = readEyes(art);
  return drawing.small.size > 0 || drawing.squares.some((_, at) => canBe(drawing, at));
}
function eyeIn(drawing, c, r) {
  const { W, H, squares, count } = drawing, start = r * W + c, alone = { box: [c, r, c, r], twin: null, sure: false };
  if (!canBe(drawing, start)) return alone;
  const fits = ([c0, r0, c1, r1]) => c1 - c0 < Math.max(4, W / 4) && r1 - r0 < Math.max(5, H / 3);
  // All squares of these colors that hang together with this one: { box, found, atEdge, more: the other colors around it }. Null
  // when its box isn't `right`: it only gets larger, so the rest isn't looked at. marks: for each square of the drawing 1
  // when it's in one that was found, 2 in one that wasn't right.
  const grown = (colors, from, right, marks) => {
    const found = [from], more = new Set(), box = [W, H, 0, 0];
    let good = true, atEdge = false;
    marks[from] = 1;
    for (let i = 0; good && i < found.length; i++) {
      const at = found[i], x = at % W, y = (at - x) / W;
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
      good = right(box);
      for (const next of beside(at, W, x)) {
        const ch = squares[next];
        if (!SOLID(ch)) atEdge = true;
        else if (!colors.has(ch)) { if (!more.has(ch) && canBe(drawing, next)) more.add(ch); } else if (marks[next] === 2) good = false; else if (!marks[next]) { marks[next] = 1; found.push(next); }
      }
    }
    if (!good) for (const at of found) marks[at] = 2;
    return good ? { box, found, atEdge, more } : null;
  };
  const colors = new Set([squares[start]]);
  let single = null, pair = null;
  while (colors.size <= SHADES) {
    const marks = new Uint8Array(W * H), one = grown(colors, start, fits, marks);
    if (!one) break;
    // The same one elsewhere on its rows: as large, with as many squares, each in the color it has here or in the mirror image.
    const { box: [c0, r0, c1, r1], found } = one, within = b => b[1] >= r0 && b[3] <= r1 && b[2] - b[0] <= c1 - c0, twins = [];
    const isAlike = ([left, , right]) => [x => left + x - c0, x => right - x + c0].some(to => found.every(at => squares[at - (at % W) + to(at % W)] === squares[at]));
    for (let at = r0 * W; at < (r1 + 1) * W; at++) {
      if (marks[at] || !colors.has(squares[at])) continue;
      const other = grown(colors, at, within, marks), b = other?.box;
      if (other && other.found.length === found.length && b[1] === r0 && b[3] === r1 && b[2] - b[0] === c1 - c0 && isAlike(b)) twins.push(other);
    }
    single = one.box;
    if (twins.length === 1) pair = { box: one.box, twin: twins[0].box, sure: !one.atEdge && !twins[0].atEdge };
    const next = [...one.more].sort((a, b) => count.get(a) - count.get(b) || (a < b ? -1 : 1))[0];
    if (!next) break;
    colors.add(next);
  }
  return pair ?? { ...alone, box: single ?? alone.box };
}

// ---------- mouth ----------
const RARE = 0.08;                                             // its color covers less than this of what is painted
const UNDER = 0.4;                                             // how far under its eyes it's looked for, for each column they reach over
// The last row where a face with these eyes (their boxes) can have its mouth.
export const lowestMouth = eyes => Math.max(...eyes.map(q => q[3])) + 1 + Math.round(UNDER * (Math.max(...eyes.map(q => q[2])) - Math.min(...eyes.map(q => q[0])) + 1));

// Its mouth, one box, or null when that isn't certain. eyes: their boxes. It is the one spot of a color that covers little
// of the drawing right in the middle under two eyes: wider than one square and not higher than wide, with nothing but the
// large colors around it. Null when a second spot is in the middle too, or another one close under it: then it may be a nose.
export function mouthIn(art, eyes) {
  if (eyes.length !== 2) return null;
  const [left, right] = [...eyes].sort((a, b) => a[0] - b[0]), low = Math.max(left[3], right[3]), twice = left[0] + right[2];   // (twice the column in their middle)
  if (left[2] >= right[0] || left[1] > right[3] || right[1] > left[3]) return null;
  const { small } = readEyes(art, RARE), spots = [], wide = right[2] - left[0] + 1, top = Math.min(left[1], right[1]), bottom = lowestMouth(eyes);
  const isEye = (c, r) => eyes.some(([c0, r0, c1, r1]) => c >= c0 && c <= c1 && r >= r0 && r <= r1), cells = art.map((row, r) => [...row].map((ch, c) => (isEye(c, r) ? null : ch)));
  for (const all of spotsOf(cells)) {
    const [c, r] = all[0], ch = cells[r][c];
    if (!small.has(ch) || !all.some(([x, y]) => x >= left[0] && x <= right[2] && y >= top && y <= bottom)) continue;
    const next = all.flatMap(([x, y]) => AROUND.map(([dx, dy]) => (cells[y + dy] ?? [])[x + dx])), cs = all.map(q => q[0]), rs = all.map(q => q[1]);
    if (next.some(is => is === '.' || is === undefined)) continue;                 // (a stripe across it, or what is at its edge, is no mouth and no nose)
    // (plain: only large colors are around it)
    spots.push({ box: [Math.min(...cs), Math.min(...rs), Math.max(...cs), Math.max(...rs)], plain: next.every(is => is === ch || !small.has(is)) });
  }
  const [mouth, second] = spots.filter(({ box }) => 2 * box[0] <= twice && 2 * box[2] >= twice);
  if (!mouth?.plain || second) return null;
  const [c0, r0, c1, r1] = mouth.box, under = [c0 - 1, r1 + 1, c1 + 1, r1 + 2];
  if (c0 + c1 !== twice || c0 < left[0] || r0 <= low || c0 === c1 || r1 - r0 > c1 - c0 || r1 - r0 >= Math.max(2, wide / 5)) return null;
  return spots.some(({ box }) => box !== mouth.box && touches([box[0], box[2]], [under[0], under[2]]) && touches([box[1], box[3]], [under[1], under[3]])) ? null : mouth.box;
}

// ---------- what hangs down ----------
// The narrow stretches from the bottom up to the row where they join, or where one gets much wider than it is at its
// end. `later`: how many rows above the bottom another one may end.
function hangingDown(art, { later, wide, long, most }) {
  const painted = art.map(runs), last = painted.findLastIndex(row => row.length);
  if (last < 0) return [];
  let on = [], top = last + 1;
  for (let r = last; r >= 0 && r > last - long; r--) {
    const row = painted[r], under = on.map(part => row.filter(run => touches(run, part.at)));
    if (on.some((part, i) => under[i].length !== 1)) break;                        // (it ended, or splits: another kind of drawing)
    if (new Set(under.map(([run]) => run)).size < on.length) break;                // two of them join
    if (under.some(([run], i) => widthOf(run) > Math.max(wide, 0) || widthOf(run) > 2 * on[i].least + 2)) break;
    const begins = row.filter(run => !under.some(([one]) => one === run) && !(painted[r + 1] || []).some(below => touches(run, below)));
    if (begins.length + on.length !== row.length) break;
    if (begins.length && last - r > later) break;
    if (begins.some(run => widthOf(run) > wide)) break;
    on = on.map((part, i) => ({ ...part, at: under[i][0], least: Math.min(part.least, widthOf(under[i][0])), box: [Math.min(part.box[0], under[i][0][0]), r, Math.max(part.box[2], under[i][0][1]), part.box[3]] }))
      .concat(begins.map(run => ({ at: run, least: widthOf(run), box: [run[0], r, run[1], r] })));
    top = r;
  }
  return top > last || top === 0 || on.length > most ? [] : on.map(part => part.box).sort((a, b) => a[0] - b[0]);
}

// Its legs: { boxes, sure }. With fewer than two it isn't sure: one block at the bottom can be the body itself.
export function legsIn(art) {
  const boxes = hangingDown(art, { later: 2, wide: 8, long: 16, most: MOST.legs });
  const rows = boxes.map(box => box[3] - box[1] + 1), painted = art.filter(row => runs(row).length).length;
  return { boxes: boxes.length > 1 ? boxes : [], sure: boxes.length > 1 && Math.max(...rows) <= painted / 2 };
}
// What hangs from one that floats: the same, but they may end at different heights.
export function hangingIn(art) {
  const boxes = hangingDown(art, { later: art.length, wide: 6, long: 32, most: MOST.hanging });
  return { boxes: boxes.length > 1 ? boxes : [], sure: boxes.length > 1 };
}

// ---------- arms ----------
// What sticks out on both sides, and only that: { boxes, sure }, no boxes when it isn't clear. First what is as high and as large
// on both; without such a pair the one thing there is on each side, whatever it looks like. (On one side alone it's a tail, a pack or
// a nose as often as an arm.)
export function armsIn(art) {
  const none = { boxes: [], sure: false }, w = art[0].length, h = art.length, ends = art.map(row => { const all = runs(row); return all.length ? [all[0][0], all.at(-1)[1]] : null; });
  // On one side, `at(r)` how far in row r begins: the rows from r0 to r1 go at least two squares further out than the
  // rows above and under them, which are about even with the ones next to them. (One square is any round body.)
  const sticking = at => {
    const found = [], steps = (a, b) => Math.abs(at(a) - at(b)) || 0;             // (0 past the drawing's ends)
    for (let r = 2; r < h - 1; r++) {
      const above = at(r - 1) - at(r);
      if (!(above >= 2)) continue;
      let end = r;
      while (end + 1 < h && at(end + 1) <= at(r)) end++;
      const least = Math.min(above, at(end + 1) - at(end)), bent = Math.max(steps(r - 2, r - 1), steps(end + 1, end + 2));
      if (least >= 2 && bent < least) found.push({ r0: r, r1: end, from: Math.min(at(r), at(end)), to: Math.min(at(r - 1), at(end + 1)) - 1 });
    }
    return found.filter(q => q.to - q.from + 1 <= Math.max(3, w / 4) && q.r1 - q.r0 + 1 <= Math.max(1, h / 2));
  };
  const left = sticking(r => ends[r]?.[0] ?? NaN), right = sticking(r => (ends[r] ? w - 1 - ends[r][1] : NaN));
  // (A round body has some too, with its arms on them: the innermost.)
  const innermost = all => all.filter(a => !all.some(b => b !== a && b.r0 >= a.r0 && b.r1 <= a.r1)), pairs = left.flatMap(a => right.filter(b => a.r0 === b.r0 && a.r1 === b.r1 && a.to - a.from === b.to - b.from).map(b => ({ ...a, two: [a, b] })));
  const inner = pairs.length ? innermost(pairs).map(q => q.two) : innermost(left).flatMap(a => innermost(right).map(b => [a, b]));
  if (inner.length !== 1) return none;
  const [[a, b]] = inner;
  return { boxes: [[a.from, a.r0, a.to, a.r1], [w - 1 - b.to, b.r0, w - 1 - b.from, b.r1]], sure: true };
}

// ---------- head ----------
// Where a hat sits: { cols, top, sure }. From the top down the first row whose widest stretch is at least half of the
// widest one above its eyes, so ears, horns and an antenna don't count. eyes: their boxes.
export function headOf(art, eyes = []) {
  const first = Math.max(0, art.findIndex(row => widest(row))), eye = eyes.length ? Math.min(...eyes.map(box => box[1])) : Math.round(art.length / 3);
  const end = Math.max(first, Math.min(art.length - 1, eye)), wide = r => { const run = widest(art[r]); return run ? widthOf(run) : 0; };
  let most = 0, top = first;
  for (let r = first; r <= end; r++) most = Math.max(most, wide(r));
  while (top < end && wide(top) < most / 2) top++;
  const a = widest(art[top]) || [0, art[0].length - 1], b = widest(art[top + 1] || '') || a;
  return { cols: [Math.min(a[0], b[0]), Math.max(a[1], b[1])], top, sure: eyes.length > 0 && top - first <= 1 };
}

// ---------- a body under a head ----------
// The body's stretch in each row: the one in the middle (a column) of all that is colored, since a row can have several (a tail beside
// it), else the widest one, or of two as wide the one nearer the middle.
export function trunkOf(art, middle) {
  const off = ([a, b]) => Math.abs((a + b) / 2 - middle);
  return art.map(row => { const all = runs(row); return all.find(([a, b]) => a - 0.5 <= middle && middle <= b + 0.5) ?? all.sort((p, q) => widthOf(q) - widthOf(p) || off(p) - off(q))[0]; });
}
// Whether row r is under a head (widths: how wide each row of a trunk is): at least two columns narrower than the widest row above
// it. A round body gets narrower too, but goes on with it to the bottom. So under a head it either
//   isNotch     gets narrower at once (the row over it has at most two columns less than the head: a bowl and a balloon get
//               narrower bit by bit) and by more than any round body: by two columns less than a straight line from the head to
//               a row further down, or
//   isStraight  stays as wide from there on: at least four rows, no fewer than it took from the head to there, and at most a
//               quarter of all from there on are narrower again.
export function isUnderHead(widths, r) {
  const wide = widths[r], last = widths.findLastIndex(Boolean), head = range(0, r - 1).reduce((a, b) => (widths[b] >= widths[a] ? b : a), 0);   // (the last row of the widest above r)
  if (!wide || wide > widths[head] - 2) return false;
  const isNotch = widths[r - 1] >= widths[head] - 2 && range(r + 1, last).some(b => (widths[head] * (b - r) + widths[b] * (r - head)) / (b - head) - wide >= 2);
  const under = widths.slice(r, last + 1), less = under.filter(n => n < wide).length;
  return isNotch || under.length - less >= Math.max(4, r - head, 3 * less);
}
// The first row of the body under a head whose face goes down to row `face`. A chin that goes on getting narrower in the next rows is
// the head's. Without a body it's all head: a creature that is one round thing with a face on it.
export function bodyUnder(art, face) {
  const all = art.flatMap(runs).flat(), widths = trunkOf(art, (Math.min(...all) + Math.max(...all)) / 2).map(run => (run ? widthOf(run) : 0));
  const under = range(face + 1, art.length - 1).filter(r => isUnderHead(widths, r));
  return under.find(r => widths.slice(r, r + 4).every(n => !n || n >= widths[r])) ?? under[0] ?? art.length;
}

// ---------- after a change ----------
// The parts of a view that are found by themselves ("auto"), looked for once more: for the editor after a stroke, a
// fill, a moved selection or another kind of body. was: the source before it. When the drawing is still the same,
// nothing is looked for; with another kind only what that is about, its legs and what hangs from it.
export function foundAgain(source, view = 'front', was = null) {
  const drawn = viewOf(source, view), before = was && viewOf(was, view)?.art, painted = drawn?.art !== before;
  if (!drawn || (!painted && was.kind === source.kind)) return source;
  const { art } = drawn, found = {
    legs: () => (source.kind === 'legs' ? legsIn(art).boxes : []),
    hanging: () => (source.kind === 'floats' ? hangingIn(art).boxes : []),
    ...(painted && { eyes: () => eyesAgain(art, drawn.eyes.boxes, before), arms: () => armsIn(art).boxes }),
  };
  let next = drawn;
  for (const [part, look] of Object.entries(found)) {
    if (drawn[part].how !== 'auto') continue;
    const boxes = look();
    if (boxes.join('|') === drawn[part].boxes.join('|')) continue;
    const { turn, ...rest } = drawn[part];                                         // (a dot belongs to the arm that was there)
    next = { ...next, [part]: { ...rest, boxes } };
  }
  return next === drawn ? source : { ...source, [view]: next };
}
// The eyes that were found, each where it is now. One with nothing painted on it or right beside it stays as it is.
// before: the drawing until then, or null.
function eyesAgain(art, boxes, before) {
  const drawing = readEyes(art), { W, squares } = drawing, looked = new Set();
  const untouched = ([c0, r0, c1, r1]) => before?.length === art.length && before[0].length === W
    && range(Math.max(0, r0 - 1), Math.min(art.length - 1, r1 + 1)).every(r => art[r].slice(Math.max(0, c0 - 1), c1 + 2) === before[r].slice(Math.max(0, c0 - 1), c1 + 2));
  return boxes.map(box => {
    if (untouched(box)) return box;
    // Any square of the old eye that still is part of one. (Those of one color side by side all give the same.)
    const [c0, r0, c1, r1] = box;
    for (const r of range(r0, r1)) for (const c of range(c0, c1)) {
      const at = r * W + c, ch = squares[at];
      if (looked.size >= TRIES) return box;
      if (!canBe(drawing, at) || looked.has(at) || (c > c0 && squares[at - 1] === ch) || (r > r0 && squares[at - W] === ch)) continue;
      const eye = eyeIn(drawing, c, r);
      if (eye.twin) return eye.box;
      looked.add(at);
    }
    return box;
  }).filter((box, i, all) => all.findIndex(b => b.join() === box.join()) === i);
}
