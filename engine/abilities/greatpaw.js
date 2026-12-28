// The paw of Bastet, her last resort when she's losing a fight (fights.js calls ultra). She isn't in a hurry, and she isn't angry: she
// plays. She yawns, she stretches, she sits down and lifts one small paw, sparks of gold about it. And out of the top of the screen comes a
// cat's paw as high as the screen, in her own fur and gold: it does what her small one does, in the same moment. She bats whoever it is for one
// way, like a toy. She waits (perhaps that was all?). She pulls it back to her. She draws her paw back, far back, and the great one goes up
// behind her. Whoever it is runs. One slap, flat, from the side: it flies off the other side of the screen in one line, turning, with all the
// colors of her bracelet behind it. She licks her paw. A little later somebody looks round the edge of the screen, and hops back in, dizzy.
//
// ultra(g, targets, strike): several targets are batted one into the other, pulled back into a row, and all go in the one slap, one after the
// other as it reaches them.
//
// Both paws are in pawparts.js. Whoever it plays with is off its feet for real (holding), and never anything but itself, so it can be picked up at any
// moment. In a friendly duel the slap strikes the opponent, who is dazed from then on, wherever it flies. An opponent in an
// unfriendly duel or someone who only watched would pop, so that blow waits until they are off the screen.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, isCurrent, lerp, clamp, rand, pick, Cancelled, easeOut, easeInOut } from '../core.js';
import { cast, setShape, spanOf } from '../companion.js';
import { fallDown } from '../travel.js';
import { FLOOR, floorY } from '../world.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import { colorOf } from '../pixels.js';
import * as fx from '../particles.js';
import { holding } from './footing.js';
import { slam } from './warleap.js';
import { strike as poses, onFeet } from './catposes.js';
import { greatPaw, smallPaw, lookOf, PAW } from './pawparts.js';
import { before, flies, clash } from './godsclash.js';

const GOLD = ['#FFF6CF', '#FFE680', '#FFC93C'], DUST = ['#FFF4DE', '#EBD5AE', '#E7B964', '#FFE680'];
const BRACELET = ['@Y', '@G', '@R', '@T', '@B'];     // its colors, as they fly behind whoever is slapped
const FLIGHT = 480, HOP = 170;                 // ms one flies that was batted, and of the little bounce it ends with
const BLOW = 1.35;                             // how much larger the paw is as it slaps
const SPEED = 1.28;                            // how many screens a second one flies that was slapped
const EDGE = 10;                                // so far inside the edge of the screen (its pixels) somebody is put who was beyond it
// Where her small paw points (pawparts.js, turn): lifted, held out over them, drawn back, and once it has struck.
const LIFTED = 0.4, OVER = 1.1, DRAWN = -0.75, STRUCK = 1.95;
const straight = t => t;
const heightOf = ({ shapes: { normal }, s }) => (normal.bh + normal.leg) * s;
const part = (now, from, ms) => clamp((now - from) / ms, 0, 1);

