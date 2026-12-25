// Stinging in a dive: she backs off and up, flies a loop to get up speed, turns her tail to it, and
// down she comes, sting first. Boing! The pest goes flying one way and she bounces off the other,
// a dotted line showing where she's been.

import { wait, animate, lerp, easeOut, easeInOut } from '../core.js';
import { pulse } from '../companion.js';
import { miteTo } from '../acts.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { trailProp, loop } from './buzztrail.js';
import { knockFlying } from './knockback.js';

export default {
  label: 'Dives at it, sting first',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, x0 = me.x;
    let dir = Math.sign(mite.x - me.x) || me.face || 1, flying = null;
    const trail = trailProp(me);
    turnTo(me, dir);
    try {
      p.pace = 1.7;
      p.eyes = 'wide';
      await miteTo(g, mite, me.x + dir * 18 * s, 500);
      // Back and up, and round.
      me.moving = true;
      await animate(260, g, t => { me.x = x0 - dir * 4 * s * easeOut(t); me.jump = 9 * s * easeOut(t); });
      p.eyes = 'center';
      await loop(g, dir, { r: 5, ms: 420 });
      // Over to it, tail first, and down.
      dir = Math.sign(mite.x - me.x) || dir;
      turnTo(me, -dir);
      const from = me.x, up = me.jump;
      me.rotAround = 'center';
      await animate(230, g, t => { me.x = lerp(from, mite.x - dir * 6 * s, easeInOut(t)); me.jump = up + 5 * s * Math.sin(Math.PI * t * 0.5); me.rot = dir * 0.75 * t; });
      const high = me.jump;
      await animate(130, g, t => { me.x = mite.x - dir * 6 * s; me.jump = lerp(high, 1 * s, t * t); });
      // Boing!
      pulse(me, 'sideSquash');
      fx.burst(mite.x, mite.y - 3 * s, s, ['#FFFFFF', '#FFC83D', ...mite.colors], 10, 13, 0, 320);
      flying = knockFlying(g, mite, dir, { far: 15, high: 10, ms: 620 });
      flying.catch(() => {});
      const hit = me.x;
      await animate(460, g, t => { me.x = lerp(hit, x0, easeOut(t)); me.jump = (1 - t) * s + 15 * s * 4 * t * (1 - t) * 0.8; me.rot = dir * 0.75 * (1 - easeInOut(t)) ; });
      Object.assign(me, { x: x0, jump: 0, rot: 0, rotAround: 'feet' });
      trail.stop();
      turnTo(me, dir);
      await flying;
      turnTo(me, 0);
      p.eyes = 'closed';
      await wait(300, g);
    } finally {
      trail.stop();
      Object.assign(p, { eyes: 'center', pace: 1 });
      Object.assign(me, { x: x0, jump: 0, rot: 0, rotAround: 'feet', moving: false });
      turnTo(me, 0);
    }
  },
};
