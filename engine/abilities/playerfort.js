// Sleeping in a cushion fort (the player skins), built of its own blocks (playerblocks.js). Two
// cushions stand on edge for walls, and won't: one tips, then the other, until it has a hand on each
// and none left for the roof. So it lets go, throws three cushions into the air, catches the walls
// again just in time, and the roof lands on its head. It sits down, and the roof is where it belongs.
// The lights come on, a blanket, and its feet stick out. It pulls them in, and its head lifts the
// roof off; roof down, feet out. Then it leaves them out. One by one the lights go off, all but, after
// a moment in the dark, the one over its head.
//
// Asleep it's quiet: the blanket breathes, and now and then its feet run a little in a dream, less
// often the longer it sleeps. Woken up it shoots up and has the roof on, down over its eyes.
//
// Where there's no room for a fort (a narrow window, a line of text, someone standing there) it makes
// the smallest one there is: a cushion to hug and one on its head. The fort is its builder's own as
// long as this run of it goes on; cut short, it tumbles down by itself.

import { clockNow } from '../clock.js';
import { env, animate, wait, clamp, lerp, rand, easeInOut, easeOut } from '../core.js';
import { cast, bodyAt, setShape, pulse } from '../companion.js';
import { freeBeside, closestIn } from '../apart.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { FLOOR, restsOnFloor, visibleOn, showsAt } from '../world.js';
import { props } from '../stage.js';
import { linePx } from '../pixels.js';
import { drawingOf } from '../drawings.js';
import { inkAt } from '../ink.js';
import { evilLook } from '../skins.js';
import * as fx from '../particles.js';
import { HIGH, LONG, drawBlock, blockWork, kindOf, ownColor } from './playerblocks.js';
import { walkOver } from './pond.js';
import { designOf } from './weapons.js';

// All in its pixels, from the middle of the fort's floor.
const FAR = 8, NEAR = 6;         // the walls' inner sides: while it builds, and when it's in
const EAVES = 12.5;              // how high the roof lies on them
const HALF = 15.5, TALL = 27;    // the room it takes: to either side while it builds, and upward
const STROLL = 60;               // it goes this far at most to where there's room
const SMALL = 21;                // the smallest one's height
const HOLD = Math.PI / 2;        // an arm held straight out
const HAT = 1310;                // ms it keeps the roof on after waking: until its arms go up (acts.js, sleep)
const DUST = ['#E9E2D8', '#D8CFC2'];
const WARM = '#FFD27A', COLD = '#7E715F', HEM = '#F6EBD6';

const lookOf = me => (me.evil ? evilLook(me.design, me.look) : me.look);

// ---------- room ----------
// Where along its surface there's room for something of its own, as near as possible: `left` and
// `right` of its pixels to either side of it and `tall` high: { ledge, x } (x on screen), or null.
// Off the ends, off the screen, under something low, on text or on top of anyone else (but `mates`)
// there isn't.
export function roomFor(me, left, right, tall, mates = []) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), s = me.s;
  if (!q || (base !== FLOOR && base.kind !== 'edge') || q.sit === false) return null;
  if ((q.room != null && q.room < tall * s) || q.y < tall * s) return null;
  const lo = Math.max(q.x1, 0) + left * s, hi = Math.min(q.x2, env.W) - right * s;
  if (hi < lo) return null;
  const free = freeBeside(me, { but: mates, boxOf, over: -1 })(lo, hi, q.y, s, { l: -left * s, r: right * s, t: q.y - tall * s, b: q.y });
  const good = x => Math.abs(x - me.x) <= STROLL * s
    && (base !== FLOOR || restsOnFloor(x - left * s, x + right * s)) && visibleOn(base, x, q.y, s)
    && [1 - left, 0, right - 1].every(d => showsAt(base, x + d * s, q.y - tall * s + s));
  const x = closestIn(free.flatMap(([a, b]) => [clamp(me.x, a, b), a, b]).filter(good).map(at => [at, at]), me.x);
  return x === null ? null : { ledge: base, x };
}
export const fortSpot = me => roomFor(me, HALF, HALF, TALL);
// The room somebody else takes: a fort of theirs as wide as it is, a sleeper with something round it (a bed, a box) wider
// than itself.
function boxOf(o, x, y, s, rest) {
  const box = bodyAt(o, x, y, s, rest), out = forts.has(o) ? Math.max(0, HALF * s - (box.r - x)) : o.sleeping ? 4 * s : 0;
  return { ...box, l: box.l - out, r: box.r + out };
}
// Someone asleep close by: it looks over whether they've woken up.
const sleeperBy = me => cast.find(o => o !== me && o.sleeping && Math.abs(o.x - me.x) < 60 * me.s && Math.abs(o.y - me.y) < 12 * me.s);

