// What Robin Hood's moves share: his way with the bow, arrows that stay where they land, a purse, a rope between two places, and the
// bush he carries about to hide in. Not an ability itself.
//
// The bow is archery.js's (his design's items "bow", "bowUp", "bowDrawn" and "arrow"), but he hardly ever shoots at what he wants to hit:
// flies() takes an arrow along any way at all. The bush is a look of his ("bush" with his eyes in it, "hush" when it's only a
// bush, "puff" with the feather up), so it's gone as soon as a move is cut short.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, lerp, clamp, rand, easeOut, onPixel } from '../core.js';
import { setShape, pulse, onScreen } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { props } from '../stage.js';
import { inkAt } from '../ink.js';
import { blit, colorOf, sprite } from '../pixels.js';
import { ROPE } from '../props.js';
import * as fx from '../particles.js';
import { designOf, drawTurned, itemPx, along } from './weapons.js';
import { footing } from './footing.js';
import { UP, takeBow, aimAt, swing, drawBow, loose, arrowProp } from './archery.js';

const AIR = ['#FFFFFF', '#F1E9DA', '#D9CBB6'];      // what an arrow leaves behind it in the air
const DUST = ['#E9E2D8', '#D8CFC2'];

// ---------- the bow ----------
// He turns to `dir` (or to where he aims), draws and looses at at() (a point, read live), `up` radians instead of there. What it gives is
// the arrow, just off the string.
export async function shoots(g, at, { dir = Math.sign(at().x - g.me.x) || g.me.face || 1, up = null, draw = 200, aim = 220 } = {}) {
  const me = g.me, p = me.pose, out = () => up ?? aimAt(me, at());
  if (p.grip !== UP || me.face !== dir) await takeBow(g, dir);
  await swing(g, out(), 180);
  await drawBow(g, draw);
  p.armR = out();
  await wait(aim, g);
  return loose(g);
}

// The arrow along way(t) (a point for t from 0 to 1, read live) in ms, its head always in front. fn(t) runs alongside.
export async function flies(g, arrow, way, ms, fn = () => {}) {
  const s = g.me.s;
  await animate(ms, g, t => {
    const a = way(Math.max(0, t - 0.02)), b = way(Math.min(1, t + 0.02));
    Object.assign(arrow, way(t), { angle: Math.atan2(b.x - a.x, a.y - b.y) });
    if (Math.random() < 0.7) fx.emit({ kind: 'square', x: arrow.x, y: arrow.y, life: rand(160, 300), size: 0.4, color: AIR[Math.floor(rand(0, 3))], vx: rand(-1, 1) * s, vy: rand(-1, 1) * s, shrink: true, fade: 0.8 });
    fn(t);
  });
}
// A straight way from where the arrow is to to(), or an arc `lift` screen pixels high.
export function arc(arrow, to, lift = 0) {
  const a = { x: arrow.x, y: arrow.y };
  return t => { const b = to(); return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) - 4 * lift * t * (1 - t) }; };
}
// How long an arrow takes to to(), at `speed` of his pixels a second (never less than the bow kicks after a shot: loose in archery.js).
export const timeFor = (arrow, to, s, speed = 230) => clamp(Math.hypot(to().x - arrow.x, to().y - arrow.y) / (speed * s) * 1000, 160, 900);

// It has stuck where at() is now (a place on something), at a slant of `angle`, and quivers. What is under the ground isn't drawn (`air`: it's in
// something above the ground).
export function sticks(me, arrow, at, angle, { sink = 1.5, air = false } = {}) {
  const s = me.s, px = itemPx(me, 'arrow').filter(([, r]) => !air || r > -arrow.len), t0 = clockNow();      // (in a target its point isn't seen)
  Object.assign(arrow, { landed: true, stuck: at, lean: angle });
  arrow.drawFront = now => {
    const q = at(), { ctx } = env, k = Math.max(0, 1 - (now - t0) / 520);
    arrow.angle = arrow.lean + 0.16 * k * Math.sin((now - t0) / 22);
    const tip = along(me, q, arrow.angle, sink), nock = along(me, tip, arrow.angle, -arrow.len);
    Object.assign(arrow, tip);
    ctx.save();
    if (!air) { ctx.beginPath(); ctx.rect(q.x - 60 * s, q.y - 60 * s, 120 * s, 60 * s); ctx.clip(); }
    drawTurned(px, nock.x, nock.y, s, arrow.angle, me.look, now);
    ctx.restore();
  };
  if (!air) fx.burst(at().x, at().y, s, DUST, 5, 6, 20, 260);
  return arrow;
}
// Where the end of a stuck arrow is, with the feathers on it.
export const endOf = (me, arrow) => along(me, arrow, arrow.angle, -(arrow.len - 1));
export const bareArrow = (me, at) => arrowProp(me, at);

// ---------- a purse ----------
// A little leather bag that doesn't quite shut. at() is where the middle of its lower edge is.
const PURSE = sprite(`
.JYW.
.jYj.
.BVB.
BBBBV
BBYBV
.BBV.
`, { J: '#FFE98A', Y: '#FFD23F', W: '#FFF8D6', j: '#D9A21E', B: '#B07A45', V: '#83562C' }, -2, -6);
export function purseProp(owner, at, more = {}) {
  const o = { kind: 'purse', owner, at, alpha: 1, turn: 0, s: owner.s, drawFront(now) {
    const q = o.at();
    if (!q) return;
    if (o.turn) drawTurned(PURSE, q.x, q.y, o.s, o.turn, null, now); else blit(PURSE, Math.round(q.x - o.s / 2), Math.round(q.y), o.s, now, null);
  }, ...more };
  props.add(o);
  return o;
}

