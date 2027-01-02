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
// Where snow lies everybody throws one up now and then (practise): one without hands pushes its snowball together beside
// its feet and kicks it (nudge, kick). The fight they have there is another game, with an open end (engine/weather/fight.js,
// made of parts of this one), and so is the Snowman's when he and the friend stand in snow.
//
// Fights are paced for the whole page, whoever starts them: fightDue says whether one may begin, fight begins it.

import { laterIn } from './recipient.js';
import { clockNow } from '../clock.js';
import { wait, animate, clamp, isCurrent, rand } from '../core.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { gatherings } from '../activity.js';
import { armsKind } from '../arms.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { findsNone, scoop, hurl, snowballProp, lob, splat, takesOne, SNOW } from './snowball.js';
import { placeOn } from './footing.js';
import { crown } from './ontop.js';

const AGAIN = 3 * 60000;         // on their own, a fight at most once in this long on the whole page (ms), at normal activity
const NEAR = 110;                // how far off a friend can be (its pixels)
const CLOSE = 18;                // and how close at least, to have room to throw

// Free to play: on screen, standing about (not upside down, nor evil), near enough and not too near.
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && o.anchor.rest !== 'hang' && !o.moving && !o.held && !o.sleeping
  && !o.atHome && !o.dancing && !o.evil && Math.abs(o.x - me.x) < NEAR * me.s && Math.abs(o.x - me.x) > CLOSE * me.s
  && Math.abs(o.y - me.y) < 60 * me.s;

// When the last fight on this page began, how many there were, and whether another may begin by itself, so long `after` that one (never, where nobody gets together).
let fought = -Infinity, begun = 0;
export const fightsBegun = () => begun;
export const fightDue = (after = AGAIN) => clockNow() - fought > after * gatherings().wait;
// One begins (for two that are together already).
export const fightBegins = () => { fought = clockNow(); begun++; };
// The two that have one now, of whichever kind, or null: from when they agree on it. And one of theirs, does(), with both run tokens.
let on = null;
export const fighters = () => (on?.every(isCurrent) ? on.map(g => g.me) : null);
export async function asFight(gs, does) {
  on = gs;
  try { return await does(); } finally { if (on === gs) on = null; }
}

// The nearest friend free for a fight with it (and that `fits`), if there is one.
export const rival = (me, fits = () => true) => cast.filter(o => free(me, o) && fits(o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];

// Begins a fight of the two, if the host lets them: true then, and the next one waits its time. `game`: which one, with both run tokens.
export function fight(me, friend, { game = snowballFight } = {}) {
  if (!hooks.playWith?.(me, [friend], ([gG, gF]) => game(gG, gF))) return false;
  on = [me, friend].map(one => ({ me: one, n: one.gen }));      // (what they did before has to end first)
  fightBegins();
  return true;
}

// Its middle, a little above (where a snowball hits it), and the top of its head.
export const middleOf = o => ({ x: o.x, y: o.y - ((o.bbox ? o.y - o.bbox.t : (o.shape.bh + o.shape.leg) * o.s) * 0.6) });
const topOf = o => ({ x: o.x, y: o.bbox ? o.bbox.t + o.s : o.y - (o.shape.bh + o.shape.leg) * o.s });

// Where a ball comes down on its own head: on top of what it has on there, wherever on its body the head is (a snail's).
export function onHead(me) {
  const q = crown(me);
  return q ? { x: Math.abs(q.x - me.x) < me.s ? me.x : q.x, y: q.y + me.s } : topOf(me);
}

export const handless = me => armsKind((me.look?.design || me.design).body) === 'none';

// Snow without hands: on its `side` (1 right, -1 left) it pushes some together beside its feet, a nudge at a time,
// till it's a ball. That ball, lying there (`units`, `takes`, `looks`, `there`: as scoop has them).
export async function nudge(g, side, takes = takesOne(g.me), { looks = () => (side > 0 ? 'right' : 'left'), there = () => true } = {}) {
  const me = g.me, p = me.pose, s = me.s, at = placeOn(me.anchor && baseOf(me.anchor), me.x + side * (me.shape.bw / 2 + 1) * s, me.y - 1.5 * s);
  let ball = null, none = false;
  setShape(me, 'normal', 'front');
  p.eyes = looks();
  me.rotAround = 'feet';
  try {
    for (let size = 0; size < 3; size++) {
      await animate(230, g, t => {
        me.rot = side * 0.1 * Math.sin(Math.PI * t);
        if (ball) Object.assign(ball, at());
        if (t < 0.5 || none) return;
        if (!ball && !there(at().x)) { none = true; return; }
        ball ??= snowballProp(me, at());
        ball.size = size;
      });
      if (none) { me.rot = 0; await findsNone(g); return null; }
      const { x, y } = at();
      if (!size) ball.units = takes(x);
      for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x, y, vx: side * rand(1, 6) * s, vy: -rand(4, 9) * s, g: 50 * s, life: rand(280, 420), size: rand(0.4, 0.6), color: SNOW[1], fade: 1 });
    }
    me.rot = 0;
    return ball;
  } catch (e) {
    if (ball) props.delete(ball);
    throw e;
  }
}

