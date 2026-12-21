// Getting about on vines, a sloth's way, in slow motion. Two vines come down, one for each hand; it
// reaches up, hooks its long claws round them and hangs from them by its arms (its "hang" look),
// legs dangling. Up onto something high it climbs them hand over hand from where they hang over
// the edge, and pulls itself up; down it lets itself over its own edge and lowers itself down
// them; across it swings in a long, lazy arc from vines hung high above (pulling itself up them on
// the way where the swing would take it into the floor), and lets go at the other end. The vines
// go back up after it.
//
// Hanging by its arms is also how it hangs under things (hangabout.js, branchhug.js): climbUp()
// takes it up to an underside (world.js) to hang there, climbDown() back down.

import { wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape, spotPoint, spotScale, pulse } from '../companion.js';
import { arrive, hopTo, baseOf } from '../travel.js';
import { floorY, surfaceBelow } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { vineProp } from './vine.js';
import { hangSpot } from './hang.js';

const CLIMB = 13;              // how fast it climbs (its pixels a second): slowly
const SWING = 26;              // how fast it swings (its pixels a second along the arc)
const PULL = 5;                // how far one pull of its arms takes it up or down a vine (its pixels)
const DUST = ['#E9E2D8', '#D8CFC2'];

// ---------- hanging by its arms ----------
// Its "hang" look (arms straight up, claws at the top, legs dangling), or another drawn the same
// way ("hug": curled up asleep), at the look's own size.
export function hangLook(me, name = 'hang') {
  const art = (me.look.design || me.design).body.variants[name].art;
  Object.assign(me.pose, { variant: name, legs: 'none', armL: 'none', armR: 'none', sit: false });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: me.face };
  snapShape(me);
}

// Back on its feet, as it stands.
export function standLook(me) {
  Object.assign(me.pose, { variant: null, legs: 'stand', armL: 'side', armR: 'side' });
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, bob: 0 });
  setShape(me, 'normal', 'front');
  snapShape(me);
}

// Hanging: its hands are at the top of its drawing (at me.x, as drawn: hanging under something it's
// drawn lower, me.jump), each claw this far from me.x (-1 left, 1 right). hangAt puts its hands at
// a point, its body below them, never lower than the floor (there it has pulled itself up).
const reach = me => me.shape.bh * me.s;
const claw = (me, side) => (-Math.floor(me.shape.bw / 2) + (side < 0 ? 1.5 : me.shape.bw - 1.5)) * me.s;
export const handsAt = me => ({ x: me.x, y: me.y - me.jump - reach(me) });
function hangAt(me, h) {
  me.x = h.x;
  me.y = Math.min(h.y + reach(me), floorY());
}

// Hanging under an underside (rest 'hang': hang.js) by its arms: the spot is where its hands are,
// so it's drawn its height lower than the spot (me.jump below zero).
export function hangUnder(me, look = 'hang') {
  hangLook(me, look);
  Object.assign(me, { rot: 0, rotAround: 'top', jump: -reach(me) });
}

// ---------- the vines ----------
// A pair of vines hanging from `top` (a claw's width either side of it) down to its claws, `k` of
// the way down while they come down or go back up (0 to 1).
function pairOf(me, top) {
  const pair = { k: 1 };
  const vine = side => {
    const from = { x: top.x + claw(me, side), y: top.y };
    return vineProp(me, from, () => {
      const h = handsAt(me), x = h.x + claw(me, side);
      return { x: lerp(from.x, x, pair.k), y: lerp(from.y, h.y, pair.k) };
    });
  };
  pair.vines = [vine(-1), vine(1)];
  pair.hold = on => { for (const v of pair.vines) v.free = !on; };
  pair.remove = () => { for (const v of pair.vines) props.delete(v); };
  return pair;
}

// The vines come down from `top` into its raised claws, and it takes hold.
async function vinesDown(g, top) {
  const pair = pairOf(g.me, top);
  pair.k = 0;
  await animate(700, g, t => { pair.k = easeOut(t); });
  pair.hold(true);
  await wait(250, g);
  return pair;
}

// It lets go, and they go back up (not awaited: it moves on meanwhile).
function vinesUp(g, pair) {
  pair.hold(false);
  const k0 = pair.k;
  animate(600, g, t => { pair.k = k0 * (1 - easeInOut(t)); }).catch(() => {}).finally(() => pair.remove());
}

