// Flying like an owl (Duo): side-on toward where it's going, it beats up off its surface in a
// little flurry of feathers, flies upright with its wings beating on its back, in an arc up over
// both ends of the trip, and glides the last stretch in on wings held out, without a sound, as
// owls do. A loose feather comes off now and then and drifts down behind it, rocking. It lands
// with a flare of its wings. Up, down or across.
//
// Its wingbeat, take-off and landing are the phoenix's (firewings.js: the side looks "flyup",
// "fly" and "flydown", the wings drawn behind it), in its feathers' colors instead of fire. Its
// wing at its side folds away while the wings on its back fly it.

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, rand, tick } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import * as fx from '../particles.js';
import { takeOff, beat, touchDown } from './firewings.js';

const SPEED = 30;               // its pixels per second (the phoenix flies at 34)
const GLIDE = 0.78;             // from this far along, it glides in on its wings held out
const FEATHER = 0.012;          // the chance a feather comes off, each frame

// Its feathers' colors: its body, light and dark (letters G, L and g of its drawing, in the skin it
// wears; its main color for a design without them).
export function feathersOf(me) {
  const color = k => (me.design.body.palette?.[k] ? me.look.color('@' + k, 0, 0, 0) : null);
  const main = color(me.design.body.main) || '#58CC02';
  return [color('G') || main, color('L') || main, color('g') || main, main];
}

export function featherArt(me) {
  const [body, light, dark] = feathersOf(me);
  return [[0, 0, light], [1, 1, body], [1, 2, body], [2, 3, dark]];
}

// A loose feather at (x, y) that drifts down, rocking from side to side, and fades.
export function looseFeather(me, x, y) {
  const s = me.s, u = Math.max(1, Math.round(s * 0.6));
  const art = featherArt(me);
  fx.emit({ kind: 'sprite', art, x, y, vx: rand(-2, 2) * s, vy: rand(3, 5) * s, life: rand(1400, 1900), scale: u, wobble: true, fade: 1 });
}

export default {
  label: 'Flies',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose, feathers = feathersOf(me);
    let end = spotPoint(me, spot);
    if (!end) return;
    let dir = Math.sign(end.x - me.x) || me.face || 1;
    try {
      p.armR = 'none';
      await takeOff(g, dir, feathers);
      const x0 = me.x, y0 = me.y, s = me.s, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
      const dur = clamp(dist / (SPEED * s), 0.9, 6) * (me.hurry ? 500 : 1000);
      const peak = Math.min(y0, end.y) - clamp(dist * 0.25, 6 * s, 20 * s);
      const t0 = clockNow();
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur), k = easeInOut(t);
        end = spotPoint(me, spot) || end;
        // Up over the peak and down onto the spot (a curve bent through it).
        const x = lerp(x0, end.x, k), c = 2 * peak - (y0 + end.y) / 2;
        if (Math.abs(x - me.x) > 0.3 && Math.sign(x - me.x) !== dir) { dir = -dir; setShape(me, 'side', 'side', dir); }
        me.x = x; me.y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * c + k * k * end.y;
        me.s = Math.round(lerp(s, s1, k));               // (bigger or smaller there: a line of text)
        if (t < GLIDE) beat(me, now); else { p.variant = 'fly'; me.bob = 0; }
        if (t < GLIDE && Math.random() < FEATHER) looseFeather(me, me.x - dir * 3 * s, me.y - me.shape.bh / 2 * s);
        if (t >= 1) break;
      }
      me.x = end.x; me.y = end.y;
      p.armR = 'side';
      await touchDown(g, feathers);
    } finally {
      Object.assign(p, { variant: null, legs: 'stand', armR: 'side' });
      me.bob = 0;
    }
  },
};
