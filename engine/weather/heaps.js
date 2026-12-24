// The picture of the lying snow. Each heap of the field (field.js) has a small canvas of its own, two pixels per unit each way: snow is finer than whoever stands in it. It is
// drawn again only when the field says that something about it changed (`dirty`); when that may wait (`waits`: it was trodden on, or grew), not before the last time
// is a moment ago. Into the frame it goes as it is, half a unit per pixel. It is kept in the heap's `strip`: { canvas, ctx, fine, over, sunk, bare, at, wall },
// fine being how many halves of a unit are drawn on each half of a column, white how many of those the light falls on, over how many hang over the edge there, sunk how many a column is pressed down, bare that this
// is none, at and wall when it was drawn (by the runtime's clock and by the wall's), since after how many losses.
import { env, clamp, hash } from '../core.js';
import { keeps } from '../lost.js';
import { wave } from './field.js';

// A half of a unit isn't always a whole pixel of the page: a box from (x1, y1) to (x2, y2) on the screen's own pixels.
export function box(ctx, x1, y1, x2, y2) {
  const dpr = globalThis.devicePixelRatio || 1, on = v => Math.round(v * dpr) / dpr, left = on(x1), top = on(y1);
  ctx.fillRect(left, top, on(x2) - left, on(y2) - top);
}

let lost = 0;                                              // how often the browser has lost the pictures: those from before that are made again
keeps(() => { lost++; });

const OVER = 2;                                            // how many halves of a unit it hangs over the edge at most

// A heap's picture: a row of pixels for each half unit it can be high, the highest first, then those that hang over the edge.
// (No line under it: that looks like something drawn.) White on top, deeper down in one place than in another, bluish inside, paler where it runs out. A print is a little in the shade.
function draw(heap, kind, now, wall) {
  const { n, max, trod } = heap, { colors } = kind, wide = 2 * n, high = 2 * max, rows = high + OVER;
  if (!heap.strip) { const canvas = document.createElement('canvas'); heap.strip = { since: lost, canvas, ctx: canvas.getContext('2d'), fine: new Uint8Array(0), white: new Uint8Array(0), over: new Uint8Array(0), sunk: new Uint8Array(0), bare: true, at: 0, wall: 0 }; }
  const { strip } = heap, { canvas, ctx } = strip;
  strip.at = now; strip.wall = wall;
  if (canvas.width !== wide || canvas.height !== rows || strip.since !== lost) { canvas.width = wide; canvas.height = rows; strip.since = lost; }   // (which also wipes it)
  else ctx.clearRect(0, 0, wide, rows);
  const fine = measure(heap, kind), { over, white } = strip, top = k => (k < 0 || k >= wide ? 0 : fine[k]), color = (k, row) => {
    const tall = fine[k], level = high - row;                // (1: right on the edge, 0 and less: over it)
    if (level > tall || !tall) return null;
    if (level < 1) return 1 - level > over[k] ? null : colors.body;
    if (tall === 1) return top(k - 1) && top(k + 1) ? colors.top : colors.thin;
    if (level === tall && inShade(strip, trod, k >> 1, n)) return colors.print;
    return level > tall - white[k] ? colors.top : colors.body;
  };
  for (let row = 0; row < rows && !strip.bare; row++) for (let from = 0, k = 0, was = null; k <= wide; k++) {
    const next = k < wide ? color(k, row) : null;
    if (next === was) continue;
    if (was) { ctx.fillStyle = was; ctx.fillRect(from, row, k - from, 1); }
    from = k; was = next;
  }
  heap.dirty = false;
}

