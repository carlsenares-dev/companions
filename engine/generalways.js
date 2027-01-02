// The four general ways to travel (catalog.js) that companions without a way of their own take, and those that people make: a
// jetpack, a parachute (going down), a grappling hook and a wormhole. (The first jetpack is kept for comparison.) Which of them
// one takes, and when, is in travel.js, which has them in WAYS; the fifth, the sky windows, is in skywindows.js.
//
// The website's script has web/ways-later.js in the place of this module, and gets it with the first companion that can go
// by one of them (web/build.mjs). travel.js and this module import each other: what it has from there is only for use in a
// trip, not while modules load, and the ways themselves stay function declarations, which are there before either has run.

import { clockNow } from './clock.js';
import { env, clamp, rand, lerp, easeInOut, easeOut, tick, wait, animate } from './core.js';
import { baseOf, setShape, pulse, spotPoint, spotScale, handPoint } from './companion.js';
import { floorY, windowList, visibleOn } from './world.js';
import { props } from './stage.js';
import { WORMHOLE_COLORS, gunMuzzle, drawHook, drawWormhole } from './way-art.js';
import * as fx from './particles.js';
import { WAYS, hopTo, walkOn, touchDown, substitute } from './travel.js';

// ---------- flying ----------
// Up to a cruising height above both ends, then down onto the target.
function flightPath(x0, y0, end, t, s) {
  const peak = Math.min(y0, end.y) - 10 * s;
  const x = lerp(x0, end.x, easeInOut(t));
  const y = t < 0.6 ? lerp(y0, peak, easeOut(t / 0.6)) : lerp(peak, end.y, easeInOut((t - 0.6) / 0.4));
  return { x, y };
}

