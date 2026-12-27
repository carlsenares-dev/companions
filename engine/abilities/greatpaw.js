// The paw of Bastet, her last resort when she's losing a fight (fights.js calls ultra). She isn't in a hurry, and she isn't angry: she
// plays. She yawns, she stretches, she sits down and lifts one small paw. And out of the top of the screen comes a cat's paw as high as the
// screen, in her own fur and gold. It bats whoever it is for one way, like a toy. It stops. It waits (perhaps that was all?). It bats it back,
// pins it down with one claw, lifts it up by that and has a look at it. Then it tosses it up, and comes down on it, flat. She turns her face to
// you. And without looking away she pushes it slowly, slowly, to the edge of the screen, and over it. (knockoff.js is the same with a vase.)
// She licks her paw. A little later somebody looks up over the edge, and climbs out, dizzy.
//
// ultra(g, targets, strike): several targets are batted one into the other and back into one heap, then go over the edge in one go.
//
// The paw is in pawparts.js. Whoever it plays with is off its feet for real (holding), and never anything but itself, so it can be picked up at any
// moment. In a friendly duel the slam strikes the opponent, who sits there dazed wherever the paw pushes it. An opponent in an
// unfriendly duel or someone who only watched would pop, so the blow waits until they are over the edge and out of sight.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, isCurrent, lerp, clamp, rand, pick, Cancelled, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { fallDown } from '../travel.js';
import { FLOOR, floorY } from '../world.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { holding } from './footing.js';
import { slam } from './warleap.js';
import { strike as poses, onFeet } from './catposes.js';
import { greatPaw, lookOf, PAW } from './pawparts.js';
import { before, flies, clash } from './godsclash.js';

const GOLD = ['#FFF6CF', '#FFE680', '#FFC93C'], DUST = ['#FFF4DE', '#EBD5AE', '#E7B964', '#FFE680'];
const FLIGHT = 480, HOP = 170;                 // ms one flies that was batted, and of the little bounce it ends with
const BLOW = 1.3, NEAR = 2.4;                    // how much larger the paw is as it comes down, and she is when she looks at you
const STARE = 14;                              // so many rows of her front view are her face and her collar
const heightOf = c => (c.shape.bh + c.shape.leg) * c.s;
const part = (now, from, ms) => clamp((now - from) / ms, 0, 1);

