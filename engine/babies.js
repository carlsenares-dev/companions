// Baby crabs: what Clawd has with it now and then ("babies" in its design.json; nobody else has any).
//
// They always stand on something. While the parent walks they trail behind it on the same
// surface; while it rests they wait beside it. When it lands somewhere else they hop over, or
// fly over with tiny jetpacks if it's far. While it's in the air (carried, falling, flying, in
// a wormhole) they stay put and watch. After a while they fly off for good.
//
// (The website brings this with Clawd's file: its script has web/babies-later.js here.)

import { clockNow } from './clock.js';
import { env, clamp, rand, chance, lerp, wait } from './core.js';
import { baseOf, clearsTop, makeCompanion, morph } from './companion.js';
import { surfaceBelow } from './world.js';
import { hooks } from './hooks.js';
import * as fx from './particles.js';

// Where the parent stands right now, or null while it's in the air.
function parentGround(me, now) {
  if (me.held || me.chute > 0 || me.pose.pack || me.alpha < 0.95 || me.atHome || me.jump > 0.5) return null;
  if (me.anchor && !me.moving) return { ledge: baseOf(me.anchor), x: me.x };
  const k = me.babyCache || (me.babyCache = { next: 0, ledge: null });
  if (now > k.next) {
    k.next = now + 150;
    const below = surfaceBelow(me.x, me.y - 2);
    k.ledge = below && Math.abs(below.g.y - me.y) < 3 ? below.ledge : null;
  }
  return k.ledge ? { ledge: k.ledge, x: me.x } : null;
}

// A baby's place next to the parent on its surface.
function babySlot(me, i, ps) {
  const g = ps.ledge.geom();
  if (!g) return null;
  const s = me.s;
  const dx = me.moving ? -(me.lastDir || 1) * (11 + 8 * i) * s          // in a line behind it
    : (i % 2 ? 1 : -1) * (12 + 7 * Math.floor(i / 2)) * s;              // beside it, on both sides
  for (const x of [ps.x + dx, ps.x - dx]) if (x > g.x1 + 4 * s && x < g.x2 - 4 * s) return { ledge: ps.ledge, dx: x - g.x1 };
  return null;
}

function startTrip(b, to, now, fly) {
  const c = b.c, g = to.ledge.geom();
  if (!g) return;
  const dist = Math.hypot(g.x1 + to.dx - c.x, g.y - c.y);
  b.trip = { from: { x: c.x, y: c.y }, to, t0: now, fly,
    dur: fly ? clamp(dist / 160, 0.9, 2.4) * 1000 : clamp(dist * 3, 300, 520),
    height: fly ? 30 * c.s : clamp(dist * 0.3, 3 * c.s, 12 * c.s) };
  if (fly) {
    Object.assign(c.pose, { pack: 'jetNew', flame: 1 });
    c.target = { ...c.shapes.side, view: 'side', face: Math.sign(g.x1 + to.dx - c.x) || 1 };
  }
}

