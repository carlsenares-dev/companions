// A bite gone missing, and mended with icing: now and then, out of nowhere, chomp! A bite is gone
// from the top of the Gingerbread Man's head in a little shower of crumbs. He jumps, feels for it,
// looks around for whoever did that, then sighs, takes out his piping bag and pipes icing into it
// until it's whole again, gives it a pat and a twinkle, and he's as good as new.

import { wait, animate, rand, pick } from '../core.js';
import { setShape, pulse, pointOf, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { bagProp, splatter, ICING } from './pipingbag.js';

const BITE = [8.5, 0.8];           // the middle of the bite, in his front drawing
const CRUMBS = ['#C47A3F', '#A35F2C', '#D99A5E'];
const REACH = 2.75;                // his arm raised past his head, his hand over the bite

// A shower of crumbs off the bite.
function crumbs(me, n = 10) {
  const q = pointOf(me, BITE), s = me.s;
  for (let k = 0; k < n; k++) {
    fx.emit({ kind: 'square', x: q.x + rand(-1.5, 1.5) * s, y: q.y + rand(-1, 1) * s, vx: rand(-10, 10) * s, vy: -rand(4, 14) * s, g: 70 * s,
      life: rand(380, 620), size: rand(0.4, 0.75), color: pick(CRUMBS), fade: 1 });
  }
}

export default {
  label: 'Fixes head',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(250, g);
    let bag = null;
    try {
      // Chomp! A bite is gone.
      p.variant = 'bitten';
      crumbs(me);
      pulse(me, 'stretch');
      p.eyes = 'wide';
      fx.emit({ kind: 'sprite', art: BANG, x: me.x - 3 * s, y: (me.bbox?.t ?? me.y - 14 * s) - 6 * s, vy: -3 * s, life: 700, scale: Math.max(1, Math.round(s * 0.8)) });
      await wait(600, g);
      // He feels for it...
      Object.assign(p, { armR: REACH, eyes: 'up' });
      await wait(700, g);
      // ...and looks around for whoever did that.
      p.armR = 'side';
      for (const e of ['left', 'right', 'left']) { p.eyes = e; await wait(rand(380, 520), g); }
      p.eyes = 'center';
      await wait(300, g);
      // Out comes the piping bag, and he pipes icing into it.
      p.armR = REACH;
      await wait(150, g);
      const bite = () => pointOf(me, BITE);
      bag = bagProp(me, 'R', () => { const h = handPoint(me, 'R'), q = bite(); return Math.atan2(q.y - h.y, q.x - h.x); });
      fx.star(handPoint(me, 'R').x, handPoint(me, 'R').y, 300);
      p.eyes = 'up';
      await wait(350, g);
      for (const look of ['mend1', 'mend2']) {
        await animate(520, g, t => {
          p.armR = REACH + 0.12 * Math.sin(t * Math.PI * 3);           // little squeezes
          if (Math.random() < 0.25) splatter(bite().x, bite().y, s, 1);
        });
        p.variant = look;
      }
      await wait(250, g);
      props.delete(bag); bag = null;
      // A pat, and it's whole again.
      for (let k = 0; k < 2; k++) { p.armR = REACH + 0.25; await wait(140, g); p.armR = REACH; await wait(140, g); }
      p.variant = null;
      const q = bite();
      fx.star(q.x, q.y - s, 420);
      fx.burst(q.x, q.y, s, ICING, 5, 5, 0, 300);
      Object.assign(p, { armR: 'side', eyes: 'closed' });
      await wait(500, g);
    } finally {
      if (bag) props.delete(bag);
      Object.assign(p, { variant: null, armR: 'side', eyes: 'center' });
    }
  },
};
