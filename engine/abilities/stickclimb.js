// Sticking and peeling its way up a wall, a sticky note's climb (Memo): it totters to the foot of a
// side of the window it's going onto, its edge against it, and goes up it like an inchworm. Its
// bottom peels off and rolls up while its top stays stuck, then its top unrolls a little higher
// and sticks there, and again, all the way up; at the top it hops over onto the window's top edge.
// It holds on to its wall, so a window dragged about takes it along; if the window goes or the
// wall is covered, it lets go and flutters down.
//
// It only climbs a real window side that shows, rising from what it stands on (climb.js's walls:
// wallUp in climb.js). Going down, or with no wall to climb, it goes another way: down it flutters
// (paperfall.js), far it flies as a paper plane (foldplane.js), or else the general way up, or a hop.

import { clockNow } from '../clock.js';
import { tick, wait, clamp } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { travelTo, walkOn, hopTo, baseOf, fallDown, upInstead } from '../travel.js';
import { surfaceBelow, showsAt } from '../world.js';
import { can } from '../catalog.js';
import { ability } from '../abilities.js';
import * as fx from '../particles.js';
import { wallUp, boxOf } from './climb.js';
import { paperDust } from './paperfall.js';

const STEP = 42;                     // ms per look, peeling up or sticking higher
const STUCK = 28;                    // ms it stays stuck between the two
const PEEL = [['roll1', 1], ['roll2', 2]];   // its looks peeling its bottom up, and how many of its top rows each leaves empty
const RISE = 2;                      // so each step takes it this many of its pixels higher

// Another way there when there's no wall to climb (or it's not going up).
async function otherwise(spot, g, from) {
  const me = g.me, end = spotPoint(me, spot);
  if (!end) return;
  const down = end.y > me.y + 26 * me.s, way = down && can(me, 'paperfall') ? 'paperfall' : can(me, 'foldplane') ? 'foldplane' : null;
  if (way && ability(way)?.travel) await ability(way).travel(spot, g, from);
  else if (end.y < me.y - 12 * me.s) await upInstead(spot, g, from);
  else await hopTo(() => spotPoint(me, spot), g);
}

// Up the wall, stuck to it, step by step. False if it lost its hold on the way.
async function climbUp({ face, target }, g, from) {
  const me = g.me, p = me.pose, s = me.s, H = me.shapes.normal.bh, half = (me.shapes.normal.bw / 2) * s;
  // Where its wall is now ({ x, t, b }: the window's side, top and bottom), or null once the window
  // is gone or the wall is covered beside it.
  const wall = () => {
    const box = boxOf(target);
    if (!box) return null;
    const x = face > 0 ? box.l : box.r;
    return showsAt(target, x + face, clamp(me.y - (H / 2) * s, box.t + 1, box.b - 1)) ? { x, t: box.t, b: box.b } : null;
  };
  let at = wall();
  if (!at) return false;
  await walkOn(from, at.x - face * half, g);                   // to its foot, its edge against the wall
  setShape(me, 'normal', 'front');
  p.eyes = 'up';
  await wait(200, g);
  if (!(at = wall())) return false;
  let feet = me.y - at.t;                                      // how far below the window's top its bottom is
  // Stays stuck as `look` for ms, its bottom `up` rows above `feet`, moving with its wall.
  const hold = async (look, up, ms) => {
    p.variant = look;
    for (const end = clockNow() + ms; clockNow() < end;) {
      if (!(at = wall())) return false;
      me.x = at.x - face * half; me.y = at.t + feet - up * s;
      await tick(g);
    }
    return true;
  };
  const stick = () => fx.burst(at.x - face * s, me.y - (H - 1) * s, s, paperDust(me), 2, 2, 0, 200);
  me.anchor = null; me.moving = true;
  try {
    while (feet > 2 * s) {
      // Its bottom peels off and rolls up, its top stuck...
      for (const [look, up] of PEEL) if (!(await hold(look, up, STEP))) return false;
      if (!(await hold('roll2', RISE, STUCK))) return false;
      // ...and its top unrolls a little higher and sticks there.
      feet -= RISE * s;
      if (!(await hold('roll1', 0, STEP)) || !(await hold(null, 0, STEP))) return false;
      stick();
      if (!(await hold(null, 0, STUCK))) return false;
    }
  } finally { p.variant = null; }
  return true;
}

export default {
  label: 'Sticky climb',
  size: 'medium',
  withoutWall: 'foldplane',
  goes(me, spot, from) {
    const end = spotPoint(me, spot), start = from?.geom() ? from : surfaceBelow(me.x, me.y - 1).ledge, target = baseOf(spot);
    return !!end && end.y < me.y - 6 * me.s && wallUp(me, start, target)?.top.id === target.id;
  },
  async travel(spot, g, from) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    me.sticks = (me.sticks || 0) + 1;
    try {
      const start = from?.geom() ? from : surfaceBelow(me.x, me.y - 1).ledge, target = baseOf(spot);
      const wall = me.sticks <= 2 && end.y < me.y - 6 * me.s && wallUp(me, start, target);
      if (!wall) { await otherwise(spot, g, start); return; }
      if (!(await climbUp(wall, g, start))) {
        await fallDown(g);                                     // it lost its hold: down it flutters
        if (spotPoint(me, spot)) await travelTo(spot, g);
        return;
      }
      // Over the top: a hop onto the window's top edge, just inside it.
      const over = () => { const q = wall.top.geom(); return q && { x: clamp(me.x + wall.face * 10 * me.s, q.x1 + 6 * me.s, q.x2 - 6 * me.s), y: q.y }; };
      me.pose.eyes = wall.face > 0 ? 'right' : 'left';
      if (!(await hopTo(over, g))) { await fallDown(g); return; }
      const q = wall.top.geom();
      if (!q) { await fallDown(g); return; }
      if (wall.top.id === target.id) { await walkOn(wall.top, spotPoint(me, spot)?.x ?? me.x, g); return; }
      me.anchor = { ledge: wall.top, dx: me.x - q.x1, rest: 'stand' };
      if (spotPoint(me, spot)) await travelTo(spot, g);           // on into the window from there
    } finally {
      me.sticks--;
      me.pose.variant = null;
    }
  },
};
