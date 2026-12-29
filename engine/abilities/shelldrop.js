// Coming down, a snail's way: it tucks into its shell (snailshell.js) and drops, the shell turning
// over as it falls, lands with a bonk and bounces once, rolls a little way, rocks still, and it
// slides back out, blinking. It's only a way down ("down": true), and how it lands when it falls
// from anywhere; asked to go up, it takes another way.

import { clockNow } from '../clock.js';
import { wait, animate, tick, lerp, easeOut } from '../core.js';
import { spotPoint } from '../companion.js';
import { upInstead } from '../travel.js';
import * as fx from '../particles.js';
import { tuckIn, comeOut } from './snailshell.js';

const FALL = 300;                    // how fast it falls, its pixels per second per second
const DUST = ['#E9E2D8', '#D8CFC2', '#FFFFFF'];
const ROLL = 6;                      // how far it rolls on after the bounce, its pixels

export default {
  label: 'Shell drop',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    const dir = Math.sign(end.x - me.x) || me.face || 1, s = me.s;
    await tuckIn(g, dir, { quick: !from });
    me.rotAround = 'center';
    try {
      // Off and down, turning over, drifting to just short of the spot (it rolls the rest).
      const x0 = me.x, y0 = me.y, t0 = clockNow();
      let vy = from ? -14 * s : 0;
      for (;;) {
        await tick(g);
        end = spotPoint(me, spot) || end;
        const t = (clockNow() - t0) / 1000, h = Math.max(1, end.y - y0);
        me.y = Math.min(end.y, y0 + vy * t + 0.5 * FALL * s * t * t);
        const k = Math.min(1, (me.y - y0) / h);
        me.x = lerp(x0, end.x - dir * ROLL * s, k);
        me.rot = dir * Math.PI * 1.5 * k;
        if (me.y >= end.y) break;
      }
      // Bonk, a bounce, and it rolls on to the spot.
      fx.burst(me.x, me.y, s, DUST, 7, 6, 0, 320);
      const xa = me.x, ra = me.rot;
      await animate(380, g, t => {
        const q = spotPoint(me, spot) || end;
        me.y = q.y; me.jump = 4 * 4 * s * t * (1 - t);
        me.x = lerp(xa, q.x, easeOut(t));
        me.rot = ra + dir * (Math.PI / 2) * easeOut(t);
      });
      me.jump = 0;
      // Rocking still the right way up.
      const r0 = me.rot % (2 * Math.PI), r1 = Math.round(r0 / (2 * Math.PI)) * 2 * Math.PI;
      await animate(420, g, t => { me.rot = lerp(r0, r1, easeOut(t)) + dir * 0.18 * Math.sin(t * 2 * Math.PI) * (1 - t); });
    } finally { me.rot = 0; me.rotAround = 'feet'; me.jump = 0; }
    await wait(200, g);
    await comeOut(g, { peek: 700 });
  },
};