// ---------- whoever it plays with ----------
// Whether it is still the paw's to throw about: not once it does something else, is in somebody's hand, or has gone.
const there = (foe, hid = false) => !foe.held && (hid || foe.alpha >= 0.5) && cast.includes(foe);
const asBefore = { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' };
function toyOf(foe, me, D) {
  const toy = { foe, by: me, high: heightOf(foe), half: foe.shapes.normal.bw * foe.s / 2, x: foe.x, y: foe.y - (foe.jump || 0), rot: 0, taken: false, gone: !there(foe), gen: foe.gen, struck: false, due: null, flight: null, runs: null, out: null, band: null, looks: null, grip: null, hid: false,
    // One of a duel's two: whatever cuts it short, the duel sees to it (fights.js, ending).
    fights: !!D?.fighters.includes(foe),
    // Whether it is still in the game: once it has begun something else it isn't, and never is again.
    get plays() { return !toy.gone && foe.gen === toy.gen && there(foe, toy.hid); },
    // And whether the paw has hold of it.
    get own() { return toy.taken && toy.plays; },
    // So far beyond the edge of the screen its middle is when nothing of it is seen.
    get beyond() { return Math.max(toy.half, ...spanOf(foe).map(c => Math.abs(c) * foe.s)) + 2 * env.S; },
    // And so far when as good as nothing is.
    get brink() { return toy.half - env.S; },
    // Off its feet, to (x, y), `up` screen pixels high on the way, so many times round.
    flies(x, y, { at = clockNow(), ms = FLIGHT, up = 0.16 * env.H } = {}) { toy.flight = { at, ms, up, to: { x, y }, from: null, landed: false }; },
    take() {
      if (toy.taken) return;
      toy.taken = true; toy.gone = !toy.plays;
      if (toy.gone) return;
      Object.assign(foe, { anchor: null, dest: null, moving: true });
      toy.has = holding(foe, me);
    } };
  return toy;
}
// Where each of them is by now: right before everybody is drawn, so that it is where the paw is.
function moves(toy, me, now) {
  const { foe, flight, runs } = toy, ground = floorY();
  if (!toy.plays) { toy.gone = true; return; }
  if (toy.hid) return;
  if (!toy.taken && !(flight && now >= flight.at)) { Object.assign(toy, { x: foe.x, y: foe.y - (foe.jump || 0) }); return; }
  if (flight && now >= flight.at) {
    flight.from ??= { x: toy.x, y: toy.y };
    toy.take();
    const t = part(now, flight.at, flight.ms), b = part(now, flight.at + flight.ms, HOP), { from, to } = flight, way = Math.sign(to.x - from.x) || 1;
    toy.x = lerp(from.x, to.x, t); toy.y = lerp(from.y, to.y, t * t) - 4 * flight.up * t * (1 - t) - 4 * 5 * env.S * b * (1 - b);
    toy.rot = way * 2 * Math.PI * t;
    if (t === 1 && !flight.landed) { flight.landed = true; puffs(toy.x, toy.y, me.s, 6); }
    if (b === 1) { toy.rot = 0; toy.flight = null; }
  }
  // On its own feet, as fast as they go.
  let steps = null;
  if (runs && now >= runs.at) {
    runs.from ??= toy.x;
    const t = part(now, runs.at, runs.ms);
    toy.x = runs.from + runs.by * t;
    if (t < 1) steps = Math.floor(t * runs.ms / 70) % 2 ? 'walkA' : 'walkB';
    toy.y = ground - (steps && foe.design.body.legs?.style === 'none' ? Math.abs(Math.sin(t * runs.ms / 70 * Math.PI / 2)) * 2 * env.S : 0);
  }
  if (toy.out) goesOut(toy, me, now);
  if (!toy.own || toy.hid) return;
  Object.assign(foe, { x: toy.x, y: toy.y, jump: 0, rot: toy.rot, rotAround: 'center' });
  if (!toy.struck) {
    const up = !!toy.flight;
    Object.assign(foe.pose, { eyes: up ? 'wide' : toy.looks ?? 'wide', armL: up || steps ? 'up' : 'side', armR: up || steps ? 'up' : 'side', legs: up ? 'spread' : steps ?? 'stand' });
    return;
  }
  if (toy.looks) Object.assign(foe.pose, { eyes: toy.looks, ...(foe.pose.armL !== 'none' && { armL: toy.arms, armR: toy.arms }) });
}
const puffs = (x, y, s, n) => { for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y: y - rand(0, 1) * s, vx: rand(-14, 14) * s, vy: -rand(2, 8) * s, life: rand(260, 460), size: rand(0.6, 1.1), color: pick(DUST), shrink: true, fade: 0.8 }); };

