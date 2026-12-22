// Getting along the way whatever it's folded into does (Origami): the crane struts, rocking on its
// base, the frog goes in little springs, the fox trots on four paper legs, and the boat sails on a
// bit of water it brings along.

import { clockNow } from '../clock.js';
import { tick, wait, animate, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { shapeOf, bits } from './folding.js';
import { drops } from './water.js';
import { SEA, wavesProp, riding } from './paperwaves.js';

const SPEED = { crane: 11, fox: 16, boat: 13, frog: 9 };   // its pixels a second (the frog: a spring)
const STEP = 4;                  // a step of the crane's, its pixels
const STRIDE = 3.4;              // ...and of the fox's

// How each looks after `gone` of its pixels along.
const GAITS = {
  crane(me, gone, dir) {
    const k = gone / STEP * Math.PI;
    me.rot = dir * 0.1 * Math.sin(k);
    me.jump = Math.abs(Math.sin(k)) * 1.2 * me.s;
  },
  fox(me, gone) {
    const k = Math.floor(gone / STRIDE) % 2;
    me.pose.variant = k ? 'trot2' : 'trot1';
    me.jump = k ? me.s : 0;
  },
  boat(me) {
    const { rot, lift } = riding(clockNow());
    me.rot = rot; me.jump = lift * me.s;
  },
};

export default {
  label: 'Gets along the way its shape does',
  async walk(ledge, toX, g) {
    const me = g.me, p = me.pose, shape = shapeOf(me);
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    const along = async (to, ms, fn, ease = t => t) => {          // from where it is to `to` on its surface
      const from = dx;
      let ok = true;
      await animate(ms, g, t => {
        geo = ledge.geom();
        if (!geo) { ok = false; return; }
        dx = from + (to - from) * ease(t);
        me.x = geo.x1 + dx; me.y = geo.y;
        fn(t);
      });
      return ok;
    };
    let sea = null;
    setShape(me, 'normal', shape === 'fox' ? 'side' : 'front', dir);
    p.eyes = dir < 0 ? 'left' : 'right';
    try {
      await wait(110, g);
      if (shape === 'frog') {
        while (Math.abs(goal - dx) > 0.5) {
          const to = dx + dir * Math.min(Math.abs(goal - dx), SPEED.frog * me.s);
          p.variant = 'press';
          await wait(110 / quick, g);
          p.variant = 'leap';
          if (!await along(to, 260 / quick, t => { me.jump = 4 * 4.5 * me.s * t * (1 - t); })) return false;
          me.jump = 0;
          p.variant = 'press';
          await wait(60 / quick, g);
          p.variant = null;
          await wait(90 / quick, g);
        }
        return true;
      }
      if (shape === 'boat') {
        sea = wavesProp(me);
        await animate(260, g, t => { sea.level = easeOut(t); GAITS.boat(me); });
        drops(me, me.x, me.y - 2 * me.s, SEA, { n: 5, speed: 12 });
      }
      const start = dx;
      for (let last = clockNow(); Math.abs(goal - dx) > 0.5;) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000); last = now;
        geo = ledge.geom();
        if (!geo) return false;
        dx += dir * Math.min(Math.abs(goal - dx), SPEED[shape] * me.s * quick * dt);
        me.x = geo.x1 + dx; me.y = geo.y;
        GAITS[shape](me, Math.abs(dx - start) / me.s, dir);
        if (shape === 'crane' && Math.random() < 0.01) bits(me, 1, 2);
      }
      if (sea) await animate(260, g, t => { sea.level = 1 - t; const { rot, lift } = riding(clockNow()); me.rot = rot * (1 - t); me.jump = lift * me.s * (1 - t); });
    } finally {
      if (sea) props.delete(sea);
      me.rot = 0; me.jump = 0;
      Object.assign(p, { variant: null, eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
    await wait(60, g);
    return true;
  },
};
