// A snowball fight in the snow, which either of them can win (moves.js begins it; the Snowman's own game without snow is in abilities/snowballfight.js, and what
// both are made of). They throw in turns. A ball hits, flies over the other one, who ducks, or plops into the snow between them, and whoever was hit twice has
// lost. The snow of a hit stays on it until the end, so that anybody can see who is behind. The loser sits down on its bottom in the snow and both laugh. Or it
// wants the last word: it rolls a ball much too big, gets it up over its head, and is under it a moment later.
//
// Everything about how it goes is drawn before the first throw (drawFight). What it does with the snow: a ball is made of a unit of what lies there, and just that is offered back
// to the snow where it comes down. Its numbers are `fight` in snow.js, lengths in the pixels of whoever does it.
import { env, wait, animate, clamp, lerp, rand, easeOut, easeInOut } from '../core.js';
import { cast, baseOf, handPoint, pulse, setShape, spanOf, standHere } from '../companion.js';
import { hooks } from '../hooks.js';
import { eyesOn } from '../pointer-moves.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { happyHop } from '../acts.js';
import { sameSurface } from '../abilities/company.js';
import { asLongAs, everyFrame, placeOn } from '../abilities/footing.js';
import { bigSnowball, lob, scoop, splat, takesOne } from '../abilities/snowball.js';
import { asFight, flight, handless, kickHop, laugh, leanBack, middleOf, nudge, onHead } from '../abilities/snowballfight.js';
import { shake, snowBurst } from '../abilities/snowdive.js';
import { EMPTY } from '../abilities/weapons.js';
import { underSnow } from './bury.js';
import { whileAllSeen } from './hidden.js';
import { snowOn } from './hits.js';
import { dip, laugh as giggles } from './reactions.js';
import { SNOW_WEATHER } from './snow.js';

const { fight: own } = SNOW_WEATHER, STAYS = { ...SNOW_WEATHER, specks: { ...SNOW_WEATHER.specks, sticks: Infinity } };

// ---------- how it goes ----------
// One of them, 0 or 1, begins. throws: what becomes of each, { by, goes: 'hit', 'high' or 'short', cross: whether the one it hits is cross about it }; two misses in a row are of both
// kinds. loser: who was hit twice, lastWord: whether it tries that. `number()`: from 0 up to 1, where the drawing comes from.
export function drawFight(number = Math.random) {
  const begins = number() < 0.5 ? 0 : 1, hits = [0, 0], throws = [];       // (hits: how often each was hit)
  // With so many throws to come, the other one's first: whether one of them can still be hit twice.
  const canEnd = (by, left) => Math.ceil(left / 2) >= 2 - hits[by] || Math.floor(left / 2) >= 2 - hits[1 - by];
  for (let misses = 0, by = begins; Math.max(...hits) < 2; by = 1 - by) {
    const must = misses === own.misses || !canEnd(by, own.most - throws.length - 1), cross = number() < 0.5;
    if (must || number() < own.hits) { throws.push({ by, goes: 'hit', cross }); hits[1 - by]++; misses = 0; } else {
      const before = misses ? throws.at(-1).goes : null, goes = before ? (before === 'high' ? 'short' : 'high') : number() < 0.5 ? 'high' : 'short';
      throws.push({ by, goes, cross }); misses++;
    }
  }
  return { begins, throws, loser: hits.indexOf(2), lastWord: throws.length <= own.quick && number() < own.last };
}

