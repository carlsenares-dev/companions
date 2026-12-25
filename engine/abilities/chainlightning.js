// Chain lightning: it turns side-on and thrusts its thunderbolt out at the pest. The air around it
// crackles, more and more, sparks crawling over it; then lightning leaps from the bolt's tip to
// the pest and holds there, crackling, while the current runs on from it and jumps along the
// ground beyond, forking, hop after hop, scorching every place it touches. The pest is lit up
// through and through, and with a last flash it's gone. It recoils, and lowers its bolt.
//
// It needs block arms and a thunderbolt it carries (weapons.js); the lightning is its outfit's
// (lightning.js).

import { wait, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, holdAt, carryAngle, fist, groundOf, onSurfaceOf } from './weapons.js';
import { lightningOf, bolt, flash, zap, scorch, crackle } from './lightning.js';
import { boltTip } from './thunderbolt.js';

const OUT = 2.0;                        // the arm thrust out at it, high (radians out from hanging, forward)
const HOPS = [11, 19, 26];              // where the current jumps on to beyond the pest, its pixels

export default {
  label: 'Chain lightning',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, colors = lightningOf(me), tempo = g.tempo ?? 1, a0 = carryAngle(me);
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 1.5 * s) });
    // The bolt's angle (as if it faced right) that points it at the pest, from its fist.
    const aim = () => { const f = fist(me), q = target(); return clamp(Math.atan2((q.x - f.x) * dir, -(q.y - f.y)), Math.PI / 2 - 0.4, Math.PI / 2 + 1.1); };
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    const live = [];
    try {
      // The bolt thrust out at it, and the air around it crackles, more and more.
      p.grip = weaponOf(me);
      await animate(300, g, t => { const k = easeOut(t); holdAt(me, lerp(0, OUT, k), lerp(a0, aim(), k)); me.rot = -dir * 0.04 * k; });
      live.push(crackle(me, () => boltTip(me, 0.6), { r: 4, every: 55, colors, sparks: 0.7 }));
      await animate(560, g, t => {
        holdAt(me, OUT + 0.05 * Math.sin(t * 30) * t, aim());
        if (Math.random() < 0.5 * t) zap(me, me.x + rand(-7, 7) * s, me.y - rand(4, 20) * s, 1, 6, colors);   // the air around it crackles
      });
      // Lightning leaps from the tip to the pest, and holds.
      bolt(me, () => boltTip(me), target, { grow: 70, hold: 760, fade: 200, forks: 1, width: 2, jag: 2.5, step: 4, flicker: 45, colors, tempo });
      await animate(70, g, t => { holdAt(me, OUT + 0.15 * t, aim()); me.rot = dir * 0.05 * t; });
      const hit = target();
      flash(me, hit.x, hit.y, 7, 240, colors);
      zap(me, hit.x, hit.y, 10, 16, colors);
      mite.hit = 1;
      const shock = crackle(me, target, { r: 3.5, every: 45, colors, sparks: 0.8 });
      live.push(shock);
      // The current runs on from it, hop after hop along the ground beyond, forking.
      let from = () => target();
      for (const [i, d] of HOPS.entries()) {
        const to = { x: onSurfaceOf(mite, mite.x + dir * d * s + rand(-2, 2) * s, s), y: ground() }, start = from;
        if (Math.abs(to.x - target().x) < 4 * s) break;                // (no room beyond it on its surface)
        bolt(me, start, () => to, { grow: 50, hold: 380 - i * 60, fade: 160, forks: 1, width: 1, jag: 2, step: 3, flicker: 50, colors, tempo });
        await animate(170, g, t => holdAt(me, OUT + 0.15 + 0.04 * Math.sin(t * 25), aim()));
        flash(me, to.x, to.y - s, 4, 180, colors);
        zap(me, to.x, to.y - s, 5, 10, colors);
        scorch(me, to.x, to.y, { wide: 2, life: 1200 });
        from = () => to;
      }
      await animate(220, g, t => holdAt(me, OUT + 0.15 + 0.04 * Math.sin(t * 25), aim()));
      // A last flash, and it's gone.
      shock.stop();
      const end = target();
      flash(me, end.x, end.y, 11, 320, colors);
      zap(me, end.x, end.y, 16, 20, colors);
      fx.burst(end.x, end.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 10, 30, 360);
      fx.star(end.x, end.y - 3 * s, 420);
      scorch(me, end.x, ground(), { wide: 4 });
      killMite(mite);
      for (const c of live) c.stop();
      // It recoils, and lowers its bolt.
      await animate(260, g, t => { holdAt(me, lerp(OUT + 0.15, 0.9, easeOut(t)), aim()); me.rot = dir * lerp(0.05, -0.06, easeOut(t)); });
      await animate(320, g, t => { holdAt(me, lerp(0.9, 0, easeInOut(t)), lerp(Math.PI / 2, a0, easeInOut(t))); me.rot = -dir * 0.06 * (1 - t); });
    } finally {
      for (const c of live) c.stop();
      Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
