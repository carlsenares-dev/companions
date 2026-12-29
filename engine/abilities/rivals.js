// Athena and Ares, the old rivals: the goddess of war fought wisely and the god of its fury, who
// clashed at Troy (in the Iliad she fells him with a boundary stone). With Ares on screen and free,
// she calls him out. Most often they spar: face to face, spear against shield, a thrust each way,
// a clang each time, then both at once with a great clang that throws them apart; neither wins.
// Their spears cross in a grudging salute, a "hmph" from him, and they turn their backs. Now
// and then they only glare at each other, anger flaring, and turn their backs with a toss of the
// head. Without him she drills alone: a thrust or two at the air, a twirl of the spear, a salute.
//
// Playing with Ares needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, a pose, its right arm): it works whatever Ares carries.

import { modeOf } from '../modes.js';
import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, chance, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { weaponOf, itemPx, reachOf, holdAt, carryAngle, shove } from './weapons.js';
import { sparkle } from './starlight.js';

const GAP = 22;                 // between the two of them, face to face (her pixels)
const SHIELD = 6;               // its shield's face, this far ahead of its middle
const AGAIN = 120000;           // on her own, at most one meeting with Ares in this long (ms)
const CLANG = ['#FFFFFF', '#FFF1C1', '#FFD54A', '#C9D3E0'];
const LEVEL = Math.PI / 2 + 0.1;     // a spear levelled at the other
const SALUTE = [2.5, 0.75];          // the salute: the arm's turn up and forward, the spear leaning toward the other
const ANGER = sprite(`
.R.R.
RR.RR
.....
RR.RR
.R.R.
`, { R: '#E8343F' }, -2, -2);

// Free to play: on screen, standing somewhere, not busy.
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && !o.moving && !o.held && !o.sleeping && !o.atHome && !o.dancing;
const at = (ledge, x) => { const q = ledge.geom(); return q && { ledge, dx: x - q.x1, rest: 'stand' }; };
const both = (...runs) => { runs.forEach(r => r.catch(() => {})); return Promise.all(runs); };
const above = me => ({ x: me.x, y: (me.bbox ? me.bbox.t : me.y - 22 * me.s) - 3 * me.s });

// Its spear levelled at the other (dir), drawn back, driven forward a step (so far that it meets the other's shield: a
// short spear takes a longer one) and back again.
async function lunge(g, dir) {
  const me = g.me, p = me.pose, a0 = carryAngle(me), s = me.s, step = clamp(GAP - SHIELD - 1 - reachOf(itemPx(me, weaponOf(me))), 2, 5);
  p.grip = weaponOf(me);
  try {
    await animate(160, g, t => holdAt(me, lerp(0, -0.2, t), lerp(a0, LEVEL, easeOut(t))));
    await shove(g, me.x + dir * step * s, 120, t => t * t, t => holdAt(me, lerp(-0.2, 0.9, t * t), LEVEL));
    await wait(140, g);
    await shove(g, me.x - dir * step * s, 220, easeInOut, t => holdAt(me, lerp(0.9, 0, t), lerp(LEVEL, a0, t)));
  } finally { Object.assign(p, { grip: null, wrist: 0, armR: 'side' }); }
}

// Braced for the other's thrust: down behind its shield (its guard, if its side view has one).
async function parry(g, ms) {
  const me = g.me, p = me.pose, guard = !!me.design.body.side?.variants?.guard;
  if (guard) p.variant = 'guard';
  await wait(ms * 0.55, g);
  pulse(me, 'sideSquash');
  await wait(ms * 0.45, g);
  p.variant = null;
}

// A clang where a spear meets a shield: in front of `def` (or between them), at chest height.
function clang(A, B, big = false, def = null) {
  const s = A.s, x = def ? def.x + Math.sign((def === A ? B : A).x - def.x) * SHIELD * s : (A.x + B.x) / 2, y = Math.min(A.y, B.y) - 7 * s;
  fx.burst(x, y, s, CLANG, big ? 18 : 10, big ? 16 : 11, 0, big ? 460 : 320);
  fx.star(x, y - 2 * s, 380);
  if (big) fx.star(x + 3 * s, y + 2 * s, 320);
}

function meeting(A, B) {
  const s = A.s;
  const base = A.anchor && baseOf(A.anchor), q = base?.geom();
  if (!q || !fits(B, base)) return null;
  const from = Math.sign(B.x - A.x) || 1, room = k => A.x + k * GAP * s > q.x1 + 9 * s && A.x + k * GAP * s < q.x2 - 9 * s;
  const side = [from, -from].find(room);
  if (!side) return null;
  return canMakeRoom([A, B, { x: A.x + side * GAP * s, y: A.y }], 14 * s) ? { base, side } : null;
}

// Ares comes over to face her on her surface: which side of her he's on, or 0. (Medusa has Athena
// come over the same way: reflection.js.)
export async function faceOff(gA, gB) {
  const A = gA.me, B = gB.me, s = A.s;
  standHere(A); standHere(B);
  const place = meeting(A, B);
  if (!place) return 0;
  const { base, side } = place;
  if (hooks.makeRoom?.([A, B, { x: A.x + side * GAP * s, y: A.y }], 14 * s) === false) return 0;
  A.pose.eyes = side > 0 ? 'right' : 'left';
  await travelTo(at(base, A.x + side * GAP * s), gB);
  if (!B.anchor || baseOf(B.anchor).id !== base.id) return 0;
  setShape(A, 'side', 'side', side); setShape(B, 'side', 'side', -side);
  await wait(450, gA);
  return side;
}

