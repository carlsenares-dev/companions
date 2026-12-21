// Getting about on its tentacles, an octopus's way: it never flies or swims through the air, it
// pulls itself along. Up onto something, a tentacle reaches up, grabs the edge with a little pop
// and pulls it up in a few tugs, swinging in under the edge, and it clambers over. Down, it holds
// on to the edge it stands on and lets itself down on a long stretchy tentacle. Far, it swings
// from window to window like a little Tarzan: a tentacle shoots out to an edge ahead (a window's
// top or bottom), it swings across under it, and at the top of the swing the next tentacle grabs
// the next edge. Where there's no window to grab, its suckers stick to the screen's glass itself,
// and a little round sucker print stays there a moment.
//
// pullUp and lowerDown are its hops up and down too (tentaclewalk.js).

import { env, clamp, lerp, easeOut, easeInOut, wait, animate } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { floorY, discoverLedges, discoverUndersides, showsAt } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { tentacleProp, rootOf, reachOut, pullBack, springTo } from './tentacle.js';

const REACH = 90;               // the longest it stretches to pull itself up or let itself down (its pixels)
const STEP = 64;                // the furthest across one swing takes it (its pixels)
const HANG = 4;                 // how far under the edge its crown comes, pulled up (its pixels)
const POP = ['#FFFFFF', '#FFE3D8', '#FFD0C0'];
const DUST = ['#E9E2D8', '#D8CFC2'];

// From its feet to the top of its head (screen pixels).
const tall = me => (me.shape.bh + me.shape.leg) * me.s;
// Its body hung from its crown at c (the top of its head), drawn turned around it.
function hangFrom(me, c) {
  me.rotAround = 'top';
  me.x = c.x;
  me.y = Math.min(c.y + tall(me), floorY());
}
const crown = me => ({ x: me.x, y: me.y - tall(me) });

// A sucker sticks with a little pop (and on the bare glass leaves a print that fades).
function stick(me, at, glass) {
  const s = me.s;
  fx.burst(at.x, at.y, s, POP, 7, 6, 0, 280);
  if (!glass) return;
  const t0 = { at: null }, ring = { kind: 'suckerPrint', owner: null, alpha: 1 };
  ring.drawFront = now => {
    t0.at ??= now;
    const k = (now - t0.at) / 1600;
    if (k >= 1) { props.delete(ring); return; }
    const ctx = env.ctx, a = ctx.globalAlpha;
    ctx.globalAlpha = a * 0.55 * (1 - k);
    ctx.fillStyle = '#FFFFFF';
    for (const [c, r] of [[-1, -1], [0, -1], [-2, 0], [1, 0], [-1, 1], [0, 1]]) ctx.fillRect(Math.round(at.x + c * s), Math.round(at.y + r * s), s, s);
    ctx.globalAlpha = a;
  };
  props.add(ring);
}

// ---------- up ----------
// Up onto target() (above it): a tentacle reaches up to the edge there and sticks; it pulls itself
// up in three tugs, swinging in under the edge, lets go and clambers over onto it.
export async function pullUp(g, target, toScale = g.me.s) {
  const me = g.me, s = me.s, p = me.pose;
  const grip = () => { const q = target(); return { x: q.x, y: q.y }; };
  const dir = Math.sign(grip().x - me.x) || (me.face || 1);
  setShape(me, 'normal', 'front');
  p.eyes = 'up';
  await wait(160, g);
  const arm = tentacleProp(me, { from: () => rootOf(me, dir), to: grip, bend: dir * 0.2 });
  try {
    await reachOut(g, arm, clamp(Math.hypot(grip().x - me.x, grip().y - me.y) / (200 * s), 0.18, 0.4) * 1000);
    stick(me, grip(), false);
    pulse(me, 'squash');
    await wait(120, g);
    // Off the ground and up, in tugs, swinging in under the edge.
    p.variant = 'tuck';
    const c0 = crown(me), g0 = grip(), th0 = Math.atan2(c0.x - g0.x, c0.y - g0.y), r0 = Math.hypot(c0.x - g0.x, c0.y - g0.y), r1 = HANG * s;
    const tugs = 3;
    for (let k = 0; k < tugs; k++) {
      await animate(260, g, t => {
        const u = (k + easeInOut(t)) / tugs, at = grip(), th = th0 * (1 - easeOut(u)) * Math.cos(u * 2.2);
        const r = lerp(r0, r1, u);
        me.rot = clamp(-th * 0.7, -0.5, 0.5);
        hangFrom(me, { x: at.x + r * Math.sin(th), y: at.y + r * Math.cos(th) });
      });
      if (k < tugs - 1) { pulse(me, 'stretch'); await wait(110, g); }
    }
    // Over the edge: it lets go and clambers up.
    me.rot = 0; me.rotAround = 'feet';
    pullBack(g, arm).catch(() => {});
  } finally {
    props.delete(arm);
    me.rot = 0; me.rotAround = 'feet';
    if (p.variant === 'tuck') p.variant = null;
  }
  return springTo(target, g, toScale);
}

