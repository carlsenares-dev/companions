// Swinging on his thread for fun, now and then (Anansi, who gets about on one: webthread.js): up he goes
// a little way where he is, swings to and fro, and lets himself down again. Only where there's room above
// him, never over a line of text.

import { wait, animate, clamp, easeOut, easeInOut } from '../core.js';
import { heightOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { FLOOR, castleLeft } from '../world.js';
import { threadProp, reach, hold, hanging, landed } from './webthread.js';

const FUN = { up: 11, wide: 10, swings: 3 };           // how far up, how far to each side, how often

export default {
  label: 'Swings to and fro on his thread',
  async idle(g) {
    const me = g.me, s = me.s, base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q || q.at || base.kind === 'text') return;
    const right = base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2, room = Math.min(q.room ?? Infinity, q.y) - heightOf(me);
    const up = Math.min(FUN.up, room / s - 2);
    if (up < 5 || me.x - FUN.wide * s < q.x1 || me.x + FUN.wide * s > right) return;
    standHere(me);
    me.pose.eyes = 'up'; me.pose.armR = 'up';
    const x0 = me.x, top = { x: x0, y: q.room == null ? 0 : q.y - q.room }, thread = threadProp(me, () => hold(me), () => top);
    thread.out = 0;
    // Where he is on it: `up` pixels off the ground, `turn` round the top of the thread.
    const at = (up, turn) => {
      const now = base.geom();
      if (!now) return;
      const x = x0 + (now.x1 - q.x1), long = now.y - up * s - reach(me) - top.y;
      top.x = x;
      me.x = x + Math.sin(turn) * long;
      me.y = top.y + Math.cos(turn) * long + reach(me);
      me.rot = -turn * 1.6;
    };
    try {
      await animate(300, g, t => { thread.out = easeOut(t); });
      await wait(250, g);
      me.moving = true;
      hanging(me);
      await animate(900, g, t => at(up * easeInOut(t), 0));
      const wide = Math.asin(clamp((FUN.wide * s) / Math.max(1, q.y - up * s - reach(me) - top.y), 0, 0.6));
      await animate(FUN.swings * 1700, g, t => {
        const swing = Math.sin(t * FUN.swings * 2 * Math.PI) * Math.min(1, t * 5, (1 - t) * 5);
        at(up, wide * swing);
        me.pose.eyes = t < 0.5 ? 'closed' : swing < 0 ? 'left' : 'right';
      });
      await animate(900, g, t => at(up * (1 - easeInOut(t)), 0));
    } finally {
      props.delete(thread);
      landed(me);
      me.moving = false;
    }
    await wait(300, g);
  },
};
