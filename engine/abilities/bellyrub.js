// Belly scratches for Cerberus (Persephone): she calls, and the hound of the underworld comes
// bounding over, sits down at her feet and rolls over onto its back, legs in the air. She bends down
// and scratches its bellies; it wriggles, legs paddling with joy, hearts rising. Then it rolls back
// onto its feet, gives a happy hop and trots off.
//
// The Cerberus companion comes when it's on screen and free (hooks.playWith); otherwise one comes
// up for the moment out of a ring of her flowers and goes back down the same way (a puppet:
// cerberuscall.js). Only what every companion has (where it is, walking, turning, its legs).

import { modeOf } from '../modes.js';
import { clockNow } from '../clock.js';
import { wait, animate, lerp, rand, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse, scaleOf } from '../companion.js';
import { travelTo, arrive, baseOf } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { designFor } from '../abilities.js';
import * as fx from '../particles.js';
import { EMPTY } from './weapons.js';
import { puppet } from './cerberuscall.js';
import { ring, petals } from './blossoms.js';
import { comeBeside, free, roomBeside } from './gatherflowers.js';

const BESIDE = 19;               // where the hound lies, its middle this far from hers (her pixels)
const AGAIN = 120000;            // on her own, at most one meeting in this long (ms)
const cerberus = designFor('cerberus');

// Turned `a` (0: on its feet, PI: on its back) round its feet, and lifted so its back stays on the
// ground; its tail swings back out of the way.
function rolled(C, a, face) {
  C.rot = -face * a;
  C.jump = ((1 - Math.cos(a)) / 2) * (C.shape.bh + C.shape.leg) * C.s;
  C.pose.tail = 1.2 * Math.sin(a / 2);
}
// Onto its back (C on its token gC): it turns over sideways, legs kicking, till they're in the air.
async function rollOver(gC, face) {
  const C = gC.me, p = C.pose;
  setShape(C, 'side', 'side', face);
  await wait(300, gC);
  Object.assign(p, { legs: 'walk', stride: 0 });
  await animate(420, gC, t => { rolled(C, Math.PI * easeInOut(t), face); p.stride = t * 6; });
  pulse(C, 'sideSquash');
}
// ...and back onto its feet, rolling on round the same way, with a happy hop.
async function rollBack(gC, face) {
  const C = gC.me, p = C.pose, s = C.s;
  await animate(380, gC, t => { rolled(C, Math.PI * (1 + easeInOut(t)), face); p.stride += 0.3; });
  Object.assign(C, { rot: 0, jump: 0 });
  p.tail = 0;
  Object.assign(p, { legs: 'stand', stride: 0 });
  pulse(C, 'sideSquash');
  await wait(120, gC);
  await animate(320, gC, t => { C.jump = Math.sin(Math.PI * t) * 5 * s; });
  C.jump = 0;
}

// The scratching: she bends over it (P on gP, C on gC; side: which side of her it lies), her hand
// working at its bellies; it wriggles, legs paddling, and hearts rise.
async function scratch(gP, gC, side) {
  const P = gP.me, C = gC.me, pp = P.pose, s = P.s, arm = side > 0 ? 'armR' : 'armL', base = C.rot;
  if (arm === 'armR') pp.grip = EMPTY;
  pp.eyes = side > 0 ? 'right' : 'left';
  P.target = { ...P.shapes.squash, view: 'front', face: P.face };
  await animate(260, gP, t => { pp[arm] = lerp(0, 1.1, easeOut(t)); });
  let nextHeart = 0;
  const t0 = clockNow();
  await animate(2200, gP, t => {
    const now = clockNow();
    pp[arm] = 1.1 + Math.sin(now / 55) * 0.16;                     // scratch, scratch
    C.rot = base + Math.sin(now / 160) * 0.07;                     // it wriggles...
    C.pose.stride += 0.35;                                          // ...legs paddling
    if (now > nextHeart) { nextHeart = now + 520; fx.heart(C.x + rand(-4, 4) * s, C.y - 12 * s, s); }
    if (t > 0.5 && now - t0 > 1200) pp.eyes = 'closed';
  });
  C.rot = base;
  setShape(P, 'normal', 'front');
  Object.assign(pp, { [arm]: 'side', grip: null, eyes: 'center' });
}