// ---------- the fort ----------
const forts = new WeakMap();
// big: with walls; otherwise only a cushion in front of it and one on its head. It goes where its
// builder is. Its cushions: each has a place of its own, and flies there from `from` first (t: 0..1).
function fortProp(me, big) {
  const fort = { kind: 'cushionfort', owner: null, me, big, gen: me.gen, base: { x: me.x, y: me.y }, gap: FAR,
    roof: null,                      // how high the roof is held just now; null: on its head, or on the walls once it's sitting
    cover: 0, hop: 0, tilt: 0,       // how far it's down over its eyes; a bounce; swaying on its head
    shut: false, lights: [0, 0, 0, 0, 0], blanket: 0, knees: 0, feet: [0, 0], kick: [0, 0], flag: 0, until: Infinity };
  const part = (n, place) => ({ n, place, t: null, from: null, over: 0, turn: 0, tip: 0, rock: -Infinity });
  const walls = big ? [-1, 1].map((d, i) => Object.assign(part(i, w => wallAt(d, w)), { d, wall: true })) : [];
  const roof = (big ? [0, -1, 1] : [0]).map((d, i) => part(2 + i, () => roofAt(d)));
  const pad = big ? null : part(0, () => ({ x: 0, up: HIGH / 2, rot: 0 }));
  Object.assign(fort, { walls, top: roof, pad });
  fort.takes = () => {
    const { x, y } = fort.base, { s } = me, half = (big ? HALF : LONG / 2) * s;
    return { l: x - half, r: x + half, t: y - (big ? TALL : SMALL) * s, b: y };
  };

  // A wall on edge, tipping over its inner lower edge (tip more than 0) or its outer one.
  function wallAt(d, w) {
    const since = clockNow() - w.rock, tip = w.tip + (since < 600 ? 0.13 * Math.exp(-since / 130) * Math.sin(since / 42) : 0);
    const turn = d * tip, side = tip >= 0 ? 1 : -1, foot = d * (fort.gap + (tip >= 0 ? 0 : HIGH)), sin = Math.sin(turn), cos = Math.cos(turn);
    return { x: foot + side * d * (HIGH / 2) * cos - (LONG / 2) * sin, up: side * d * (HIGH / 2) * sin + (LONG / 2) * cos, rot: Math.PI / 2 - turn };
  }
  // How high the roof's lower edge is, over its feet.
  const head = () => me.shape.bh + me.shape.leg + (me.jump - me.bob) / me.s;
  fort.rests = () => fort.roof ?? Math.max(fort.shut && big ? EAVES : 0, head() - 0.5 - fort.cover);
  // Its roof: one cushion in the middle, one leaning on either side of it.
  function roofAt(d) {
    const x = d * 8.2, y = d ? 0.1 : HIGH / 2, sin = Math.sin(fort.tilt), cos = Math.cos(fort.tilt);
    return { x: x * cos + y * sin, up: fort.rests() + fort.hop - x * sin + y * cos, rot: d * 0.42 + fort.tilt };
  }
  const placeOf = c => {
    const to = c.place(c);
    if (c.t >= 1) return to;
    const t = c.t, f = c.from;
    return { x: lerp(f.x, to.x, t), up: lerp(f.up, to.up, t) + 4 * c.over * t * (1 - t), rot: to.rot + c.turn * (1 - t), size: lerp(0.6, 1, clamp(t * 3, 0, 1)) };
  };
  const cushions = () => [...walls, ...roof, pad].filter(c => c && c.t !== null);
  const slab = (c, mood) => { const q = placeOf(c); drawBlock(me, fort.base.x + q.x * me.s, fort.base.y - (q.up - HIGH / 2) * me.s, { rot: q.rot, size: q.size, n: c.n, kind: c.kind, mood }); };

  // Its cushions come loose: all of them, or some (each: { vx, vy, spin }).
  fort.loosen = (some, how = () => ({})) => {
    const base = { ...fort.base }, work = blockWork(me, () => base);
    for (const c of some) {
      if (c.t === null) continue;
      const q = placeOf(c), b = work.put(q.x, q.up + HIGH / 2);
      work.loosen(b, how(c, q));
      Object.assign(b, { rot: q.rot, n: c.n, kind: c.kind });
      c.t = null;
    }
    work.letGo();
  };
  fort.falls = () => {
    fort.loosen(cushions(), (c, q) => ({ vx: q.x * 1.6 + rand(-5, 5), vy: -rand(0, 12), spin: rand(-2.5, 2.5) }));
    if (fort.blanket > 0.2 && big) scraps(me, fort.base);
    props.delete(fort);
    if (forts.get(me) === fort) forts.delete(me);
  };

  // Its place, every frame; and whether it's still its builder's.
  fort.draw = now => {
    if (me.gen !== fort.gen || now > fort.until) { fort.falls(); return; }
    fort.base = { x: Math.round(me.x), y: Math.round(me.y) };
    if (fort.dream) dreaming(fort, now);
    if (fort.shut && big) inside(fort);
  };
  fort.drawFront = now => {
    if (!props.has(fort)) return;
    const alpha = env.ctx.globalAlpha = me.alpha;
    if (alpha <= 0) return;
    if (big && fort.shut) dusk(fort);
    if (big) blanketOver(fort, now);
    for (const c of walls) if (c.t !== null) slab(c);
    if (pad?.t != null) { slab(pad); if (pad.t >= 1) hands(fort); }
    // (The middle one goes over the ones leaning on it.)
    if (roof[0].t !== null && fort.flag > 0) pennant(fort, roofAt(0), now);
    for (const c of [...roof].reverse()) if (c.t !== null) slab(c);
    if (big) lightsOn(fort);
    if (big || fort.shut) feetOut(fort);
  };
  props.add(fort);
  forts.set(me, fort);
  return fort;
}

