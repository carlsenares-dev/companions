// Hiding in its shell, a snail's answer to anything that startles it: a start, and in it goes
// (snailshell.js), and as it hides a shiny slick spreads out in front of it (trail.js). A pest comes
// on, runs onto the slick and slips: its legs go out from under it and it skids, spinning, into the
// shell, bonk, and goes flying. The snail trembles a moment more, peeks out, eye stalks first, and
// slides out. In a duel the slick runs out under the other's feet, and it slips and goes flying.

import { wait, animate, clamp, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { ledgeOf } from './weapons.js';
import { knockFlying, IMPACT } from './knockback.js';
import { turnTo } from './jump.js';
import { tuckIn, tremble, comeOut } from './snailshell.js';
import { leave } from './trail.js';

const SLICK = 13;                    // how far its slick spreads in front of its shell, its pixels

export default {
  label: 'Hides in its shell',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || me.face || 1;
    const ledge = (me.anchor && baseOf(me.anchor)) || ledgeOf(mite);
    // A start, and into its shell.
    turnTo(me, dir);
    await animate(160, g, t => { me.jump = 4 * 1.5 * s * t * (1 - t); });
    me.jump = 0;
    await tuckIn(g, dir, { quick: true });
    // A shiny slick spreads out in front of it, as far as the other in a duel.
    const front = me.x + dir * (me.shape.bw / 2) * s, y = ledge?.geom()?.y ?? me.y;
    const reach = mite.foe ? clamp(Math.abs(mite.x - front) / s + 3, 6, 26) : SLICK;
    let at = front;
    await animate(450, g, t => {
      for (const far = front + dir * reach * s * t; (far - at) * dir > 0; at += dir * s) leave(me, ledge, at, y);
    });
    fx.star(front + dir * reach * s * 0.6, y - 2 * s, 500);
    await tremble(g, 380);
    if (!mite.foe) {
      // On it comes, onto the slick... and slips, skidding and spinning into the shell. Bonk.
      const edge = front + dir * reach * s;
      await miteTo(g, mite, edge, 450);
      const geo = mite.ledge?.geom();
      if (geo && mite.alive) {
        const d0 = mite.dx, d1 = front + dir * 2 * s - geo.x1;
        await animate(420, g, t => {
          mite.dx = lerp(d0, d1, t * t);
          mite.face = Math.floor(t * 10) % 2 ? 1 : -1;
          mite.hit = t > 0.5 ? 1 : 0;
        });
      }
      fx.burst(front, y - 2 * s, s, IMPACT, 9, 10, 0, 320);
      me.rotAround = 'feet';
      const bonk = knockFlying(g, mite, dir, { far: 24, high: 13, ms: 700 });
      bonk.catch(() => {});
      await animate(300, g, t => { me.rot = -dir * 0.12 * Math.sin(t * 3 * Math.PI) * (1 - t); });
      me.rot = 0;
      await bonk;
    } else {
      // The other slips where it stands and goes flying.
      await knockFlying(g, mite, dir, { far: 14, high: 9, ms: 600 });
    }
    await tremble(g, 300);
    await wait(250, g);
    await comeOut(g, { peek: 650 });
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
