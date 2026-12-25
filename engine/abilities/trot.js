// Trotting (the Unicorn): side-on, its four legs swinging (the engine's side-on walk), its round body
// bouncing a little with every step, its mane and tail bobbing, and now and then a speck of sparkle
// off its hooves. In a hurry it bounds along in a gallop, bouncing higher.

import { rand, pick } from '../core.js';
import * as fx from '../particles.js';
import { bobWalk } from './patter.js';
import { maneOf } from './hornmagic.js';

const SPARKLE = 0.02;           // the chance of a speck of sparkle off its hooves, each frame

export default {
  label: 'Trots',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();    // already there
    // Each step's bounce (bobWalk asks it every frame): higher at a gallop; a speck of sparkle now and then.
    const step = () => {
      if (Math.random() < SPARKLE * (me.hurry ? 3 : 1)) {
        const s = me.s;
        fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y - s, vx: rand(-3, 3) * s, vy: -rand(3, 7) * s, g: 20 * s,
          life: rand(300, 480), size: rand(0.35, 0.55), color: pick(['#FFFFFF', '#FFF6C8', ...maneOf(me)]), shrink: true, fade: 0.9 });
      }
      return me.hurry ? 1.6 : 0.8;
    };
    return bobWalk(ledge, toX, g, opts, step);
  },
};
