// The picture of the lying snow. Each heap of the field (field.js) has a small canvas of its own, one pixel per unit, that is drawn again only
// when the field says that something about it changed (`dirty`); when that may wait (`waits`: it was trodden on, or grew), not before the last time
// is a moment ago. Into the frame it goes as it is, S page pixels per unit. It is kept in the heap's `strip`: { canvas, ctx, tall, sunk, bare, at, wall },
// tall being how many units of each column are drawn, bare that this is none, at and wall when it was drawn (by the runtime's clock and by the wall's).
import { env, hash } from '../core.js';

// A heap's picture: a row of pixels for each unit it can be high, the highest first, and under them one for the line of shadow where it lies.
// White on top, a shaded pixel under each step down to the right (the light comes from the left), bluish inside. A print is a little in the shade.
function draw(heap, kind, now, wall) {
  const { n, max, trod } = heap, { colors } = kind;
  if (!heap.strip) { const canvas = document.createElement('canvas'); heap.strip = { canvas, ctx: canvas.getContext('2d'), tall: new Uint8Array(0), sunk: new Uint8Array(0), bare: true, at: 0, wall: 0 }; }
  const { strip } = heap, { canvas, ctx } = strip;
  strip.at = now; strip.wall = wall;
  if (canvas.width !== n || canvas.height !== max + 1) { canvas.width = n; canvas.height = max + 1; }   // (which also wipes it)
  else ctx.clearRect(0, 0, n, max + 1);
  const tall = measure(heap, kind), color = (c, units) => {
    if (units > tall[c] || !tall[c]) return null;
    if (units === 0) return colors.deep;
    if (units === tall[c]) return inShade(strip, trod, c, n) ? colors.print : colors.top;
    return units === tall[c] - 1 && c + 1 < n && tall[c + 1] < tall[c] ? colors.shade : colors.body;
  };
  for (let row = 0; row <= max && !strip.bare; row++) for (let from = 0, c = 0, was = null; c <= n; c++) {
    const next = c < n ? color(c, max - row) : null;
    if (next === was) continue;
    if (was) { ctx.fillStyle = was; ctx.fillRect(from, row, c - from, 1); }
    from = c; was = next;
  }
  heap.dirty = false;
}

// How many units of each column are drawn. What lies there is evened out with the columns around it, so that it is a soft mound and not a
// fence of single columns, and has small lumps of its own. But never much more than what lies there, and nothing where it can't be seen. Where
// less may be drawn than it can be high, all of it is lower: mounds there, too, and no flat bar. All that as if nobody had walked on it: how far it is
// pressed down (`sunk`, whole units, softly from one column to the next) comes off after that, but for the last unit.
function measure(heap, { mounds: { even, lumps, wide, more } }) {
  const { strip, n, max, h, show, limit, trod, seed, first } = heap;
  if (strip.tall.length !== n) { strip.tall = new Uint8Array(n); strip.sunk = new Uint8Array(n); }
  strip.bare = true;
  const { tall, sunk } = strip;
  for (let c = 0; c < n; c++) {
    let units = 0, may = 0, of = 0;
    if (show[c] && h[c]) for (let d = -even; d <= even; d++) {
      const k = c + d, weight = even + 1 - Math.abs(d), there = k >= 0 && k < n;
      if (there && !show[k]) continue;                     // (behind a window it goes on as it is here)
      of += weight; if (there) { units += weight * (h[k] + trod[k]); may += weight * limit[k]; } else may += weight * max;
    }
    const around = of ? (units / of + (lump(seed, (first + c) / wide) - 0.5) * 2 * lumps) * may / (of * max) + 0.35 : 0;
    tall[c] = Math.max(0, Math.min(limit[c], Math.floor(Math.min(h[c] + trod[c] + more, around))));
    if (c > 1 && tall[c] === tall[c - 2] && show[c - 1] && tall[c] <= limit[c - 1]) tall[c - 1] = tall[c];     // (no single tooth or gap)
    if (tall[c]) strip.bare = false;
  }
  for (let c = 0; c < n; c++) sunk[c] = Math.max(0, Math.min(Math.round(((trod[c - 1] ?? trod[c]) + 2 * trod[c] + (trod[c + 1] ?? trod[c])) / 4), tall[c] - 1));
  for (let c = 0; c < n; c++) tall[c] -= sunk[c];
  for (let c = 1; c < n - 1; c++) if (trod[c - 1] || trod[c] || trod[c + 1]) {      // (nor a single tooth or gap at a print's edge)
    const l = tall[c - 1], r = tall[c + 1], low = Math.min(l, r), high = Math.max(l, r);
    if (tall[c] > high && high) tall[c] = high; else if (tall[c] < low) tall[c] = Math.min(low, tall[c] + sunk[c]);
  }
  return tall;
}
// Whether a column lies in the shade: it is lower for being trodden on, and more so than most of the snow around it. (Not where all of it is.)
function inShade({ sunk }, trod, c, n) {
  if (!sunk[c]) return false;
  let around = 0;
  for (let d = -5; d <= 5; d++) around += trod[Math.min(n - 1, Math.max(0, c + d))];
  return trod[c] > around / 11 * 1.25 + 0.05;
}
// A soft wave from 0 to 1 through numbers that only depend on the place.
function lump(seed, at) {
  const i = Math.floor(at), t = at - i, soft = t * t * (3 - 2 * t);
  return hash(seed, i, 5) * (1 - soft) + hash(seed, i + 1, 5) * soft;
}

// All of them, where their edges are now. `wall`: the time of day by which the snow grows and melts (a test or a picture lets hours of it go by in a few frames).
export function drawHeaps(field, now, wall) {
  const { S, kind } = field, { pause } = kind.mounds, { ctx } = env;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const heap of field.heaps.values()) {
    if (!heap.n) continue;
    const { strip } = heap;
    if (!strip || (heap.dirty && !(heap.waits && now - strip.at < pause && wall - strip.wall < pause))) { draw(heap, kind, now, wall); field.drawn++; }
    if (heap.strip.bare) continue;
    put(ctx, heap, S, 0, heap.n, 0);
    glint(ctx, heap, S, now, kind);
  }
  ctx.restore();
}

// Its columns [from, to) from row `row` down, and the line of shadow: thinner than a unit, over the lowest row. (Snow that hangs in the air
// because its window is gone lies on nothing.)
function put(ctx, { strip: { canvas }, x0, y, max, goneAt }, S, from, to, row) {
  const x = Math.round(x0) + from * S, bottom = Math.round(y), line = Math.max(1, Math.round(S / 3));
  ctx.drawImage(canvas, from, row, to - from, max - row, x, bottom - (max - row) * S, (to - from) * S, (max - row) * S);
  if (goneAt == null) ctx.drawImage(canvas, from, max, to - from, 1, x, bottom - line, (to - from) * S, line);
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

// Now and then a grain of it catches the light. Which one, and how far it is with that, the time says: nothing is drawn for its sake.
function glint(ctx, heap, S, now, { glints: { every, chance }, colors }) {
  const turn = Math.floor(now / every), c = Math.floor(hash(heap.seed, turn, 2) * heap.n), tall = heap.strip.tall[c];
  if (tall < 2 || hash(heap.seed, turn, 3) >= chance) return;
  const x = Math.round(heap.x0) + c * S, y = Math.round(heap.y) - tall * S, big = Math.abs((now % every) / every - 0.5) < 0.25;
  ctx.fillStyle = colors.glint;
  ctx.fillRect(x, big ? y - S : y, S, big ? 3 * S : S);
  if (big) ctx.fillRect(x - S, y, 3 * S, S);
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
