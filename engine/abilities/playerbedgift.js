// The player skins give somebody a bed (playerbed.js): their own stands, but there's someone asleep on the bare
// ground. So it takes another one out of its pocket, goes over with it on tiptoe and throws it under the sleeper, where it
// grows, very softly. That one stirs, and it stands very still. Then the blanket, and back on tiptoe into its own bed.
//
// It's all done in the skin's own nap, and nothing is done to the sleeper: the bed lifts it in the drawing alone
// (liftUp in companion.js). When that one wakes, is taken away or moves along with its window before the bed is
// finished, it won't be. A finished one is the sleeper's, whatever becomes of who gave it, until it wakes: then it's small
// again and gone. Made bigger or smaller meanwhile it still has one that fits: where that is no longer the whole bed, a pillow and a blanket.

import { clockNow } from '../clock.js';
import { animate, tick, wait, clamp, lerp, easeInOut, isCurrent, stoppable, Cancelled } from '../core.js';
import { cast, setShape, liftUp } from '../companion.js';
import { can, sleepStyle } from '../catalog.js';
import { playsFor } from '../plays-here.js';
import { baseOf } from '../travel.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { MATTRESS, TALL, FEET, bedUnder, sizeOn, sitsIn, roomOf, roomFor, makeBed } from './playerbedparts.js';
import { look, handsOf, meanwhile } from './playerbox.js';
import { takesOut, putsDown, hops, armTo, bedOf, givesBed, booked } from './playerbedtime.js';

const NEAR = 60;                 // it gives nobody one farther off (its pixels)
const WIDEST = 20;               // nor one half as wide as that: no bed is so big
const PATIENCE = 4500;           // ms it waits for somebody to be asleep
const STEP = 3.4, EACH = 150, STILL = 70;            // on tiptoe: a step (its pixels), how long that takes, and then a moment without a sound (ms)
const DOOR = 6;                  // so far beside its own bed it gets out and in

// ---------- to whom ----------
// Somebody who sleeps as one without a way of its own does (one that has one lies in its hoard, its shell or its lamp): standing there, or
// sitting on an edge. Some of those have a bed: then only when it doesn't get that out tonight, and never where its person has switched beds off for it.
const bare = o => (sleepStyle(o.design) === 'sit' || (sleepStyle(o.design) === 'bed' && can(o, 'bed'))) && !playsFor(o.design)?.playNow(o, 'sleep')
  && !o.bed && !bedOf(o) && !booked(o) && ['stand', 'sit'].includes(o.anchor?.rest);
