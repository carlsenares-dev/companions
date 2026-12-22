// Passing it along (Gopher): up comes a carrot, nearly as long as itself, and it's for the friend over there. Heads
// pop out of the ground all the way across, one Gopher beside the other, and hup, hup, hup it flies from one to the
// next. Each of them takes just one bite. What gets there, very fast, is the green. They all look somewhere else,
// chewing, and the friend is delighted: it makes a fine feather. With nobody about the last one in the row has no one
// to pass it to and throws it all the way back.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a hop,
// where its top is). along() is the scene with the run tokens (its own first).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, chance, clamp, easeOut, isCurrent, rand } from '../core.js';
import { setShape, pulse, reachOf } from '../companion.js';
import { baseOf, travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { sameSurface } from './company.js';
import { friendNear } from './gentlefive.js';
import { seat } from './hitchhike.js';
import { turnTo } from './jump.js';
import { drawTurned } from './weapons.js';
import { crumbs } from './burrow.js';
import { bits, folkOf } from './gopherfolk.js';
import { roomFor, sideFor } from './roomalong.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const MOST = 4;                  // Gophers in the row, at most
const FIRST = 17, NEXT = 16;     // from its middle to the first one's, and from one to the next (its pixels)
const LONG = 12;                 // a whole carrot without its green (its pixels)
const OUT = 0.3;                 // how far down they stay in their holes (their teeth and hands are out)
const SLOPE = 0.75;              // how it holds the carrot, over the heads of the others (radians from upright)
const BODY = ['.ooo.', 'oolLo', 'ooooo', 'OOooo', 'ooooo', 'oooOO', 'ooloo', '.ooo.', '.OOo.', '.ooo.', '..o..', '..o..'];
const GREEN = ['g.G.g', 'Gg.gG', '.gGg.', '..g..'];
const INK = { o: '#F08A32', O: '#D26C1C', l: '#FFB066', L: '#FFB066', g: '#5DAE4B', G: '#3F8A3B' };
const BITS = ['#F08A32', '#FFB066', '#D26C1C'];

// A carrot, its lower end at (0, 0), its green up. `left`: how long it still is; bitten off, its end has a dent.
function carrotPx(left) {
  const px = [], put = (rows, up) => rows.forEach((row, r) => [...row].forEach((k, c) => { if (k !== '.') px.push([c - 2, r - rows.length + 1 - up, INK[k]]); }));
  const body = BODY.slice(0, left).map((row, r) => (left < LONG && r === left - 1 ? row.slice(0, 2) + '.' + row.slice(3) : row));
  put(body, 0); put(GREEN, left);
  return px;
}

// The carrot as a prop, in front of everybody: at (x, y) its lower end, turned; `ground`: it's cut off there while it grows.
function carrotProp(me) {
  const prop = { kind: 'carrot', owner: me, x: 0, y: 0, angle: 0, left: LONG, ground: null, s: me.s, drawFront(now) {
    const ctx = env.ctx, down = prop.ground?.();
    if (down != null) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, down); ctx.clip(); }
    drawTurned(carrotPx(prop.left), prop.x, prop.y, prop.s, prop.angle, null, now);
    if (down != null) ctx.restore();
  } };
  props.add(prop);
  return prop;
}

// How many stand between it and a friend `apart` (its pixels) away, and where: from its middle.
function rowTo(me, F, apart) {
  const last = apart - reachOf(F) * F.s / me.s - 9, n = clamp(Math.floor((last - FIRST) / NEXT) + 1, 0, MOST);
  return Array.from({ length: n }, (_, i) => (n > 1 ? lerp(FIRST, last, i / (n - 1)) : (FIRST + last) / 2));
}
// Where it goes for that: null when it's fine where it is, false when there's no place for a row.
function rowSpot(me, F) {
  const s = me.s, apart = Math.abs(F.x - me.x) / s, own = Math.sign(me.x - F.x) || 1;
  if (sameSurface(me, F) && apart < 100 && rowTo(me, F, apart).length > 1 && roomFor(me, -own, apart, F)) return null;
  const base = F.anchor && baseOf(F.anchor), q = base?.geom();
  for (let n = MOST; q && n > 0; n--) {
    const far = FIRST + (n - 1) * NEXT + 9 + reachOf(F) * F.s / s;
    for (const side of [own, -own]) if (roomFor(F, side, (far + 10) * s / F.s, me)) return { ledge: base, dx: F.x + side * far * s - q.x1, rest: 'stand' };
  }
  return false;
}