// ---------- what's in it, and on it ----------
const painter = fort => {
  const s = fort.me.s, { x, y } = fort.base, ctx = env.ctx;
  // A rectangle: its left edge, its lower edge, width, height.
  return (color, l, low, w, h) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x + l * s), Math.round(y - (low + h) * s), Math.round(w * s), Math.round(h * s)); };
};
// How light it is in there: the one in the middle alone does more than its share.
const glow = fort => Math.max(fort.lights.reduce((a, b) => a + b, 0) / fort.lights.length, 0.5 * fort.lights[2]);

// Its inside, behind it: night, or lit up warm.
function inside(fort) {
  const paint = painter(fort), g = fort.gap, up = fort.rests(), on = glow(fort);
  paint('#2A2140', -g - 1, 0, 2 * g + 2, up - 1);
  if (on > 0) {
    const ctx = env.ctx, before = ctx.globalAlpha;
    ctx.globalAlpha = before * on;
    paint('#C9803C', -g - 1, 0, 2 * g + 2, up - 1); paint('#FFC468', -g + 0.5, 0, 2 * g - 1, up - 1);
    ctx.globalAlpha = before;
  }
}
// The dark over its face.
function dusk(fort) {
  const dark = 0.44 * (1 - glow(fort)), g = fort.gap;
  if (dark > 0.01) painter(fort)(`rgba(30, 20, 62, ${dark})`, -g, 0, 2 * g, fort.rests());
}
// Asleep, how much higher the blanket is just now.
export const breathing = (me, now) => Math.round((1 + Math.sin(now / 950)) * me.s * 0.5) / me.s;
// Its patchwork blanket from l to r, `high` up to its hem, painted with paint(color, left, low, w, h).
export function patchwork(me, paint, l, r, high) {
  const n = Math.max(2, Math.round((r - l) / 3)), w = (r - l) / n;
  for (const part of ['main', 'bright']) paint(ownColor(me, part), l, 0, r - l, high);   // (all in one color, the bright one is only a veil over it)
  for (let c = 0; c < n; c++) for (let k = 0; k * 2.7 < high; k++) if ((c + k) % 2) paint('rgba(255, 255, 255, 0.26)', l + c * w, k * 2.7, w, Math.min(2.7, high - k * 2.7));
  paint(HEM, l, high - 0.2, r - l, 1.6);
  paint('rgba(60, 30, 20, 0.16)', l, high - 0.7, r - l, 0.6);
}
// Up to its chin, and higher over its knees.
function blanketOver(fort, now) {
  if (fort.blanket <= 0) return;
  const me = fort.me, paint = painter(fort), g = fort.gap;
  const high = fort.blanket * (5.4 + 3 * fort.knees) + (me.sleeping ? breathing(me, now) : 0);
  patchwork(me, paint, -g, g, high);
  const dark = 0.26 * (1 - glow(fort));
  if (fort.shut && dark > 0.01) paint(`rgba(30, 20, 62, ${dark})`, -g, 0, 2 * g, high + 1.4);
}
// Five little lights on a string along the roof's lower edge.
const BULBS = [[-10.6, -4.9], [-6.4, -3], [0, -0.3], [6.4, -3], [10.6, -4.9]];
function lightsOn(fort) {
  if (fort.top.some(c => c.t === null || c.t < 1)) return;
  const s = fort.me.s, ctx = env.ctx, before = ctx.globalAlpha, high = fort.rests() + fort.hop, sin = Math.sin(fort.tilt), cos = Math.cos(fort.tilt);
  const at = BULBS.map(([x, y]) => [fort.base.x + (x * cos + y * sin) * s, fort.base.y - (high - x * sin + y * cos) * s]);
  const u = Math.max(1, Math.round(0.4 * s)), cells = at.map(q => q.map(v => Math.round(v / u)));
  ctx.fillStyle = '#4A3A33';
  for (let i = 1; i < cells.length; i++) for (const [c, r] of linePx(...cells[i - 1], ...cells[i])) ctx.fillRect(c * u, r * u, u, u);
  at.forEach(([x, y], i) => {
    const on = fort.lights[i], r = (on > 0 ? 0.8 : 0.55) * s;
    if (on > 0) {
      ctx.fillStyle = WARM;
      for (const [k, a] of [[3.4, 0.16], [2.1, 0.26]]) { ctx.globalAlpha = before * on * a; ctx.beginPath(); ctx.ellipse(x, y + r, k * s, k * s, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = before;
    }
    ctx.fillStyle = on > 0.5 ? '#FFF3C4' : COLD;
    ctx.fillRect(Math.round(x - r), Math.round(y), Math.round(2 * r), Math.round(2 * r));
  });
}
// A pennant on top, in its brightest color.
function pennant(fort, top, now) {
  const me = fort.me, s = me.s, ctx = env.ctx, f = fort.flag, q = { x: fort.base.x + top.x * s, y: fort.base.y - (top.up + HIGH / 2 - 0.5) * s };
  ctx.save();
  ctx.translate(Math.round(q.x), Math.round(q.y)); ctx.rotate(fort.tilt * 1.6);
  const box = (color, x, up, w, h) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x * s), -Math.round((up + h) * s), Math.round(w * s), Math.round(h * s)); };
  box('#8A5A33', -0.5, 0, 1, 6 * f);
  if (f > 0.6) {
    const tip = 3.5 + (me.sleeping ? 0 : 0.5 * Math.round(Math.sin(now / 160)));
    for (const part of ['main', 'bright']) { const color = ownColor(me, part); box(color, 0.5, 3, 2, 3); box(color, 2.5, tip, 1.5, 2); } box('rgba(0, 0, 0, 0.16)', 0.5, 3, 2, 0.8);
  }
  ctx.restore();
}
// The color at the end of an arm or a leg: of a square in the last row of its drawing (with that key: ink.js), or of
// `tag` where it has none.
function endColor(me, key, col, tag) {
  const look = lookOf(me), { body } = look.design || me.design, rows = drawingOf(body, key), ch = rows?.at(-1)[col];
  return look.color(ch ? '@' + ch : tag, 0, 0, clockNow(), ch && inkAt(body, key, col, rows.length - 1));
}
// Its feet from below: soles in its shoes' own color.
function feetOut(fort) {
  const me = fort.me, s = me.s, legs = designOf(me).body.legs || {}, ctx = env.ctx, each = Array.isArray(legs.art?.[0]), apart = fort.big ? 2.9 : 4.1;
  [-1, 1].forEach((d, i) => {
    const out = fort.feet[i];
    if (out <= 0.08) return;
    const color = endColor(me, each ? `leg.${i}` : 'leg', 1, legs.foot ? '@feet' : '@legs');
    ctx.save();
    const turn = d * (fort.big ? 0.2 : 0.3) + fort.kick[i], size = out * s * (fort.big ? 1 : 0.86);
    ctx.translate(fort.base.x + d * apart * s, fort.base.y - 2 * Math.abs(Math.sin(turn)) * s); ctx.rotate(turn); ctx.scale(size, size);
    const box = (c, x, up, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, -up - h, w, h); };
    box(color, -2, 0, 4, 4.6); box(color, -1.5, 4.6, 3, 0.5);
    box('rgba(255, 255, 255, 0.3)', -1.5, 4.1, 3, 1); box('rgba(255, 255, 255, 0.16)', -2, 0, 0.7, 4.6);
    box('rgba(0, 0, 0, 0.3)', -1.2, 0.8, 2.4, 1); box('rgba(0, 0, 0, 0.3)', -1.2, 2.6, 2.4, 0.9);
    ctx.restore();
  });
}
// Its hands on the cushion it hugs.
function hands(fort) {
  const me = fort.me, { arms } = designOf(me).body, paint = painter(fort);
  if (arms?.style !== 'block') return;
  ['arm', arms.artR ? 'armR' : 'arm'].forEach((key, i) => {
    const color = endColor(me, key, 0, '@hands'), x = i ? 2 : -4;
    paint(color, x, HIGH - 2.4, 2, 2.6); paint('rgba(0, 0, 0, 0.16)', x, HIGH - 2.4, 2, 0.6);
  });
}
function scraps(me, { x, y }) {
  const s = me.s;
  for (let k = 0; k < 8; k++) fx.emit({ kind: 'square', x: x + rand(-6, 6) * s, y: y - rand(1, 6) * s, vx: rand(-9, 9) * s, vy: -rand(3, 10) * s, g: 24 * s, life: rand(320, 620), size: rand(0.8, 1.4), color: k % 3 ? ownColor(me, 'bright', k) : HEM, fade: 1 });
}
const dust = (fort, x, n = 4) => { const { me, base } = fort, s = me.s; for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: base.x + (x + rand(-3, 3)) * s, y: base.y, vx: (Math.sign(x) * 5 + rand(-6, 6)) * s, vy: -rand(1, 6) * s, g: 20 * s, life: rand(200, 340), size: rand(0.5, 0.9), color: DUST[k % 2], shrink: true, fade: 0.9 }); };

