// A fall it saves itself from at the very last moment (the player skins). Down it goes at once,
// heavy, arms and legs flailing; halfway it remembers something, pulls out a little striped roll and throws it
// ahead: just above the ground it blows itself up, FWUMP, into a paddling pool in its own colors,
// with a rubber duck in it. SPLASH. The duck goes flying, and comes down on its head. It looks at
// you. Then it pulls the plug, and the pool whizzes off round it like a let-go balloon. The duck
// stays.
//
// Not an ability itself: playersave.js (dropped) and playerbridge.js (off its own bridge) fall like
// this. It works for any companion with block arms.

import { bystander } from '../records.js';
import { clockNow, later } from '../clock.js';
import { env, animate, tick, clamp, lerp, rand, pick, easeInOut, easeOut } from '../core.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { surfaceBelow } from '../world.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { splash } from './water.js';
import { recipient, glance } from './recipient.js';
import { free } from './company.js';
import { ownColor } from './playerblocks.js';

const G = 380, FASTEST = 180;    // it falls, its pixels per second (squared)
const ROLL = 340, THROW = 255, THERE = 125;   // ms before it lands: the roll comes out, flies, blows up
const HOP = 56, CLEAR = 240;     // stepping off: up this fast, and past the edge in so many ms
const SHORT = 15;                // a drop shorter than this (its pixels) needs no saving
const WIDE = 13, NARROW = 8;     // the pool from its middle to its side
const WATER = ['#F2FFFF', '#A6EAF6', '#5CC6EA', '#2C93CF', '#17609C'];
const CREAM = '#FBE7BE', AIR = ['#FFFFFF', '#EEF3F4'], DUST = ['#E9E2D8', '#D8CFC2'];

// ---------- the duck ----------
const Y = '#FFD84A', YL = '#FFEB96', YD = '#E8A92E', O = '#F2792B', K = '#33261C';
export const DUCK = [[3, 0, YL], [4, 0, Y], [5, 0, Y], [3, 1, Y], [4, 1, K], [5, 1, Y], [6, 1, O], [0, 2, Y], [3, 2, Y], [4, 2, Y], [5, 2, Y],
  [0, 3, Y], [1, 3, Y], [2, 3, YL], [3, 3, YL], [4, 3, Y], [5, 3, Y], [1, 4, YD], [2, 4, YD], [3, 4, YD], [4, 4, YD]];
