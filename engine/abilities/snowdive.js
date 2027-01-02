// The way real foxes hunt in winter: they hear a mouse deep under the snow, spring high up and come
// down nose first, straight in. This one gets about like that: up it goes in a high arc and into a
// drift of snow, head, paws, tail and all, and out of another one it comes, wherever it was going,
// and shakes itself. A pest gets the same: it comes down on it from above, and what comes back up
// out of the snow is a pest, thrown up in the air by its nose.
//
// drift() (a heap of snow), snowBurst(), dive(), wriggleOut() and shake() are for its hunt too (snowhunt.js).

import { wait, animate, clamp, lerp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { onFeet } from './catposes.js';
import { headroom } from './heavyblow.js';
import { knockFlying } from './knockback.js';

const SNOW = ['#FFFFFF', '#E6EFFA', '#C6D8EE', '#A9C2E0'];   // light to shade
const WIDE = 14;                 // how wide the drift is that it dives into, its pixels
const STEPS = [0, 1, 3, 6];      // how much narrower each row of a drift is at each end, from the ground up
const HIGH = 13;                 // how high it springs, its pixels
const AHEAD = 11;                // how far ahead of it the snow is that it dives into, its pixels

export function driftPx(w, rows) {
  const px = [], l = -Math.floor(w / 2);
  for (let r = 0; r < rows; r++) for (let c = l + STEPS[r]; c < l + w - STEPS[r]; c++) {
    const edge = c < l + STEPS[r] + 2 || c >= l + w - STEPS[r] - 2, top = r === rows - 1;
    px.push([c, -1 - r, SNOW[r === 0 ? (edge ? 3 : 2) : top || hash(c, r, 5) < 0.5 ? 0 : 1]]);
  }
  return px;
}

// A drift of snow in front of it at x, y (on screen): d = { x, y, w } in its pixels, `most` rows high at the most.
export function drift(me, x, y) {
  const d = { kind: 'drift', owner: me, x, y, w: 0, most: 4, s: me.s, drawFront(now) {
    const w = Math.round(d.w), rows = Math.min(d.most, w > 14 ? 4 : w > 9 ? 3 : w > 5 ? 2 : 1);
    if (w >= 2) blit(driftPx(w, rows), d.x, d.y, d.s, now, null);
  } };
  props.add(d);
  return d;
}

export function snowBurst(x, y, s, n = 14, power = 1) {
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y: y - rand(0, 2) * s, vx: rand(-13, 13) * s * power, vy: -rand(8, 24) * s * power, g: 70 * s,
    life: rand(380, 640), size: rand(0.5, 1), color: pick(SNOW), fade: 1 });
}

// Up in a high arc and nose first into the snow at toX, down to `deep` of it (1: all of it). A
// crouch first; `onIn` as it goes in. With a `foot` (footing.js) it needs no `moving`: it goes along with its window by itself.
export async function dive(g, toX, { deep = 1, onIn, foot = null } = {}) {
  const me = g.me, p = me.pose, s = me.s, x0 = me.x, dir = Math.sign(toX - x0) || me.face || 1, side = me.shapes.side;
  const at = foot ? x => foot.by(x - x0) : x => { me.x = x; };
  onFeet(me, dir);
  me.target = { ...side, leg: Math.max(1, side.leg - 1), view: 'side', face: dir };
  await wait(260, g);
  me.target = { ...side, view: 'side', face: dir };
  p.legs = 'spread'; p.tail = -0.3;
  me.rotAround = 'center';
  const high = clamp(headroom(me) / s - 2, 4, HIGH);        // (lower under the top of the screen)
  let into = false;
  await animate(680, g, t => {
    at(lerp(x0, toX, t < 0.8 ? t / 0.8 : 1));
    me.jump = t < 0.8 ? 4 * high * s * (t / 0.8) * (1 - t / 0.8) + 3 * s * (t / 0.8) : 3 * s * (1 - (t - 0.8) / 0.2);
    // Nose up as it springs, and over at the top: straight down.
    me.rot = dir * lerp(-0.65, 1.45, easeInOut(clamp((t - 0.12) / 0.62, 0, 1)));
    me.sink = deep * clamp((t - 0.74) / 0.26, 0, 1);
    if (t > 0.76 && !into) { into = true; onIn?.(); }
  });
  at(toX);
  Object.assign(me, { jump: 0, sink: deep });
}