export async function jetpackTo(spot, g) {
  const me = g.me;
  const s = me.s, p = me.pose;
  let end = spotPoint(me, spot);
  if (!end) return;
  const dir = Math.sign(end.x - me.x) || 1;
  setShape(me, 'side', 'side', dir);
  await wait(300, g);
  p.pack = 'jetNew'; fx.puff(me.x - dir * 4 * s, me.y - 3 * s, s);
  await wait(200, g);
  p.flame = 1; await wait(380, g);                   // the engine sputters
  p.flame = 3;
  const x0 = me.x, y0 = me.y;
  end = spotPoint(me, spot) || end;
  const dur = clamp(Math.hypot(end.x - x0, end.y - y0) / (34 * s), 1.6, 3.8) * 1000;
  const t0 = clockNow();
  for (;;) {
    await tick(g);
    const now = clockNow(), t = Math.min(1, (now - t0) / dur);
    end = spotPoint(me, spot) || end;
    const pt = flightPath(x0, y0, end, t, s);
    me.x = pt.x; me.y = pt.y;
    p.flame = t > 0.8 ? 2 : 3;
    me.bob = Math.round(Math.sin(now / 90));
    if (t >= 1) break;
  }
  me.bob = 0;
  p.flame = 1;
  pulse(me, 'sideSquash');
  await wait(260, g);
  p.flame = 0; fx.puff(me.x - dir * 4 * s, me.y - 3 * s, s);
  await wait(200, g);
  p.pack = null;
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

// The first jetpack, unchanged, for comparing.
export async function jetpackOldTo(spot, g) {
  const me = g.me;
  const s = me.s, p = me.pose;
  setShape(me, 'normal', 'front');
  fx.puff(me.x, me.y - 3 * s, s);
  Object.assign(p, { pack: 'jetOld', flame: 1, eyes: 'up' });
  await wait(380, g);
  Object.assign(p, { flying: true, flame: 3 });
  const x0 = me.x, y0 = me.y;
  let end = spotPoint(me, spot) || { x: x0, y: y0 };
  const dur = clamp(Math.hypot(end.x - x0, end.y - y0) / 230, 0.9, 2.6) * 1000;
  const t0 = clockNow();
  let lastX = x0;
  for (;;) {
    await tick(g);
    const now = clockNow(), t = Math.min(1, (now - t0) / dur);
    end = spotPoint(me, spot) || end;
    const peak = Math.min(y0, end.y) - 46;
    me.x = lerp(x0, end.x, easeInOut(t));
    me.y = t < 0.72 ? lerp(y0, peak, easeInOut(t / 0.72)) : lerp(peak, end.y, easeInOut((t - 0.72) / 0.28));
    me.bob = Math.round(Math.sin(now / 90));
    const vx = me.x - lastX; lastX = me.x;
    p.tilt = vx > 0.6 ? 1 : vx < -0.6 ? -1 : 0;
    p.eyes = p.tilt > 0 ? 'right' : p.tilt < 0 ? 'left' : 'up';
    p.flame = t > 0.8 ? 2 : 3;
    if (t >= 1) break;
  }
  me.bob = 0;
  Object.assign(p, { tilt: 0, flame: 1, flying: false });
  await wait(330, g);
  fx.puff(me.x, me.y - 3 * s, s);
  Object.assign(p, { flame: 0, pack: null, eyes: 'center' });
}

// ---------- coming down ----------
export async function parachuteTo(spot, g) {
  const me = g.me, place = () => spotPoint(me, me.dest ?? spot);   // (that can become another one on the way: fallOn)
  const p = me.pose, s = me.s;
  let end = place() || { x: me.x, y: me.y };
  setShape(me, 'normal', 'front');
  Object.assign(p, { legs: 'spread', armL: 'up', armR: 'up', eyes: 'wide' });   // jump off: a moment of free fall
  const x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || 1, pace = me.fall?.pace ?? 0;
  const t0 = clockNow();
  for (;;) {
    await tick(g);
    const ts = (clockNow() - t0) / 1000;
    end = place() || end;
    me.x = x0 + dir * Math.min(ts * 14 * s, Math.abs(end.x - x0) * 0.25);
    me.y = Math.min(end.y, y0 + (pace || -12 * s) * ts + 84 * s * ts * ts);
    if (ts > (pace ? 0.25 : 0.6) || me.y >= end.y) break;      // (falling already, it opens sooner)
  }
  const opened = clockNow();
  // A small rider can have hundreds of its own squares left to fall. Allow four
  // seconds under the open canopy, keeping the usual glide for a planned trip.
  const glide = () => me.fall && me.fall.from === undefined ? Math.max(19 * s, (end.y - me.y) / 4) : 19 * s;
  let baseX = me.x, last = opened, speed = glide();
  const hs = Math.max(12 * s, Math.abs(end.x - baseX) / Math.max(0.6, (end.y - me.y) / speed));
  while (me.y < end.y - 0.5) {
    await tick(g);
    const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    end = place() || end;
    me.chute = Math.min(1, (now - opened) / 240);
    if (me.chute >= 1 && p.legs === 'spread') Object.assign(p, { legs: 'stand', eyes: 'center' });
    speed = Math.max(speed, glide());                         // a lower target after a window goes away
    me.y = Math.min(end.y, me.y + Math.max(speed, me.chute < 1 ? 32 * s : 0) * dt);
    baseX += clamp(end.x - baseX, -hs * dt, hs * dt);
    const sway = Math.sin(now / 420) * 2.2 * s * me.chute * clamp((end.y - me.y) / 40, 0, 1);
    me.x = baseX + sway;
  }
  if (Math.abs(end.x - me.x) < 3 * s) me.x = end.x;
  me.y = end.y;
  await touchDown(g, 110, false);
  const open = me.chute;                                      // (none yet: something was right below)
  if (open) await animate(260, g, t => { me.chute = open * (1 - t); });
  me.chute = 0;
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
}

// ---------- room beside it ----------
// Room for a wormhole, `half` wide each way of its middle and `tall` high, on the ledge next to
// where the companion will stand, with open space above it (nothing covering it).
function siteBeside(ledge, nearX, s, half, tall, prefer) {
  const geo = ledge.geom();
  if (!geo) return null;
  const wins = windowList();
  for (const dir of [prefer, -prefer]) {
    const cx = nearX + dir * (half + 8 * s);
    if (cx - half < geo.x1 + 2 || cx + half > geo.x2 - 2) continue;
    if (geo.y - tall < 4) continue;
    const clear = [-half + 2, 0, half - 2].every(dx => visibleOn(ledge, cx + dx, geo.y, s, wins) && visibleOn(ledge, cx + dx, geo.y - (tall * 3) / 5, s, wins));
    if (clear) return { x: cx, y: geo.y, dx: cx - geo.x1, dir };
  }
  return null;
}

// ---------- grappling hook ----------
// A little black gun shoots a hook on a rope at the spot. It bites, the rope snaps taut and
// reels the companion over: it swings in under the edge like a pendulum on a shortening rope,
// past and back, and climbs up. Going down, the rope lowers it down to the hook instead. The
// gun, rope and hook are one prop (see drawHook in way-art.js).
const turnTo = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;   // an angle, the short way round
const DUST = ['#EDE7DF', '#D8CFC2'];

export async function hookTo(spot, g) {
  const me = g.me, p = me.pose, s = me.s;
  let end = spotPoint(me, spot);
  if (!end) return;
  if (Math.hypot(end.x - me.x, end.y - me.y) < 16 * s) return WAYS.hop(spot, g);   // too close for it
  setShape(me, 'normal', 'front');
  const target = () => (end = spotPoint(me, spot) || end);   // where the hook bites, following its window
  const dir = Math.sign(end.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', armKey = 'arm' + arm, otherKey = dir > 0 ? 'armL' : 'armR';
  const down = end.y > me.y + 8 * s;
  const gun = { kind: 'hook', drawFront(now) { drawHook(this, now); }, owner: me, of: me, arm, aim: dir > 0 ? 0 : Math.PI, target, hook: null, sag: 0, loaded: true };
  // Out comes the gun, and it takes aim.
  Object.assign(p, { [armKey]: 'hold', eyes: down ? 'down' : end.y < me.y - 10 * s ? 'up' : dir > 0 ? 'right' : 'left' });
  props.add(gun);
  const h0 = handPoint(me, arm);
  fx.burst(h0.x, h0.y, s, DUST, 5, 4, 0, 260);
  await wait(260, g);
  const aimAt = () => { const h = handPoint(me, arm), t = target(); return Math.atan2(t.y - h.y, t.x - h.x); };
  if (aimAt() < -0.6 && aimAt() > 0.6 - Math.PI) p[armKey] = 'reach';   // raised, for a spot up high
  const a0 = gun.aim;
  await animate(220, g, t => { gun.aim = turnTo(a0, aimAt(), easeOut(t)); });
  gun.aim = null;                                           // from now on it points at the hook
  await wait(160, g);
  // Fire: the gun kicks, and the hook flies with the rope paying out loose behind it.
  const from = gunMuzzle(gun);
  gun.loaded = false; gun.kick = clockNow();
  fx.burst(from.x, from.y, s, ['#FFFFFF', '#E9E2D8'], 5, 5, 0, 220);
  const dist = Math.hypot(end.x - from.x, end.y - from.y), lift = Math.min(dist * 0.12, 10 * s);
  await animate(clamp(dist / (170 * s), 0.22, 0.6) * 1000, g, t => {
    const to = target(), x = lerp(from.x, to.x, t), y = lerp(from.y, to.y, t) - Math.sin(Math.PI * t) * lift;
    gun.hook = { x, y, angle: Math.atan2(to.y - from.y - Math.cos(Math.PI * t) * Math.PI * lift, to.x - from.x) };
    gun.sag = 0.12 * Math.hypot(x - from.x, y - from.y);
  });
  // It bites with a clink, and the rope snaps taut.
  const bite = target(), sag0 = gun.sag, onHook = () => { const at = target(); gun.hook = { ...gun.hook, x: at.x, y: at.y }; };
  fx.burst(bite.x, bite.y, s, ['#FFFFFF', '#FFE38A', '#D7DCE3'], 7, 7, 0, 280);
  fx.star(bite.x, bite.y - 2 * s, 380);
  if (!down) {                                             // it grabs on with both hands, ready to be yanked up
    Object.assign(p, { armL: 'up', armR: 'up', legs: 'spread', eyes: 'up' });
    setShape(me, 'stretch');
    me.rotAround = 'top';
  }
  await animate(150, g, t => { gun.sag = sag0 * (1 - t) * (1 - t); onHook(); });
  gun.sag = 0;
  if (down) {
    // Lowered down to it: a hop off, out and down along the rope, and a soft landing on the hook.
    Object.assign(p, { ...(!(me.look.design || me.design).body.arms?.only && { [otherKey]: 'up' }), legs: 'spread' });   // (one arm has the gun)
    pulse(me, 'squash'); await wait(90, g);
    setShape(me, 'stretch');
    me.rotAround = 'center';
    const x0 = me.x, y0 = me.y;
    await animate(clamp(Math.hypot(end.x - x0, end.y - y0) / (60 * s), 0.7, 1.4) * 1000, g, t => {
      const at = target();
      me.x = lerp(x0, at.x, easeOut(t));
      me.y = lerp(y0, at.y, t * t) - Math.sin(Math.PI * Math.min(1, t * 1.6)) * 6 * s * (1 - t);
      me.rot = -dir * 0.3 * Math.sin(Math.PI * t);         // leaning back against the rope
      onHook();
    });
    me.rot = 0; me.rotAround = 'feet';
    setShape(me, 'normal');
    pulse(me, 'squash');
    fx.burst(me.x, me.y, s, DUST, 6, 5, 0, 320);
    Object.assign(p, { [otherKey]: 'side', legs: 'stand', eyes: 'center' });
    await reelIn(gun, g);
  } else {
    // Reeled in: yanked up along the rope, it swings in under the hook, past it and back, and
    // hangs there from the gun, its body tilted along the rope.
    const h = handPoint(me, arm), x0 = h.x - end.x, y0 = h.y - end.y;
    const th0 = Math.atan2(x0, y0), r0 = Math.hypot(x0, y0), r1 = 9 * s;   // r1: the gun just under the hook
    const swing = u => Math.exp(-3.2 * u) * (Math.cos(6.35 * u) + 0.5 * Math.sin(6.35 * u));   // 1 to 0: in, a fifth past, back
    await animate(clamp(r0 / (55 * s), 0.9, 1.6) * 1000 + 300, g, u => {
      const at = target(), th = th0 * swing(u);            // the rope's angle, from straight down
      const r = r1 + (r0 - r1) * (1 - easeOut(Math.min(1, u / 0.75)));   // the rope, reeling in
      me.rot = clamp(-th * 0.85, -0.6, 0.6) * Math.min(1, u / 0.12);
      const hand = handPoint(me, arm);
      me.x += at.x + r * Math.sin(th) - hand.x;
      me.y = Math.min(me.y + at.y + r * Math.cos(th) - hand.y, floorY());   // never through the floor
      onHook();
    });
    // It lets go (the hook zips back into the gun) and pulls itself up there.
    const rot0 = me.rot;
    await reelIn(gun, g, t => { me.rot = rot0 * (1 - t); });
    me.rot = 0; me.rotAround = 'feet';
    gun.aim = dir > 0 ? -0.5 : Math.PI + 0.5;
    await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
  }
  // The gun goes away.
  await wait(200, g);
  const h1 = handPoint(me, arm);
  fx.burst(h1.x, h1.y, s, DUST, 5, 4, 0, 260);
  props.delete(gun);
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
}

// The hook lets go and zips back into the gun along its rope; also(t) runs alongside.
async function reelIn(gun, g, also = () => {}) {
  const hook = gun.hook;
  await animate(140, g, t => {
    const m = gunMuzzle(gun);
    gun.hook = { ...hook, x: lerp(hook.x, m.x, t), y: lerp(hook.y, m.y, t) };
    also(t);
  });
  gun.hook = null; gun.loaded = true;
}

// ---------- wormhole ----------
// It throws a glowing disc that springs open into a swirling wormhole beside it, and a matching
// one opens at the destination. It steps in and spins away into the swirl, spins out of the
// other one while the first closes, steps out, and that one closes too.
const easeOutBack = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;   // overshoots a little, then settles

// A wormhole a little taller than the companion and wide enough for it (see wormholePixels).
function wormholeSize(me) {
  const sh = me.shapes.normal, tall = sh.bh + sh.leg;
  const w = clamp(Math.round(Math.max(tall * 0.6, sh.bw * 0.75)), 7, 17);
  return { w, h: clamp(Math.round(Math.max(tall + 4, w * 1.4)), 12, 26) };
}

// It springs open out of its disc in a burst of sparkles; shut() folds it back into the disc,
// which vanishes in a twinkle.
async function openWormhole(hole, g) {
  fx.burst(hole.x, hole.y - 2 * hole.s, hole.s, WORMHOLE_COLORS, 10, 8, 0, 420);
  await animate(520, g, t => { hole.open = easeOutBack(t); });
}
function shut(hole) {
  const x = hole.x, y = hole.y - 2 * hole.s;
  fx.star(x, y, 420);
  fx.burst(x, y, hole.s, WORMHOLE_COLORS, 12, 9, 0, 420);
  props.delete(hole);
}

// Where its two ends go for a trip from the ledge it's on to a spot ({ here, there }), each null
// where there's no room for one.
export function wormholeEnds(me, spot, fromLedge = me.anchor && baseOf(me.anchor)) {
  const goal = spotPoint(me, spot), { w, h } = wormholeSize(me), half = Math.ceil(w / 2) * me.s, tall = (h + 1) * me.s;
  const site = (ledge, x) => siteBeside(ledge, x, me.s, half, tall, x < env.W / 2 ? 1 : -1);
  return { here: fromLedge ? site(fromLedge, me.x) : null, there: goal ? site(baseOf(spot), goal.x) : null };
}

export async function wormholeTo(spot, g, fromLedge) {
  const me = g.me, p = me.pose, s = me.s, { w, h } = wormholeSize(me);
  const { here, there } = wormholeEnds(me, spot, fromLedge);
  if (!here || !there) return WAYS[substitute(g, 'jetpack', spot)](spot, g);     // no room for one: fly instead
  setShape(me, 'normal', 'front');
  const dir = here.dir, arm = dir > 0 ? 'R' : 'L', armKey = 'arm' + arm;
  const hole = (site, ledge) => ({ kind: 'wormhole', draw(now) { drawWormhole(this, now); }, owner: me, ledge, dx: site.dx, x: site.x, y: site.y, s, w, h, open: 0, disc: null, seed: rand(0, 99) });
  const entry = hole(here, fromLedge), exit = hole(there, baseOf(spot));
  // Out comes the disc, and it's thrown to where the wormhole goes.
  Object.assign(p, { holdArm: arm, hold: 'disc', [armKey]: 'hold', eyes: dir > 0 ? 'right' : 'left' });
  await wait(380, g);
  p[armKey] = 'up'; await wait(200, g);              // wind up
  p[armKey] = 'reach'; p.hold = null;
  const from = handPoint(me, arm);
  props.add(entry);
  await animate(380, g, t => { entry.disc = { x: lerp(from.x, entry.x, t), y: lerp(from.y, entry.y - 2 * s, t) - Math.sin(Math.PI * t) * 8 * s }; });
  entry.disc = null;
  p[armKey] = 'side';
  // It springs open, and a matching one opens over there.
  await openWormhole(entry, g);
  props.add(exit);
  await openWormhole(exit, g);
  await wait(250, g);
  // In it goes, pulled up into the middle of the swirl, spinning away.
  await walkOn(fromLedge, entry.x, g);
  const lift = Math.max(0, ((h - me.shape.bh - me.shape.leg) / 2) * s);   // up to the swirl's middle
  p.eyes = 'wide';
  me.rotAround = 'center';
  const y0 = me.y;
  await animate(620, g, t => { me.y = y0 - lift * easeOut(t); me.rot = dir * 3 * Math.PI * t * t; me.alpha = 1 - t * t; });
  me.alpha = 0;
  // Out of the other one it spins, while the first one closes behind it.
  me.s = spotScale(me, spot);
  await animate(620, g, t => {
    const k = 1 - t;
    me.x = exit.x; me.y = exit.y - lift * k * k;
    me.rot = -dir * 3 * Math.PI * k * k; me.alpha = 1 - k * k;
    entry.open = 1 - t * t;
  });
  shut(entry);
  me.rot = 0; me.rotAround = 'feet'; me.alpha = 1;
  pulse(me, 'squash'); p.eyes = 'center';
  await wait(220, g);
  // It steps out to the spot, and that one closes too.
  const pt = spotPoint(me, spot);
  if (pt) await walkOn(baseOf(spot), pt.x, g);
  await animate(320, g, t => { exit.open = 1 - t * t; });
  shut(exit);
}
