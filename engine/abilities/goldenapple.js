// The golden apple "for the fairest": Paris gave it to Aphrodite over Hera and Athena, and she has
// never let anyone forget it. With a twinkle the apple is in her hand instead of her rose; she tosses
// it up and catches it, then once more, higher, a glint at the top; then she holds it up high,
// shining, shuts her eyes, pleased with herself, and with another twinkle it's gone and her rose is
// back.
//
// It needs block arms and an "apple" among her own items.

import { wait, animate, lerp, rand, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { EMPTY, itemProp, fist, holdAt } from './weapons.js';
import { floatHeart } from './hearts.js';
import { letterColor } from './fire.js';

const OUT = Math.PI / 2;          // her arm held out, the apple sitting upright on her hand

// Golden sparkles around (x, y).
function glints(me, x, y, n = 5) {
  const s = me.s, gold = [letterColor(me, 'Y') || '#FFF3B0', letterColor(me, 'F') || '#FFCF3A'];
  fx.star(x, y, 400);
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * s, y: y + rand(-3, 3) * s, vx: rand(-4, 4) * s, vy: rand(-5, 1) * s, life: rand(300, 500), size: rand(0.4, 0.7), color: gold[k % 2], shrink: true, fade: 0.95 });
}

export default {
  label: 'Golden apple',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    if (me.anchor?.rest === 'lean') return;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    let apple = null;
    try {
      // A twinkle, and the apple is in her hand.
      glints(me, fist(me).x, fist(me).y - 2 * s);
      Object.assign(p, { grip: 'apple', eyes: 'right' });
      holdAt(me, OUT, 0);
      await wait(500, g);
      // She tosses it up and catches it; then once more, higher.
      for (const high of [12, 20]) {
        const from = { ...fist(me) };
        p.grip = EMPTY;
        apple = itemProp(me, 'apple', { ...from, front: true });
        p.eyes = 'up';
        const ms = 380 + high * 14;
        let glinted = high <= 12;
        await animate(ms, g, t => {
          const hand = fist(me);
          apple.x = lerp(from.x, hand.x, t);
          apple.y = lerp(from.y, hand.y, t) - 4 * high * s * t * (1 - t);
          apple.angle = Math.round(t * 4) * Math.PI / 2;               // turning over as it goes
          if (!glinted && t >= 0.5) { glinted = true; glints(me, apple.x, apple.y - 2 * s, 3); }   // a glint at the top
        });
        props.delete(apple); apple = null;
        Object.assign(p, { grip: 'apple', eyes: 'right' });
        holdAt(me, OUT, 0);
        pulse(me, 'squash');
        await wait(260, g);
      }
      // She holds it up high, shining, and is pleased with herself.
      await animate(300, g, t => holdAt(me, lerp(OUT, Math.PI, easeOut(t)), 0));
      glints(me, fist(me).x, fist(me).y - 3 * s, 8);
      p.eyes = 'closed';
      pulse(me, 'stretch');
      await wait(400, g);
      floatHeart(me, me.x - 4 * s, me.y - 18 * s, { size: 1 });
      glints(me, fist(me).x, fist(me).y - 3 * s, 4);
      await wait(700, g);
      // Another twinkle: it's gone, and her rose is back.
      p.eyes = 'center';
      glints(me, fist(me).x, fist(me).y - 3 * s, 6);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
      await wait(300, g);
    } finally {
      if (apple) props.delete(apple);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
    await wait(200, g);
  },
};
