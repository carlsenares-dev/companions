// Coming down in a cascade of bits, Byte's way down: it scoots to the end of what it's on and looks
// over the edge; then it comes apart into its eight cells, little Bits with dot eyes (bitcells.js),
// and they hop off the edge one after another, the bottom row first, the one nearest the edge
// leading, each falling wide-eyed and landing in its place below, so it builds up again from the
// bottom like stacking blocks. The last one clicks in on top, and it wobbles into shape. A short
// drop is a squishy hop down. With nothing under it any more it just drops, in one piece.
//
// It's only a way down ("down": true); asked to go up, it takes the general way up it uses most,
// or jumps.

import { clockNow } from '../clock.js';
import { tick, wait, clamp, lerp, easeOut } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import { upInstead, walkOn, hopTo } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { CELL, cellOrigin, cellsProp } from './bitcells.js';
import { dropFromHere } from './drip.js';

const SHORT = 22;                // a drop shorter than this (its pixels) is a hop down
const GAP = 150;                 // ms from one cell hopping off to the next
const FALL = 700;                // its pixels per second per second, falling
const HOP = 4;                   // how high each hops up off the edge, its pixels
const POP = ['#FFFFFF', '#E9F8FF', '#BDE6FA'];

export default {
  label: 'Bit waterfall',
  size: 'big',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    const geo = from?.geom?.();
    if (!geo) return dropFromHere(spot, g);
    if (end.y - me.y < SHORT * me.s) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    // To the end of its surface nearer the spot (where it already is, if the spot is under it).
    const W = me.shapes.normal.bw, dir = end.x > geo.x2 ? 1 : end.x < geo.x1 ? -1 : (end.x - geo.x1 < geo.x2 - end.x ? -1 : 1);
    const edge = dir > 0 ? geo.x2 : geo.x1;
    if (!(await walkOn(from, edge - dir * (W / 2 - 2) * me.s, g))) return;
    let cells = null;
    try {
      turn(me, 0);
      p.eyes = 'down';
      await wait(400, g);
      // Off they go: the bottom row first, the cell nearest the edge leading.
      const order = [...(dir > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0]), ...(dir > 0 ? [4, 5, 6, 7] : [7, 6, 5, 4])];
      const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot), t0 = clockNow();
      const fall = bit => Math.sqrt(2 * Math.max(1, cellOrigin(me, bit, end.x, end.y, s1).y - cellOrigin(me, bit, x0, y0, s0).y + HOP * s0) / (FALL * s0)) * 1000 + 220;
      const leave = bit => order.indexOf(bit) * GAP;
      const where = (bit, now) => {
        const t = now - t0 - leave(bit), d = fall(bit), u = clamp(t / d, 0, 1), s = Math.max(1, Math.round(lerp(s0, s1, u)));
        const a = cellOrigin(me, bit, x0, y0, s0), b = cellOrigin(me, bit, end.x, end.y, s1);
        // Out over the edge with a little hop, then down faster and faster.
        const up = HOP * s0 * Math.sin(Math.PI * Math.min(1, u / 0.35));
        return { x: lerp(a.x, b.x, easeOut(u)), y: lerp(a.y, b.y, u * u) - (u < 0.35 ? up : 0), s, eyes: u > 0 && u < 1 ? 'wide' : 'open' };
      };
      cells = cellsProp(me, where);
      me.alpha = 0;
      const done = Math.max(...order.map(bit => leave(bit) + fall(bit)));
      let landed = 0;
      for (;;) {
        await tick(g);
        const t = clockNow() - t0;
        end = spotPoint(me, spot) || end;
        // Each one lands with a little puff.
        for (const bit of order) {
          if (t < leave(bit) + fall(bit) || landed & (1 << bit)) continue;
          landed |= 1 << bit;
          const q = where(bit, clockNow());
          fx.burst(q.x + CELL / 2 * s1, q.y + (CELL - 1) * s1, s1, POP, 4, 4, 0, 220);
        }
        if (t >= done) break;
      }
      // All there: whole again, with a click, and it wobbles into shape.
      Object.assign(me, { x: end.x, y: end.y, s: s1, alpha: 1 });
      props.delete(cells); cells = null;
      fx.star(me.x + 8 * me.s, me.y - 10 * me.s, 420);
      p.eyes = 'center';
      squish(me, 3);
      await wait(90, g);
      await wobble(g, 3);
    } finally {
      if (cells) props.delete(cells);
      me.alpha = 1;
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};
