// The first lyre, Hermes's peace offering: baby Hermes stole Apollo's cattle, and when Apollo caught
// him, he made peace by giving him the lyre he had made from a tortoise shell. With Hermes on screen,
// now and then Hermes comes over; Apollo turns on him ("My cattle!"), Hermes shrugs ("Who, me?") and
// holds out his tortoise-shell lyre. Apollo takes it and plays, delighted, a rainbow of notes rising
// off its seven strings; then he lets Hermes keep the cattle, and Hermes hops for joy. Alone, Apollo
// looks about for his missing cattle.
//
// Getting together needs the host's hooks.playWith (runtime/index.js) and is paced for the whole
// screen (gatherings() in activity.js); Show me brings Hermes on screen for it (partners). The lyre
// is Hermes's own item ("lyre" in his design); the playing is kithara.js's.

import { during } from '../records.js';
import { clockNow } from '../clock.js';
import { wait } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { itemPx } from './weapons.js';
import { playLyre } from './kithara.js';

const AGAIN = 3 * 60000;         // at most once in this long (ms), at normal activity

// Apollo (gA) and Hermes (gH), together.
export async function lyreForCattle(gA, gH) {
  const A = gA.me, H = gH.me, s = A.s, side = Math.sign(H.x - A.x) || 1;
  standHere(A);
  if (sameSurface(A, H)) await travelTo(beside(A, side), gH, 'walk');
  standHere(H);
  if (!A.anchor || !H.anchor) return;
  setShape(A, 'normal', 'front'); setShape(H, 'normal', 'front');
  const look = (o, at) => { o.pose.eyes = at.x > o.x ? 'right' : 'left'; };
  look(A, H); look(H, A);
  try {
    // Caught.
    pulse(A, 'tall');
    await say(gA, 'My cattle!', 1100);
    H.pose.armL = H.pose.armR = 'hold';
    await say(gH, 'Who, me?', 1000);
    // His peace offering: the tortoise-shell lyre, held out.
    Object.assign(H.pose, { armL: 'side', armR: 'reach', grip: 'lyre' });
    fx.star(H.x + Math.sign(A.x - H.x) * 6 * s, H.y - 7 * s, 420);
    await wait(800, gH);
    H.pose.grip = null; H.pose.armR = 'side';
    // Apollo plays it, delighted.
    await during(gA, 'kithara', () => playLyre(gA, itemPx(H, 'lyre'), { phrases: 1, look: H.look }));
    look(A, H);
    await say(gA, 'Keep the cattle!', 1200);
    // Hermes hops for joy.
    H.pose.eyes = 'closed';
    pulse(H, 'squash'); await wait(120, gH);
    pulse(H, 'tall');
    fx.heart((A.x + H.x) / 2, Math.min(A.y, H.y) - 17 * s, s);
    await wait(600, gH);
  } finally {
    Object.assign(H.pose, { grip: null, armL: 'side', armR: 'side', eyes: 'center' });
    A.pose.eyes = 'center';
  }
}

export default {
  label: 'Gets lyre',
  // Who he does this with (Show me brings Hermes on screen when he isn't: runtime/showme.js).
  partners: ['hermes'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (as the screen's pace for getting together says); asked to, whenever he's free.
    const due = !me.idle || clockNow() - (me.lyreAt ?? -Infinity) > AGAIN * gatherings().wait;
    const hermes = due ? await friendNow(g, 'hermes') : null;
    if (hermes && hooks.playWith?.(me, [hermes], ([gA, gH]) => lyreForCattle(gA, gH))) { me.lyreAt = clockNow(); return; }   // together from here
    // Alone: where have his cattle gone?
    await lookAround(g);
    await say(g, 'Who took my cattle?', 1300);
  },
};