// The real Cerberus: she calls, it comes and lies down at her side.
export async function withCerberus(gP, gC) {
  const P = gP.me, C = gC.me;
  P.pose.eyes = C.x < P.x ? 'left' : 'right';
  pulse(P, 'stretch');
  fx.star(P.x, (P.bbox?.t ?? P.y - 17 * P.s) - P.s, 360);
  const side = await comeBeside(gC, gP, BESIDE);
  if (!side) return;
  try {
    await rollOver(gC, -side);
    await scratch(gP, gC, side);
    await rollBack(gC, -side);
    // Off it trots.
    const q = baseOf(C.anchor).geom();
    if (q) await travelTo({ ledge: baseOf(C.anchor), dx: Math.max(9 * C.s, Math.min(q.x2 - q.x1 - 9 * C.s, C.x + side * 14 * C.s - q.x1)), rest: 'stand' }, gC, 'walk');
  } finally {
    Object.assign(C, { rot: 0, jump: 0 });
    Object.assign(C.pose, { legs: 'stand', stride: 0, tail: 0 });
  }
  setShape(C, 'normal', 'front');
}

// Without it: one comes up out of a ring of her flowers, and goes back down.
async function calledUp(g) {
  const me = g.me, s = me.s, design = cerberus(), ledge = me.anchor ? baseOf(me.anchor) : null, q = ledge?.geom();
  if (!design || !q) return;
  const side = me.x + (BESIDE + 12) * s < q.x2 ? 1 : me.x - (BESIDE + 12) * s > q.x1 ? -1 : 0;
  if (!side) return;
  if (hooks.makeRoom?.([me, { x: me.x + side * BESIDE * s, y: me.y }], 16 * s) === false) return;
  const x = me.x + side * BESIDE * s, pup = puppet(g, design, Math.min(scaleOf(me), s)), C = pup.c;
  let blooms = null;
  try {
    arrive(C, { ledge, dx: x - q.x1, rest: 'stand' });
    Object.assign(C, { sink: 1 });
    setShape(C, 'side', 'side', -side);
    C.view = 'side'; C.face = -side; C.shape = { ...C.shapes.side };
    // She calls; up it comes among her flowers.
    me.pose.eyes = side > 0 ? 'right' : 'left';
    pulse(me, 'stretch');
    blooms = ring(me, x, q.y, { ledge, n: 6, w: 10, grow: 300, stagger: 200 });
    await wait(500, g);
    await animate(700, g, t => { C.sink = 1 - easeOut(t); });
    C.sink = 0;
    petals(me, x, q.y - 4 * s, { n: 8, vy: -10, spread: 9 });
    blooms.wiltAll(500); blooms = null;
    await wait(300, g);
    await rollOver(pup.gC, -side);
    await scratch(g, pup.gC, side);
    await rollBack(pup.gC, -side);
    await wait(300, g);
    // And back down it goes.
    blooms = ring(me, x, q.y, { ledge, n: 6, w: 10, grow: 300, stagger: 200 });
    await wait(400, g);
    await animate(600, g, t => { C.sink = easeInOut(t); });
    blooms.wiltAll(500); blooms = null;
  } finally {
    pup.remove();
    blooms?.end();
    Object.assign(me.pose, { armL: 'side', armR: 'side', grip: null, eyes: 'center' });
  }
}

export default {
  label: "Pets Cerberus",
  size: ['big', 'medium'],
  async idle(g) {
    const me = g.me, hound = cast.find(o => o.design.id === 'cerberus' && free(me, o));
    if (!me.anchor || me.anchor.rest === 'lean') return;
    const due = !me.idle || clockNow() - (me.scratchedAt ?? -Infinity) > AGAIN;
    if (hound && due && (!modeOf(me) || roomBeside(hound, me, BESIDE, 0, me)) && hooks.playWith?.(me, [hound], ([gP, gC]) => withCerberus(gP, gC))) { me.scratchedAt = clockNow(); return; }   // together from here
    if (cast.some(o => o.design.id === 'cerberus' && o.alpha > 0.5)) return;     // (it's here, but busy: no second one)
    standHere(me);
    setShape(me, 'normal', 'front');
    await calledUp(g);
  },
};
