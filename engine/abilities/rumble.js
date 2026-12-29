// Thunder, just because it can: it raises its thunderbolt to the sky and a storm cloud rolls in
// high above it. The cloud rumbles and shakes, flickering, and the ground trembles under everyone
// near (they jump); then a fork of lightning cracks out of it down to the ground some way off,
// and the thunder rolls away. It looks rather pleased with itself.
//
// It needs block arms and a thunderbolt it carries (weapons.js).

import { wait, animate, lerp, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { weaponOf, holdAt, carryAngle, onSurface } from './weapons.js';
import { lightningOf, cloud, bolt, flash, zap, scorch } from './lightning.js';
import { startle } from './warcry.js';

export default {
  label: 'Makes thunder',
  size: 'big',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, colors = lightningOf(me), a0 = carryAngle(me), dir = Math.random() < 0.5 ? 1 : -1;
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    const sky = { x: me.x + dir * 10 * s, y: Math.max(12 * s, me.y - 46 * s) };
    let storm = null;
    try {
      // The bolt raised to the sky, and a storm cloud rolls in high above.
      p.grip = weaponOf(me); p.eyes = 'up';
      await animate(360, g, t => holdAt(me, lerp(0, 2.8, easeOut(t)), lerp(a0, 0.25, easeOut(t))));
      storm = cloud(me, { ...sky, w: 26, h: 8, grow: 0 });
      await animate(800, g, t => { storm.grow = easeOut(t); });
      // It rumbles and shakes, flickering, and the ground trembles.
      storm.flicker = 0.15;
      startle(me, 70);
      await animate(900, g, t => { storm.x = sky.x + Math.sin(t * 70) * 0.6 * s; me.bob = Math.round(Math.sin(t * 50) * 0.4 * s); });
      me.bob = 0;
      // A fork of lightning cracks down out of it, some way off.
      const at = { x: onSurface(me, me.x + dir * rand(22, 34) * s), y: me.y }, from = { x: storm.x + dir * 4 * s, y: storm.y };
      bolt(me, () => from, () => at, { grow: 70, hold: 220, fade: 260, forks: 2, width: 2, jag: 3, step: 5,
        forkTo: k => ({ x: at.x + (k ? -1 : 1) * rand(5, 9) * s, y: at.y }), colors });
      storm.flicker = 1;
      await wait(70, g);
      storm.flicker = 0.08;
      flash(me, at.x, at.y - 2 * s, 9, 300, colors);
      zap(me, at.x, at.y - s, 12, 18, colors);
      scorch(me, at.x, at.y, { wide: 3 });
      startle(me, 70);
      // It looks rather pleased with itself, and the storm drifts off.
      await animate(300, g, t => holdAt(me, lerp(2.8, 0, easeInOut(t)), lerp(0.25, a0, easeInOut(t))));
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      pulse(me, 'stretch');
      const c = storm;
      storm = null;
      animate(1200, g, t => Object.assign(c, { x: sky.x + dir * 30 * s * t, alpha: 1 - t, flicker: 0.05 * (1 - t) }))
        .then(() => props.delete(c), () => props.delete(c));
      await wait(800, g);
      p.eyes = 'center';
      await wait(400, g);
    } finally {
      if (storm) props.delete(storm);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
      me.bob = 0;
    }
    setShape(me, 'normal', 'front');
  },
};
