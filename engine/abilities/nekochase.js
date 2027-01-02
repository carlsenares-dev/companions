// Chasing the pointer, the old desktop cat's whole life (Neko, after NEKO on 1980s Japanese PCs and
// the Mac, and its X11 port oneko). When the pointer idles or wanders slowly anywhere on its screen,
// it wakes with a start ("!") and runs after it, leaping from window to window (pointer-moves.js: chase).
// Once it's there it sits beside it, and while the pointer rests it does what the classic did: it
// washes its face, scratches behind its ear, yawns and curls up asleep, until the pointer moves on;
// then it wakes with a start and is off again. When the pointer is beyond the end of where it can go
// (past the edge of the screen, or of what it stands on), it stands up against the edge and
// sharpens its claws on it.
//
// A drawing without the cat's looks chases it the same way; by a resting pointer it looks about, gives a big yawn
// and nods off standing there.
//
// It keeps out of the way: while the person works with the pointer it sits and watches (asleep, it
// wakes and sits up), and when they work on a while it goes back to its own life. Asleep by a pointer nobody moves,
// it sleeps a good while, then gets up and goes about its day.

import { clockNow } from '../clock.js';
import { during, wait, rand, tick, isCurrent, Cancelled, stoppable } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { baseOf } from '../travel.js';
import { target, chase, eyesOn, halfWidth } from '../pointer-moves.js';
import { calm } from '../pointer.js';
import { sitUp, wash } from './nekowash.js';
import { scratch } from './nekoscratch.js';
import { yawn } from './nekoyawn.js';
import { curl, uncurl, breathe, zedsOf } from './nekonap.js';
import { overHead } from './anybody.js';

const MOVED = 10;                // its pixels: the pointer this far from where it settled has moved on
const WORK_ON = 6000;            // ms of the person working before it goes back to its own life
const LONG_NAP = [60, 150];      // seconds it sleeps by a pointer nobody moves before it gets up
const SHOWN = 14000;             // ms a Show me plays at most (one round: off to it, the routine, a short nap)

// Whether it has the cat's drawings (washing, scratching, curled up asleep, its claws on the edge).
const isCat = me => Object.hasOwn(me.design.body.variants || {}, 'sleep1');

// "!": it wakes with a start, eyes wide.
async function startle(g) {
  const me = g.me, s = me.s;
  me.pose.eyes = 'wide';
  fx.emit({ kind: 'sprite', art: BANG, x: me.x, y: (me.bbox?.t ?? me.y - 15 * s) - 3 * s, vy: -3 * s, life: 650, scale: Math.max(1, Math.round(s * 0.8)) });
  await wait(450, g);
  me.pose.eyes = 'center';
}

// Sitting there with its eyes on the pointer for ms.
async function watch(g, ms, shown) {
  const me = g.me;
  try {
    for (const t0 = clockNow(); clockNow() - t0 < ms;) {
      const p = target(me, shown);
      if (p) eyesOn(me, p);
      await tick(g);
    }
  } finally { me.pose.eyes = 'center'; }
}

