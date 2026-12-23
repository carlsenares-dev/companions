// A snowball fight (the Snowman): now and then he picks a friend standing about nearby, scoops up a
// snowball, pats it round and lets fly. Splat! The friend hops in surprise and shakes it off, then
// throws one back that lands right on his hat. He shakes it off too, gets the friend once more (it
// hops again), and they both have a good laugh. With nobody about (or not so soon again) he throws
// one straight up and it comes down on his own head.
//
// Playing with the friend needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, jumping, its eyes and arms, where its hand is). snowballFight is the
// game itself, with both run tokens (the snowman's first), for the gallery to show.
//
// Everybody else plays the same two games where snow lies (engine/weather/moves.js): `inSnow`. There both stand up for it, and
// one without hands pushes its snowball together beside its feet and kicks it (nudge, kick); in the Snowman's own game
// a friend throws as ever.
//
// Fights are paced for the whole page, whoever starts them: fightDue says whether one may begin, fight begins it.

import { clockNow, later } from '../clock.js';
import { wait, animate, clamp, rand } from '../core.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { gatherings } from '../activity.js';
import { armsKind } from '../arms.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { scoop, hurl, snowballProp, lob, splat, SNOW } from './snowball.js';
import { crown } from './ontop.js';
import { EMPTY } from './weapons.js';

const AGAIN = 3 * 60000;         // on their own, a fight at most once in this long on the whole page (ms), at normal activity
const NEAR = 110;                // how far off a friend can be (its pixels)
const CLOSE = 18;                // and how close at least, to have room to throw

// Free to play: on screen, standing about (not upside down, nor evil), near enough and not too near.
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && o.anchor.rest !== 'hang' && !o.moving && !o.held && !o.sleeping
  && !o.atHome && !o.dancing && !o.evil && Math.abs(o.x - me.x) < NEAR * me.s && Math.abs(o.x - me.x) > CLOSE * me.s
  && Math.abs(o.y - me.y) < 60 * me.s;

// When the last fight on this page began, and whether another may begin by itself (never, where nobody gets together).
let fought = -Infinity;
export const fightDue = () => clockNow() - fought > AGAIN * gatherings().wait;

// The nearest friend free for a fight with it (and that `fits`), if there is one.
export const rival = (me, fits = () => true) => cast.filter(o => free(me, o) && fits(o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];

// Begins a fight of the two, if the host lets them: true then, and the next one waits its time.
export function fight(me, friend, how) {
  if (!hooks.playWith?.(me, [friend], ([gG, gF]) => snowballFight(gG, gF, how))) return false;
  fought = clockNow();
  return true;
}

// Its middle, a little above (where a snowball hits it), and the top of its head.
const middleOf = o => ({ x: o.x, y: o.y - ((o.bbox ? o.y - o.bbox.t : (o.shape.bh + o.shape.leg) * o.s) * 0.6) });
const topOf = o => ({ x: o.x, y: o.bbox ? o.bbox.t + o.s : o.y - (o.shape.bh + o.shape.leg) * o.s });

// Where a ball comes down on its own head: on top of what it has on there, wherever on its body the head is (a snail's).
function onHead(me) {
  const q = crown(me);
  return q ? { x: Math.abs(q.x - me.x) < me.s ? me.x : q.x, y: q.y + me.s } : topOf(me);
}

export const handless = me => armsKind((me.look?.design || me.design).body) === 'none';

// Snow without hands: on its `side` (1 right, -1 left) it pushes some together beside its feet, a nudge at a time,
// till it's a ball. That ball, lying there.
export async function nudge(g, side) {
  const me = g.me, p = me.pose, s = me.s, x = me.x + side * (me.shape.bw / 2 + 1) * s, y = me.y - 1.5 * s;
  let ball = null;
  setShape(me, 'normal', 'front');
  p.eyes = side > 0 ? 'right' : 'left';
  me.rotAround = 'feet';
  try {
    for (let size = 0; size < 3; size++) {
      await animate(230, g, t => {
        me.rot = side * 0.1 * Math.sin(Math.PI * t);
        if (t < 0.5) return;
        ball ??= snowballProp(me, { x, y });
        ball.size = size;
      });
      if (!size && me.anchor) hooks.weather?.take?.(baseOf(me.anchor), x, 1);
      for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x, y, vx: side * rand(1, 6) * s, vy: -rand(4, 9) * s, g: 50 * s, life: rand(280, 420), size: rand(0.4, 0.6), color: SNOW[1], fade: 1 });
    }
    me.rot = 0;
    return ball;
  } catch (e) {
    if (ball) props.delete(ball);
    throw e;
  }
}