// Back up out of the snow onto its feet, `hop` of its pixels up on the way.
export async function wriggleOut(g, { hop = 5 } = {}) {
  const me = g.me, s = me.s, p = me.pose, r0 = me.rot, k0 = me.sink;
  snowBurst(me.x, me.y, s, 12);
  await animate(380, g, t => { me.sink = k0 * (1 - easeOut(t)); me.rot = r0 * (1 - easeInOut(t)); me.jump = 4 * hop * s * t * (1 - t); });
  Object.assign(me, { sink: 0, rot: 0, jump: 0, rotAround: 'feet' });
  p.legs = 'stand'; p.tail = 0;
}

// A shake, nose to tail, the snow flying off it. `base`: how far it's turned as it rests (it leans on something).
export async function shake(g, ms = 480, base = 0) {
  const me = g.me, s = me.s, p = me.pose;
  me.rotAround = 'feet';
  await animate(ms, g, t => {
    me.rot = base + 0.07 * Math.sin(t * Math.PI * 9) * (1 - t);
    p.tail = 0.35 * Math.sin(t * Math.PI * 9 - 0.8) * (1 - t);
    if (Math.random() < 0.45) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - rand(4, 11) * s, vx: rand(-13, 13) * s, vy: -rand(3, 9) * s,
      g: 60 * s, life: 420, size: rand(0.4, 0.7), color: pick(SNOW), fade: 1 });
  });
  me.rot = base; p.tail = 0;
}

// A pose and place left in the middle of a dive, put right.
export function settleDown(me) { Object.assign(me, { sink: 0, rot: 0, jump: 0, rotAround: 'feet' }); me.pose.tail = 0; me.pose.legs = 'stand'; }

export default {
  label: 'Snow dive',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1, q = from?.geom();
    // Where it goes in: a little ahead, or on the other side when the surface ends there.
    let inX = me.x + dir * AHEAD * s;
    if (q) inX = clamp(inX, q.x1 + 5 * s, q.x2 - 5 * s);
    const a = drift(me, inX, me.y);
    let b = null;
    try {
      await animate(280, g, t => { a.w = WIDE * easeOut(t); });
      await dive(g, inX, { onIn: () => snowBurst(inX, a.y, s, 18) });
      await animate(220, g, t => { a.w = WIDE * (1 - t); });
      // And over there: a heap of snow bulges up...
      end = spotPoint(me, spot) || end;
      me.x = end.x; me.y = end.y; me.s = spotScale(me, spot);
      me.rot = -dir * 1.2; me.face = dir;
      b = drift(me, end.x, end.y);
      await animate(260, g, t => { const at = spotPoint(me, spot) || end; Object.assign(b, at); Object.assign(me, { x: at.x, y: at.y }); b.w = WIDE * easeOut(t); });
      await wait(140, g);
      // ...and out it comes.
      await wriggleOut(g, { hop: 7 });
      const flat = animate(480, g, t => { b.w = WIDE * (1 - t); });
      flat.catch(() => {});
      await shake(g);
      await flat;
    } finally {
      props.delete(a); if (b) props.delete(b);
      settleDown(me);
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), y = me.y;
    me.moving = true;
    let d = null;
    try {
      // It has heard it. Quite still, but for its tail.
      onFeet(me, dir);
      await animate(650, g, t => { p.tail = 0.2 * Math.sin(t * 14); });
      const x = () => mite.x;
      await dive(g, x(), { deep: 0.55, onIn: () => { mite.hit = 1; snowBurst(mite.x, y, s, 20); d = drift(me, mite.x, y); d.w = WIDE; } });
      // Rump in the air, digging.
      await kick(g, 620);
      mite.hit = 0;
      const out = wriggleOut(g);
      out.catch(() => {});
      if (mite.alive) await knockFlying(g, mite, dir, { far: 16, high: 20, ms: 760 });
      await out;
      const flat = animate(420, g, t => { if (d) d.w = WIDE * (1 - t); });
      flat.catch(() => {});
      await shake(g);
      await flat;
    } finally {
      if (d) props.delete(d);
      settleDown(me);
      me.moving = false;
      const q = base?.geom();
      if (q && me.anchor) me.anchor = { ledge: base, dx: me.x - q.x1, rest: 'stand' };   // it stays where it came up
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};

// Stuck in there head first, hind legs kicking and tail whirling, for ms.
export async function kick(g, ms) {
  const me = g.me, p = me.pose, s = me.s, rot = me.rot;
  p.legs = 'walk'; p.stride = 0;
  let next = 0;
  await animate(ms, g, t => {
    p.stride = t * ms / 45;
    p.tail = 0.5 * Math.sin(t * ms / 55);
    me.rot = rot + 0.07 * Math.sin(t * ms / 60);
    if (t * ms > next) { next += 90; snowBurst(me.x, me.y, s, 2, 0.7); }
  });
  me.rot = rot; p.legs = 'spread'; p.tail = 0;
}
