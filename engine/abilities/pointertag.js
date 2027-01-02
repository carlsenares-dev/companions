// Playing tag with the real pointer, its big sibling (Cursor). When the pointer idles or wanders
// slowly, it perks up, points its tip at it and comes over (warping, if it's far: pointer.js
// chase). While the pointer wanders it shadows it along what it stands on, its tip always on it;
// then it taps it, a click between them, "Tag!", and dashes off a little way and looks back: now
// the pointer is "it". Come after it and it dodges away (warping off when there's no more room);
// catch it (the pointer right on it) and "You got me!": its turn again, and it tags you back. A
// pointer that just rests there it waves goodbye to.
//
// It keeps out of the way like everyone (pointer.js): it never goes where the pointer is, only
// beside it, and when the person works with the pointer it stops at once.
//
// Anybody can play it: one that is no pointer itself leans toward it instead of aiming a tip, goes every
// way on its own legs, and rocks goodbye with an arm up.

import { clockNow } from '../clock.js';
import { wait, animate, tick, lerp, clamp, rand, chance } from '../core.js';
import { heightOf, spotPoint, pulse } from '../companion.js';
import { say } from '../speech.js';
import { travelTo, baseOf } from '../travel.js';
import { visibleOn, FLOOR, restsOnFloor } from '../world.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { target, chase, eyesOn, halfWidth } from '../pointer-moves.js';
import { calm, distanceTo, clearOf, restingFor } from '../pointer.js';
import { clickRing, tipOf, become, asArrow } from './cursorshapes.js';

const SHADOW = 4000;             // ms it shadows a wandering pointer, at most
const IT = 5000;                 // ms it waits for the pointer to come after it
const DODGE = 16;                // its pixels: a pointer this close, coming at it, it dodges
const ROUNDS = 3;                // tags at most, back and forth

// Whether it is a pointer itself: it warps as one.
const isPointer = me => [me.design.moves?.travel].flat().includes('pointerwarp');

// Its tip turned a little toward the point (a smooth turn of the whole drawing, around its
// middle): the arrow's tip points up and to the left, so it leans that much less or more.
function aim(me, p, k = 0.2) {
  eyesOn(me, p);
  if (!isPointer(me)) { me.rot = lerp(me.rot, (Math.sign(p.x - me.x) || 1) * 0.06, k); return; }
  const cx = me.x, cy = me.y - heightOf(me) / 2, tip = Math.atan2(-1.6, -1);
  let a = Math.atan2(p.y - cy, p.x - cx) - tip;
  a = Math.atan2(Math.sin(a), Math.cos(a));
  me.rotAround = 'center';
  me.rot = lerp(me.rot, clamp(a, -0.35, 0.35), k);
}
async function straighten(g) {
  const me = g.me, r0 = me.rot;
  await animate(160, g, t => { me.rot = r0 * (1 - t); });
  me.rot = 0; me.rotAround = 'feet';
}

// Watches the pointer (aiming at it) for up to ms, until done(q) says so; the pointer or null.
async function watch(g, ms, shown, done = () => false) {
  const me = g.me;
  for (const t0 = clockNow(); clockNow() - t0 < ms;) {
    await tick(g);
    const q = target(me, shown);
    if (!q || (!shown && !calm())) return null;
    aim(me, q);
    if (done(q)) return q;
  }
  return target(me, shown);
}

// A spot along what it stands on, `way` of its pixels from where it is (toward `dir`), if there's room.
function along(me, dir, way) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), s = me.s, half = Math.max(9 * s, halfWidth(me));
  if (!q || q.at || q.x2 - q.x1 < 2 * half) return null;
  const x = clamp(me.x + dir * way * s, q.x1 + half, q.x2 - half);
  if (Math.abs(x - me.x) < (way / 2) * s || !visibleOn(base, x, q.y, s) || (base === FLOOR && !restsOnFloor(x - half, x + half))) return null;
  return { ledge: base, dx: x - q.x1, rest: 'stand' };
}