// Flat as a pancake.
function flatOf({ shapes, design }) { const n = shapes.normal; return design.shapes ? shapes.squash : { bw: n.bw + 3, bh: Math.max(3, Math.round(n.bh * 0.5)), leg: Math.min(1, n.leg) }; }
// The slap reaches it: `rise` screen pixels higher it will be when it leaves the screen, on the side `d`. Whether it was hit. Those who pop stay
// as they are until they are out of sight. The one that lost a friendly duel is the paw's until it is back: until then the duel leaves it alone (inGrip).
function slapped(toy, D, strike, d, rise) {
  const { foe } = toy, now = clockNow();
  toy.take();
  if (!toy.own) return false;
  Object.assign(toy, { flight: null, runs: null });
  foe.pose.legs = 'stand';
  Object.assign(foe, { x: toy.x, y: toy.y, jump: 0, rot: 0, rotAround: 'feet', tint: null });
  if (D && (!D.friendly || !toy.fights)) toy.due = strike;
  else {
    if (strike(foe) === false) { itself(toy, toy.x); return false; }                  // (not hit after all: it stays where it is)
    if (D) toy.grip = D.f.get(foe).heldBy = { from: toy.by, home: null, still: true, done: false };
  }
  const from = { x: toy.x, y: Math.min(toy.y, floorY()) }, to = { x: (d > 0 ? env.W : 0) + d * toy.beyond, y: from.y - rise }, ms = Math.max(220, Math.abs(to.x - from.x) / env.W / SPEED * 1000);
  Object.assign(toy, { struck: true, looks: 'closed', arms: 'up', out: { at: now, ms, d, from, to, turn: 0, seen: now } });
  toy.band = { at: now, ms, from: { x: from.x, y: from.y - toy.high / 2 }, to: { x: to.x, y: to.y - toy.high / 2 }, wide: toy.high };
  return true;
}
// How far round it is by `now`. Lying flat it needs little room, on its end much more: as long as it is close to the ground it turns only as far
// as there is room for under it, so no corner of it dips below the ground, and its line stays as straight as it is.
function turnsOn(toy, now) {
  // (Its arms are as much further out as it is wider now than it is at rest.)
  const { foe, out } = toy, { shape, shapes } = foe, wider = Math.max(0, Math.ceil((shape.bw - shapes.normal.bw) / 2));
  const low = (shape.bh + shape.leg) * foe.s / 2, half = (Math.max(...spanOf(foe).map(Math.abs)) + wider) * foe.s;
  const far = Math.hypot(half, low), room = low + Math.max(0, floorY() - toy.y - foe.s);
  out.turn += 4 * Math.PI * (now - out.seen) / out.ms; out.seen = now;
  if (!(out.free ||= room >= far)) out.turn = Math.min(out.turn, Math.asin(room / far) - Math.atan2(low, half));
  return out.turn;
}
// In one line, turning, flat at first. Once it's off the screen it is out of sight.
function goesOut(toy, me, now) {
  const { foe, out } = toy, { at, ms, d, from, to } = out, t = part(now, at, ms), S = env.S, edge = d > 0 ? env.W : 0;
  toy.x = lerp(from.x, to.x, t); toy.y = lerp(from.y, to.y, t);
  if (now - at < 90) { foe.shape = { ...flatOf(foe) }; foe.nextMorph = now + 60; }
  toy.rot = d * turnsOn(toy, now);
  const y = toy.y - toy.high / 2;
  if (t < 1 && d * (toy.x - edge) < toy.brink) { fx.emit({ kind: 'square', x: toy.x + rand(-4, 4) * S, y: y + rand(-5, 5) * S, vx: -d * rand(0, 10) * S, vy: rand(-8, 6) * S, g: 16 * S, life: rand(420, 800), size: rand(0.5, 1.1), color: pick(GOLD), shrink: true, fade: 1 }); return; }
  fx.star(edge - d * 3 * S, y, 460, { color: GOLD[1], core: '#FFFFFF', unit: Math.max(2, Math.round(1.5 * S)) });
  for (let i = 0; i < 10; i++) fx.emit({ kind: 'square', x: edge, y: y + rand(-4, 4) * S, vx: -d * rand(10, 60) * S, vy: rand(-26, 18) * S, g: 60 * S, life: rand(360, 640), size: rand(0.5, 1), color: pick(GOLD), shrink: true, fade: 1 });
  Object.assign(toy, { out: null, x: to.x, rot: 0 });
  if (toy.due) { foe.x = toy.x; popsUnseen(toy); } else hides(toy);
}
// Nothing of it is on the screen now: nobody can pick it up there, and whatever cuts this short finds it on the ground, just inside the edge.
function hides(toy) {
  const { foe } = toy, { x1, x2, y } = FLOOR.geom();
  if (!toy.own) return;
  toy.hid = true;
  Object.assign(foe, { alpha: 0, x: clamp(clamp(toy.x, x1, x2), EDGE * env.S, env.W - EDGE * env.S), y, jump: 0, rot: 0, rotAround: 'feet' });
}
function shows(toy) { if (toy.hid) { toy.hid = false; toy.foe.alpha = 1; } }
function popsUnseen(toy) {
  const { foe, due } = toy, { y } = foe;
  toy.due = null;
  foe.y = env.H + 60 * env.S;                                // (what bursts there does so far below the screen)
  if (!due(foe)) { foe.y = y; return; }
  Object.assign(foe, { alpha: 0, tint: null, jump: 0, rot: 0, rotAround: 'feet' });
  toy.gone = true;
}
// Back on its feet, as itself: at x on the ground.
function itself(toy, x) {
  const { foe } = toy, q = FLOOR.geom();
  if (!toy.own) return;
  shows(toy);
  if (!duelOn()) Object.assign(foe.pose, asBefore);
  x = clamp(x, q.x1, q.x2);
  Object.assign(foe, { x, y: q.y, jump: 0, rot: 0, rotAround: 'feet', tint: null, moving: false, dest: null, anchor: { ledge: FLOOR, dx: x - q.x1, rest: 'stand' } });
  toy.gone = true;
  if (toy.grip) toy.grip.done = true;
}
// Where it is, or, off the screen, back inside: no further at once than it is tall.
function inside({ foe, high }) {
  const x = clamp(foe.x, EDGE * env.S, env.W - EDGE * env.S);
  return foe.x + clamp(x - foe.x, -0.9 * high, 0.9 * high);
}
// Cut short: whoever is up in the air falls from there. The duel sees to it for its two, also to bringing one back that is out of sight (fights.js,
// ending), and for those who watch (recoverSpectator).
function letGo(toys, D) {
  for (const toy of toys) {
    const { foe } = toy, held = toy.own && toy.has();
    if (toy.grip) toy.grip.done = true;
    if (!toy.own) { toy.gone = true; continue; }
    if (toy.hid && !toy.fights) { shows(toy); fx.puff(foe.x, foe.y - toy.high / 2, foe.s); }
    foe.x = inside(toy);
    Object.assign(foe.pose, asBefore);
    toy.gone = true;
    if (!held || (D && !toy.fights)) continue;
    Object.assign(foe, { rot: 0, rotAround: 'feet', tint: null });
    if (!toy.fights) fallDown({ me: foe, n: foe.gen }, { dropped: true }).catch(e => { if (!(e instanceof Cancelled)) console.error(e); });
  }
}

