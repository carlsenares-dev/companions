// Up and down the sides of windows as if they were the trunk of the world tree: up it runs, belly to
// the wall, and over the top; down it comes the same way head first, the way only a squirrel can.
// Where there's no wall to run on it leaps: stretched out flat, tail streaming, and on the way down
// with its tail fluffed up behind it to slow the fall.
//
// "travel" and "hop" in its moves. The way up is climb.js's (only a real window side that shows). It
// needs a side view with a "tail" that stands up at rest, and the side look "leap".

import { env, wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { travelTo, walkOn, baseOf, arrive, fallDown } from '../travel.js';
import { surfaceBelow, showsAt, FLOOR } from '../world.js';
import * as fx from '../particles.js';
import climb, { boxOf, wallUp } from './climb.js';
import { lookAs, asDrawn } from './insultscroll.js';
import { STREAM } from './scurry.js';

const SPEED = 34;                    // up a wall, its pixels a second
const DOWN = 44;                     // ... and down one
const QUARTER = Math.PI / 2;
const DUST = ['#E9E2D8', '#D8CFC2'];

const legs = (me, dist) => { Object.assign(me.pose, { legs: 'walk', stride: dist / (1.6 * me.s), tail: STREAM + 0.1 * Math.sin(dist / (1.6 * me.s)) }); };

// One leap to target() (read live), `over` of its pixels above the higher end: stretched out along
// the way it flies, its nose up as it rises and down as it falls.
export async function leapTo(g, target, { over = 6, ms = 420, toScale = g.me.s } = {}) {
  const me = g.me, p = me.pose, x0 = me.x, y0 = me.y, s0 = me.s;
  let end = target();
  if (!end) return false;
  const dir = Math.sign(end.x - x0) || me.face || 1, drop = end.y - y0;
  // A crouch, rump up, tail twitching...
  asDrawn(me, dir);
  pulse(me, 'sideSquash');
  await animate(150, g, t => { p.tail = -0.3 * Math.sin(t * Math.PI * 2); });
  // ...and off.
  lookAs(me, 'leap', dir);
  me.rotAround = 'center';
  const height = over * s0 + Math.max(0, -drop) * 0.12;
  try {
    await animate(ms, g, t => {
      end = target() || end;
      me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
      me.jump = 4 * height * t * (1 - t);
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
      const vy = end.y - y0 - 4 * height * (1 - 2 * t), level = Math.min(1, t / 0.15, (1 - t) / 0.12);   // level on the ground
      me.rot = dir * clamp(Math.atan2(vy, Math.abs(end.x - x0) + 8 * s0), -0.6, 0.5) * level;
      p.tail = lerp(STREAM - 0.35, -0.5, clamp(drop / (30 * s0), 0, 1) * easeInOut(t));   // falling far, it lifts to brake
    });
  } finally { me.rot = 0; me.rotAround = 'feet'; me.jump = 0; p.tail = 0; }
  me.x = end.x; me.y = end.y;
  asDrawn(me, dir);
  pulse(me, 'sideSquash');
  if (Math.abs(drop) > 10 * s0 || height > 9 * s0) fx.burst(me.x, me.y, me.s, DUST, 5, 5, 0, 300);
  await wait(100, g);
  setShape(me, 'normal', 'front');
  return true;
}

// Across, or where there's no wall: a leap.
async function leap(spot, g) {
  const me = g.me, end = spotPoint(me, spot);
  if (!end) return;
  const dist = Math.hypot(end.x - me.x, end.y - me.y) / me.s;
  await leapTo(g, () => spotPoint(me, spot), { over: clamp(dist * 0.2, 6, 20), ms: clamp(dist * 11, 420, 1300), toScale: spotScale(me, spot) });
}

// The side of the window it stands on to run down: { face } (1 right, -1 left; the one toward the
// spot first), or null: it's on the floor, or on something inside a window, or that side is covered.
function wallDown(me, from, end) {
  const q = from.geom(), box = from !== FLOOR && q && boxOf(from);
  if (!box || Math.abs(q.y - box.t) > 3) return null;
  const s = me.s, tall = (me.shapes.side.bh + me.shapes.side.leg) * s;
  const near = end.x > q.x2 ? 1 : end.x < q.x1 ? -1 : end.x - q.x1 > q.x2 - end.x ? 1 : -1;
  for (const face of [near, -near]) {
    const x = face > 0 ? box.r : box.l;
    if (Math.abs(x - (face > 0 ? q.x2 : q.x1)) > 3 || x + face * tall < 0 || x + face * tall > env.W) continue;
    const foot = Math.min(box.b, surfaceBelow(x + face * tall / 2, q.y + 2).g.y);
    if (foot - q.y < me.shapes.side.bw * s) continue;
    let shows = true;
    for (let y = q.y + 1; shows && y < foot; y += 4) shows = showsAt(from, x - face, y);
    if (shows) return { face };
  }
  return null;
}

// Over the edge and down the wall, head first. Returns the surface it lands on, or null if the wall
// went away.
async function runDown({ face }, g, from) {
  const me = g.me, s = me.s, { bw, bh, leg } = me.shapes.side, half = (bw / 2) * s, off = (bh / 2 + leg) * s;
  const wall = () => { const q = from.geom(), box = q && boxOf(from); return box && { x: face > 0 ? box.r : box.l, y: q.y, b: box.b }; };
  let at = wall();
  if (!at || !(await walkOn(from, at.x - face * half, g, { stayTurned: true }))) return null;
  asDrawn(me, face);
  // Its middle in a straight line to to(wall), turning to rot on the way.
  let run = 0;
  const middle = () => ({ x: me.x, y: me.y - off });
  const go = async (to, rot, speed) => {
    const a = middle(), w0 = wall(), r0 = me.rot;
    if (!w0) return false;
    const b0 = to(w0), dist = Math.hypot(b0.x - a.x, b0.y - a.y), run0 = run;
    let held = true;
    await animate(Math.max(110, (dist / (speed * s)) * 1000), g, t => {
      const w = wall();
      if (!w) { held = false; return; }
      const b = to(w);
      me.x = lerp(a.x + w.x - w0.x, b.x, t); me.y = lerp(a.y + w.y - w0.y, b.y, t) + off;
      me.rot = lerp(r0, rot, easeInOut(t));
      run = run0 + dist * t;
      legs(me, run);
    });
    return held;
  };
  me.rotAround = 'center';
  try {
    if (!(await go(w => ({ x: w.x + face * off, y: w.y + half * 0.6 }), face * QUARTER, DOWN * 0.7))) return null;
    at = wall();
    if (!at) return null;
    const below = surfaceBelow(at.x + face * off, at.y + 2), land = below.g.y, foot = Math.min(at.b, land);
    if (!(await go(w => ({ x: w.x + face * off, y: Math.min(w.b, foot) - half }), face * QUARTER, DOWN))) return null;
    if (land - foot > 3) {                                         // the wall ends up in the air: it lets go
      const y0 = me.y, r0 = me.rot, h = land - y0;
      await animate(clamp(Math.sqrt(Math.max(1, h) / (150 * s)) * 1000, 120, 700), g, t => { me.y = y0 + h * t * t; me.rot = r0 * (1 - t); });
    } else if (!(await go(w => ({ x: w.x + face * (off + half * 0.5), y: land - off }), 0, DOWN))) return null;
    me.y = land;
    return below.ledge;
  } finally {
    me.rot = 0; me.rotAround = 'feet';
    Object.assign(me.pose, { legs: 'stand', stride: 0, tail: 0 });
  }
}

export default {
  label: 'Runs up and down the sides of windows',

  // A small jump: a leap when it goes somewhere, a hop on the spot facing you.
  async hop(target, g, toScale) {
    const me = g.me, end = target();
    if (!end) return false;
    const dist = Math.hypot(end.x - me.x, end.y - me.y) / me.s;
    if (Math.abs(end.x - me.x) > 3 * me.s) return leapTo(g, target, { over: clamp(dist * 0.25, 3, 10), ms: clamp(dist * 14, 300, 620), toScale });
    pulse(me, 'squash');
    await wait(80, g);
    const x0 = me.x, y0 = me.y;
    setShape(me, 'stretch');
    await animate(260, g, t => {
      const to = target() || end;
      me.x = lerp(x0, to.x, t); me.y = lerp(y0, to.y, t); me.jump = 4 * 3.5 * me.s * t * (1 - t);
      if (t > 0.5) setShape(me, 'normal');
    });
    me.jump = 0; me.s = toScale ?? me.s;
    pulse(me, 'squash');
    await wait(80, g);
    return true;
  },

  async travel(spot, g, from) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    me.trunkruns = (me.trunkruns || 0) + 1;
    try {
      const start = from?.geom() ? from : surfaceBelow(me.x, me.y - 1).ledge, target = baseOf(spot), s = me.s, tries = me.trunkruns <= 3;
      if (tries && end.y < me.y - 6 * s && wallUp(me, start, target)) {
        await climb.travel(spot, g, start, { speed: SPEED, otherwise: leap, onFrame: () => { me.pose.tail = STREAM; } });
        me.pose.tail = 0;
        return;
      }
      const wall = tries && end.y > me.y + 10 * s && wallDown(me, start, end);
      if (!wall) { await leap(spot, g); return; }
      const on = await runDown(wall, g, start), q = on?.geom();
      if (!q) { await fallDown(g); if (spotPoint(me, spot)) await travelTo(spot, g); return; }
      if (on.id === target.id) { await walkOn(on, spotPoint(me, spot)?.x ?? me.x, g); return; }
      arrive(me, { ledge: on, dx: me.x - q.x1, rest: 'stand' });     // from here it finds its way
      if (spotPoint(me, spot)) await travelTo(spot, g);
    } finally {
      me.trunkruns--;
      me.rot = 0; me.rotAround = 'feet';
      Object.assign(me.pose, { tail: 0, variant: null });
    }
  },
};
