// The black chariot of Hades, out of a crack in the earth (as when he rode up out of the ground to
// carry off Persephone). It strikes the ground with its bident and the earth splits open behind
// it, fire and rubble flying, and the chariot bursts up out of the crack, its dark horses with
// manes of fire rearing, and pulls up beside it. It steps aboard and they sweep away through the
// air in a long arc, its cloak streaming. Over the spot it steps down, and the earth splits open
// again ahead: the team plunges down into the crack, and it closes over them.
//
// The chariot and its horses are Ares's war chariot (chariot.js), drawn in the companion's own
// palette letters (Hades's: black and purple, crimson panels, blue-green trim), its horses black
// and burning with its fire; here it comes out of the ground instead of the sky.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import { stepOver } from './aboard.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { chariotProp, ride, roughLength } from './chariot.js';
import { fireOf } from './fire.js';
import { crackProp, hurried } from './souls.js';
import { slam } from './warleap.js';

const HOVER = 6;                 // how far above a surface it hangs, so its wheel stays clear
const SPEED = 54;                // its pixels per second through the air, about
const RUBBLE = ['#8C7B6B', '#6E5F51', '#A89584', '#C4B9AA'];

// Only what's above `c.clipY` (a surface it rises out of or plunges into) is drawn, while it's set.
function clipped(c) {
  for (const key of ['draw', 'drawFront']) {
    const draw = c[key];
    c[key] = now => {
      if (c.clipY == null) return draw(now);
      const ctx = env.ctx;
      ctx.save();
      ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, c.clipY + 1e5); ctx.clip();
      try { draw(now); } finally { ctx.restore(); }
    };
  }
}