// ---------- a rope ----------
// From a() to b() (points, read live), hanging `sag` screen pixels through in the middle, as far as `shown` (0 to 1) of the way.
export function ropeProp(owner, a, b, more = {}) {
  const o = { kind: 'rope', owner, a, b, sag: 0, shown: 1, alpha: 1, layer: -1, ...more,
    point(t) { const p = o.a(), q = o.b(); return { x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) + 4 * o.sag * t * (1 - t) }; },
    draw() {
      const { ctx } = env, { s } = owner, p = o.a(), q = o.b(), n = Math.max(1, Math.ceil(Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) / s * 1.2));
      let last = null;
      for (let i = 0; i <= n * o.shown; i++) {
        const at = o.point(i / n), x = Math.round(at.x / s) * s, y = Math.round(at.y / s) * s;
        if (last && last.x === x && last.y === y) continue;
        last = { x, y };
        ctx.fillStyle = ROPE[Math.floor(i / 2) % 2];
        ctx.fillRect(onPixel(x - s / 2), onPixel(y - s / 2), s, s);
      }
    } };
  props.add(o);
  return o;
}

// ---------- the bush ----------
const leafOf = me => ['@J', '@i', '@j'].map(tag => colorOf(tag, 0, 0, 0, me.look));
export function leaves(me, x, y, n = 8, wide = 6) {
  const { s } = me, colors = leafOf(me);
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-wide, wide) * s, y: y + rand(-3, 3) * s, vx: rand(-9, 9) * s, vy: rand(-12, -2) * s, g: 26 * s, life: rand(420, 800),
    size: rand(0.6, 1), color: colors[k % 3], fade: 0.9 });
}
// The bush by itself, `up` of his pixels above where it stands on him.
export function costume(me, up, front, alpha = 1) {
  const { body } = designOf(me), { art } = body.variants.hush;
  const wide = art[0].length, feet = me.shapes.normal.leg + art.length;
  // (The feather in it is the one on his hat.)
  const px = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' || ch === 'R' || ch === 'r' ? [] : [[c - (wide >> 1), r - feet, '@' + ch, inkAt(body, 'front.hush', c, r)]])));
  const o = { kind: 'bush', owner: me, up, front, alpha }, paint = now => blit(px, Math.round(me.x), Math.round(me.y - me.jump - o.up * me.s), me.s, now, me.look);
  o.draw = now => { if (!o.front) paint(now); };
  o.drawFront = now => { if (o.front) paint(now); };
  props.add(o);
  return o;
}

// He pulls it out from behind his back, up over his head, and down over himself like a jumper.
export async function intoBush(g) {
  const me = g.me, p = me.pose;
  setShape(me, 'normal', 'front');
  Object.assign(p, { eyes: 'center', variant: null, grip: null, armL: 'up', armR: 'up' });
  const bush = costume(me, 0, false);
  try {
    leaves(me, me.x, me.y - 8 * me.s, 5);
    await animate(260, g, t => { bush.up = 17 * easeOut(t); });
    bush.front = true;
    await wait(90, g);
    await animate(190, g, t => { bush.up = 17 * (1 - t * t); });
  } finally { props.delete(bush); }
  Object.assign(p, { variant: 'bush', armL: 'side', armR: 'side' });
  pulse(me, 'squash');
  leaves(me, me.x, me.y - 9 * me.s, 9);
  await wait(200, g);
}
// Up it goes again, and comes apart.
export async function outOfBush(g) {
  const me = g.me, p = me.pose;
  rises(me);
  Object.assign(p, { variant: null, eyes: 'center', armL: 'up', armR: 'up' });
  const bush = costume(me, 0, true);
  pulse(me, 'stretch');
  try { await animate(230, g, t => { bush.up = 20 * easeOut(t); }); } finally { props.delete(bush); }
  leaves(me, me.x, me.y - 26 * me.s, 16, 7);
  await wait(140, g);
  p.armL = p.armR = 'side';
}
// Only a bush: down on the ground, no eyes, no feet. And up again, on his feet, with his eyes in it.
export const crouches = me => { Object.assign(me.pose, { variant: 'hush', sit: true, legs: 'none', eyes: 'center' }); me.bob = 0; };
export const rises = me => { Object.assign(me.pose, { variant: 'bush', sit: false, legs: 'stand' }); me.bob = 0; };

// How far he can go to `dir` on what he stands on (screen pixels).
export function roomTo(me, dir) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q || q.at) return 0;
  const half = 9 * me.s, [lo, hi] = onScreen(me, me.s, q.x1 + half, (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - half);
  return Math.max(0, dir > 0 ? hi - me.x : me.x - lo);
}
// Under it on tiptoe, `far` screen pixels to `dir`, until stop(nextX) says to stay put: whether he got there.
export async function sneaks(g, dir, far, stop, speed = 13) {
  const me = g.me, p = me.pose, { s } = me, foot = footing(me);
  let gone = 0, last = clockNow();
  rises(me);
  p.eyes = dir > 0 ? 'right' : 'left';
  while (gone < far) {
    await tick(g);
    const now = clockNow();
    const next = Math.min(far, gone + speed * s * Math.min(0.1, (now - last) / 1000));
    if (stop?.(foot.at().x + dir * next)) { me.bob = 0; p.legs = 'stand'; return false; }
    gone = next; last = now;
    foot.by(dir * gone);
    const step = Math.floor(gone / (1.7 * s));
    p.legs = step % 2 ? 'walkA' : 'walkB';
    me.bob = step % 2 ? -s : 0;
    if (Math.random() < 0.03) leaves(me, me.x, me.y - 8 * s, 1);
  }
  me.bob = 0; p.legs = 'stand';
  return true;
}
