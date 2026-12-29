// Preening its flame feathers: side-on, it turns its head back into its wing and runs its beak
// through the feathers (its side looks "preen" and "preen2", the beak deeper in), sparks flying up
// at every nibble. Then it fluffs itself out in a shower of sparks, and a loose feather drifts down
// burning and crumbles to ash.

import { wait, animate, rand, pick, chance } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { fireOf } from './fire.js';
import { featherProp } from './featherdarts.js';

const ASH = ['#B5ABA4', '#857A74', '#5A504C'];

export default {
  label: 'Cleans feathers',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, fire = fireOf(me);
    if (me.anchor?.rest === 'lean') return;
    const dir = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1;
    setShape(me, 'side', 'side', dir);
    await wait(300, g);
    let loose = null;
    try {
      // Two rounds of nibbles at its wing, a spark at each.
      for (let round = 0; round < 2; round++) {
        p.variant = 'preen';
        await wait(240, g);
        for (let k = 0; k < 3; k++) {
          p.variant = 'preen2';
          fx.emit({ kind: 'square', x: me.x - dir * rand(0, 3) * s, y: me.y - rand(8, 11) * s, vx: rand(-3, 3) * s, vy: -rand(6, 12) * s, life: rand(280, 420),
            size: rand(0.4, 0.6), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
          await wait(120, g);
          p.variant = 'preen'; await wait(150, g);
        }
        p.variant = null;
        await wait(rand(400, 650), g);
      }
      // It fluffs itself out: a shake from head to tail in a shower of sparks.
      p.eyes = 'closed';
      me.rotAround = 'feet';
      await animate(520, g, t => {
        me.rot = 0.08 * Math.sin(t * Math.PI * 8) * (1 - t);
        if (Math.random() < 0.7) fx.emit({ kind: 'square', x: me.x + rand(-9, 9) * s, y: me.y - rand(3, 14) * s, vx: rand(-6, 6) * s, vy: -rand(3, 10) * s,
          life: rand(260, 420), size: rand(0.4, 0.7), color: pick(fire.slice(0, 4)), shrink: true, fade: 1 });
      });
      me.rot = 0;
      p.eyes = 'center';
      // A loose feather drifts down, swaying, burns down and crumbles.
      const x0 = me.x - dir * 6 * s, y0 = me.y - 9 * s;
      loose = featherProp(me, fire, x0, y0, Math.PI);
      await animate(1300, g, t => {
        loose.x = x0 - dir * t * 7 * s + Math.sin(t * Math.PI * 3) * 2 * s;
        loose.y = y0 + t * 8 * s;
        loose.angle = Math.PI + Math.sin(t * Math.PI * 3) * 0.6;
        loose.alpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
      });
      fx.burst(loose.x, loose.y, s, ASH, 4, 4, 10, 360);
      await wait(250, g);
    } finally {
      if (loose) props.delete(loose);
      p.variant = null; me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