// The earth splitting open at x on `ledge`: a crack, rubble and fire flying, the ground shaking.
async function splitOpen(g, ledge, x, len) {
  const q = ledge.geom();
  if (!q) return null;                                         // (its window went away meanwhile)
  const me = g.me, s = me.s, y = q.y, crack = crackProp(me, x, y, { len, ledge }), fire = fireOf(me);
  slam(me, x, y, 0.7);
  fx.burst(x, y - s, s, RUBBLE, 14, 14, 60, 560);
  await animate(420, g, t => {
    crack.open = easeOut(t);
    if (Math.random() < 0.6) fx.emit({ kind: 'square', x: x + rand(-len, len) * s, y: y - s, vx: rand(-3, 3) * s, vy: -rand(8, 18) * s, life: rand(250, 420),
      size: rand(0.4, 0.7), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
  });
  return crack;
}

export default {
  label: 'Black chariot',
  size: 'big',
  async travel(spot, g0, from) {
    const g = hurried(g0, 0.6), me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, W = env.W, dir = Math.sign(end.x - me.x) || (me.x > W / 2 ? -1 : 1), fire = fireOf(me);
    const base = from || null, q0 = base?.geom();   // (from: the surface it sets off from)
    let c = null, crack = null, crack2 = null;
    try {
      // It strikes the ground with its bident, and the earth splits open behind it.
      setShape(me, 'normal', 'front');
      p.armR = 'up'; p.eyes = 'up';
      await wait(320, g);
      p.armR = 'side';
      pulse(me, 'squash');
      const gap = q0 ? clamp(me.x - dir * 24 * s, q0.x1 + 10 * s, q0.x2 - 10 * s) : me.x - dir * 24 * s;
      if (base) crack = await splitOpen(g, base, gap, 11);
      p.eyes = dir > 0 ? 'left' : 'right';
      // The chariot bursts up out of it, the horses rearing, and pulls up beside it.
      const y0 = me.y;
      c = chariotProp(me, gap, y0 + 22 * s, dir);
      clipped(c);
      c.clipY = y0;
      c.speed = 1.3;
      fx.burst(gap, y0 - 2 * s, s, fire.slice(0, 4), 22, 16, -10, 620);
      fx.burst(gap, y0 - s, s, RUBBLE, 12, 14, 60, 560);
      const stop = () => ({ x: me.x, y: me.y - HOVER * s });
      await ride(g, c, () => [{ x: gap, y: y0 + 22 * s }, { x: gap + dir * 4 * s, y: y0 - 30 * s }, { x: stop().x - dir * 6 * s, y: stop().y - 22 * s }, stop()], 1500,
        { ease: easeOut, rear: true, fn: t => { c.alpha = Math.min(1, t * 6); if (c.y < y0 - 18 * s) c.clipY = null; } });
      c.clipY = null;
      const first = crack;
      if (first) animate(500, g, t => { first.open = 1 - t; }).then(() => props.delete(first)).catch(() => {});
      await animate(220, g, t => { c.pitch = lerp(c.pitch, 0, t); });
      // Aboard.
      p.eyes = dir > 0 ? 'right' : 'left';
      setShape(me, 'side', 'side', dir);
      await stepOver(g, c, true, () => ({ x: c.x, y: c.y }));
      setShape(me, 'side', 'side', dir);
      me.moving = true;
      c.reins = true;
      const cape = t => { const now = clockNow(); me.bob = Math.round(Math.sin(now / 120) * 0.5 * s); p.tail = 0.9 + Math.sin(now / 140) * 0.15; };
      // Away through the air in one long arc, and in over the spot.
      const goal = () => { end = spotPoint(me, spot) || end; return { x: end.x, y: end.y - HOVER * s }; };
      const a = { x: c.x, y: c.y }, D = Math.abs(goal().x - a.x), charge = !!g.duel;
      const peak = Math.max(28 * s, Math.min(a.y, goal().y) - (charge ? 12 * s : clamp(D * 0.28 + 14 * s, 22 * s, 52 * s)));
      const arc = () => { const b = goal(); return [a, { x: lerp(a.x, b.x, 0.25), y: peak }, { x: lerp(a.x, b.x, 0.75), y: peak }, b]; };
      c.speed = charge ? 1.9 : 1.4;
      await ride(g, c, arc, clamp(roughLength(arc()) / (SPEED * (charge ? 2 : 1) * s), charge ? 0.8 : 1.6, 3.6) * 1000, { rider: me, rear: true, fn: cape });
      await animate(200, g, t => { c.pitch = lerp(c.pitch, 0, t); me.rot = c.pitch; });
      me.bob = 0; p.tail = 0; me.rot = 0;
      c.reins = false;
      // Down onto the spot.
      await stepOver(g, c, false, () => spotPoint(me, spot), spotScale(me, spot));
      setShape(me, 'side', 'side', dir);
      p.eyes = dir > 0 ? 'right' : 'left';
      // The earth splits open ahead, and the team plunges down into it.
      const there = baseOf(spot), q1 = there.geom(), fwd = q1 ? clamp(me.x + dir * 34 * s, q1.x1 + 10 * s, q1.x2 - 10 * s) : me.x + dir * 34 * s;
      if (q1) crack2 = await splitOpen(g, there, fwd, 11);
      const y1 = q1 ? q1.y : me.y, from1 = { x: c.x, y: c.y };
      c.speed = 1.7;
      await ride(g, c, () => [from1, { x: from1.x + dir * 12 * s, y: from1.y - 10 * s }, { x: fwd - dir * 8 * s, y: y1 - 14 * s }, { x: fwd, y: y1 + 26 * s }], 1100,
        { ease: t => t * t, fn: t => { c.clipY = t > 0.4 ? y1 : null; } });
      fx.burst(fwd, y1 - 2 * s, s, fire.slice(0, 4), 20, 14, -10, 560);
      props.delete(c); c = null;
      if (crack2) { await animate(420, g, t => { crack2.open = 1 - easeInOut(t); }); props.delete(crack2); crack2 = null; }
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
      await wait(200, g);
    } finally {
      if (c) props.delete(c);
      for (const k of [crack, crack2]) if (k) props.delete(k);
      Object.assign(p, { tail: 0 });
      me.bob = 0; me.rot = 0;
    }
  },
};
