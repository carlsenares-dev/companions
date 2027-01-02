// Nothing happens to a water bear, whatever happens to it. Tun plods along, very slowly, and
// - a meteor comes down on its head: tock. It's pressed flat, comes up again, and plods on;
// - it freezes over in a block of ice, waits in there, blinking, until the ice falls off, and plods on;
// - a cloud comes by and lightning strikes it: black as soot. It blinks. The soot falls off, and it plods on;
// - its feet leave the ground and it's out in space, stars all around, turning slowly upside down. It has
//   a look at that. Then it's back, and plods on.
// A small check mark over its head keeps count. (Dried-up water bears did live through a trip outside a
// spacecraft in 2007, and frozen ones have woken up after thirty years.)

import { clockNow } from '../clock.js';
import { may, env, wait, animate, rand, pick, chance, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { blendHex } from '../color.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { shove, onSurface } from './weapons.js';
import { bolt, flash, cloud, scorch } from './lightning.js';
import { drawPill, popIn, unitOf } from './badge.js';

const high = me => (me.shape.bh + me.shape.leg) * me.s;                      // how tall it is right now (screen pixels)

// Plodding along: a few slow steps, side-on.
async function plod(g, dir, far, ms) {
  const me = g.me, p = me.pose;
  setShape(me, 'side', 'side', dir);
  p.legs = 'walk';
  const k0 = p.stride || 0;
  try { await shove(g, onSurface(me, me.x + dir * far * me.s), ms, t => t, t => { p.stride = k0 + t * ms / 1000 * 5; me.bob = -Math.round(Math.abs(Math.sin(p.stride)) * 0.6 * me.s); }); }
  finally { p.legs = 'stand'; me.bob = 0; }
}

async function blink(g, ms = 240) { const p = g.me.pose; p.eyes = 'closed'; await wait(ms, g); p.eyes = 'center'; }

// How many it has lived through by now, on a pill over its head.
function count(me) {
  const t0 = clockNow(), n = String(me.shrugged), pill = { kind: 'pill', owner: me, drawFront(now) {
    const t = (now - t0) / 1500, b = me.bbox;
    if (t >= 1 || !b) { if (t >= 1) props.delete(pill); return; }
    drawPill(env.ctx, { x: (b.l + b.r) / 2, y: b.t - 2 * me.s, u: unitOf(me.s), color: '#4FA86B', icon: 'check', text: n, k: t < 0.16 ? popIn(t / 0.16) : t > 0.88 ? (1 - t) / 0.12 : 1 });
  } };
  props.add(pill);
}

// ---------- a meteor ----------
const ROCK = sprite(`
..aab..
.aabbb.
aabcbbd
abbbbbd
bbcbbdd
.bbbdd.
..ddd..
`, { a: '#A79C97', b: '#7F7570', c: '#5B524E', d: '#4A4340' }, -3, -3);
const FIRE = ['#FFF2B0', '#FFC94D', '#FF8A3C', '#E8503A'];

async function meteor(g, dir) {
  const me = g.me, s = me.s, p = me.pose, n = me.shapes.side;
  const rock = { kind: 'meteor', owner: me, x: 0, y: 0, rot: 0, alpha: 1, drawFront(now) {
    const ctx = env.ctx;
    ctx.save(); ctx.translate(Math.round(rock.x), Math.round(rock.y)); ctx.rotate(rock.rot); blit(ROCK, -s / 2, -s / 2, s, now, null); ctx.restore();
  } };
  const top = () => me.y - high(me) - 3 * s, from = { x: me.x - dir * 34 * s, y: me.y - 62 * s };
  Object.assign(rock, from);
  props.add(rock);
  await animate(520, g, t => {
    rock.x = lerp(from.x, me.x, t); rock.y = lerp(from.y, top(), t); rock.rot = t * 5;
    for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: rock.x + rand(-2, 2) * s, y: rock.y + rand(-2, 2) * s, vx: -dir * rand(4, 14) * s, vy: -rand(6, 20) * s, life: rand(180, 380), size: rand(0.7, 1.5), color: pick(FIRE), shrink: true, fade: 0.9 });
  });
  // Tock. Flat as a pancake...
  const flat = t => { me.shape = { bw: n.bw + Math.round(4 * t), bh: n.bh - Math.round(5 * t), leg: Math.round(n.leg * (1 - t)) }; me.nextMorph = clockNow() + 60; };
  fx.burst(me.x, me.y - 5 * s, s, FIRE, 14, 14, 20 * s, 420);
  Object.assign(p, { eyes: 'closed', armR: 'none' });
  await animate(80, g, t => { flat(t); rock.y = top(); });
  await animate(160, g, () => { flat(1); rock.y = top(); });
  // ...and the meteor hops off, and rolls away, and falls to bits.
  const y0 = rock.y, x0 = rock.x, r0 = rock.rot;
  const offIt = animate(900, g, t => {
    const a = Math.min(1, t / 0.55), b = clamp((t - 0.55) / 0.45, 0, 1);
    rock.x = x0 - dir * (20 * a + 6 * b) * s;
    rock.y = t < 0.55 ? lerp(y0, me.y - 3 * s, a) - 4 * 11 * s * a * (1 - a) : me.y - 3 * s - 4 * 2 * s * b * (1 - b);
    rock.rot = r0 - dir * t * 7;
  });
  offIt.catch(() => {});                                         // awaited below
  await wait(300, g);
  Object.assign(p, { eyes: 'center', armR: 'side' });
  await animate(420, g, t => flat(Math.max(-0.25, Math.cos(t * 7) * (1 - t))));
  setShape(me, 'side', 'side', dir);
  await offIt;
  props.delete(rock);
  fx.burst(rock.x, rock.y, s, ['#A79C97', '#7F7570', '#5B524E'], 12, 9, 30 * s, 480);
  await blink(g);
}

