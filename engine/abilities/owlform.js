// Flying as her owl. In the Odyssey Athena leaves "in the likeness of a bird", and everyone who sees
// it knows a god was among them. She raises her arms, and in a puff of feathers and a shimmer of
// light she's an owl: it beats its wings, flies off in a high arc to where she wants to be, glides
// in and lands, and in another puff of feathers there she is again, a last feather drifting down.
//
// Any way: up, down or across. The owl is hers (owl.js), drawn a little bigger.

import { wait, animate, lerp, easeInOut } from '../core.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { owlProp, molt, FEATHERS } from './owl.js';
import { starlightOf, sparkle } from './starlight.js';

const SPEED = 75;            // how fast the owl flies, her pixels per second
const SIZE = 1.5;            // how much bigger than her little owl

// A puff of feathers and light at her middle.
function poof(me) {
  const s = me.s, x = me.x, y = me.y - 7 * s;
  fx.burst(x, y, s, FEATHERS, 14, 12, 30, 520);
  sparkle(me, x, y, 6, 6, starlightOf(me));
}

export default {
  label: 'Owl flight',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1;
    let owl = null;
    try {
      // Arms up, and in a puff of feathers she's an owl.
      setShape(me, 'normal', 'front');
      Object.assign(p, { armL: 'up', armR: 'up', eyes: 'up' });
      pulse(me, 'stretch');
      await wait(380, g);
      poof(me);
      me.alpha = 0;
      owl = owlProp(me, { x: me.x, y: me.y - 4 * me.s, dir, scale: SIZE, flap: true, beat: 90 });
      // Off it flies in a high arc, gliding in to land where she wants to be.
      const x0 = owl.x, y0 = owl.y, s = me.s, peak = Math.min(y0, end.y) - 18 * s;
      const ms = Math.max(700, (Math.hypot(end.x - x0, end.y - y0) / (SPEED * s)) * 1000);
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t), x = lerp(x0, end.x, k);
        // (a curve through the peak: up first, down onto the spot at the end)
        const y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * (2 * peak - (y0 + end.y) / 2) + k * k * end.y;
        if (Math.abs(x - owl.x) > 0.2) owl.dir = Math.sign(x - owl.x);
        Object.assign(owl, { x, y });
        me.x = x; me.y = y;
        if (t > 0.85) { owl.flap = false; owl.look = t > 0.94 ? 'down' : 'glide'; }
      });
      Object.assign(owl, end);
      me.x = end.x; me.y = end.y;
      // And in another puff of feathers, there she is.
      props.delete(owl); owl = null;
      poof(me);
      me.alpha = 1;
      pulse(me, 'squash');
      await wait(260, g);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      molt({ owner: me, x: me.x, y: me.y - 8 * me.s }, 1);
      await wait(260, g);
    } finally {
      if (owl) props.delete(owl);
      me.alpha = 1;
    }
  },
};
