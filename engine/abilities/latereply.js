// The late reply (Lag). A friend comes by and says hi. Lag stands there in coarse squares, the
// loading ring over its head. "How are you?" Nothing. The friend gives up and walks on, and then
// Lag is back, beaming: "Hi!", to where nobody stands any more. The friend looks round. And what the
// friend asked last is answered too: half a minute later, out of nowhere, "Fine, thanks!"
//
// With nobody about it's only out of sync with itself: it says something to you, and its mouth
// moves once the words are gone.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has
// (walking, a hop, its eyes). lateHello is the meeting with both run tokens (Lag's first).

import { whileHere } from './recipient.js';
import { clockNow, later } from '../clock.js';
import { effect, wait, rand, chance, isCurrent } from '../core.js';
import { cast, setShape } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say, saying, bubbleOf } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { stick, unstick, upToDate } from './lagparts.js';

const AGAIN = 2.5 * 60000;       // a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far a friend comes for it (its pixels)
const LATE = [24000, 36000];     // how much later the answer comes
const ANSWERS = [saying('Fine, thanks!'), saying('Good, and you?'), saying('Never better!')];
const TO_YOU = [saying('Hi!'), saying('Can you hear me?'), saying('Hello?')];

// The answer, half a minute late, wherever it is by then and whatever it's doing, unless it's asleep
// or away. It's only a bubble over its head: nothing it does is interrupted.
function answerLater(me) {
  const here = whileHere(me);
  const text = ANSWERS[Math.floor(rand(0, ANSWERS.length))], SHOWN = 2200, due = clockNow() + rand(...LATE);
  (function soon() {
    if (!here()) return;                      // (gone from the screen: so is what it had to say)
    if (clockNow() < due) { later(soon, Math.min(500, due - clockNow() + 1)); return; }
    if (me.alpha < 0.5 || me.sleeping || me.atHome || me.held || !effect(me, 'lateReply')) return;
    const t0 = clockNow(), bubble = bubbleOf(me, text);
    Object.defineProperty(bubble, 'alpha', { get: () => { const t = clockNow() - t0; return Math.max(0, Math.min(1, t / 140, (SHOWN - t) / 160)); } });
    props.add(bubble);
    later(() => props.delete(bubble), SHOWN);
  })();
}

// Where the friend walks on to: along what they stand on, away from it; null when there's no room.
function onward(F, me) {
  const base = baseOf(F.anchor), q = base.geom(), s = F.s, away = Math.sign(F.x - me.x) || 1;
  if (!q || q.at) return null;
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s;
  for (const far of [34, 26, 18]) {
    const x = F.x + away * far * s;
    if (x >= lo && x <= hi && visibleOn(base, x, q.y, s)) return { ledge: base, dx: x - q.x1, rest: 'stand' };
  }
  return null;
}

const toward = (a, x) => { a.pose.eyes = x < a.x ? 'left' : 'right'; };

export async function lateHello([gL, gF]) {
  const me = gL.me, F = gF.me, p = me.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  let ring = null;
  try {
    // Over the friend comes, unless they're next to it already.
    if (!sameSurface(me, F) || Math.abs(F.x - me.x) > 30 * me.s) await travelTo(beside(me, Math.sign(F.x - me.x) || 1), gF);
    if (!me.anchor || !F.anchor) return;
    toward(F, me.x); toward(me, F.x);
    await wait(250, gF);
    ring = stick(gL);
    await Promise.all([say(gF, 'Hi!', 900), happyHop(gF, 1)]);
    toward(F, me.x);
    await wait(700, gF);
    await say(gF, 'How are you?', 1100);
    // They wait. They look about. They give up.
    F.pose.eyes = 'up'; await wait(500, gF);
    toward(F, me.x); await wait(600, gF);
    const spot = F.anchor && onward(F, me), stood = F.x;
    if (spot) await travelTo(spot, gF, 'walk');
    if (F.anchor) F.pose.eyes = stood > me.x ? 'right' : 'left';
    await wait(200, gF);
    // And it's back: hello, to where they stood.
    await unstick(gL, ring); ring = null;
    upToDate(me);
    toward(me, stood);
    p.variant = 'talk';
    await Promise.all([say(gL, 'Hi!', 1000), happyHop(gL, 2)]);
    p.variant = null;
    // The friend looks round. It's hard to be cross with.
    if (F.anchor) {
      toward(F, me.x);
      await wait(350, gF);
      if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
    }
    p.eyes = 'wide';
    await wait(500, gL);
    p.eyes = 'center';
    await wait(500, gL);
    answerLater(me);
  } finally {
    if (ring) props.delete(ring);
    if (isCurrent(gL)) Object.assign(p, { variant: null, eyes: 'center' });
    if (isCurrent(gF)) F.pose.eyes = 'center';
  }
}

// To you: the words first, then the mouth.
async function outOfSync(g) {
  const me = g.me, p = me.pose, text = TO_YOU[Math.floor(rand(0, TO_YOU.length))];
  setShape(me, 'normal', 'front');
  await say(g, text, 1000);
  await wait(450, g);
  try {
    for (let i = 0; i < 5; i++) {
      p.variant = i % 2 ? null : 'talk';
      await wait(i % 2 ? 90 : 170, g);
    }
    p.variant = null;
    await happyHop(g, 1);
    p.eyes = 'left'; await wait(350, g);
    p.eyes = 'right'; await wait(350, g);
  } finally { if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' }); }
}

export default {
  label: 'Late answer',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.helloAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], lateHello)) { me.helloAt = clockNow(); return; }   // together from here
    await outOfSync(g);
  },
};
