// Dripping down, a soft pixel's way off an edge (Bit): it scoots to the end of what it's on, oozes
// over it, sags down the side and stretches long and thin like a drop of jelly (its drawing taller
// and narrower, by whole rows and columns), lets go with a little flick of pixels, drops onto the
// spot below and lands in a squash, wobbling back into shape. A short drop is a squishy hop down. With
// nothing under it any more (its window closed, or threw it off) it just drops from where it is.
//
// It's only a way down ("down": true); asked to go up, it takes the general way up it uses most, or
// jumps.

import { tick, wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { clockNow } from '../clock.js';
import { spotPoint, spotScale } from '../companion.js';
import { upInstead, walkOn, hopTo } from '../travel.js';
import { squish, splash, wobble, turn } from './bounce.js';

const SHORT = 22;                // a drop shorter than this (its pixels) is a hop down
const SAG = 0.75;                // how far down the side it sags before it stretches, of its height
const LONG = 1.9;                // how long it stretches, as many times its height
const THIN = 3;                  // how many columns narrower it gets, stretched out
const FALL = 900;                // its pixels per second per second, falling

// Its size, front on: `tall` rows taller and `thin` columns narrower than it is.
function shapeTo(me, tall, thin) {
  squish(me, 0);
  me.shape.bh += Math.round(tall); me.shape.bw -= Math.round(thin);
  me.target = { ...me.shape, view: 'front', face: me.face };
}

// It drops from where it is onto the spot, `end` when it was last asked, faster and faster, and lands in a splat. `long`: how
// many rows of its height it is stretched by as it begins (it springs back into shape on its way).
async function drop(me, spot, g, end, long = 0) {
  const s0 = me.s, x1 = me.x, y1 = me.y, t0 = clockNow();
  let v = 0, y = y1, last = t0;
  for (;;) {
    await tick(g);
    const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), t = now - t0;
    last = now;
    end = spotPoint(me, spot) || end;
    v += FALL * s0 * dt; y += v * dt;
    const k = clamp((y - y1) / Math.max(1, end.y - y1), 0, 1), back = long ? Math.max(0, 1 - t / 140) : 0;
    me.x = lerp(x1, end.x, easeInOut(k));
    me.y = Math.min(y, end.y);
    me.s = Math.round(lerp(s0, spotScale(me, spot), k));
    if (back > 0) shapeTo(me, long * back, THIN * back);               // it springs back into shape
    else squish(me, t < 320 ? -1 : 0);                                 // a little stretched as it falls
    if (y >= end.y) break;
  }
  // Splat, and it wobbles back into shape.
  squish(me, 4);
  splash(me, 12, 13);
  await wait(130, g);
  await wobble(g, 4);
}

// The same from where it is in the air, with nothing under it any more (also Byte: bitcascade.js).
export async function dropFromHere(spot, g) {
  const me = g.me, end = spotPoint(me, spot);
  if (!end) return;
  turn(me, 0);
  me.pose.eyes = 'down';
  try { await drop(me, spot, g, end); } finally { squish(me, 0); me.pose.eyes = 'center'; }
}

export default {
  label: 'Drips down',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    const geo = from?.geom?.();
    if (!geo) return dropFromHere(spot, g);
    if (end.y - me.y < SHORT * me.s) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    turn(me, 0);
    const s0 = me.s, H = me.shapes.normal.bh, W = me.shapes.normal.bw;
    // To the end of its surface nearer the spot (where it already is, if the spot is under it).
    const dir = end.x > geo.x2 ? 1 : end.x < geo.x1 ? -1 : (end.x - geo.x1 < geo.x2 - end.x ? -1 : 1);
    const edge = dir > 0 ? geo.x2 : geo.x1;
    if (!(await walkOn(from, edge - dir * (W / 2 - 3) * s0, g))) return;
    p.eyes = 'down';
    try {
      // Over the edge it oozes, sagging down the side with its top still on the corner...
      const x0 = me.x, y0 = me.y, xOver = edge + dir * (W / 2 - 2) * s0;
      await animate(420, g, t => {
        const k = easeInOut(t);
        me.x = lerp(x0, xOver, k);
        me.y = y0 + SAG * H * s0 * k;
        squish(me, t < 0.5 ? 1 : 0);
      });
      // ...and stretches down long and thin, like a drop about to fall.
      const top = me.y - H * s0;
      await animate(560, g, t => {
        const k = easeInOut(t);
        shapeTo(me, (LONG - 1) * H * k, THIN * k);
        me.y = top + me.shape.bh * s0;
      });
      await wait(160, g);
      // Plip: it lets go, springs back into shape and drops onto the spot.
      splash(me, 6, 6);
      p.eyes = 'center';
      await drop(me, spot, g, end, (LONG - 1) * H);
    } finally {
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};
