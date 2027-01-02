// Off it goes on its four short legs, and ticks off every step.

import { tick } from '../core.js';
import * as fx from '../particles.js';
import { sprite } from '../pixels.js';
import { bobWalk } from './patter.js';
import { inkOf } from './notaparts.js';

export const TICK = `
....#
...##
#.##.
###..
.#...`;

export default {
  label: 'Ticks off steps',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();
    const art = sprite(TICK, { '#': inkOf(me, 'G') }, -2, -5);
    let done = false, last = 0;
    const walk = bobWalk(ledge, toX, g, opts, 0.6).finally(() => { done = true; });
    walk.catch(() => {});
    while (!done) {
      await tick(g);
      const steps = Math.floor((me.pose.stride || 0) / Math.PI);
      if (!done && steps > last) { last = steps; fx.emit({ kind: 'sprite', art, x: me.x - me.face * 9 * me.s, y: me.y - me.s * 0.4, vy: -2 * me.s, life: 620, scale: Math.max(1, Math.round(me.s * 0.6)) }); }
    }
    return walk;
  },
};
