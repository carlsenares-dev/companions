// Splitting up to go somewhere far (RGB): the three squash down together and pop apart, and each
// takes its own way over there, the one nearest the spot first: red in a high arc, green low and
// quick, blue turning a somersault on the way. One after another they land in their places with a
// click in their color and look round for the others still coming, and when all three are there
// they huddle up close and glow into one white pixel, then stand together again. Up, down or across.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, lerp, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { trio, homeDx, huddleDx, lookOf, barColor, mixColor } from './rgbbars.js';

const SPEED = 160;               // a bar's speed on its way, its pixels per second
const CROUCH = 90;               // ms a bar crouches before it springs
const GAP = 170;                 // ms from one bar leaving to the next
// Each bar's own way: how high its arc rises (of the usual), how quick it is, and a somersault.
const WAYS = [{ rise: 1.25, quick: 1 }, { rise: 0.35, quick: 1.3 }, { rise: 0.75, quick: 0.9, flip: true }];

export default {
  label: 'Splits up and meets again over there',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    let t = null;
    try {
      // Facing you, they squash down together...
      turn(me, 0);
      setShape(me, 'normal', 'front');
      const dir = Math.sign(end.x - me.x) || 1;
      p.eyes = dir < 0 ? 'left' : 'right';
      for (let k = 1; k <= 2; k++) { squish(me, k); await wait(70, g); }
      squish(me, 0);
      // ...and pop apart, each on its own way.
      const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
      t = trio(me);
      const order = dir > 0 ? [2, 1, 0] : [0, 1, 2];            // the one nearest the spot goes first
      const legs = t.bars.map(b => {
        const way = WAYS[b.i], go = order.indexOf(b.i) * GAP;
        return { b, way, go, fly: clamp(dist / (SPEED * s0), 0.5, 1.35) * 1000 / way.quick,
          rise: clamp(dist * 0.22 * way.rise, 6 * s0 * way.rise, 55 * s0), landed: false };
      });
      for (const b of t.bars) Object.assign(b, { free: true, x: x0 + homeDx(me, b.i) * s0, y: y0, s: s0, eyes: dir < 0 ? 'left' : 'right' });
      const look = lookOf(me), t0 = clockNow(), color = i => barColor(look, i, clockNow());
      for (;;) {
        await tick(g);
        const now = clockNow(), el = now - t0;
        end = spotPoint(me, spot) || end;
        for (const leg of legs) {
          const { b, way } = leg, u = clamp((el - leg.go - CROUCH) / leg.fly, 0, 1), k = easeInOut(u);
          const ax = x0 + homeDx(me, b.i) * s0, bx = end.x + homeDx(me, b.i) * s1;
          if (el < leg.go) continue;
          if (u <= 0) { b.k = 1; continue; }                       // crouching
          // Over in an arc: a bezier whose middle rises above the higher end.
          const cy = 2 * (Math.min(y0, end.y) - leg.rise) - (y0 + end.y) / 2;
          b.x = lerp(ax, bx, k);
          b.y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * cy + k * k * end.y;
          b.s = Math.max(1, Math.round(lerp(s0, s1, k)));
          if (u < 1) {
            b.k = -1;
            b.eyes = 'wide';
            b.rot = way.flip ? dir * 2 * Math.PI * clamp((u - 0.15) / 0.7, 0, 1) : 0;
            continue;
          }
          // Landed: a click in its color, a squash, and it looks round for the others.
          if (!leg.landed) {
            leg.landed = now;
            b.rot = 0;
            fx.burst(b.x, b.y - 3 * b.s, b.s, [color(b.i), '#FFFFFF'], 6, 6, 0, 260);
          }
          b.k = now - leg.landed < 90 ? 1 : 0;
          const late = legs.find(o => !o.landed);
          b.eyes = late ? (late.b.x < b.x - 2 ? 'left' : late.b.x > b.x + 2 ? 'right' : 'up') : 'open';
        }
        if (legs.every(o => o.landed && now - o.landed > 160)) break;
      }
      // All there: they're where the companion is now, and huddle up close...
      Object.assign(me, { x: end.x, y: end.y, s: s1 });
      for (const b of t.bars) Object.assign(b, { free: false, dx: homeDx(me, b.i), up: 0, k: 0, eyes: 'shut' });
      await animate(120, g, u => { for (const b of t.bars) b.dx = lerp(homeDx(me, b.i), huddleDx(me, b.i), u); });
      // ...and glow into one white pixel, in a flash.
      const white = mixColor(look, 'white', clockNow());
      for (const b of t.bars) b.alpha = 0;
      t.pixel = { a: 1, glow: { color: white, a: 1 } };
      fx.burst(me.x, me.y - 8 * s1, s1, [white, '#FFFFFF', color(0), color(1), color(2)], 14, 11, 0, 420);
      fx.star(me.x + 7 * s1, me.y - 15 * s1, 420);
      await animate(380, g, u => { t.pixel.glow.a = 1 - u; });
    } finally {
      t?.end();
    }
    // One again: it wobbles into shape.
    squish(me, 2);
    await wait(70, g);
    await wobble(g, 2);
    p.eyes = 'center';
    await wait(100, g);
  },
};
