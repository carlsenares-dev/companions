// A heap of gold coins on a surface, King Midas's (he sleeps on one, and one catches him when he
// comes down from high up: coinnap.js, coinfall.js): a round mound of coins, light on top and
// darker toward the ground, a coin glinting now and then. It heaps up from the ground (level 0..1)
// as coins pour onto it, and drains away again. Drawn behind whoever sits on it, so legs dangle in
// front of the gold. Not an ability itself.

import { env, rand, hash, animate, easeOut } from '../core.js';
import { props } from '../stage.js';
import { changesBy } from '../changes.js';
import * as fx from '../particles.js';
import { coinPx } from './goldcoin.js';
import { SPARKS } from './gilded.js';

const HALF = 9, HIGH = 5;                      // half its width at the ground and its height, full (its pixels), at least
const COIN = ['#FFD23F', '#FFE98A', '#FFD23F', '#D9A21E'];   // the coins' faces, row by row offset like scales
const SHADE = '#B8841A', DEEP = '#9A6A12';

// Whether a heap can go on `ledge`: not on a line of text, the search bar or a seat at its end
// (it would cover the words), nor on top of another companion.
export const heapGoes = ledge => !!ledge?.geom() && !['text', 'caret', 'pill', 'top'].includes(ledge.kind);

// The heap on `ledge` at screen x, in pixels of size s: `half` its width and `high`, larger under a larger owner.
export function heapProp(owner, ledge, x, s) {
  const q = ledge.geom();
  const { bw, bh } = owner.shapes.normal, half = Math.max(HALF, Math.round(bw * 0.9 - 5)), high = Math.max(HIGH, Math.round(bh * 0.35));
  const heap = { kind: 'coinHeap', redraw: 'drift', half, high, owner, ledge, dx: q ? x - q.x1 : 0, x, y: q ? q.y : owner.y, s, level: 0, alpha: 1, seed: Math.floor(rand(1, 999)) };
  const rows = () => Math.round(heap.high * heap.level), wide = r => Math.round(heap.half * (0.45 + 0.55 * heap.level) * Math.sqrt(1 - (r / rows()) ** 2));
  const glints = (c, r, now) => hash(c + 40, r + Math.floor(now / 130) * 3, heap.seed) < 0.012;
  heap.draw = now => {
    const h = rows(), ctx = env.ctx;
    if (h <= 0) return;
    const X = Math.round(heap.x - s / 2), Y = Math.round(heap.y);
    for (let r = 0; r < h; r++) {                        // r rows up from the ground
      const w = wide(r);
      for (let c = -w; c <= w; c++) {
        const edge = Math.abs(c) >= w - (r < h - 1 ? 0 : 1);
        ctx.fillStyle = glints(c, r, now) ? '#FFFFFF' : r === 0 ? DEEP : edge ? SHADE : COIN[(((c + 2 * r) % 4) + 4) % 4];
        ctx.fillRect(X + c * s, Y - (r + 1) * s, s, s);
      }
    }
  };
  changesBy(heap, now => {
    let shine = '';
    for (let r = 0; r < rows(); r++) for (let c = -wide(r); c <= wide(r); c++) if (glints(c, r, now)) shine += `${c},${r} `;
    return shine;
  });
  props.add(heap);
  return heap;
}

// How high its top is over the ground now (screen pixels).
export const topOf = heap => Math.round(heap.high * heap.level) * heap.s;

// A coin falling onto it from `from` (a screen point), spinning, landing with a clink.
function dropCoin(heap, from, ms) {
  const s = heap.s, to = { x: heap.x + rand(-heap.half * 0.6, heap.half * 0.6) * s, y: heap.y - Math.max(1, topOf(heap) / s) * s }, T = ms / 1000;
  const spin = Math.floor(rand(0, 4));
  fx.emit({ kind: 'sprite', art: coinPx(spin), x: from.x, y: from.y, vx: (to.x - from.x) / T, vy: 0, g: 2 * (to.y - from.y) / (T * T), life: ms, scale: s });
}

// Coins pour down onto it out of the air for ms, and it heaps up to `level`.
export async function pour(g, heap, ms = 900, level = 1) {
  const s = heap.s, l0 = heap.level;
  let next = 0;
  await animate(ms, g, t => {
    heap.level = l0 + (level - l0) * easeOut(t);
    if (t * 14 > next) {
      next++;
      dropCoin(heap, { x: heap.x + rand(-6, 6) * s, y: heap.y - rand(20, 30) * s }, rand(260, 380));
      if (next % 3 === 0) fx.burst(heap.x + rand(-5, 5) * s, heap.y - topOf(heap), s, SPARKS, 3, 5, 0, 220);
    }
  });
  heap.level = level;
}

// Coins splashing up off it (something landed on it), falling back.
export function splash(heap, n = 8) {
  const s = heap.s;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'sprite', art: coinPx(Math.floor(rand(0, 4))), x: heap.x + rand(-5, 5) * s, y: heap.y - topOf(heap), vx: rand(-10, 10) * s, vy: -rand(12, 22) * s,
    g: 70 * s, life: rand(380, 560), scale: s, fade: 0.6 });
}

// A glint or two over it.
export function glitter(heap, n = 2) {
  const s = heap.s;
  for (let i = 0; i < n; i++) fx.star(heap.x + rand(-heap.half + 2, heap.half - 2) * s, heap.y - rand(1, Math.max(2, topOf(heap) / s)) * s, rand(360, 520));
}

// It sinks back into the ground in a twinkle of gold and is gone.
export async function drain(g, heap, ms = 500) {
  if (!props.has(heap)) return;
  const l0 = heap.level, s = heap.s;
  fx.burst(heap.x, heap.y - topOf(heap), s, SPARKS, 10, 8, 0, 420);
  await animate(ms, g, t => { heap.level = l0 * (1 - t); if (Math.random() < 0.3) glitter(heap, 1); });
  props.delete(heap);
  fx.puff(heap.x, heap.y - s, s, '#FFF3C4');
}
