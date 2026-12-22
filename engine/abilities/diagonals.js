// Straight diagonals and what they run into: the geometry of a screen saver (Corner:
// cornerdrift.js). A body moves at 45 degrees, as fast sideways as up or down, until one of its
// sides meets an edge: a side of the screen, the floor, a side of a window, or the home on the floor.
// There it turns that way round and goes on. Nothing is bent, aimed or snapped, so where it ends up
// is only a matter of where it started. Not an ability itself, and it changes nothing: no clock, no
// random numbers, no drawing.
//
// A body is { l, r, h }: how far it reaches left and right of its feet and up from them, in screen
// pixels. A heading is { x, y }, each 1 or -1 (y down). A distance is measured along one axis, so
// it's the same sideways and up or down.

import { env } from '../core.js';
import { windowList, occludersIn, openAir, home, floorY, FLOOR } from '../world.js';

const EPS = 0.01;
const HOME_ROWS = 18;              // how tall the home on the floor is, in its own pixels (castlePixels in props.js)

export const boxAt = (body, x, y) => ({ l: x - body.l, r: x + body.r, t: y - body.h, b: y });
const overlap = (q, b) => q.r > b.l + EPS && q.l < b.r - EPS && q.b > b.t + EPS && q.t < b.b - EPS;

// What there is to run into now: the sides of the screen with the floor (`walls`), and boxes
// (`solids`: the windows, and the home). `also` adds boxes. A side of the floor a host drew in from
// the screen's edge stops it too, but nothing shows there, so it's no edge to meet in a corner.
export function edges(also = []) {
  const f = FLOOR.geom(), there = home();
  const solids = windowList().filter(w => w.r > w.l && w.b > w.t);
  if (there) solids.push({ id: 'home', l: there.x, r: env.W * 2, t: floorY() - HOME_ROWS * there.scale, b: floorY() + env.H });
  const l = Math.max(0, f.x1), r = there ? env.W : Math.min(env.W, f.x2);
  return { walls: { l, r, t: 0, b: floorY(), seenL: l <= 1, seenR: r >= env.W - 1 }, solids: [...solids, ...also] };
}

// Those of `solids` the body is in front of at (x, y): it stands before a window behind its own, say.
// It passes in front of them until it's out of them.
export const inFrontOf = (solids, body, x, y) => new Set(solids.filter(q => overlap(q, boxAt(body, x, y))).map(q => q.id));

// Whether the body at (x, y) is off every edge, in front of nothing and in a world with open air.
export function free({ walls: w, solids }, body, x, y) {
  const b = boxAt(body, x, y);
  if (b.l < w.l - 1 || b.r > w.r + 1 || b.t < w.t - 1 || b.b > w.b + 1) return false;
  // (Only whether there's open air at all: air: false in world.js. The windows are looked at here.)
  const mid = { l: x, r: x, t: (b.t + b.b) / 2, b: (b.t + b.b) / 2 };
  return !solids.some(q => overlap(q, b)) && (!!home() || openAir(mid, { skip: new Set(occludersIn(mid).map(q => q.id)) }));
}

// The next edge the body meets from (x, y) on the way `to`: { d, axis, wall }, d its distance, axis
// the way it turns round ('x', 'y', or 'xy' for the outer corner of a window met point to point) and
// wall which edge ({ side: 'l' | 'r' | 't' | 'b' } of the screen, or { q, side } of a solid).
function meets({ walls, solids }, body, x, y, to, before) {
  let best = { d: to.x > 0 ? walls.r - body.r - x : x - body.l - walls.l, axis: 'x', wall: { side: to.x > 0 ? 'r' : 'l' } };
  const dy = to.y > 0 ? walls.b - y : y - body.h - walls.t;
  if (dy < best.d) best = { d: dy, axis: 'y', wall: { side: to.y > 0 ? 'b' : 't' } };
  for (const q of solids) {
    if (before.has(q.id)) continue;
    const l = q.l - body.r, r = q.r + body.l, t = q.t, b = q.b + body.h;       // where its feet would be inside q
    const inX = to.x > 0 ? l - x : x - r, inY = to.y > 0 ? t - y : y - b;
    const outX = to.x > 0 ? r - x : x - l, outY = to.y > 0 ? b - y : y - t;
    const d = Math.max(inX, inY);
    if (d < -EPS || d >= Math.min(outX, outY) - EPS || d >= best.d) continue;
    best = Math.abs(inX - inY) < 0.5 ? { d, axis: 'xy', wall: { q, side: null } }
      : inX > inY ? { d, axis: 'x', wall: { q, side: to.x > 0 ? 'l' : 'r' } } : { d, axis: 'y', wall: { q, side: to.y > 0 ? 't' : 'b' } };
  }
  return { ...best, d: Math.max(0, best.d) };
}

