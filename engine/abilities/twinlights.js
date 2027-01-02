// Sun and moon, with his twin sister Artemis: wherever they each stand, they turn to each other and
// raise a hand. Behind him the sun goes down below his edge as, behind her, the full moon comes up;
// dusk falls on them both and the first stars twinkle out. They look across at each other a while;
// then she lowers her hand and the moon sinks and fades as his sun rises again, and the day comes
// back. Alone, he raises the sun behind him himself, and lets it go again.
//
// Getting together needs the host's hooks.playWith (runtime/index.js) and is paced for the whole
// screen (gatherings() in activity.js); Show me brings Artemis on screen for it (partners). The sun
// is his outfit's (apollosun.js), the moon hers (moonlight.js).

import { clockNow } from '../clock.js';
import { wait, animate, rand, easeInOut, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { moonProp, moonOf, glint } from './moonlight.js';
import { friendNow } from './bitride.js';
import { sunProp, dusk } from './apollosun.js';

const AGAIN = 3 * 60000;         // at most once in this long (ms), at normal activity
const HIGH = 18, LOW = 9;        // the sun's and the moon's middles when up and when down, from their feet
const DIM = 0.25;                // how far dusk dims them

// Dusk on someone, k (0..1) of the way.
const dim = (o, k) => { o.tint = dusk(k * DIM); };

// Apollo (gA) and Artemis (gT), together.
export async function sunAndMoon(gA, gT) {
  const A = gA.me, T = gT.me, s = A.s;
  standHere(A); standHere(T);
  setShape(A, 'normal', 'front'); setShape(T, 'normal', 'front');
  A.pose.eyes = T.x > A.x ? 'right' : 'left'; T.pose.eyes = A.x > T.x ? 'right' : 'left';
  const sun = sunProp(A, { x: A.x, y: A.y - HIGH * s, r: 5, rays: 1, alpha: 0, horizon: A.y });
  const moon = moonProp(T, { x: T.x, y: T.y - LOW * s, r: 5, glow: 0.9, alpha: 0 });
  const follow = () => { sun.x = A.x; sun.horizon = A.y; moon.x = T.x; };
  let next = 0;
  const stars = now => {
    if (now < next) return;
    next = now + rand(300, 600);
    const o = Math.random() < 0.5 ? A : T;
    glint(T, o.x + rand(-20, 20) * s, o.y - rand(20, 32) * s, { color: moonOf(T)[0], arm: 1, life: rand(600, 900) });
  };
  try {
    // His sun is there; they raise a hand.
    await animate(400, gA, t => { follow(); sun.alpha = t; });
    A.pose.armR = 'up'; T.pose.armR = 'up';
    await wait(300, gA);
    // The sun goes down behind him as the moon comes up behind her, and dusk falls.
    await animate(2200, gA, t => {
      const k = easeInOut(t);
      follow();
      sun.y = A.y - (HIGH - (HIGH + LOW) * k) * s; sun.rays = 1 - k;
      moon.y = T.y - (LOW + (HIGH - LOW) * easeOut(t)) * s; moon.alpha = Math.min(1, t * 2);
      dim(A, k); dim(T, k);
      if (t > 0.5) stars(clockNow());
    });
    A.pose.armR = 'side';
    // They look across at each other a while.
    await animate(1600, gA, () => { follow(); moon.y = T.y - HIGH * s; stars(clockNow()); });
    // Then the moon sinks and fades as the sun rises again, and the day comes back.
    T.pose.armR = 'side';
    await animate(1800, gA, t => {
      const k = easeInOut(t);
      follow();
      moon.y = T.y - (HIGH - (HIGH - LOW) * k) * s; moon.alpha = 1 - k;
      sun.y = A.y - (-LOW + (HIGH + LOW) * k) * s; sun.rays = k;
      dim(A, 1 - k); dim(T, 1 - k);
    });
    A.pose.eyes = T.pose.eyes = 'center';
    await animate(400, gA, t => { follow(); sun.alpha = 1 - t; });
  } finally {
    props.delete(sun); props.delete(moon);
    A.tint = null; T.tint = null;
    Object.assign(A.pose, { armR: 'side', eyes: 'center' });
    Object.assign(T.pose, { armR: 'side', eyes: 'center' });
  }
}

// Alone: he raises the sun behind him, holds it a moment and lets it go.
async function sunrise(g) {
  const me = g.me, s = me.s;
  setShape(me, 'normal', 'front');
  const sun = sunProp(me, { x: me.x, y: me.y + LOW * s, r: 5, rays: 0, horizon: me.y });
  try {
    me.pose.armR = 'up'; me.pose.eyes = 'up';
    await animate(1500, g, t => { const k = easeOut(t); sun.x = me.x; sun.horizon = me.y; sun.y = me.y - (-LOW + (HIGH + LOW) * k) * s; sun.rays = k; });
    me.pose.armR = 'side'; me.pose.eyes = 'center';
    await wait(900, g);
    await animate(500, g, t => { sun.alpha = 1 - t; });
  } finally {
    props.delete(sun);
    Object.assign(me.pose, { armR: 'side', eyes: 'center' });
  }
}

export default {
  label: 'Sun and moon',
  size: ['small', 'medium'],
  // Who he does this with (Show me brings Artemis on screen when she isn't: runtime/showme.js).
  partners: ['artemis'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (as the screen's pace for getting together says); asked to, whenever she's free.
    const due = !me.idle || clockNow() - (me.twinsAt ?? -Infinity) > AGAIN * gatherings().wait;
    const sister = due ? await friendNow(g, 'artemis') : null;
    if (sister && hooks.playWith?.(me, [sister], ([gA, gT]) => sunAndMoon(gA, gT))) { me.twinsAt = clockNow(); return; }   // together from here
    await sunrise(g);
  },
};