// The whole of it, with both run tokens. It's over when the snow is switched off, when one of them is put somewhere else, or when a window is put in front of one of them (hidden.js).
export const snowFight = (gA, gB, game = drawFight()) => whileAllSeen(gs => asFight(gs, () => goesOn(...gs, game)))([gA, gB]);
async function goesOn(gA, gB, game) {
  for (const { me } of [gA, gB]) standHere(me);
  if (!sameSurface(gA.me, gB.me)) return;
  const weather = hooks.weather, ledge = baseOf(gA.me.anchor), tokens = asLongAs([gA, gB], () => !!weather && hooks.weather === weather && weather.on?.() !== false && sameSurface(gA.me, gB.me));
  const both = tokens.map((g, i) => ({ g, me: g.me, dir: Math.sign(tokens[1 - i].me.x - g.me.x) || (i ? -1 : 1), bare: handless(g.me), marks: null }));
  const yard = yardOn(ledge);
  try {
    for (const one of both) ready(one);
    await wait(own.begins, both[0].g);
    for (const [n, { by, goes, cross }] of game.throws.entries()) {
      for (const { g } of both) g.tempo = own.pace[Math.min(n, own.pace.length - 1)];         // (faster and faster)
      const one = both[by], other = both[1 - by], ends = n === game.throws.length - 1;
      const ball = await makes(yard, one, other);
      await { hit, high, short }[goes](yard, one, other, ball);
      if (!ends) await (goes === 'hit' ? Promise.all([cheers(one), gotIt(other, cross)]) : Promise.all([oops(one), ha(other)]));
    }
    for (const { g } of both) g.tempo = 1;
    const loser = both[game.loser], winner = both[1 - game.loser], big = game.lastWord && roomForBig(yard, loser, winner);
    await (big ? lastWord(yard, loser, winner, big) : takesItWell(loser, winner));
  } finally {
    for (const ball of yard.balls) drops(yard, ball);
    if (yard.loose) yard.puts(yard.loose.at().x, yard.loose.units);
    for (const { me, marks } of both) {
      marks?.off();
      Object.assign(me.pose, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null, legs: 'stand', pace: 1 });
      Object.assign(me, { rot: 0, jump: 0, sink: 0, steady: false });
    }
  }
}

// ---------- what they do ----------
// The snow they stand in, and the balls that are somewhere just now. (`loose`: what was taken for one that isn't a ball yet; top(x): how high the snow is drawn there, page pixels.)
export const yardOn = ledge => ({ ledge, balls: new Set(), loose: null, top: x => (hooks.weather?.seenAt?.(ledge, x) ?? 0) * env.S,
  puts: (x, units, on = ledge) => { if (units > 0) hooks.weather?.put?.(on, x, units); } });
const ahead = dir => (dir > 0 ? 'right' : 'left');
// It stands there turned to the front (one whose front looks to a side, to the other one), what it carries put away.
export function ready({ me, dir }) {
  setShape(me, 'normal', 'front', dir);
  Object.assign(me.pose, { grip: EMPTY, eyes: ahead(dir) });
  me.rotAround = 'feet';
}
// Leaning, it goes over a corner of its feet, not into the ground.
export const tilts = (me, rot) => { me.rot = rot; me.jump = Math.abs(Math.sin(rot)) * me.shape.bw / 2 * me.s; };
// Its token for a while in which its eyes go along with something.
const watching = ({ g, me }, it) => everyFrame(g, () => eyesOn(me, it));

