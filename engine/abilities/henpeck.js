// Pecking, a hen's way with bugs: she goes for it flat out, neck stretched and dirt flying, and
// hammers away at it with her beak, quick as a sewing machine. The last peck picks it up, up in the
// air it goes, and she swallows it. In a duel the last one sends the other one flying.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, rand } from '../core.js';
import { pointOf, pulse } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { shove, groundOf } from './weapons.js';
import { flurry, knockFlying } from './knockback.js';
import { peck } from './scratchcorn.js';
import { featherPuff } from './henflap.js';
import { ownLook, plainLook } from './ownlook.js';

const REACH = 7;                    // how far off she stands to peck, her pixels
const DUST = ['#E9E2D8', '#D8CFC2'];

export default {
  label: 'Beak attack',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, duel = !!mite.foe;
    let dir = Math.sign(mite.x - me.x) || me.face || 1;
    try {
      turnTo(me, dir);
      p.eyes = 'wide';
      await miteTo(g, mite, me.x + dir * 16 * s, 450);
      await wait(140, g);
      // At it, neck out, feet flying.
      ownLook(me, 'dash', { view: 'side', face: dir, leg: me.shapes.side.leg });
      p.legs = 'walk';
      const far = Math.abs(mite.x - me.x) - REACH * s, next = { at: 0 };
      if (far > 0) {
        await shove(g, () => mite.x - dir * REACH * s, clamp(far / s * 26, 160, 420), t => t, () => {
          const now = clockNow();
          p.stride = now / 45;
          if (now > next.at) { next.at = now + 60; fx.emit({ kind: 'square', x: me.x - dir * 4 * s, y: me.y - s, vx: -dir * rand(6, 14) * s, vy: -rand(4, 10) * s, g: 50 * s, life: 300, size: 0.6, color: DUST[Math.floor(now / 60) % 2], fade: 1 }); }
        });
      }
      Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center' });
      dir = Math.sign(mite.x - me.x) || dir;
      plainLook(me, dir);
      // Tock tock tock tock tock.
      flurry(g, mite, 120, 0.65);
      await peck(g, 5, k => {
        if (!mite.alive) return;
        mite.hit = k % 2 ? 0 : 1;
        fx.burst(me.x + dir * 6 * s, me.y - 3 * s, s, ['#FFFFFF', '#FFF3A0', ...mite.colors], 5, 11, 20, 240);
      }, 120);
      if (!mite.alive) return;
      if (duel) {
        await animate(90, g, t => { p.nod = t; });
        const flying = mite.final ? killMite(mite) : knockFlying(g, mite, dir, { far: 14, high: 9, ms: 520 });
        await animate(160, g, t => { p.nod = 1 - t; });
        await flying;
        return;
      }
      // Picked up, tossed, and down it goes.
      mite.hit = 0;
      await animate(110, g, t => { p.nod = t; });
      const y0 = groundOf(mite), x0 = mite.x;
      mite.ledge = null;
      const tossed = animate(620, g, t => {
        const beak = pointOf(me, [14, 5]);
        mite.x = lerp(x0, beak.x, t);
        mite.y = lerp(y0, beak.y + 2 * s, t) - 4 * 11 * s * t * (1 - t);
        mite.face = Math.floor(t * 10) % 2 ? 1 : -1;
      });
      tossed.catch(() => {});
      await animate(130, g, t => { p.nod = 1 - t; });
      p.eyes = 'up';
      await tossed;
      mite.alive = false;
      props.delete(mite);
      p.eyes = 'closed';
      pulse(me, 'sideSquash');
      const m = pointOf(me, [14, 5]);
      fx.burst(m.x, m.y, s, mite.colors, 5, 8, 40, 320);
      await wait(320, g);
      featherPuff(me, 1);
    } finally {
      Object.assign(p, { nod: 0, legs: 'stand', stride: 0, variant: null, eyes: 'center' });
      if (mite.alive && !mite.foe) killMite(mite);
      plainLook(me);
    }
    await wait(200, g);
  },
};