// ---------- what a slap looks like ----------
// Behind whoever flies: its line, in the colors of her bracelet, that follows it off the screen.
function paintsBand({ at, ms, from, to, wide }, look, now, many) {
  const tail = part(now, at + 170, ms + 90), head = part(now, at, ms), { ctx } = env;
  if (tail >= 1) return;
  const long = Math.hypot(to.x - from.x, to.y - from.y), v = Math.max(2, Math.round(clamp(wide / 7, env.S, 2.6 * env.S) * (many > 3 ? 0.75 : 1)));
  const steps = k => Math.round(k * long / v), end = steps(head);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
  ctx.translate(Math.round(from.x), Math.round(from.y)); ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
  BRACELET.forEach((tag, i) => {
    const row = to.x > from.x ? i : BRACELET.length - 1 - i, begin = steps(tail) + [3, 1, 0, 2, 4][i], y = (row - 2.5) * v;
    ctx.fillStyle = colorOf(tag, 0, 0, now, look);
    if (end > begin) ctx.fillRect(begin * v, y, (end - begin) * v, v);
    // (It ends in single squares.)
    if (tail > 0) for (const [k, n] of [[-3, 2], [-6, 1]]) if (begin + k + n < end) ctx.fillRect((begin + k) * v, y, n * v, v);
  });
  ctx.restore();
}
// Where it hits: rays of gold, all round but longest the way it goes.
const RAYS = [-2.7, -2, -1.4, -0.95, -0.5, 0.45, 0.9, 1.4, 2.1, 2.8], BANG = 300;
function paintsBang({ at, x, y, d, size }, look, now) {
  const t = (now - at) / BANG, { ctx } = env;
  if (t >= 1) return;
  RAYS.forEach((a, i) => {
    const far = 0.55 + 0.45 * Math.cos(a) + (i % 2 ? 0.22 : 0), from = lerp(3, 17 * far, easeOut(t)) * size, to = lerp(9, 26 * far, easeOut(t)) * size, wide = Math.max(1, Math.round((i % 2 ? 2.4 : 1.6) * (1 - t) * size));
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(d > 0 ? a : Math.PI - a);
    ctx.fillStyle = colorOf(i % 2 ? '@G' : '@Y', 0, 0, now, look);
    ctx.fillRect(from, -wide / 2, to - from, wide);
    ctx.restore();
  });
}

// ---------- the course ----------
// So large is a square of the paw: it reaches from the top of the screen to the ground, and is a third as wide as that is high.
const squareOf = () => Math.max(2, Math.round(Math.min(env.H / 108, env.W / 100)));
// She yawns: she has all the time in the world. A good long stretch. She sits.
async function begins(g, face) {
  const me = g.me, p = me.pose;
  setShape(me, 'tall', 'front');
  p.eyes = 'closed';
  await wait(440, g);
  onFeet(me, face);
  p.eyes = 'closed';
  poses(me, 'stretch', face);
  await animate(460, g, t => { p.tail = 0.3 * Math.sin(t * 9); });
  p.tail = 0; p.eyes = 'center';
  poses(me, 'sit', face);
}
// As she was before.
function gathers(me, s) {
  Object.assign(me.pose, { variant: null, legs: 'stand', eyes: 'center', tail: 0 });
  Object.assign(me, { bob: 0, s });
}
// Which way they are slapped, `d`, and where everything is along that way: so far from the edge of the screen behind her. along() makes one of
// a screen x, and the other way round. row: them, the nearest to that edge first, each with where the first bat (first) and the second (last) puts it.
function courseOf(me, toys, u) {
  const { W, S } = env, half = PAW.half * u, middle = toys.reduce((sum, toy) => sum + toy.x, 0) / toys.length;
  const room = d => (d > 0 ? W - me.x : me.x);
  let d = Math.sign(middle - me.x) || (me.x < W / 2 ? 1 : -1);
  if (room(d) < 0.45 * W) d = -d;                                                     // (a long way to fly)
  const along = x => (d > 0 ? x : W - x), her = along(me.x), row = [...toys].sort((a, b) => along(a.x) - along(b.x)), many = row.length - 1;
  // In a row before her at last, with room behind them for the paw to be drawn back to. And first each where the next one is, the last one a bit
  // further on; all of them past their place in that row, since they're pulled back to it.
  const spot = Math.max(her + 26 * S, 0.3 * W), run = Math.min(0.08 * W, 0.2 * (W - spot)), wide = inARow(row), all = wide.at(-1), k = all ? Math.min(1, (0.8 * W - spot - run) / all) : 0;
  row.forEach((toy, i) => {
    const q = along(toy.x), on = i < many ? along(row[i + 1].x) : Math.min(q + 0.2 * W, Math.max(q, W - 1.2 * half)), last = spot + k * wide[i];
    toy.last = along(last);
    toy.first = along(Math.min(Math.max(on, last + 0.1 * W), W - 12 * S));
  });
  return { d, along, half, row, run, far: spot + run + k * all, near: spot + run, back: Math.max(spot - 0.3 * W, 0.9 * half) };
}
// Beside each other in a row, none inside the next one: how far each is from the first.
const inARow = row => { let q = 0; return row.map((toy, i) => (i ? (q += row[i - 1].half + toy.half + env.S) : 0)); };