// ---------- down ----------
// Down to target() (below it): it holds on where it stands (on `from`, its surface, if that moves)
// and lets itself down over the edge on a long stretchy tentacle, leaning back on it, lands
// softly, and the tentacle snaps back.
export async function lowerDown(g, target, toScale = g.me.s, from = null) {
  const me = g.me, s = me.s, p = me.pose;
  const dir = Math.sign(target().x - me.x) || (me.face || 1);
  const q0 = from?.geom(), dx = q0 ? me.x - q0.x1 : 0, here = { x: me.x, y: me.y };
  const grip = () => { const q = from?.geom(); return q ? { x: q.x1 + dx, y: q.y } : here; };
  setShape(me, 'normal', 'front');
  p.eyes = 'down';
  const arm = tentacleProp(me, { from: () => rootOf(me, -dir), to: grip, bend: dir * 0.2 });
  arm.reach = 1;
  try {
    stick(me, here, false);
    pulse(me, 'squash');
    await wait(140, g);
    // Down it goes, out over the edge, leaning back on the tentacle as it stretches.
    me.rotAround = 'center';
    p.variant = 'tuck';
    const x0 = me.x, y0 = me.y, s0 = me.s;
    let end = target();
    await animate(clamp(Math.hypot(end.x - x0, end.y - y0) / (55 * s), 0.8, 1.7) * 1000, g, t => {
      end = target() || end;
      me.x = lerp(x0, end.x, easeOut(t));
      me.y = lerp(y0, end.y, t * t) - Math.sin(Math.PI * Math.min(1, t * 1.6)) * 6 * s * (1 - t);
      me.rot = -dir * 0.25 * Math.sin(Math.PI * t);
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.6) / 0.4, 0, 1)));
      if (t > 0.8) p.variant = null;
    });
    me.rot = 0; me.rotAround = 'feet';
    pulse(me, 'squash');
    fx.burst(me.x, me.y, s, DUST, 6, 5, 0, 320);
    p.eyes = 'up';
    // It lets go: the tentacle snaps back.
    await wait(120, g);
    await pullBack(g, arm, 180);
  } finally {
    props.delete(arm);
    me.rot = 0; me.rotAround = 'feet';
    if (p.variant === 'tuck') p.variant = null;
  }
  p.eyes = 'center';
  return true;
}

// ---------- across ----------
// Something to grab near `want` (a point on screen): the nearest stretch of a window's top or
// bottom (or of anything else to stand on or hang under) within reach of it that shows there, at
// least a little above the crowns it swings between; else the glass itself at `want`.
function anchorNear(me, want, below) {
  const s = me.s, edges = [...discoverLedges().filter(l => l.kind === 'edge'), ...discoverUndersides()];
  let best = null;
  for (const l of edges) {
    const q = l.geom();
    if (!q || q.y > below - 10 * s || Math.abs(q.y - want.y) > 34 * s) continue;
    const x = clamp(want.x, q.x1 + 2 * s, q.x2 - 2 * s), d = Math.hypot(x - want.x, q.y - want.y);
    if (q.x2 - q.x1 < 4 * s || d > 40 * s || !showsAt(l, x, q.y)) continue;
    if (!best || d < best.d) best = { x, y: q.y, d };
  }
  return best ? { x: best.x, y: best.y, glass: false } : { x: want.x, y: want.y, glass: true };
}

// How far it has to pull itself up in the middle of a swing from crown `a` to crown `b` under
// `top`, to keep clear of the floor (as liana.js does it).
function liftFor(me, top, a, b) {
  const th0 = Math.atan2(a.x - top.x, a.y - top.y), th1 = Math.atan2(b.x - top.x, b.y - top.y);
  const r0 = Math.hypot(a.x - top.x, a.y - top.y), r1 = Math.hypot(b.x - top.x, b.y - top.y), lowest = floorY() - 2 * me.s - tall(me);
  let lift = 0;
  for (let k = 0.1; k < 0.95; k += 0.1) {
    const y = top.y + lerp(r0, r1, k) * Math.cos(lerp(th0, th1, easeInOut(k)));
    lift = Math.max(lift, (y - lowest) / Math.max(0.3, Math.sin(Math.PI * k)));
  }
  return lift;
}

