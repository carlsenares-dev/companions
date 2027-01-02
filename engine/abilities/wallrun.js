// Running up walls, the Gingerbread Man's way up, as fast as he can: he runs to the foot of the side
// of where he's going and straight on up it, turned a quarter turn with his feet on the wall and his
// legs a blur, and over the top onto it. Where he can't run up (and across or down), he takes a
// running leap with a somersault instead (leapTo: flipdown.js).

import { animate, lerp, easeInOut, wait } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { walkOn, baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { leapTo } from './flipdown.js';

const SPEED = 34;                  // his pixels a second, on the wall
const PUMP = 0.85;                 // his arm swinging as he runs (radians)
const QUARTER = Math.PI / 2;
const DUST = ['#E9E2D8', '#D8CFC2'];

const middle = me => ({ x: me.x, y: me.y - (me.shape.leg + me.shape.bh / 2) * me.s });
const middleTo = (me, x, y) => { me.x = x; me.y = y + (me.shape.leg + me.shape.bh / 2) * me.s; };

// Moves his middle in a straight line to (x, y), turning to rot on the way, running all the while.
async function scoot(g, x, y, rot, min = 160) {
  const me = g.me, p = me.pose, from = middle(me), r0 = me.rot, dist = Math.hypot(x - from.x, y - from.y), stride = p.stride || 0;
  p.legs = 'walk';
  await animate(Math.max(min, (dist / (SPEED * me.s)) * 1000), g, t => {
    middleTo(me, lerp(from.x, x, t), lerp(from.y, y, t));
    me.rot = lerp(r0, rot, easeInOut(t));
    p.stride = stride + (dist * t) / (1.3 * me.s);
    p.armR = PUMP * Math.sin(p.stride);
  });
}

// The side of the spot's surface he runs up, the nearer one: where it is, which way he faces it,
// where he stands at its foot, and where the surface is (tg). Null if he can't get to its foot from here.
function sideUp(me, spot, from) {
  const tg = baseOf(spot).geom(), cg = from?.geom();
  if (!tg || !cg || cg.y <= tg.y) return null;
  const face = me.x <= tg.x1 ? 1 : me.x >= tg.x2 ? -1 : me.x - tg.x1 < tg.x2 - me.x ? 1 : -1;
  const wall = face > 0 ? tg.x1 : tg.x2, foot = wall - face * (me.shapes.side.bw / 2) * me.s;
  return foot < cg.x1 || foot > cg.x2 ? null : { face, wall, foot, tg };
}

// Up the side of the spot's surface. False if he can't get to the foot of that side from here.
async function runUp(spot, g, from) {
  const me = g.me, s = me.s, target = baseOf(spot), side = sideUp(me, spot, from);
  if (!side) return false;
  const { face, wall, foot, tg } = side, cg = from.geom(), { bw, bh, leg } = me.shapes.side, half = (bw / 2) * s;
  await walkOn(from, foot, g, { stayTurned: true });
  setShape(me, 'side', 'side', face);
  me.rotAround = 'center';
  try {
    fx.burst(me.x, me.y, s, DUST, 6, 6, 0, 300);
    const off = wall - face * (bh / 2 + leg) * s;              // his middle, with his feet on the wall
    const onto = Math.max((target.geom() || tg).y + half, Math.min(cg.y - half, middle(me).y - 3 * s));
    await scoot(g, off, onto, -face * QUARTER, 200);           // a leap onto the wall
    await scoot(g, off, (target.geom() || tg).y + half, -face * QUARTER);   // up it
    const top = target.geom() || tg;
    await scoot(g, wall + face * half, top.y - (leg + bh / 2) * s, 0, 200);   // over the top
  } finally {
    me.rot = 0; me.rotAround = 'feet';
    Object.assign(me.pose, { legs: 'stand', stride: 0, armR: 'side' });
  }
  await wait(80, g);
  return true;
}

export default {
  label: 'Runs up walls',
  size: 'medium',
  goes(me, spot, from) { const end = spotPoint(me, spot); return !!end && end.y < me.y - 6 * me.s && !!sideUp(me, spot, from); },
  async travel(spot, g, from) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y - 6 * me.s && await runUp(spot, g, from)) {
      const pt = spotPoint(me, spot);
      if (pt) await walkOn(baseOf(spot), pt.x, g);
      return;
    }
    await leapTo(spot, g, from);
  },
};
