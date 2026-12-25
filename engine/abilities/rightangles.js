// Round the corner of a window (Ninety, the snake): it can only go straight on or turn by ninety degrees. So it goes
// along the ground as far as the side of the window it wants to get onto, up that side, round the corner and along the
// top, one line all the way. Down again it's over the end of what it's on, and down there.

import { env, clamp } from '../core.js';
import { setShape, snapShape, spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import { boxOf } from './climb.js';
import { placeOn } from './footing.js';
import { EXIT, asLine, corners, headOver, into, outOf, spot as place, stepOf } from './snakeline.js';

const NEAR = 15;                 // so near to where it goes up or down, it doesn't go down to the ground first (its pixels)
const HUG = 2;                   // how far from the wall its middle is

// Where it goes up or down, on screen: beside the side of the window it goes to, or past the end of what it leaves.
function turnAt(me, from, spot, end) {
  const s = me.s, up = end.y < me.y, box = up ? boxOf(baseOf(spot)) : null, g = from?.geom(), edge = box ? [box.l, box.r] : g ? [g.x1, g.x2] : null;
  const sees = x => x > 7 * s && x < env.W - 7 * s;
  if (edge) {
    const sides = [edge[0] - HUG * s, edge[1] + HUG * s].filter(sees);
    const way = x => Math.abs(x - me.x) + Math.abs(x - end.x);
    if (sides.length) return sides.reduce((a, b) => (way(b) < way(a) ? b : a));
  }
  return clamp((me.x + end.x) / 2, 8 * s, env.W - 8 * s);
}

export default {
  label: 'Goes round corners in right angles',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot), here = placeOn(from, me.x, me.y);
    let end = spotPoint(me, spot);
    if (!end) return;
    const there = () => (end = spotPoint(me, spot) || end);
    setShape(me, 'normal', 'front');
    snapShape(me);
    // The way: where it turns goes along with the window it's beside.
    let turn = turnAt(me, from, spot, end);
    const dir = Math.sign(turn - me.x) || 1, last = Math.sign(end.x - turn) || dir;
    if ((turn - me.x) * dir < Math.abs(EXIT(dir)) * s0) turn = me.x + EXIT(dir) * s0;
    const up = end.y < me.y, off = turn - (up ? end.x : me.x), across = () => (up ? there() : here()).x + off;
    const high = Math.abs(turn - me.x) < NEAR * s0, line = asLine(me, here);
    let ok = false;
    try {
      const out = outOf(me, here, dir, high), first = out.at(-1), foot = () => [across(), first()[1]], head = () => [across(), place(there, 0, -1.5, s1)()[1]];
      const way = [...out, ...corners([first, foot, head], s0), ...into(head, there, last, s1)];
      line.end = headOver(last);
      const half = way.length / 2;
      await line.go(g, way, stepOf(way.length, 4200, 38, 120), k => { if (k > half) { line.scale = s1; me.s = s1; } });
      ok = true;
    } finally { line.done(ok && last); p.eyes = 'center'; }
    Object.assign(me, { x: end.x, y: end.y, s: s1 });
  },
};
