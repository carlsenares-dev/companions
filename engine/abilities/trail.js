// A sparkly trail that fades, left where a snail goes: a thin silvery line along the surface it
// glides on (or up the wall it climbs), glinting here and there, fading away over a few seconds.
// Each bit of it stays on its surface when that moves (a window dragged about). Not an ability
// itself: what the snail's gliding, climbing and hiding share.

import { clockNow } from '../clock.js';
import { env, hash, rand } from '../core.js';
import { props } from '../stage.js';

export const LIFE = 6000;                                   // ms before a bit of trail is gone
const SILVER = ['#B8C6DE', '#A6B6D3', '#C9D4E8'];           // silvery, a little blue
const GLINT = ['#FFFFFF', '#FFD9F0', '#D2F1FF', '#FFF2C6'];  // its glints catch the light in pastel

const trails = new WeakMap();

// Its trail, one prop for all of it (put back if it was cleared away).
function trailOf(me) {
  let t = trails.get(me);
  if (!t || !props.has(t)) {
    t = { kind: 'trail', owner: me, dots: [] };
    t.draw = now => drawTrail(t, now);
    trails.set(me, t);
    props.add(t);
  }
  return t;
}

// A bit of trail at (x, y) on screen, on `ledge` (it moves with it; null: it stays put). `up`: on
// a wall, running up and down instead of along. `life`: how long it lasts. Bits closer than a
// pixel to the last one are left out.
export function leave(me, ledge, x, y, { up = false, life = LIFE } = {}) {
  const t = trailOf(me), g = ledge?.geom?.(), last = t.dots[t.dots.length - 1], s = me.s;
  if (last && last.ledge === ledge && Math.hypot(x - at(last).x, y - at(last).y) < 0.8 * s) return;
  t.dots.push({ ledge: g ? ledge : null, dx: g ? x - g.x1 : x, dy: g ? y - g.y : y, up, s, born: clockNow(), life, seed: Math.floor(rand(0, 1e6)) });
}

// A shiny slick from x1 to x2 along a surface at y (dense, fresh and glinting).
export function slick(me, ledge, x1, x2, y) {
  const s = me.s, lo = Math.min(x1, x2), hi = Math.max(x1, x2);
  for (let x = lo; x <= hi; x += s) leave(me, ledge, x, y);
}

// Where a bit of trail is now.
function at(d) {
  const g = d.ledge?.geom();
  return g ? { x: g.x1 + d.dx, y: g.y + d.dy } : { x: d.dx, y: d.dy };
}

function drawTrail(t, now) {
  t.dots = t.dots.filter(d => now - d.born < d.life);
  if (!t.dots.length) { props.delete(t); return; }
  const ctx = env.ctx, a = ctx.globalAlpha;
  for (const d of t.dots) {
    const k = (now - d.born) / d.life, q = at(d), s = d.s, thin = Math.max(1, Math.round(s / 2));
    const glint = hash(d.seed, Math.floor(now / 140), 3) < 0.05 * (1 - k);
    ctx.globalAlpha = a * (glint ? 1 : 0.85 * Math.pow(1 - k, 1.4));
    ctx.fillStyle = glint ? GLINT[d.seed % GLINT.length] : SILVER[d.seed % SILVER.length];
    if (d.up) ctx.fillRect(Math.round(q.x - thin / 2), Math.round(q.y - s / 2), thin, Math.round(s));
    else ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - thin), Math.round(s), thin);
    if (glint && hash(d.seed, Math.floor(now / 140), 9) < 0.3) {      // a little twinkle over it
      ctx.fillRect(Math.round(q.x - thin / 2), Math.round(q.y - thin - s), thin, thin);
    }
  }
  ctx.globalAlpha = a;
}
