// Letting itself down on its string (Yoyo): it rolls to the edge toward where it's going, hooks its
// finger loop over it and rolls off, and the string runs out, faster and faster, turning it as it
// goes, down to just above the ground. There it spins on the spot a moment, gives the string a tug,
// the loop comes off the edge and winds in, and it drops the last bit. Dropped with no edge to hook
// onto, it throws the loop up into the air above it and comes down on that.
//
// It's only a way down ("down": true); up and across it goes by stringclimb.js.

import { clamp, lerp, animate, wait } from '../core.js';
import { setShape, spotPoint, pulse } from '../companion.js';
import { walkOn, upInstead } from '../travel.js';
import { FLOOR } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { stringProp, unwind, throwLoop, windIn, spinBy, sleeper, upright, rewound, radiusOf } from './yoyostring.js';

const FALL = 75;                 // how fast its string runs out, its pixels per second on average
const LOW = 1.5;                 // how far above the ground it stops, its pixels
const DUST = ['#E9E2D8', '#D8CFC2'];

// To the edge of `ledge` toward the spot, its loop over it. The point the loop holds, read live; or
// null when there's no such edge.
async function hookOn(g, ledge, spot) {
  const me = g.me, s = me.s, q = ledge.geom(), end = spotPoint(me, spot);
  if (!q || !end) return null;
  const dir = end.x > q.x2 ? 1 : end.x < q.x1 ? -1 : end.x - q.x1 < q.x2 - end.x ? -1 : 1;
  const edge = () => { const e = ledge.geom(); return e ? { x: dir > 0 ? e.x2 : e.x1, y: e.y } : null; };
  if (!(await walkOn(ledge, edge().x - dir * 5 * s, g)) || !edge()) return null;
  return { edge, dir };
}

export default {
  label: 'Lets itself down on its string',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 6 * s) return upInstead(spot, g, from);
    const q = from?.geom(), standing = q && from !== FLOOR && Math.abs(q.y - me.y) < 3 && me.x >= q.x1 - 2 && me.x <= q.x2 + 2;
    let str = null;
    try {
      setShape(me, 'normal', 'front');
      const hooked = standing ? await hookOn(g, from, spot) : null;
      let dir = hooked?.dir ?? (Math.sign(end.x - me.x) || 1);
      if (hooked) {
        // The loop over the edge, and it rolls off.
        str = stringProp(me, hooked.edge);
        unwind(me);
        str.reach = 0;
        await throwLoop(g, str, 200);
        const x0 = me.x, y0 = me.y;
        await animate(320, g, t => {
          const e = hooked.edge() || { x: x0, y: y0 };
          me.x = lerp(x0, e.x + dir * radiusOf(me), t);
          me.y = y0 - 2.5 * s * Math.sin(Math.PI * t) + 5 * s * t * t;
          me.rot = dir * 1.6 * t;
        });
      } else {
        // The loop thrown up, holding on to the air.
        const at = { x: me.x, y: me.y - 24 * s };
        str = stringProp(me, () => at);
        unwind(me);
        str.reach = 0;
        const y0 = me.y;
        await animate(170, g, t => { str.reach = t; me.y = Math.min(end.y, y0 + 5 * s * t * t); });
      }
      // Down it runs, faster and faster, over toward the spot, and stops with a little bounce.
      const x1 = me.x, y1 = me.y;
      end = spotPoint(me, spot) || end;
      let last = y1;
      await animate(clamp(Math.hypot(end.x - x1, end.y - y1) / (FALL * s), 0.35, 1.7) * 1000, g, t => {
        end = spotPoint(me, spot) || end;
        const k = t ** 1.7;
        me.x = lerp(x1, end.x, k);
        me.y = lerp(y1, end.y - LOW * s, k);
        spinBy(me, dir * Math.abs(me.y - last)); last = me.y;
      });
      await sleeper(g, 620, { dir, from: 4.5, to: 3, each: t => {
        end = spotPoint(me, spot) || end;
        me.x = end.x;
        me.y = end.y - LOW * s - 2 * s * Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t);
      } });
      // A tug: the loop lets go up there and winds in.
      const y2 = me.y;
      animate(180, g, t => { me.y = y2 - 2.5 * s * Math.sin(Math.PI * t); }).catch(() => {});
      await windIn(g, str, 300);
      props.delete(str);
      await animate(110, g, t => { me.y = lerp(y2, end.y, t * t); });
      fx.burst(me.x, me.y, s, DUST, 5, 5, 0, 280);
      await upright(g, dir);
      pulse(me, 'squash');
      await wait(140, g);
    } finally {
      if (str) props.delete(str);
      rewound(me);
    }
  },
};
