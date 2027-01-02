// What the Scarecrow's moves share: his straw, how he falls over and gets up again, and the looks in which he isn't quite in order (the
// heap he lands in, put together the wrong way round, stuffed too full). Not an ability itself.

import { animate, clamp, clockNow, easeInOut, easeOut, env, hash, isCurrent, lerp, rand, wait } from '../core.js';
import { groundLift, pulse, setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { hatOn } from '../outfits.js';
import * as fx from '../particles.js';
import { designOf, drawTurned } from './weapons.js';
import { letterColor } from './fire.js';

// ---------- straw ----------
// Its letters in his drawing: whatever he is stuffed with in the skin he wears (banknotes, in one of them).
export const STRAW = ['S', 's', 'y'];
export const strawOf = me => STRAW.map(k => letterColor(me, k));
// A stalk, three squares long, in each of the ways it can lie.
export const STALKS = [[[-1, 0], [0, 0], [1, 0]], [[-1, 1], [0, 0], [1, -1]], [[0, -1], [0, 0], [0, 1]], [[-1, -1], [0, 0], [1, 1]]];
const unit = s => Math.max(1, Math.round(s * 0.6));

// A few stalks fly out of him from x, y (on screen), `fast` of his pixels a second, and come down again as far as the ground he stands on.
export function sheds(me, x, y, n = 6, fast = 16) {
  const s = me.s, colors = strawOf(me), g = 46 * s, high = Math.max(s, me.y - s - y);
  for (let i = 0; i < n; i++) {
    const a = rand(-Math.PI * 0.95, -Math.PI * 0.05), v = rand(0.5, 1) * fast * s, color = colors[i % colors.length], vy = Math.sin(a) * v;
    fx.emit({ kind: 'sprite', art: STALKS[i % STALKS.length].map(([c, r]) => [c, r, color]), x, y, vx: Math.cos(a) * v, vy, g, life: Math.min(900, (Math.sqrt(vy * vy + 2 * g * high) - vy) / g * 1000), scale: unit(s), fade: 1 });
  }
}

// Stalks on their way from from() to to() ({ x, y } on screen, asked all the time), one after another in a high arc: on() while they come
// out. k of them (0 to 1) have got there: o.there.
export function strawStream(me, from, to, { n = 26, ms = 700, flies = 380, high = 9 } = {}) {
  const start = clockNow(), gap = (ms - flies) / (n - 1);
  const o = { kind: 'strawstream', owner: me, there: 0, over: false, drawFront(now) {
    const a = from(), b = to(), u = unit(me.s), { ctx } = env, t0 = now - start;
    o.there = clamp((t0 - flies) / (ms - flies), 0, 1);
    if (t0 > ms) { o.over = true; return; }
    for (let i = 0; i < n; i++) {
      const t = (t0 - i * gap) / flies;
      if (t <= 0 || t >= 1) continue;
      // (Each a little beside the next, and they turn as they fly.)
      const off = ((i * 7) % 5 - 2) * me.s, x = lerp(a.x, b.x + off, t), y = lerp(a.y + ((i * 3) % 3 - 1) * me.s, b.y, t) - high * me.s * 4 * t * (1 - t);
      ctx.fillStyle = me.look.color('@' + STRAW[i % 3], 0, 0, now);
      for (const [c, r] of STALKS[(i + Math.floor(t * 5)) % STALKS.length]) ctx.fillRect(Math.round(x + c * u), Math.round(y + r * u), u, u);
    }
  } };
  props.add(o);
  return o;
}

// The squares of a heap of straw so wide and high, for each height it can have up to that, in the letters of his straw.
const heaps = new Map();
function heapOf(wide, tall) {
  const key = wide * 100 + tall;
  if (!heaps.has(key)) heaps.set(key, Array.from({ length: tall + 1 }, (_, h) => {
    const px = [], half = wide / 2;
    for (let c = -Math.floor(half); h && c < half; c++) {
      const u = c / half, n = Math.round(h * Math.sqrt(1 - u * u));
      for (let r = 0; r <= n; r++) {
        const k = hash(c, r, 5);
        // (Ragged at the top, a stalk sticking out here and there.)
        if ((r === n && k > 0.35) || (r === n - 1 && k < 0.15)) continue;
        // (Stalks of two or three squares, lying across each other.)
        const long = hash(r, 3, 1) < 0.5 ? 2 : 3, one = Math.floor((c + 40 + Math.floor(hash(r, 7, 2) * 3)) / long), shade = hash(one, r, 9);
        px.push([c, -1 - r, '@' + STRAW[shade < 0.5 ? 0 : shade < 0.72 ? 1 : 2]]);
      }
    }
    return px;
  }));
  return heaps.get(key);
}
// One that lies at at() ({ x, y } on screen) on a surface, and no further than that goes: on() is the surface. high: how much of it there is (0
// to 1); shakes: how far it is to the side just now (his pixels).
export function stack(me, at, { wide, tall, on }) {
  const px = heapOf(wide, tall), o = { kind: 'haystack', owner: me, high: 0, shakes: 0, drawFront(now) {
    const its = px[Math.round(clamp(o.high, 0, 1) * tall)], under = its.length && on()?.geom();
    if (!under) return;
    const q = at(), { ctx } = env;
    ctx.save();
    ctx.beginPath(); ctx.rect(under.x1, q.y - (tall + 2) * me.s, under.x2 - under.x1, (tall + 2) * me.s); ctx.clip();
    blit(its, q.x + Math.round(o.shakes) * me.s, q.y, me.s, now, me.look);
    ctx.restore();
  } };
  props.add(o);
  return o;
}
// A handful of it, its middle at at() ({ x, y } on screen, or null: not there).
const HANDFUL = ['y.S.y', 'SsSyS', '.SySs', '..s..'].flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 2, r - 2, '@' + ch]])));
export function handful(me, at) {
  const o = { kind: 'handful', owner: me, angle: 0, drawFront(now) { const q = at(); if (q) drawTurned(HANDFUL, q.x, q.y, me.s, o.angle, me.look, now); } };
  props.add(o);
  return o;
}

