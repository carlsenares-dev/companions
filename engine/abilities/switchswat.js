// Swatting with his switches (the Rute, the bundle of birch twigs Krampus carries for the naughty):
// he turns side-on, raises the bundle high over his head and lets the pest come, then brings it
// down with a swish, bits of twig flying: the first swat knocks it back, the second flips it over.
// In a duel it's the same swats on the other.
//
// It needs his switches among his items ("items": { "rute" } in design.json, see weapons.js).

import { wait, animate, lerp, rand, easeOut } from '../core.js';
import { flurry } from './knockback.js';
import { clockNow } from '../clock.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { itemPx, reachOf, gripAngle, holdAt, fist, along, stepUp } from './weapons.js';
import { clank } from './chainrattle.js';

const RAISED = 3.3;              // his arm up over his head, a little back (radians out from hanging, forward)
const WOUND = 3.6;               // ... drawn back for the swat
const DOWN = 0.95;               // ... and swung down in front of him
const HIT = 9;                   // where the swat comes down, in front of his middle (his pixels)
const STREAK = ['#FFFFFF', '#F4F1EA', '#E0DCD4'];

// His arm turned `out`, the switches pointing on along it.
const swing = (me, out) => holdAt(me, out, Math.PI - out);

// Bits of twig flying off where it strikes, in his skin's colors.
function twigs(me, x, y, dir) {
  const now = clockNow(), colors = ['@R', '@r'].map(k => me.look.color(k, 0, 0, now)), s = me.s;
  for (let i = 0; i < 6; i++) fx.emit({ kind: 'square', x, y, vx: dir * rand(2, 12) * s, vy: -rand(4, 12) * s, g: 50 * s,
    life: rand(300, 480), size: rand(0.4, 0.6), color: colors[i % 2], fade: 1 });
}

export default {
  label: 'Stick hit',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, reach = reachOf(itemPx(me, 'rute'));
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(200, g);
    p.grip = 'rute';
    try {
      // Up go the switches, and the pest comes on. (In a duel he goes up to the other.)
      await stepUp(g, mite, dir, HIT - 2, 320, t => swing(me, lerp(0.3, RAISED, easeOut(t))));
      await miteTo(g, mite, me.x + dir * HIT * s, 650);
      flurry(g, mite, 280);
      for (let k = 0; k < 2 && mite.alive; k++) {
        // Drawn back... and down with a swish.
        await animate(150, g, t => swing(me, lerp(RAISED, WOUND, t)));
        let last = null;
        await animate(130, g, t => {
          swing(me, lerp(WOUND, DOWN, t * t));
          const tip = along(me, fist(me), gripAngle(me), reach);
          if (last) for (let i = 1; i <= 3; i++) fx.emit({ kind: 'square', x: lerp(last.x, tip.x, i / 3), y: lerp(last.y, tip.y, i / 3), life: 150, size: 0.45, color: STREAK[i % 3], fade: 0.8 });
          last = tip;
        });
        const tip = along(me, fist(me), gripAngle(me), reach);
        twigs(me, tip.x, tip.y, dir);
        fx.burst(tip.x, tip.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 6, 8, 30, 280);
        clank(me, { notes: 0, links: 2 });
        mite.hit = 1;
        if (k === 0) {
          await miteTo(g, mite, mite.x + dir * 6 * s, 170);              // knocked back
          mite.hit = 0;
          await animate(260, g, t => swing(me, lerp(DOWN, RAISED, easeOut(t))));
          await miteTo(g, mite, me.x + dir * HIT * s, 320);              // and back it comes
        } else {
          await wait(150, g);
          killMite(mite);
        }
      }
      // A satisfied shake of the switches, and down they come.
      await animate(300, g, t => swing(me, lerp(DOWN, 0.3, easeOut(t))));
      p.eyes = 'closed';
      await wait(250, g);
    } finally {
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
