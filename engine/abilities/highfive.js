// Old friends (Android runs on Linux): when the Android robot finds Tux on screen and free, it calls
// him over. Tux comes up beside it, they face each other and jump for a high five, stars bursting
// between their hands at the top, then both turn to you, a hand up. Now and then they just wave to
// each other from where they are, a little heart floating up between them. Alone, it perks up its
// antennae and looks about for him.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, jumping, turning, an arm up), so it works with any Tux.

import { modeOf } from '../modes.js';
import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { wait, chance, rand } from '../core.js';
import { cast, setShape, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, lookAround, wave } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { jump, turnTo } from './jump.js';

const FRIEND = 'tux';
const AGAIN = 3 * 60000;           // at most once in this long (ms), at normal activity
const GAP = 18;                    // between the two of them, high-fiving (their pixels)
const STARS = ['#FFFFFF', '#3DDC84', '#F5BD0D', '#B8F5D2'];

// Free to play: on screen, standing somewhere, not busy.
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && !o.moving && !o.held && !o.sleeping && !o.atHome && !o.dancing && !o.evil;

function meeting(A, B) {
  const s = A.s;
  const base = A.anchor && baseOf(A.anchor), q = base?.geom();
  if (!q || !fits(B, base)) return null;
  const lo = q.x1 + 12 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 12 * s;
  const from = Math.sign(B.x - A.x) || 1, side = [from, -from].find(k => A.x + k * GAP * s >= lo && A.x + k * GAP * s <= hi);
  if (!side) return null;
  return canMakeRoom([A, B, { x: A.x + side * GAP * s, y: A.y }], 14 * s) ? { base, q, side } : null;
}

// The high five. (Exported, with waveTo, for the gallery's strip of them.)
export async function highFive(gA, gB) {
  const A = gA.me, B = gB.me, s = A.s;
  standHere(A); standHere(B);
  const place = meeting(A, B);
  if (!place) return waveTo(gA, gB);
  const { base, q, side } = place;
  if (hooks.makeRoom?.([A, B, { x: A.x + side * GAP * s, y: A.y }], 14 * s) === false) return waveTo(gA, gB);
  A.pose.eyes = side > 0 ? 'right' : 'left';
  A.pose.variant = 'perk';
  await travelTo({ ledge: base, dx: A.x + side * GAP * s - q.x1, rest: 'stand' }, gB);
  A.pose.variant = null;
  if (!B.anchor || baseOf(B.anchor).id !== base.id) return;      // (it couldn't get there)
  // Face to face, and up they jump, hands meeting at the top.
  turnTo(A, side); turnTo(B, -side);
  await wait(350, gA);
  const slap = () => {
    const x = (A.x + B.x) / 2, y = Math.min(A.y - A.jump, B.y - B.jump) - 15 * s;
    fx.burst(x, y, s, STARS, 24, 15, 0, 540);
    for (let k = 0; k < 3; k++) fx.star(x + rand(-5, 5) * s, y + rand(-5, 3) * s, 420 + k * 110);
  };
  const up = (g, face, onPeak) => jump(g, { x: g.me.x, y: g.me.y }, { over: 10, ms: 540, crouch: 150, face, stayTurned: true, onPeak });
  await Promise.all([up(gA, side, slap), up(gB, -side, null)]);
  // To you, a hand up.
  for (const me of [A, B]) { setShape(me, 'normal', 'front'); me.pose.eyes = 'center'; }
  await wait(250, gA);
  for (const me of [A, B]) { me.pose.armR = 'up'; me.pose.eyes = 'closed'; }
  A.pose.variant = 'perk';
  await wait(900, gA);
  for (const me of [A, B]) Object.assign(me.pose, { armR: 'side', eyes: 'center' });
  A.pose.variant = null;
}

// A wave to each other from where they are, and a heart between them.
export async function waveTo(gA, gB) {
  const A = gA.me, B = gB.me, s = A.s;
  standHere(A); standHere(B);
  for (const me of [A, B]) setShape(me, 'normal', 'front');
  A.pose.eyes = B.x > A.x ? 'right' : 'left';
  B.pose.eyes = A.x > B.x ? 'right' : 'left';
  await wait(300, gA);
  await Promise.all([wave(gA), wait(250, gB).then(() => wave(gB))]);
  fx.heart((A.x + B.x) / 2, Math.min(A.y, B.y) - 16 * s, s);
  await wait(700, gA);
  for (const me of [A, B]) me.pose.eyes = 'center';
}

export default {
  label: 'High five',
  size: [null, 'medium'],
  // Who it does this with (Show me brings him on screen when he isn't: runtime/showme.js).
  roomForPair: meeting,
  partners: [FRIEND],
  async idle(g) {
    const me = g.me;
    // Not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || clockNow() - (me.highFivedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const tux = due ? cast.find(o => o.design.id === FRIEND && free(me, o)) : null;
    if (tux && (!modeOf(me) || meeting(me, tux)) && hooks.playWith?.(me, [tux], ([gA, gB]) => (chance(0.65) ? highFive(gA, gB) : waveTo(gA, gB)))) { me.highFivedAt = clockNow(); return; }
    // Not around: antennae up, and a look about for him.
    standHere(me);
    me.pose.variant = 'perk';
    try { await lookAround(g); } finally { me.pose.variant = null; }
  },
};