// Its next ball, while the other one (if there is one: teasing.js) waits for what is coming. (`one.looks()`: where its eyes are all the while, if they don't leave whom it is for. `one.there(x)`: whether there is any snow to be seen there: if not it
// has no ball in the end, null. In a fight nobody asks any more.)
export async function makes(yard, one, other = null) {
  const { g, me, dir, bare, looks, there } = one;
  if (other) other.me.pose.eyes = ahead(other.dir);
  const takes = takesOne(me, yard.ledge), keeps = x => { const units = takes(x); yard.loose = { at: placeOn(yard.ledge, x, me.y), units }; return units; };
  const ball = await (bare ? nudge(g, dir, keeps, { looks, there }) : scoop(g, keeps, { looks, there }));
  yard.loose = null;
  Object.assign(me.pose, { armsFront: false, armL: 'side', armR: 'side', eyes: looks?.() ?? ahead(dir) });
  if (!ball) return null;
  yard.balls.add(ball);
  ball.held ||= placeOn(yard.ledge, ball.x, ball.y);
  return ball;
}
// Up with it on one hand, in front of its face, as it was between both.
async function raise(g, ball, hand, ms) {
  const p = g.me.pose, arm = 'arm' + hand, other = hand === 'R' ? 'armL' : 'armR', from = ball.held;
  let k = 0;
  ball.held = () => { const a = from(), b = handPoint(g.me, hand); return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }; };
  p.armsFront = true;
  await animate(ms, g, t => { k = easeInOut(t); p[arm] = lerp(-0.7, -Math.PI, k); p[other] = -0.7 * (1 - k); });
  Object.assign(p, { armsFront: false, [other]: 'side' });
}
// It leans back and lets go of it, with an arm or with a kick: flies(from) from there on, a place that goes along with the window. It winds up in `winds`, by `leans` (radians), and stays like that for `stays`. `raises`: how long it takes to bring
// the ball up from in front of it. `over()`: where a large one is held over its head, on both hands.
export async function lets(yard, { g, me, dir, bare }, ball, flies, { winds, leans, stays = 0, raises = 0, over = null } = own) {
  const p = me.pose, hand = dir > 0 ? 'R' : 'L', arms = over ? ['armL', 'armR'] : ['arm' + hand], both = way => { for (const arm of arms) p[arm] = way; };
  // (It is where it was held until the frame in which it begins to fly.)
  const goes = () => { Object.assign(ball, ball.held()); return flies(placeOn(yard.ledge, ball.x, ball.y)); };
  me.rotAround = 'feet';
  if (!bare && raises && !over) await raise(g, ball, hand, raises);
  if (!bare) { both('up'); ball.held = over ?? (() => handPoint(me, hand)); }
  await leanBack(g, dir, winds, leans, tilts);
  if (stays) await wait(stays, g);
  if (bare) { await Promise.all([kickHop(g, dir, leans, tilts), goes()]); return; }
  both('hold');
  pulse(me, 'stretch');
  await Promise.all([goes(), animate(own.swings, g, t => {
    if (t > 0.45) both('side');
    tilts(me, dir * leans * (t < 0.35 ? lerp(-1, 0.6, easeOut(t / 0.35)) : 0.6 * (1 - easeInOut((t - 0.35) / 0.65))));
  })]);
  tilts(me, 0);
}
// It is gone: burst, and its snow is where it came down (`on`: another surface than theirs).
export function drops(yard, ball, { on, power = 0.5, s = ball.owner.s } = {}) {
  const { x, y } = ball.held ? ball.held() : ball;
  yard.balls.delete(ball); props.delete(ball);
  splat(x, y, s, { power });
  yard.puts(x, ball.units, on);
}

// Splat, on its head or against its side.
async function hit(yard, one, other, ball) {
  const { me } = other, to = rand(0, 1) < 0.5 ? () => onHead(me) : () => { const { x, y } = middleOf(me); return { x: x - one.dir * me.shape.bw / 4 * me.s, y }; };
  await lets(yard, one, ball, async from => {
    const [ms, up] = flight(one.me, from(), to(), one.bare ? 7 : 5);
    await Promise.all([lob(one.g, ball, from, to, ms, up), wait(ms, watching(other, ball))]);
  });
  const { x, y } = ball;
  drops(yard, ball, { power: 1, s: me.s });
  if (!other.marks || !props.has(other.marks.prop)) other.marks = snowOn(me, STAYS, () => cast);
  other.marks.add(x, y, own.sticks);
}