// The side of it with room for a ball on what it stands on: the one it faces, if both have.
function roomBeside(me) {
  const side = me.face < 0 ? -1 : 1, q = me.anchor?.ledge.geom(), x = me.x + side * (me.shape.bw / 2 + 3) * me.s;
  return q && (x < q.x1 || x > q.x2) ? -side : side;
}

// The two halves of a kick at a ball on that side: it leans back (by `far`, radians), and kicks it with a hop. The ball goes as the second one begins.
const LEANS = 0.12;
export const leanBack = (g, side, ms = 180, far = LEANS) => animate(ms, g, t => { g.me.rot = -side * far * t; });
export async function kickHop(g, side, far = LEANS) {
  const { me } = g;
  pulse(me, 'stretch');
  await animate(260, g, t => { me.rot = -side * far * (1 - t); me.jump = 4 * 3 * me.s * t * (1 - t); });
  Object.assign(me, { rot: 0, jump: 0 });
}
// And off it goes to `aim` (a point, or a function giving it).
async function kick(g, ball, aim, side, ms, height) {
  await leanBack(g, side);
  await Promise.all([kickHop(g, side), lob(g, ball, { x: ball.x, y: ball.y }, aim, ms, height)]);
}

// Hit! It jumps with its arms up, shakes the snow off and grins.
async function gotIt(g, from) {
  const me = g.me, p = me.pose, s = me.s;
  Object.assign(p, { armL: 'up', armR: 'up', eyes: 'wide' });
  pulse(me, 'stretch');
  await animate(360, g, t => { me.jump = 4 * 5 * s * t * (1 - t); });
  me.jump = 0;
  pulse(me, 'squash');
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'closed' });
  me.rotAround = 'feet';
  await animate(420, g, t => { me.rot = 0.08 * Math.sin(t * 5 * Math.PI) * (1 - t); });
  me.rot = 0;
  p.eyes = from.x < me.x ? 'left' : 'right';
}

// How long a ball is on its way to somebody, and how high it goes: farther, longer and higher.
const flight = (me, from, to, least = 4) => { const far = Math.abs(to.x - from.x) / me.s; return [clamp(far * 16, 320, 760), clamp(far * 0.3, least, 16)]; };

// One pushed together and kicked at `to`: splat.
async function kickAt(g, side, to, s) {
  const me = g.me;
  let ball = null;
  try {
    ball = await nudge(g, side);
    await kick(g, ball, to, side, ...flight(me, ball, to, 7));
    splat(ball.x, ball.y, s);
  } finally {
    if (ball) props.delete(ball);
    Object.assign(me, { rot: 0, jump: 0 });
  }
}

// The friend throws one back: an arm up with a snowball in its hand, and a lob at the snowman's head.
async function throwBack(gF, G, inSnow) {
  const F = gF.me, p = F.pose, s = F.s, dir = Math.sign(G.x - F.x) || 1;
  if (inSnow && handless(F)) { await kickAt(gF, dir, onHead(G), G.s); return; }
  const arm = dir > 0 ? 'armR' : 'armL', hand = dir > 0 ? 'R' : 'L';
  p.eyes = dir > 0 ? 'right' : 'left';
  p[arm] = 'up';
  if (inSnow) p.grip = EMPTY;                      // (whatever it carries, put away)
  const ball = snowballProp(F, { size: 2, held: () => handPoint(F, hand) });
  try {
    await wait(320, gF);
    p[arm] = 'hold';
    pulse(F, 'stretch');
    const from = handPoint(F, hand), to = onHead(G);
    await lob(gF, ball, from, to, ...flight(F, from, to, 5));
    splat(ball.x, ball.y, G.s);
  } finally {
    props.delete(ball);
    p[arm] = 'side';
    if (inSnow) p.grip = null;
  }
}

