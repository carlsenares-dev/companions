// A fox's light trot (the Kitsune): side-on, its four legs swinging (the engine's side-on walk), its
// body springing a little with every step and its tails bobbing behind; in a hurry it bounds along,
// springing higher. Now and then, hurrying, a speck of foxfire drifts off its tails (kitsunebi.js).

import { rand, pick } from '../core.js';
import * as fx from '../particles.js';
import { bobWalk } from './patter.js';
import { foxfireOf, tipsOf } from './kitsunebi.js';

const SPECK = 0.04;              // the chance of a speck of foxfire off its tails each frame, hurrying

export default {
  label: 'Trots',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();    // already there
    const step = () => {
      if (me.hurry && Math.random() < SPECK) {
        const tip = pick(tipsOf(me));
        if (tip) fx.emit({ kind: 'square', x: tip.x, y: tip.y, vx: rand(-2, 2) * me.s, vy: -rand(3, 6) * me.s, life: rand(260, 400), size: 0.4, color: pick(foxfireOf(me).slice(0, 3)), shrink: true, fade: 0.9 });
      }
      return me.hurry ? 1.3 : 0.6;
    };
    return bobWalk(ledge, toX, g, opts, step);
  },
};
