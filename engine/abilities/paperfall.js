// Fluttering down like paper (Memo): it goes to the end of what it's on, its curl flips up as it
// peels off the edge, and down it drifts the way a leaf or a dropped note does: swinging from side to
// side in long smooth arcs, tilting into each swing, lifting a little at the end of each one and
// sliding back the other way, slower than anything falls, until it settles softly on the spot. It
// stays upright all the way down. Let go up in the air (dropped, or what it stood on went away), it
// just flutters down from there.
//
// It's only a way down ("down": true); asked to go up, it takes the general way up it uses most, or
// jumps. flutterTo() is the flutter itself, for other moves that end in one (peeling off a wall).

import { animate, lerp, clamp, easeInOut, wait } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { upInstead, walkOn, hopTo } from '../travel.js';
import * as fx from '../particles.js';

const SHORT = 14;                // a drop shorter than this (its pixels) is a hop down
const SINK = 16;                 // how fast it sinks on the whole, its pixels a second
const SWING = 9;                 // how far it swings to each side, its pixels
const LIFT = 3;                  // how much it lifts at the end of a swing, its pixels
const TILT = 0.24;               // how far it tilts into a swing (radians)
const SWING_MS = 1300;           // one swing across

// Paper dust where it settles.
export const paperDust = me => ['#FFFFFF', me.look.color('@F', 0, 0, 0), me.look.color('@main', 0, 0, 0)];

// Fluttering down from where it is onto `spot`, swinging to and fro.
export async function flutterTo(spot, g) {
  const me = g.me, p = me.pose;
  let end = spotPoint(me, spot);
  if (!end) return;
  me.jump = Math.max(0, me.jump);
  setShape(me, 'normal', 'front');
  const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y, drop = Math.max(0, end.y - y0);
  const dur = clamp(drop / (SINK * s0), 1.1, 9) * 1000;
  const swings = Math.max(1, Math.round(dur / SWING_MS)) - 0.5;   // (it ends in the middle of a swing, going its way)
  const side = Math.sign(end.x - x0) || 1;
  me.rotAround = 'center';
  try {
    await animate(dur, g, t => {
      end = spotPoint(me, spot) || end;
      const fade = 1 - t * t * t, a = Math.PI * swings * t;
      // Along a swing: across (sin), lifting at its ends (sin²), tilted into it (cos).
      me.x = lerp(x0, end.x, easeInOut(t)) + side * Math.sin(a) * SWING * s0 * fade;
      me.y = Math.min(end.y, lerp(y0, end.y, t) - Math.sin(a) ** 2 * LIFT * s0 * fade);
      me.rot = side * Math.cos(a) * TILT * fade;
      me.s = Math.round(lerp(s0, s1, clamp((t - 0.7) / 0.25, 0, 1)));
      p.eyes = Math.cos(a) * side > 0.3 ? 'right' : Math.cos(a) * side < -0.3 ? 'left' : 'down';
      p.variant = Math.abs(Math.cos(a)) > 0.75 && t < 0.9 ? 'lift1' : null;   // its curl flutters in the air
    });
  } finally {
    me.rot = 0; me.rotAround = 'feet';
    p.variant = null; p.eyes = 'center';
  }
  me.x = end.x; me.y = end.y;
  pulse(me, 'squash');
  fx.burst(me.x, me.y, me.s, paperDust(me), 5, 4, 0, 300);
  await wait(200, g);
}

export default {
  label: 'Floats down',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    const end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    const geo = from?.geom?.();
    if (geo && end.y - me.y < SHORT * me.s) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    if (geo) {
      // To the end of what it's on nearer the spot, and it peels off over the edge, its curl flipping up.
      const W = me.shapes.normal.bw, dir = end.x > geo.x2 ? 1 : end.x < geo.x1 ? -1 : (end.x - geo.x1 < geo.x2 - end.x ? -1 : 1);
      const edge = dir > 0 ? geo.x2 : geo.x1;
      if (!(await walkOn(from, edge - dir * (W / 2 - 3) * me.s, g))) return;
      p.eyes = 'down';
      p.variant = 'lift1';
      await wait(160, g);
      p.variant = 'lift2';
      const x0 = me.x;
      me.rotAround = 'feet';
      try {
        await animate(380, g, t => {
          me.x = lerp(x0, edge + dir * (W / 2 - 1) * me.s, easeInOut(t));
          me.rot = dir * 0.35 * Math.sin(Math.PI * t * 0.5);
          me.y = geo.y + 2 * me.s * t * t;
        });
      } finally { me.rot = 0; p.variant = null; }
    }
    await flutterTo(spot, g);
  },
};
