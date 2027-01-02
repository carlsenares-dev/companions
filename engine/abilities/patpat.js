// He only wants to pat it (Frankenstein's Monster). There's a pest, and he goes up to it, bends down and pats it. It's a
// nice pest. He pats it a little more. He doesn't know how strong he is. Then he looks at his hand, and at the place
// where it was, and puts a flower there.
//
// In a duel the other one gets all of that on its head, and no flower.

import { wait, animate, lerp, isCurrent, rand, easeInOut } from '../core.js';
import { flurry } from './knockback.js';
import { setShape, pulse } from '../companion.js';
import { killMite } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { restingX } from './anybody.js';
import { goAlong } from './goalong.js';
import { placeOn } from './footing.js';
import { stepUp } from './weapons.js';
import { flowerProp } from './sewparts.js';

// Over it, on its back, and the last time.
const HAND = 6;                  // so far in front of his middle his hand comes down (his pixels)
const OVER = [2.7, 0.08], ON = [1.95, 0.2], HIGH = [3, -0.08], DOWN = [0.95, 0.3];

export default {
  label: 'Heavy pat',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, quick = !!mite.foe, near = dir > 0 ? 'armR' : 'armL', to = dir > 0 ? 'right' : 'left';
    const base = me.anchor && baseOf(me.anchor);
    if (!base?.geom()) return;
    let flower = null;
    // His arm, turned out that far from hanging down (radians), while he leans over that far.
    const arm = ([out, lean], ms) => { const a0 = typeof p[near] === 'number' ? p[near] : 0.4, r0 = me.rot; return animate(ms, g, t => { p[near] = lerp(a0, out, t); me.rot = lerp(r0, dir * lean, t); }); };
    try {
      if (!quick) {
        await goAlong(g, base, restingX(me, base, mite.x - dir * 8.5 * s));
        setShape(me, 'normal', 'front', dir);
        p.eyes = to;
        await wait(420, g);
      } else { setShape(me, 'normal', 'front', dir); p.eyes = to; }
      // Pat. Pat, pat.
      flurry(g, mite, 170, 0.5);
      const soft = quick ? 2 : 4;
      for (let k = 0; k < soft; k++) {
        // (In a duel he goes up to the other for it.)
        await (quick ? Promise.all([arm(OVER, 90), stepUp(g, mite, dir, HAND, 90)]) : arm(OVER, 240));
        await arm(ON, quick ? 70 : 170);
        if (quick) { mite.hit = 1; await wait(30, g); mite.hit = 0; continue; }
        mite.hit = 0;
        if (k % 2) fx.heart(mite.x, mite.y - (mite.back + 3) * s, s);
        if (k === 1) { p.eyes = 'closed'; await wait(320, g); p.eyes = to; }
        await wait(90, g);
      }
      // And one more.
      await arm(HIGH, quick ? 110 : 420);
      await arm(DOWN, quick ? 60 : 80);
      mite.hit = 1;
      const at = { x: mite.x, y: mite.y };
      killMite(mite);
      me.bob = 0;
      fx.burst(at.x, at.y - 2 * s, s, ['#E9DEC9', '#CDBFA6', '#FFFFFF'], 10, 11, 24, 420);
      pulse(me, 'squash');
      if (quick) { await arm(ON, 120); return; }
      p.variant = 'oh';
      await wait(520, g);
      p[near] = 'side'; me.rot = 0;
      p.eyes = 'down'; await wait(560, g);
      // His hand. The place.
      p[near] = 'up'; p.eyes = to; await wait(620, g);
      p[near] = 'side'; p.eyes = 'center'; await wait(460, g);
      await say(g, 'Oh.', 800);
      const place = placeOn(base, at.x, me.y);
      await arm(DOWN, 300);
      flower = flowerProp(me, at.x, me.y);
      flower.at = place; flower.up = 0;
      await animate(420, g, t => { flower.up = easeInOut(t); });
      await arm([0.6, 0.05], 260);
      p[near] = 'side'; me.rot = 0;
      p.eyes = 'down'; await wait(500, g);
      p.variant = null; await wait(400, g);
      p.eyes = 'closed'; await wait(500, g);
      p.eyes = to; await wait(400, g);
      // Its petals go with the wind.
      const q = place();
      props.delete(flower);
      for (let k = 0; k < 6; k++) fx.emit({ kind: 'square', x: q.x + rand(-1.5, 1.5) * s, y: q.y - rand(3, 6) * s, vx: dir * rand(5, 14) * s, vy: -rand(2, 7) * s, g: 7 * s, life: rand(700, 1100), size: 0.8, color: '#FFFFFF', shrink: true });
      await wait(240, g);
    } finally {
      if (flower) props.delete(flower);
      if (isCurrent(g)) { me.moving = false; p.variant = null; p.armL = p.armR = 'side'; p.eyes = 'center'; me.rot = 0; }
    }
  },
};