const goes = (me, o) => o !== me && o.napping && bare(o) && baseOf(o.anchor) === baseOf(me.anchor) && Math.abs(o.x - me.x) <= NEAR * me.s && sizeOn(me, o, baseOf(me.anchor)).half <= WIDEST;
// The nearest one on its surface that sleeps so, or is just about to. Null where companions don't get together (a host's choice).
export function sleeperFor(me) {
  if (gatherings().wait === Infinity || !me.anchor) return null;
  return cast.filter(o => goes(me, o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] ?? null;
}
// What one of that size gets, its foot end to the side d: a whole bed, or a pillow and a blanket.
// lift: how high that lifts it, high: how high the blanket goes on it (its maker's pixels).
function whole(size, d) {
  const { half, body, legs } = size, lift = Math.max(1, sitsIn(size).up - legs, MATTRESS + 1 - legs);
  return { ...bedUnder(half, d), half, lift, high: clamp(Math.round(lift + legs + 0.25 * body), 9, 16) };
}
function onGround({ half, body, legs }, d, { anchor }) {
  const sits = anchor.rest === 'sit', foot = sits ? 0 : legs;
  return { ...bedUnder(half, d, { bare: true, up: foot + 0.62 * body - 4 }), half, lift: 0, high: clamp(Math.round(foot + 0.35 * body), 4, 10), hangs: sits ? 3.6 : 0 };
}
// The whole one where there's room for it under o, its foot end to the other side if need be.
function planFor(me, o, d) {
  const size = sizeOn(me, o, baseOf(o.anchor));
  if (o.anchor.rest !== 'sit') for (const dir of [d, -d]) {
    const plan = whole(size, dir), [l, r] = roomOf(plan), spot = roomFor(me, l, r, Math.max(TALL, plan.lift + size.legs + size.body) + 1, [o], o.x);
    if (spot && Math.abs(spot.x - o.x) <= 1) return plan;
  }
  return onGround(size, d, o);
}

// ---------- the bed it gets ----------
//   lift, stir    how high it lifts its sleeper, and that one's stirring
//   given         it's finished
//   fits()        whether it can still be: its sleeper sleeps on where it did, as big as it was, and the surface hasn't moved
// It's as big as it was made, wherever its maker goes and whatever size that one has there.
function gift(me, o, d) {
  const ledge = baseOf(o.anchor), q0 = ledge.geom(), plan = planFor(me, o, d), bed = givesBed(o, makeBed(me, { ledge, x: o.x }, plan)), gen = o.gen, { breaks } = bed;
  bed.staysSo();
  const its = { who: o, k: 0, c: plan.guest, half: plan.half, high: plan.high }, size = () => sizeOn(me, o, bed.ledge, bed.s);
  let { k } = size();
  bed.under.push(its);
  Object.assign(bed, { lift: 0, stir: 0, most: plan.lift, given: false });
  const lies = () => o.gen === gen && !o.held && !!o.anchor;
  bed.fits = () => { const q = bed.ledge.geom(); return props.has(bed) && !bed.going && lies() && o.sleeping && size().k === k && !!q && Math.abs(q.x1 - q0.x1) <= 1 && Math.abs(q.y - q0.y) <= 1; };
  bed.breaks = () => { liftUp(o, 0); breaks(); };
  // Its sleeper is of another size now. As long as that one fits between the boards they stay; else it has a pillow and a blanket.
  function fitsAnew() {
    const is = size(), boards = !bed.bare && is.half <= Math.min(its.c, bed.inside - its.c), next = boards ? whole(is, bed.dir) : onGround(is, bed.dir, o);
    if (!boards) { bed.becomes(next); its.c = next.guest; }
    Object.assign(its, { half: next.half, high: next.high });
    bed.lift = next.lift; k = is.k;
  }
  bed.each = () => {
    if (!lies()) { bed.breaks(); return; }
    if (o.sleeping) {
      if (bed.given && size().k !== k) fitsAnew();
      liftUp(o, (bed.lift + bed.stir) * bed.s); bed.calm = bed.given;
      return;
    }
    // It's awake: down it comes, softly.
    const t0 = clockNow(), high = bed.lift * bed.s;
    bed.packs();
    bed.each = now => liftUp(o, lies() ? high * (1 - easeInOut(clamp((now - t0) / 260, 0, 1))) : 0);
  };
  return bed;
}

// ---------- the way there ----------
const HOLDS = 2.5;               // its arm, with the tiny bed on it
// Where it gets out of its own bed and in again.
const besideOf = (own, d) => own.at().x + d * ((d > 0 ? own.r : -own.l) + DOOR) * own.s;
// Step by step to x() on screen, without a sound.
async function tiptoe(g, x, { fast = 1 } = {}) {
  const me = g.me, p = me.pose, s = me.s, dir = Math.sign(x() - me.x) || 1, base = baseOf(me.anchor), n = Math.max(1, Math.round(Math.abs(x() - me.x) / (STEP * s)));
  setShape(me, 'side', 'side', dir); look(me, dir);
  await wait(130, g);
  me.moving = true;
  try {
    for (let k = 0; k < n; k++) {
      const x0 = me.x, to = lerp(x0, x(), 1 / (n - k)), from = k * Math.PI;
      p.legs = 'walk';
      await animate(EACH / fast, g, t => { me.x = lerp(x0, to, easeInOut(t)); me.jump = 1.6 * s * Math.sin(t * Math.PI); p.stride = from + Math.PI * t; });
      me.jump = 0;
      await wait(STILL / fast, g);
    }
  } finally {
    Object.assign(me, { moving: false, jump: 0 }); Object.assign(p, { legs: 'stand', stride: 0 });
    const q = base.geom();
    if (q && me.anchor) me.anchor = { ledge: base, dx: me.x - q.x1, rest: 'stand' };
  }
}

// All of it, from its own bed to the blanket. h: good only as long as the bed can be finished.
async function brings(h, own, bed, d) {
  const me = h.me, p = me.pose, arm = armTo(d);
  const near = d > 0 ? -bed.l : bed.r, there = () => bed.at().x - d * (near + DOOR) * bed.s, beside = () => besideOf(own, d);
  try {
    // Another one, on its hand.
    await takesOut(h, bed, d);
    await wait(260, h);
    await hops(h, own, Math.sign(there() - beside()) === d ? beside : there, 0);         // (it's close by: straight there)
    handsOf(me, HOLDS);
    await tiptoe(h, there);
    setShape(me, 'normal', 'front'); handsOf(me, 'side'); p[arm] = HOLDS; look(me, d);
    await wait(260, h);
    await putsDown(h, bed, d, { ms: 320, over: 3 });
    await wait(200, h);
    // Very softly.
    const grows = meanwhile(bed.grow(h, { ms: 620, soft: true }));
    await animate(620, h, t => { bed.lift = bed.most * easeInOut(clamp(t * 1.4 - 0.4, 0, 1)); });
    await grows;
    // It stirs! Nobody's here.
    p.eyes = 'wide';
    await animate(420, h, t => { bed.stir = 1.3 * Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t); });
    bed.stir = 0;
    await wait(620, h);
    look(me, d);
    // And the blanket, very gently.
    const [q] = bed.under;
    await animate(180, h, t => { p[arm] = lerp(0.3, 1.4, t); });
    await animate(620, h, t => { q.k = easeInOut(t); p[arm] = 1.4 + 0.9 * Math.sin(t * Math.PI); });
    await animate(140, h, t => { p[arm] = lerp(1.4, 0.2, t); });
    bed.given = true;
  } finally { if (!bed.given) bed.breaks(); }
}