// ---------- ice ----------
const ICE = ['#EAF9FF', '#C4ECFF', '#8FD0F5', '#6FB6E8'];
function iceProp(me, thin = false) {
  const unit = me.s, pad = thin ? 1 : 2;
  const ice = { kind: 'ice', owner: me, up: 0, crack: 0, drawFront(now) {
    const b = me.bbox, ctx = env.ctx, s = thin ? me.s : unit;
    if (!b || ice.up <= 0) return;
    // A block round all of it, in its own pixels, clear in the middle and white at the edges, with a shine.
    const l = b.l - pad * s, w = Math.round((b.r - b.l) / s) + 2 * pad, h = Math.round((b.b - b.t) / s) + (thin ? 1 : 3), tall = Math.round(h * ice.up), y = b.b;
    const box = (c, r, cw, ch, color, a) => { const z = Math.min(tall, r + ch); if (z <= r) return; ctx.globalAlpha = a; ctx.fillStyle = color; ctx.fillRect(Math.round(l + c * s), Math.round(y - z * s), cw * s, (z - r) * s); };
    ctx.save();
    const edge = thin ? '#4189BC' : ICE[3];
    box(1, 0, w - 2, h, thin ? ICE[2] : ICE[1], thin ? 0.6 : 0.5);
    box(0, 1, 1, h - 2, thin ? edge : ICE[2], 0.75); box(w - 1, 1, 1, h - 2, edge, 0.75);
    box(1, h - 1, w - 2, 1, thin ? ICE[3] : ICE[0], 0.95); box(1, 0, w - 2, 1, edge, 0.6);
    if (thin) { ctx.restore(); return; }
    for (const [c, r, n] of [[3, h - 4, 2], [4, h - 5, 2], [5, h - 6, 1], [w - 6, 4, 2], [w - 5, 5, 2]]) box(c, r, n, 1, '#FFFFFF', 0.85);
    // The crack: down through the middle, then its arms.
    const line = [[0, 0], [1, 1], [0, 2], [1, 3], [2, 4], [1, 5], [0, 6], [1, 7], [2, 7], [3, 8], [-1, 4], [-2, 5], [-3, 5], [-4, 6], [0, 8], [-1, 9], [0, 10], [4, 9], [5, 9], [0, 11], [1, 12]];
    line.slice(0, Math.round(line.length * ice.crack)).forEach(([c, r]) => box(Math.round(w / 2) + c, h - 2 - r, 1, 1, '#FFFFFF', 1));
    ctx.restore();
  } };
  props.add(ice);
  return ice;
}

// A thin coat of frost creeps up, it blinks, and the frost melts away.
async function frost(g) {
  const me = g.me, p = me.pose, ice = iceProp(me, true);
  const { target } = me, { eyes } = p;
  setShape(me, 'normal');
  try {
    await animate(3000, g, t => { ice.up = t; });
    await wait(1100, g);
    await blink(g, 440);
    await wait(1000, g);
    await animate(3000, g, t => { ice.up = 1 - t; });
    await wait(600, g);
  } finally {
    props.delete(ice);
    me.target = target;
    p.eyes = eyes;
  }
}

