// Scanning, a little robot's curiosity (Beep): its screen turns into a visor (its look "scan") and a
// fan of pale light opens out of the side of its screen across the screen ahead, its far edge
// sweeping up and down and back, bright at its far end. Then the light goes out and it
// beams, done; now and then it's puzzled instead ("?") and tilts its head.

import { env, wait, animate, lerp, chance } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { evilLook } from '../skins.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';

const LONG = 42;                 // how far the beam reaches, its pixels
const SPREAD = 7;                // how far the far edge spreads up and down from its middle, its pixels
const SWEEP = 12;                // how far the far edge's middle sweeps up and down, its pixels

// The beam, drawn in front of everyone in the glow of its screen (letter g): from the side of its
// screen toward dir, `on` bright (0..1), its far edge's middle `aim` (-1 up .. 1 down) of the sweep away.
function beamProp(me, dir) {
  const prop = { kind: 'scanBeam', owner: me, on: 0, aim: 0, drawFront(now) {
    if (!prop.on) return;
    const ctx = env.ctx, s = me.s, o = pointOf(me, [dir > 0 ? 8 : 1, 5]), base = ctx.globalAlpha;
    ctx.fillStyle = (me.evil ? evilLook(me.design, me.look) : me.look).color('@g', 0, 0, now);
    for (let i = 1; i <= LONG; i++) {
      const u = i / LONG, half = Math.round(lerp(0.5, SPREAD, u)), mid = Math.round(o.y / s + prop.aim * SWEEP * u);
      ctx.globalAlpha = base * prop.on * (i >= LONG - 1 ? 0.8 : 0.22 + 0.16 * (1 - u));
      ctx.fillRect(Math.round(o.x + dir * i * s - s / 2), (mid - half) * s, s, (2 * half + 1) * s);
    }
    ctx.globalAlpha = base;
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Scans screen',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose;
    // Toward the side with more room on what it's on.
    const q = me.anchor && baseOf(me.anchor).geom(), dir = q ? (q.x2 - me.x > me.x - q.x1 ? 1 : -1) : (chance(0.5) ? 1 : -1);
    setShape(me, 'normal', 'front');
    const beam = beamProp(me, dir);
    try {
      p.variant = 'scan';
      await wait(300, g);
      await animate(250, g, t => { beam.on = t; beam.aim = -t; });
      // Down, up and down again, sweeping.
      await animate(2600, g, t => { beam.aim = -Math.cos(t * Math.PI * 3); });
      await animate(250, g, t => { beam.on = 1 - t; });
      beam.on = 0;
      p.variant = null;
      await wait(250, g);
      if (chance(0.3)) {
        // Puzzled: a tilt and a "?".
        await animate(200, g, t => { me.rot = -dir * 0.12 * t; });
        await say(g, '?', 900);
        await animate(200, g, t => { me.rot = -dir * 0.12 * (1 - t); });
      } else {
        // Done: it beams.
        p.variant = 'happy';
        fx.star(me.x + dir * 5 * me.s, (me.bbox ? me.bbox.t : me.y - 14 * me.s) + 2 * me.s, 400);
        await wait(800, g);
      }
    } finally {
      props.delete(beam);
      p.variant = null;
      me.rot = 0;
    }
    await wait(200, g);
  },
};

