// A kitsune's light as one sees it from across the room: a foxfire with a white heart and a deep blue edge, larger and
// calmer than the little flames it throws (kitsunebi.js), in the same colors. It burns beside it at night (tailfan.js)
// and in the lanterns of its procession (foxfirewarp.js). Not an ability itself.

import { env } from '../core.js';
import { blit } from '../pixels.js';
import { foxfireOf } from './kitsunebi.js';
import { drawTurned } from './weapons.js';

// By size, from a glimmer to burning high; each leaning a little to one side and to the other. Z is its edge, I its heart.
const FLAMES = [
  ['.Z.', 'ZAZ', '.Z.'],
  ['..Z..', '.ZAZ.', '.ZIZ.', '.ZZZ.'],
  ['..Z..', '.ZCZ.', 'ZCOCZ', 'ZAIAZ', '.ZAZ.', '..Z..'],
  ['.Z...', '.ZZ..', '.ZCZ.', 'ZCOCZ', 'ZAIAZ', 'ZCIAZ', '.ZZZ.'],
  ['..Z..', '.ZZ..', '.ZCZ.', '.ZACZ', 'ZCOCZ', 'ZAIAZ', 'ZCIAZ', '.ZZZ.'],
];
const KEYS = 'IOACZ';
const px = new Map();
function cells(k, lean) {
  const key = k * 2 + lean;
  if (!px.has(key)) px.set(key, FLAMES[k].map(row => (lean ? [...row].reverse().join('') : row)).flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - (row.length >> 1), r - FLAMES[k].length, ch]]))));
  return px.get(key);
}

// The glow round a light: `r` squares far round (x, y), in rows.
export function drawGlow(me, x, y, r, alpha = 1) {
  const { ctx } = env, { s } = me, a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha * 0.15; ctx.fillStyle = foxfireOf(me)[3];
  for (let row = -Math.ceil(r); row < r; row++) {
    const w = Math.round(Math.sqrt(Math.max(0, r * r - (row + 0.5) ** 2)));
    if (w) ctx.fillRect(Math.round(x - s / 2) - (w - 1) * s, Math.round(y) + row * s, (2 * w - 1) * s, s);
  }
  ctx.globalAlpha = a;
}

// Which of its drawings a foxfire of this size is.
export const sizeOf = size => Math.min(FLAMES.length - 1, Math.floor(size * FLAMES.length));

// A foxfire at (x, y), the bottom middle of it: `size` from 0 (out) to 1 (high), `lean` 0 or 1, in `me`'s colors, with its glow.
export function drawLight(me, x, y, size, lean, now) {
  if (size <= 0) return;
  const k = sizeOf(size), fire = foxfireOf(me), high = FLAMES[k].length;
  drawGlow(me, x, y - (high >> 1) * me.s, high / 2 + 2);
  blit(cells(k, lean).map(([c, r, ch]) => [c, r, fire[KEYS.indexOf(ch)]]), x - me.s / 2, y, me.s, now, null);
}

// A lantern with a foxfire in it, hanging from the arm of a little pole. The pole's foot is at (x, y), its arm points to
// `dir`; `up` from 0 to 1: the pole comes up, then the light catches. `swing`: how far the lantern swings (radians).
const LANTERN = ['..r..', '.rrr.', 'ZCACZ', 'ZAOAZ', 'ZOIOZ', 'ZAOAZ', 'ZCACZ', '.rrr.'];
const POLE = 13, ARM = 3, WOOD = '#7B5140', DARK = '#5A382E';
export function drawLantern(me, x, y, { dir = 1, up = 1, swing = 0, alpha = 1 }, now) {
  const fire = foxfireOf(me), { ctx } = env, { s } = me, a = ctx.globalAlpha, tall = Math.round(POLE * Math.min(1, up * 1.6)), lit = Math.max(0, up * 2.5 - 1.5);
  ctx.globalAlpha = a * alpha;
  const px = [];
  for (let r = 1; r <= tall; r++) px.push([0, -r, r % 4 ? WOOD : DARK]);
  if (tall === POLE) for (let c = -1; c <= ARM; c++) px.push([c * dir, -POLE, WOOD]);
  blit(px, x - s / 2, y, s, now, me.look);
  if (lit > 0) {
    const hx = x + dir * ARM * s, hy = y - (POLE - 1) * s;
    drawGlow(me, hx + Math.sin(-swing) * 4 * s, hy + 4 * s, 5.5, lit * alpha);
    ctx.globalAlpha = a * alpha * lit;
    drawTurned(LANTERN.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 2, r, ch === 'r' ? '@r' : fire[KEYS.indexOf(ch)]]]))), hx, hy, s, swing, me.look, now);
  }
  ctx.globalAlpha = a;
}
