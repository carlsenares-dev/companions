// Bit's attacks (pixelfight.js) where they go another way in a duel: a handful of big pixels that strike as one, and the other one
// itself in coarse pixels. Not an ability itself.

import { env, wait, animate, lerp, clamp, hash } from '../core.js';
import { clockNow } from '../clock.js';
import { drawCompanion } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish } from './bounce.js';
import { grab, homeOf, put, sizeOf, throwOut } from './caught.js';

const SPARK = ['#FFFFFF', '#E9F8FF', '#BDE6FA'];

// In a duel the other has to see them come: a handful of big ones (CHUNK of its pixels each), the next on its way before the
// one before it is there, so that they strike as one. Once the other is out of the way, those still flying fall down.
const CHUNK = 4, NEXT = 120;
export async function handful(g, mite, shots, from) {
  const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, flights = [], color = now => me.look.color('@main', 0, 0, now);
  for (let k = 0; k < 3 && !mite.missed; k++) {
    const a = from(), shot = { x: a.x, y: a.y, s: CHUNK * s, color, flying: true }, dist = Math.abs(mite.x - a.x) / s, up = clamp(dist * 0.25, 3, 9) * s;
    shots.pixels.push(shot);
    squish(me, -1);
    const flight = animate(clamp(dist * 12, 260, 480), g, t => {
      if (!shot.flying) return;
      if (mite.missed) {
        shot.flying = false;
        fx.emit({ kind: 'square', x: shot.x, y: shot.y, vx: dir * 10 * s, vy: -6 * s, g: 110 * s, life: 420, size: CHUNK * s / env.S, color: color(clockNow()), shrink: true, fade: 1 });
        return;
      }
      shot.x = lerp(a.x, mite.x, t);
      shot.y = lerp(a.y, mite.y - 2 * mite.s, t) - Math.sin(Math.PI * t) * up;
      fx.emit({ kind: 'square', x: shot.x - dir * CHUNK * s / 2, y: shot.y, life: 200, size: 1.6, color: SPARK[2], shrink: true, fade: 0.6 });
    }).then(() => {
      if (!shot.flying) return;
      shot.flying = false;
      mite.hit = 1; mite.hit = 0;
      fx.burst(shot.x, shot.y, s, [...SPARK, ...mite.colors.slice(0, 2)], 10, 10, 0, 300);
    });
    flight.catch(() => {});                                       // (cut short: whoever waits for it below says so)
    flights.push(flight);
    await wait(NEXT / 2, g);
    squish(me, 1);
    await wait(NEXT / 2, g);
  }
  await Promise.all(flights);
}

// In a duel: the other one as it stands there, in squares of `size` of its own pixels, the colors its own, every other one a bit
// lighter or darker (one of a single color would only be a block). The rows shake.
const fine = document.createElement('canvas'), fineCtx = fine.getContext('2d'), tiles = document.createElement('canvas'), tilesCtx = tiles.getContext('2d');
function coarseProp(me, mite) {
  const copy = {}, prop = { kind: 'coarse', owner: me, size: 2, drawFront(now) {
    const F = mite.foe, { w, h } = sizeOf(F), n = prop.size, k = F.s, cols = Math.ceil((w + 12) / n), rows = Math.ceil((h + 10) / n);
    if (mite.mode !== 'held') return;
    // (One of its pixels is one of the canvas's here: small, then square by square. Its feet are at a square's lower edge.)
    fine.width = cols * n; fine.height = rows * n;
    const ctx = env.ctx;
    env.ctx = fineCtx;
    try { drawCompanion(Object.assign(copy, F, { x: fine.width / 2, y: fine.height - n, s: 1, rot: 0, alpha: 1, jump: 0, bob: 0, sink: 0, chute: 0, think: false, tint: null }), now); } finally { env.ctx = ctx; }
    tiles.width = cols; tiles.height = rows;
    tilesCtx.imageSmoothingEnabled = false;
    tilesCtx.drawImage(fine, -0.25 / n, -0.25 / n, cols, rows);      // (of each square the pixel in its middle: a hair past it, never between two)
    tilesCtx.globalCompositeOperation = 'source-atop';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const h = hash(c, r, n); if (h < 0.6) { tilesCtx.fillStyle = h < 0.3 ? 'rgba(255, 255, 255, 0.24)' : 'rgba(0, 0, 0, 0.18)'; tilesCtx.fillRect(c, r, 1, 1); } }
    const x0 = F.x - (fine.width / 2) * k, y0 = F.y - (fine.height - n) * k, tick = Math.floor(now / 70);
    for (let r = 0; r < rows; r++) {
      const off = hash(r, tick, 3) < 0.3 ? (hash(r, tick, 7) < 0.5 ? -k : k) : 0;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.beginPath(); ctx.rect(Math.round(x0) - k, Math.round(y0) + r * n * k, cols * n * k + 2 * k, n * k); ctx.clip();
      ctx.drawImage(tiles, Math.round(x0) + off, Math.round(y0), cols * n * k, rows * n * k);
      ctx.restore();
    }
  } };
  props.add(prop);
  mite.alpha = 0;
  return prop;
}
export async function pixelateOther(g, mite) {
  const me = g.me, s = me.s, p = me.pose, F = mite.foe, dir = Math.sign(F.x - me.x) || 1;
  let coarse = null;
  try {
    // It stares, eyes wide, and pixels run over to the other.
    p.eyes = 'wide';
    squish(me, 1);
    await wait(200, g);
    squish(me, -1);
    const near = () => F.x - dir * (sizeOf(F).w / 2) * F.s, x0 = me.x + dir * (me.shape.bw / 2) * s;
    for (let k = 0; k < 8; k++) fx.emit({ kind: 'square', x: x0 - dir * (k * 5 % 8) * s, y: me.y - (3 + k % 4 * 2) * s, vx: (near() - x0 + dir * 4 * s) / 0.24, vy: (k % 3 - 1) * 5 * s, life: 260, size: 1, color: SPARK[k % 3] });
    await wait(240, g);
    if (!grab(mite)) { squish(me, 0); await wait(300, g); return; }
    const home = homeOf(mite), s0 = mite.s;
    coarse = coarseProp(me, mite);
    // Coarser and coarser.
    for (const size of [2, 3, 4]) {
      coarse.size = size;
      squish(me, size % 2 ? 0 : -1);
      fx.burst(F.x, F.y - (sizeOf(F).h / 2) * s0, s, SPARK, 5, 9, 0, 220);
      await animate(190, g, t => { put(mite, { x: home().x + (Math.floor(t * 6) % 2 ? 1 : -1) * 0.5 * s, y: home().y, s: s0 }); });
    }
    // They burst off it: there it is again, in one piece.
    props.delete(coarse); coarse = null;
    squish(me, 2);
    const { w, h } = sizeOf(F);
    for (let k = 0; k < 18; k++) fx.emit({ kind: 'square', x: F.x + (hash(k, 1, 2) - 0.5) * w * s0, y: F.y - hash(k, 3, 4) * h * s0, vx: (hash(k, 5, 6) - 0.5) * 60 * s, vy: -(4 + 18 * hash(k, 7, 8)) * s, g: 90 * s, life: 420, size: 2.6, color: mite.colors[k % mite.colors.length], shrink: true, fade: 1 });
    await throwOut(g, mite, home, { ms: 340, high: 6 });
    mite.down();
    squish(me, 0);
    await wait(60, g);
  } finally {
    if (coarse) props.delete(coarse);
    squish(me, 0);
    p.eyes = 'center';
  }
}
