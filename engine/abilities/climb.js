// Climbing, like a spider. Going up, it walks to the foot of a side of the window it's going
// onto and climbs that side, its belly to the wall and its legs scuttling, comes over the top edge
// and goes on from there if it's going somewhere inside the window (a bar, a line of text). Going
// down (or across), it walks to the end of what it's on, tips over head first and lets itself down
// on a thread of silk; then it finds its way from there.
//
// It only climbs a real wall that shows: a side of a window that rises from the surface it stands
// on up to the window's top, on screen and with no other window in front of it (a surface of no
// window, like the gallery's blocks, stands on the floor: its ends are its walls). It holds on to
// its wall, so a window dragged about takes it along; if the window closes or another one covers
// the wall, it lets go and drops. Its thread hangs from an end of its surface that shows, and snaps
// if that end moves away. With no wall to climb (or no end to let itself down from) it goes
// another way: `how.otherwise`, or else the general way up, or a hop.
//
// While it climbs it turns around its middle (me.rotAround 'center'), so its splayed legs keep
// reaching for the wall the way they reach for the ground.
//
// Other climbers use the same climb (its travel) with `how` they climb: { speed, drop } (their
// pixels a second up and over, and paying out the thread), `silk` (the thread's color), `shade` (a
// darker strand along it, so the thread shows on light windows too), `otherwise(spot, g, from)`
// (their way when there's nothing to climb) and onFrame(where, ledge), called every frame with
// where it is, 'wall' (on a wall or edge) or 'thread', and the surface that wall or thread belongs to.

import { clockNow } from '../clock.js';
import { env, tick, wait, lerp, clamp, easeInOut } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { linePx } from '../pixels.js';
import * as fx from '../particles.js';
import { surfaceBelow, windowList, visibleOn, showsAt, discoverLedges, floorY, FLOOR } from '../world.js';
import { travelTo, walkOn, baseOf, fallDown, groundFor, upInstead } from '../travel.js';

const SILK = '#E2E2E2';
const SPEED = 14;                  // companion pixels a second, a little faster than walking
const QUARTER = Math.PI / 2;

const middle = me => ({ x: me.x, y: me.y - (me.shape.leg + me.shape.bh / 2) * me.s });
const middleTo = (me, x, y) => { me.x = x; me.y = y + (me.shape.leg + me.shape.bh / 2) * me.s; };

// Moves its middle in a straight line to (x, y), turning to rot on the way, legs scuttling.
// hold() is where what it holds on to is now (its wall, the edge its thread hangs from), or null
// once that's gone: it moves along with it, or lets go there (false).
async function crawl(g, x, y, rot, onFrame, speed = SPEED, hold = null) {
  const me = g.me, from = middle(me), r0 = me.rot, dist = Math.hypot(x - from.x, y - from.y), stride = me.pose.stride || 0;
  const at0 = hold?.(), ms = Math.max(260, (dist / (speed * me.s)) * 1000), t0 = clockNow();
  if (hold && !at0) return false;
  me.pose.legs = 'walk';
  for (;;) {                                          // (as animate() does, holding on)
    await tick(g);
    const t = Math.min(1, (clockNow() - t0) / (ms * (g.tempo ?? 1))), at = hold?.();
    if (hold && !at) return false;
    middleTo(me, lerp(from.x, x, t) + (at ? at.x - at0.x : 0), lerp(from.y, y, t) + (at ? at.y - at0.y : 0));
    me.rot = lerp(r0, rot, easeInOut(t));
    me.pose.stride = stride + (dist * t) / (1.6 * me.s);
    onFrame?.();
    if (t >= 1) return true;
  }
}

// Staying where it is for ms, still holding on (false if it lost its hold).
async function stay(g, ms, onFrame, hold) {
  const end = clockNow() + ms * (g.tempo ?? 1);
  while (clockNow() < end) {
    await tick(g);
    if (!hold()) return false;
    onFrame();
  }
  return true;
}

// How far its tail can reach out behind it seen from the side, in its pixels (0 without one): on a wall that hangs under it.
export function tailBehind({ design: { body: { side } } }) {
  const tail = side?.tail, half = tail && tail.art[0].length / 2;
  return tail ? Math.max(0, Math.hypot(tail.art.length - half, half) - tail.at[0]) : 0;
}

// Standing again, upright, where it is.
function upright(me) { me.rot = 0; me.rotAround = 'feet'; me.pose.legs = 'stand'; me.pose.stride = 0; }

// Turned side-on to face `face`, all the way round (a turn takes a moment), before it climbs.
async function turnTo(g, face) {
  const me = g.me;
  setShape(me, 'side', 'side', face);
  await wait(140, g);
  for (let i = 0; i < 30 && (me.face !== face || me.view !== 'side'); i++) await tick(g);
}