const mirrored = DUCK.map(([c, r, k]) => [6 - c, r, k]);
// at(): where the middle of its lower edge is on screen.
function duckProp(me, at) {
  const duck = { kind: 'duck', owner: me, at, rot: 0, face: 1, hop: 0, on: null, until: Infinity, drawFront(now) {
    const s = me.s, q = duck.at(), ctx = env.ctx, px = duck.face > 0 ? DUCK : mirrored;
    if (now > duck.until || (duck.on && (duck.on.alpha < 0.5 || duck.on.held || !cast.includes(duck.on)))) { fx.star(q.x, q.y - 3 * s, 340); props.delete(duck); return; }
    ctx.save();
    ctx.translate(Math.round(q.x), Math.round(q.y - duck.hop * s)); ctx.rotate(duck.rot);
    if (duck.rot) ctx.translate(0, 2.5 * s);
    blit(px, -3.5 * s, -5 * s, s, now, null);
    ctx.restore();
  } };
  props.add(duck);
  return duck;
}
// On top of its head or of the hat it wears, however it leans and jumps.
const onHead = me => () => { const hat = me.rig ? me.rig.top - me.rig.seatTop : 0, high = (me.shape.bh + me.shape.leg - 0.4 + hat) * me.s; return { x: me.x + Math.sin(me.rot) * high, y: me.y - me.jump + (me.bob || 0) + me.sink * high - Math.cos(me.rot) * high }; };
// The duck's trip is over: it hops onto the head of a friend standing beside, who's delighted, and
// goes a while later; without one it hops off and away.
const NEAR = [9, 46], STAYS = 1700, CHEERS = 620;
export async function duckOff(g, duck) {
  if (!duck) return;
  const me = g.me, s = me.s, apart = o => Math.abs(o.x - me.x) / s;
  const friend = cast.filter(o => free(me, o) && bystander(o, 'pose') && Math.abs(o.y - me.y) < 3 * s && apart(o) > NEAR[0] && apart(o) < NEAR[1]).sort((a, b) => apart(a) - apart(b))[0];
  const side = friend ? Math.sign(friend.x - me.x) : duck.face, q = duck.at(), x = q.x, y = q.y;
  duck.at = () => q; duck.face = side;
  me.pose.eyes = side > 0 ? 'right' : 'left';
  try {
    if (friend) {
      const head = onHead(friend), here = recipient(friend);
      await animate(430, g, t => { const to = head(); q.x = lerp(x, to.x, t); q.y = lerp(y, to.y, t); duck.hop = 4 * 11 * t * (1 - t); duck.rot = side * t * Math.PI * 2; });
      if (!here() || !free(me, friend) || !bystander(friend, 'pose')) return;
      Object.assign(duck, { owner: null, me: friend, at: head, hop: 0, rot: 0, on: friend, until: clockNow() + STAYS });
      delight(friend, -side);
      await animate(CHEERS + 250, g, () => {});
      return;
    }
    await animate(330, g, t => { q.x = x + side * 9 * t * s; duck.hop = 26 * t * (1 - t * 0.8); duck.rot = side * t * 5; });
    fx.star(q.x, q.y - duck.hop * s, 340);
  } finally {
    if (!duck.on) props.delete(duck);
    me.pose.eyes = 'center';
  }
}
// It ducks under it, looks at whoever brought it, and cheers; if it starts something of its own
// meanwhile, that comes first.
function delight(o, side) {
  const p = o.pose, here = recipient(o), still = () => here() && !o.moving && !o.held, allowed = () => still() && bystander(o, 'pose');
  let raised = false;
  pulse(o, 'squash');
  const restore = glance(o, side > 0 ? 'right' : 'left');
  later(() => { if (allowed() && p.armL === 'side' && p.armR === 'side') { raised = true; Object.assign(p, { armL: 'up', armR: 'up' }); pulse(o, 'stretch'); fx.heart?.(o.x, o.y - 24 * o.s, o.s); } }, 190);
  later(() => { if (allowed()) pulse(o, 'stretch'); }, 430);
  later(() => {
    restore();
    if (raised && still()) for (const arm of ['armL', 'armR']) if (p[arm] === 'up') p[arm] = 'side';
  }, 190 + CHEERS);
}

