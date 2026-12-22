// Going far on legs as long as it likes (the hut on chicken legs): from up on a window its feet reach
// all the way down to the floor, its legs stretching after them; up it rises over the roofs, and off
// it strides on its long, thin legs. Over the place it's going to it lets itself down and pulls its
// legs up under it again.
//
// Its legs need a row that gives ("give" in its design's legs), so its feet stay whole.

import { wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { floorY } from '../world.js';
import * as fx from '../particles.js';
import { DUST, easeIn, puff } from './hutparts.js';

const RISE = 7;                  // how far over the higher end it carries its body (its pixels)
const REACH = 9;                 // a long leg's foot swings this far to either side at most
const SPEED = 62;                // its pixels a second at full stride
const SWING = 0.5;               // how far the engine's side-on walk swings a leg (radians)

export default {
  label: 'Strides over everything on long legs',
  async travel(spot, g) {
    const me = g.me, p = me.pose, end0 = spotPoint(me, spot);
    if (!end0) return;
    const dir = Math.sign(end0.x - me.x) || 1, s0 = me.s, s1 = spotScale(me, spot), rest = me.shapes.side.leg;
    const x0 = me.x, ground = Math.max(floorY(), me.y, end0.y);
    let end = end0, hip = me.y - rest * s0, foot = me.y;
    // Its body at `hip` and its feet at `foot` on screen: its legs are as long as that takes.
    const pose = () => {
      const n = Math.max(1, Math.round((foot - hip) / me.s));
      me.shape = { ...me.shapes.side, leg: n };
      me.target = { ...me.shape, view: 'side', face: me.face };
      me.y = hip + n * me.s;
      return n;
    };
    setShape(me, 'side', 'side', dir);
    await wait(240, g);
    // A crouch, its feet feel their way down to the floor, and up it goes.
    const low = hip + 3 * s0, down = ground - foot > 4 * s0, y0 = hip;
    await animate(200, g, t => { hip = lerp(y0, low, easeInOut(t)); pose(); });
    if (down) {
      const f0 = foot;
      await animate(clamp((ground - f0) / s0 * 7, 260, 620), g, t => { foot = lerp(f0, ground, easeIn(t)); pose(); });
      fx.burst(me.x, ground - s0, s0, DUST, 8, 7, 8, 320);
    }
    const room = (me.shapes.side.bh + 2) * s0;             // its roof stays on the screen, if it can
    const top = Math.min(Math.max(Math.min(y0, end0.y - rest * s1) - RISE * s0, room), y0 - 2 * s0);
    puff(me, { n: 5, power: 1.5 });
    await animate(clamp((low - top) / s0 * 16, 320, 700), g, t => { hip = lerp(low, top, easeInOut(t)); pose(); });
    // Off it strides, a foot planted while the other swings past it.
    const far = Math.abs(end0.x - x0) / s0, reach = clamp((ground - top) / s0 * 0.3, 2, REACH);
    const steps = Math.max(2, Math.round(far / (2 * reach)));
    let last = 0;
    p.legs = 'walk';
    try {
      await animate(clamp(far / SPEED, 0.7, 3.2) * 1000, g, t => {
        end = spotPoint(me, spot) || end;
        const u = lerp(t, easeInOut(t), 0.6), k = u * steps, n = Math.floor(k);
        me.x = lerp(x0, end.x, u);
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.4) / 0.3, 0, 1)));
        hip = top - Math.sin((k - n) * Math.PI) * 0.9 * me.s;
        const legs = pose(), fade = Math.min(1, k * 2, (steps - k) * 2);   // it starts and ends with its feet together
        const swing = (n % 2 ? 1 : -1) * Math.cos((k - n) * Math.PI) * fade * Math.min(SWING, Math.asin(Math.min(1, reach / legs)));
        p.stride = Math.asin(clamp(swing / SWING, -1, 1));
        if (n > last && n < steps) { last = n; fx.burst(me.x + dir * reach * me.s, ground - me.s, me.s, DUST, 4, 5, 6, 260); }
      });
    } finally { p.legs = 'stand'; p.stride = 0; }
    // Down over its place, and its legs come up after it.
    end = spotPoint(me, spot) || end;
    me.x = end.x;
    const h0 = hip, seat = end.y - (rest - 2) * me.s;
    await animate(clamp(Math.abs(seat - h0) / me.s * 14, 260, 600), g, t => { hip = lerp(h0, seat, easeInOut(t)); pose(); });
    if (ground - end.y > 2) {
      const f0 = foot;
      await animate(clamp((f0 - end.y) / me.s * 6, 240, 520), g, t => { foot = lerp(f0, end.y, easeInOut(t)); pose(); });
    }
    fx.burst(me.x, end.y - me.s, me.s, DUST, 7, 6, 8, 300);
    await animate(180, g, t => { hip = lerp(seat, end.y - rest * me.s, t); foot = end.y; pose(); });
    me.y = end.y;
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
