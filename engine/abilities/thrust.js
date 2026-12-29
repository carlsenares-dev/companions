// A spear thrust, like a Greek hoplite's: it turns side-on to the pest, brings its spear down
// level, pointing at it, and lets it come. Then it draws back and drives the spear forward, lunging
// a step into it, a white streak along the shaft and a flash where the tip strikes. The first
// thrust knocks the pest back, the second finishes it.
//
// It needs block arms and a spear among its own items ("items": { "spear" } in design.json, see
// weapons.js): its weapon (weaponOf).

import { wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { flurry } from './knockback.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, shove } from './weapons.js';

const READY = 0.35, BACK = -0.25, LUNGE = 0.95;   // the arm's turn out from hanging (radians, forward)
const LEVEL = Math.PI / 2 + 0.22;                 // the spear at the ready: pointing forward, a little down
const STREAK = ['#FFFFFF', '#F4F1EA', '#E0DCD4'];

export default {
  label: 'Spear thrust',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon));
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    // The spear's angle (as if it faced right) that points the tip at the pest's middle, from the fist.
    const aim = () => {
      const f = fist(me), dx = (mite.x - f.x) * dir, dy = mite.y - 1.5 * s - f.y;
      return clamp(Math.atan2(dx, -dy), Math.PI / 2 - 0.15, Math.PI / 2 + 0.6);
    };
    const hold = (out, angle) => holdAt(me, out, angle);
    try {
      // Down comes the spear, level and pointing at it, and the pest comes at it.
      p.grip = weapon;
      const a0 = carryAngle(me);
      await animate(260, g, t => hold(lerp(0, READY, easeOut(t)), lerp(a0, LEVEL, easeOut(t))));
      await miteTo(g, mite, me.x + dir * (reach + 3) * s, 650);
      flurry(g, mite, 360);
      for (let k = 0; k < 2 && mite.alive; k++) {
        // Drawn back, leaning into the back foot...
        const angle = aim();
        await animate(200, g, t => { hold(lerp(READY, BACK, easeOut(t)), angle); me.rot = -dir * 0.05 * easeOut(t); });
        await wait(90, g);
        // ...and driven forward with a step into it.
        let last = null;
        await shove(g, me.x + dir * 2.5 * s, 110, t => t * t, t => {
          const k2 = t * t;
          hold(lerp(BACK, LUNGE, k2), angle);
          me.rot = dir * lerp(-0.05, 0.08, k2);
          const tip = along(me, fist(me), gripAngle(me), reach);
          if (last) for (let i = 1; i <= 3; i++) {
            fx.emit({ kind: 'square', x: lerp(last.x, tip.x, i / 3), y: lerp(last.y, tip.y, i / 3), life: 160, size: 0.45, color: STREAK[i % 3], fade: 0.8 });
          }
          last = tip;
        });
        const tip = along(me, fist(me), gripAngle(me), reach);
        fx.burst(tip.x, tip.y, s, ['#FFFFFF', '#FFE9A8', ...mite.colors.slice(0, 2)], 9, 9, 30, 320);
        fx.star(tip.x, tip.y - s, 300);
        mite.hit = 1;
        if (k === 0) {
          await miteTo(g, mite, mite.x + dir * 6 * s, 170);                // knocked back
          mite.hit = 0;
          await animate(240, g, t => { hold(lerp(LUNGE, READY, easeInOut(t)), angle); me.rot = dir * 0.08 * (1 - t); });
          await miteTo(g, mite, me.x + dir * (reach + 3) * s, 320);        // and it comes back for more
        } else {
          await wait(160, g);
          killMite(mite);
          await animate(300, g, t => { hold(lerp(LUNGE, READY, easeInOut(t)), angle); me.rot = dir * 0.08 * (1 - t); });
        }
      }
      // The spear back up, as it carries it.
      await animate(240, g, t => hold(lerp(READY, 0, t), lerp(LEVEL, a0, easeOut(t))));
    } finally {
      Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