// All of it.
async function paws(g, targets, strike) {
  const me = g.me, s = me.s, p = me.pose, { S } = env, foes = targets.filter(Boolean);
  if (!foes.length) return;
  const u = squareOf(), D = duelOn(), all = foes.map(foe => toyOf(foe, me, D));
  let toys = all, paw = null;
  try {
    await begins(g, Math.sign(all[0].x - me.x) || me.face || 1);
    // (Whoever has begun something else by now isn't in the game.)
    toys = all.filter(toy => toy.plays);
    if (!toys.length) return;
    paw = greatPaw(me, u, clockNow());
    paw.floor = true;
    const small = smallPaw(me, clockNow()), look = lookOf(me), bangs = [], { d, along, half, row, run, far, near, back } = courseOf(me, toys, u), ground = floorY();
    const lone = row.length === 1, left = () => toys.some(toy => toy.plays);
    Object.assign(paw, { left: d < 0, small });
    paw.under.push(now => { for (const toy of toys) if (toy.band) paintsBand(toy.band, look, now, row.length); });
    paw.behind.push(now => {
      for (const bang of bangs) paintsBang(bang, look, now);
      small.draw();
      for (const toy of toys) moves(toy, me, now);
    });
    // The large paw to `to`, and in the same moments her small one to `arm`, and she leans over so far.
    const move = async (ms, to, { ease = easeInOut, size = 1, arm = small.turn, lean = 0, dark = paw.dark, fn = () => {} } = {}) => {
      const a = paw.elbowAt(paw), b = paw.elbowAt(to), was = { size: paw.size, arm: small.turn, rot: me.rot, dark: paw.dark };
      await animate(ms, g, t => {
        const k = ease(t);
        paw.goes(a, b, k);
        Object.assign(paw, { size: lerp(was.size, size, k), dark: lerp(was.dark, dark, t) });
        small.turn = lerp(was.arm, arm, k);
        me.rot = lerp(was.rot, d * lean, k);
        fn(t);
      });
    };
    const hands = hand => { paw.hand = hand; small.hand = hand === 'back' ? 'back' : 'palm'; };
    // There, `lag` radians behind its elbow.
    const at = (q, y, lag) => ({ x: along(q), y, angle: d * lag });
    // Nobody is left to play with.
    const goes = () => move(330, { x: paw.x, y: -38 * u, angle: paw.angle }, { ease: t => t * t, size: paw.size, arm: 2.1, dark: 0 });
    // She lifts one small paw, and gold rises from it. The large one comes down behind the first of them, its soft pads up.
    const [first] = row, q0 = along(first.x), level = Math.max(10 * u, first.y - 0.32 * env.H), behind = clamp(q0 - half - 0.07 * env.W, 0.35 * half, env.W);
    poses(me, 'sit', d);
    small.shown = true;
    hands('palm');
    Object.assign(paw, at(behind, -34 * u, 0.06));
    await move(480, at(behind, level, 0.12), { ease: easeOut, arm: LIFTED, dark: 0.22, fn: t => {
      const { x, y } = small.end;
      if (t < 0.7) fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y, vx: rand(-3, 3) * s, vy: -rand(0.7, 1.3) * env.H, life: rand(420, 700), size: rand(0.5, 1), color: pick(GOLD), shrink: true, fade: 1 });
    } });
    const sways = (ms, fn = () => {}) => { const { y } = paw, { turn } = small; return animate(ms, g, t => { const k = Math.sin(t * Math.PI * 2); paw.y = y - 1.6 * u * k; small.turn = turn - 0.13 * k; fn(t); }); };
    await sways(240);
    // She bats: that one flies into the next, and so on.
    hands('back');
    const batted = clockNow() + 95, apart = Math.min(90, 420 / row.length);
    first.flies(first.first, ground, { at: batted, up: 0.13 * env.H });
    row.forEach((toy, i) => { if (i) toy.flies(toy.first, ground, { at: batted + 160 + i * apart, up: 0.1 * env.H, ms: FLIGHT - 100 }); });
    let hit = false;
    await move(150, at(q0 + 0.1 * env.W, Math.min(ground, first.y), -0.12), { ease: straight, arm: 1.6, lean: 0.1, fn: t => { if (t >= 0.6 && first.plays && !hit) { hit = true; hitStars(first.x, first.y - first.high / 2, s, u); } } });
    // She waits, her paw held up over them, on their other side.
    const places = row.map(toy => along(toy.first)), lowest = Math.min(...places), highest = Math.max(...places), flown = batted + FLIGHT + HOP + (lone ? 0 : 60 + row.length * apart), over = clamp(highest + half + 0.09 * env.W, 0.9 * half, env.W - 0.9 * half);
    hands('palm');
    await move(460, at(over, ground - 0.4 * env.H, -0.1), { arm: OVER, lean: 0.1 });
    while (clockNow() < flown) await tick(g);
    await sways(460, t => { for (const toy of toys) toy.looks = t < 0.33 ? 'left' : t < 0.66 ? 'right' : 'up'; });
    if (!left()) { await goes(); return; }
    // She reaches out over them, and pulls them all back before her. And her paw goes on, up, and far back.
    hands('back');
    const from = clockNow() + 70, sweep = lone ? 170 : 400, lands = from + sweep + (lone ? 480 : 280), begin = Math.max(over, highest + half + 9 * S), end = Math.max(back, (lone ? highest : lowest) - 0.12 * env.W);
    const reaches = toy => clamp((begin - 0.9 * half - along(toy.first)) / (begin - end), 0, 0.92);      // (how much of the sweep is over by then)
    for (const toy of toys) { const when = from + reaches(toy) * sweep; toy.flies(toy.last, ground, { at: when, ms: lands - when, up: (lone ? 0.2 : 0.13) * env.H }); }
    await move(70, at(begin, ground - 4 * u, -0.16), { arm: 1.6, lean: 0.14 });
    const outer = toys.find(toy => along(toy.first) === highest);
    hit = false;
    await move(sweep, at(end, ground - 3 * u, 0.12), { ease: straight, arm: LIFTED, fn: t => { if (t >= reaches(outer) && outer.plays && !hit) { hit = true; hitStars(outer.x, ground - outer.high / 2, s, u); } } });
    await move(Math.max(320, lands + HOP - clockNow()), at(back, ground - 0.17 * env.H, 0.45), { size: BLOW, arm: DRAWN, lean: -0.16, dark: 0.3, fn: t => { if (t > 0.4) hands('slap'); } });
    // There it trembles, as a cat does before it leaps. Whoever sees it runs.
    const t0 = clockNow(), high = paw.y, still = paw.x, HOLD = 640;
    for (const toy of toys) Object.assign(toy, { looks: 'up', runs: { at: t0 + 170, ms: HOLD - 90, by: d * run } });
    for (let ms = 0; ms < HOLD && left(); ms = clockNow() - t0) {
      await tick(g);
      const t = part(clockNow(), t0, HOLD), shakes = Math.sin(clockNow() / 19);
      Object.assign(paw, { x: still + shakes * 0.3 * u, y: high - 0.05 * env.H * t });
      small.turn = DRAWN - 0.15 * t;
      me.rot = -d * (0.16 + 0.03 * t + 0.02 * shakes);
      if (ms > 170) for (const toy of toys) toy.looks = 'wide';
    }
    if (!left()) { await goes(); return; }
    // One slap.
    paw.blur = true;
    let struck = 0, since = -Infinity;
    const slaps = () => {
      const edge = along(paw.x) + PAW.pads * u * paw.size, now = clockNow();
      row.forEach((toy, i) => {
        if (toy.passed || edge < along(toy.x) - 0.5 * toy.half) return;
        toy.passed = true;
        if (!toy.plays || !slapped(toy, D, strike, d, env.H * (lone ? 0.26 : lerp(0.5, 0.12, i / (row.length - 1))))) return;
        const y = toy.y - toy.high / 2, whole = !struck++;
        bangs.push({ at: now, x: toy.x, y, d, size: u * (whole ? 1.6 : 0.6) });
        if (whole) { since = now; bursts(toy.x, y, d, u); slam(me, toy.x, ground, 1.4); }
      });
      paw.light = 0.16 * Math.max(0, 1 - (now - since) / 200);
    };
    const ahead = PAW.pads * u * BLOW;
    await move(110, at(near - ahead, ground - 0.5 * u, 0.06), { ease: t => t ** 1.6, size: BLOW, arm: 0.9, lean: 0.1, fn: slaps });
    if (!lone) await move(Math.max(60, (far - near) / env.W / 1.1 * 1000), at(far - ahead, ground - 0.5 * u, -0.05), { ease: straight, size: BLOW, arm: 1.5, lean: 0.16, fn: slaps });
    // And on, past them, without a stop: up and out of the picture.
    await move(260, at(far - ahead + 0.22 * env.W, ground - 0.24 * env.H, -0.5), { ease: t => lerp(easeOut(t), t, 0.25), size: BLOW, arm: STRUCK, lean: 0.22, fn: slaps });
    paw.blur = false; paw.light = 0;
    await move(400, at(far - ahead + 0.36 * env.W, -44 * u, -0.6), { ease: t => t * (0.5 + 0.5 * t), size: BLOW, lean: 0.06, dark: 0 });
    paw.shown = false;
    await animate(170, g, t => { small.turn = lerp(STRUCK, 1, t); me.rot = d * 0.06 * (1 - t); });
    me.rot = 0;
    small.shown = false;
    // She licks her paw. And there somebody looks round the edge, and hops back in, and whoever else was there after it.
    poses(me, 'swat', d);
    p.eyes = 'closed';
    const back2 = toys.filter(toy => toy.own), t1 = clockNow(), later = Math.min(90, 300 / back2.length), edge = d > 0 ? env.W : 0, HOPS = 640, IN = 260;
    // (The last one stays nearest to the edge, so nobody comes down on another.)
    const inwards = [...back2].reverse(), wide = inARow(inwards), space = Math.max(13 * S, 4 * S + (inwards[0]?.half ?? 0)), k = Math.min(1, (Math.abs(edge - me.x) - 26 * S - space) / (wide.at(-1) || 1));
    inwards.forEach((toy, i) => Object.assign(toy, { rot: 0, place: edge - d * (space + k * wide[i]), beside: edge + d * toy.brink, looks: 'wide', arms: 'side' }));
    await animate(HOPS + IN + 40 + later * Math.max(0, back2.length - 1), g, () => {
      const ms = clockNow() - t1;
      me.bob = Math.floor(ms / 110) % 2 ? Math.round(0.4 * s) : 0;
      back2.forEach((toy, i) => {
        const now = ms - i * later, looks = i ? toy.beside : edge + d * 0.1 * toy.half, hop = part(now, HOPS, IN);
        if (toy.own && now > (i ? HOPS : 100)) shows(toy);
        toy.x = hop ? lerp(looks, toy.place, hop) : lerp(toy.beside, looks, easeOut(part(now, 100, 170)));
        toy.y = ground - 4 * 7 * S * hop * (1 - hop);
        toy.looks = hop ? 'closed' : now % 300 < 150 ? 'left' : 'right';
      });
    });
    me.bob = 0;
    for (const toy of back2) itself(toy, toy.place);
    p.eyes = 'center';
    await wait(80, g);
  } finally {
    if (paw) props.delete(paw);
    letGo(all, D);
    gathers(me, s);
    me.rot = 0;
    if (isCurrent(g)) { onFeet(me, me.face); setShape(me, 'normal', 'front'); }
  }
  await wait(120, g);
}
// A bat: a few stars, large ones.
function hitStars(x, y, s, u) {
  fx.burst(x, y, s, GOLD, 12, 24, 0, 380);
  fx.star(x, y, 260, { color: GOLD[1], core: '#FFFFFF', unit: Math.max(1, Math.round(u * 0.6)) });
}
// The slap: gold and tufts of fur, the way it goes.
function bursts(x, y, d, u) {
  fx.star(x, y, 340, { color: GOLD[1], core: '#FFFFFF', unit: Math.max(2, Math.round(1.4 * u)) });
  for (let i = 0; i < 64; i++) {
    const k = Math.random();
    fx.emit({ kind: 'square', x: x + rand(-3, 3) * u, y: y + rand(-6, 4) * u, vx: d * lerp(0.1, 1.1, k) * env.H * rand(0.6, 1.2), vy: lerp(-0.75, 0.05, Math.random()) * env.H * (1.1 - 0.7 * k), g: 1.4 * env.H, life: rand(460, 980), size: rand(0.8, 2.3) * u / env.S, color: pick(i % 3 ? GOLD : DUST), shrink: true, fade: 0.95 });
  }
}