// Its own bed stands, and it stands in it, as it does afterwards. o: whom sleeperFor found.
export async function give(g, own, o) {
  const me = g.me, p = me.pose, d = Math.sign(o.x - me.x) || 1, sleeps = () => o.sleeping && goes(me, o), up = me.jump;
  look(me, d);
  for (const t0 = clockNow(); !sleeps(); await tick(g)) if (clockNow() - t0 > PATIENCE || !goes(me, o)) { look(me, 0); return; }
  // Asleep, just like that? On the ground?
  await wait(420, g);
  look(me, 0); await wait(200, g); look(me, d);
  await wait(260, g);
  if (!sleeps()) return;
  const bed = gift(me, o, -d);
  try { await brings(stoppable(g, () => !bed.given && !bed.fits()), own, bed, d); } catch (e) { if (!(e instanceof Cancelled) || !isCurrent(g)) throw e; }
  handsOf(me, 'side'); look(me, d);
  if (bed.given) { await wait(180, g); p.eyes = 'closed'; await wait(260, g); look(me, d); await wait(300, g); }
  else { p.armsFront = false; me.jump = Math.min(me.jump, up); p.eyes = 'wide'; await wait(320, g); look(me, d); await wait(260, g); }          // Oh. Up already.
  // Now itself.
  const beside = () => besideOf(own, d), onIt = () => own.at().x + own.xOf(FEET) * own.s;
  if (Math.sign(beside() - me.x) === -d && Math.abs(beside() - me.x) > 2 * me.s) await tiptoe(g, beside, { fast: 1.5 });
  setShape(me, 'normal', 'front'); look(me, -d);
  if (Math.abs(me.x - onIt()) > me.s || me.jump < up) await hops(g, own, onIt, up / me.s, { over: 9 });
  me.jump = up; handsOf(me, 'side'); look(me, 0);
}