async function frozen(g, dir) {
  const me = g.me, s = me.s, p = me.pose;
  const ice = iceProp(me);
  // It freezes in the middle of a step.
  p.legs = 'walkA';
  await animate(900, g, t => {
    ice.up = easeOut(t);
    if (chance(0.3)) fx.emit({ kind: 'square', x: me.x + rand(-10, 10) * s, y: me.y - rand(3, 15) * s, vy: 4 * s, vx: rand(-2, 2) * s, life: 700, size: 0.6, color: pick(ICE), fade: 0.9, wobble: true });
  });
  await wait(700, g);
  await blink(g, 300);
  await wait(600, g);
  p.eyes = 'up'; await wait(500, g); p.eyes = 'center';
  await animate(420, g, t => { ice.crack = Math.floor(t * 4) / 3; });
  await wait(180, g);
  props.delete(ice);
  for (let k = 0; k < 26; k++) fx.emit({ kind: 'square', x: me.x + rand(-9, 9) * s, y: me.y - rand(1, 12) * s, vx: rand(-14, 14) * s, vy: -rand(2, 16) * s, g: 70 * s, life: rand(380, 720), size: rand(0.8, 2), color: pick(ICE), fade: 0.9 });
  p.legs = 'stand';
  await wait(260, g);
}

// ---------- lightning ----------
const HOT = ['#FFFFFF', '#FFF6B0', '#FFD83A', '#6FCBFF', '#3E7BFF'], SOOT = ['#2A2522', '#3B3430', '#57504B'];
async function struck(g, dir) {
  const me = g.me, s = me.s, p = me.pose;
  const over = cloud(me, { x: me.x, y: me.y - high(me) - 17 * s, w: 19, h: 7, grow: 0, flicker: 0.05 });
  await animate(620, g, t => { over.grow = easeOut(t); });
  p.eyes = 'up';
  await wait(420, g);
  const head = () => ({ x: me.x, y: me.y - high(me) });
  bolt(me, () => ({ x: over.x + dir * 2 * s, y: over.y + 3 * s }), head, { colors: HOT, hold: 220 });
  await wait(90, g);
  flash(me, head().x, head().y, 12, 260, HOT);
  scorch(me, me.x, me.y, { wide: 6, life: 1500 });
  // Black as soot, with two eyes.
  let soot = 1;
me.tint = c => (c[0] === '#' && c.length >= 7 ? blendHex(c.slice(0, 7), c.slice(0, 7).toUpperCase() === '#FFFFFF' ? c.slice(0, 7) : SOOT[0], 0.86 * soot) + c.slice(7) : soot > 0.5 ? SOOT[0] : c);
  p.eyes = 'wide';
  const gone = animate(700, g, t => { over.grow = 1 - easeInOut(t); });
  gone.catch(() => {});                                          // awaited below
  await wait(520, g);
  p.eyes = 'center';
  await blink(g, 200); await wait(260, g); await blink(g, 200);
  await gone;
  props.delete(over);
  // A little shake, and it falls off.
  await animate(620, g, t => {
    soot = 1 - t;
    me.bob = Math.round(Math.sin(t * 40)) * 0.5 * s;
    if (chance(0.7)) fx.emit({ kind: 'square', x: me.x + rand(-8, 8) * s, y: me.y - rand(2, 10) * s, vx: rand(-4, 4) * s, vy: rand(-3, 3) * s, g: 40 * s, life: rand(300, 520), size: rand(0.6, 1.1), color: pick(SOOT), fade: 0.9 });
  });
  me.tint = null; me.bob = 0;
  await wait(200, g);
}