// One of his: scooped, patted round, and thrown at the friend's middle. Splat.
async function throwAt(gG, F, inSnow) {
  const G = gG.me, dir = Math.sign(F.x - G.x) || 1;
  if (inSnow && handless(G)) { await kickAt(gG, dir, middleOf(F), F.s); return; }
  const ball = await scoop(gG);
  try {
    await hurl(gG, ball, () => middleOf(F), dir);
    splat(ball.x, ball.y, F.s);
  } finally {
    props.delete(ball);
    Object.assign(G.pose, { armsFront: false, armL: 'side', armR: 'side', grip: null, eyes: dir > 0 ? 'right' : 'left' });
  }
}

// A good laugh: eyes shut, a little bounce, a heart (inSnow over the head of a tall one, too).
async function laugh(g, inSnow) {
  const me = g.me, s = me.s, up = inSnow && me.bbox ? Math.max(16 * s, me.y - me.bbox.t + 2 * s) : 16 * s;
  me.pose.eyes = 'closed';
  later(() => fx.heart(me.x, me.y - up, s), 150);
  await animate(700, g, t => { me.jump = Math.abs(Math.sin(t * 3 * Math.PI)) * 1.2 * s; });
  me.jump = 0;
  me.pose.eyes = 'center';
}

export async function snowballFight(gG, gF, { inSnow = false } = {}) {
  const G = gG.me, F = gF.me;
  if (inSnow) { standHere(G); standHere(F); setShape(F, 'normal', 'front'); }
  setShape(G, 'normal', 'front');
  F.pose.eyes = 'center';
  await throwAt(gG, F, inSnow);
  await gotIt(gF, G);
  await throwBack(gF, G, inSnow);
  G.pose.eyes = 'closed';
  G.rotAround = 'feet';
  await animate(420, gG, t => { G.rot = 0.08 * Math.sin(t * 5 * Math.PI) * (1 - t); });
  G.rot = 0;
  await wait(250, gG);
  await throwAt(gG, F, inSnow);
  await gotIt(gF, G);
  await Promise.all([laugh(gG, inSnow), (async () => { await wait(120, gF); await laugh(gF, inSnow); })()]);
}

// Nobody to play with: one straight up, and down it comes on its own head. For every kind of body.
export async function practise(g) {
  const me = g.me, p = me.pose, s = me.s;
  let ball = null;
  standHere(me);
  try {
    if (handless(me)) {
      const side = roomBeside(me);
      ball = await nudge(g, side);
      p.eyes = 'up';
      await kick(g, ball, () => onHead(me), side, 1000, 22 + (me.y - onHead(me).y) / (2 * s));     // (as high over its head as one thrown up)
    } else {
      ball = await scoop(g);
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'up', eyes: 'up' });
      ball.held = () => handPoint(me, 'R');
      await wait(300, g);
      const from = handPoint(me, 'R');
      await lob(g, ball, from, () => onHead(me), 900, 22);
    }
    splat(ball.x, ball.y, s, { power: 0.8 });
    props.delete(ball);
    Object.assign(p, { armR: 'side', eyes: 'closed' });
    pulse(me, 'squash');
    me.rotAround = 'feet';
    await animate(500, g, t => { me.rot = 0.07 * Math.sin(t * 5 * Math.PI) * (1 - t); });
    me.rot = 0;
    p.blink = true; await wait(130, g); p.blink = false;
  } finally {
    if (ball) props.delete(ball);
    Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null, blink: false });
    Object.assign(me, { rot: 0, jump: 0 });
  }
}

export default {
  label: 'Has a snowball fight',
  async idle(g) {
    // On its own a friend only now and then (and less often, or never, as the screen's pace for
    // getting together says); asked to (the preview's test button), it always looks for one.
    const me = g.me, due = !me.idle || fightDue();
    if (!me.anchor) return;
    const friend = due && rival(me);
    if (friend && fight(me, friend)) return;
    await practise(g);
  },
};
