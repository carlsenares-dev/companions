// Her snakes hiss and snap (Medusa). Side-on she rears up with every snake on her head hissing,
// and lets it come. Then a snake strikes out from her hair, arching over and down onto it, jaws
// wide, and snaps back; the second one strikes and finishes it, and her snakes hiss once more.
//
// For a design with snake hair (snakehair.js) whose side view lists the necks of the snakes that
// strike ("lunge": [col, row] of each) and leaves their heads out of its "lunge" look.

import { wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { lunge, hiss } from './snakehair.js';

const FRONT = 13;                // how far ahead of her middle it gets bitten, her pixels
const SNAP = ['#FFFFFF', '#F2EEE6'];

export default {
  label: 'Her snakes hiss and snap',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const necks = me.design.body.side?.lunge || [];
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(200, g);
    const snakes = [];
    try {
      // Up she rears, every snake hissing, and it comes at her.
      const coming = miteTo(g, mite, me.x + dir * FRONT * s, 520);
      coming.catch(() => {});
      await hiss(g, 520);
      await coming;
      // The snakes that strike, out of her hair (as yet only their heads, where they were).
      p.variant = 'lunge';
      for (const cell of necks) snakes.push(lunge(me, () => pointOf(me, cell), () => ({ x: mite.x, y: mite.y - 1 * s })));
      for (const [k, snake] of snakes.entries()) {
        const last = k === snakes.length - 1;
        // It draws back, and strikes out, jaws wide.
        snake.open = true;
        await animate(130, g, t => { snake.reach = 0.12 * easeOut(t); });
        await animate(150, g, t => { snake.reach = 0.12 + 0.88 * t * t; });
        fx.burst(mite.x, mite.y - 1 * s, s, [...SNAP, ...mite.colors.slice(0, 2)], 9, 9, 20, 300);
        fx.star(mite.x + dir * s, mite.y - 2 * s, 280);
        pulse(me, 'sideSquash');
        mite.hit = 1;
        snake.open = false;
        await wait(130, g);
        if (last) { killMite(mite); await wait(120, g); }
        else mite.hit = 0;
        await animate(240, g, t => { snake.reach = 1 - easeInOut(t); });
      }
      for (const snake of snakes) props.delete(snake);
      snakes.length = 0;
      p.variant = null;
      await hiss(g, 360);
    } finally {
      for (const snake of snakes) props.delete(snake);
      if (p.variant === 'lunge' || p.variant === 'hiss') p.variant = null;
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