// ---------- out in space ----------
async function space(g, dir) {
  const me = g.me, s = me.s, p = me.pose, R = 19;
  const stars = Array.from({ length: 34 }, () => { const a = rand(0, 2 * Math.PI), r = Math.sqrt(rand(0, 1)) * (R - 2); return { c: Math.round(Math.cos(a) * r), r: Math.round(Math.sin(a) * r), ph: rand(0, 6), color: pick(['#FFFFFF', '#FFFFFF', '#CFE4FF', '#FFE9B0', '#FFC9DC']) }; });
  const mid = { x: me.x, y: me.y - 17 * s };
  const sky = { kind: 'space', owner: me, k: 0, draw(now) {
    const ctx = env.ctx, r = Math.round(R * sky.k);
    if (r < 1) return;
    // A round window onto it, in its pixels: dark, with a violet haze, stars, and the Earth below.
    const row = (y, half, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(mid.x - half * s), Math.round(mid.y + y * s), 2 * half * s, s); };
    for (let y = -r; y < r; y++) {
      const half = Math.round(Math.sqrt(r * r - (y + 0.5) * (y + 0.5)));
      row(y, half, '#141634');
      if (half > 2) row(y, half - 1, y < -r * 0.3 ? '#171A3D' : y < r * 0.25 ? '#1D1B47' : '#262052');
    }
    const inside = (c, q) => c * c + q * q < (r - 1) * (r - 1);
    for (const st of stars) if (inside(st.c, st.r)) { ctx.globalAlpha = 0.55 + 0.45 * Math.sin(now / 300 + st.ph); ctx.fillStyle = st.color; ctx.fillRect(Math.round(mid.x + st.c * s), Math.round(mid.y + st.r * s), s, s); }
    ctx.globalAlpha = 1;
    // The Earth: blue, a bit green, white clouds, lit from one side.
    const E = 4, ex = -dir * 10, ey = 9;
    for (let y = -E; y < E; y++) for (let x = -E; x < E; x++) {
      const d = Math.hypot(x + 0.5, y + 0.5);
      if (d > E || !inside(x + ex, y + ey)) continue;
      const land = Math.sin(x * 1.1 + 1) + Math.cos(y * 1.3 + x * 0.4) > 0.75, white = Math.abs(y + 2 - Math.round(x * 0.3)) < 1 && x > -3;
      ctx.fillStyle = blendHex(white ? '#F4FAFF' : land ? '#6FC26B' : '#4C9BEF', '#141634', clamp((x + y) * 0.07 + 0.12, 0, 0.7));
      ctx.fillRect(Math.round(mid.x + (x + ex) * s), Math.round(mid.y + (y + ey) * s), s, s);
    }
  } };
  props.add(sky);
  const lift = 11 * s;
  p.legs = 'spread';
  me.rotAround = 'center';
  await animate(900, g, t => { sky.k = easeOut(t); me.jump = lift * easeInOut(t); });
  // Weightless: slowly over, all the way round.
  let blinked = 0;
  await animate(4600, g, t => {
    me.rot = dir * Math.PI * 2 * easeInOut(t);
    me.jump = lift + Math.sin(t * Math.PI * 4) * 1.5 * s;
    p.stride = t * 9;
    p.legs = 'walk';
    const n = t > 0.3 && t < 0.35 || t > 0.62 && t < 0.67;
    if (n !== blinked) { blinked = n; p.eyes = n ? 'closed' : 'center'; }
  });
  me.rot = 0;
  await animate(700, g, t => { sky.k = 1 - easeInOut(t); me.jump = lift * (1 - t * t); });
  props.delete(sky);
  Object.assign(me, { jump: 0, rotAround: 'feet' });
  p.legs = 'stand';
  fx.puff(me.x, me.y, s);
  await wait(260, g);
}

export const TRIALS = { meteor, frozen, struck, space };

// One of them happens to it as it plods along. (Not the same one twice in a row.)
export async function trial(g, name) {
  const me = g.me, p = me.pose, q = me.anchor, s = me.s;
  if (!q) return;
  // Toward where there's more room.
  const dir = onSurface(me, me.x + 40 * s) - me.x > me.x - onSurface(me, me.x - 40 * s) ? 1 : me.x - onSurface(me, me.x - 40 * s) > 30 * s ? me.face || 1 : 1;
  try {
    await plod(g, dir, 4, 1300);
    await TRIALS[name](g, dir);
    me.shrugged = (me.shrugged || 0) + 1;
    if (chance(0.3)) say(g, 'Still here.', 1300).catch(() => {});
    else count(me);
    await plod(g, dir, 5, 1500);
    await wait(400, g);
  } finally {
    Object.assign(me, { tint: null, jump: 0, bob: 0, rot: 0, rotAround: 'feet' });
    Object.assign(p, { legs: 'stand', eyes: 'center', armR: 'side', stride: 0 });
    setShape(me, 'normal', 'front');
  }
}

export default {
  label: 'Nothing hurts',
  size: 'small',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const big = may(g, 'big');
    if (!big && !may(g, 'medium')) return frost(g);
    me.lastTrial = big ? pick(Object.keys(TRIALS).filter(k => k !== me.lastTrial)) : 'frozen';
    await trial(g, me.lastTrial);
  },
};