// How much of each half column is drawn. The first snow is a dusting: specks where it came down. The more there is, the more it is evened out with the columns around it to soft mounds
// with small lumps of their own, whose sides never rise by more than half a unit at a time (but at the end of what can be seen of it). But never much more than what lies there, and
// nothing where it can't be seen. Where less may be drawn than it can be high, all of it is lower: mounds there, too, and no flat bar. All that as if nobody had walked on it: how far
// it is pressed down (`sunk`, softly from one column to the next) comes off after that, but for the last bit. Where it is deep some of it hangs over the edge (`over`; at the bottom of the screen there is none to hang over), so that no ruler has drawn its lower side.
// The light comes from the left: slopes on that side are `white` further down, and how far has soft waves of its own.
let soft = new Float32Array(0);
function measure(heap, { mounds: { even, dusts, grain, lumps, more, light, over: hangs } }) {
  const { strip, owner, n, max, h, show, limit, trod, seed, first } = heap, wide = 2 * n;
  if (strip.fine.length !== wide) { strip.fine = new Uint8Array(wide); strip.white = new Uint8Array(wide); strip.over = new Uint8Array(wide); strip.sunk = new Uint8Array(n); }
  if (soft.length < n) soft = new Float32Array(n + 64);
  strip.bare = true;
  const { fine, white, over, sunk } = strip;
  for (let c = 0; c < n; c++) {
    let units = 0, may = 0, of = 0;
    if (show[c]) for (let d = -even; d <= even; d++) {
      const k = c + d, weight = even + 1 - Math.abs(d), there = k >= 0 && k < n;
      if (there && !show[k]) continue;                     // (behind a window it goes on as it is here)
      of += weight; if (there) { units += weight * (h[k] + trod[k]); may += weight * limit[k]; } else may += weight * max;
    }
    soft[c] = of ? units / of * may / (of * max) : 0;
  }
  for (let k = 0; k < wide; k++) {
    const c = k >> 1, near = clamp(k & 1 ? c + 1 : c - 1, 0, n - 1), lies = h[c] + trod[c], place = 2 * first + k;
    if (!show[c] || !lies || !limit[c]) { fine[k] = 0; continue; }
    const even = 0.75 * soft[c] + 0.25 * (show[near] ? soft[near] : soft[c]), deep = clamp(even / dusts, 0, 1);
    let rough = 0;
    for (let i = 0; i < lumps.length; i++) rough += (wave(seed, place / lumps[i][0], 5 + i) - 0.5) * lumps[i][1];
    const units = (1 - deep) * Math.min(lies, dusts) + deep * (even + rough), bit = (1 - deep) * wave(seed, place / grain, 9) + deep * 0.6;
    fine[k] = clamp(Math.floor(Math.min(2 * units + bit, 2 * (lies + more))), 0, 2 * limit[c]);
  }
  // Snow slides off what is steeper, and no speck stands on the snow, nor is a hole left in it, half a column wide.
  for (let k = 1; k < wide; k++) if (show[k - 1 >> 1]) fine[k] = Math.min(fine[k], fine[k - 1] + 1);
  for (let k = wide - 2; k >= 0; k--) if (show[k + 1 >> 1]) fine[k] = Math.min(fine[k], fine[k + 1] + 1);
  for (let k = 1; k < wide - 1; k++) {
    const l = fine[k - 1], r = fine[k + 1], low = Math.min(l, r), high = Math.max(l, r);
    if (fine[k] > 1 && fine[k] > high) fine[k] = Math.max(1, high); else if (low > 1 && fine[k] < low && show[k >> 1]) fine[k] = low;
  }
  for (let k = 0; k < wide; k++) {
    const place = 2 * first + k, deep = Math.min(fine[k], fine[Math.max(0, k - 3)], fine[Math.min(wide - 1, k + 3)]) / 2, before = k ? over[k - 1] : 0;
    const may = deep < hangs.from || owner === 'floor' ? 0 : clamp(Math.floor(hangs.deep * (deep - hangs.from) + hangs.uneven * wave(seed, place / hangs.long, 11)), 0, OVER);
    // (It changes by half a unit at a time, and never for one or two pixels.)
    over[k] = k && may !== before && k % 3 === 0 ? before + Math.sign(may - before) : before;
    const slope = fine[Math.min(wide - 1, k + 3)] - fine[Math.max(0, k - 3)];
    white[k] = clamp(Math.floor(light.least + light.uneven * wave(seed, place / light.long, 13) + clamp(slope, -light.slope, light.slope)), 1, Math.max(1, fine[k] - 1));
  }
  for (let c = 0; c < n; c++) sunk[c] = Math.max(0, Math.round(((trod[c - 1] ?? trod[c]) + 2 * trod[c] + (trod[c + 1] ?? trod[c])) / 2));
  for (let k = 0; k < wide; k++) if (fine[k]) { fine[k] -= Math.min(sunk[k >> 1], fine[k] - 1); strip.bare = false; }
  // (Nor does anything half a column wide stand up beside a print.)
  for (let k = 1; k < wide - 1; k++) { const high = Math.max(fine[k - 1], fine[k + 1]); if (fine[k] > 1 && fine[k] > high) fine[k] = Math.max(1, high); }
  return fine;
}
// Whether a column lies in the shade: it is lower for being trodden on, and more so than most of the snow around it. (Not where all of it is.)
function inShade({ sunk }, trod, c, n) {
  if (!sunk[c]) return false;
  let around = 0;
  for (let d = -5; d <= 5; d++) around += trod[Math.min(n - 1, Math.max(0, c + d))];
  return trod[c] > around / 11 * 1.25 + 0.05;
}

