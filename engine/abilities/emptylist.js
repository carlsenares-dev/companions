// How the Lisp Alien gets anywhere far: a pair of brackets stands up around it and closes, and all
// that's left is an empty pair, the empty list. That hops off across the screen in one long arc,
// opening and closing a little like a beak, and where it lands it opens up again with the alien
// inside, flag first. (The brackets: brackets.js.)

import { wait, animate, clamp, lerp, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { around, bracketsProp } from './brackets.js';

const TALL = 17, SMALL = 9;             // the brackets' height, around it and empty (its pixels)
const OPEN = 13;                        // how far out they stand up on either side

// Squeezed to `bw` of its pixels wide (whole columns of its drawing, as always).
function squeeze(me, bw) {
  const { bh, leg } = me.shapes.normal;
  me.target = { ...me.target, bw, bh, leg };
  me.shape = { bw, bh, leg };
}

// They close on it until nothing is left between them (k: 0 open, 1 shut).
function close(me, pair, k) {
  const gap = lerp(OPEN, 0.5, k), W = me.shapes.normal.bw;
  around(me, pair, me.x, me.y, gap, TALL);
  squeeze(me, clamp(Math.round(2 * gap - 1), 4, W));
  me.pose.armR = gap < OPEN * 0.8 ? 'none' : Math.PI;
  me.alpha = gap < 2.5 ? 0 : 1;
}

export default {
  label: 'Travels as an empty pair of brackets',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face;
    setShape(me, 'normal', 'front', dir);
    await wait(120, g);
    snapShape(me);
    const pair = bracketsProp(me), bits = [me.look.color('@F', 0, 0, 0), me.look.color('@f', 0, 0, 0), '#FFFFFF'];
    try {
      // Flag up, the brackets up out of the ground, and shut.
      p.armR = Math.PI;
      p.eyes = 'wide';
      await animate(240, g, t => around(me, pair, me.x, me.y, OPEN, TALL * easeOut(t)));
      await wait(140, g);
      await animate(300, g, t => close(me, pair, easeInOut(t)));
      fx.burst(me.x, me.y - 7 * me.s, me.s, bits, 8, 9, 0, 320);
      await animate(150, g, t => around(me, pair, me.x, me.y, 0.5 + 1.5 * t, lerp(TALL, SMALL, t)));
      // Off it hops, an empty pair.
      const x0 = me.x, y0 = me.y, s0 = me.s;
      end = spotPoint(me, spot) || end;
      const dist = Math.hypot(end.x - x0, end.y - y0), high = arcHeight(end.y - y0, clamp(dist * 0.25, 8 * s0, 20 * s0));
      let dropped = 0;
      await animate(clamp(dist * 1.5, 520, 1300), g, t => {
        end = spotPoint(me, spot) || end;
        me.x = lerp(x0, end.x, t);
        me.y = lerp(y0, end.y, t) - 4 * high * t * (1 - t);
        me.s = Math.round(lerp(s0, spotScale(me, spot), clamp((t - 0.35) / 0.3, 0, 1)));
        around(me, pair, me.x, me.y, 2 + 1.2 * Math.sin(t * Math.PI * 6), SMALL);
        // Little dots behind it, like the end of a sentence that goes on...
        if (t * 9 > dropped + 1) { dropped++; fx.emit({ kind: 'square', x: me.x, y: me.y - 3 * me.s, life: 520, size: 0.9, color: bits[dropped % 2], fade: 0.9 }); }
      });
      me.x = end.x; me.y = end.y;
      await animate(110, g, t => around(me, pair, me.x, me.y, 2 + 1.5 * Math.sin(Math.PI * t), SMALL - 2 * Math.sin(Math.PI * t)));
      // And there it is again.
      await animate(130, g, t => around(me, pair, me.x, me.y, lerp(2, 0.5, t), lerp(SMALL, TALL, t)));
      p.eyes = 'closed';
      await animate(280, g, t => close(me, pair, 1 - easeOut(t)));
      squeeze(me, me.shapes.normal.bw);
      p.eyes = 'center';
      fx.star(me.x + me.face * 13 * me.s, me.y - 19 * me.s, 420);
      await animate(220, g, t => { pair.alpha = 1 - t; around(me, pair, me.x, me.y, OPEN + 2 * t, TALL * (1 - 0.5 * t)); });
    } finally {
      props.delete(pair);
      me.alpha = 1;
      Object.assign(p, { armR: 'side', eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
    await wait(120, g);
  },
};