// ---------- whoever it plays with ----------
// Whether it is still the paw's to throw about: not once it does something else, is in somebody's hand, or has gone.
const there = foe => !foe.held && foe.alpha >= 0.5 && cast.includes(foe);
const asBefore = { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' };
function toyOf(foe, me, D) {
  const toy = { foe, high: heightOf(foe), half: foe.shape.bw * foe.s / 2, x: foe.x, y: foe.y - (foe.jump || 0), rot: 0, taken: false, gone: !there(foe), gen: foe.gen, struck: false, due: null, flight: null, held: null, flat: 0,
    // One of a duel's two: whatever cuts it short, the duel sees to it (fights.js, ending). And so high it is, with all it has on.
    fights: !!D?.fighters.includes(foe), get tall() { return Math.max(toy.high, -(foe.rig?.hatTop ?? 0) * foe.s) + 2 * foe.s; },
    // Whether it is still in the game: once it has begun something else it isn't, and never is again.
    get plays() { return !toy.gone && foe.gen === toy.gen && there(foe); },
    // And whether the paw has hold of it.
    get own() { return toy.taken && toy.plays; },
    // Off its feet, to (x, y), `up` screen pixels high on the way, so many times round.
    flies(x, y, { at = clockNow(), ms = FLIGHT, up = 0.16 * env.H, turns = 1, bounces = true } = {}) { toy.flight = { at, ms, up, turns, bounces, to: { x, y }, from: null, landed: false }; },
    take() {
      if (toy.taken) return;
      toy.taken = true; toy.gone = !toy.plays;
      if (toy.gone) return;
      Object.assign(foe, { anchor: null, dest: null, moving: true });
      toy.has = holding(foe, me);
    } };
  return toy;
}
// It has begun something else: out of the game. (Nothing of being sunk into the ground stays with it.)
function leaves(toy) { toy.gone = true; if (toy.sink && toy.foe.sink === toy.sink) toy.foe.sink = 0; }
// Where each of them is by now: right before everybody is drawn, so that it is where the paw is.
function moves(toy, me, now) {
  const { foe, flight } = toy;
  if (!toy.plays) { leaves(toy); return; }
  if (!toy.taken && !(flight && now >= flight.at)) { Object.assign(toy, { x: foe.x, y: foe.y - (foe.jump || 0) }); return; }
  if (flight && now >= flight.at) {
    flight.from ??= { x: toy.x, y: toy.y };
    toy.take();
    const t = part(now, flight.at, flight.ms), b = flight.bounces ? part(now, flight.at + flight.ms, HOP) : 1, { from, to } = flight, way = Math.sign(to.x - from.x) || 1;
    toy.x = lerp(from.x, to.x, t); toy.y = lerp(from.y, to.y, t * t) - 4 * flight.up * t * (1 - t) - 4 * 5 * env.S * b * (1 - b);
    toy.rot = way * flight.turns * 2 * Math.PI * t;
    if (t === 1 && !flight.landed) { flight.landed = true; if (flight.bounces) puffs(toy.x, toy.y, me.s, 6); }
    if (t === 1 && b === 1) { toy.rot = 0; toy.flight = null; }
  }
  if (toy.held) Object.assign(toy, toy.held(now));
  if (!toy.own) return;
  // (Below the ground it is behind the edge of that: sunk into it, as far as it takes. The ground can be higher up than the end of the screen.)
  const ground = floorY(), deep = Math.max(0, toy.y - ground);
  Object.assign(foe, { x: toy.x, y: toy.y - deep, sink: toy.sink = deep / Math.max(1, heightOf(foe)), jump: 0, rot: toy.rot, rotAround: 'center' });
  if (toy.struck) {
    if (foe.anchor?.ledge === FLOOR) {
      const { x1, x2 } = FLOOR.geom();
      foe.anchor.dx = clamp(toy.x, x1, x2) - x1;
    }
    if (toy.due && deep > 2 * toy.tall) { popsUnseen(toy); return; }
    if (toy.flat > 0.05) { foe.shape = { ...flatOf(foe) }; foe.nextMorph = now + 60; }
    if (toy.due) Object.assign(foe.pose, asBefore);          // (awe can still raise its arms between frames)
    if (toy.looks) Object.assign(foe.pose, { eyes: toy.looks, ...(foe.pose.armL !== 'none' && { armL: toy.arms, armR: toy.arms }) });
    return;
  }
  const up = !!flight || !!toy.held;
  Object.assign(foe.pose, { eyes: up ? 'wide' : toy.looks ?? 'wide', armL: up ? 'up' : 'side', armR: up ? 'up' : 'side', legs: toy.held ? 'kick' : up ? 'spread' : 'stand' });
}
const puffs = (x, y, s, n) => { for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y: y - rand(0, 1) * s, vx: rand(-14, 14) * s, vy: -rand(2, 8) * s, life: rand(260, 460), size: rand(0.6, 1.1), color: pick(DUST), shrink: true, fade: 0.8 }); };

