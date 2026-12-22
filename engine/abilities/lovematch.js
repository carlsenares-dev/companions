// Love arrows (Cupid). Now and then, with two friends standing about, he flutters up above them and
// shoots each with one of his arrows: a heart beats over each, they turn to each other, come together
// with little hearts floating up between them, and hop for joy in turns and together, while he
// cheers in the air; then he settles again. With someone evil on screen he may fly over and shoot it
// instead: it shakes its head and is itself again. Alone, he shoots an arrow high into the air, and
// it bursts into a shower of little hearts.
//
// Playing with the others needs the host's hooks.playWith (and hooks.takeAlong for the evil one,
// who is busy hunting: runtime/index.js), and only what every companion has (where it is, walking,
// hopping, a pose). match() and cure() are the meetings, with every run token (his first).

import { clockNow } from '../clock.js';
import { wait, animate, rand, chance, clamp, weighted } from '../core.js';
import { cast, setShape, fits, spotPoint } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { calmDown } from '../fights.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface, asOne } from './company.js';
import { heartProp, heartBurst, floatHeart } from './hearts.js';
import { lower, putAway } from './archery.js';
import { shootLove } from './lovearrow.js';
import { takeWing, flyAt, wingbeat } from './wingflight.js';

const AGAIN = 3 * 60000;         // on his own, at most one match in this long (ms), at normal activity
const NEAR = 130;                // he shoots from where he is when it's this close (his pixels), else he flies closer

const both = (...runs) => { runs.forEach(r => r.catch(() => {})); return Promise.all(runs); };
const middleOf = o => ({ x: o.x, y: (o.bbox ? (o.bbox.t + o.bbox.b) / 2 : o.y - 8 * o.s) });
const topOf = o => (o.bbox ? o.bbox.t : o.y - (o.shape.bh + o.shape.leg) * o.s);

// He shoots o (its middle) and it's struck: a burst of hearts and a heart beating over it a moment.
async function strike(gC, o) {
  const C = gC.me, s = C.s;
  const arrow = await shootLove(gC, () => middleOf(o), { lift: 3, speed: 260, aim: 280 });
  props.delete(arrow);
  const at = middleOf(o);
  heartBurst(C, at.x, at.y, 6, 11);
  fx.star(at.x, at.y - 2 * s, 360);
  o.pose.eyes = 'wide';
  const beat = heartProp(C, { x: o.x, y: topOf(o) - 4 * s, size: 1, beat: 300 });
  try {
    await animate(650, gC, () => { beat.x = o.x; beat.y = topOf(o) - 4 * s; });
  } finally { props.delete(beat); }
}

// A spot on o's surface at x, standing.
const at = (o, x) => { const base = baseOf(o.anchor), q = base.geom(); return q && { ledge: base, dx: clamp(x, q.x1 + 9 * o.s, q.x2 - 9 * o.s) - q.x1, rest: 'stand' }; };

// Two friends fall in love (gA's and gB's), shot by Cupid (gC's) from the air above them.
export async function match(gC, gA, gB) {
  const C = gC.me, A = gA.me, B = gB.me, s = C.s;
  standHere(A); standHere(B);
  let home = C.anchor;
  try {
    // Up over the two of them, and an arrow for each.
    home = takeWing(C);
    const over = () => ({ x: (A.x + B.x) / 2, y: Math.min(A.y, B.y) - 30 * s });
    await flyAt(gC, over, clamp(Math.hypot(over().x - C.x, over().y - C.y) / s * 26, 500, 2400), { lift: 5 });
    await strike(gC, A);
    await strike(gC, B);
    await lower(gC);
    // They turn to each other and come together, hearts floating up between them.
    const toB = Math.sign(B.x - A.x) || 1;
    setShape(A, 'side', 'side', toB); setShape(B, 'side', 'side', -toB);
    A.pose.eyes = toB > 0 ? 'right' : 'left'; B.pose.eyes = toB > 0 ? 'left' : 'right';
    floatHeart(C, (A.x + B.x) / 2, Math.min(topOf(A), topOf(B)), { size: 1 });
    await wait(400, gC);
    const gap = (A.shapes.normal.bw + B.shapes.normal.bw) / 2 + 3, same = sameSurface(A, B);
    if (same) {
      const mid = (A.x + B.x) / 2;
      await both(travelTo(at(A, mid - toB * gap * A.s / 2), gA, 'walk'), travelTo(at(B, mid + toB * gap * B.s / 2), gB, 'walk'));
    } else if (A.anchor && B.anchor && fits(B, baseOf(A.anchor))) await travelTo(at(A, A.x + toB * gap * s), gB);
    // Face to face: they hop in turns, a little dance, then together, hearts all round.
    if (A.anchor && B.anchor) {
      const face = Math.sign(B.x - A.x) || 1;
      setShape(A, 'side', 'side', face); setShape(B, 'side', 'side', -face);
      A.pose.eyes = 'closed'; B.pose.eyes = 'closed';
      const between = () => ({ x: (A.x + B.x) / 2, y: Math.min(topOf(A), topOf(B)) });
      for (const g of [gA, gB, gA]) { floatHeart(C, between().x, between().y, { size: 0 }); await happyHop(g, 1); }
      C.pose.armL = C.pose.armR = 'up';                      // he cheers up there
      heartBurst(C, between().x, between().y, 7, 10);
      await both(happyHop(gA, 2), happyHop(gB, 2));
      await wait(300, gC);
    }
  } finally {
    putAway(C);
    wingbeat(C, false);
    Object.assign(C.pose, { armL: 'side', armR: 'side' });
    for (const o of [A, B]) o.pose.eyes = 'center';
  }
  for (const o of [A, B]) setShape(o, 'normal', 'front');
  // Back down where he was, or beside the two of them if they've come together there.
  const was = home && spotPoint(C, home), taken = was && [A, B].some(o => Math.abs(o.x - was.x) < (o.shape.bw / 2 + 8) * o.s && Math.abs(o.y - was.y) < 4 * s);
  const outer = B.x > A.x ? B : A, by = taken && outer.anchor && beside(outer, outer === B ? 1 : -1);
  const land = by && fits(C, by.ledge) ? by : home;
  if (land) await travelTo(land, gC, 'wingflight');
  setShape(C, 'normal', 'front');
}

