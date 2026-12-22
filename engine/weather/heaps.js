// The picture of the lying snow. Each heap of the field (field.js) has a small canvas of its own, one pixel per unit, that is drawn again only
// when the field says that something about it changed (`dirty`). Into the frame it goes as it is, S page pixels per unit. It is kept in the
// heap's `strip`: { canvas, ctx, tall, bare }, tall being how many units of each column are drawn, bare that this is none.
import { env, hash } from '../core.js';

// A heap's picture: a row of pixels for each unit it can be high, the highest first, and under them one for the line of shadow where it lies.
// White on top, a shaded pixel under each step down to the right (the light comes from the left), bluish inside.
function draw(heap, kind) {
  const { n, max } = heap, { colors } = kind;
  if (!heap.strip) { const canvas = document.createElement('canvas'); heap.strip = { canvas, ctx: canvas.getContext('2d'), tall: new Uint8Array(0), bare: true }; }
  const { strip } = heap, { canvas, ctx } = strip;
  if (canvas.width !== n || canvas.height !== max + 1) { canvas.width = n; canvas.height = max + 1; }   // (which also wipes it)
  else ctx.clearRect(0, 0, n, max + 1);
  const tall = measure(heap, kind), color = (c, units) => {
    if (units > tall[c] || !tall[c]) return null;
    if (units === 0) return colors.deep;
    if (units === tall[c]) return colors.top;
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
// less may be drawn than it can be high, all of it is lower: mounds there, too, and no flat bar.
function measure(heap, { mounds: { even, lumps, wide, more } }) {
  const { strip, n, max, h, show, limit, seed, first } = heap;
  if (strip.tall.length !== n) strip.tall = new Uint8Array(n);
  strip.bare = true;
  const { tall } = strip;
  for (let c = 0; c < n; c++) {
    let units = 0, may = 0, of = 0;
    if (show[c] && h[c]) for (let d = -even; d <= even; d++) {
      const k = c + d, weight = even + 1 - Math.abs(d), there = k >= 0 && k < n;
      if (there && !show[k]) continue;                     // (behind a window it goes on as it is here)
      of += weight; if (there) { units += weight * h[k]; may += weight * limit[k]; } else may += weight * max;
    }
    const around = of ? (units / of + (lump(seed, (first + c) / wide) - 0.5) * 2 * lumps) * may / (of * max) + 0.35 : 0;
    tall[c] = Math.max(0, Math.min(limit[c], Math.floor(Math.min(h[c] + more, around))));
    if (c > 1 && tall[c] === tall[c - 2] && show[c - 1] && tall[c] <= limit[c - 1]) tall[c - 1] = tall[c];     // (no single tooth or gap)
    if (tall[c]) strip.bare = false;
  }
  return tall;
}
// A soft wave from 0 to 1 through numbers that only depend on the place.
function lump(seed, at) {
  const i = Math.floor(at), t = at - i, soft = t * t * (3 - 2 * t);
  return hash(seed, i, 5) * (1 - soft) + hash(seed, i + 1, 5) * soft;
}

// All of them, where their edges are now.
export function drawHeaps(field, now) {
  const { S, kind } = field, { ctx } = env;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const heap of field.heaps.values()) {
    if (!heap.n) continue;
    if (heap.dirty || !heap.strip) { draw(heap, kind); field.drawn++; }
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

// Now and then a grain of it catches the light. Which one, and how far it is with that, the time says: nothing is drawn for its sake.
function glint(ctx, heap, S, now, { glints: { every, chance }, colors }) {
  const turn = Math.floor(now / every), c = Math.floor(hash(heap.seed, turn, 2) * heap.n), tall = heap.strip.tall[c];
  if (tall < 2 || hash(heap.seed, turn, 3) >= chance) return;
  const x = Math.round(heap.x0) + c * S, y = Math.round(heap.y) - tall * S, big = Math.abs((now % every) / every - 0.5) < 0.25;
  ctx.fillStyle = colors.glint;
  ctx.fillRect(x, big ? y - S : y, S, big ? 3 * S : S);
  if (big) ctx.fillRect(x - S, y, 3 * S, S);
}

// Whoever stands in the snow has its lowest row in front of the feet. (Only there: somebody flying past isn't crossed by a white line.)
export function drawFeetRow(field, cast) {
  const { ctx } = env;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const heap of field.heaps.values()) if (heap.strip && !heap.strip.bare) for (const me of cast) {
    feet(ctx, heap, field.S, me);
    for (const baby of me.babies ?? []) feet(ctx, heap, field.S, baby.c);
  }
  ctx.restore();
}
function feet(ctx, heap, S, { y, bbox }) {
  if (!bbox || Math.abs(y - heap.y) >= 1) return;
  const from = Math.max(0, Math.floor((bbox.l - heap.x0) / S)), to = Math.min(heap.n, Math.ceil((bbox.r - heap.x0) / S));
  if (to > from) put(ctx, heap, S, from, to, heap.max - 1);
}