// Flat as a pancake.
function flatOf({ shapes, design }) { const n = shapes.normal; return design.shapes ? shapes.squash : { bw: n.bw + 3, bh: Math.max(3, Math.round(n.bh * 0.5)), leg: Math.min(1, n.leg) }; }
// Down it goes. Those who pop stay in the paw's hold until they go out of sight.
function struckDown(toy, D, strike) {
  const { foe } = toy;
  Object.assign(foe, { rot: 0, rotAround: 'feet', jump: 0, tint: null, y: toy.y });
  Object.assign(foe.pose, asBefore);
  if (D && (!D.friendly || !toy.fights)) {
    toy.due = strike;                                       // (without an anchor, awe cannot step)
    toy.looks = 'closed';
  } else {
    const q = FLOOR.geom();
    Object.assign(foe, { moving: false, dest: null, anchor: { ledge: FLOOR, dx: clamp(toy.x, q.x1, q.x2) - q.x1, rest: 'stand' } });
    strike(foe);
    if (!D) toy.looks = 'closed';
  }
  Object.assign(toy, { struck: true, arms: 'side' });
}
function popsUnseen(toy) {
  const { foe, due } = toy;
  const y = foe.y;
  toy.due = null;
  foe.y = env.H + 60 * env.S;                                // (what bursts there does so far below the screen)
  if (!due(foe)) { foe.y = y; return; }
  Object.assign(foe, { alpha: 0, tint: null, sink: 0, rot: 0, rotAround: 'feet' });
  toy.gone = true;
}
// Back on its feet, as itself: at x on the ground.
function itself(toy, x) {
  const { foe } = toy, q = FLOOR.geom();
  if (!toy.own) return;
  if (!duelOn()) Object.assign(foe.pose, asBefore);
  x = clamp(x, q.x1, q.x2);
  Object.assign(foe, { x, y: q.y, jump: 0, sink: 0, rot: 0, rotAround: 'feet', tint: null, moving: false, dest: null, anchor: { ledge: FLOOR, dx: x - q.x1, rest: 'stand' } });
  toy.gone = true;
}
// Cut short: whoever is up in the air falls from there (a duel's two do by themselves: fights.js, ending). One that was struck is on its feet again.
function letGo(toys, D) {
  for (const toy of toys) {
    const { foe } = toy;
    if (D && !toy.fights) {
      if (toy.own) Object.assign(foe.pose, asBefore);
      continue;                                            // the duel restores unstruck watchers and lands them
    }
    if (toy.fights && toy.struck && !D.live() && toy.y >= floorY()) {
      // The duel sampled its own dazed bounce before the paw painted it flat on the floor.
      Object.assign(D.f.get(foe), { feet: floorY(), jump: 0 });
    }
    if (!toy.own) { leaves(toy); continue; }
    if (toy.struck) { itself(toy, clamp(toy.x, 10 * env.S, env.W - 10 * env.S)); continue; }
    if (!toy.has()) continue;
    Object.assign(foe, { rot: 0, rotAround: 'feet', tint: null });
    Object.assign(foe.pose, asBefore);
    if (!toy.fights) fallDown({ me: foe, n: foe.gen }, { dropped: true }).catch(e => { if (!(e instanceof Cancelled)) console.error(e); });
  }
}

