// Hippocrene, the "horse's spring" (Pegasus): where his hoof struck Mount Helicon a spring welled
// up, sacred to the Muses. He turns side-on, rears and stamps a fore hoof down; the ground cracks
// into a ring of pebbles and clear water spouts up and fills it. He lowers his head and drinks,
// lifts it with a happy shake of his mane while a few sparkles rise off the water, and the spring
// seeps away again.
//
// The pool is pond.js's (in its pebble look), the spout and ripples water.js's.

import { wait, animate, lerp, easeOut, easeInOut, rand } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere, lookAround } from '../acts.js';
import * as fx from '../particles.js';
import { props } from '../stage.js';
import { pond, pondRoom, rise, sink, waterLine, LOOKS } from './pond.js';
import { column, ripple, drops } from './water.js';
import { speck } from './twinkle.js';
import { rear } from './thunderhooves.js';

const R = 8;                     // the spring's size: its water reaches this many of his pixels either side
const AHEAD = 16;                // its middle, this many of his pixels in front of him

export default {
  label: 'Strikes a spring from the ground',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const dir = me.face || (Math.random() < 0.5 ? 1 : -1);
    // Room for the spring in front of him (or behind, turning round), off any line of text.
    const room = pondRoom(me, R, me.x + dir * AHEAD * s), back = room ? null : pondRoom(me, R, me.x - dir * AHEAD * s);
    const spot = room || back;
    if (!spot || Math.abs(Math.abs(spot.x - me.x) - AHEAD * s) > 2 * s) { await lookAround(g); return; }
    const side = Math.sign(spot.x - me.x) || dir, water = LOOKS.pond.water;
    let spring = null, spout = null;
    try {
      setShape(me, 'side', 'side', side);
      p.eyes = side > 0 ? 'right' : 'left';
      await wait(300, g);
      // He rears and stamps a fore hoof down: the ground cracks open.
      await animate(380, g, t => rear(me, 0.7 * easeOut(t), side));
      await wait(120, g);
      await animate(100, g, t => rear(me, 0.7 * (1 - t * t), side));
      rear(me, 0, side);
      pulse(me, 'sideSquash');
      fx.burst(spot.x, spot.ledge.geom().y - s, s, ['#CDBFA6', '#AD9C82', '#E9E2D8'], 8, 8, 20, 320);
      spring = pond(me, spot.ledge, spot.x, { r: R, look: 'pond' });
      const filling = rise(g, spring);
      filling.catch(() => {});
      // Water spouts up from the middle and fills it.
      await wait(160, g);
      const y = () => waterLine(spring);
      spout = column(me, spot.x, y(), water, { w: 1, h: 0 });
      await animate(420, g, t => { spout.h = 9 * easeOut(t); spout.y = y(); });
      drops(me, spot.x, y() - 9 * s, water, { n: 10, speed: 18 });
      await filling;
      await animate(500, g, t => { spout.h = lerp(9, 0, easeInOut(t)); spout.y = y(); });
      props.delete(spout); spout = null;
      ripple(me, spot.x, y(), water, R + 2);
      await wait(250, g);
      // He drinks.
      await animate(500, g, t => { p.nod = easeInOut(t); });
      for (let k = 0; k < 3; k++) {
        ripple(me, me.x + side * 10 * s, y(), water, 6);
        await animate(420, g, t => { p.nod = 0.9 + 0.1 * Math.cos(t * Math.PI * 2); });
      }
      await animate(380, g, t => { p.nod = 1 - easeInOut(t); });
      p.nod = 0;
      // A happy toss of his head, and sparkles rise off the water.
      for (let k = 0; k < 5; k++) speck(me, spot.x + rand(-R, R) * s, y(), { vx: rand(-2, 2) * s, vy: -rand(6, 11) * s, star: 0.25 });
      await animate(320, g, t => rear(me, 0.25 * Math.sin(Math.PI * t), side));
      await wait(500, g);
      await sink(g, spring);
      spring = null;
    } finally {
      if (spout) props.delete(spout);
      me.rot = 0; me.jump = 0;
      Object.assign(p, { nod: 0, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