// ---------- two gods ----------
// Hers as the one that goes first (godsclash.js): the paw comes down at the other one, and the end of its toes is held right before that one's
// body. Something goes through it: it is pulled back out of the picture, shaken, and she licks her own small one, as if she had meant it.
const TOE = { c: 13, z: 3 }, OUT = 460;        // the toe it is, and ms until the paw is out of the picture
async function comes(g, other, hold) {
  const me = g.me, s = me.s, p = me.pose, { S } = env, foe = before(other, me), d = Math.sign(other.x - me.x) || me.face || 1, u = squareOf();
  let paw = null;
  // That toe, from the middle of the paw, when it leans so far.
  const toe = lean => { const n = Math.sin(lean), o = Math.cos(lean), c = d * TOE.c * u, z = -TOE.z * u; return { x: c * o - z * n, y: c * n + z * o }; };
  try {
    await begins(g, d);
    paw = greatPaw(me, u, clockNow());
    await animate(180, g, t => { paw.dark = 0.12 * t; });
    poses(me, 'swat', d);
    const at = (angle = -d * 0.07) => { const q = toe(angle); return { x: foe.x - q.x, y: foe.y - q.y, angle }; };
    const move = async (ms, to, ease, fn = () => {}) => { const a = paw.elbowAt(paw); await animate(ms, g, t => { paw.goes(a, paw.elbowAt(to()), ease(t)); fn(t); }); };
    const above = () => { const q = at(); return { x: q.x - d * 0.06 * env.W, y: Math.max(9 * u, q.y - 0.36 * env.H), angle: d * 0.1 }; };
    paw.hand = 'palm';
    Object.assign(paw, { x: above().x, y: -34 * u, angle: d * 0.06 });
    await move(520, above, easeOut, t => { paw.dark = lerp(0.12, 0.26, t); });
    await animate(640, g, t => { Object.assign(paw, above()); paw.y -= 1.8 * u * Math.abs(Math.sin(t * Math.PI * 2)); });
    paw.hand = 'claws'; paw.front = true;
    poses(me, 'sit', d);
    await move(150, at, t => t * t);
    const head = () => { const q = toe(paw.angle); return { x: paw.x + q.x, y: paw.y + q.y }; };
    await hold.until(g, head, way => {
      const t0 = clockNow(), from = { x: paw.x, y: paw.y }, point = head();
      props.delete(paw);
      Object.assign(paw, { hand: 'back', dark: 0 });
      const sore = { kind: 'sorePaw', owner: me, alpha: 1, ...from, draw(now) {
        const t = (now - t0) / OUT;
        if (t >= 1) { props.delete(sore); return; }
        sore.x = from.x + way[0] * 5 * u * Math.min(1, t * 5); sore.y = lerp(from.y, -34 * u, t * t);
        Object.assign(paw, { x: sore.x, y: sore.y, angle: -d * 0.07 + 0.07 * Math.sin(t * 34) * (1 - 0.5 * t) });
        paw.paint();
      } };
      hold.leaves(sore);
      // (Tufts of her fur.)
      for (let i = 0; i < 34; i++) fx.emit({ kind: 'square', x: point.x - d * rand(0, 24) * u, y: point.y - rand(-2, 22) * u, vx: way[0] * rand(4, 34) * S + rand(-16, 16) * S, vy: -rand(4, 40) * S, g: 46 * S, life: rand(520, 900), size: rand(0.5, 1.1) * u / S, color: pick(DUST), shrink: true, fade: 0.9 });
    }, () => Object.assign(paw, at(-d * 0.07 + 0.01 * Math.sin(clockNow() / 24))));
    // Nothing happened. She has an itch, there.
    const t0 = clockNow();
    p.eyes = 'wide';
    await hold.struck(g, () => {
      const ms = clockNow() - t0;
      if (ms < 170) return;
      if (p.variant !== 'swat') poses(me, 'swat', d);
      p.eyes = 'closed'; me.bob = Math.floor(ms / 100) % 2 ? Math.round(0.4 * s) : 0;
    });
  } finally {
    if (paw) props.delete(paw);
    gathers(me, s);
  }
  onFeet(me, d);
}

