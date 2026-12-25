// Tap-dancing along (a skeleton): side-on, tap, tap, tap and a hop, its feet clicking on the floor
// and a small note off it now and then.

import { rand } from '../core.js';
import * as fx from '../particles.js';
import { bobWalk } from './patter.js';
import { note } from './bonepieces.js';

const CLICK = ['#C9B68F', '#EFE2C4'];

export default {
  label: 'Taps along',
  async walk(ledge, toX, g, opts) {
    const me = g.me, s = me.s;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();    // already there
    let last = 0;
    return bobWalk(ledge, toX, g, opts, stride => {
      const step = Math.floor(stride / Math.PI);
      if (step > last) {
        last = step;
        for (const side of [-1, 1]) {
          fx.emit({ kind: 'square', x: me.x + (me.face * 2 + side) * s, y: me.y - 0.5 * s, vx: side * rand(4, 7) * s, vy: -rand(1, 3) * s, life: 200, size: 0.5, color: CLICK[step % 2], fade: 1 });
        }
        if (step % 4 === 0) note(me, step / 4, me.x - me.face * 3 * s, me.y - 10 * s, { vx: -me.face * 3, life: 900 });
      }
      return step % 4 === 3 ? 2.6 : 0.8;
    });
  },
};