// The side of it with room for a ball on what it stands on, and with snow for one (`there`): the one it faces, if both have.
function roomBeside(me, there) {
  const side = me.face < 0 ? -1 : 1, q = me.anchor?.ledge.geom(), x = me.x + side * (me.shape.bw / 2 + 3) * me.s, beside = side => there(me.x + side * (me.shape.bw / 2 + 1) * me.s);
  return (q && (x < q.x1 || x > q.x2)) || (!beside(side) && beside(-side)) ? -side : side;
}

// The two halves of a kick at a ball on that side: it leans back (by `far`, radians), and kicks it with a hop. The ball goes as the second one begins.
const LEANS = 0.12;
// (`tilts(me, rot)`: turns it that far, for one that does it another way.)
const turns = (me, rot) => { me.rot = rot; };
export const leanBack = (g, side, ms = 180, far = LEANS, tilts = turns) => animate(ms, g, t => tilts(g.me, -side * far * t));
export async function kickHop(g, side, far = LEANS, tilts = turns) {
  const { me } = g;
  pulse(me, 'stretch');
  await animate(260, g, t => { me.jump = 0; tilts(me, -side * far * (1 - t)); me.jump += 4 * 3 * me.s * t * (1 - t); });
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
export const flight = (me, from, to, least = 4) => { const far = Math.abs(to.x - from.x) / me.s; return [clamp(far * 16, 320, 760), clamp(far * 0.3, least, 16)]; };

// The friend throws one back: an arm up with a snowball in its hand, and a lob at the snowman's head.
async function throwBack(gF, G) {
  const F = gF.me, p = F.pose, dir = Math.sign(G.x - F.x) || 1;
  const arm = dir > 0 ? 'armR' : 'armL', hand = dir > 0 ? 'R' : 'L';
  p.eyes = dir > 0 ? 'right' : 'left';
  p[arm] = 'up';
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
  }
}

// One of his: scooped, patted round, and thrown at the friend's middle. Splat.
async function throwAt(gG, F) {
  const G = gG.me, dir = Math.sign(F.x - G.x) || 1;
  const ball = await scoop(gG);
  try {
    await hurl(gG, ball, () => middleOf(F), dir);
    splat(ball.x, ball.y, F.s);
  } finally {
    props.delete(ball);
    Object.assign(G.pose, { armsFront: false, armL: 'side', armR: 'side', grip: null, eyes: dir > 0 ? 'right' : 'left' });
  }
}

// A good laugh: eyes shut, a little bounce, a heart (`up` screen pixels over its feet).
export async function laugh(g, up = 12 * g.me.s) {
  const me = g.me, s = me.s;
  me.pose.eyes = 'closed';
  laterIn(g, () => fx.heart(me.x, me.y - up, s), 150);
  await animate(700, g, t => { me.jump = Math.abs(Math.sin(t * 3 * Math.PI)) * 1.2 * s; });
  me.jump = 0;
  me.pose.eyes = 'center';
}

