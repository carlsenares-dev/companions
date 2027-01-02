// She pets her snakes (Medusa). Up goes a hand to stroke the snakes down one side of her head (her
// arm over them), and they shut their eyes and lean into it (her "petR" and "petL" looks), a heart
// floating up now and then; then the other side, and at the end all of them at once, content ("pet").

import { wait, animate, lerp, chance } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';

const UP = 2.55, HIGH = 2.95;    // her arm raised to her snakes, stroking between these turns (radians)

// A few strokes with one hand, the snakes on that side purring.
async function strokes(g, arm, look, n) {
  const me = g.me, p = me.pose, s = me.s, side = arm === 'R' ? 1 : -1, key = arm === 'R' ? 'armR' : 'armL';
  await animate(260, g, t => { p[key] = lerp(0, UP, t); });
  p.variant = look;
  for (let k = 0; k < n; k++) {
    await animate(300, g, t => { p[key] = lerp(UP, HIGH, Math.sin(t * Math.PI)); });
    if (k % 2 === 0 || chance(0.4)) fx.heart(me.x + side * 5 * s, me.y - 17 * s, s);
  }
  await animate(220, g, t => { p[key] = lerp(UP, 0, t); });
  p[key] = 'side';
}

export default {
  label: 'Pets snakes',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, first = chance(0.5) ? 'R' : 'L';
    if (me.anchor?.rest === 'lean') return;                // (not while leaning on a wall)
    setShape(me, 'normal', 'front');
    p.armsFront = true;
    try {
      await strokes(g, first, first === 'R' ? 'petR' : 'petL', 3);
      p.variant = null;
      await wait(300, g);
      const other = first === 'R' ? 'L' : 'R';
      await strokes(g, other, other === 'R' ? 'petR' : 'petL', 2);
      // All of them content, and so is she.
      p.variant = 'pet';
      p.eyes = 'closed';
      fx.heart(me.x, me.y - 18 * me.s, me.s);
      await wait(900, g);
    } finally {
      Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side', armsFront: false });
    }
    await wait(200, g);
  },
};