// All of them, where their edges are now. `wall`: the time of day by which the snow grows and melts (a test or a picture lets hours of it go by in a few frames).
export function drawHeaps(field, now, wall) {
  const { S, kind } = field, { pause } = kind.mounds, { ctx } = env;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const heap of field.heaps.values()) {
    if (!heap.n) continue;
    const { strip } = heap;
    if (!strip || strip.since !== lost || (heap.dirty && !(heap.waits && now - strip.at < pause && wall - strip.wall < pause))) { draw(heap, kind, now, wall); field.drawn++; }
    if (heap.strip.bare) continue;
    put(ctx, heap, S, 0, heap.n, 0);
    glint(ctx, heap, S, now, kind);
  }
  ctx.restore();
}

// Its columns [from, to) from row `row` down, with what hangs over the edge.
function put(ctx, { strip: { canvas }, x0, y, max }, S, from, to, row) {
  const high = max + OVER / 2 - row;
  ctx.drawImage(canvas, 2 * from, 2 * row, 2 * (to - from), 2 * high, Math.round(x0) + from * S, Math.round(y) - (max - row) * S, (to - from) * S, high * S);
}

// The snow again between two places on the page, over what stands in it there.
export function drawOver({ S }, heap, x1, x2) {
  if (!heap.strip || heap.strip.bare) return;
  const from = Math.max(0, Math.floor((x1 - heap.x0) / S)), to = Math.min(heap.n, Math.ceil((x2 - heap.x0) / S)), { ctx } = env;
  if (to <= from) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  put(ctx, heap, S, from, to, 0);
  ctx.restore();
}

// Once in a while a grain of it catches the light. Which one, and how far it is with that, the time says: nothing is drawn for its sake.
function glint(ctx, heap, S, now, { glints: { every, chance }, colors }) {
  const turn = Math.floor(now / every), k = Math.floor(hash(heap.seed, turn, 2) * 2 * heap.n), tall = heap.strip.fine[k];
  if (tall < 3 || hash(heap.seed, turn, 3) >= chance) return;
  const half = S / 2, x = Math.round(heap.x0) + k * half, y = Math.round(heap.y) - tall * half, part = now % every / every * every / 1000;       // (seconds)
  if (part > 0.7) return;
  const big = Math.abs(part - 0.35) < 0.18;
  ctx.fillStyle = colors.glint;
  if (big) { box(ctx, x - half, y, x + S, y + half); box(ctx, x, y - half, x + half, y + S); }
  ctx.fillStyle = big ? colors.top : colors.glint;
  box(ctx, x, y, x + half, y + half);
}

// Whoever stands in the snow has its lowest row in front of the feet, and one that is in it deeper as many rows as deep(me) says, as far as so many are drawn there.
// (Only there: somebody flying past isn't crossed by a white line.)
export function drawFeetRow(field, cast, deep = () => 1) {
  const { ctx } = env;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const heap of field.heaps.values()) if (heap.strip && !heap.strip.bare) for (const me of cast) {
    feet(ctx, heap, field.S, me, deep(me));
    for (const baby of me.babies ?? []) feet(ctx, heap, field.S, baby.c, 1);
  }
  ctx.restore();
}
function feet(ctx, heap, S, { y, rot, bbox }, rows) {
  if (!bbox || Math.abs(y - heap.y) >= 1) return;
  // (Its box is that of its drawing before it is turned: head first in the snow it is as wide as it is high.)
  const more = rows > 1 && rot ? Math.max(0, (bbox.b - bbox.t) - (bbox.r - bbox.l)) / 2 * Math.abs(Math.sin(rot)) : 0;
  const from = Math.max(0, Math.floor((bbox.l - more - heap.x0) / S)), to = Math.min(heap.n, Math.ceil((bbox.r + more - heap.x0) / S));
  if (to > from) put(ctx, heap, S, from, to, heap.max - Math.min(heap.max, rows));
}