// Out of the ground beside it, with two good pulls. dir: the side it grows on.
async function pullUp(g, carrot, dir) {
  const me = g.me, s = me.s, p = me.pose;
  let out = -LONG;                                                 // how far it's out (its pixels)
  const grow = () => { carrot.x = me.x + dir * 10 * s; carrot.y = me.y - s - out * s; };
  carrot.ground = () => me.y;
  grow();
  crumbs(carrot.x, me.y, s, 5, 0.6);
  turnTo(me, dir);
  p.eyes = 'down';
  await animate(700, g, grow);
  p.armR = 'hold';
  for (const more of [2, 3]) {
    await animate(260, g, t => { me.rot = -dir * 0.22 * easeOut(t); out = -LONG + (more - 2) * 2 + 2 * easeOut(t); grow(); });
    crumbs(carrot.x, me.y, s, 4, 0.8);
    await animate(130, g, t => { me.rot = -dir * 0.22 * (1 - t); grow(); });
  }
  // Out!
  crumbs(carrot.x, me.y, s, 14, 1.2);
  carrot.ground = null;
  p.eyes = 'wide'; p.armR = 'side';
  const from = { x: carrot.x, y: carrot.y }, to = () => mouthAt(me, dir);
  await animate(560, g, t => {
    const q = to();
    me.rot = -dir * 0.3 * Math.sin(Math.PI * t);
    carrot.x = lerp(from.x, q.x, t); carrot.y = lerp(from.y, q.y, t) - 26 * s * 4 * t * (1 - t) * 0.8; carrot.angle = dir * (SLOPE + 2 * Math.PI) * t;
  });
  me.rot = 0;
  p.armR = 'hold';
  for (let i = 0; i < 3; i++) fx.star(carrot.x + dir * (4 + i * 4) * s, carrot.y - (6 + i * 4) * s, 420 + i * 120);
}
// Where the carrot's end is while one of them has it: at its teeth, sticking out toward the next one. `c`: it, or one in a hole.
const mouthAt = (c, dir) => ({ x: c.x + dir * 1.5 * c.s, y: c.y - c.jump + (c.sink || 0) * (c.shape.bh + c.shape.leg) * c.s - 9.5 * c.s });

async function toss(g, carrot, to, dir, { high = 9, ms = 300, end = SLOPE, turns = 1 } = {}) {
  const from = { x: carrot.x, y: carrot.y }, s = carrot.s, a0 = carrot.angle % (2 * Math.PI), a1 = dir * (end + turns * 2 * Math.PI);
  await animate(ms, g, t => {
    const q = to();
    carrot.x = lerp(from.x, q.x, t); carrot.y = lerp(from.y, q.y, t) - high * s * 4 * t * (1 - t); carrot.angle = lerp(a0, a1, t);
  });
  carrot.angle = dir * end;
}
// One bite off its end.
function bite(carrot, left) { bits(carrot.x, carrot.y, carrot.s, BITS, 8); carrot.left = left; }
async function chew(g, f, ms) {
  f.c.pose.eyes = 'closed';
  await animate(ms, g, t => { f.up = 0.8 * Math.abs(Math.sin(t * ms / 150)); });
  f.up = 0;
}

export async function along([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor || (F && !F.anchor)) return;
  let folk = null, carrot = null;
  try {
    let dir, row;
    if (F) {
      standHere(F);
      const spot = rowSpot(me, F);
      if (spot) await travelTo(spot, g, sameSurface(me, F) ? 'walk' : undefined);
      if (!me.anchor || !F.anchor || !sameSurface(me, F)) return;
      dir = Math.sign(F.x - me.x) || 1;
      row = rowTo(me, F, Math.abs(F.x - me.x) / s);
      F.pose.eyes = dir > 0 ? 'left' : 'right';
    } else {
      let n = MOST;
      while (n && !(dir = sideFor(me, FIRST + (n - 1) * NEXT + 8))) n--;
      dir ||= 1;
      row = Array.from({ length: n }, (_, i) => FIRST + i * NEXT);
    }
    carrot = carrotProp(me);
    await pullUp(g, carrot, dir);
    const hold = () => Object.assign(carrot, mouthAt(me, dir));
    if (F) { p.eyes = 'center'; await animate(260, g, hold); fx.heart(me.x, me.y - 20 * s, s); }
    await animate(320, g, hold);
    // Heads, all the way over there.
    folk = folkOf(g);
    const heads = row.map(x => folk.add({ x: dir * x, eyes: dir > 0 ? 'left' : 'right', on: false }));
    for (const [i, f] of heads.entries()) wait(i * 120, g).then(() => folk.up(g, f, { to: OUT })).catch(() => {});
    await animate(heads.length ? 420 + heads.length * 120 : 200, g, hold);
    // Hup, hup, hup. Everyone takes one bite.
    const eaten = heads.length || 3, leftAfter = k => Math.round(LONG * (1 - k / eaten)), chewing = [];
    for (const [i, f] of heads.entries()) {
      f.c.pose.eyes = 'up';
      if (!i) { p.armR = 'up'; animate(200, g, t => { me.jump = 2 * s * Math.sin(Math.PI * t); }).catch(() => {}); }
      await toss(g, carrot, () => mouthAt(f.c, dir), dir);
      if (!i) p.armR = 'side';
      f.c.pose.eyes = 'wide';
      await animate(90, g, () => Object.assign(carrot, mouthAt(f.c, dir)));
      bite(carrot, leftAfter(i + 1));
      f.c.pose.eyes = 'closed';
      await animate(110, g, () => Object.assign(carrot, mouthAt(f.c, dir)));
      const chews = chew(g, f, 2600 - i * 250);
      chews.catch(() => {});
      chewing.push(chews);
    }
    // (Nobody fits beside it: then it's all for itself.)
    for (let k = 1; !heads.length && k <= eaten; k++) {
      p.eyes = 'closed';
      await animate(260, g, hold);
      bite(carrot, leftAfter(k));
      await animate(320, g, t => { me.jump = 0.8 * s * Math.abs(Math.sin(t * 6)); hold(); });
      me.jump = 0;
    }
    if (F) await delighted(g, gF, carrot, heads, chewing, dir);
    else await backAgain(g, carrot, heads, dir, folk);
    for (const [i, f] of heads.entries()) if (f.on) wait(i * 90, g).then(() => folk.down(g, f)).catch(() => {});
    await wait(heads.length ? 300 + heads.length * 90 : 200, g);
  } finally {
    folk?.done();
    if (carrot) props.delete(carrot);
    if (isCurrent(g)) { Object.assign(me, { rot: 0, jump: 0 }); Object.assign(p, { eyes: 'center', armR: 'side', legs: 'stand' }); setShape(me, 'normal', 'front'); }
    if (F && isCurrent(gF)) F.pose.eyes = 'center';
  }
  await wait(200, g);
}

