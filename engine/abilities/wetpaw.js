// A cat and the snow. A paw on it: cold! It shakes the paw. The next one: wet! And now it's on a hind paw, too. So up it goes,
// and comes down on the smallest spot there is with all four paws at once, and there it sits and looks at you as if you had done that.

import { wait, animate, easeOut, rand, pick } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { strike, onFeet } from './catposes.js';
import { snowUnder } from './insnow.js';
import { settleDown, snowBurst } from './snowdive.js';

const PAW = 5, HIND = -10.5;     // how far before its middle its front paw comes down, and a hind paw is shaken behind it, its pixels
const STEP = 5, HIGH = 8;        // a step, and how high it jumps
const DROPS = ['#FFFFFF', '#E6EFFA', '#BFE6FA'];

export default {
  label: 'Cold paw',
  snowSize: 'medium',
  async snow(g) {
    const { me } = g, { s, pose: p } = me, snow = snowUnder(g), face = me.face || 1;
    const dir = snow && [face, -face].find(d => snow.room(d, STEP * s) >= STEP * s);
    if (!dir) return false;
    const heap = snow.heap(me.x + dir * (PAW + 6) * s), at = far => me.x + dir * far * s;
    // `looks` in turn, `n` times: snow and drops fly off that paw.
    async function shakes(looks, far, high, n, units) {
      for (let k = 0; k < n; k++) {
        strike(me, looks[k % 2], dir);
        for (let i = 0; i < 2; i++) fx.emit({ kind: 'square', x: at(far) + rand(-1, 1) * s, y: me.y - high * s, vx: rand(-14, 14) * s, vy: -rand(2, 12) * s, g: 60 * s, life: 380, size: rand(0.4, 0.8), color: pick(DROPS), fade: 1 });
        await wait(65, g);
      }
      snow.fling(units, at(far), { y: me.y - high * s, n: 4, far: [3, 9], high: [1, 4] });
    }
    // On its hind legs a little, away from it.
    const rears = up => { me.rot = -dir * 0.13 * up; me.jump = s * up; };
    // A front paw goes down on it, and up again at once.
    async function dabs(slow, look) {
      strike(me, 'dab', dir);
      const units = snow.dig(at(PAW - 2), at(PAW + 5), { to: 1.2, most: 2.5 });
      await wait(slow, g);
      p.eyes = 'wide';
      strike(me, 'paw', dir);
      rears(1);
      await wait(look, g);
      await shakes(['paw2', 'paw'], PAW + 2.5, 4, 8, units);
    }
    try {
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      if (heap) await animate(380, g, t => { heap.w = 14 * easeOut(t); }); else await wait(380, g);
      onFeet(me, dir);
      p.eyes = 'center';
      await wait(260, g);
      await dabs(420, 230);
      p.eyes = 'center';
      strike(me, 'paw', dir);
      await wait(260, g);
      // The next one.
      rears(0);
      onFeet(me, dir);
      p.legs = 'walk';
      await animate(240, g, t => { snow.foot.by(dir * STEP * s * t); p.stride = t * Math.PI; });
      p.stride = 0;
      await dabs(200, 120);
      rears(0);
      strike(me, 'hind', dir);
      await wait(200, g);
      await shakes(['hind2', 'hind'], HIND, 3, 8, 0);
      // Up, and down on as little of it as it can.
      onFeet(me, dir);
      p.legs = 'spread';
      if (heap) animate(260, g, t => { heap.w = 14 * (1 - t); }).catch(() => {});
      await animate(330, g, t => { me.jump = 4 * HIGH * s * t * (1 - t); if (t > 0.45 && me.view === 'side') sits(me); });
      me.jump = 0;
      sits(me);
      pulse(me, 'squash');
      me.shape = { ...me.target, bh: me.target.bh - 1 };
      snowBurst(me.x, me.y, s, 6, 0.6);
      snow.fling(snow.dig(at(-4), at(4), { to: 1.2 }), me.x, { far: [6, 12], high: [2, 6] });
      await wait(2300, g);
      Object.assign(p, { variant: null, legs: 'stand' });
      snapShape(Object.assign(me, { target: { ...me.shapes.normal, view: 'front', face: me.face } }));
      p.eyes = 'closed';
      await wait(200, g);
    } finally {
      settleDown(me);
      Object.assign(p, { variant: null, stride: 0, eyes: 'center' });
      if (heap) props.delete(heap);
    }
    setShape(me, 'normal', 'front');
  },
};

// With all four paws side by side, and not at all amused.
function sits(me) {
  const { art } = me.design.body.variants.huddle;
  Object.assign(me.pose, { variant: 'huddle', legs: 'none', eyes: 'center' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: me.face };
  snapShape(me);
}