export function updateBabies(me, now) {
  if (me.lastX !== undefined && Math.abs(me.x - me.lastX) > 0.5) me.lastDir = Math.sign(me.x - me.lastX);
  me.lastX = me.x;
  const babies = me.babies;
  if (!babies.length) return;
  const ps = parentGround(me, now);
  for (let i = babies.length - 1; i >= 0; i--) {
    const b = babies[i], c = b.c;
    morph(c, now);
    c.pose.eyes = me.x < c.x - 4 ? 'left' : me.x > c.x + 4 ? 'right' : 'up';
    if (b.leaving) {                                       // off for good, with tiny jetpacks
      const t = (now - b.leaving.t0) / 1000, L = b.leaving;
      if (t > 0.35) {
        c.target = { ...c.shapes.side, view: 'side', face: L.dir };
        c.pose.flame = 3;
        const tt = t - 0.35;
        c.x = L.x0 + L.dir * 90 * c.s * tt * tt; c.y = L.y0 - 70 * c.s * tt;
      }
      if (c.y < -40 || c.x < -60 || c.x > env.W + 60 || t > 5) babies.splice(i, 1);
      continue;
    }
    if (now > b.leaveAt && !b.trip) {
      b.leaving = { t0: now, x0: c.x, y0: c.y, dir: chance(0.5) ? 1 : -1 };
      Object.assign(c.pose, { pack: 'jetNew', flame: 1 });   // the engine sputters
      continue;
    }
    if (b.trip) {                                          // hopping or flying to a new surface
      const T = b.trip, t = Math.min(1, (now - T.t0) / T.dur), g = T.to.ledge.geom();
      const end = g ? { x: g.x1 + T.to.dx, y: g.y } : T.from;
      if (T.fly) c.pose.flame = t < 0.15 ? 1 : t < 0.8 ? 3 : 2;
      c.x = lerp(T.from.x, end.x, t); c.y = lerp(T.from.y, end.y, t) - 4 * T.height * t * (1 - t);
      c.pose.legs = 'walkB';
      if (t >= 1) {
        b.ledge = T.to.ledge; b.dx = T.to.dx; b.trip = null;
        Object.assign(c.pose, { pack: null, flame: 0, legs: 'stand' });
        c.target = { ...c.shapes.normal, view: 'front', face: 1 };
      }
      continue;
    }
    const g = b.ledge?.geom();
    if (!g || !clearsTop(c, b.ledge, c.s)) {               // its surface went away, or up too close to the top of the screen: down to what's below
      const below = surfaceBelow(c.x, c.y + 1, undefined, undefined, l => clearsTop(c, l, c.s)), bw = below.g.x2 - below.g.x1;
      startTrip(b, { ledge: below.ledge, dx: clamp(c.x - below.g.x1, 4 * c.s, Math.max(4 * c.s, bw - 4 * c.s)) }, now, false);
      continue;
    }
    c.x = g.x1 + b.dx; c.y = g.y;
    const slot = ps && babySlot(me, i, ps);
    let walking = false;
    if (slot && slot.ledge.id === b.ledge.id) {
      const dt = Math.min(0.1, (now - (b.lastT || now)) / 1000), d = slot.dx - b.dx;
      walking = Math.abs(d) > 0.5;
      b.dx += Math.sign(d) * Math.min(Math.abs(d), 80 * dt);
      c.x = g.x1 + b.dx;
    } else if (slot) {
      const sg = slot.ledge.geom(), dist = Math.hypot(sg.x1 + slot.dx - c.x, sg.y - c.y);
      startTrip(b, slot, now, dist > 40 * c.s || sg.y < c.y - 14 * c.s);
    }
    b.lastT = now;
    c.pose.legs = walking && Math.floor(now / 110 + i) % 2 ? 'walkB' : 'walkA';
    const beat = hooks.beat?.(now);                       // at a party they bounce to the music
    if (beat && !walking) { c.jump = 1.4 * c.s * Math.sin(Math.PI * beat.f); continue; }
    if (!walking && now > (b.nextHop || 0)) { b.nextHop = now + rand(1500, 4000); b.hopT = now; }
    const ht = (now - (b.hopT || 0)) / 260;
    c.jump = !walking && ht < 1 ? 4 * 2 * c.s * ht * (1 - ht) : 0;
  }
}

// (Its switch is asked before: nextThings, or a Show me that plays it whatever the switch says.)
export async function spawnBabies(g) {
  const me = g.me;
  if (me.babies.length || !me.anchor || !me.design.babies) return;
  const s = me.s, n = 2 + Math.floor(Math.random() * 3), ledge = baseOf(me.anchor), lg = ledge.geom();
  if (!lg) return;
  Object.assign(me.pose, { armL: 'up', armR: 'up', eyes: 'closed' });
  for (let k = 0; k < 3; k++) fx.heart(me.x + rand(-5, 5) * s, me.y - 8 * s, s);
  await wait(400, g);
  for (let i = 0; i < n; i++) {
    const c = makeCompanion(me.design, Math.max(env.S > 2 ? 2 : 1, Math.round(env.S / 2)));
    c.look = me.look;
    c.x = clamp(me.x + (i % 2 ? 1 : -1) * 4 * s, lg.x1 + 4 * s, lg.x2 - 4 * s); c.y = lg.y;
    fx.puff(c.x, c.y - 2 * s, c.s);
    fx.heart(c.x, c.y - 6 * s, c.s);
    me.babies.push({ c, ledge, event: g.event, dx: c.x - lg.x1, leaveAt: clockNow() + rand(24000, 38000) + i * 900 });
    await wait(280, g);
  }
  Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' });
}