// ---------- along the vines ----------
// Its hands go from where they are to `to` ([angle, length]: the vines' angle from straight down,
// and how far down them from `top`), in slow motion: climbing hand over hand, a pull at a time,
// and swinging smoothly. `lift`: how far it pulls itself up the vines in the middle of the way (so
// a swing doesn't take it into the floor). `scale`: the size it ends at (text is smaller).
async function along(g, top, [th1, r1], { lift = 0, scale = g.me.s } = {}) {
  const me = g.me, s0 = me.s, h = handsAt(me);
  const th0 = Math.atan2(h.x - top.x, h.y - top.y), r0 = Math.hypot(h.x - top.x, h.y - top.y);
  const arc = Math.abs(th1 - th0) * (r0 + r1) / 2, climb = Math.abs(r1 - r0) + 2 * lift;
  const ms = clamp(1000 * (arc / (SWING * s0) + climb / (CLIMB * s0)), 500, 9000);
  const pulls = Math.max(1, Math.round(climb / (PULL * s0)));
  await animate(ms, g, t => {
    // Hand over hand: a pull, a rest, a pull...
    const step = Math.min(pulls - 1, Math.floor(t * pulls)), pulled = (step + easeInOut(t * pulls - step)) / pulls;
    const th = lerp(th0, th1, easeInOut(t)), r = lerp(r0, r1, pulled) - lift * Math.sin(Math.PI * t);
    me.s = Math.round(lerp(s0, scale, t));
    hangAt(me, { x: top.x + r * Math.sin(th), y: top.y + r * Math.cos(th) });
  });
}
// The way to a point for its hands, from `top`, as along() takes it.
const toward = (top, b) => [Math.atan2(b.x - top.x, b.y - top.y), Math.hypot(b.x - top.x, b.y - top.y)];

// How far it has to pull itself up in the middle of a swing from `a` to `b` (its hands) under `top`
// to keep its feet out of the floor.
function liftFor(me, top, a, b) {
  const [th0, r0] = toward(top, a), [th1, r1] = toward(top, b), lowest = floorY() - 2 * me.s - reach(me);
  let lift = 0;
  for (let k = 0.1; k < 0.95; k += 0.1) {
    const y = top.y + lerp(r0, r1, k) * Math.cos(lerp(th0, th1, easeInOut(k)));
    lift = Math.max(lift, (y - lowest) / Math.max(0.3, Math.sin(Math.PI * k)));
  }
  return lift;
}

// Reaching up: it looks up and raises its arms (into its "hang" look, still on its feet).
async function reachUp(g) {
  const me = g.me;
  standLook(me);
  me.pose.eyes = 'up';
  await wait(350, g);
  hangLook(me);
  await wait(450, g);
}

// Where its hands are once it hangs with its feet at `pt`.
const handsOver = (me, pt) => ({ x: pt.x, y: pt.y - reach(me) });

// Down on its feet (where its feet are now), the vines going back up.
async function land(g, pair) {
  const me = g.me;
  vinesUp(g, pair);
  standLook(me);
  me.pose.eyes = 'center';
  pulse(me, 'squash');
  fx.burst(me.x, me.y, me.s, DUST, 5, 4, 0, 300);
  await wait(400, g);
}

// ---------- the ways ----------
// Up to `spot` (an edge above): the vines hang down from the edge; it climbs up to it and pulls
// itself up over it.
async function climbOnto(g, spot) {
  const me = g.me;
  await reachUp(g);
  const top = spotPoint(me, spot);
  if (!top) return;
  const pair = await vinesDown(g, top);
  await along(g, top, [0, 0]);
  vinesUp(g, pair);
  // Over the edge: on its feet just below it, arms up, and up it goes.
  const feet = me.y;
  standLook(me);
  me.y = feet;
  await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
}

// Down to `spot` (somewhere below): it lets itself over its own edge, holding on by its claws, and
// lowers itself down the vines that hang from there.
async function lowerTo(g, spot) {
  const me = g.me;
  standLook(me);
  me.pose.eyes = 'down';
  await wait(300, g);
  hangLook(me);
  const y0 = me.y;
  await animate(450, g, t => { me.y = y0 + reach(me) * easeInOut(t); });
  const top = handsAt(me), pair = pairOf(me, top);
  pair.hold(true);
  const end = spotPoint(me, spot);
  if (!end) { pair.remove(); return; }
  await along(g, top, toward(top, handsOver(me, end)), { scale: spotScale(me, spot) });
  await land(g, pair);
}

// Across to `spot`: the vines hang from high above the middle of the way, and it swings over.
async function swingTo(g, spot) {
  const me = g.me;
  await reachUp(g);
  const end = spotPoint(me, spot);
  if (!end) return;
  const a = handsAt(me), b = handsOver(me, end);
  const top = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - Math.max(30 * me.s, Math.abs(b.x - a.x) * 0.5) };
  const pair = await vinesDown(g, top);
  me.pose.eyes = b.x < a.x ? 'left' : 'right';
  await along(g, top, toward(top, b), { lift: liftFor(me, top, a, b), scale: spotScale(me, spot) });
  await land(g, pair);
}

