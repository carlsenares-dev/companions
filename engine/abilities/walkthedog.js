// Walk the dog (Yoyo with a friend): the yo-yo trick, with somebody at the other end of the string.
// It rolls over to a friend and drops its finger loop over their hand, and they go for a walk: Yoyo
// rolls ahead on its string like a dog on its leash, pulling, waits at the end, wiggling, until the
// friend has caught up, and comes round for the way back. Then the string winds in, and they both
// hop for joy. With nobody about (or not so soon again) it takes itself for a walk, its loop
// dragging behind it.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has
// (walking, a hand, a hop). walkies() is the walk itself, with both run tokens (Yoyo's first), for
// the gallery.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, lerp, easeInOut } from '../core.js';
import { cast, handPoint, pulse, setShape } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface, asOne } from './company.js';
import { stringProp, unwind, throwLoop, windIn, spinBy, upright, rewound, hubOf } from './yoyostring.js';

const AGAIN = 3 * 60000;         // on its own, a friend at most once in this long (ms), at normal activity
const NEAR = 160;                // how far it goes for a friend, its pixels
const LEASH = 19;                // how far ahead of the friend it rolls, and
const PULL = 4;                  // how much further when it pulls, its pixels
const WALK = [26, 60];           // how far they go, at least and at most

// Where its surface lets them walk to: x from, to.
function stretch(base) {
  const q = base.geom();
  return q && [q.x1, base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2];
}

// Yoyo rolls toward x(), at most `speed` of its pixels a second, until done(); each(dt) runs alongside.
async function rollAfter(g, base, x, done, speed = 40) {
  const me = g.me;
  let last = clockNow();
  while (!done()) {
    await tick(g);
    const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), q = base.geom();
    last = now;
    if (!q) return false;
    const step = clamp(x() - me.x, -speed * me.s * dt, speed * me.s * dt);
    me.x += step; me.y = q.y;
    spinBy(me, step);
  }
  return true;
}