// ---------- the pool ----------
// Two fat rings, one on the other, striped, with water in them: the back of it behind whoever is in
// it, the front in front. full: how far it's blown up (0 to 1, a little more for a moment).
function poolProp(me, at, wide) {
  const pool = { kind: 'paddlingpool', owner: me, at, full: 0, water: 1 };
  const cells = (rows, shift = 0) => {
    const ctx = env.ctx, s = me.s, q = pool.at(), X = Math.round(q.x), Y0 = Math.round(q.y);
    for (const [c, r, w, h, color] of rows) { ctx.fillStyle = color; ctx.fillRect(X + c * s, Y0 + (r + shift) * s, w * s, h * s); }
  };
  const size = () => ({ W: Math.max(2, Math.round(wide * Math.min(1.1, 0.35 + 0.65 * pool.full))), h: Math.max(1, Math.round(3 * pool.full)), l: Math.max(1, Math.round(2 * pool.full)) });   // (the upper ring's height, the lower one's)
  // A ring from row `top`, `h` high, W to either side, in stripes.
  const ring = (W, top, h) => {
    const rows = [], cloth = ownColor(me, 'main');
    for (let c = -W; c < W; c++) {
      const end = c === -W || c === W - 1, y = end && h > 1 ? 1 : 0, tall = end ? Math.max(1, h - 2) : h;
      rows.push([c, top + y, 1, tall, (Math.floor((Math.abs(c + 0.5) + 2) / 4) % 2) ? CREAM : cloth]);
    }
    if (h > 1) rows.push([-W + 1, top, 2 * W - 2, 1, 'rgba(255,255,255,0.34)'], [-W + 1, top + h - 1, 2 * W - 2, 1, 'rgba(0,0,0,0.24)']);
    return rows;
  };
  pool.draw = now => {
    const { W, h, l } = size(), top = -h - l;
    if (h < 3) return;
    cells(ring(W - 2, top - 3, 2));
    if (pool.water <= 0) return;
    const rows = [[-W + 1, top - 2, 2 * W - 2, 2, WATER[2]]];
    for (let c = -W + 2; c < W - 2; c++) if ((c * 3 + Math.floor(now / 160)) % 7 === 0) rows.push([c, top - 2 + (c & 1), 1, 1, WATER[1]]);
    cells(rows);
  };
  pool.drawFront = now => {
    const { W, h, l } = size(), top = -h - l;
    if (pool.water > 0 && h >= 3) {
      const rows = [[-W + 1, top - 1, 2 * W - 2, 1, WATER[2]]];
      for (let c = -W + 2; c < W - 2; c++) if ((c * 5 + Math.floor(now / 130)) % 9 < 2) rows.push([c, top - 1, 1, 1, WATER[0]]);
      cells(rows);
    }
    cells(ring(W - 1, -l, l)); cells(ring(W, top, h));
  };
  props.add(pool);
  return pool;
}

// The pool rolled up, small enough for a pocket (or going down, on its way out); it turns as it flies.
function rollProp(me) {
  const roll = { kind: 'poolroll', owner: me, at: null, rot: 0, size: 0, drawFront() {
    if (!roll.at || !roll.size) return;
    const ctx = env.ctx, u = me.s * roll.size, q = roll.at(), cloth = ownColor(me, 'main');
    ctx.save();
    ctx.translate(Math.round(q.x), Math.round(q.y)); ctx.rotate(roll.rot);
    for (const [c, r, w, h, color] of [[-4, -1, 8, 4, cloth], [-3, -2, 6, 6, cloth], [-2, -2, 1, 6, CREAM], [1, -2, 1, 6, CREAM], [-3, 3, 6, 1, 'rgba(0,0,0,0.24)'], [-3, -2, 6, 1, 'rgba(255,255,255,0.34)'], [3, -1, 1, 3, 'rgba(0,0,0,0.24)']]) { ctx.fillStyle = color; ctx.fillRect(c * u, r * u, w * u, h * u); }
    ctx.restore();
  } };
  props.add(roll);
  return roll;
}

// ---------- the fall and the save ----------
// Where it comes down, live, for plunge(): at `spot` ({ ledge, dx }), or on whatever is under that place
// once the surface is gone.
export function landingAt(me, { ledge, dx }) {
  let x = me.x;
  return () => {
    const q = ledge.geom();
    if (!q) return { x, y: surfaceBelow(x, me.y + 2 * me.s).g.y };
    x = q.x1 + dx;
    return { x, y: q.y };
  };
}

