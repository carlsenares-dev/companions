// A swarm of souls: it raises its bident and the souls of the dead rise out of the ground around
// it one by one, wailing little flames with eyes, and circle it. Then it turns and points the
// bident at the pest, and they stream off at it one after another in a long, swirling line,
// whirl round it in a tightening vortex that lifts it off its feet, and burst all together. What's
// left of them drifts up and fades.
//
// It needs block arms and a weapon it carries (weapons.js); the souls burn with its fire (souls.js).

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, holdAt, carryAngle, groundOf } from './weapons.js';
import { fireOf } from './fire.js';
import { soulsProp, soulBurst } from './souls.js';

const N = 8;                     // how many souls
const ORBIT = [13, 4];           // their circle around it, its pixels across and up and down
const VORTEX = [5, 2.5];         // ... and around the pest

export default {
  label: 'A swarm of souls',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, fire = fireOf(me);
    const ground = () => groundOf(mite);
    const middle = () => ({ x: me.x, y: me.y - 11 * s });
    setShape(me, 'normal', 'front');
    await wait(150, g);
    const swarm = soulsProp(me, N), souls = swarm.souls;
    const t0 = clockNow(), spin = () => (clockNow() - t0) / 1000 * 2.4;
    const orbitAt = i => { const c = middle(), a = spin() + (i / N) * Math.PI * 2; return { x: c.x + Math.cos(a) * ORBIT[0] * s, y: c.y + Math.sin(a) * ORBIT[1] * s, behind: Math.sin(a) < 0, face: -Math.sin(a) > 0 ? 1 : -1 }; };
    try {
      // Up goes the bident, and the souls rise out of the ground around it one by one.
      p.armR = 'up'; p.eyes = 'up';
      setShape(me, 'stretch');
      const from = souls.map((_, i) => ({ x: me.x + (i % 2 ? 1 : -1) * rand(6, 14) * s, y: me.y }));
      await animate(1300, g, t => souls.forEach((soul, i) => {
        const k = clamp((t - i * 0.07) / 0.45, 0, 1), o = orbitAt(i);
        if (k > 0 && soul.alpha === 0) fx.burst(from[i].x, from[i].y, s, ['#120E1C', '#231D33', fire[2]], 5, 6, 10, 300);
        Object.assign(soul, { x: lerp(from[i].x, o.x, easeInOut(k)), y: lerp(from[i].y, o.y, easeInOut(k)) - Math.sin(Math.PI * k) * 6 * s,
          alpha: k > 0 ? (o.behind && k >= 1 ? 0.55 : 1) : 0, face: o.face });
      }));
      setShape(me, 'normal');
      // It turns to the pest and points the bident at it.
      setShape(me, 'side', 'side', dir);
      p.eyes = dir > 0 ? 'right' : 'left';
      p.grip = weaponOf(me);
      const a0 = carryAngle(me);
      await animate(320, g, t => {
        holdAt(me, lerp(Math.PI, 1.5, easeOut(t)), lerp(0, Math.PI / 2 - 0.1, easeOut(t)));
        souls.forEach((soul, i) => { const o = orbitAt(i); Object.assign(soul, { x: o.x, y: o.y, alpha: o.behind ? 0.55 : 1, face: o.face }); });
      });
      pulse(me, 'sideSquash');
      // Off they stream at it, one after another, swirling, and whirl round it.
      const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 2 * s) });
      const starts = souls.map(() => null), lift = { y: 0 };
      let struck = false;
      const vortexAt = (i, tight) => {
        const q = target(), a = spin() * 2.2 + (i / N) * Math.PI * 2;
        return { x: q.x + Math.cos(a) * VORTEX[0] * tight * s, y: q.y - lift.y + Math.sin(a) * VORTEX[1] * tight * s - 2 * s, face: -Math.sin(a) > 0 ? 1 : -1 };
      };
      if (!mite.foe) mite.ledge = null;
      const y0 = mite.y;
      await animate(1500, g, t => souls.forEach((soul, i) => {
        const k = clamp((t - i * 0.06) / 0.4, 0, 1);
        if (k <= 0) { const o = orbitAt(i); Object.assign(soul, { x: o.x, y: o.y, alpha: o.behind ? 0.55 : 1 }); return; }
        starts[i] ||= { x: soul.x, y: soul.y };
        const v = vortexAt(i, 1 - 0.4 * clamp((t - 0.6) / 0.4, 0, 1)), e = easeInOut(k), st = starts[i];
        const wob = Math.sin(k * Math.PI * 3 + i) * (1 - k) * 4 * s;
        Object.assign(soul, { x: lerp(st.x, v.x, e), y: lerp(st.y, v.y, e) + wob - Math.sin(Math.PI * k) * 8 * s, alpha: 1, face: k < 1 ? dir : v.face });
        if (k >= 1 && !soul.arrived) {
          soul.arrived = true;
          soulBurst(me, soul.x, soul.y, 3);
          if (!struck) { struck = true; mite.hit = 1; fx.star(mite.x, mite.y - 3 * s, 360); }
        }
        if (struck) { lift.y = 3 * s * clamp((t - 0.45) / 0.4, 0, 1); mite.y = y0 - lift.y; mite.hit = Math.floor(t * 12) % 2; }
      }));
      // They burst all together.
      const q = target();
      for (const soul of souls) soul.alpha = 0;
      fx.burst(q.x, q.y - 2 * s, s, ['#FFFFFF', ...fire.slice(0, 3)], 20, 15, -8, 520);
      fx.star(q.x, q.y - 3 * s, 480); fx.star(q.x - 4 * s, q.y - 6 * s, 380); fx.star(q.x + 4 * s, q.y, 380);
      mite.hit = 1;
      killMite(mite);
      // What's left of them drifts up and fades.
      const wisps = souls.slice(0, 3).map((soul, i) => ({ soul, x: q.x + (i - 1) * 4 * s, y: q.y - 2 * s }));
      await animate(900, g, t => wisps.forEach(({ soul, x, y }, i) => Object.assign(soul, { x: x + Math.sin(t * 6 + i) * 1.5 * s, y: y - t * 18 * s, alpha: 0.8 * (1 - t), face: i % 2 ? 1 : -1 })));
      await animate(260, g, t => holdAt(me, lerp(1.5, 0, easeInOut(t)), lerp(Math.PI / 2 - 0.1, a0, easeInOut(t))));
    } finally {
      props.delete(swarm);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