// It sees that one coming and ducks. The ball flies over it, into the snow behind it or past the end of the window, and it looks after it.
async function high(yard, one, other, ball) {
  const { g, me } = other;
  await lets(yard, one, ball, async from => {
    const way = overIt(yard, one, other, from()), fall = lob(one.g, ball, from, way.to, way.ms, way.up).then(() => drops(yard, ball, { on: way.on }));
    fall.catch(() => {});
    const early = Math.max(0, way.near - own.ducks[0]);
    await wait(early, watching(other, ball));
    me.pose.eyes = 'wide';
    await dip(g, own.ducks[1]);
    await wait(own.after, watching(other, ball));
  });
}
// How much of the edge one needs to either side of its middle, in a fight: behind it a ball comes down that went too high.
export const fightsWithin = me => (Math.max(...spanOf(me).map(Math.abs)) + own.behind) * me.s;
// The way of a ball over the other one, clear of all of its head, to a place behind it: { to, on: the surface that is on, ms, up: how high (as for lob), near: when it gets to it }.
function overIt({ ledge }, { me: { s }, dir }, { me }, from) {
  const half = me.shape.bw / 2 * me.s, top = (me.bbox?.t ?? me.y - (me.shape.bh + me.shape.leg) * me.s) - own.clears * s;
  // (Behind all of it: a tail is wider than the body.)
  const far = Math.max(half, me.bbox ? dir * ((dir > 0 ? me.bbox.r : me.bbox.l) - me.x) : 0);
  let x = me.x + dir * (far + own.behind * me.s), y = me.y, up = own.least * s, ms = flight({ s }, from, me)[0] * Math.abs((x - from.x) / (me.x - from.x)), on = ledge;
  const part = at => (at - from.x) / (x - from.x);
  for (const at of [me.x - dir * half, me.x, me.x + dir * far]) { const t = part(at); if (t > 0.05) up = Math.max(up, (lerp(from.y, y, t) - top) / (4 * t * (1 - t))); }
  const near = ms * Math.max(0, part(me.x - dir * half)), q = ledge.geom(), x0 = x;
  // Past the end it falls on in the same arc, down to what is under that.
  if (q && (x < q.x1 || x > q.x2)) for (let k = 0, long = 1; k < 3; k++) {
    const { ledge: under, g } = world.surfaceBelow(x, q.y + 3), a = 4 * up, b = y - from.y - a;
    long = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * (from.y - g.y)))) / (2 * a);
    x = from.x + (x0 - from.x) * long; on = under;
    if (k === 2) { ms *= long; up *= long * long; y = g.y; }
  }
  return { to: placeOn(on, x, y), on, ms, up: up / s, near };
}

// Plop, into the snow between them. Both look at it.
async function short(yard, one, other, ball) {
  const { ledge } = yard, side = ({ me, dir }) => me.x + dir * me.shape.bw / 2 * me.s, x = lerp(side(one), side(other), own.short), to = placeOn(ledge, x, one.me.y - yard.top(x));
  await lets(yard, one, ball, async from => {
    const [ms, up] = flight(one.me, from(), to(), 6);
    await Promise.all([lob(one.g, ball, from, to, ms, up), wait(ms, watching(other, ball))]);
    splat(ball.x, ball.y, one.me.s, { power: 0.4 });
    yard.puts(ball.x, ball.units); ball.units = 0;
    // It sticks there, and falls apart by and by.
    ball.held = to;
    (async () => { await wait(own.lies, other.g); for (const size of [1, 0]) { ball.size = size; await wait(110, other.g); } yard.balls.delete(ball); props.delete(ball); })().catch(() => {});
  });
  await Promise.all([one, other].map(each => wait(own.stares, watching(each, to()))));
}

// Yes!
async function cheers({ g, me, dir }) {
  Object.assign(me.pose, { armL: 'up', armR: 'up', eyes: 'closed' });
  await animate(300, g, t => { me.jump = 4 * 2.5 * me.s * t * (1 - t); });
  me.jump = 0;
  Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: ahead(dir) });
}
// Hit! A hop with its arms up.
async function jolts({ g, me }) {
  Object.assign(me.pose, { armL: 'up', armR: 'up', eyes: 'wide' });
  pulse(me, 'stretch');
  await animate(320, g, t => { me.jump = 4 * 5 * me.s * t * (1 - t); });
  me.jump = 0;
  pulse(me, 'squash');
  Object.assign(me.pose, { armL: 'side', armR: 'side' });
}
// It shakes itself (what sticks to it stays there), and laughs about it or is cross: it stamps, and a mark of its temper pops up over its head.
async function gotIt(one, cross) {
  const { g, me, dir } = one;
  await jolts(one);
  me.pose.eyes = 'closed';
  await animate(340, g, t => { me.rot = 0.08 * Math.sin(t * 5 * Math.PI) * (1 - t); });
  me.rot = 0;
  me.pose.eyes = ahead(dir);
  if (!cross) { await giggles(g); me.pose.eyes = ahead(dir); return; }
  await stamps(one);
}
const TEMPER = [[-2, -1], [-1, -1], [-1, -2], [1, -2], [1, -1], [2, -1], [-2, 1], [-1, 1], [-1, 2], [1, 2], [1, 1], [2, 1]].map(([c, r]) => [c, r, '#E5484D']);
const DROP = [[0, 0, '#9AD4F5'], [0, 1, '#6DB9EA'], [1, 1, '#6DB9EA'], [0, 2, '#6DB9EA'], [1, 2, '#6DB9EA']];
// A small sign over the shoulder on that side.
const sign = ({ me }, side, art, more) => { const { s, bbox } = me; if (bbox) fx.emit({ kind: 'sprite', art, x: me.x + side * me.shape.bw / 2 * s, y: bbox.t - 2 * s, scale: Math.max(1, Math.round(s * 0.7)), ...more }); };
async function stamps(one) {
  const { g, me, dir } = one;
  sign(one, -dir, TEMPER, { life: 700, vy: -2 * me.s });
  for (let k = 0; k < 2; k++) {
    await animate(170, g, t => { me.jump = 4 * 1.6 * me.s * t * (1 - t); });
    me.jump = 0;
    pulse(me, 'squash');
    snowBurst(me.x, me.y, me.s, 4, 0.5);
    await wait(70, g);
  }
}
// Over it or not as far: it looks at who that was, and laughs.
async function ha({ g, me, dir }) {
  me.pose.eyes = ahead(dir);
  await wait(own.looks, g);
  await giggles(g);
  me.pose.eyes = ahead(dir);
}
// Who, me? It makes itself small and looks somewhere else.
export async function oops(one) {
  const { g, me, dir } = one;
  me.pose.eyes = 'closed';
  setShape(me, 'squash', 'front', dir);
  await wait(own.looks, g);
  me.pose.eyes = 'up';
  sign(one, -dir, DROP, { life: 620, vx: -dir * 5 * me.s, vy: -5 * me.s, g: 26 * me.s });
  await wait(420, g);
  setShape(me, 'normal', 'front', dir);
}

