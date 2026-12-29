// A place on a page, with clipping, moving obstructions, and room for the head and the legs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cutsNear, freeSpan } from '../web/page-world.js';

const MIN_BODY = 7, TALL_BODY = 16, ROOM_CAP = 40;
const without = (pieces, l, r) => pieces.flatMap(([a, b]) =>
  r <= a || l >= b ? [[a, b]] : [[a, l], [r, b]].filter(([x, y]) => y > x));

// The full search, including the late width check.
function plain(cuts, clip, floor, item, x1, x2, y, s, legs, skip, ownLines = []) {
  const low = y - MIN_BODY * s, tall = y - TALL_BODY * s, bottom = y + legs;
  if (!clip || tall < clip.t || y > clip.b || y > floor.y) return null;
  // Inside a card, a button or an image, a companion stays inside it: its head doesn't poke out of the top.
  const frame = item.frame?.vis ? item.frame.now.top : -Infinity;
  if (low < frame) return null;
  let pieces = [[x1, x2]];
  const moving = [], above = [];
  const across = q => q.r > x1 && q.l < x2;
  const inBand = (q, top) => q.b > top && q.t < bottom && across(q);
  const sort = (q, still) => {
    if (still ? inBand(q, low) : inBand(q, tall)) { if (still) pieces = without(pieces, q.l, q.r); else moving.push(q); }
    else if (q.b <= y + 1 && q.b > y - ROOM_CAP * s && across(q)) above.push(q);
  };
  for (const q of ownLines) sort(q, true);
  for (const c of cuts) if (!skip(c)) sort(c, c.ctx === item.ctx);
  let best = null;
  for (const p of pieces) if (!best || p[1] - p[0] > best[1] - best[0]) best = p;
  if (!best) return null;
  let [a, b] = best;
  if (a < clip.l) return null;
  b = Math.min(b, clip.r);
  for (const c of moving) {
    if (c.r <= a || c.l >= b) continue;
    if (c.l <= a) return null;
    b = c.l;
  }
  if (b - a < 18 * s) return null;
  let room = Math.min(y - clip.t, y - frame, ROOM_CAP * s);
  for (const q of above) if (q.r > a && q.l < b) room = Math.min(room, y - q.b);
  return { a, b, room: Math.floor(room) };
}

test('the same places on 400 pages as with every obstruction tried at each place', () => {
  let seed = 41;
  const pick = n => (seed = seed * 48271 % 2147483647) % n;
  for (let page = 0; page < 400; page++) {
    const width = 300 + pick(2000), height = 300 + pick(2000);
    const floor = { y: height - pick(60) };
    const rect = () => {
      const l = pick(width), t = pick(height);
      return { l, t, r: Math.min(width, l + 1 + pick(400)), b: Math.min(height, t + 1 + pick(180)), ctx: pick(3) };
    };
    const cuts = Array.from({ length: 10 + pick(180) }, rect), near = cutsNear(cuts, { width, height });
    const pages = [[], []];
    for (const q of cuts) {
      const clip = { l: pick(40), t: pick(40), r: width - pick(40), b: height };
      const s = 2 + pick(7), legs = pick(2) * s * 3;
      const item = { ctx: q.ctx, frame: pick(4) ? null : { vis: true, now: { top: q.t - pick(200) } } };
      const args = [clip, floor, item, q.l - pick(40), q.r + pick(100), q.t, s, legs, c => c === q, [rect(), rect()]];
      pages[0].push(plain(cuts, ...args));
      pages[1].push(freeSpan(near, ...args));
    }
    assert.deepEqual(pages[1], pages[0], 'page ' + page);
  }
});

test('counts of obstruction comparisons on grids of small and large pictures', () => {
  for (const [n, wider] of [[100, 1424], [500, 16020], [1000, 35600]]) for (const width of [48, 96]) {
    const clip = { l: 0, t: 0, r: 25 * (width + 2), b: 1200 }, floor = { y: 1180 };
    const cuts = Array.from({ length: n }, (_, i) => {
      const l = i % 25 * (width + 2), t = 100 + Math.floor(i / 25) * 25;
      return { l, t, r: l + width, b: t + 24 };
    });
    let before = 0, after = 0;
    const near = cutsNear(cuts, { width: clip.r, height: clip.b });
    for (const q of cuts) {
      const args = [clip, floor, q, q.l + 3, q.r - 3, q.t, 4, 0];
      const was = plain(cuts, ...args, c => { before++; return c === q; });
      assert.deepEqual(freeSpan(near, ...args, c => { after++; return c === q; }), was);
    }
    assert.equal(before, n * n);
    assert.equal(after, width === 48 ? 0 : wider, `${n} pictures of width ${width}: ${before} to ${after}`);
  }
});
