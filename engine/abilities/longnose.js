// Pinocchio's nose, for his moves (fibs, birdnose, noseride, nosepoke): it grows out of his face with every fib, a
// straight round stick with rings like a branch's, and goes in again. Not an ability itself.
//
// He is seen from the side for it, and the nose starts at the tip of the one in his drawing ("nose" in his side view).

import { clockNow } from '../clock.js';
import { env, animate, rand, lerp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { bodyPoint } from './snooze.js';

const RING = 5;                  // from one ring to the next, his pixels

// His nose as a prop: len (how far it sticks out of his face, his pixels), angle (up from where he looks, radians), back
// (how far it comes out at the back of his head). Its points on screen: root(), tip(), at(k) (k of his pixels from his
// face, on top of it). shake(): it springs a little, still straight. With whole it grows in full pixels.
export function longNose(me, len = 0, whole = false) {
  const o = { kind: 'longnose', owner: me, len, angle: 0, back: 0, sprung: -Infinity, by: 0 };
  const s = () => me.s, cell = me.design.body.side.nose;
  const tilt = now => { const t = (now - o.sprung) / 520; return o.angle + (t < 1 ? o.by * Math.sin(t * Math.PI * 6) * (1 - t) ** 2 : 0); };
  // Where it points: along his face, turned with him.
  const way = (now = clockNow()) => {
    const a = tilt(now), x = me.face * Math.cos(a), y = -Math.sin(a), c = Math.cos(me.rot), n = Math.sin(me.rot);
    return { x: x * c - y * n, y: x * n + y * c };
  };
  o.root = () => bodyPoint(me, cell);
  o.at = k => { const q = o.root(), d = way(), up = d.x < 0 ? -1 : 1; return { x: q.x + (d.x * k + d.y * 0.5 * up) * s(), y: q.y + (d.y * k - d.x * 0.5 * up) * s() }; };
  o.tip = () => { const q = o.root(), d = way(); return { x: q.x + d.x * o.len * s(), y: q.y + d.y * o.len * s() }; };
  o.shake = (by = 0.1) => { o.by = by; o.sprung = clockNow(); };
  const stick = (q, d, from, to, now) => {
    const u = s(), ctx = env.ctx, c = k => me.look.color(k, 0, 0, now);
    ctx.save();
    ctx.translate(q.x, q.y); ctx.rotate(Math.atan2(d.y, d.x));
    ctx.fillStyle = c('@N'); ctx.fillRect(from * u, -u / 2, (to - from) * u, u);
    ctx.fillStyle = c('@n');
    for (let k = to - RING; k > from + 0.5; k -= RING) ctx.fillRect(k * u, -u / 2, Math.min(1, k - from) * u, u);
    ctx.fillRect((to - Math.min(1, to - from)) * u, -u / 2, Math.min(1, to - from) * u, u);
    ctx.restore();
  };
  o.drawFront = now => {
    if (me.view !== 'side') return;
    const d = way(now), q = o.root();
    if (whole) {
      const n = Math.round(o.len), u = s(), dir = me.face, ctx = env.ctx;
      if (n < 1) return;
      const x = Math.round(q.x - u / 2), y = Math.round(q.y - u / 2);
      ctx.fillStyle = me.look.color('@N', 0, 0, now);
      ctx.fillRect(x + (dir < 0 ? -n * u : 0), y, (n + 1) * u, u);
      ctx.fillStyle = me.look.color('@n', 0, 0, now);
      ctx.fillRect(x + (dir < 0 ? -n * u : u), y + u, n * u, u);
      for (let k = n; k > 0; k -= RING) ctx.fillRect(x + dir * k * u, y, u, u);
      return;
    }
    if (o.len > 0.05) stick(q, d, -0.5, o.len, now);
    if (o.back > 0.05) stick(bodyPoint(me, [1, cell[1]]), { x: -d.x, y: -d.y }, -0.5, o.back, now);
  };
  o.end = () => { props.delete(o); if (me.pose.swap === JOINT) me.pose.swap = null; };
  me.pose.swap = JOINT;
  props.add(o);
  return o;
}
// (The dark tip of the nose in his drawing is where the stick goes on.)
const JOINT = { n: 'N' };

// It shoots out (or in) to `to` in one go, past it and back, with a crack; fn() runs on every frame.
export async function pop(g, nose, to, { ms = 300, fn = () => {} } = {}) {
  const me = g.me, a = nose.len, out = to > a;
  if (out) chips(me, nose.tip(), 4);
  await animate(ms, g, t => {
    const over = 1 + 1.9 * (t - 1) ** 3 + 0.9 * (t - 1) ** 2;
    nose.len = Math.max(0, out ? lerp(a, to, over) : lerp(a, to, easeOut(t)));
    fn(t);
  });
  nose.len = to; fn(1);
  if (out) nose.shake(0.07);
}

// Bits of wood that fly off it at `at`.
export function chips(me, at, n = 5, dir = 0) {
  const s = me.s, now = clockNow();
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: at.x, y: at.y, vx: (dir * 5 + rand(-8, 8)) * s, vy: -rand(4, 15) * s, g: 62 * s,
    life: rand(380, 640), size: rand(0.4, 0.8), color: me.look.color(i % 3 ? '@N' : '@W', 0, 0, now), fade: 1 });
}

// He turns side-on to look `dir`.
export function sideOn(me, dir) {
  Object.assign(me.pose, { legs: 'stand', sit: false });
  setShape(me, 'side', 'side', dir);
}
