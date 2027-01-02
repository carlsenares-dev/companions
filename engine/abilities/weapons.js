// Helpers for abilities that use a design's own items ("items" in design.json: Ares's spear and
// shield): their pixels in the companion's skin, drawn turned at any angle (a spear in flight, one
// stuck in the ground), and where the tip of one held in the hand is. Not an ability itself.

import { env, density, wait, animate, clamp, lerp, easeOut, easeInOut, putSince } from '../core.js';
import { blit, bounds, square } from '../pixels.js';
import { itemArt } from '../rig.js';
import { props } from '../stage.js';
import { handPoint } from '../companion.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';

// The design it's drawn with right now: its skin's own drawings (an outfit), or its own.
export const designOf = me => me.look.design || me.design;

// pose.grip for an empty hand: the right hand holds nothing, not even what it always carries (its
// spear is in the air or in the ground).
export const EMPTY = 'none';

// Its weapon: the item its "weapon" in "moves" names, or the one its right hand carries ("grip").
export const weaponOf = me => me.design.moves?.weapon || me.design.body.arms?.grip || 'spear';

// An item's pixels, its handle at (0, 0), pointing up; its palette letters take the skin's colors.
export const itemPx = (me, name) => itemArt(designOf(me), name)?.px || [];

// From its handle to its far end (the tip of a spear), in its pixels.
export const reachOf = px => Math.max(0, ...px.map(([, r]) => -r));

// Pixels turned by `angle` (radians, clockwise from pointing up) around their (0, 0) pixel, whose
// middle goes at screen point (x, y). Drawn upright into a spare canvas first and placed turned,
// so its edges stay straight lines, like a limb's.
const spare = document.createElement('canvas'), spareCtx = spare.getContext('2d');
export function drawTurned(px, x, y, s, angle, look, now) {
  if (!px.length) return;
  const b = bounds(px), w = (b.c1 - b.c0 + 1) * s, h = (b.r1 - b.r0 + 1) * s, dpr = density();
  const across = Math.ceil(w * dpr), down = Math.ceil(h * dpr);
  if (spare.width !== across) spare.width = across;                // (set anew, even to the same size, a canvas starts from nothing)
  if (spare.height !== down) spare.height = down;
  spareCtx.setTransform(1, 0, 0, 1, 0, 0);
  spareCtx.clearRect(0, 0, across, down);
  spareCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  blit(px, -b.c0 * s, -b.r0 * s, s, now, look, null, spareCtx);
  const ctx = env.ctx;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(angle);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(spare, (b.c0 - 0.5) * s, (b.r0 - 0.5) * s, w, h);
  ctx.restore();
}

// Those pixels as squares counted from its feet, where drawTurned puts them: what takes clicks while it lies there (`me.lies`).
export function turnedSquares(me, px, x, y, angle) {
  const cos = Math.cos(angle), sin = Math.sin(angle), from = (at, feet) => (at - feet) / me.s - 0.5;
  return px.map(([c, r, tag, ink]) => square(Math.round(from(x, me.x) + c * cos - r * sin), Math.round(from(y, me.y) + c * sin + r * cos), tag, ink));
}

// The screen angle of what its right hand grips (pose.grip with pose.wrist), which turns with the
// arm (see gripLimb in rig.js): mirrored when it faces left in profile, and turned with the body.
export function gripAngle(me) {
  const out = typeof me.pose.armR === 'number' ? me.pose.armR : 0, a = -out + Math.PI / 2 + (me.pose.wrist || 0);
  return (me.view === 'side' && me.face < 0 ? -a : a) + me.rot;
}
// The wrist turn that makes what it grips point at angle `a` (from pointing up, clockwise, as
// seen when it faces right) for an arm turned `out`.
export const wristFor = (a, out) => a - Math.PI / 2 + out;
// Its right arm turned `out` and what it grips pointing at angle `a` (as wristFor).
export const holdAt = (me, out, a) => { me.pose.armR = out; me.pose.wrist = wristFor(a, out); };
// The angle its weapon points at as it carries it (its arms' "wristSide", or "wrist"), as if it faced right.
export const carryAngle = me => Math.PI / 2 + (me.design.body.arms?.wristSide ?? me.design.body.arms?.wrist ?? 0);
// Its right fist on screen (where a gripped item's handle is), as last drawn.
export const fist = me => handPoint(me, 'R');

// A point `len` of its pixels from the fist along a screen angle (the tip of the spear).
export function along(me, from, angle, len) {
  return { x: from.x + Math.sin(angle) * len * me.s, y: from.y - Math.cos(angle) * len * me.s };
}

// One of its items as a prop on its own, in its skin (a spear stuck in the ground, a shield
// leaning on something): at (x, y) its handle, turned `angle`. draw: behind the companions, or
// in front of them with front: true.
export function itemProp(me, name, { x, y, angle = 0, front = false }) {
  const prop = { kind: 'item', redraw: 'still', owner: me, x, y, angle, alpha: 1, s: me.s, px: itemPx(me, name) };
  const draw = now => drawTurned(prop.px, prop.x, prop.y, prop.s, prop.angle, me.look, now);
  if (front) prop.drawFront = draw; else prop.draw = draw;
  props.add(prop);
  return prop;
}