// One swing under `top`, its crown from where it is to b(): a pendulum, slow at the ends and fast
// at the bottom, its body tilting along with the tentacle.
async function swing(g, top, b) {
  const me = g.me, s = me.s, a = crown(me), end = b();
  const th0 = Math.atan2(a.x - top.x, a.y - top.y), r0 = Math.hypot(a.x - top.x, a.y - top.y);
  const th1 = Math.atan2(end.x - top.x, end.y - top.y), r1 = Math.hypot(end.x - top.x, end.y - top.y);
  const lift = liftFor(me, top, a, end), arc = Math.abs(th1 - th0) * (r0 + r1) / 2;
  await animate(clamp(arc / (95 * s), 0.7, 1.5) * 1000, g, t => {
    const u = easeInOut(t), th = lerp(th0, th1, u), r = lerp(r0, r1, u) - lift * Math.sin(Math.PI * t);
    me.rot = clamp(-th * 0.7, -0.6, 0.6);
    hangFrom(me, { x: top.x + r * Math.sin(th), y: top.y + r * Math.cos(th) });
  });
}

// Across to target(), from window to window: as many swings as it takes, each tentacle grabbing on
// at the top of the swing before the last one lets go; at the end it lets go and drops onto it.
export async function swingAcross(g, target, toScale = g.me.s) {
  const me = g.me, s = me.s, p = me.pose;
  const goal = () => { const q = target(); return { x: q.x, y: q.y - tall(me) - 3 * s }; };   // its crown, just above the spot
  const a = crown(me), dist = Math.abs(goal().x - a.x);
  const n = clamp(Math.ceil(dist / (STEP * s)), 1, 6);
  setShape(me, 'normal', 'front');
  p.eyes = goal().x < me.x ? 'left' : 'right';
  await wait(160, g);
  let held = null;
  try {
    for (let i = 1; i <= n; i++) {
      const from = crown(me), to = i === n ? goal : (() => { const q = goal(); return { x: lerp(a.x, q.x, i / n), y: lerp(a.y, q.y, i / n) }; });
      const b = to(), dir = Math.sign(b.x - from.x) || 1;
      const want = { x: (from.x + b.x) / 2, y: Math.max(6 * s, Math.min(from.y, b.y) - Math.max(26 * s, Math.abs(b.x - from.x) * 0.55)) };
      const top = anchorNear(me, want, Math.min(from.y, b.y));
      // Out shoots the next tentacle, and sticks; the last one lets go.
      const arm = tentacleProp(me, { from: () => rootOf(me, dir), to: () => top, bend: dir * 0.2 });
      await reachOut(g, arm, clamp(Math.hypot(top.x - me.x, top.y - me.y) / (240 * s), 0.15, 0.32) * 1000);
      stick(me, top, top.glass);
      if (held) pullBack(g, held).catch(() => {});
      held = arm;
      if (i === 1) { pulse(me, 'squash'); await wait(90, g); }
      p.variant = 'tuck';
      p.eyes = dir > 0 ? 'right' : 'left';
      await swing(g, top, to);
    }
    // At the end it lets go and drops onto the spot.
    me.rot = 0; me.rotAround = 'feet';
    p.variant = null;
    if (held) { pullBack(g, held).catch(() => {}); held = null; }
  } finally {
    if (held) props.delete(held);
    me.rot = 0; me.rotAround = 'feet';
    if (p.variant === 'tuck') p.variant = null;
  }
  return springTo(target, g, toScale);
}

export default {
  label: 'Pulls itself up and swings along on its tentacles',
  async travel(spot, g, from) {
    const me = g.me, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const target = () => (end = spotPoint(me, spot) || end), scale = spotScale(me, spot);
    const dx = end.x - me.x, dy = end.y - me.y, dist = Math.hypot(dx, dy);
    if (dist < 14 * s) await springTo(target, g, scale);
    else if (dy < -8 * s && Math.abs(dx) < Math.max(36 * s, -dy) && dist < REACH * s) await pullUp(g, target, scale);
    else if (dy > 12 * s && Math.abs(dx) < Math.max(36 * s, dy) && dist < 1.6 * REACH * s) await lowerDown(g, target, scale, from);
    else await swingAcross(g, target, scale);
  },
};