// ---------- building it ----------
// Something that goes on beside the rest and is awaited later: cut short in between, it ends quietly.
const meanwhile = job => { job.catch(() => {}); return job; };
// A cushion flies to its place from { x, up }.
async function toss(g, c, from, { ms = 250, over = 6, turn = 3 } = {}) {
  Object.assign(c, { from, over, turn, t: 0, kind: kindOf(g.me) });
  await animate(ms, g, t => { c.t = t; });
}
const look = (me, d) => { me.pose.eyes = d < 0 ? 'left' : d > 0 ? 'right' : 'center'; };
const armOf = d => (d < 0 ? 'armL' : 'armR');
// Down onto the ground, its legs under it, or up again.
export const sitDown = (me, low = true) => { me.target = { ...me.shapes.normal, ...(low ? { leg: 0 } : {}), view: 'front', face: me.face }; if (low) me.pose.legs = 'none'; else me.pose.legs = 'stand'; };
// The roof drops the last bit and gives.
async function lands(g, fort, from = 1.5, ms = 200) { await animate(ms, g, t => { fort.hop = from * (1 - t) * Math.abs(Math.cos(t * Math.PI * 1.5)); }); fort.hop = 0; }

async function walls(g, fort) {
  const me = g.me, p = me.pose, [left, right] = fort.walls;
  for (const c of fort.walls) {
    look(me, c.d); p[armOf(c.d)] = 2.4;
    await wait(70, g);
    const done = meanwhile(toss(g, c, { x: c.d * 6, up: 13 }, { ms: 240, over: 4, turn: -c.d * 2.6 }));
    await animate(120, g, t => { p[armOf(c.d)] = lerp(2.4, 0.3, easeOut(t)); });
    await done;
    c.rock = clockNow(); dust(fort, c.d * 11);
    p[armOf(c.d)] = 'side';
    await wait(40, g);
  }
  look(me, 0);
  await wait(180, g);
  // One tips over. It sees it late, and has a hand on it. So does the other one.
  for (const [c, ms] of [[left, 430], [right, 330]]) {
    await animate(ms, g, t => { c.tip = 0.34 * t * t; if (t > 0.6) look(me, c.d); });
    await animate(100, g, t => { p[armOf(c.d)] = lerp(0.4, HOLD, easeOut(t)); if (t > 0.4) c.tip = 0.34 * (1 - (t - 0.4) / 0.6); });
    c.tip = 0; c.rock = clockNow();
    await wait(90, g);
  }
  // Now what? No hands.
  await animate(540, g, t => {
    look(me, t < 0.45 ? 0 : t < 0.62 ? -1 : t < 0.8 ? 1 : 0);
    const shake = Math.sin(t * 42) * 0.05;
    p.armL = HOLD + shake; p.armR = HOLD - shake; left.tip = Math.max(0, shake); right.tip = Math.max(0, -shake);
  });
}
async function roofOn(g, fort) {
  const me = g.me, p = me.pose, [left, right] = fort.walls, [mid, ...sides] = fort.top;
  pulse(me, 'squash');
  await wait(110, g);
  // Let go, up with the roof, and hands back on the walls.
  fort.roof = me.shapes.normal.bh + me.shapes.normal.leg - 0.5;
  setShape(me, 'stretch');
  const ups = [[mid, { x: 0, up: 17 }, { ms: 640, over: 17, turn: 6.28 }], [sides[0], { x: -7, up: 14 }, { ms: 740, over: 20, turn: -6.28 }],
    [sides[1], { x: 7, up: 14 }, { ms: 830, over: 21, turn: 6.28 }]].map(([c, from, how]) => meanwhile(toss(g, c, from, how)));
  await animate(330, g, t => {
    p.armL = p.armR = t < 0.5 ? lerp(HOLD, 3, easeOut(t * 2)) : lerp(3, 1.9, t * 2 - 1);
    left.tip = 0.36 * t * t; right.tip = 0.36 * t * t * 0.9;
  });
  await animate(110, g, t => { p.armL = p.armR = lerp(1.9, HOLD, easeOut(t)); left.tip = 0.36 * (1 - t); right.tip = 0.32 * (1 - t); });
  left.tip = right.tip = 0; left.rock = right.rock = clockNow();
  setShape(me, 'normal');
  for (const up of ups) { await up; pulse(me, 'squash'); }
  fort.roof = null;
  await lands(g, fort, 0.8, 120);
  await animate(130, g, t => { fort.flag = easeOut(t); });
  fx.star(fort.base.x + 3 * me.s, fort.base.y - 28 * me.s, 380);
  // There. It has a house on its head.
  await wait(380, g);
}
async function moveIn(g, fort) {
  const me = g.me, p = me.pose;
  sitDown(me);
  await animate(170, g, t => { fort.gap = lerp(FAR, NEAR, t); p.armL = p.armR = lerp(HOLD, 0.2, t); });
  Object.assign(p, { armL: 'none', armR: 'none' });
  fort.shut = true;
  dust(fort, -12, 5); dust(fort, 12, 5);
  for (const c of fort.walls) c.rock = clockNow();
  await lands(g, fort);
  const by = sleeperBy(me);
  if (by) { look(me, by.x - me.x); await wait(520, g); look(me, 0); }   // Shh.
  await wait(100, g);
  for (let i = 0; i < 5; i++) { fort.lights[i] = 1; await wait(50, g); }
  await animate(240, g, t => { fort.blanket = easeOut(t); });
  for (const i of [0, 1]) await footOut(g, fort, i);
}
const footOut = (g, fort, i, ms = 120) => animate(ms, g, t => { fort.feet[i] = t < 1 ? easeOut(t) * 1.18 : 1; });
// Too short: feet in, roof off; roof on, feet out.
async function tooShort(g, fort) {
  const me = g.me, bend = k => { fort.knees = k; me.jump = 3 * k * me.s; };
  await animate(340, g, t => { fort.kick[0] = 0.24 * Math.sin(t * 19); fort.kick[1] = 0.24 * Math.sin(t * 19 + 1); });   // Brr.
  fort.kick = [0, 0];
  for (const [ms, stay] of [[190, 390], [140, 180]]) {
    await animate(ms, g, t => { fort.feet = [1 - t, 1 - t]; bend(easeInOut(t)); });
    fort.feet = [0, 0];
    await animate(stay, g, t => { fort.tilt = 0.05 * Math.sin(t * 24) * (1 - t); if (stay > 300) look(me, t < 0.25 ? 0 : t < 0.55 ? -1 : t < 0.85 ? 1 : 0); });
    fort.tilt = 0;
    await animate(80, g, t => bend(1 - t));
    const both = meanwhile(Promise.all([footOut(g, fort, 0, 110), footOut(g, fort, 1, 110)]));
    dust(fort, -12, 2); dust(fort, 12, 2);
    await lands(g, fort, 1.2, 170);
    await both;
    await wait(stay > 300 ? 200 : 270, g);
  }
}
async function lightsOut(g, fort) {
  const me = g.me;
  me.pose.eyes = 'closed';
  for (let i = 0; i < 5; i++) { await wait(i === 4 ? 200 : 60, g); fort.lights[i] = 0; }
  // Very dark, that. One stays on after all.
  await wait(170, g);
  for (const d of [-1, 1, 0]) { look(me, d); await wait(140, g); }
  fort.lights[2] = 1;
  await wait(200, g);
  me.pose.eyes = 'closed';
  await animate(200, g, t => { fort.lights[2] = 1 - 0.25 * t; });
}