// Away from the pointer: along what it stands on in a hurry, or, with no room left, a warp off.
async function dodge(g, p) {
  const me = g.me, dir = Math.sign(me.x - p.x) || 1;
  const spot = along(me, dir, rand(14, 22)) || along(me, -dir, 30);
  me.hurry = true;
  try { if (spot) await travelTo(spot, g, isPointer(me) && Math.abs(spotPoint(me, spot).x - me.x) > 30 * me.s ? 'pointerwarp' : 'walk'); } finally { me.hurry = false; }
}

// Tag: a little hop toward it and a click between them (never on it), "Tag!".
async function tag(g, p) {
  const me = g.me, s = me.s, b = me.bbox;
  const tip = isPointer(me) || !b ? tipOf(me) : { x: clamp(p.x, b.l, b.r), y: clamp(p.y, b.t, b.b) };   // (the side of it nearest the pointer)
  pulse(me, 'squash');
  await animate(260, g, t => { me.jump = 4 * 2.5 * s * t * (1 - t); aim(me, p, 0.3); });
  me.jump = 0;
  clickRing(lerp(tip.x, p.x, 0.5), lerp(tip.y, p.y, 0.5), s, { double: true });
  await straighten(g);
  await say(g, 'Tag!', 700);
}

// The game, round by round: over to it, a while shadowing it as it wanders (its tip on it all the
// way), a tag, and off it dashes and looks back. True when it ends of its own accord (then it
// waves goodbye), false when it stops at once: the person works with the pointer, or it went.
async function game(g, shown, end) {
  const me = g.me, s = me.s;
  let p;
  for (let round = 0; round < ROUNDS && clockNow() < end; round++) {
    const shadowUntil = clockNow() + (round ? 0 : SHADOW);
    do {
      if (!await chase(g, { far: true, shown, until: end })) return shown || calm();   // (it can't get to it just now)
      p = await watch(g, 350, shown);
      if (!p) return false;
    } while (clockNow() < shadowUntil && !shown && restingFor() < 600);
    await tag(g, p);
    // Off it dashes, and looks back: the pointer is "it".
    await dodge(g, p);
    let caught = false;
    const t0 = clockNow();
    while (clockNow() - t0 < IT && !caught) {
      const q = await watch(g, IT - (clockNow() - t0), shown, q2 => distanceTo(me, q2) < DODGE * s);
      if (!q) return false;
      if (distanceTo(me, q) <= clearOf(me)) caught = true;          // right on it
      else if (distanceTo(me, q) < DODGE * s) {
        if (chance(0.25)) caught = true;                              // too slow, this time
        else await dodge(g, q);
      } else break;                                                   // it waited long enough
    }
    if (!caught) return true;
    // Caught: its turn again.
    fx.emit({ kind: 'sprite', art: BANG, x: me.x, y: (me.bbox?.t ?? me.y - 20 * s) - 3 * s, vy: -3 * s, life: 650, scale: Math.max(1, Math.round(s * 0.8)) });
    await straighten(g);
    await say(g, 'You got me!', 900);
  }
  return true;
}

async function play(g, { shown }) {
  const me = g.me, end = clockNow() + (shown ? 20000 : 40000);
  if (!target(me, shown)) return;
  // It perks up and points at it.
  pulse(me, 'stretch');
  await watch(g, 500, shown);
  try {
    if (await game(g, shown, end)) {
      // Goodbye: a wave of the hand.
      await straighten(g);
      const wave = isPointer(me) ? 0.28 : 0.1;
      if (isPointer(me)) become(me, 'hand'); else me.pose.armR = 'up';
      const p = target(me, shown);
      if (p) eyesOn(me, p);
      await animate(1100, g, t => { me.rot = wave * Math.sin(t * Math.PI * 4) * Math.sin(Math.PI * t); });
    }
  } finally {
    me.rot = 0; me.rotAround = 'feet'; me.pose.eyes = 'center'; me.pose.armR = 'side';
    asArrow(me);
  }
  await wait(200, g);
}

export default {
  label: 'Catches pointer',
  pointer: { size: 'big', reach: 'screen', again: [45, 120], play },
};