const round = (to, axis) => ({ x: axis === 'y' ? to.x : -to.x, y: axis === 'x' ? to.y : -to.y });

// Whether two edges (one met sideways, the other up or down) really make a corner around the body:
// both are there to see, and each reaches as far as the point where they'd cross.
function makeCorner(walls, side, flat) {
  if (!side.q && !(side.side === 'l' ? walls.seenL : walls.seenR)) return false;
  const x = side.q ? side.q[side.side] : walls[side.side], y = flat.q ? flat.q[flat.side] : walls[flat.side];
  const reachesY = !side.q || (y >= side.q.t - 1 && y <= side.q.b + 1), reachesX = !flat.q || (x >= flat.q.l - 1 && x <= flat.q.r + 1);
  return reachesX && reachesY;
}

// The next time it touches something from (x, y) on the way `to`: { d, axis, wall, x, y, to (the way
// it goes on) }, and how close to a corner that is: `miss`, how far the body still is from the second
// edge of a corner as it touches the first (Infinity where there's no corner), and `corner`, which
// one, as its own corner ('tl', 'tr', 'bl', 'br'). `before`: what it's still in front of (see inFrontOf).
export function nextTouch(space, body, x, y, to, before = new Set()) {
  const a = meets(space, body, x, y, to, before), px = x + to.x * a.d, py = y + to.y * a.d, on = round(to, a.axis);
  const touch = { ...a, x: px, y: py, to: on, miss: Infinity, corner: null };
  if (a.axis === 'xy') return touch;
  // Right after one edge the other: the closer together, the nearer to the corner.
  const b = meets(space, body, px, py, on, before);
  if (b.axis !== a.axis && b.axis !== 'xy') {
    const [side, flat] = a.axis === 'x' ? [a.wall, b.wall] : [b.wall, a.wall];
    if (makeCorner(space.walls, side, flat)) { touch.miss = b.d; touch.corner = (to.y > 0 ? 'b' : 't') + (to.x > 0 ? 'r' : 'l'); }
  }
  return touch;
}

// Its way on from (x, y), one stretch after the other, until it has come `far` (screen pixels along one
// axis): each stretch goes to each(stretch), { x, y, to, touch, at (how far it had come before) },
// which ends the way by returning something (that's what comes back; else null). What it starts in
// front of stops being passable once it's out of it.
export function follow(space, body, x, y, to, far, each) {
  let before = inFrontOf(space.solids, body, x, y);
  for (let at = 0, n = 0; at < far && n < 400; n++) {
    const touch = nextTouch(space, body, x, y, to, before), done = each({ x, y, to, touch, at });
    if (done) return done;
    at += touch.d;
    ({ x, y, to } = touch);
    if (before.size) before = stillInFront(before, space.solids, body, x, y);
  }
  return null;
}
export const stillInFront = (before, solids, body, x, y) => (before.size ? new Set([...inFrontOf(solids, body, x, y)].filter(id => before.has(id))) : before);

// Straight diagonals through empty air from a to b, turning where nothing is, for a short way: a
// peak in between, or, steeper than 45 degrees, a zigzag that ends coming down onto b from `over`
// above it. The points where it turns, b the last.
export function zigzag(a, b, over) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.abs(dx), s = Math.sign(dx) || 1;
  if (d >= Math.abs(dy) && d > 0) {                                   // up, and down again
    const up = (d - dy) / 2;
    return up < 0.5 ? [b] : [{ x: a.x + s * up, y: a.y - up }, b];
  }
  if (d < 0.5 && Math.abs(dy) < 0.5) {                                 // on the spot: a little diamond
    return [{ x: a.x + over, y: a.y - over }, { x: a.x, y: a.y - 2 * over }, { x: a.x - over, y: a.y - over }, b];
  }
  if (dy < 0) {                                                        // higher up: over to there and back, and down onto it
    const p = (d - dy) / 2;
    return [{ x: a.x + s * p, y: a.y - p }, { x: b.x - s * over, y: b.y - over }, b];
  }
  const p = (d + dy) / 2;                                              // lower: up off its spot first
  return [{ x: a.x + s * over, y: a.y - over }, { x: a.x + s * (over + p), y: a.y - over + p }, b];
}