// How much of him is still stuffed (1: all of it): without it his knees give way, and the rest sinks down on them.
export function filled(me, k) {
  const { bw, bh, leg } = me.shapes.normal, n = Math.round(4 * (1 - k));
  me.target = { bw: bw + (n > 2 ? 1 : 0), bh: bh - Math.max(0, n - 2), leg: leg - Math.min(2, n), view: 'front', face: me.face };
  snapShape(me);
  me.pose.armL = me.pose.armR = lerp(1.2, 1.57, k);
}

// ---------- his looks ----------
// Whether he has his own hat on. (With another one on, his isn't drawn in any look.)
export const ownHat = me => hatOn(me, me.look.wear) === 'none';
// One of his looks that is as large as its own drawing and stands on the ground by itself; null: as he always is.
export function puts(me, look) {
  const p = me.pose;
  p.variant = look;
  p.legs = look ? 'none' : 'stand';
  if (look) { const { art } = designOf(me).body.variants[look]; me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: me.face }; } else setShape(me, 'normal', 'front');
  snapShape(me);
}
// As he always is, whatever a move has done to him. (`g`: one that is cut short leaves his turn and his height to what comes next.)
export function inOrder(g) {
  const me = g.me, p = me.pose;
  Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side', armsFront: false, legTurns: null, nod: 0, stride: 0 });
  if (!isCurrent(g)) return;
  Object.assign(me, { rot: 0, rotAround: 'feet', bob: 0 });
  if (!me.moving) me.jump = 0;
  p.eyes = 'center';
  setShape(me, 'normal', 'front');
}

// ---------- falling over ----------
// Turned over his feet by `rot`, just so high that nothing of him is in the ground.
export function leans(me, rot) {
  me.rotAround = 'feet'; me.rot = rot;
  me.jump = Math.abs(rot) < 0.3 ? 0 : Math.max(0, groundLift(me, rot, { around: 'feet' })) * me.s;
}
const FLAT = Math.PI / 2;
// Full length onto his face, toward dir, and there he lies. turn(ms, fn): how time goes by while he does (animate, or the step of a walk).
export async function falls(me, dir, turn) {
  me.pose.eyes = 'wide';
  await turn(300, t => leans(me, dir * FLAT * t * t));
  me.pose.eyes = 'closed';
  sheds(me, me.x + dir * 11 * me.s, me.y - 3 * me.s, 9, 20);
  sheds(me, me.x + dir * 3 * me.s, me.y - 3 * me.s, 4, 13);
  await turn(170, t => leans(me, dir * (FLAT - 0.16 * Math.sin(Math.PI * t))));
  leans(me, dir * FLAT);
}
// Up again as if somebody had pulled a string, and delighted about it.
export async function springsUp(me, dir, turn) {
  me.pose.eyes = 'center';
  await turn(260, t => leans(me, dir * FLAT * (1 - easeOut(t))));
  me.pose.legTurns = null; me.pose.legs = 'stand';
  setShape(me, 'normal', 'front');
  await turn(190, t => leans(me, -dir * 0.16 * Math.sin(Math.PI * t)));
  leans(me, 0);
  const hop = t => { me.jump = 3.5 * me.s * 4 * t * (1 - t); cheers(me, t); };
  await turn(240, hop);
  me.jump = 0; pulse(me, 'squash');
  me.pose.eyes = 'closed';
  await turn(240, hop);
  me.jump = 0; pulse(me, 'squash');
  await turn(160, t => cheers(me, t));
  Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' });
}

// Both arms up and waving.
export function cheers(me, t) { me.pose.armL = 2.15 + 0.3 * Math.sin(t * 2 * Math.PI); me.pose.armR = 2.15 - 0.3 * Math.sin(t * 2 * Math.PI); }

// He comes down in a heap. It sorts itself out: first the wrong way round, as he notices, and then right.
export async function sortsHimself(g) {
  const me = g.me, p = me.pose, s = me.s;
  puts(me, 'heap');
  sheds(me, me.x, me.y - 5 * s, 12, 24);
  p.eyes = 'closed';
  await animate(200, g, t => { me.shape.bh = me.target.bh - Math.round(2 * Math.sin(Math.PI * t)); });
  await wait(260, g);
  for (const eyes of ['left', 'right', 'center']) { p.eyes = eyes; await wait(eyes === 'center' ? 130 : 240, g); }
  if (ownHat(me)) {
    await flies(g);
    puts(me, 'mixed');
    p.eyes = 'center';
    await wait(360, g);
    for (const eyes of ['up', 'down', 'wide']) { p.eyes = eyes; await wait(220, g); }
  }
  await flies(g);
  puts(me, null);
  pulse(me, 'stretch');
  sheds(me, me.x, me.y - 9 * s, 8, 22);
}
// All of him goes up in the air for a moment, before he is in the next order.
async function flies(g) {
  const me = g.me, s = me.s;
  sheds(me, me.x, me.y - 5 * s, 10, 26);
  await animate(150, g, t => { me.jump = 2.5 * s * Math.sin(Math.PI * t * 0.6); me.shape.bh = Math.max(4, me.target.bh - Math.round(3 * easeInOut(t))); });
  me.jump = 0;
}