export async function walkies(gY, gF) {
  const Y = gY.me, F = gF.me, s = Y.s;
  standHere(Y); standHere(F);
  if (!Y.anchor || !F.anchor) return;
  const at = beside(F, Math.sign(Y.x - F.x) || 1);
  if (!at) return;
  F.pose.eyes = Y.x < F.x ? 'left' : 'right';
  await travelTo(at, gY);
  if (!sameSurface(Y, F)) return;
  const base = baseOf(F.anchor), [lo, hi] = stretch(base);
  let side = Math.sign(Y.x - F.x) || 1, str = null;
  // Its loop goes over the friend's hand on its side.
  const hand = () => handPoint(F, side > 0 ? 'R' : 'L');
  const holds = on => { F.pose[side > 0 ? 'armR' : 'armL'] = on ? 'hold' : 'side'; };
  try {
    holds(true);
    await wait(300, gF);
    Y.moving = true;
    let from = null, k = 1;                                     // (the loop goes from hand to hand as they turn round)
    str = stringProp(Y, () => { const h = hand(); return from ? { x: lerp(from.x, h.x, k), y: lerp(from.y, h.y, k) } : h; });
    str.reach = 0;
    unwind(Y);
    await throwLoop(gY, str, 300);
    fx.heart((Y.x + F.x) / 2, Math.min(Y.y, F.y) - 18 * s, s);
    await wait(260, gY);
    // There and back: Yoyo ahead on its leash, the friend after it.
    const half = Math.max(F.shape.bw, Y.shape.bw) / 2 * s, room = d => (d > 0 ? hi - F.x : F.x - lo) - (LEASH + PULL) * s - half;
    let dir = room(side) >= WALK[0] * s || room(side) >= room(-side) ? side : -side;
    for (let leg = 0; leg < 2; leg++) {
      const far = clamp(room(dir), 0, WALK[1] * s), q = base.geom();
      if (!q || far < 6 * s) break;
      if (dir !== side) {                                       // it comes round to the other side, the loop with it
        from = hand(); k = 0;
        holds(false); side = dir; holds(true);
        await Promise.all([animate(420, gF, t => { k = easeInOut(t); }), rollAfter(gY, base, () => F.x + side * LEASH * s, () => k >= 1 && Math.abs(Y.x - F.x - side * LEASH * s) < 2, 70)]);
        from = null;
      }
      let there = false;
      const walk = travelTo({ ledge: base, dx: F.x + dir * far - q.x1, rest: 'stand' }, gF, 'walk').then(() => { there = true; });
      walk.catch(() => { there = true; });
      holds(true);
      if (!(await rollAfter(gY, base, () => F.x + dir * (LEASH + PULL * (0.5 + 0.5 * Math.sin(clockNow() / 260))) * s, () => there))) return;
      await walk;
      if (!F.anchor || baseOf(F.anchor) !== base) return;
      holds(true);
      F.pose.eyes = dir < 0 ? 'left' : 'right';
      // Waiting, all wiggly.
      const r = Y.rot, x = Y.x;
      await animate(520, gY, t => { Y.rot = r + 0.35 * Math.sin(t * Math.PI * 6); Y.x = x + 0.6 * s * Math.sin(t * Math.PI * 6); });
      dir = -dir;                                               // and back
    }
    // The string winds in, and they hop for joy.
    await Promise.all([windIn(gY, str, 260), animate(260, gY, t => { Y.jump = 4 * 3 * s * t * (1 - t); Y.rot += side * 0.2; })]);
    props.delete(str);
    holds(false);
    const q = base.geom();
    if (q) Y.anchor = { ledge: base, dx: Y.x - q.x1, rest: 'stand' };
    await upright(gY, side);
    Y.moving = false;
    for (const o of [Y, F]) { o.pose.eyes = 'closed'; fx.heart(o.x, hubOf(Y).y - 12 * s, s); }
    await Promise.all([happyHop(gY, 2), happyHop(gF, 2)]);
  } finally {
    if (str) props.delete(str);
    Object.assign(Y, { jump: 0, moving: false });
    rewound(Y);
    Y.pose.eyes = F.pose.eyes = 'center';
    F.pose.armL = F.pose.armR = 'side';
  }
}

// On its own: a stroll along what it stands on and back, the loop dragging over the ground behind it.
async function alone(g) {
  const me = g.me, s = me.s;
  standHere(me);
  const base = me.anchor && baseOf(me.anchor), ends = base && stretch(base);
  if (!ends) return;
  const [lo, hi] = ends, x0 = me.x, room = d => (d > 0 ? hi - x0 : x0 - lo) - 10 * s, dir = room(1) > room(-1) ? 1 : -1;
  const far = clamp(room(dir), 0, 34 * s);
  if (far < 8 * s) return;
  setShape(me, 'normal', 'front');
  let str = null, way = dir;
  try {
    me.moving = true;
    let trail = me.x - dir * 12 * s;                            // where the loop lies, pulled along
    str = stringProp(me, () => { const d = Math.sign(trail - me.x) || 1; trail = me.x + d * Math.min(Math.abs(trail - me.x), 17 * s); return { x: trail, y: me.y - s / 2 }; });
    str.reach = 0;
    unwind(me);
    await throwLoop(g, str, 240);
    for (const to of [x0 + dir * far, x0]) {
      way = Math.sign(to - me.x) || 1;
      if (!(await rollAfter(g, base, () => to, () => Math.abs(me.x - to) < 1, 26))) return;
      await wait(260, g);
    }
    await windIn(g, str);
    await upright(g, way);
    pulse(me, 'squash');
    await wait(200, g);
  } finally {
    if (str) props.delete(str);
    me.moving = false;
    rewound(me);
  }
}

export default {
  label: 'Walks the dog with a friend',
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (Show me), whenever there's one.
    const due = !me.idle || clockNow() - (me.walkiesAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && !g.together && cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (friend && hooks.playWith?.(me, [friend], asOne(([gY, gF]) => walkies(gY, gF)))) { me.walkiesAt = clockNow(); return; }
    await alone(g);
  },
};
