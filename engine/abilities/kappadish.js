// The dish of water on the kappa's head, for his moves (bowback, dishwalk, politewave, cucumberboat, cucumberlove,
// dishsoak): how full it is and how the water in it slops, how it runs out when he bows and is filled again, how
// he goes limp without it, and his cucumbers. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, easeInOut } from '../core.js';
import { pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { redyed, pose, onFours } from './bluedye.js';
import { stream, splash, drops, ripple } from './water.js';
import { drawTurned } from './weapons.js';

// The water in his design is the letter w, and its surface the letters 1 to 7, from his left to his right.
// dish.full: 1 brimful, 0 empty; dish.tilt: -1..1, up at one end and down at the other. end() gives him back.
export function dish(me, full = 1) {
  const o = { full, tilt: 0 };
  o.end = redyed(me, letter => {
    if (letter === 'w') return o.full > 0.05 ? 'w' : 'o';
    const i = '1234567'.indexOf(letter);
    if (i < 0) return letter;
    return o.full > 0.3 && o.full * 2 - 1 + o.tilt * (i - 3) / 3 >= 0 ? letter : null;
  });
  return o;
}
// His water's colors, lightest first, as water.js has them.
export function waterOf(me) {
  const now = clockNow(), own = me.look.dyeOver?.own || me.look, c = k => own.color('@' + k, 0, 0, now);
  return ['#F4FCFF', c('1'), c('1'), c('w'), c('w')];
}

// A cell of his side view on screen, turned with his head and with all of him.
function headCell(me, c, r) {
  const { neck } = me.design.body.side, { bw, bh, leg } = me.shapes.side, [pc, pr] = neck.pivot;
  const a = (me.pose.nod || 0) * neck.turn * Math.PI / 180, b = me.rot, s = me.s;
  const hx = c - pc, hy = r - pr;
  const x = (hx * Math.cos(a) - hy * Math.sin(a) + pc - (bw - 1) / 2) * me.face, y = hx * Math.sin(a) + hy * Math.cos(a) + pr - bh - leg;
  return { x: me.x + (x * Math.cos(b) - y * Math.sin(b)) * s, y: me.y - me.jump + (x * Math.sin(b) + y * Math.cos(b)) * s };
}
export const rimOf = me => headCell(me, 13, 1);
// The middle of the dish on screen, seen from the front or from the side, standing or lying there.
export function dishAt(me) {
  if (me.view === 'side') return headCell(me, 8, 0);
  return { x: me.x, y: me.y - me.jump + me.bob - (me.shape.bh + me.shape.leg) * me.s };
}

// He bows, side-on, deep and slow, and the water runs out over the rim in front of him, down to `at` (a point
// on screen; else the ground at his feet). He comes up again with an empty dish.
export async function bowOut(g, o, { at = null, ms = 620, hold = 620 } = {}) {
  const me = g.me, p = me.pose, s = me.s, dir = me.face, water = waterOf(me);
  me.rotAround = 'feet';
  let run = null;
  const down = t => { p.nod = t * 0.9; me.rot = dir * 0.2 * t; };
  try {
    p.eyes = 'closed';
    await animate(ms, g, t => { const k = easeInOut(t); down(k); o.tilt = k; o.full = 1 - 0.35 * k; });
    const end = at || { x: rimOf(me).x + dir * 5 * s, y: me.y };
    run = stream(me, t => {
      const q = rimOf(me), up = at ? 9 * s : 3 * s;
      return { x: lerp(q.x, end.x, at ? t : 1 - (1 - t) ** 2), y: lerp(q.y, end.y, at ? t : t * t) - 4 * up * t * (1 - t) * (at ? 1 : 0.35) };
    }, water, { w: at ? 3 : 2, front: true });
    let next = 0;
    await animate(hold, g, t => {
      run.to = Math.min(1, t / 0.4); run.from = Math.max(0, (t - 0.6) / 0.4);
      o.full = lerp(0.65, 0, Math.min(1, t * 1.3));
      if (t > 0.35 && clockNow() > next) { next = clockNow() + 70; drops(me, end.x, end.y - s, water, { n: 3, speed: 15 }); }
    });
    o.full = 0; o.tilt = 0;
    ripple(me, end.x, end.y, water, at ? 13 : 9);
    if (at) splash(me, end.x, end.y, water, 1);
    await animate(ms * 0.7, g, t => down(1 - easeInOut(t)));
  } finally { if (run) props.delete(run); p.nod = 0; me.rot = 0; }
}

// Without his water he has no strength at all: he sinks into a heap where he is.
export async function goLimp(g) {
  const me = g.me, p = me.pose, s = me.s;
  onFours(me); p.eyes = 'wide';
  await wait(420, g);
  me.rotAround = 'feet';
  await animate(480, g, t => { me.rot = 0.09 * Math.sin(t * Math.PI * 4) * (1 - t * 0.4); });
  me.rot = 0;
  pose(me, 'flop'); pulse(me, 'squash');
  fx.puff(me.x - 5 * s, me.y - s, s); fx.puff(me.x + 5 * s, me.y - s, s);
}
export function getUp(me) {
  onFours(me); me.pose.eyes = 'center'; pulse(me, 'squash');
  fx.star(me.x + 8 * me.s, me.y - 18 * me.s, 460);
}

// A bamboo ladle, its cup at (0, 0) and its handle out to the right.
const LADLE = sprite(['bBBBd.......', 'bBBBdhhhhhhh', 'bBBBd.......', '.ddd........'].join('\n'), { b: '#E8CD8A', B: '#C9A65A', d: '#8F6E35', h: '#B08B48' }, -2, -2);
// A small rain cloud, its middle at (0, 0).
const CLOUD = sprite(['....www......', '..wwwwwwww...', '.wwwwwwwwwww.', 'wwwggwwwggwww', '.gggggggggggg'].join('\n'), { w: '#D5DEEA', g: '#A9B7CB' }, -6, -4);

// His dish is filled again: from a ladle somebody holds over it, on `side` of him, or else from a small rain
// cloud that happens to come by. keep: the cloud stays (for the next time), and is returned.
export async function refill(g, o, { side = 1, ladle = true, cloud = null, keep = false } = {}) {
  const me = g.me, s = me.s, water = waterOf(me), up = () => (ladle ? { x: me.x, y: dishAt(me).y - 7 * s } : { x: me.x, y: me.y - 30 * s });
  const px = ladle ? (side > 0 ? LADLE : LADLE.map(([c, r, k]) => [-c, r, k])) : CLOUD;
  const it = cloud || { kind: ladle ? 'ladle' : 'raincloud', owner: me, off: 1, alpha: 0, rot: 0, drawFront(now) {
    const q = up();
    drawTurned(px, q.x + side * it.off * 20 * s, q.y - Math.abs(it.off) * 5 * s, s, it.rot, null, now);
  } };
  let run = null, done = false;
  try {
    if (!cloud) {
      props.add(it);
      await animate(ladle ? 520 : 1000, g, t => { it.off = 1 - easeInOut(t); it.alpha = Math.min(1, t * 3); });
    }
    if (ladle) await animate(240, g, t => { it.rot = -side * 0.9 * t; });
    const w = ladle ? 1 : 3;
    run = stream(me, t => { const q = up(), d = dishAt(me); return { x: q.x - (ladle ? side * 2 * s : 0), y: lerp(q.y + s, d.y + s, t) }; }, water, { w, front: true });
    let next = 0;
    await animate(900, g, t => {
      run.to = Math.min(1, t * 5); run.from = Math.max(0, (t - 0.85) / 0.15);
      o.full = clamp(t * 1.15, 0, 1); o.tilt = 0.5 * Math.sin(t * 22) * (1 - t);
      if (clockNow() > next) { next = clockNow() + 110; const d = dishAt(me); drops(me, d.x, d.y, water, { n: 2, speed: 9, up: 0.9, life: 380, size: [0.4, 0.7] }); }
    });
    o.full = 1; o.tilt = 0;
    props.delete(run); run = null;
    if (ladle) await animate(160, g, t => { it.rot = -side * 0.9 * (1 - t); });
    done = true;
    if (keep) return it;
    drift(it, ladle ? 1 : -1);
    return null;
  } finally { if (run) props.delete(run); if (!done) props.delete(it); }
}
// The ladle or the cloud goes off again by itself.
export function drift(it, way = -1) {
  const t0 = clockNow(), draw = it.drawFront;
  it.until = t0 + 700;
  it.drawFront = now => {
    const t = (now - t0) / 700;
    if (t >= 1) { props.delete(it); return; }
    it.off = way * t * t; it.alpha = 1 - t;
    draw(now);
  };
}

// ---------- cucumbers ----------
const GREEN = { G: '#3F8F3F', g: '#2C6E33', h: '#7CC05A', e: '#D6EFA6', y: '#F3D24B' };
const CUKE = ['..hhhGhhhhGhh..', '.hGGGGGgGGGGGg.', 'yGGgGGGGGgGGGGg', '.gGGGgGGGGGgGg.', '..ggggggggggg..'];
// A cucumber lying across, its middle at (0, 0): the columns from `from` on are still there, and where he has
// bitten into it, it's light inside.
export function cucumberPx(from = 0, to = CUKE[0].length) {
  const px = [], n = CUKE[0].length;
  CUKE.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.' && c >= from && c < to) px.push([c - (n >> 1), r - 2, GREEN[(from > 0 && c === from) || (to < n && c === to - 1) ? 'e' : ch]]); }));
  return px;
}
export const CUKE_LONG = CUKE[0].length;
export function crumbs(me, x, y, n = 4) {
  const s = me.s;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x, y, vx: rand(-10, 10) * s, vy: -rand(4, 13) * s, g: 60 * s, life: rand(300, 520), size: rand(0.5, 0.9), color: [GREEN.G, GREEN.e, GREEN.h][i % 3], fade: 1 });
}
const SLICE = ['.GGG.', 'GeeeG', 'GeyeG', 'GeeeG', '.GGG.'];
// Two slices of cucumber on his eyes, seen from the front; off[0] and off[1] move one of them ({ c, r } of his pixels), or null
// takes it away.
export function slicesProp(me) {
  const o = { kind: 'cucumberslices', owner: me, off: [{ c: 0, r: 0 }, { c: 0, r: 0 }], drawFront(now) {
    if (me.view !== 'front' || me.alpha <= 0) return;
    const s = me.s, top = me.y - me.jump + me.bob - (me.shape.bh + me.shape.leg) * s;
    [-3.5, 3.5].forEach((c, i) => {
      const q = o.off[i]; if (!q) return;
      SLICE.forEach((row, r) => [...row].forEach((ch, k) => {
        if (ch === '.') return;
        env.ctx.fillStyle = ch === 'y' ? '#B9DB7C' : GREEN[ch];
        env.ctx.fillRect(Math.round(me.x + (c + q.c + k - 2.5) * s), Math.round(top + (6 + q.r + r) * s), s, s);
      }));
    });
  } };
  props.add(o);
  return o;
}
