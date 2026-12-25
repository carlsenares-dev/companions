// A carpet of flowers carries her (Persephone): petals swirl in around her feet and weave
// themselves into a little carpet of blossoms on a mat of leaves, which lifts her up. She rides it
// through the air in a long gentle arc, standing on it turned the way she goes, its edges rippling
// and petals streaming off behind; it sets her down where she's going, and comes apart into petals
// that drift to the ground.
//
// The blossoms are her blooms (blossoms.js): spring's flowers, or the underworld's pale asphodel
// and cold glow in winter.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { bloomOf, petals, petalsOf } from './blossoms.js';
import { hurried } from './souls.js';

const W = 8;                 // the carpet, her pixels either side of the middle
const SPEED = 70;            // how fast it flies, her pixels per second
const HIGH = 14;             // how far over the higher end the arc goes, her pixels

// The carpet under her feet: a row of blossoms on a mat of leaves with a fringe hanging down,
// rippling along its length; `woven` (0..1) of it there, from the middle out.
function carpetProp(me) {
  const colors = bloomOf(me), t0 = clockNow();
  const c = { kind: 'carpet', owner: me, alpha: 1, woven: 0, x: me.x, y: me.y, ripple: 0, drawFront(now) {
    const ctx = env.ctx, s = me.s, n = Math.round(W * c.woven);
    for (let i = -n; i <= n; i++) {
      const wave = Math.round(Math.sin((now - t0) / 110 + i * 0.7) * c.ripple * (Math.abs(i) / W) * 1.2) * s;
      const x = Math.round(c.x + (i - 0.5) * s), y = Math.round(c.y) + wave;
      const k = ((i % 4) + 4) % 4, top = [colors.I, colors.A, colors.I, colors.C][k];
      if (Math.abs(i) < n || k % 2 === 0) { ctx.fillStyle = top; ctx.fillRect(x, y - s, s, s); }   // the blossoms
      ctx.fillStyle = [colors.A, colors.V, colors.I, colors.V][k]; ctx.fillRect(x, y, s, s);     // more of them, among leaves
      ctx.fillStyle = i % 2 ? colors.V : colors.v; ctx.fillRect(x, y + s, s, s);                 // the mat of leaves
      if (i % 2 === 0) { ctx.fillStyle = colors.v; ctx.fillRect(x, y + 2 * s, s, s); }       // its fringe
    }
  } };
  props.add(c);
  return c;
}

export default {
  label: 'A carpet of flowers carries her',
  async travel(spot, g0) {
    const g = hurried(g0), me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || 1;
    const carpet = carpetProp(me);
    me.moving = true;
    try {
      // Petals swirl in and weave the carpet under her feet.
      setShape(me, 'normal', 'front');
      p.eyes = 'down';
      await animate(560, g, t => {
        carpet.woven = easeOut(t);
        Object.assign(carpet, { x: me.x, y: me.y });
        if (Math.random() < 0.7) {
          const a = rand(0, Math.PI * 2), r = (1 - t) * 14 * me.s;
          fx.emit({ kind: 'square', x: me.x + Math.cos(a) * r, y: me.y + Math.sin(a) * r * 0.4, life: 160, size: rand(0.4, 0.6), color: pick(petalsOf(me)), fade: 0.9 });
        }
      });
      // It lifts her, and off they go, turned the way she goes.
      setShape(me, 'side', 'side', dir);
      p.eyes = dir > 0 ? 'right' : 'left';
      pulse(me, 'sideSquash');
      await animate(320, g, t => { me.y = y0 - 4 * me.s * easeOut(t); Object.assign(carpet, { x: me.x, y: me.y, ripple: t }); });
      const ya = me.y, dist = Math.hypot(end.x - x0, end.y - ya) / s0, ms = clamp(dist / SPEED, 0.7, 2.6) * 1000;
      let last = { x: me.x, y: me.y };
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t), top = Math.min(ya, end.y - 4 * s0) - HIGH * s0;
        const x = lerp(x0, end.x, k), y = (1 - k) ** 2 * ya + 2 * (1 - k) * k * top + k * k * (end.y - 3 * s0);
        me.x = x; me.y = y;
        me.s = Math.round(lerp(s0, spotScale(me, spot), k));
        me.rot = clamp((y - last.y) / Math.max(1, Math.abs(x - last.x)), -1, 1) * dir * 0.05;    // tipped a little with the climb and the dive
        last = { x, y };
        Object.assign(carpet, { x: me.x, y: me.y });
        if (Math.random() < 0.6) fx.emit({ kind: 'square', x: me.x - dir * W * me.s, y: me.y + rand(-1, 1) * me.s, vx: -dir * rand(4, 10) * me.s, vy: rand(2, 8) * me.s,
          life: rand(500, 800), size: rand(0.4, 0.65), color: pick(petalsOf(me)), fade: 0.9 });
      });
      // Down she steps, and the carpet comes apart into petals.
      me.rot = 0;
      end = spotPoint(me, spot) || end;
      const yb = me.y;
      await animate(220, g, t => { me.y = lerp(yb, end.y, t); me.x = end.x; Object.assign(carpet, { x: me.x, y: me.y }); });
      pulse(me, 'squash');
      props.delete(carpet);
      petals(me, me.x, me.y, { n: 14, vy: -4, spread: 10, fall: 10, life: 1000 });
      p.eyes = 'center';
    } finally {
      props.delete(carpet);
      me.rot = 0;
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
