// Travelling as lightning: it raises its thunderbolt, the air around it crackles and it glows
// whiter and whiter, then in a flash it becomes a bolt of lightning that shoots up into the sky
// and it's gone. A moment later lightning strikes down out of the sky where it wants to be, and
// there it is in the flash, down on one knee, sparks crackling off it and the ground scorched
// around it; it rises slowly, and the crackle dies away.
//
// Any way: up, down or across, in a moment. It needs block arms and a thunderbolt it carries
// (weapons.js); the lightning is its outfit's (lightning.js).

import { wait, animate, lerp, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { blendHex } from '../color.js';
import { weaponOf, holdAt, carryAngle } from './weapons.js';
import { lightningOf, bolt, flash, zap, scorch, crackle } from './lightning.js';
import { startle } from './warcry.js';

// It glows: every color blended toward white by k.
const glowing = k => color => (color[0] === '#' ? blendHex(color.slice(0, 7), '#FFFFFF', k) : color);

export default {
  label: 'Lightning jump',
  size: 'big',
  // (It leaps out of the way of a big attack, or comes down: getaway.js.)
  leaves(me, x, y, lands) { flash(me, x, y - 2 * me.s, lands ? 6 : 11, 200); zap(me, x, y - 2 * me.s, lands ? 6 : 14, 20); },
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, colors = lightningOf(me), a0 = carryAngle(me), dir = Math.sign(end.x - me.x) || 1;
    const sky = x => ({ x, y: -6 * me.s });
    let charge = null;
    try {
      // The bolt raised high; it crackles and glows whiter and whiter.
      setShape(me, 'side', 'side', dir);
      p.grip = weaponOf(me); p.eyes = 'up';
      await animate(300, g, t => holdAt(me, lerp(0, 3.0, easeOut(t)), lerp(a0, 0, easeOut(t))));
      charge = crackle(me, () => ({ x: me.x, y: me.y - 7 * s0 }), { r: 8, every: 60, colors, sparks: 0.6 });
      await animate(620, g, t => { me.tint = glowing(0.75 * t * t); me.bob = Math.round(Math.sin(t * 40) * t * 0.4 * s0); });
      charge.stop(); charge = null;
      // In a flash it's a bolt of lightning, shooting up into the sky, and gone.
      const at = { x: me.x, y: me.y };
      bolt(me, () => at, () => sky(at.x + dir * 4 * me.s), { grow: 70, hold: 160, fade: 220, forks: 2, width: 3, jag: 2.5, step: 5, colors });
      flash(me, at.x, at.y - 7 * s0, 12, 360, colors);
      zap(me, at.x, at.y - 6 * s0, 16, 22, colors);
      scorch(me, at.x, at.y, { wide: 3, life: 1400 });
      me.alpha = 0; me.bob = 0;
      me.moving = true;
      await wait(380, g);
      // It strikes down where it wants to be...
      end = spotPoint(me, spot) || end;
      me.s = spotScale(me, spot);
      const s = me.s, down = { ...end };
      bolt(me, () => sky(down.x - dir * 3 * s), () => down, { grow: 70, hold: 200, fade: 260, forks: 3, width: 3, jag: 3, step: 5,
        forkTo: k => ({ x: down.x + (k % 2 ? -1 : 1) * (5 + 3 * k) * s, y: down.y }), colors });
      await wait(70, g);
      // ...and there it is, down on one knee in the flash.
      me.x = end.x; me.y = end.y;
      flash(me, end.x, end.y - 6 * s, 13, 420, colors);
      zap(me, end.x, end.y - 4 * s, 20, 24, colors);
      scorch(me, end.x, end.y, { wide: 5, life: 1800 });
      startle(me, 50);
      me.alpha = 1;
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      me.shape = { ...me.shapes.sideSquash };
      Object.assign(p, { legs: 'spread' });
      holdAt(me, 0.9, Math.PI - 0.5);
      charge = crackle(me, () => ({ x: me.x, y: me.y - 6 * s }), { r: 7, every: 70, colors, sparks: 0.5 });
      await animate(700, g, t => { me.tint = glowing(0.75 * (1 - t)); });
      me.tint = null;
      charge.stop(); charge = null;
      // It rises slowly, and the crackle dies away.
      p.legs = 'stand';
      setShape(me, 'side', 'side', dir);
      pulse(me, 'stretch');
      await animate(360, g, t => holdAt(me, lerp(0.9, 0, easeInOut(t)), lerp(Math.PI - 0.5, a0, easeInOut(t))));
      zap(me, me.x, me.y - 5 * s, 4, 8, colors);
      p.eyes = 'center';
      setShape(me, 'normal', 'front');
      await wait(200, g);
    } finally {
      charge?.stop();
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', legs: 'stand' });
      me.tint = null; me.alpha = 1; me.bob = 0;
    }
  },
};