export const snowballFight = (gG, gF) => asFight([gG, gF], () => hisFight(gG, gF));
async function hisFight(gG, gF) {
  const G = gG.me, F = gF.me;
  setShape(G, 'normal', 'front');
  F.pose.eyes = 'center';
  await throwAt(gG, F);
  await gotIt(gF, G);
  await throwBack(gF, G);
  G.pose.eyes = 'closed';
  G.rotAround = 'feet';
  await animate(420, gG, t => { G.rot = 0.08 * Math.sin(t * 5 * Math.PI) * (1 - t); });
  G.rot = 0;
  await wait(250, gG);
  await throwAt(gG, F);
  await gotIt(gF, G);
  await Promise.all([laugh(gG), (async () => { await wait(120, gF); await laugh(gF); })()]);
}

// A ball that somebody throws up over itself: how long it is on its way, and how high it goes over that (its pixels). (Kicked up from its feet, `low`, it gets as high over its head as one thrown up.)
export const tossOf = (me, low = false) => (low ? { ms: 1000, high: 22 + (me.y - onHead(me).y) / (2 * me.s) } : { ms: 900, high: 22 });
// Up it goes from where it is, out of a hand or (`low`) kicked by whoever has it on that `side`, and down onto their own head, where they shake it off. `R`: how large it is, from its middle (page pixels), if it is a large one. lands(): what there
// is between the hit and the shaking.
export async function ontoItself(g, ball, { low = false, side = 1, R = 0, lands = null } = {}) {
  const { me } = g, p = me.pose, { ms, high } = tossOf(me, low), head = () => { const { x, y } = onHead(me); return { x, y: y - 0.6 * R }; };
  if (low) await kick(g, ball, head, side, ms, high); else await lob(g, ball, { x: ball.x, y: ball.y }, head, ms, high);
  splat(ball.x, ball.y, me.s, { power: R ? 1.4 : 0.8 });
  props.delete(ball);
  await lands?.();
  Object.assign(p, { armR: 'side', eyes: 'closed' });
  pulse(me, 'squash');
  me.rotAround = 'feet';
  await animate(500, g, t => { me.rot = 0.07 * Math.sin(t * 5 * Math.PI) * (1 - t); });
  me.rot = 0;
  p.blink = true; await wait(130, g); p.blink = false;
}

// Nobody to play with: one straight up, and down it comes on its own head. For every kind of body. (`there`: as scoop has it. `must`: it makes one also where there is none; that only says on which side, then.)
export async function practise(g, { there = () => true, must = false } = {}) {
  const me = g.me, p = me.pose, finds = must ? () => true : there;
  let ball = null;
  standHere(me);
  try {
    if (handless(me)) {
      const side = roomBeside(me, there);
      ball = await nudge(g, side, undefined, { there: finds });
      if (!ball) return;
      p.eyes = 'up';
      await ontoItself(g, ball, { low: true, side });
    } else {
      ball = await scoop(g, undefined, { there: finds });
      if (!ball) return;
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'up', eyes: 'up' });
      ball.held = () => handPoint(me, 'R');
      await wait(300, g);
      Object.assign(ball, handPoint(me, 'R'));
      await ontoItself(g, ball);
    }
  } finally {
    if (ball) props.delete(ball);
    Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null, blink: false });
    Object.assign(me, { rot: 0, jump: 0 });
  }
}

export default {
  label: 'Snowball fight',
  size: ['medium', 'big'],
  async idle(g) {
    // On its own a friend only now and then (and less often, or never, as the screen's pace for
    // getting together says); asked to (the preview's test button), it always looks for one.
    // (While there is snow to play in, only so many: hooks.weather.)
    const me = g.me, due = !me.idle || (fightDue() && (hooks.weather?.mayFight?.() ?? true));
    if (!me.anchor) return;
    // (One throw at a time on a page: not while somebody else throws in the snow, nor at whom that would spoil something for, nor over the heads of who builds a snowman.)
    const friend = due && !hooks.weather?.thrower?.() && rival(me, o => !hooks.weather?.apart?.(o) && !hooks.weather?.across?.(me, o));
    if (friend && (hooks.weather?.fights?.(me, friend) || fight(me, friend))) return;     // (in the snow: the game there)
    await practise(g);
  },
};