// ---------- the look she gives you ----------
// She sits there side-on, her small paw out, and her face is turned to you: the head of her front view on her sitting one.
function stareOf(me) {
  const stare = { shut: false, on: false, draw(now) {
    if (!stare.on || me.pose.variant !== 'swat') return;
    const look = lookOf(me), { body } = look.design || me.design, eyes = look.eyes ?? {}, { at, white, iris, lid } = { ...body.eyes, ...eyes }, wide = body.art[0].length, px = [];
    body.art.slice(0, STARE).forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') px.push([c, r, stare.shut && body.eyes.closed?.[ch] ? `@${body.eyes.closed[ch]}` : `@${ch}`]); }));
    at.forEach(([c, r], i) => [0, 1].forEach(k => px.push([c + k, r, stare.shut ? lid : k === (i ? 0 : 1) ? iris : white])));
    const { x, y } = stare.place(wide);
    blit(px, x, y, me.s, now, look, me.tint);
  }, place: wide => ({ x: me.x + me.face * 1.5 * me.s - Math.round(wide / 2 * me.s), y: me.y - (me.shape.bh + 1) * me.s }) };
  return stare;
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
// Which way it all goes over the edge, where the heap is, and where each of them is batted to.
function courseOf(me, toys, u) {
  const { W, S } = env, half = PAW.half * u, middle = toys.reduce((sum, toy) => sum + toy.x, 0) / toys.length;
  const room = d => (d > 0 ? W - me.x : me.x);
  let d = Math.sign(middle - me.x) || (me.x < W / 2 ? 1 : -1);
  if (room(d) < 0.36 * W) d = -d;                                                     // (she isn't in its way)
  const off = Math.min(clamp(0.27 * W, half + 24 * S, 0.34 * W), Math.max(half, room(d) - half - 10 * S)), heap = d > 0 ? W - off : off;
  const inside = x => clamp(x, 12 * S, W - 12 * S), row = [...toys].sort((a, b) => d * (b.x - a.x)), far = d * 0.2 * W;
  row.forEach((toy, i) => {
    let x = i + 1 < row.length ? row[i + 1].x : inside(toy.x - (row.length > 1 ? far / 2 : far));
    const beside = me.x + d * 18 * S;
    if (row.length === 1 && d * (toy.x - me.x) > 0 && d * (x - beside) < 0) x = d * (toy.x - beside) > 0 ? beside : toy.x;   // (not onto her)
    toy.first = x;
  });
  const gap = Math.min(15 * S, 1.7 * half / toys.length), inHeap = [...row].reverse();
  inHeap.forEach((toy, i) => { toy.last = heap + d * (i - (toys.length - 1) / 2) * gap; });
  return { d, half, heap, row, inHeap, wide: (toys.length - 1) / 2 * gap };
}

// All of it.
async function paws(g, targets, strike) {
  const me = g.me, s = me.s, p = me.pose, { S } = env, foes = targets.filter(Boolean);
  if (!foes.length) return;
  const u = squareOf(), D = duelOn(), all = foes.map(foe => toyOf(foe, me, D));
  let toys = all;
  const face = () => Math.sign(toys[0].x - me.x) || me.face || 1;
  let paw = null;
  try {
    await begins(g, face());
    // (Whoever has begun something else by now isn't in the game.)
    toys = all.filter(toy => toy.plays);
    if (!toys.length) return;
    // She lifts one small paw.
    paw = greatPaw(me, u, clockNow());
    const stare = stareOf(me), course = courseOf(me, toys, u), { d, half, heap, row, inHeap } = course, ground = floorY();
    paw.behind.push(now => { for (const toy of toys) moves(toy, me, now); });
    paw.ahead.push(now => stare.draw(now));
    await animate(180, g, t => { paw.dark = 0.12 * t; });
    poses(me, 'swat', face());
    const move = async (ms, to, { ease = easeInOut, fn = () => {} } = {}) => {
      const a = paw.elbowAt(paw), b = paw.elbowAt({ angle: 0, ...to });
      await animate(ms, g, t => { paw.goes(a, b, ease(t)); fn(t); });
    };
    // The large one comes down behind the first of them, its soft pads up.
    const [first] = row, up = (x, y, angle) => ({ x, y, angle }), level = Math.max(10 * u, first.y - 0.32 * env.H);
    paw.hand = 'palm';
    Object.assign(paw, { x: first.x + d * (half + 0.13 * env.W), y: -34 * u, angle: d * 0.05 });
    await move(480, up(first.x + d * (half + 0.07 * env.W), level, d * 0.12), { ease: easeOut, fn: t => { paw.dark = lerp(0.12, 0.24, t); } });
    await animate(180, g, t => { paw.y = level - 1.6 * u * Math.sin(t * Math.PI); });
    // It bats it away, and that one the next, and so on.
    paw.hand = 'back';
    first.flies(first.first, ground, { at: clockNow() + 95, turns: 1, up: 0.13 * env.H });
    const apart = Math.min(90, 420 / row.length);
    row.forEach((toy, i) => { if (i) toy.flies(toy.first, ground, { at: clockNow() + 95 + 160 + i * apart, turns: 1, up: 0.1 * env.H, ms: FLIGHT - 100 }); });
    poses(me, 'sit', face());
    await move(150, up(first.x - d * 0.1 * env.W, Math.min(ground, first.y), d * 0.02), { ease: t => t, fn: t => { if (t >= 0.6 && first.plays && !first.hit) { first.hit = true; hitStars(first.x, first.y - first.high / 2, s, u); } } });
    // It stops. It waits, up there on the other side.
    const lowest = d > 0 ? Math.min(...toys.map(toy => toy.first)) : Math.max(...toys.map(toy => toy.first)), aside = up(clamp(lowest - d * (half + 0.09 * env.W), 0.9 * half, env.W - 0.9 * half), ground - 0.4 * env.H, -d * 0.1);
    paw.hand = 'palm';
    const flown = clockNow() + FLIGHT + HOP - 30 + (row.length > 1 ? 160 + row.length * apart - 100 : 0);
    await move(560, aside);
    while (clockNow() < flown) await tick(g);
    poses(me, 'swat', face());
    for (const [look, ms] of [['left', 150], ['right', 150], ['center', 160]]) { for (const toy of toys) toy.looks = look; await wait(ms, g); }
    // And back: all of them into one heap.
    paw.hand = 'back';
    const lone = toys.length === 1, from = clockNow() + 70, sweep = lone ? 170 : 430, reach = d * (heap - lowest);
    const lands = from + sweep + (lone ? 480 : 260);
    for (const toy of toys) { const k = clamp(d * (toy.first - lowest) / Math.max(1, reach), 0, 0.92), at = from + k * sweep; toy.flies(toy.last, ground, { at, ms: lands - at, turns: 1, up: (lone ? 0.2 : 0.13) * env.H }); }
    await move(70, up(lowest - d * (half + 9 * S), ground - 4 * u, d * 0.16));
    if (toys.some(toy => toy.plays)) hitStars(lowest, ground - toys[0].high / 2, s, u);
    poses(me, 'sit', face());
    await move(sweep, up(lone ? lowest + d * Math.min(0.12 * env.W, reach) : heap - d * (half + course.wide), ground - 3 * u, -d * 0.1), { ease: easeOut });
    // Pinned, with one claw.
    const nearest = [...inHeap].sort((a, b) => Math.abs(a.last - heap) - Math.abs(b.last - heap)), clawX = PAW.claw.c * u, clawY = -PAW.claw.z * u;
    paw.hand = 'claws';
    await move(Math.max(200, lands + HOP - 110 - clockNow()), up(heap - clawX, ground - 0.3 * env.H, 0));
    const pinned = nearest.find(toy => toy.own);
    if (pinned) {
      paw.front = true;
      poses(me, 'swat', face());
      await move(110, up(pinned.last - clawX, ground - pinned.high - clawY + 1.5 * S, 0), { ease: t => t * t });
      if (pinned.own) {
        pulse(pinned.foe, 'squash');
        puffs(pinned.last, ground, s, 8);
        await wait(190, g);
      }
      if (pinned.own) {
        // It lifts it up and has a look at it.
        pinned.flight = null;
        pinned.held = now => { const { x, y } = paw.claw; return { x, y: y + pinned.high - 1.5 * S, rot: 0.16 * Math.sin(now / 95) }; };
        for (const toy of toys) toy.looks = 'up';
        p.eyes = 'up';
        await move(380, up(heap - clawX - d * 0.02 * env.W, 0.4 * env.H, d * 0.03));
        if (pinned.own) await animate(390, g, t => { paw.angle = d * 0.03 + 0.03 * Math.sin(t * Math.PI * 2); });
      }
      pinned.held = null;
    }
    // Up it goes, and the paw after it.
    paw.hand = 'palm';
    if (!inHeap.some(toy => toy.own)) {
      const dark = paw.dark;
      await move(330, up(paw.x, -36 * u, 0), { ease: t => t * t, fn: t => { paw.dark = dark * (1 - t); } });
      return;
    }
    if (pinned?.own) pinned.flies(heap, 0.36 * env.H, { ms: 520, up: 0.17 * env.H, turns: 1, bounces: false });
    await move(330, up(heap, 0.08 * env.H, -d * 0.04), { ease: easeOut, fn: t => { paw.dark = lerp(0.24, 0.3, t); } });
    await animate(170, g, () => { paw.x = heap + Math.sin(clockNow() / 16) * 0.4 * u; });
    // Flat.
    paw.hand = 'flat';
    poses(me, 'sit', face());
    p.eyes = 'center';
    if (pinned?.own) {
      pinned.held = () => ({ x: heap, y: Math.min(ground, Math.max(pinned.y, paw.y + pinned.high)), rot: 0 });
      pinned.flight = null;
    }
    await move(100, up(heap, ground, 0), { ease: t => t * t, fn: t => { paw.size = lerp(1, BLOW, t); } });
    if (pinned) { pinned.held = null; pinned.y = ground; }
    crashes(paw, heap, ground, u, me);
    for (const toy of inHeap) {
      if (!toy.plays) continue;
      toy.take();
      Object.assign(toy, { flat: 1, rot: 0, y: ground, looks: null });
      struckDown(toy, D, strike);
    }
    await animate(330, g, t => { paw.light = 0.16 * Math.max(0, 1 - t * 2.4); paw.x = heap + Math.sin(t * 50) * 1.1 * u * (1 - t); });
    paw.light = 0;
    // The paw goes round behind them; and she turns her face to you.
    const pile = inHeap.filter(toy => toy.own), back = Math.min(d * heap, ...pile.map(toy => d * toy.x - toy.half)), behind = d * back - d * (half + 0.5 * S);
    const near = Math.max(s, Math.min(Math.round(NEAR * s), Math.floor((me.y - 2 * S) / 19), Math.floor(Math.min(me.x, env.W - me.x) / 7)));
    poses(me, 'swat', d);
    stare.on = true;
    fx.star(me.x + me.face * 4 * s, me.y - 12 * s, 380, { color: GOLD[1] });
    await move(380, up(behind, ground - 0.5 * u, d * 0.03), { fn: t => { for (const toy of toys) toy.flat = 1 - t; paw.size = lerp(BLOW, 1, t); paw.dark = lerp(0.3, 0.26, t); me.s = Math.round(lerp(s, near, easeOut(Math.min(1, t * 1.6)))); } });
    paw.hand = 'back';
    await wait(380, g);
    // Slowly, slowly, to the edge. And over it.
    const edge = d > 0 ? env.W : 0, end = up(edge - d * (half - 6 * S), ground - 0.5 * u, -d * 0.06), a = paw.elbowAt(paw), b = paw.elbowAt(end), order = [...pile].sort((x, y) => d * (x.x - y.x));
    const atEdge = x => clamp(x, 2 * S, env.W - 2 * S);
    const pushed = now => {
      let least = paw.x + d * (half + 0.5 * S);
      for (const toy of order) {
        if (!toy.own) continue;
        if (toy.over) { const t = (now - toy.over.at) / 1000; toy.x = atEdge(toy.over.x + d * 26 * S * t); toy.y = ground + 0.5 * 420 * S * t * t; toy.rot = d * 5 * t; continue; }
        const x = least + d * toy.half;
        if (d * (x - toy.x) > 0) { toy.x = x; toy.rot = d * 0.05 * Math.sin(now / 60); }
        least = toy.x + d * 0.5 * toy.half;
        const tips = d * (toy.x - edge) + 0.4 * toy.half;
        if (tips > 0) { toy.x = atEdge(toy.x); toy.over = { at: now, x: toy.x }; }
      }
    };
    let k0 = 0;
    for (const [k1, ms, rest] of [[0.26, 380, 190], [0.6, 440, 200], [1, 560, 0]]) {
      await animate(ms, g, t => { paw.goes(a, b, lerp(k0, k1, easeInOut(t))); pushed(clockNow()); });
      k0 = k1;
      if (rest) await animate(rest, g, () => pushed(clockNow()));
    }
    await animate(320, g, () => pushed(clockNow()));
    for (const toy of toys) Object.assign(toy, { over: null, rot: 0, y: ground + 4 * toy.tall });
    const place = i => clamp(edge - d * (13 + 11 * i) * S, 8 * S, env.W - 8 * S);
    const returning = toys.filter(toy => toy.own && !toy.due);
    returning.forEach((toy, i) => { toy.place = place(i); toy.fromX = toy.x; });
    // She shuts her eyes, slowly. The paw is gone.
    stare.shut = true;
    await move(330, up(edge - d * half, -36 * u, d * 0.05), { ease: t => t * t, fn: t => {
      for (const toy of returning) toy.x = lerp(toy.fromX, toy.place, easeInOut(t));
      paw.dark = 0.26 * (1 - t);
      if (t > 0.45) me.s = Math.round(lerp(near, s, (t - 0.45) / 0.55));
    } });
    paw.shown = false;
    // She licks her paw. And there somebody looks up over the edge, and climbs out.
    stare.on = false;
    p.eyes = 'closed';
    const back2 = toys.filter(toy => toy.own), t0 = clockNow();
    back2.forEach((toy, i) => { toy.place ??= place(i); Object.assign(toy, { x: toy.place, y: ground + toy.tall, looks: 'wide', arms: 'up' }); });
    await animate(700, g, () => {
      const ms = clockNow() - t0;
      me.bob = Math.floor(ms / 110) % 2 ? Math.round(0.4 * s) : 0;
      for (const toy of back2) {
        const peek = easeOut(part(ms, 60, 160)), hop = part(ms, 420, 240), low = 0.62 * toy.high;
        toy.y = ground + (hop ? low * (1 - hop) - 4 * 7 * S * hop * (1 - hop) : lerp(toy.tall, low, peek));
        toy.looks = hop ? 'closed' : ms % 300 < 150 ? 'left' : 'right';
        if (hop === 1) toy.arms = 'side';
      }
    });
    me.bob = 0;
    for (const toy of back2) itself(toy, toy.place);
    p.eyes = 'center';
    await wait(80, g);
  } finally {
    if (paw) props.delete(paw);
    letGo(all, D);
    gathers(me, s);
    if (isCurrent(g)) { onFeet(me, me.face); setShape(me, 'normal', 'front'); }
  }
  await wait(120, g);
}
// A bat: a few stars, large ones.
function hitStars(x, y, s, u) {
  fx.burst(x, y, s, GOLD, 12, 24, 0, 380);
  fx.star(x, y, 260, { color: GOLD[1], core: '#FFFFFF', unit: Math.max(1, Math.round(u * 0.6)) });
}
// The flat paw on the ground: dust and gold as high as half the screen, to both sides, and cracks in the ground.
function crashes(paw, x, y, u, me) {
  slam(me, x, y, 1.8);
  const big = u / env.S, half = PAW.half * u;
  for (let i = 0; i < 84; i++) {
    const side = i % 2 ? 1 : -1, k = Math.random();
    fx.emit({ kind: 'square', x: x + side * (half * BLOW * 0.85 + rand(0, 7) * u), y: y - rand(0, 3) * u, vx: side * lerp(0.5, 0.1, k) * env.H * rand(0.6, 1.5), vy: -lerp(0.15, 1.05, k) * env.H * rand(0.5, 1), g: 1.6 * env.H, life: rand(560, 1050), size: rand(0.9, 2.6) * big, color: pick(i % 3 ? DUST : GOLD), shrink: true, fade: 0.9 });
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