// The smallest fort there is: down behind a cushion, another on its head, and that over its brow.
async function nook(g, fort, roofed) {
  const me = g.me, p = me.pose;
  p.armL = p.armR = 2.4;
  await wait(110, g);
  const pad = meanwhile(toss(g, fort.pad, { x: 0, up: 19 }, { ms: 260, over: 2, turn: 3.14 }));
  await animate(150, g, t => { p.armL = p.armR = lerp(2.4, 0.4, easeOut(t)); });
  await pad;
  dust(fort, -5, 3); dust(fort, 5, 3);
  await wait(120, g);
  sitDown(me);
  await wait(150, g);
  Object.assign(p, { armL: 'none', armR: 'none' });
  fort.shut = true;
  await animate(160, g, t => { fort.blanket = t; });
  for (const i of [0, 1]) await footOut(g, fort, i);
  await wait(260, g);
  if (roofed) {
    look(me, 0);
    await toss(g, fort.top[0], { x: 8, up: 9 }, { ms: 430, over: 9, turn: -6.28 });
    pulse(me, 'squash'); sitDown(me);
    await lands(g, fort, 1, 160);
    await animate(120, g, t => { fort.flag = easeOut(t); });
    await wait(420, g);
    p.eyes = 'closed';
    await animate(420, g, t => { fort.cover = 2.6 * easeInOut(t); });
  } else p.eyes = 'closed';
  await wait(200, g);
}

