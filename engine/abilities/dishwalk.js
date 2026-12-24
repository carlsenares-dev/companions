// The kappa's walk: small careful steps, his arms a little out, and the water in the dish on his head slops to
// and fro but stays in. In a hurry some of it doesn't.

import { clockNow } from '../clock.js';
import { bobWalk } from './patter.js';
import { dish, dishAt, waterOf } from './kappadish.js';
import { drops } from './water.js';

export default {
  label: 'Walks without spilling a drop',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();    // already there
    const o = dish(me, 0.62);
    let next = 0;
    try {
      return await bobWalk(ledge, toX, g, opts, stride => {
        o.tilt = 0.75 * Math.sin(stride * 1.0 + 0.6);
        const now = clockNow();
        if (me.hurry && now > next) { next = now + 210; const q = dishAt(me); drops(me, q.x - me.face * 4 * me.s, q.y, waterOf(me), { n: 2, speed: 9, up: 0.8, life: 480, size: [0.5, 0.8] }); }
        return me.hurry ? 1.6 : 0.6;
      });
    } finally { o.end(); }
  },
};
