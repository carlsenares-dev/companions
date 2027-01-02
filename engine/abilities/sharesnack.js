// Sharing a snack, the hamster and the hedgehog: when one finds the other on screen and free, it
// calls it over, they face each other nose to nose, and an apple turns up between them (the one the
// hedgehog carries on its spines, if it has one, comes off). They take turns nibbling it from both
// sides, crumbs flying, down to the core, and the last bite takes that too. Then they turn to you,
// full and happy, a heart between them. Alone, it looks about for its friend.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every companion
// has (where it is, walking, turning, a squash), so either friend can start it.

import { modeOf } from '../modes.js';
import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { may, rand, chance, wait, animate } from '../core.js';
import { cast, setShape, pulse, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { snackProp, appear, crumbs, APPLE } from './snack.js';
import { turnTo } from './jump.js';
import { shift } from '../pixels.js';
import { drawTurned, shove } from './weapons.js';

const FRIEND = { hamster: 'hedgehog', hedgehog: 'hamster' };
const EVERY = 120000;            // ms between snacks at the most

// Free to play: on screen, standing somewhere, not busy.
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && !o.moving && !o.held && !o.sleeping && !o.atHome && !o.dancing;

// It turns an apple between its paws and chews it down to the last bite.
async function ownApple(g) {
  const me = g.me, p = me.pose, hamster = me.design.id === 'hamster';
  standHere(me);
  const { target } = me, { eyes, variant } = p;
  setShape(me, 'normal');
  const bites = APPLE.map(px => shift(px, 0, 3));
  const apple = { kind: 'snack', owner: me, alpha: 0, bites: 0, turn: -1, up: 0, drawFront(now) {
    const s = me.s, x = Math.round(2 * apple.turn), y = hamster ? Math.round(apple.up) : 0;
    drawTurned(bites[apple.bites], me.x + (x + 0.5) * s, me.y - (3.5 + y) * s, s, apple.turn * 0.45, null, now);
  } };
  props.add(apple);
  try {
    await animate(900, g, t => { apple.alpha = t; });
    await animate(1800, g, t => { apple.turn = -Math.cos(Math.PI * t); });
    for (let k = 0; k < APPLE.length; k++) {
      const side = k % 2 ? -1 : 1;
      await animate(800, g, t => { apple.up = t; apple.turn = side * (1 - t); });
      p.eyes = 'closed';
      if (hamster) p.variant = k % 2 ? 'stuffed' : 'cheek';
      else setShape(me, 'squash');
      if (k + 1 < APPLE.length) apple.bites++;
      await animate(900, g, t => {
        if (k + 1 === APPLE.length) apple.alpha = 1 - t;
        else { apple.up = 1 - t; apple.turn = -side * t; }
      });
      p.eyes = 'center'; p.variant = null;
      setShape(me, 'normal');
      await wait(450, g);
    }
  } finally {
    props.delete(apple);
    me.target = target;
    Object.assign(p, { eyes, variant });
  }
}

export default {
  label: 'Shares snack',
  size: ['small', 'medium'],
  // Who it does this with (Show me brings one on screen when none is: runtime/showme.js).
  roomForPair: meeting,
  partners: ['hamster', 'hedgehog'],
  async idle(g) {
    const me = g.me, friend = cast.find(o => o.design.id === FRIEND[me.design.id] && free(me, o));
    const due = !me.idle || clockNow() - (me.snackedAt ?? -Infinity) > EVERY;   // (asked to, a Show me: always)
    if (friend && due && (!modeOf(me) || meeting(me, friend)) && may(g, 'medium', [friend]) && hooks.playWith?.(me, [friend], ([gA, gB]) => share(gA, gB))) { me.snackedAt = friend.snackedAt = clockNow(); return; }   // together from here
    if (!may(g, 'medium')) return ownApple(g);
    // Not around (or not hungry yet): a look about for it.
    standHere(me);
    await lookAround(g);
  },
};

// A bite: a lean in to the snack, two quick nibbles, crumbs, and back.
async function nibble(g, snack, face) {
  const me = g.me, s = me.s, x0 = me.x;
  await shove(g, x0 + face * 2 * s, 140);
  for (let k = 0; k < 2; k++) {
    pulse(me, 'sideSquash');
    crumbs(snack.x - face * 2 * s, snack.y - 3 * s, s, 'apple', 3);
    await wait(150, g);
  }
  snack.bites++;
  await shove(g, x0, 160);
}

function meeting(A, B) {
  const s = A.s;
  if (!A.anchor) return;
  const base = baseOf(A.anchor), q = base.geom();
  if (!q || !fits(B, base)) return;
  // Nose to nose, room for the apple between them.
  const gap = (A.shapes.side.bw + B.shapes.side.bw) / 2 + 7, hi = (base === FLOOR ? castleLeft() : q.x2) - 10 * s, lo = q.x1 + 10 * s;
  const from = Math.sign(B.x - A.x) || 1, side = [from, -from].find(k => A.x + k * gap * s >= lo && A.x + k * gap * s <= hi);
  if (!side) return;
  return canMakeRoom([A, B, { x: A.x + side * gap * s, y: A.y }], 14 * s) ? { base, q, side, gap } : null;
}

// A comes and stays; B comes over beside it. (Exported for the gallery's strip of it.)
export async function share(gA, gB) {
  const A = gA.me, B = gB.me, s = A.s;
  standHere(A); standHere(B);
  const place = meeting(A, B);
  if (!place) return;
  const { base, q, side, gap } = place;
  if (hooks.makeRoom?.([A, B, { x: A.x + side * gap * s, y: A.y }], 14 * s) === false) return;
  A.pose.eyes = side > 0 ? 'right' : 'left';
  await travelTo({ ledge: base, dx: A.x + side * gap * s - q.x1, rest: 'stand' }, gB);
  if (!B.anchor || baseOf(B.anchor).id !== base.id) return;      // (it couldn't get there)
  // Face to face, and an apple between them.
  turnTo(A, side); turnTo(B, -side);
  await wait(300, gA);
  const mid = (A.x + B.x) / 2 - q.x1, carrier = [A, B].find(o => o.pose.form === 'apple');
  const snack = snackProp(A, 'apple', { ledge: base, x: q.x1 + mid, y: q.y, s });
  try {
    if (carrier) {                                       // off the hedgehog's spines, into the middle
      carrier.pose.form = null;
      pulse(carrier, 'sideSquash');
      const d0 = carrier.x - q.x1;
      await animate(420, gA, t => { snack.dx = d0 + (mid - d0) * t; snack.lift = 4 * 5 * s * t * (1 - t) + (1 - t) * 9 * s; });
      snack.dx = mid; snack.lift = 0;
      fx.burst(q.x1 + mid, q.y, s, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 280);
    } else appear(snack);
    // Ooh: both perk up.
    for (const o of [A, B]) pulse(o, 'stretch');
    await wait(600, gA);
    // Turns, from the left, down to the core and the last bite.
    const left = A.x < B.x ? [gA, A] : [gB, B], right = left[1] === A ? [gB, B] : [gA, A];
    for (let b = 0; b < APPLE.length; b++) {
      const [g, me] = b % 2 ? right : left;
      await nibble(g, snack, me === left[1] ? 1 : -1);
      await wait(rand(200, 380), gA);
    }
  } finally { props.delete(snack); }
  // Full and happy.
  for (const o of [A, B]) { setShape(o, 'normal', 'front'); o.pose.eyes = 'closed'; }
  await wait(350, gA);
  fx.heart((A.x + B.x) / 2, Math.min(A.y, B.y) - 14 * s, s);
  await Promise.all([A, B].map((o, i) => animate(280, i ? gB : gA, t => { o.jump = 4 * 2 * s * t * (1 - t); }).then(() => { o.jump = 0; })));
  if (chance(0.5)) fx.heart((A.x + B.x) / 2 + rand(-3, 3) * s, Math.min(A.y, B.y) - 12 * s, s);
  await wait(600, gA);
  for (const o of [A, B]) o.pose.eyes = 'center';
}