// The evil one (gE's) is shot and is itself again. From where he is when it's close enough, else he
// flies closer first.
export async function cure(gC, gE) {
  const C = gC.me, E = gE.me, s = C.s;
  standHere(E);
  let home = C.anchor;
  try {
    E.pose.eyes = C.x < E.x ? 'left' : 'right';
    if (Math.hypot(E.x - C.x, E.y - C.y) > NEAR * s) {
      home = takeWing(C);
      const side = Math.sign(C.x - E.x) || 1, near = () => ({ x: E.x + side * 46 * s, y: E.y - 16 * s });
      await flyAt(gC, near, clamp(Math.hypot(near().x - C.x, near().y - C.y) / s * 26, 500, 2600), { lift: 6 });
    }
    await strike(gC, E);
    await lower(gC);
    // It shakes its head, and it's itself again; hearts, and a hop for joy.
    await calmDown(gE);
    floatHeart(C, E.x, topOf(E) - 2 * s, { size: 1 });
    await happyHop(gE, 1);
  } finally {
    putAway(C);
    wingbeat(C, false);
  }
  if (home && !C.anchor) await travelTo(home, gC, 'wingflight');
  setShape(C, 'normal', 'front');
}

// Alone: an arrow high into the air, and a shower of little hearts.
async function skyShot(g) {
  const me = g.me, s = me.s;
  standHere(me);
  const up = { x: me.x + (chance(0.5) ? 1 : -1) * rand(14, 22) * s, y: me.y - rand(60, 76) * s };
  try {
    const arrow = await shootLove(g, () => up, { lift: 2, speed: 260 });
    props.delete(arrow);
    fx.star(up.x, up.y, 480);
    heartBurst(me, up.x, up.y, 6, 9);
    for (let k = 0; k < 8; k++) {
      floatHeart(me, up.x + rand(-8, 8) * s, up.y + rand(-3, 3) * s, { size: k % 3 ? 0 : 1, vx: rand(-4, 4), vy: rand(3, 7), life: rand(1300, 1800) });
    }
    me.pose.eyes = 'up';
    await wait(500, g);
    await lower(g);
  } finally {
    putAway(me);
    me.pose.eyes = 'center';
  }
  setShape(me, 'normal', 'front');
}

// Two friends to match: rather two on the same surface, and not too far apart.
function pairOf(me, friends) {
  const pairs = friends.flatMap((a, i) => friends.slice(i + 1).map(b => [a, b]));
  const close = ([a, b]) => Math.abs(a.x - b.x) < 150 * me.s && Math.abs(a.y - b.y) < 60 * me.s;
  return weighted(pairs.filter(close), ([a, b]) => (baseOf(a.anchor).id === baseOf(b.anchor).id ? 4 : 1));
}

export default {
  label: 'Shoots two friends with his love arrows',
  async idle(g) {
    const me = g.me, now = clockNow();
    if (!me.anchor) return;
    // Someone evil on screen: now and then he flies over and cures it (asked to, always).
    const evil = cast.find(o => o !== me && o.evil && o.alpha > 0.5 && !o.atHome && o.anchor);
    if (evil && (!me.idle || chance(0.7)) && hooks.takeAlong?.(me, [evil], ([gC, gE]) => cure(gC, gE))) return;
    // Not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || now - (me.matchedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const pair = due && pairOf(me, cast.filter(o => free(me, o)));
    if (pair && hooks.playWith?.(me, pair, asOne(([gC, gA, gB]) => match(gC, gA, gB)))) { me.matchedAt = now; return; }   // together from here
    await skyShot(g);
  },
};
