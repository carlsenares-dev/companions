// Riding a storm cloud, the way the cloud-gatherer gets about: it raises its thunderbolt and a
// storm cloud billows up around its feet, swelling until it stands in it. The cloud lifts it and
// carries it, slow and stately, up to a cruising height and across to the spot, rumbling,
// lightning flickering in it and rain falling under it, while it stands tall, bolt raised, cloak
// streaming. Over the spot the cloud sinks, it steps down, and the cloud rains itself out and
// is gone.
//
// Any way: up, down or across. It needs block arms and a thunderbolt it carries (weapons.js).

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { weaponOf, holdAt, carryAngle } from './weapons.js';
import { lightningOf, cloud, zap, bolt, STORM_CLOUD } from './lightning.js';

const SPEED = 42;           // its pixels per second through the air, about (twice that in a fight)
const SINK = 3;             // how far its feet are in the cloud, its pixels

// A point on the curve from a to d, bent toward b and c (a cubic Bezier), at t.
function bezier([a, b, c, d], t) {
  const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: k[0] * a.x + k[1] * b.x + k[2] * c.x + k[3] * d.x, y: k[0] * a.y + k[1] * b.y + k[2] * c.y + k[3] * d.y };
}
const roughLength = ([a, b, c, d]) => (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y) + Math.hypot(d.x - c.x, d.y - c.y) + Math.hypot(d.x - a.x, d.y - a.y)) / 2;

export default {
  label: 'Storm ride',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || 1, colors = lightningOf(me), a0 = carryAngle(me);
    let ride = null;
    try {
      // The bolt raised, and a storm cloud billows up around its feet.
      setShape(me, 'side', 'side', dir);
      p.grip = weaponOf(me); p.eyes = 'up';
      await animate(320, g, t => holdAt(me, lerp(0, 2.6, easeOut(t)), lerp(a0, 0.2, easeOut(t))));
      ride = cloud(me, { x: me.x, y: me.y + SINK * s0, w: 24, h: 8, grow: 0, colors: STORM_CLOUD });
      await animate(650, g, t => {
        ride.grow = easeOut(t);
        if (Math.random() < 0.7) {
          const a = rand(0, Math.PI * 2), d = rand(10, 16) * s0;
          fx.emit({ kind: 'square', x: me.x + Math.cos(a) * d, y: me.y + Math.sin(a) * d * 0.4, vx: -Math.cos(a) * d * 2, vy: -Math.sin(a) * d * 0.8, life: 450, size: rand(1.2, 2), color: pick(STORM_CLOUD), shrink: true, fade: 0.7 });
        }
      });
      ride.flicker = 0.02; ride.rain = 0.35;
      p.eyes = dir > 0 ? 'right' : 'left';
      // Up, across and down to the spot, slow and stately.
      const from = { x: me.x, y: me.y }, goal = () => { end = spotPoint(me, spot) || end; return end; };
      const top = Math.max(26 * s0, Math.min(from.y, goal().y) - clamp(Math.abs(goal().x - from.x) * 0.2 + 10 * s0, 14 * s0, 32 * s0));
      const path = () => { const q = goal(); return [from, { x: lerp(from.x, q.x, 0.15), y: top }, { x: lerp(from.x, q.x, 0.85), y: top }, { x: q.x, y: q.y - 2 * s0 }]; };
      const ms = clamp(roughLength(path()) / ((g.duel ? 2 : 1) * SPEED * s0), 1.6, 5) * 1000;
      me.moving = true;
      let last = { ...from };
      await animate(ms, g, t => {
        const q = bezier(path(), easeInOut(t)), now = clockNow();
        me.x = q.x; me.y = q.y + Math.sin(now / 420) * 0.6 * s0;
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.6) / 0.35, 0, 1)));
        Object.assign(ride, { x: me.x, y: me.y + SINK * me.s, s: me.s });
        p.tail = 0.7 + Math.sin(now / 160) * 0.15;                       // its cloak streaming
        me.rot = clamp((q.x - last.x) / (2 * me.s), -1, 1) * dir * 0.04;
        holdAt(me, 2.6 + Math.sin(now / 300) * 0.05, 0.2);
        if (Math.random() < 0.012) bolt(me, () => ({ x: ride.x + rand(-6, 6) * me.s, y: ride.y }), () => ({ x: ride.x + rand(-8, 8) * me.s, y: ride.y + rand(8, 14) * me.s }), { grow: 40, hold: 60, fade: 90, forks: 0, width: 1, jag: 1.6, step: 2.5, colors });
        last = q;
      });
      me.rot = 0;
      // Down onto the spot: the cloud sinks, and it steps out of it.
      end = goal();
      const y0 = me.y;
      await animate(380, g, t => { me.y = lerp(y0, end.y, easeOut(t)); me.x = end.x; Object.assign(ride, { x: me.x, y: me.y + SINK * me.s }); });
      me.y = end.y; me.s = s1;
      p.tail = 0;
      zap(me, me.x, me.y, 6, 10, colors);
      await animate(260, g, t => holdAt(me, lerp(2.6, 0, easeInOut(t)), lerp(0.2, a0, easeInOut(t))));
      p.grip = null; p.armR = 'side'; p.wrist = 0;
      // The cloud rains itself out and is gone.
      const c = ride;
      ride = null;
      animate(900, g, t => { Object.assign(c, { y: end.y + SINK * me.s + 4 * me.s * t, grow: 1 - 0.4 * t, rain: 0.35 * (1 - t), alpha: 1 - t * t }); })
        .then(() => props.delete(c), () => props.delete(c));
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
      await wait(300, g);
    } finally {
      if (ride) props.delete(ride);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', tail: 0 });
      me.rot = 0;
    }
  },
};
