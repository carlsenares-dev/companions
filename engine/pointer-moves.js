// Where to look and go when a move follows the pointer or approaches a point.
import { clockNow } from './clock.js';
import { env, clamp, isCurrent, stoppable, Cancelled } from './core.js';
import { cast, heightOf, fits, restOnScreen, seatX, spotPoint, spotScale } from './companion.js';
import { surfaceBelow, planRoute, visibleOn, restsOnFloor, FLOOR } from './world.js';
import { hiddenOn } from './cover.js';
import { travelTo, hopStop, baseOf, stopHere } from './travel.js';
import { calm, clearOf, pointerForPlay } from './pointer.js';

// The pointer as it plays with it: where it is, kept on the screen; for a Show me with none here,
// where it was last seen, or a pretend one up beside it.
export function target(me, shown = false) {
  const p = pointerForPlay(shown) ?? (shown ? { x: me.x + (me.face || 1) * 30 * me.s, y: me.y - 24 * me.s } : null);
  if (!p) return null;
  return { x: clamp(p.x, 0, env.W), y: clamp(p.y, 0, env.H) };
}

// Half its width at its widest (front or side-on, whichever is wider), canvas pixels.
export const halfWidth = (me, s = me.s) => (Math.max(me.shapes.normal.bw, me.shapes.side.bw) / 2 + 1) * s;

// A spot on the surface under the point p, beside it on the side `from` is (its own x by default):
// right under it when the point is high enough above that surface for its head to stay clear of
// it, else beside it, clear of it (`under`: right under it whatever, for a point that isn't the
// pointer; `sameSide`: never on the other side of it than `from`; `reach`: beside it on that side in any
// case, with so many of its pixels of room to each side). Where another companion is (or is going), the other side if
// allowed, or a step further out. Null when there's no such spot (no room there, it doesn't show, or it's
// floor it may not stay on).
export function spotBeside(me, p, { from = me.x, under = false, reach = 0, sameSide = reach > 0 } = {}) {
  const s = me.s, below = surfaceBelow(p.x, p.y, undefined, undefined, l => fits(me, l)), l = below.ledge, g = below.g;
  const size = spotScale(me, { ledge: l }), half = Math.max(9 * s, reach * size), clear = clearOf(me, size), low = reach || (!under && p.y > g.y - heightOf(me, size) - clear);
  if (g.x2 - g.x1 < 2 * half) return null;
  const ends = restOnScreen(me, size, g.x1 + half, g.x2 - half, half, true), seat = seatX(me, g, size);
  const side = Math.sign(from - p.x) || 1, gap = Math.max(halfWidth(me, size), reach * size) + clear, step = 2 * Math.max(halfWidth(me), reach * size);
  const tries = low ? [side * gap, -side * gap, side * (gap + step), -side * (gap + step)] : [0, side * step, -side * step];
  for (const off of tries) {
    const x = seat ?? clamp(p.x + off, ...ends);
    if (sameSide && (x - p.x) * side < 0) continue;
    if (low && Math.abs(x - p.x) < gap) continue;     // the surface ends there: it would be under the pointer
    if (!visibleOn(l, x, g.y, s) || hiddenOn(me, l, x) || (l === FLOOR && !restsOnFloor(x - 9 * s, x + 9 * s)) || taken(me, x, g.y)) continue;
    return { ledge: l, dx: x - g.x1, rest: 'stand' };
  }
  return null;
}
// Another companion stands at x on that height, or is going there.
const taken = (me, x, y) => cast.some(o => o !== me && o.alpha > 0.5 && [o, o.dest && spotPoint(o, o.dest)]
  .some(q => q && Math.abs(q.y - y) < 2 * me.s && Math.abs(q.x - x) < 0.8 * (halfWidth(me) + halfWidth(o))));

// Off to where the pointer is, in a hurry: along its surface and by small hops (and, `far`, its
// own ways to anywhere), aiming again whenever the pointer moves on, until it's there (true). It
// stops where it is (false) when the person starts working with the pointer (not for a Show me),
// when the pointer goes, or when it can't get there its way. `until`: a time it gives up at. `at`: where the
// pointer is (null: it's over), `find`: its spot for a pointer there, `close`: how near that spot it's there.
export async function chase(g, { far = false, shown = false, until = Infinity, at = () => target(g.me, shown),
  find = p => spotBeside(g.me, p, { sameSide: true }), close = 3 } = {}) {
  const me = g.me;
  for (let tries = 0; tries < 8 && clockNow() < until; tries++) {
    const p = at(), spot = p && find(p);
    if (!spot || (!shown && !calm())) return false;
    const from = me.anchor ? baseOf(me.anchor) : null;
    const route = from && from.id !== spot.ledge.id ? planRoute(from, spot.ledge, env.S, 5, hopStop(me)) : [];
    const near = from && route && route.length <= 4;
    if (!near && !far) return false;                         // out of its reach
    // At a low pointer the whole approach stays on the side it started on, including
    // the ends of each hop. A small move of the pointer can close that path at any frame.
    const side = Math.sign(me.x - p.x) || 1;
    const clear = q => {
      const end = spotPoint(me, spot);
      if (!q || !end) return false;
      const s = Math.max(me.s, spotScale(me, spot)), room = clearOf(me, s);
      if (q.y <= Math.min(me.y - me.jump, end.y) - heightOf(me, s) - room) return true;
      const beside = x => side * (x - q.x) >= halfWidth(me, s) + room - 0.01;
      return beside(me.x) && beside(end.x) && (!near || route.every(h => beside(h.takeoff) && beside(h.land)));
    };
    if (!clear(p)) return false;
    if (from?.id === spot.ledge.id && Math.abs(spotPoint(me, spot).x - me.x) < close * me.s) return true;
    if (!near) { await travelTo(spot, g); continue; }        // its own way, far: never cut short in mid-air
    // On the way it looks now and then whether the pointer moved on (a little way along is fine).
    let checked = 0, moved = false;
    const stop = () => {
      if (!shown && !calm()) return true;
      const q = at();
      if (!clear(q)) return true;
      const now = clockNow();
      if (now - checked > 150) {
        checked = now;
        const next = find(q);
        moved = !next || next.ledge.id !== spot.ledge.id || Math.abs(next.dx - spot.dx) > 20 * me.s;
      }
      return moved;
    };
    me.hurry = true;
    try {
      await travelTo(spot, stoppable(g, stop), from.id === spot.ledge.id ? 'walk' : undefined);
    } catch (e) {
      if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
      await stopHere(g, [from, spot.ledge]);
    } finally { me.hurry = false; }
  }
  return false;
}

// Its eyes on the point: the way it is from its head (and, side-on, it faces that way).
export function eyesOn(me, p) {
  const dx = p.x - me.x, dy = p.y - (me.y - heightOf(me) * 0.6);
  me.pose.eyes = Math.abs(dx) > Math.abs(dy) * 0.8 ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
}