// Up on its hind legs against the edge, facing `dir`, sharpening its claws (the classic's "togi":
// its "togi1" and "togi2" looks, the paws up and down) for about ms.
async function claws(g, dir, ms) {
  const me = g.me, p = me.pose, s = me.s, art = me.design.body.side.variants.togi1.art;
  setShape(me, 'side', 'side', dir);
  await wait(220, g);
  Object.assign(p, { legs: 'none' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face: dir };
  snapShape(me);
  try {
    for (const t0 = clockNow(); clockNow() - t0 < ms;) {
      p.variant = 'togi1'; await wait(110, g);
      p.variant = 'togi2'; await wait(110, g);
      if (Math.random() < 0.3) fx.emit({ kind: 'square', x: me.x + dir * 5 * s, y: me.y - 12 * s, vx: -dir * 3 * s, vy: 4 * s, life: 300, size: 0.4, color: '#B8AFA4', fade: 0.9 });
    }
  } finally {
    Object.assign(p, { variant: null, legs: 'stand' });
    setShape(me, 'side', 'side', dir);
    snapShape(me);
  }
  await wait(200, g);
}

// Which end of what it stands on the pointer is past, with it right there at that end (-1 left,
// 1 right), else 0.
function edgeToward(me, p) {
  const q = me.anchor && baseOf(me.anchor).geom(), s = me.s, end = 9 * s;
  if (!q) return 0;
  if (p.x < q.x1 + end && me.x - q.x1 < end + halfWidth(me) + 4 * s) return -1;
  if (p.x > q.x2 - end && q.x2 - me.x < end + halfWidth(me) + 4 * s) return 1;
  return 0;
}

// Any other drawing nods off as it stands: a look about, a big yawn, arms up, and its eyes fall shut.
async function nodOff(g, shown) {
  const me = g.me, p = me.pose;
  for (const e of ['left', 'right', 'center']) { p.eyes = e; await wait(shown ? 350 : rand(400, 800), g); }
  try {
    Object.assign(p, { armL: 'up', armR: 'up', eyes: 'closed' }); setShape(me, 'tall');
    await wait(900, g);
  } finally { Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' }); setShape(me, 'normal'); }
  p.eyes = 'closed';
  await wait(500, g);
}

// What it does by a resting pointer, each step until the pointer moves on (g is cut short then:
// core.js stoppable): it sits and looks, washes, scratches, yawns and curls up asleep. True when
// it slept its fill.
async function routine(g, shown) {
  const me = g.me, p = me.pose, cat = isCat(me);
  await sitUp(g);
  await watch(g, shown ? 500 : rand(900, 1700), shown);
  if (cat) {
    await during(g, 'nekowash', () => wash(g, shown ? 1 : 2));
    await watch(g, rand(300, 700), shown);
    const ms = shown ? 800 : rand(1000, 1600);
    await during(g, 'nekoscratch', () => scratch(g, ms));
    await during(g, 'nekoyawn', yawn);
    await curl(g);
  } else await nodOff(g, shown);
  const until = clockNow() + (shown ? 2500 : rand(...LONG_NAP) * 1000);
  me.sleeping = true;
  if (!cat) p.eyes = 'sleep';
  try {
    for (let nextZ = 0; clockNow() < until && !me.wakeRequest;) {
      await tick(g);
      const now = clockNow();
      if (cat) breathe(me, now); else p.breath = Math.floor(now / 1800) % 2 === 1;
      if (now > nextZ) { nextZ = now + 1700; const z = cat ? zedsOf(me) : overHead(me); fx.zed(z.x, z.y, me.s); }
    }
  } finally {
    me.sleeping = false; me.wakeRequest = false;
    if (!cat) Object.assign(p, { breath: false, eyes: 'center' });
  }
  await uncurl(g);
  return true;
}

async function play(g, { shown }) {
  const me = g.me, end = clockNow() + (shown ? SHOWN : 10 * 60000);
  let workedAt = null, sitting = false;
  await startle(g);
  while (clockNow() < end) {
    let p = target(me, shown);
    if (!p) break;                                           // the pointer left its screen
    // The person works with it: it sits and watches, out of the way; on a while, it leaves it be.
    if (!shown && !calm()) {
      workedAt ??= clockNow();
      if (clockNow() - workedAt > WORK_ON) break;
      if (!sitting) { await sitUp(g); sitting = true; }
      await watch(g, 250, shown);
      continue;
    }
    workedAt = null; sitting = false;
    if (!await chase(g, { far: true, shown, until: end })) {
      await sitUp(g); sitting = true;
      await watch(g, 600, shown);                            // (it can't get there just now: it watches)
      continue;
    }
    p = target(me, shown);
    if (!p) break;
    // The pointer past the end of what it stands on (the edge of the screen), and it's there at
    // that end: its claws on the edge.
    const edge = isCat(me) && edgeToward(me, p);
    if (edge) {
      await claws(g, edge, rand(1400, 2400));
      await sitUp(g);
      await watch(g, shown ? 400 : rand(1200, 2500), shown);
      if (shown) break;
      continue;
    }
    // By the pointer: its routine while the pointer rests, until it moves on or the person works.
    const at = { ...p }, busy = () => !shown && !calm();
    const over = () => {
      const q = target(me, shown);
      return !q || busy() || Math.hypot(q.x - at.x, q.y - at.y) > MOVED * me.s;
    };
    try {
      await routine(stoppable(g, over), shown);
      break;                                                 // it slept its fill: off about its day
    } catch (e) {
      if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
      me.sleeping = false;
      if (me.pose.variant?.startsWith('sleep')) await uncurl(g);
      if (target(me, shown) && !busy()) await startle(g);    // the pointer moved on: off again
    }
  }
  setShape(me, 'normal', 'front');
  me.pose.eyes = 'center';
}

export default {
  label: 'Chases pointer',
  // From anywhere on its screen, and soon again: it's its whole life (pointer.js).
  pointer: { size: 'medium', reach: 'screen', again: [4, 12], play },
};