// The window a surface belongs to, as a box { l, t, r, b }. A surface of no window (a block like
// the gallery's) stands on the floor. Null for one whose owner isn't a window (a desktop icon).
export function boxOf(ledge) {
  if (ledge.ownerId != null) return windowList().find(w => w.id === ledge.ownerId && w.walkable !== false) || null;
  const q = ledge.geom();
  return q && { l: q.x1, r: q.x2, t: q.y, b: floorY() };
}

// The surface along a window's top where it comes over at x: the target, or the window's top edge.
function topOf(target, box, x) {
  const along = l => { const q = l.geom(); return q && Math.abs(q.y - box.t) <= 2 && x >= q.x1 && x <= q.x2; };
  if (along(target)) return target;
  return target.ownerId == null ? null : discoverLedges().find(l => l.ownerId === target.ownerId && l.kind === 'edge' && along(l)) || null;
}

// The wall it can climb from the surface it's on up onto the target's window: a side of that
// window (the nearer first) that rises from this surface to the window's top and shows all the way
// up, with its foot on this surface and room to come over the top. Null if there's none. (Other
// ways up a wall use it too: the sticky note's, stickclimb.js.)
export function wallUp(me, from, target) {
  const s = me.s, cg = from.geom(), box = boxOf(target), half = (me.shapes.side.bw / 2) * s;
  if (!cg || !box || cg.y <= box.t || box.b < cg.y - 2) return null;     // (its window must reach down to here)
  const near = me.x <= box.l ? 1 : me.x >= box.r ? -1 : me.x - box.l < box.r - me.x ? 1 : -1;
  for (const face of [near, -near]) {
    const x = face > 0 ? box.l : box.r, foot = x - face * half, over = x + face * half;
    if (foot < cg.x1 || foot > cg.x2 || !visibleOn(from, foot, cg.y, s, undefined, { side: face > 0 ? 'R' : 'L', x })) continue;
    let shows = showsAt(target, x + face, box.t + 1);
    for (let y = Math.min(box.b, cg.y) - 1; shows && y > box.t; y -= 4) shows = showsAt(target, x + face, y);
    const top = shows && topOf(target, box, over);
    if (top && visibleOn(top, over, top.geom().y, s)) return { face, target, top };
  }
  return null;
}

// Up its wall and over the top onto the window's top edge. False if it lost its hold on the way.
async function climbUp({ face, target, top }, g, from, how = {}) {
  const me = g.me, s = me.s, cg = from.geom(), { bw, bh, leg } = me.shapes.side, half = (bw / 2) * s;
  // Where its wall is now ({ x, y }: the window's side and top), or null once the window is gone or
  // the wall is covered where it climbs.
  const wall = () => {
    const box = boxOf(target);
    if (!box) return null;
    const x = face > 0 ? box.l : box.r;
    return showsAt(target, x + face, clamp(middle(me).y, box.t + 1, box.b - 1)) ? { x, y: box.t } : null;
  };
  let at = wall();
  if (!at) return false;
  await walkOn(from, at.x - face * half, g, { stayTurned: true });     // to its foot, facing the wall
  await turnTo(g, face);
  me.rotAround = 'center';
  const onWall = () => how.onFrame?.('wall', top), speed = how.speed ?? SPEED;
  const off = x => x - face * (bh / 2 + leg) * s;                     // its middle, with its feet on the wall
  if (!(at = wall())) return false;
  const low = cg.y - half, above = Math.max(low - tailBehind(me) * s, Math.min(low, at.y + half));     // (its tail clear of the ground)
  if (!(await crawl(g, off(at.x), above, -face * QUARTER, onWall, speed, wall))) return false;         // up onto the wall
  if (!(at = wall()) || !(await crawl(g, off(at.x), at.y + half, -face * QUARTER, onWall, speed, wall))) return false;  // up it
  if (!(at = wall()) || !(await crawl(g, at.x + face * half, at.y - (leg + bh / 2) * s, 0, onWall, speed, wall))) return false;   // over the top
  upright(me);
  return true;
}

// The end of the surface it's on to let itself down from: the one toward the spot (the nearer one
// if the spot is right below), else the other, if it shows, with room to stand by it and to hang
// beside it on screen. Null on the floor (there's no down from there).
function edgeDown(me, from, end) {
  const s = me.s, cg = from.geom(), { bw, bh } = me.shapes.side, half = (bw / 2) * s;
  if (!cg || from === FLOOR) return null;
  const near = end.x > cg.x2 ? 1 : end.x < cg.x1 ? -1 : me.x - cg.x1 > cg.x2 - me.x ? 1 : -1;
  for (const face of [near, -near]) {
    const x = face > 0 ? cg.x2 : cg.x1, out = x + face * (bh + 1) * s;
    if (out >= 0 && out <= env.W && showsAt(from, x - face, cg.y + 1) && visibleOn(from, x - face * half, cg.y, s)) return { face };
  }
  return null;
}

