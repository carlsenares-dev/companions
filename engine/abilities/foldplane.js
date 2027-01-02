// Folding itself into a paper plane, an envelope's way of going far (air mail): its corners fold
// in (its design's "fold" look), it folds in half and turns side-on as a paper plane (the "plane"
// look of its side view, drawn at its own size), then glides off: up over both ends and down onto
// the spot, its nose rising and dipping with the climb and the dive, a wisp of air behind it. It
// slides in to land and unfolds back into itself.
//
// Without those looks it just hops there.

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, easeOut, tick, wait, animate, rand, pick } from '../core.js';
import { spotPoint, spotScale, setShape, snapShape, pulse } from '../companion.js';
import { hopTo } from '../travel.js';
import * as fx from '../particles.js';

const SPEED = 32;                    // its pixels per second in the air
const AIR = ['#FFFFFF', '#E3ECF5', '#C9D6E3'];

// Its folded looks, or null if its design has none.
function looksOf(me) {
  const body = me.design.body, plane = body.side?.variants?.plane;
  return plane && body.variants?.fold ? { plane } : null;
}

// Paper bits flying off as it folds.
const crease = (me, s) => fx.burst(me.x, me.y - 5 * s, s, ['#FFFFFF', me.look.main], 6, 6, 0, 280);

export function corners(me, s = me.s) {
  Object.assign(me.pose, { variant: 'fold', armL: 'none', armR: 'none' });
  pulse(me, 'squash');
  crease(me, s);
}

export function plane(me, dir, s = me.s) {
  const { art } = looksOf(me).plane;
  Object.assign(me.pose, { variant: 'plane', legs: 'none' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face: dir };
  snapShape(me);
  crease(me, s);
}

export default {
  label: 'Paper plane',
  size: 'medium',
  // over: how far above the higher end it glides, its pixels (the sticky note flying up to just under
  // something: 0); by default as high as the trip asks for.
  async travel(spot, g, from, { over } = {}) {
    const me = g.me, s = me.s, p = me.pose, looks = looksOf(me);
    let end = spotPoint(me, spot);
    if (!end) return;
    if (!looks) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    const dir = Math.sign(end.x - me.x) || 1;
    try {
      // Fold, fold, and it's a plane.
      p.eyes = dir > 0 ? 'right' : 'left';
      Object.assign(p, { armL: 'up', armR: 'up' });
      await wait(200, g);
      corners(me, s);
      await wait(280, g);
      plane(me, dir, s);
      await wait(300, g);
      // The glide: up over both ends and down onto the spot, nose up climbing and down diving.
      me.rotAround = 'center';
      const x0 = me.x, y0 = me.y;
      end = spotPoint(me, spot) || end;
      const dist = Math.hypot(end.x - x0, end.y - y0), dur = clamp(dist / (SPEED * s), 1.1, 3.6) * 1000;
      const down = end.y > y0 + 10 * s;                         // gliding down needs little lift
      const peak = Math.min(y0, end.y) - (over != null ? over * s : down ? 4 * s : clamp(dist * 0.2, 8 * s, 26 * s));
      let px = x0, py = y0;
      const t0 = clockNow();
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur);
        end = spotPoint(me, spot) || end;
        me.x = lerp(x0, end.x, easeInOut(t));
        me.y = t < 0.45 ? lerp(y0, peak, easeOut(t / 0.45)) : lerp(peak, end.y, easeInOut((t - 0.45) / 0.55));
        const vx = me.x - px, vy = me.y - py;
        px = me.x; py = me.y;
        if (Math.abs(vx) + Math.abs(vy) > 0.05) me.rot = lerp(me.rot, dir * clamp(Math.atan2(vy, Math.abs(vx) + 0.01) * 0.8, -0.45, 0.45), 0.2);
        me.bob = t > 0.1 && t < 0.9 ? Math.round(Math.sin(now / 180) * 0.5 * s) : 0;
        if (Math.random() < 0.45) fx.emit({ kind: 'square', x: me.x - dir * (me.shape.bw / 2) * s, y: me.y - (me.shape.bh - 2) * s + rand(-1, 1) * s, vx: -dir * rand(3, 7) * s, vy: rand(-1, 1) * s,
          life: rand(250, 450), size: rand(0.4, 0.7), color: pick(AIR), shrink: true, fade: 0.8 });
        if (t >= 1) break;
      }
      // Touchdown, nose down a moment, and it unfolds.
      me.bob = 0;
      await animate(160, g, t => { me.rot = lerp(me.rot, 0, t); });
      me.rot = 0; me.rotAround = 'feet';
      fx.burst(me.x, me.y, s, AIR, 6, 6, 0, 300);
      p.variant = 'fold';
      setShape(me, 'normal', 'front');
      snapShape(me);
      crease(me, s);
      await wait(220, g);
    } finally {
      me.rot = 0; me.rotAround = 'feet'; me.bob = 0;
      Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side' });
      setShape(me, 'normal', 'front');
      snapShape(me);
    }
    pulse(me, 'stretch');
    await wait(150, g);
    p.eyes = 'center';
  },
};