// ---------- asleep ----------
// Its feet run, a little.
function dreaming(fort, now) {
  const { t0, ms, soft } = fort.dream, t = (now - t0) / ms;
  if (t >= 1) { fort.dream = null; fort.kick = [0, 0]; return; }
  const much = Math.sin(t * Math.PI) * (soft ? 0.16 : 0.32), step = (now - t0) / (soft ? 90 : 52);
  fort.kick = [much * Math.sin(step), much * Math.sin(step + (soft ? 0 : Math.PI))];
}
function sleeping(me, now) {
  const fort = forts.get(me);
  me.pose.breath = false;            // (the blanket breathes)
  if (!fort) return;
  if (!fort.asleep) { fort.asleep = now; fort.next = now + rand(2500, 6000); }
  if (now < fort.next) return;
  fort.dream = { t0: now, ms: rand(700, 1300), soft: Math.random() < 0.4 };
  fort.next = now + rand(8000, 18000) * Math.min(4, 1 + (now - fort.asleep) / 90000);
}

// ---------- up again ----------
async function wakeUp(g) {
  const me = g.me, p = me.pose, fort = forts.get(me);
  forts.delete(me);
  if (!fort || !props.has(fort)) { Object.assign(p, { armL: 'side', armR: 'side' }); sitDown(me, false); return; }
  fort.dream = null; fort.kick = [0, 0];
  p.eyes = 'center';
  await wait(210, g);
  // Up, straight through it: the walls fly off, and the roof comes along.
  const roofed = fort.top[0].t !== null, jump = 8 * me.s;
  fort.loosen([...fort.walls, fort.pad].filter(Boolean), c => ({ vx: c.wall ? c.d * 26 : 0, vy: -24, spin: c.wall ? c.d * 3 : 2 }));
  if (fort.big) scraps(me, fort.base);
  Object.assign(fort, { shut: false, blanket: 0, knees: 0, feet: [0, 0], cover: 0, lights: fort.lights.map(() => (roofed ? 1 : 0)) });
  sitDown(me, false); setShape(me, 'stretch');
  p.armL = p.armR = 2.7;
  await animate(400, g, t => { me.jump = 4 * jump * t * (1 - t); fort.hop = 2.5 * Math.sin(t * Math.PI); p.legs = t > 0.1 && t < 0.9 ? 'spread' : 'stand'; });
  me.jump = 0; fort.hop = 0; p.legs = 'stand';
  setShape(me, 'normal'); pulse(me, 'squash');
  if (!roofed) { Object.assign(p, { armL: 'side', armR: 'side' }); props.delete(fort); return; }
  // Dark again? It feels around, both arms going, and finds the roof.
  await animate(110, g, t => { fort.cover = 5 * t; p.armL = p.armR = lerp(2.7, 1.3, t); });
  await animate(740, g, t => {
    p.armL = 1.3 + 0.75 * Math.sin(t * 21); p.armR = 1.3 + 0.75 * Math.sin(t * 21 + 1.6);
    fort.tilt = 0.09 * Math.sin(t * 13);
    fort.lights = fort.lights.map((_, i) => (Math.sin(t * 30 + i * 2.1) > -0.5 ? 1 : 0));
  });
  fort.lights = fort.lights.map(() => 1);
  await animate(120, g, t => { p.armL = p.armR = lerp(1.6, 2.75, t); fort.tilt *= 1 - t; });
  await wait(110, g);
  await animate(170, g, t => { fort.cover = 5 * (1 - easeOut(t)); });
  fort.tilt = 0;
  for (const [ms, eyes] of [[260, 'center'], [90, 'closed'], [120, 'center'], [90, 'closed']]) { p.eyes = eyes; await wait(ms, g); }
  p.eyes = 'center';
  Object.assign(p, { armL: 'side', armR: 'side' });
  await wait(420, g);
  fort.until = clockNow() + HAT;     // (its arms go up for a stretch, and off it goes)
}

export default {
  label: 'Pillow fort',
  sleep: {
    zeds: me => { const fort = forts.get(me); return fort?.big ? { x: me.x + 12 * me.s, y: me.y - 18 * me.s } : { x: me.x + 6 * me.s, y: me.y - 15 * me.s }; },
    async fallAsleep(g) {
      const me = g.me;
      forts.delete(me);
      if (!me.anchor) return;
      standHere(me);
      setShape(me, 'normal', 'front');
      await wait(200, g);
      const spot = fortSpot(me), here = !spot || Math.abs(spot.x - me.x) <= 1, big = !!spot && (here || await walkOver(g, spot.ledge, spot.x));
      if (!me.anchor) return;
      if (!here) { setShape(me, 'normal', 'front'); await wait(200, g); }
      const fort = fortProp(me, big);
      if (big) { await walls(g, fort); await roofOn(g, fort); await moveIn(g, fort); await tooShort(g, fort); await lightsOut(g, fort); return; }
      const room = me.anchor ? baseOf(me.anchor).geom()?.room : null;
      await nook(g, fort, (room == null || room >= SMALL * me.s) && me.y >= SMALL * me.s);
    },
    sleeping,
    wakeUp,
  },
};