// Down from the end of its surface on a thread, onto whatever is below. Returns that surface, or
// null if it lost its hold on the way (the end it hangs from moved, went away or was covered).
async function letDown({ face }, spot, g, from, how = {}) {
  const me = g.me, s = me.s, tg = baseOf(spot).geom();
  const { bw, bh, leg } = me.shapes.side, half = (bw / 2) * s;
  // Where the end it hangs from is now, or null once it's gone or covered.
  const edge = () => {
    const q = from.geom(), x = q && (face > 0 ? q.x2 : q.x1);
    return q && showsAt(from, x - face, q.y + 1) ? { x, y: q.y } : null;
  };
  let at = edge();
  if (!at) return null;
  await walkOn(from, at.x - face * half, g, { stayTurned: true });
  await turnTo(g, face);
  me.rotAround = 'center';
  const speed = how.speed ?? SPEED, silk = how.silk ?? SILK;
  const overEdge = () => how.onFrame?.('wall', from);
  if (!(at = edge()) || !(await crawl(g, at.x + face * (bh / 2 + 1) * s, at.y + half, face * QUARTER, overEdge, speed, edge))) return null;   // over the edge, head first
  // It drifts toward the spot's surface if that's below it, else drops straight down.
  const anchor = edge();
  if (!anchor) return null;
  const hang = anchor.x + face * (bh / 2 + 1) * s;
  const drift = tg && tg.y > anchor.y ? clamp(hang, tg.x1 + 6 * s, tg.x2 - 6 * s) : hang;
  let below = groundFor(me, drift, anchor.y + 2);
  const x = below.ledge.id === baseOf(spot).id ? drift : hang;
  if (x !== drift) below = groundFor(me, hang, anchor.y + 2);
  // The thread runs from the edge to its back end; it goes down as the thread pays out. It holds
  // only while the edge stays put.
  const held = () => { const a = edge(); return a && Math.abs(a.x - anchor.x) < 1 && Math.abs(a.y - anchor.y) < 1 ? anchor : null; };
  const u = Math.max(1, Math.round(s / 2));
  const thread = () => {
    const m = middle(me), dx = Math.round((m.x - anchor.x) / u), dy = Math.round((m.y - half - anchor.y) / u);
    fx.emit({ kind: 'sprite', art: linePx(0, 0, dx, dy, silk), x: anchor.x, y: anchor.y, life: 16, scale: u });
    if (how.shade) {          // its darker strand one thread pixel beside it, across the thread (drawn under it: newest first)
      const flat = Math.abs(dx) > Math.abs(dy);
      fx.emit({ kind: 'sprite', art: linePx(0, 0, dx, dy, how.shade), x: anchor.x + (flat ? 0 : face * u), y: anchor.y + (flat ? u : 0), life: 16, scale: u });
    }
    how.onFrame?.('thread', from);
  };
  const land = below.g.y;
  const ok = (await crawl(g, x, land - half, face * QUARTER, thread, how.drop ?? speed, held))
    && (await stay(g, 120, thread, held))
    && (await crawl(g, x, land - (leg + bh / 2) * s, 0, thread, speed, held));          // flips onto its feet
  fx.burst(anchor.x, anchor.y, s, [silk, '#FFFFFF'], 4, 3, 20, 260);  // the thread lets go (or snaps)
  upright(me);
  return ok ? below.ledge : null;
}

export default {
  label: 'Climbs walls',
  size: 'big',
  // Up a wall straight onto the spot's surface, or down (or across) a thread.
  goes(me, spot, from) {
    const end = spotPoint(me, spot), start = from?.geom() ? from : surfaceBelow(me.x, me.y - 1).ledge, target = baseOf(spot);
    if (!end) return false;
    return end.y < me.y - 6 * me.s ? wallUp(me, start, target)?.top.id === target.id : !!edgeDown(me, start, end);
  },
  async travel(spot, g, from, how = {}) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    me.climbs = (me.climbs || 0) + 1;
    try {
      const start = from?.geom() ? from : surfaceBelow(me.x, me.y - 1).ledge, target = baseOf(spot);
      // Up a wall; down (or across) a thread. With neither (or after a few tries), another way.
      const up = end.y < me.y - 6 * me.s, tries = me.climbs <= 3;
      const wall = tries && up && wallUp(me, start, target), edge = tries && !up && edgeDown(me, start, end);
      if ((!wall && !edge) || (how.otherwise && how.quiet?.())) { await (how.otherwise || upInstead)(spot, g, start); return; }
      const on = wall ? ((await climbUp(wall, g, start, how)) ? wall.top : null) : await letDown(edge, spot, g, start, how);
      upright(me);
      const q = on?.geom();
      if (!q) await fallDown(g);                                       // it lost its hold: down it drops
      else if (on.id === target.id) { await walkOn(on, spotPoint(me, spot)?.x ?? me.x, g); return; }
      else me.anchor = { ledge: on, dx: me.x - q.x1, rest: 'stand' };
      // Somewhere else: from there it finds its way (on into the window, or climbing up, most likely).
      if (spotPoint(me, spot)) await travelTo(spot, g);
    } finally {
      me.climbs--;
      upright(me);
    }
  },
};