// ---------- hanging under things ----------
// Something to hang from (an underside: hang.js) close above where it stands (`within` screen
// pixels), over the surface it's on and with room below for it to hang there, its feet clear of
// that surface. Null if there's none (or no undersides at all: a website).
export function hangAbove(me, within = 140 * me.s) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q) return null;
  const tall = ((me.look.design || me.design).body.variants.hang.art.length + 2) * me.s;
  for (let k = 0; k < 4; k++) {                      // (it picks among them at random, the closer the likelier)
    const spot = hangSpot(me, { near: { x: me.x, y: me.y - 30 * me.s }, within }), pt = spot && spotPoint(me, spot);
    if (!pt) return null;
    if (pt.x > q.x1 + 9 * me.s && pt.x < q.x2 - 9 * me.s && pt.y < me.y - tall) return spot;
  }
  return null;
}

// Up to hang from `spot` (an underside: hang.js), from where it stands below it: the vines hang
// down from there, it climbs up and takes hold, hanging by its arms.
export async function climbUp(g, spot) {
  const me = g.me;
  await reachUp(g);
  const top = spotPoint(me, spot);
  if (!top) return false;
  me.anchor = null; me.moving = true;
  const pair = await vinesDown(g, top);
  await along(g, top, [0, 0]);
  pair.remove();
  arrive(me, spot);
  hangUnder(me);
  return true;
}

// Hanging under something, back down: it lowers itself on vines from where it hangs to `spot`,
// else onto whatever is below it.
export async function climbDown(g, spot = null) {
  const me = g.me;
  if (me.anchor?.rest !== 'hang') return;
  const top = handsAt(me);
  Object.assign(me, { anchor: null, moving: true, jump: 0, rot: 0, rotAround: 'feet' });
  hangLook(me);
  hangAt(me, top);
  if (!spot || !spotPoint(me, spot)) {
    const below = surfaceBelow(me.x, me.y + 1);
    spot = { ledge: below.ledge, dx: clamp(me.x, below.g.x1, below.g.x2) - below.g.x1, rest: 'stand' };
  }
  const pair = pairOf(me, top);
  pair.hold(true);
  try {
    const end = spotPoint(me, spot);
    if (!end) { pair.remove(); return; }
    await along(g, top, toward(top, handsOver(me, end)), { scale: spotScale(me, spot) });
    await land(g, pair);
  } finally { me.moving = false; }
  if (spotPoint(me, spot)) arrive(me, spot);
}

// With nothing to hang under: the vines come down from high above, it pulls itself up them a little
// way and hangs there while `meanwhile(g, sway)` runs (sway(ms): a slow swing to and fro); then it
// lowers itself back down.
export async function hangFromVines(g, meanwhile) {
  const me = g.me, back = me.anchor && { ...me.anchor };
  await reachUp(g);
  const feet = { x: me.x, y: me.y }, top = { x: me.x, y: Math.max(-40 * me.s, me.y - 140 * me.s) };
  const pair = await vinesDown(g, top), r = handsOver(me, feet).y - top.y;
  me.anchor = null; me.moving = true;
  try {
    await along(g, top, [0, r - 8 * me.s]);
    me.pose.eyes = 'center';
    await meanwhile(g, ms => sway(g, top, ms));
    await along(g, top, [0, r]);
    await land(g, pair);
  } finally { me.moving = false; }
  if (back && spotPoint(me, back)) arrive(me, back);
}

// Hanging from vines from `top`, a slow swing to and fro, about `ms` long.
async function sway(g, top, ms) {
  const h = handsAt(g.me), r = Math.hypot(h.x - top.x, h.y - top.y);
  for (let i = Math.max(1, Math.round(ms / 1600)); i > 0; i--) await along(g, top, [(i % 2 ? 1 : -1) * 0.05, r]);
  await along(g, top, [0, r]);
}

export default {
  label: 'Climbs and swings on vines, in slow motion',
  async travel(spot, g) {
    const me = g.me, s = me.s, end = spotPoint(me, spot);
    if (!end) return;
    const dx = end.x - me.x, dy = end.y - me.y;
    try {
      if (Math.abs(dy) > 14 * s && Math.abs(dx) < Math.max(30 * s, Math.abs(dy) * 0.9)) await (dy < 0 ? climbOnto(g, spot) : lowerTo(g, spot));
      else if (Math.abs(dx) > 16 * s) await swingTo(g, spot);
      else await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
    } finally { standLook(me); }
  },
};