// ---------- the end ----------
const heartOver = me => (me.bbox ? Math.max(16 * me.s, me.y - me.bbox.t + 2 * me.s) : 16 * me.s);
// Both laugh about it, the winner first, and the snow comes off them.
const laughs = async (winner, loser) => {
  await Promise.all([laugh(winner.g, heartOver(winner.me)), (async () => { await wait(120, loser.g); await laugh(loser.g, heartOver(loser.me)); })()]);
};
async function wins({ g, me, dir }) {
  Object.assign(me.pose, { armL: 'up', armR: 'up', eyes: 'closed' });
  await happyHop(g, 2);
  Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: ahead(dir) });
}
// Down on its bottom in the snow, and up again when they have had their laugh.
async function takesItWell(loser, winner) {
  const { g, me, dir } = loser, p = me.pose, sits = Math.max(2, me.shape.leg + 0.5) / (me.shape.bh + me.shape.leg);
  await Promise.all([wins(winner), (async () => {
    await jolts(loser);
    me.steady = true;
    p.eyes = 'closed';
    await animate(140, g, t => { me.sink = sits * easeOut(t); });
    pulse(me, 'squash');
    snowBurst(me.x, me.y, me.s, 14, 0.8);
    Object.assign(p, { armL: 'reach', armR: 'reach' });
    await wait(260, g);
    p.eyes = 'wide';
    await wait(160, g);
  })()]);
  await laughs(winner, loser);
  Object.assign(p, { armL: 'side', armR: 'side' });
  loser.marks?.off(300); winner.marks?.off(300);
  const { sink } = me;
  await Promise.all([shake(winner.g, 300), animate(300, g, t => { me.sink = sink * (1 - easeOut(t)); me.jump = 4 * 2 * me.s * t * (1 - t); })]);
  Object.assign(me, { sink: 0, jump: 0, steady: false });
  await shake(g, 260);
}

