// His own stars (Pegasus): at the end of his story Zeus set him among the stars. He looks up, and
// his constellation lights up over him star by star, faint lines drawing themselves between them:
// the Great Square for his body, his neck and head reaching out to Enif at his nose, a foreleg
// (the sky shows only his front half). When it's whole it shimmers and he spreads his wings like
// the picture; then the stars go out one by one.
//
// The stars and lines are Spark's (skyProp in constellation.js), in white and gold starlight.

import { may, env, wait, animate, clamp, chance } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { skyProp } from './constellation.js';

// His constellation, facing right: stars at [col, row] (his pixels) and the lines between them.
const PEGASUS = {
  stars: [[0, 3], [7, 3], [7, 9], [0, 9], [11, 1], [15, 0], [17, 3], [10, 11], [14, 12]],
  lines: [[0, 1], [1, 2], [2, 3], [3, 0], [1, 4], [4, 5], [5, 6], [2, 7], [7, 8]],
};
const LIGHT = ['#FFFFFF', '#FFF6B0', '#FFE27A', '#C9D8FF'];   // its middle, glow, rays, lines
const EACH = 380;                // ms between one star and the next
const LINE = 240;                // ms a line takes to draw itself

// Three stars light up along the neck of his constellation, then fade together.
async function threeStars(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { target } = me, { eyes } = p;
  setShape(me, 'normal');
  const pic = { stars: [0, 1, 4].map(i => PEGASUS.stars[i]), lines: [[0, 1], [1, 2]] };
  const at = () => ({ x: me.x - 5 * me.s, y: me.y + (Math.min(-15, me.rig?.seatTop ?? 0) - 6) * me.s });
  const sky = skyProp(me, pic, at, ['#FFA72B', LIGHT[1], '#BC651A', '#5969B2'], true);
  try {
    p.eyes = 'up';
    for (let i = 0; i < pic.stars.length; i++) {
      sky.shown++; sky.grow = 0;
      await animate(1500, g, t => { sky.grow = t; });
    }
    await wait(2500, g);
    await animate(1800, g, t => { sky.alpha = 1 - t; });
  } finally {
    props.delete(sky);
    me.target = target;
    p.eyes = eyes;
  }
}

export default {
  label: 'Looks at stars',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return threeStars(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    // Facing the way he faces (mirrored to the left).
    const dir = me.face < 0 ? -1 : 1, W = 18, H = 13;
    const pic = dir > 0 ? PEGASUS : { ...PEGASUS, stars: PEGASUS.stars.map(([c, r]) => [W - 1 - c, r]) };
    const top = me.y - (me.shape.bh + me.shape.leg) * s;     // the top of his head
    const x0 = clamp(me.x - (W / 2) * s, 2 * s, env.W - (W + 2) * s), y0 = clamp(top - (H + 3) * s, 2 * s, env.H);
    const sky = skyProp(me, pic, () => ({ x: x0, y: y0 }), LIGHT);
    try {
      p.eyes = 'up';
      await wait(400, g);
      for (let i = 0; i < pic.stars.length; i++) {
        sky.shown = i + 1; sky.grow = 0;
        const [c, r] = pic.stars[i];
        fx.star(x0 + (c + 0.5) * s, y0 + (r + 0.5) * s, 420);
        await animate(LINE, g, t => { sky.grow = t; });
        await wait(EACH - LINE, g);
      }
      // Whole: it shimmers, and he spreads his wings like it.
      pulse(me, 'stretch');
      p.variant = 'stretch';
      p.eyes = 'closed';
      await animate(1000, g, t => { sky.shimmer = Math.sin(Math.PI * t); });
      p.eyes = 'up';
      await wait(500, g);
      p.variant = null;
      // The stars go out one by one.
      for (let i = 0; i < pic.stars.length; i++) {
        sky.out = i + 1;
        if (chance(0.5)) { const [c, r] = pic.stars[i]; fx.star(x0 + (c + 0.5) * s, y0 + (r + 0.5) * s, 260); }
        await wait(140, g);
      }
      await wait(300, g);
    } finally {
      props.delete(sky);
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