// They turn their backs on each other and walk a few steps apart.
async function partWays(gA, gB, side) {
  const A = gA.me, B = gB.me, s = A.s, base = baseOf(A.anchor);
  setShape(A, 'side', 'side', -side); setShape(B, 'side', 'side', side);
  fx.puff(B.x + side * 3 * s, B.y - (B.shape.bh + B.shape.leg - 3) * s, s * 0.5);   // hmph
  await wait(350, gA);
  await both(travelTo(at(base, A.x - side * 8 * s), gA, 'walk'), travelTo(at(base, B.x + side * 8 * s), gB, 'walk'));
}

// The bout: a thrust each way, then both at once; no winner, and a grudging salute.
export async function spar(gA, gB) {
  const A = gA.me, B = gB.me, s = A.s;
  const side = await faceOff(gA, gB);
  if (!side) return;
  try {
    for (const [atk, def, dir] of [[gA, gB, side], [gB, gA, -side], [gA, gB, side]]) {
      const hit = (async () => { await wait(330, atk); clang(A, B, false, def.me); })();
      await both(lunge(atk, dir), parry(def, 520), hit);
      await wait(250, gA);
    }
    // Both at once: a great clang that throws them apart.
    const big = (async () => { await wait(300, gA); clang(A, B, true); pulse(A, 'sideSquash'); pulse(B, 'sideSquash'); })();
    await both(lunge(gA, side), lunge(gB, -side), big);
    await both(shove(gA, A.x - side * 3 * s, 200, easeOut), shove(gB, B.x + side * 3 * s, 200, easeOut));
    await wait(500, gA);
    // Neither has won. A grudging salute: their spears raised, crossed over the middle.
    for (const [g, dir] of [[gA, side], [gB, -side]]) { g.me.pose.grip = weaponOf(g.me); g.me.pose.eyes = dir > 0 ? 'right' : 'left'; }
    await both(...[gA, gB].map(g => animate(320, g, t => holdAt(g.me, lerp(0, SALUTE[0], easeOut(t)), lerp(carryAngle(g.me), SALUTE[1], easeOut(t))))));
    sparkle(A, (A.x + B.x) / 2, Math.min(A.y, B.y) - 21 * s, 6, 3);
    await wait(800, gA);
    await both(...[gA, gB].map(g => animate(260, g, t => holdAt(g.me, lerp(SALUTE[0], 0, easeInOut(t)), lerp(SALUTE[1], carryAngle(g.me), t)))));
  } finally {
    for (const me of [A, B]) Object.assign(me.pose, { grip: null, wrist: 0, armR: 'side', variant: null, eyes: 'center' });
  }
  await partWays(gA, gB, side);
  for (const me of [A, B]) setShape(me, 'normal', 'front');
}

// Only a glare: anger flaring over both, and they turn their backs with a toss of the head.
export async function glare(gA, gB) {
  const A = gA.me, B = gB.me;
  const side = await faceOff(gA, gB);
  if (!side) return;
  for (const me of [A, B]) {
    const q = above(me);
    fx.emit({ kind: 'sprite', art: ANGER, x: q.x, y: q.y, vy: -3 * me.s, life: 900, scale: Math.max(1, Math.round(me.s * 0.8)) });
    pulse(me, 'stretch');
  }
  await wait(1100, gA);
  await partWays(gA, gB, side);
  // A look back over the shoulder, and away again.
  setShape(A, 'side', 'side', side);
  await wait(500, gA);
  setShape(A, 'side', 'side', -side);
  await wait(300, gA);
  for (const me of [A, B]) setShape(me, 'normal', 'front');
}

// Alone: a thrust or two at the air, a twirl of the spear, and a salute.
async function drill(g) {
  const me = g.me, p = me.pose, s = me.s, dir = chance(0.5) ? 1 : -1, a0 = carryAngle(me);
  setShape(me, 'side', 'side', dir);
  await wait(250, g);
  try {
    for (let k = 0; k < 2; k++) { await lunge(g, dir); await wait(200, g); }
    // The twirl: round goes the spear in her hand.
    p.grip = weaponOf(me);
    await animate(700, g, t => holdAt(me, 1.2 * Math.sin(Math.PI * t), a0 + dir * 2 * Math.PI * easeInOut(t)));
    await animate(280, g, t => holdAt(me, lerp(0, 2.8, easeOut(t)), lerp(a0, 0.1, easeOut(t))));
    sparkle(me, me.x + dir * 3 * s, me.y - 19 * s, 4, 2);
    await wait(500, g);
    await animate(240, g, t => holdAt(me, lerp(2.8, 0, t), lerp(0.1, a0, t)));
  } finally { Object.assign(p, { grip: null, wrist: 0, armR: 'side' }); }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'Fights Ares',
  size: ['medium', 'big'],
  async idle(g) {
    const me = g.me, ares = cast.find(o => o.design.id === 'ares' && free(me, o));
    if (!me.anchor || me.anchor.rest === 'lean') return;
    // (On her own, not too often; asked to, any time.)
    const due = !me.idle || clockNow() - (me.sparredAt ?? -Infinity) > AGAIN;
    if (ares && due && (!modeOf(me) || meeting(me, ares)) && hooks.playWith?.(me, [ares], ([gA, gB]) => (chance(0.7) ? spar(gA, gB) : glare(gA, gB)))) { me.sparredAt = clockNow(); return; }   // together from here
    standHere(me);
    await drill(g);
  },
};
