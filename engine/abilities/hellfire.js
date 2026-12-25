// A wave of underworld fire: it turns side-on, sweeps its bident back low and crouches, while its
// fire gathers at its feet and the flames of its crown leap up. Then it swings the bident forward
// along the ground and a wave of fire rolls out from its feet, growing as it goes and leaving the
// ground burning behind it. It breaks over the pest in a pillar of fire, and the pest is gone; the
// wave runs on a little and dies down.
//
// It needs block arms and a weapon it carries (weapons.js); the fire is its outfit's (fire.js).

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, groundOf, onSurfaceOf } from './weapons.js';
import { fireOf, burning, pillar } from './fire.js';

const SPEED = 95;          // how fast the wave rolls, its pixels per second
const STEP = 2;            // a new wall of flame every this many of its pixels
const PAST = 10;           // how far it runs on past the pest
const BACK = -1.83;        // the bident swept back over its shoulder: pointing behind it, a little down (radians from up, as if facing right)

export default {
  label: 'A wave of underworld fire',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, fire = fireOf(me), reach = reachOf(itemPx(me, weaponOf(me)));
    const ground = () => groundOf(mite);
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    try {
      // Back and low goes the bident, and its fire gathers at its feet.
      p.grip = weaponOf(me);
      const a0 = carryAngle(me);
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      p.legs = 'spread';
      burning(me, me.x, me.y, fire, { wide: 3, tall: 3, life: 1500 });
      await animate(760, g, t => {
        const k = easeInOut(Math.min(1, t * 1.4));
        holdAt(me, lerp(0, -0.45, k), lerp(a0, BACK, k));
        me.rot = -dir * 0.07 * k;
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y - s, vx: rand(-3, 3) * s, vy: -rand(8, 16) * s, life: rand(250, 420),
          size: rand(0.4, 0.7), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
        if (Math.random() < 0.4 * t && me.bbox) fx.emit({ kind: 'square', x: me.x + rand(-4, 4) * s, y: me.bbox.t + rand(0, 2) * s, vx: rand(-2, 2) * s, vy: -rand(10, 20) * s,
          life: rand(250, 400), size: rand(0.4, 0.7), color: pick(fire.slice(0, 2)), shrink: true, fade: 1 });
        if (t > 0.3) {                                     // its prongs catch fire
          const q = along(me, fist(me), gripAngle(me), reach);
          fx.emit({ kind: 'square', x: q.x + rand(-2, 2) * s, y: q.y + rand(-1, 1) * s, vx: rand(-2, 2) * s, vy: -rand(5, 12) * s, life: rand(200, 340),
            size: rand(0.4, 0.8), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
        }
      });
      p.eyes = dir > 0 ? 'right' : 'left';
      fx.star(me.x + dir * 4 * s, me.y - 10 * s, 300);
      // The sweep: forward along the ground, and the wave rolls out.
      setShape(me, 'side', 'side', dir);
      pulse(me, 'stretch');
      // (forward and low: under it, through pointing down)
      animate(220, g, t => { const k = easeOut(t); holdAt(me, lerp(-0.45, 1.5, k), lerp(BACK + 2 * Math.PI, Math.PI / 2 + 0.25, k)); me.rot = dir * lerp(-0.07, 0.08, k); }).catch(() => {});
      const x0 = me.x + dir * 5 * s, end = () => Math.abs(mite.x - x0) + PAST * s;
      let next = 0, struck = false, hit = null;
      const t0 = clockNow();
      await animate(clamp((Math.abs(mite.x - x0) / s + PAST) / SPEED, 0.25, 1.6) * 1000, g, () => {
        const along = Math.min(end(), (clockNow() - t0) / 1000 * SPEED * s);
        while (next * STEP * s <= along) {
          const d = next * STEP * s, x = onSurfaceOf(mite, x0 + dir * d, s), k = clamp(d / Math.max(1, Math.abs(mite.x - x0)), 0, 1);
          const past = !struck ? 0 : clamp((d - Math.abs(mite.x - x0)) / (PAST * s), 0, 1);
          pillar(me, x, ground(), fire, { w: 1, h: lerp(5, 10, k) * (1 - past * 0.7), ms: 360 });
          burning(me, x, ground(), fire, { wide: 1, tall: lerp(2, 3.5, k) * (1 - past * 0.5), life: rand(900, 1300) });
          next++;
        }
        // It breaks over the pest.
        if (!struck && along >= Math.abs(mite.x - x0) - 2 * s) {
          struck = true;
          pillar(me, mite.x, ground(), fire, { w: 2, h: 16, ms: 760 });
          burning(me, mite.x, ground(), fire, { wide: 4, tall: 4, life: 1600 });
          fx.burst(mite.x, mite.y - 2 * s, s, ['#FFFFFF', ...fire.slice(0, 3)], 16, 14, -10, 500);
          fx.star(mite.x, mite.y - 5 * s, 420);
          mite.hit = 1;
          hit = wait(180, g).then(() => killMite(mite));
          hit.catch(() => {});
        }
      });
      if (hit) await hit;
      p.legs = 'stand';
      await wait(380, g);
      // It stands tall again.
      await animate(320, g, t => { holdAt(me, lerp(1.5, 0, easeInOut(t)), lerp(Math.PI / 2 + 0.25, a0, easeInOut(t))); me.rot = dir * 0.08 * (1 - t); });
    } finally {
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', legs: 'stand', eyes: 'center' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
