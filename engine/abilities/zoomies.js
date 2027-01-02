// The zoomies, a dog's way to get anywhere far: a bow with its rump in the air and its tail going, and
// off it tears, back and forth along whatever it's on, dust flying at every turn, faster each time,
// until one of the runs ends in a great leap all the way to where it was going.
//
// dash() (one flat-out run along a surface) is for its other moves too (fetchball.js).

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, rand, pick } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { strike, onFeet } from './catposes.js';
import { leap } from './nekoleap.js';

const FAST = 95;                 // a flat-out run, its pixels a second
const LAP = 17;                  // how far each lap goes to either side of where it stood, its pixels
const DUST = ['#E9E2D8', '#D8CFC2', '#CFC4B4'];

// Dust thrown up behind it at a turn.
export function skid(me, dir, n = 7) {
  const s = me.s;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: me.x + dir * rand(2, 7) * s, y: me.y - rand(0, 1) * s, vx: dir * rand(6, 16) * s, vy: -rand(3, 9) * s,
    g: 30 * s, life: rand(280, 460), size: rand(0.5, 0.9), color: pick(DUST), shrink: true, fade: 0.9 });
}

// Flat out along `ledge` to toX, side-on: legs a blur, leaning into it, bounding. False if the
// surface goes away.
export async function dash(g, ledge, toX, { speed = FAST } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  let q = ledge.geom();
  if (!q) return false;
  let dx = me.x - q.x1, last = clockNow(), ran = 0;
  const goal = toX - q.x1, dir = Math.sign(goal - dx);
  if (!dir) return true;
  if (me.view !== 'side' || me.face !== dir || p.variant) onFeet(me, dir);
  p.legs = 'walk'; p.stride ||= 0; p.eyes = 'center';
  try {
    while (Math.abs(goal - dx) > 0.5) {
      await tick(g);
      const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      const step = Math.min(Math.abs(goal - dx), speed * s * dt);
      dx += dir * step; ran += step;
      q = ledge.geom();
      if (!q) return false;
      me.x = q.x1 + dx; me.y = q.y;
      p.stride += step / (3.4 * s);
      me.rot = dir * 0.07;
      me.jump = Math.abs(Math.sin(ran / (7 * s))) * 2 * s;
      p.tail = -0.3 + 0.35 * Math.sin(now / 40);
    }
  } finally { me.rot = 0; me.jump = 0; p.tail = 0; p.legs = 'stand'; p.stride = 0; }
  return true;
}

export default {
  label: 'Runs wild',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, s = me.s, end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1, q = from?.geom();
    // Down in front, up behind: here it comes.
    strike(me, 'bow', dir);
    await animate(620, g, t => { p.tail = 0.5 * Math.sin(t * 38); me.rot = dir * 0.02 * Math.sin(t * 50); });
    me.rot = 0; p.tail = 0;
    onFeet(me, dir);
    if (q) {
      // Back and forth, wherever there's room to run; the last lap goes the way it's heading.
      const lo = q.x1 + 10 * s, hi = q.x2 - 10 * s, x0 = me.x;
      if (hi - lo > 14 * s) {
        for (const [k, side] of [-dir, dir, -dir, dir].entries()) {
          if (!await dash(g, from, clamp(x0 + side * LAP * s, lo, hi), { speed: FAST + 14 * k })) return;
          skid(me, side);
        }
        // From below the spot, or as near as it can run.
        await dash(g, from, clamp(end.x - dir * 14 * s, lo, hi), { speed: FAST + 50 });
      }
    }
    // And up it goes.
    const at = Math.sign(end.x - me.x) || dir;
    onFeet(me, at);
    skid(me, -at, 9);
    p.tail = -0.4;
    try { await leap(g, () => spotPoint(me, spot), { s1: spotScale(me, spot), high: 20, speed: 95 }); } finally { p.tail = 0; }
    skid(me, at, 6);
    await animate(420, g, t => { p.tail = 0.5 * Math.sin(t * 30); });
    p.tail = 0;
    setShape(me, 'normal', 'front');
    p.variant = 'pant';                                        // phew
    await wait(500, g);
    p.variant = null;
  },
};
