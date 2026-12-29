// Munching bamboo, the panda's favorite way to spend the day: it plumps down on its bottom, soles to
// you, pulls out a stick of bamboo as tall as itself and eats it from the top, crunch by crunch, green
// bits flying and the stick getting shorter, until the last bit is gone. Then it pats its tummy.
//
// Its design's looks "sit" (on its bottom) and "chew" (the same, its mouth open).

import { wait, animate, rand, pick, easeOut } from '../core.js';
import { setShape, pointOf, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

const CANE = { light: '#A6D66F', mid: '#7CC75E', dark: '#46964A' };
const TALL = 12;                 // the stick, its pixels
const BITE = 3;                  // eaten in one go

// The stick, `n` pixels of it, its bottom end at (0, 0): two wide, a dark ring at every joint, a leaf
// at the top while it's whole.
function cane(n) {
  const px = [];
  for (let k = 0; k < n; k++) {
    const joint = k % 5 === 4;
    px.push([0, -1 - k, joint ? CANE.dark : CANE.light], [1, -1 - k, joint ? CANE.dark : CANE.mid]);
  }
  if (n >= TALL - 1) px.push([2, -n + 1, CANE.dark], [3, -n, CANE.mid], [4, -n - 1, CANE.mid], [-1, -n, CANE.dark], [-2, -n - 1, CANE.mid]);
  return px;
}

export default {
  label: 'Eats bamboo',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    await wait(160, g);
    // Down on its bottom with a little bump.
    Object.assign(p, { variant: 'sit', legs: 'none', eyes: 'center' });
    me.shape = { ...me.shapes.normal, leg: 0 }; me.target = { ...me.shape, view: 'front', face: me.face };
    fx.burst(me.x, me.y, s, ['#E9E2D8', '#D8CFC2'], 6, 5, 0, 280);
    await wait(320, g);
    const stick = { kind: 'bamboo', owner: me, n: TALL, up: 0, drawFront(now) {
      // Held upright before it, its top at its mouth once it's shorter than that.
      const mouth = pointOf(me, me.design.body.mouths[0]), foot = Math.min(me.y - 2 * s, mouth.y + (stick.n + 1) * s);
      blit(cane(stick.n), me.x - s, foot + (1 - stick.up) * 6 * s, s, now, null);
    } };
    props.add(stick);
    Object.assign(p, { armL: -1.1, armR: -1.1, armsFront: true });
    try {
      p.eyes = 'up';
      await animate(260, g, t => { stick.up = easeOut(t); });
      fx.star(me.x + 3 * s, me.y - 16 * s, 380);
      await wait(380, g);
      p.eyes = 'center';
      while (stick.n > 0) {
        // A bite, crunch, and it chews on it.
        p.variant = 'chew';
        await wait(130, g);
        const mouth = pointOf(me, me.design.body.mouths[0]);
        stick.n = Math.max(0, stick.n - BITE);
        for (let k = 0; k < 6; k++) fx.emit({ kind: 'square', x: mouth.x + rand(-1, 1) * s, y: mouth.y, vx: rand(-10, 10) * s, vy: -rand(3, 11) * s, g: 60 * s,
          life: rand(300, 480), size: rand(0.35, 0.6), color: pick([CANE.light, CANE.mid, CANE.dark]), fade: 1 });
        p.variant = 'sit';
        p.eyes = 'closed';
        for (let k = 0; k < 2; k++) { await wait(150, g); p.variant = 'chew'; await wait(110, g); p.variant = 'sit'; }
        p.eyes = 'center';
        await wait(rand(160, 380), g);
      }
      props.delete(stick);
      // Full: a pat on its tummy.
      p.eyes = 'closed';
      for (let k = 0; k < 2; k++) { Object.assign(p, { armL: -0.7, armR: -1.25 }); await wait(190, g); Object.assign(p, { armL: -1.25, armR: -0.7 }); await wait(190, g); }
      if (me.bbox) fx.heart(me.x, me.bbox.t - 2 * s, s);
      await wait(500, g);
    } finally { props.delete(stick); Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side', armsFront: false, eyes: 'center' }); }
    setShape(me, 'normal', 'front');
    pulse(me, 'stretch');
    await wait(200, g);
  },
};