// The last word: { side: on which side of it there is room to roll it, away from the winner if it can, r: how large it gets }, or null.
function roomForBig({ ledge }, { me, dir }, winner) {
  const { s } = me, q = ledge.geom(), r = clamp(Math.round(me.shape.bw / 2 + 1), ...own.big), half = me.shape.bw / 2, needs = (half + 2 * r + 1) * s;
  const lo = Math.max(q?.x1 ?? Infinity, 0), hi = Math.min(q?.x2 ?? -Infinity, env.W), between = Math.abs(winner.me.x - me.x) - winner.me.shape.bw / 2 * winner.me.s;
  if ((me.bbox?.t ?? 0) - (2 * r + 3) * s < (world.ceiling() ?? 0)) return null;
  const side = [-dir, dir].find(d => (d > 0 ? me.x + needs <= hi : me.x - needs >= lo) && (d !== dir || between > needs));
  return side ? { side, r } : null;
}
async function lastWord(yard, loser, winner, { side, r }) {
  const { g, me, dir, bare } = loser, p = me.pose, { s } = me, half = me.shape.bw / 2;
  const takes = takesOne(me, yard.ledge);
  let big = null, units = [];
  // (Its snow comes down spread out under it.)
  const bursts = () => {
    if (!units.length) return;
    props.delete(big);
    splat(big.x, big.y - r * s / 2, s, { power: 1.6 });
    units.forEach((n, i) => yard.puts(big.x + (i - (units.length - 1) / 2) * env.S, n));
    units = [];
  };
  try {
    await Promise.all([wins(winner), (async () => {
      await jolts(loser);
      await stamps(loser);
      // It rolls it together, and it gets larger and larger.
      const at = placeOn(yard.ledge, me.x, me.y), arm = side > 0 ? 'armR' : 'armL';
      let last = null;
      big = bigSnowball(me, { r: 1, x: me.x + side * (half + 1) * s });
      Object.assign(p, { eyes: ahead(side), [arm]: 'hold' });
      await animate(own.rolls, g, t => {
        big.r = lerp(1, r, easeInOut(t));
        big.x = at().x + side * (half + big.r) * s; big.y = at().y;
        big.angle = side * 9 * easeInOut(t);
        tilts(me, side * 0.09 * Math.abs(Math.sin(t * 3 * Math.PI)));
        const column = Math.floor(big.x / env.S);
        if (column !== last) { last = column; units.push(takes(big.x)); snowBurst(big.x, big.y, s, 2, 0.5); }
      });
      tilts(me, 0);
      p[arm] = 'side';
    })()]);
    const look = watching(winner, big), from = placeOn(yard.ledge, big.x, big.y);
    const lies = () => { const { x, y } = from(); Object.assign(big, { x, y }); };     // (until it is lifted, also on a window that is moved)
    const over = () => ({ x: me.x, y: me.y - high });
    let high = me.y - me.bbox.t;
    if (bare) {
      // Up with it, with all it has.
      p.eyes = 'up';
      await Promise.all([leanBack(g, side, 260, 0.2, tilts), animate(260, g, lies)]);
      await Promise.all([kickHop(g, side, 0.2, tilts), lob(g, big, from, over, own.lifts * 1.5, 8), wait(own.lifts * 1.5, look)]);
    } else {
      // Up over its head with it, on both hands. There it wobbles.
      Object.assign(p, { armL: 'up', armR: 'up', eyes: 'up' });
      pulse(me, 'squash');
      await animate(120, g, lies);
      high = me.y - Math.min(me.bbox.t, handPoint(me, 'L').y);
      await Promise.all([lob(g, big, from, over, own.lifts, 3), wait(own.lifts, look)]);
      winner.me.pose.eyes = 'wide';
      await animate(own.wobbles, g, t => {
        const a = Math.sin(t * 5 * Math.PI) * (0.35 + 0.65 * t);
        tilts(me, -0.09 * a);
        Object.assign(big, { x: me.x + 2.6 * a * s, y: me.y - high, angle: side * 9 + 0.3 * a });
        p.eyes = t > 0.75 ? 'wide' : a > 0 ? 'right' : 'left';
      });
    }
    tilts(me, 0);
    winner.me.pose.eyes = p.eyes = 'wide';
    // And down on itself.
    const { x: x0 } = big;
    await animate(own.falls, g, t => { Object.assign(big, { x: lerp(x0, me.x, t), y: me.y - high * (1 - t * t) }); if (t > 0.5) setShape(me, 'squash', 'front', dir); });
    loser.marks?.clear();
    await Promise.all([underSnow(g, { kind: SNOW_WEATHER, contact: { anchor: me.anchor }, lid: Math.round(r * s / env.S) }), (async () => { await wait(90, winner.g); bursts(); winner.me.pose.eyes = 'wide'; })()]);
  } finally { if (big) bursts(); }
  ready(loser); p.eyes = 'center';
  winner.marks?.off();
  await laughs(winner, loser);
}
