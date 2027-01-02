// Emptying itself: it tips over upside down (a smooth half turn, resting on its rim) and gives itself
// a good shake, and out tumbles everything inside, crumpled papers and old files, into a little pile
// beside it. The pile crumples away to nothing, and it flips back up, clean, with a sparkle. And then
// there's a paper in it again. (Its look "empty" is its drawing with nothing in it.)

import { clockNow } from '../clock.js';
import { wait, animate, easeInOut, rand, clamp, pick, tick, isCurrent } from '../core.js';
import { pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { shift } from '../pixels.js';
import { FILE } from '../game-art.js';
import * as fx from '../particles.js';
import { groundLift } from './roll.js';
import { CRUMPLE, PAPER_BITS, mouthOf, paperBall } from './burp.js';

const JUNK = [CRUMPLE, CRUMPLE, shift(FILE, -1, -2)];   // a file lies with its bottom on the ground
const GRAVITY = 140;                                    // its pixels per second²

// Turns it from one angle to another around its middle, resting on whatever is lowest.
const turn = (g, from, to, ms) => animate(ms, g, t => {
  const me = g.me, angle = from + (to - from) * easeInOut(t);
  me.rot = angle;
  me.jump = groundLift(me, angle) * me.s;
});

export default {
  label: 'Empties out',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    if (!geo || me.anchor.rest === 'lean') return;
    const dir = Math.random() < 0.5 ? -1 : 1, x1 = geo.x1 + 3 * s, x2 = geo.x2 - 3 * s;
    const junk = [];
    me.rotAround = 'center';
    try {
      p.eyes = dir > 0 ? 'right' : 'left';
      pulse(me, 'squash');
      await wait(300, g);
      // Over it goes, onto its rim.
      await turn(g, 0, dir * Math.PI, 650);
      p.eyes = 'up';                                     // looking down at what falls out, upside down
      p.variant = 'empty';
      // A good shake, and out it all comes, bouncing to a stop on the ground.
      let next = 0;
      const t0 = clockNow(), ground = me.y;
      for (let last = t0; ;) {
        await tick(g);
        const now = clockNow(), t = now - t0, dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        me.rot = dir * Math.PI + 0.12 * Math.sin(t / 45) * (t < 1100 ? 1 : 0);
        if (t < 1100 && t > next) {                      // out from under its rim, to one side or the other
          next = t + rand(70, 120);
          const bit = paperBall(me, me.x, ground - s, pick(JUNK));
          Object.assign(bit, { vx: (junk.length % 2 ? 1 : -1) * rand(12, 36) * s, vy: -rand(14, 28) * s });
          junk.push(bit); props.add(bit);
        }
        for (const b of junk) {
          if (b.vy === 0 && b.vx === 0) continue;
          b.vy += GRAVITY * s * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.x < x1 || b.x > x2) { b.x = clamp(b.x, x1, x2); b.vx = -b.vx * 0.4; }
          if (b.y >= ground) {                           // a bounce, smaller each time, then it lies still
            b.y = ground; b.vy = Math.abs(b.vy) > 18 * s ? -b.vy * 0.3 : 0; b.vx *= 0.5;
            if (Math.abs(b.vx) < 2 * s && b.vy === 0) b.vx = 0;
          }
        }
        if (t > 2000) break;
      }
      // The pile crumples away to nothing.
      p.eyes = 'closed';
      for (const b of junk) {
        fx.puff(b.x, b.y - s, s, PAPER_BITS[0]);
        props.delete(b);
        await wait(60, g);
      }
      await wait(250, g);
      // Back up, light and clean.
      p.eyes = 'center';
      await turn(g, me.rot, 0, 550);
    } finally {
      for (const b of junk) props.delete(b);
      if (isCurrent(g)) { me.rot = 0; me.rotAround = 'feet'; me.jump = 0; }   // (a new action has set its own)
    }
    try {
      pulse(me, 'squash');
      const top = me.bbox ? me.bbox.t : me.y - 14 * s;
      fx.star(me.x - 4 * s, top + 2 * s, 520);
      await wait(180, g);
      fx.star(me.x + 4 * s, top + 4 * s, 520);
      p.eyes = 'closed';
      await wait(900, g);
      // Pop. There's one in it again.
      p.variant = null; p.eyes = 'wide';
      pulse(me, 'stretch');
      const q = mouthOf(me);
      fx.burst(q.x, q.y - s, s, PAPER_BITS, 5, 7, 20, 300);
      await wait(500, g);
      p.eyes = 'up';
      await wait(500, g);
      p.eyes = 'center';
    } finally {
      if (isCurrent(g) && p.variant === 'empty') p.variant = null;
    }
  },
};