const away = i => ['up', 'left', 'right', 'up'][i % 4];
// The green reaches the friend, and makes a fine feather on its head.
async function delighted(g, gF, carrot, heads, chewing, dir) {
  const me = g.me, F = gF.me, p = me.pose, on = () => seat(F);
  F.pose.eyes = 'up';
  await toss(g, carrot, on, dir, { high: 12, ms: 420, end: 0 });
  let there = true;
  const sits = (async () => { while (there) { const q = on(); carrot.x = q.x; carrot.y = q.y - carrot.s; await animate(20, g, () => {}); } })();
  sits.catch(() => {});
  pulse(F, 'squash');
  setShape(me, 'normal', 'front');
  p.eyes = dir > 0 ? 'right' : 'left';
  await wait(700, g);
  // Nobody was it.
  Promise.allSettled(chewing).then(() => heads.forEach((f, i) => { f.c.pose.eyes = away(i); }));
  p.eyes = 'wide';
  await wait(650, g);
  F.pose.eyes = 'center';
  fx.heart(F.x, on().y - 5 * F.s, F.s);
  await happyHop(gF, 2);
  heads.forEach((f, i) => { f.c.pose.eyes = away(i); });
  p.eyes = 'closed';
  fx.heart(me.x, me.y - 20 * me.s, me.s);
  await wait(900, g);
  there = false;
  await sits;
  props.delete(carrot);
  for (let i = 0; i < 5; i++) fx.emit({ kind: 'square', x: carrot.x + rand(-2, 2) * carrot.s, y: carrot.y - rand(1, 4) * carrot.s, vx: rand(-5, 5) * carrot.s, vy: -rand(2, 7) * carrot.s, g: 20 * carrot.s, life: 500, size: 0.6, color: INK.g, wobble: true, fade: 1 });
}
// The last one looks for whoever comes next, and throws it back over everybody.
async function backAgain(g, carrot, heads, dir, folk) {
  const me = g.me, s = me.s, p = me.pose, last = heads.at(-1), on = () => { const q = seat(me); return { x: q.x, y: q.y - s }; };
  setShape(me, 'normal', 'front');
  if (last) {
    p.eyes = dir > 0 ? 'right' : 'left';
    const hold = () => Object.assign(carrot, mouthAt(last.c, dir));
    const look = (eyes, ms) => { last.c.pose.eyes = eyes; return animate(ms, g, hold); };
    await wait(20, g);
    await look('wide', 260);
    await look(dir > 0 ? 'right' : 'left', 620);
    await look(dir > 0 ? 'left' : 'right', 420);
    p.eyes = 'up';
    await toss(g, carrot, on, -dir, { high: 24, ms: 900, end: 0, turns: 2 });
    heads.forEach((f, i) => { f.c.pose.eyes = away(i); });
  } else await toss(g, carrot, on, dir, { high: 8, ms: 420, end: 0 });
  // It's just the green. It looks at them, and they've got to go.
  pulse(me, 'squash');
  const sits = ms => animate(ms, g, () => Object.assign(carrot, on()));
  await sits(620);
  p.eyes = dir > 0 ? 'right' : 'left';
  await sits(650);
  heads.forEach((f, i) => wait(i * 60, g).then(() => folk.down(g, f)).catch(() => {}));
  await sits(520);
  p.eyes = 'center';
  await sits(500);
  p.eyes = 'closed';
  fx.star(carrot.x, carrot.y - 3 * s, 500);
  await sits(500);
}

export default {
  label: 'Passes it along to itself',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.alongAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.5 : 1) ? friendNear(me) : null;
    if (friend && rowSpot(me, friend) !== false && hooks.playWith?.(me, [friend], along)) { me.alongAt = clockNow(); return; }   // together from here
    await along([g]);
  },
};
