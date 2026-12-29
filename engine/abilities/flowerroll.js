// Rolling in flowers (the Unicorn): a little meadow springs up round it in its mane's colors, it
// lies down among the flowers (its side view's "curl" look) and rolls over onto its back ("roll" and
// "roll2" in turn), legs kicking happily in the air, rocking from side to side while petals fly;
// then it rolls back, gets up and gives itself a shake, petals dropping off it, and the flowers fade.

import { wait, animate, chance } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { ring, petals } from './blossoms.js';
import { flowerOf } from './hornmagic.js';

export default {
  label: 'Rolls in flowers',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, ledge = me.anchor && baseOf(me.anchor);
    standHere(me);
    const dir = chance(0.5) ? 1 : -1;
    let blooms = null;
    try {
      // Flowers spring up round it.
      setShape(me, 'side', 'side', dir);
      p.eyes = 'down';
      blooms = ring(me, me.x, me.y, { ledge, n: 8, w: 11, grow: 320, stagger: 220, colors: flowerOf(me) });
      await wait(900, g);
      // Down among them, and over onto its back, rocking, legs kicking in the air.
      p.eyes = 'closed';
      setShape(me, 'sideLie', 'side', dir);
      Object.assign(p, { variant: 'curl', legs: 'none' });
      await wait(400, g);
      p.variant = 'roll';
      pulse(me, 'sideLie');
      me.rotAround = 'feet';
      const colors = Object.values(flowerOf(me)).slice(0, 3);
      await animate(1800, g, t => {
        p.variant = Math.floor(t * 14) % 2 ? 'roll2' : 'roll';      // (its legs kicking: two looks in turn)
        me.rot = 0.12 * Math.sin(t * Math.PI * 4);
        if (Math.random() < 0.12) petals(me, me.x + me.rot * 40 * s, me.y - 3 * s, { n: 2, vy: -10, spread: 9, colors });
      });
      me.rot = 0;
      // Back over, up, and a shake: petals drop off it.
      p.variant = 'curl';
      await wait(300, g);
      Object.assign(p, { variant: null, legs: 'stand' });
      setShape(me, 'side', 'side', dir);
      await wait(200, g);
      await animate(420, g, t => { me.rot = 0.07 * Math.sin(t * Math.PI * 6) * (1 - t); });
      me.rot = 0;
      petals(me, me.x, me.y - 6 * s, { n: 6, vy: -4, spread: 6, colors });
      p.eyes = 'center';
      blooms.wiltAll(700);
      await wait(700, g);
    } finally {
      if (blooms) blooms.wiltAll(400);
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
