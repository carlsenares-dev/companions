// The insult post, as Ratatoskr ran it on the world tree: he runs over to a friend, who whispers a few
// rude words, he writes them down (better than he was told them) and runs across to another friend and
// reads them out. That one swears back, and off he runs with the answer. They get crosser with every
// letter, until he brings the rudest thing he can think of. It's so silly that both burst out
// laughing, and Ratatoskr doesn't understand the world any more.
//
// With only one friend about, the first letter is from the eagle. Alone, he works on his post
// (poisonpen.js). Playing together needs the host's hooks.playWith (runtime/index.js), and only what
// every companion has. post() is the round itself, with every run token, his own first, for the gallery.

import { during } from '../records.js';
import { clockNow } from '../clock.js';
import { wait, animate, chance, rand } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface, asOne } from './company.js';
import { swearing } from './grawlix.js';
import { RUDEST, insult, lookAs, openScroll } from './insultscroll.js';
import { writeOne } from './poisonpen.js';

const AGAIN = 2.5 * 60000;           // at most once in this long (ms), at normal activity
const ROOM = 6;                      // for his paper between him and a friend (his pixels)
const STEAM = ['#FFFFFF', '#F1ECE4', '#E2DAD0'];

// The top of its head, whatever it's drawn like, and a place above it for a bubble.
const crown = me => ({ x: me.x, y: me.bbox?.t ?? me.y - me.jump - (me.shape.bh + me.shape.leg) * me.s });
const overHead = me => { const q = crown(me); return me.alpha > 0.5 ? { x: q.x, y: q.y - 2 * me.s } : null; };
const eyeing = (a, b) => { a.pose.eyes = b.x < a.x ? 'left' : 'right'; };

// Over to a friend, and up on his hind legs in front of it. False if one of them lost its place.
async function goTo(gR, F) {
  const R = gR.me;
  standHere(F);
  const spot = beside(F, Math.sign(R.x - F.x) || 1);
  if (!spot) return false;
  const q = spot.ledge.geom(), away = Math.sign(q.x1 + spot.dx - F.x) || 1, x = q.x1 + spot.dx + away * ROOM * R.s;
  if (x > q.x1 + 7 * R.s && x < q.x2 - 7 * R.s) spot.dx = x - q.x1;         // a little further off: there's his paper between them
  await travelTo(spot, gR);
  if (!sameSurface(R, F)) return false;
  lookAs(R, 'up', Math.sign(F.x - R.x) || 1);
  eyeing(F, R);
  return true;
}

// Cross: a stamp or more, and steam out of its ears.
async function fume(g, level) {
  const me = g.me, s = me.s, half = (me.shape.bw / 2) * s;
  me.pose.eyes = 'wide';
  await wait(260, g);
  for (let k = 0; k < level + 1; k++) {
    await animate(170, g, t => { me.jump = 4 * 1.6 * s * t * (1 - t); });
    me.jump = 0;
    pulse(me, 'squash');
    for (const side of [-1, 1]) for (let i = 0; i < level + 1; i++) {
      fx.emit({ kind: 'square', x: me.x + side * half * 0.8, y: crown(me).y + 3 * s, vx: side * rand(5, 10) * s, vy: -rand(3, 8) * s, life: rand(300, 480), size: rand(0.7, 1.1), color: STEAM[i % 3], shrink: true, fade: 0.9 });
    }
    await wait(110, g);
  }
}

// It says what it thinks of the other, and he writes it down.
async function dictate(gR, gF, level) {
  const R = gR.me, scroll = openScroll(R, { ink: 0 });
  try {
    const words = swearing(gF, gF.me, () => overHead(gF.me), 2 + level, 900);
    words.catch(() => {});
    R.pose.eyes = 'down';
    await animate(500, gR, t => { scroll.rows = 4 * Math.min(1, t * 2); scroll.ink = t; });
    await words;
    R.pose.eyes = 'center';
    await animate(160, gR, t => { scroll.rows = 4 * (1 - t); });
  } finally { scroll.close(); }
}

// He reads a letter out, mouth wide open.
async function readOut(gR, words, ms = 1300) {
  const R = gR.me, scroll = openScroll(R);
  try {
    await animate(200, gR, t => { scroll.rows = 4 * t; });
    lookAs(R, 'upshout', R.face);
    await say(gR, words, ms);
    lookAs(R, 'up', R.face);
  } finally { scroll.close(); }
}

// Laughing: little hops, eyes shut.
async function laugh(g) {
  g.me.pose.eyes = 'closed';
  const words = say(g, 'Ha ha ha!', 1100);
  words.catch(() => {});
  await happyHop(g, 3);
  await words;
  g.me.pose.eyes = 'center';
}

// The round, his token first, then the two friends' (or the one's).
export async function post([gR, gA, gB = null]) {
  const R = gR.me, A = gA.me, B = gB?.me;
  for (const o of [R, A, B]) if (o) standHere(o);
  if (!R.anchor || !A.anchor || (B && !B.anchor)) return;
  try {
    let last = gA;
    if (gB) {
      // A few words from the first...
      if (!(await goTo(gR, A))) return;
      await dictate(gR, gA, 0);
      // ...to the second, who answers...
      if (!(await goTo(gR, B))) return;
      await readOut(gR, insult(R));
      await fume(gB, 0);
      eyeing(B, A);
      await dictate(gR, gB, 1);
      // ...and back.
      if (!(await goTo(gR, A))) return;
      await readOut(gR, insult(R));
      await fume(gA, 1);
      eyeing(A, B);
      await dictate(gR, gA, 2);
      last = gB;
    } else {
      if (!(await goTo(gR, A))) return;
      await readOut(gR, insult(R));
      await fume(gA, 1);
      await dictate(gR, gA, 1);
    }
    // The rudest of all.
    if (gB && !(await goTo(gR, last.me))) return;
    await readOut(gR, insult(R, RUDEST), 1500);
    last.me.pose.eyes = 'wide';
    if (gB) A.pose.eyes = 'wide';
    await wait(620, gR);
    // They look at each other, and can't help it.
    const both = Promise.all([laugh(last), gB && (async () => { await wait(180, gA); await laugh(gA); })()]);
    both.catch(() => {});
    R.pose.eyes = 'wide';
    await wait(900, gR);
    setShape(R, 'normal', 'front');
    R.pose.variant = null; R.shape = { ...R.shapes.side };
    R.pose.eyes = 'center';
    await wait(300, gR);
    const puzzled = say(gR, 'But that was rude!', 1500);
    puzzled.catch(() => {});
    await both;
    for (const o of [last.me, gB && A]) if (o) fx.heart(o.x, crown(o).y - 2 * o.s, o.s);
    await puzzled;
  } finally {
    R.pose.variant = null; R.pose.eyes = 'center';
    for (const o of [A, B]) if (o) { o.pose.eyes = 'center'; o.jump = 0; }
  }
  setShape(R, 'normal', 'front');
  await wait(200, gR);
}

export default {
  label: 'Rude mail',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever a friend is about.
    const due = !me.idle || clockNow() - (me.postedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due ? cast.filter(o => free(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)) : [];
    const some = friends.length >= 2 && chance(0.8) ? friends.slice(0, 2) : friends.slice(0, 1);
    if (some.length && hooks.playWith?.(me, some, asOne(post))) { me.postedAt = clockNow(); return; }   // together from here
    await during(g, 'poisonpen', () => writeOne(g));
  },
};