// Falls from where it is to ground() (a screen point, read live) and saves itself. calm: it meant
// to, and goes off with a hop that takes it clear of the edge; otherwise it drifts over on its way.
// Returns the duck, sitting on its head (null after a short drop); duckOff() takes it off again.
export async function plunge(g, ground, { calm = false, little = false } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  let end = ground(), roll = null, thrown = null, pool = null, duck = null, v = calm ? -HOP * s : 0, last = clockNow(), t0 = last;
  const x0 = me.x, y0 = me.y, side = end.x < me.x - s ? -1 : 1, deep = end.y - y0 > SHORT * s;   // (off a low step it just lands)
  const arm = side > 0 ? 'armR' : 'armL', other = side > 0 ? 'armL' : 'armR';
  // How long until it lands (ms), at the speed it has and gains.
  const left = () => { const d = end.y - me.y, top = FASTEST * s, up = Math.max(0, (top - v) / (G * s)), far = v * up + G * s * up * up / 2;
    return 1000 * (d <= far ? (Math.sqrt(v * v + 2 * G * s * d) - v) / (G * s) : up + (d - far) / top); };
  // Arms and legs all over the place, or (it meant to) flat out, enjoying it.
  const flail = f => Object.assign(p, calm ? { armL: 1.45, armR: 1.45, legs: 'spread' } : { armL: f ? 2.7 : 1.9, armR: f ? 1.9 : 2.7, legs: 'kick' });
  try {
    setShape(me, 'stretch', 'front');
    flail(0);
    while (me.y < end.y) {
      await tick(g);
      const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), ms = left();
      last = now;
      end = ground();
      v = Math.min(FASTEST * s, v + G * s * dt);
      me.y = Math.min(end.y, me.y + v * dt);
      const across = little ? (now - t0) / (now - t0 + Math.max(0, ms - dt * 1000)) :
        calm ? (now - t0) / CLEAR : (me.y - y0) / Math.max(1, end.y - y0);
      me.x = lerp(x0, end.x, clamp(across, 0, 1));
      const f = Math.floor((now - t0) / 70) % 2;
      if (ms > ROLL || !deep) {
        flail(f);
        me.rot = calm ? 0 : 0.09 * Math.sin((now - t0) / 60);
        continue;
      }
      if (!roll) {                                             // Oh! It has just the thing.
        roll = rollProp(me); roll.at = () => { const h = handPoint(me, side > 0 ? 'R' : 'L'); return { x: h.x, y: h.y - 3 * s }; };
        me.rot = 0;
        setShape(me, 'normal', 'front');
        Object.assign(p, { [arm]: 2.5, [other]: 0.5, legs: 'spread', eyes: side > 0 ? 'right' : 'left' });
      }
      roll.size = Math.min(1, roll.size + dt * 12);
      if (ms <= THROW && !thrown) {                            // and down with it
        const q = roll.at();
        thrown = { t: now, ...q }; roll.at = () => thrown;
        Object.assign(p, { [arm]: 0.7, eyes: 'center' });
      }
      if (thrown && !pool) {
        const t = clamp((now - thrown.t) / (THROW - THERE), 0, 1);
        thrown.x = lerp(thrown.x, end.x, t); thrown.y = lerp(thrown.y, end.y - 2 * s, t * t); roll.rot = side * t * 9;
        if (t >= 1 || ms <= THERE * 0.7) {                     // FWUMP
          const q = surfaceBelow(end.x, end.y - 3 * s).g, room = Math.min(end.x - q.x1, q.x2 - end.x) / s;
          props.delete(roll);
          pool = poolProp(me, () => end, little ? NARROW : Math.round(clamp(room + 2, NARROW, WIDE))); pool.born = now;
          if (little) continue;
          duck = duckProp(me, () => ({ x: end.x - side * 6 * s, y: end.y - 6 * pool.full * s })); duck.face = side;
          fx.burst(end.x, end.y - 2 * s, s, DUST, 8, 9, 0, 320);
        }
      }
      if (pool) { const t = (now - pool.born) / 130; pool.full = t < 1 ? easeOut(t) * 1.15 : 1; Object.assign(p, { armL: f ? 2.7 : 2.3, armR: f ? 2.3 : 2.7 }); }
    }
    me.x = end.x; me.y = end.y; me.rot = 0;
    const live = () => { end = ground(); me.x = end.x; me.y = end.y; };
    if (!pool) { pulse(me, 'squash'); fx.burst(me.x, me.y, s, DUST, 6, 5, 0, 300); return null; }
    if (little) {
      pool.full = 1;
      fx.burst(me.x, me.y - 6 * s, s, WATER, 6, 9, 24, 420);
      Object.assign(p, { legs: 'stand', armL: 0.6, armR: 0.6, eyes: 'closed' });
      await animate(540, g, t => { live(); me.sink = 0.24 * Math.sin(Math.PI * t); });
      p.eyes = 'down';
      await animate(440, g, live);
      await animate(380, g, t => { live(); pool.full = 1 - easeInOut(t); p.armL = p.armR = 0.6 * (1 - t); });
      return null;
    }
    // SPLASH: under it goes, up it comes, and up goes the duck, much higher, and down on its head.
    splash(me, me.x, me.y - 6 * s, WATER, 3);
    fx.burst(me.x, me.y, s, DUST, 8, 16, 0, 340);
    Object.assign(p, { legs: 'stand', armL: 2.4, armR: 2.4, eyes: 'closed' });
    const from = duck.at(), head = onHead(me);
    let at = from;
    duck.at = () => at;
    await animate(760, g, t => {
      live();
      me.sink = 0.55 * Math.exp(-6 * t) * Math.abs(Math.cos(t * 10));
      pool.full = 1 - 0.3 * Math.exp(-9 * t) * Math.cos(t * 26);   // (the pool gives, and swells)
      const q = head();
      at = { x: lerp(from.x, q.x, t), y: lerp(from.y, q.y, t) }; duck.hop = 4 * 17 * t * (1 - t); duck.rot = side * t * Math.PI * 4;
      if (t > 0.45) Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    });
    duck.at = head; duck.rot = 0; duck.hop = 0; me.sink = 0; pool.full = 1;
    pulse(me, 'squash');
    for (const d of [-1, 1]) fx.emit({ kind: 'square', x: end.x + d * 5 * s, y: head().y, vx: d * 12 * s, vy: -8 * s, g: 60 * s, life: 260, size: 0.7, color: YL, fade: 1 });
    // It looks at you.
    for (const [ms, eyes] of [[330, 'center'], [100, 'closed'], [130, 'center'], [100, 'closed'], [260, 'center']]) { p.eyes = eyes; await animate(ms, g, live); }
    // And pulls the plug.
    p.eyes = side > 0 ? 'right' : 'left'; p[arm] = 0.9;
    await animate(140, g, live);
    p[arm] = 1.7; p.eyes = 'center'; pool.water = 0;
    fx.burst(end.x + side * 9 * s, end.y - 3 * s, s, WATER.slice(0, 3), 9, 10, 40, 380);
    await animate(200, g, t => { live(); pool.full = 1 - 0.62 * t; });
    props.delete(pool);
    // Pffffft: once round its head and away.
    let q = { x: end.x, y: end.y };
    roll = rollProp(me); roll.at = () => q;
    await animate(560, g, t => {
      live();
      const a = side * (Math.PI / 2 - t * Math.PI * 2.3), r = 13 + 9 * t;
      q = { x: end.x + Math.cos(a) * r * side * s * Math.min(1, t * 5), y: end.y - 15 * s + Math.sin(a * side) * r * 0.8 * s - 12 * t * s };
      roll.size = lerp(1.5, 0.5, t) + 0.12 * Math.sin(t * 40); roll.rot = a + 0.4 * Math.sin(t * 34);
      p.eyes = t > 0.85 ? 'center' : q.x > end.x ? 'right' : 'left'; p[arm] = lerp(1.7, 0.2, t);
      fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(-6, 6) * s, vy: rand(-4, 6) * s, life: rand(160, 300), size: rand(0.6, 1.2), color: pick(AIR), shrink: true, fade: 0.9 });
    });
    fx.star(q.x, q.y, 320);
    return duck;
  } catch (e) {
    if (duck) props.delete(duck);
    throw e;
  } finally {
    for (const prop of [roll, pool]) if (prop) props.delete(prop);
    Object.assign(me, { rot: 0, sink: 0 });
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    setShape(me, 'normal', 'front');
  }
}
