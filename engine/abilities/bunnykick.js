// How a cat deals with anything that moves (this cat): low on the ground, pupils huge, its rump
// wiggling, it springs, hugs its catch tight with its front paws and kicks it with both hind feet as
// fast as it can, fluff flying, and the last kick sends it off. Then it sits there and looks the
// other way: what pest?
//
// stalk() (down low with its rump wiggling) and bigEyes() are for its game with the red dot (laserdot.js).

import { wait, animate, rand, pick, paced } from '../core.js';
import { setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { strike, onFeet } from './catposes.js';
import { sitDown, standUp } from './sitdown.js';
import { leap } from './nekoleap.js';
import { knockFlying, tumble } from './knockback.js';

const KICKS = 8;
const TIGHT = 7;                 // from its middle to what it hugs, its pixels

// Pupils as big as they get: the colored rim of its eyes goes dark. False: as they were.
export function bigEyes(me, on = true) {
  me.pose.swap = on ? { Y: 'K', y: 'K', U: 'K', u: 'K', V: 'K', v: 'K' } : null;
}

// Down low facing `dir`, eyes huge, its rump wiggling for ms.
export async function stalk(g, dir, ms = 900) {
  const me = g.me, p = me.pose;
  bigEyes(me);
  strike(me, 'hunt', dir);
  await wait(ms * 0.4, g);
  await animate(ms * 0.6, g, t => { me.rot = 0.045 * Math.sin(t * ms * 0.6 / 22); p.tail = 0.3 * Math.sin(t * 16); });
  me.rot = 0; p.tail = 0;
}

export default {
  label: 'Bunny kick',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor);
    let flight = null;
    me.moving = true;
    try {
      await stalk(g, dir, 800);
      onFeet(me, dir);
      const ground = me.y;
      await leap(g, () => ({ x: mite.x - dir * TIGHT * s, y: base?.geom()?.y ?? ground }), { high: 8, speed: 90 });
      // Got it. Both arms round it...
      if (mite.alive) mite.hit = 1;
      if (mite.alive && (!duel || mite.connected)) {
        mite.ledge = null;
        const y0 = mite.y;
        for (let k = 0; k < (duel ? KICKS - 2 : KICKS) && mite.alive; k++) {
          strike(me, k % 2 ? 'kick2' : 'kick1', dir);
          me.rot = -dir * (k % 2 ? 0.1 : 0.04);
          mite.x = me.x + dir * (TIGHT + (k % 2 ? 0 : 1.5)) * s;
          mite.y = y0 - (k % 2 ? 3 : 4) * s;
          mite.hit = k % 2 ? 0 : 1;
          tumble(mite, k % 2 ? 0.04 : -0.02);           // (somebody it hugs is shaken by every kick)
          fx.emit({ kind: 'square', x: mite.x, y: mite.y - 2 * s, vx: dir * rand(-4, 12) * s, vy: -rand(6, 14) * s, g: 50 * s, life: rand(300, 480), size: rand(0.4, 0.7), color: pick(mite.colors || ['#FFFFFF']), fade: 1 });
          await wait(duel ? 80 : 95, g);
        }
        // ...and off with it.
        strike(me, 'kick1', dir);
        mite.y = y0;
        if (mite.alive) {
          flight = knockFlying(g, mite, dir, { far: 20, high: 11, ms: 620, turns: 1 });
          await (duel ? wait(140, g) : flight);
        }
      }
      me.rot = 0;
    } finally {
      me.moving = false; me.rot = 0; me.jump = 0;
      bigEyes(me, false);
      const q = base?.geom();
      if (q && me.anchor) me.anchor = { ledge: base, dx: me.x - q.x1, rest: 'stand' };   // it stays where it sprang to
    }
    // Pest? What pest? (In a duel it looks away while the other is still in the air.)
    onFeet(me, dir);
    const quick = duel ? paced(g, 0.4) : g;
    if (await sitDown(quick, -dir)) {
      p.eyes = 'closed';
      await wait(duel ? 260 : 700, g);
      p.eyes = 'center';
      if (!duel) await wait(300, g);
      await standUp(quick);
    }
    if (flight) await flight;
    setShape(me, 'normal', 'front');
  },
};