// Hers through another god's: she lifts her small paw, gold about it, and as she swats the large one shoots out of that, through what comes, and
// slaps whoever sent it. And back it goes.
// A disc of gold light, lying across the way it is looked along: its middle, how far that way leans, and how large one of its squares is.
const LIGHT = [[20, 7, '#FFC93C', 0.55], [18, 5.4, '#FFE680', 0.85], [16, 3.6, '#FFF6CF', 1]];
function lightAt(x, y, angle, u, now) {
  const { ctx } = env, a = ctx.globalAlpha;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
  ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(angle);
  for (const [wide, high, color, alpha] of LIGHT) {
    ctx.globalAlpha = a * alpha; ctx.fillStyle = color;
    for (let r = -Math.round(high); r <= Math.round(high); r++) { const c = Math.round(wide * Math.sqrt(Math.max(0, 1 - (r / (high + 0.5)) ** 2)) + 0.8 * Math.sin(now / 45 + r * 2.1)); if (c > 0) ctx.fillRect(-c * u, (r - 0.5) * u, 2 * c * u, u); }
  }
  ctx.restore();
}
const THROUGH = 0.68;                          // how large it is there, of the one out of the sky, if there's room
async function swatsThrough(g, from, foe, hit) {
  const me = g.me, s = me.s, p = me.pose, { S } = env, d = Math.sign(foe.x - me.x) || me.face || 1, u = squareOf();
  const paw = greatPaw(me, u, clockNow(), 'strikingPaw'), large = THROUGH * clamp(Math.abs(foe.x - me.x) / (52 * u), 0.55, 1);
  Object.assign(paw, { shown: false, head: null, floor: true });          // (behind her, so one sees whose it is)
  const hand = () => ({ x: me.x + d * 6 * s, y: me.y - 9 * s });
  // Where its arm begins: out of a round light, seen from its side, as tall as the arm is thick.
  paw.behind.push(now => { if (paw.shown) lightAt(paw.head.x - paw.way[0] * paw.long, paw.head.y - paw.way[1] * paw.long, paw.angle, paw.size * u, now); });
  // The ends of its toes at (x, y), going that way, and so much of its arm behind it.
  const goes = (x, y, way, long, size) => Object.assign(paw, { head: { x, y }, way, x, y, angle: Math.atan2(-way[0], way[1]), long, size, shown: true });
  try {
    onFeet(me, d);
    poses(me, 'sit', d);
    const ready = k => {
      if (k > 0.35 && p.variant !== 'swat') poses(me, 'swat', d);
      me.rotAround = 'feet'; me.rot = -d * 0.1 * k;
      for (let i = 0; i < 2; i++) { const q = hand(), a = rand(0, 6.3), r = rand(3, 7) * s * (1.3 - 0.5 * k); fx.emit({ kind: 'square', x: q.x + Math.cos(a) * r, y: q.y + Math.sin(a) * r, vx: -Math.cos(a) * 3 * r, vy: -Math.sin(a) * 3 * r, life: 260, size: 0.4 + 0.5 * k, color: pick(GOLD), shrink: true, fade: 1 }); }
    };
    await animate(420, g, t => ready(easeOut(t)));
    await from.comes(g, () => ready(1));
    me.rot = d * 0.08;
    let way = [d, 0], far = 0, end = null;
    await flies(g, hand(), from, foe, at => { ({ way, far } = at); goes(at.x, at.y, way, far, large * Math.min(1, 0.3 + 0.7 * at.t)); }, (at, w) => {
      end = at;
      hit(at, w);
      slam(me, foe.x, foe.y, 1);
      for (let i = 0; i < 40; i++) fx.emit({ kind: 'square', x: at.x + rand(-6, 6) * S, y: at.y + rand(-8, 8) * S, vx: (rand(-36, 36) + 26 * w[0]) * S, vy: -rand(-10, 60) * S, g: 80 * S, life: rand(420, 780), size: rand(0.6, 1.5), color: pick(i % 3 ? GOLD : DUST), shrink: true, fade: 1 });
    });
    await wait(110, g);
    await animate(330, g, t => { const k = t * t, q = hand(); goes(lerp(end.x, q.x, k), lerp(end.y, q.y, k), way, far * (1 - k), large * lerp(1, 0.3, k)); me.rot = d * 0.08 * (1 - t); });
  } finally {
    props.delete(paw);
    gathers(me, s);
    me.rot = 0;
  }
  onFeet(me, d);
}

export default {
  label: 'Paw of Bastet',
  meets: { lands: 2440, clash },
  ultra: (g, targets, strike) => paws(g, targets, strike),
  comes,
  through: swatsThrough,
};