// A quick move along the surface it stands on, to x over ms (a lunge, a charge, a leap at
// something that moves: x can be a function, read every frame), its spot moving with it. fn(t)
// runs alongside. Standing on nothing, it only runs fn. A number is a place on its surface, and goes along when that is
// moved; once it stands on another one (the host has put it there), only fn runs.
export async function shove(g, x, ms, ease = t => t, fn = () => {}) {
  const me = g.me, a = me.anchor, base = a && a.rest === 'stand' ? baseOf(a) : null, q0 = base?.geom(), x0 = me.x;
  const off = q => (q && q0 ? q.x1 - q0.x1 : 0), goal = q => (typeof x === 'function' ? x() : x + off(q));
  const to = q => (q ? clamp(goal(q), q.x1 + 6 * me.s, q.x2 - 6 * me.s) : x0), left = () => base && me.anchor && baseOf(me.anchor) !== base;
  me.moving = true;
  try {
    await animate(ms, g, t => { const q = base?.geom(); if (!left()) { me.x = lerp(x0 + off(q), to(q), ease(t)); if (q) me.y = q.y; } fn(t); });
  } finally {
    me.moving = false;
    // (Cut off as well: where it got to is its place. Not where somebody has put it meanwhile.)
    const q = base?.geom();
    if (q && me.anchor && !left() && !putSince(g)) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
  }
}

// The side of the other one in a duel that somebody going `dir` gets to first, as it is drawn (screen x). A pest's is where it is.
export const nearSide = (mite, dir) => { const box = mite.foe?.bbox; return box ? (dir > 0 ? box.l : box.r) : mite.x; };
// A wind-up or a swing (fn, from 0 to 1, over ms) with a step up to the other one in a duel, as far as what strikes, `reach` pixels in
// front of its middle as it lands, needs to get to its body: never back, and no further than a blow up close counts from anyway (12 pixels).
// For a pest not at all: that comes by itself. (Somebody who has hopped back from it is just out of that: a little short of where that one
// stood, then.)
export function stepUp(g, mite, dir, reach, ms, fn = () => {}, ease = easeOut) {
  const me = g.me, x0 = me.x, x = () => { const to = nearSide(mite, dir) - dir * (reach + (mite.mode === 'off' ? 6 : 0)) * me.s; return x0 + dir * clamp(dir * (to - x0), 0, 12 * env.S); };
  return mite.foe ? shove(g, x, ms, ease, fn) : animate(ms, g, fn);
}

// The surface a pest is on (its ledge), or in a duel the one the other companion stands on (its
// stand-in has none, see fights.js); null in the air.
export const ledgeOf = mite => mite.ledge || (mite.foe?.anchor ? baseOf(mite.foe.anchor) : null);
// The ground under a pest: its surface, else where its feet are.
export const groundOf = mite => ledgeOf(mite)?.geom()?.y ?? mite.foe?.y ?? mite.y;
// x moved onto a pest's surface, `margin` (screen pixels) in from its ends.
export function onSurfaceOf(mite, x, margin = 0) {
  const q = ledgeOf(mite)?.geom();
  return q ? clamp(x, q.x1 + margin, q.x2 - margin) : x;
}
// How far back whoever gets out of an attack's way lands (dodge() in fights.js), in screen pixels: what comes up behind it stands further off than
// that, so that nobody hops into it. (A pest doesn't hop.)
export const hopBack = mite => (mite.foe ? (mite.close ? 20 : 11) * env.S : 0);
// A place on a pest's surface at x that stays put on it (a window can move): its x and y now.
export function pinned(mite, x) {
  const ledge = ledgeOf(mite), q = ledge?.geom(), dx = q ? x - q.x1 : 0, y0 = groundOf(mite);
  return () => { const g = ledge?.geom(); return g ? { x: g.x1 + dx, y: g.y } : { x, y: y0 }; };
}

// x moved onto the surface it stands on, if it's past an end (a short ledge).
export function onSurface(me, x) {
  const geo = me.anchor && baseOf(me.anchor).geom();
  return geo ? clamp(x, geo.x1 + me.s, geo.x2 - me.s) : x;
}

// Its spear (its arms' "grip") driven into the ground `at` of its pixels beside it (its right
// hand's side when positive), facing you: up it goes, and down, a puff of dust. Its hand is empty
// until pullSpear. Returns the spear stuck in the ground (a prop), or null if it carries none.
const DUST = ['#EDE7DF', '#D8CFC2'];
const SINK = 1;                  // how deep it goes into the ground, its pixels
export async function plantSpear(g, at = 9) {
  const me = g.me, p = me.pose, s = me.s, name = weaponOf(me);
  const px = itemPx(me, name);
  if (!px.length) return null;
  p.armR = 'up';
  await wait(260, g);
  Object.assign(p, { grip: EMPTY, armR: 'hold' });
  const below = Math.max(...px.map(([, r]) => r)) + 0.5;                      // from its handle to its butt
  const handle = me.y - (below - SINK) * s, x = onSurface(me, me.x + at * s);   // its handle, with its butt that deep in the ground
  const stuck = itemProp(me, name, { x, y: handle - 8 * s, angle: 0.06 });
  await animate(120, g, t => { stuck.y = handle - 8 * s * (1 - easeOut(t)); });
  fx.burst(x, me.y, s, DUST, 6, 5, 10, 300);
  await wait(200, g);
  p.armR = 'side';
  return stuck;
}
// ...and pulled out again, back in its hand.
export async function pullSpear(g, stuck) {
  const me = g.me, p = me.pose, s = me.s;
  p.armR = 'hold';
  await wait(160, g);
  if (stuck) {
    const y0 = stuck.y;
    await animate(140, g, t => { stuck.y = y0 - 1.5 * s * easeInOut(t); });
    props.delete(stuck);
  }
  Object.assign(p, { grip: null, armR: 'side' });
  await wait(120, g);
}
