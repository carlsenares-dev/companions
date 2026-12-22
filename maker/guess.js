// What can be found in a painted drawing without asking: its eyes from one tap, its legs, arms and hanging
// parts, and where a hat sits. Each says whether it's sure; an editor only asks when it isn't, and everything
// can be corrected (source.js). Boxes are [first column, first row, last column, last row], both ends included.
// Pure: an art is a list of rows of letters, "." is nothing.
//
// How often they are right, on the companions of companions/ with their limbs and eyes painted in
// (node tools/lib/painted-companions.mjs; "near": all of it within one square):
//   eyes from one tap   of 112: 67 right, 32 near, 13 wrong. Sure 102 times, 96 of them right or near
//   legs                of 81: 76 right, 5 wrong. Always sure. (Of 41 without legs 9 have something that looks like
//                       some: tentacles, a skirt. It's only asked for a drawing that should have legs.)
//   arms                of 40: 15 right, 6 near, 1 wrong, 18 not found. Of 82 without arms at their sides 3 get some
//   where a hat sits    of 111: 50 right, 46 near, 15 wrong (its middle and its row). Sure 60 times, 55 right or near
// Hanging parts have nothing there to compare with.

import { LARGEST, MOST } from '../engine/made-source.js';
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
const widest = row => runs(row).reduce((best, run) => (!best || widthOf(run) > widthOf(best) ? run : best), null);
const touches = ([a, b], [c, d]) => a <= d && c <= b;

// ---------- eyes ----------
const SMALL = 0.08;                                            // an eye's colors each cover less than this of what is painted

// The eye at a tapped square: { box, twin, sure }, or null where nothing is painted. It grows from there, one color
// after the other that touches it, over those that each cover little of the drawing. Of what it could be then it's the
// largest that isn't too large for an eye and is there a second time beside it. twin: that one, or null.
export function eyeAt(art, [c, r]) {
  if (!SOLID(art[r]?.[c])) return null;
  const count = new Map(), W = art[0].length, H = art.length;
  let all = 0;
  for (const row of art) for (const ch of row) if (ch !== '.') { count.set(ch, (count.get(ch) || 0) + 1); all++; }
  if (count.get(art[r][c]) >= SMALL * all) return { box: [c, r, c, r], twin: null, sure: false };
  // All squares of these colors that hang together with this one: { box, seen, beside: the other colors around it }.
  const grown = (colors, c0, r0) => {
    const seen = new Set(), beside = new Set(), next = [[c0, r0]], box = [c0, r0, c0, r0];
    while (next.length) {
      const [x, y] = next.pop(), key = y * LARGEST + x, ch = art[y]?.[x];
      if (!SOLID(ch) || seen.has(key)) continue;
      if (!colors.has(ch)) { if (count.get(ch) < SMALL * all) beside.add(ch); continue; }
      seen.add(key);
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
      next.push([x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]);
    }
    return { box, seen, beside };
  };
  const fits = ([c0, r0, c1, r1]) => c1 - c0 < Math.max(4, W / 4) && r1 - r0 < Math.max(5, H / 3);
  // The same one elsewhere on its rows: as large, with as many squares.
  const twinsOf = ({ box, seen }, colors) => {
    const known = new Set(seen), twins = [];
    for (let x = 0; x < W; x++) for (let y = box[1]; y <= box[3]; y++) {
      if (known.has(y * LARGEST + x) || !colors.has(art[y][x])) continue;
      const other = grown(colors, x, y);
      for (const key of other.seen) known.add(key);
      if (other.box[1] === box[1] && other.box[3] === box[3] && other.box[2] - other.box[0] === box[2] - box[0] && other.seen.size === seen.size) twins.push(other.box);
    }
    return twins;
  };
  const colors = new Set([art[r][c]]);
  let one = grown(colors, c, r), single = one.box, pair = null;
  while (fits(one.box)) {
    single = one.box;
    const twins = twinsOf(one, colors);
    if (twins.length === 1) pair = { box: one.box, twin: twins[0] };
    const more = [...one.beside].sort((a, b) => count.get(a) - count.get(b) || (a < b ? -1 : 1))[0];
    if (!more) break;
    colors.add(more);
    one = grown(colors, c, r);
  }
  return pair ? { ...pair, sure: true } : { box: single, twin: null, sure: false };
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
// What sticks out on both sides at the same height, and only that: { boxes, sure }, no boxes when it isn't clear.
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
  const pairs = left.flatMap(a => right.filter(b => a.r0 === b.r0 && a.r1 === b.r1 && a.to - a.from === b.to - b.from).map(b => [a, b]));
  // (A round body has some too, with its arms on them: the innermost.)
  const inner = pairs.filter(([a]) => !pairs.some(([b]) => b !== a && b.r0 >= a.r0 && b.r1 <= a.r1));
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

// ---------- after a change ----------
// The parts of a view that are found by themselves ("auto"), looked for once more: for the editor after a stroke, a
// fill or a moved selection. was: the source before it. When the drawing is still the same, nothing is looked for.
export function foundAgain(source, view = 'front', was = null) {
  const drawn = viewOf(source, view);
  if (!drawn || drawn.art === (was && viewOf(was, view))?.art) return source;
  const found = {
    eyes: () => drawn.eyes.boxes.map(([c0, r0, c1, r1]) => {
      // (Any square of the old eye that still is part of one.)
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const eye = eyeAt(drawn.art, [c, r]); if (eye && (eye.twin || eye.sure)) return eye.box; }
      return [c0, r0, c1, r1];
    }).filter((box, i, all) => all.findIndex(b => b.join() === box.join()) === i),
    legs: () => (source.kind === 'legs' ? legsIn(drawn.art).boxes : []),
    arms: () => armsIn(drawn.art).boxes,
    hanging: () => (source.kind === 'floats' ? hangingIn(drawn.art).boxes : []),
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
