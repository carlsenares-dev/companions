// The arm throw (a zombie): it takes its own arm off, winds up and throws it like a boomerang. Round
// and round it whirls, knocks the pest over, curves up and comes back, and it catches it with its
// sleeve and twists it tight.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, killMite } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { looseArm, shoulder, screwIn } from './loosearm.js';

const SPIN = 0.024;              // how fast it whirls (radians per ms)

export default {
  label: 'Throws his arm',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const dir = Math.sign(mite.x - me.x) || 1;
    let arm = null;
    me.rotAround = 'feet';
    try {
      setShape(me, 'side', 'side', dir);
      await wait(160, g);
      // It reaches back with it...
      p.variant = 'smile';
      await animate(260, g, t => { p.armR = -1.9 * easeOut(t); me.rot = -dir * 0.12 * easeOut(t); });
      await wait(90, g);
      await animate(110, g, t => { p.armR = lerp(-1.9, 1.5, t); me.rot = dir * lerp(-0.12, 0.12, t); });
      // ...and lets go, arm and all.
      p.armR = 'none';
      arm = looseArm(me);
      const at = shoulder(me), from = { x: at.x + dir * 4 * s, y: at.y - 2 * s }, aim = () => ({ x: mite.x, y: mite.y - 3 * mite.s });
      let to = aim();
      const ms = clamp(Math.hypot(to.x - from.x, to.y - from.y) / s * 9, 220, 560), t0 = clockNow();
      const whirl = () => { arm.rot = dir * (clockNow() - t0) * SPIN; };
      p.variant = 'oh';
      await animate(ms, g, t => {
        to = aim();
        arm.x = lerp(from.x, to.x, t); arm.y = lerp(from.y, to.y, t) - 4 * 3 * s * t * (1 - t);
        whirl();
        me.rot = dir * 0.12 * (1 - t);
      });
      mite.hit = 1;
      fx.burst(to.x, to.y, s, mite.colors, 6, 9, 20 * s, 320);
      fx.star(to.x, to.y, 260);
      killMite(mite);
      // Past it, up and round, and home.
      const far = { x: to.x + dir * 7 * s, y: to.y - 11 * s };
      await animate(ms * 1.35, g, t => {
        const u = 1 - t, end = shoulder(me);
        arm.x = u * u * to.x + 2 * u * t * (far.x + dir * 6 * s) + t * t * end.x;
        arm.y = u * u * to.y + 2 * u * t * (far.y - 6 * s) + t * t * end.y;
        whirl();
      });
      props.delete(arm); arm = null;
      p.variant = 'smile';
      await animate(120, g, t => { me.rot = -dir * 0.1 * Math.sin(t * Math.PI); });
      await screwIn(g);
      await wait(220, g);
    } finally {
      if (arm) props.delete(arm);
      me.rot = 0;
      Object.assign(p, { armR: 'side', variant: null });
    }
  },
};
