// Burrowing, like a gopher (the Go gopher). To get somewhere far it hops up, flips over and dives
// into the ground head first, feet kicking, and a mound of dirt races along under the surface to
// where it's going, crumbs flying, until it bursts back up out of the ground and shakes the dirt
// off. (Going to another surface, the mound runs off that way and it comes up over there.) An
// pest gets the same: the mound races over and it bursts up right under it, flinging it into
// the air. It sleeps in its burrow too, dug in up to its nose, a rim of dirt around it.
//
// diveIn, tunnel, popOut and the mound are for its other moves (popping up here and there), DIRT and
// crumbs for others that meet the ground (dig.js, grave.js).
// me.sink (0..1) is how far it's in the ground: it's drawn lower and cut off at the surface.

import { clockNow } from '../clock.js';
import { wait, animate, clamp, lerp, rand, pick, hash, chance, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import { killMite, standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { restingX } from './anybody.js';
import { knockFlying } from './knockback.js';

export const DIRT = ['#B07C46', '#8A5A32', '#6A4122'];   // light, middle, dark
const SPEED = 55;                // how fast the mound races along, its pixels per second
const MOUND = 7;                 // the mound's width while it's under the ground, its pixels

// A mound of dirt w of its pixels wide, standing on (0, 0): rows two narrower toward the top
// (`rows` of them), lighter on top, speckled. A crater (a hole it looks out of) has only its
// bottom row whole and a lip of dirt at each end above it.
function moundPx(w, rows, crater) {
  const px = [], left = -Math.floor(w / 2);
  for (let r = 0; r < rows && w - 2 * r >= 2; r++) {
    const top = r === rows - 1 || w - 2 * (r + 1) < 2, shade = top ? 0 : r === 0 ? 2 : 1;
    for (let c = left + r; c <= left + w - 1 - r; c++) {
      if (crater && r > 0 && c > left + r + 2 && c < left + w - 3 - r) continue;   // the hole: only a lip at each end
      px.push([c, -1 - r, DIRT[hash(c, r, 9) < 0.22 ? (shade + 1) % 3 : shade]]);
    }
  }
  return px;
}

// The mound as a prop in front of it: m = { x, y (where it stands on screen), w, rows, crater },
// drawn in its pixels.
export function moundOf(me, { follows = false } = {}) {
  const m = { kind: 'mound', redraw: 'still', owner: me, x: me.x, y: me.y, w: 0, rows: 3, crater: false };
  m.drawFront = now => {
    const w = Math.round(m.w);
    if (w >= 2) blit(moundPx(w, m.rows, m.crater), follows ? me.x : m.x - (w % 2 ? me.s / 2 : 0), follows ? me.y : m.y, me.s, now, null);
  };
  props.add(m);
  return m;
}

// Bits of earth flying up from (x, y).
export function crumbs(x, y, s, n, spread = 1) {
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y: y - s, vx: rand(-8, 8) * s * spread, vy: -rand(10, 22) * s, g: 90 * s,
      life: rand(350, 550), size: rand(0.5, 0.9), color: pick(DIRT), fade: 1 });
  }
}

// It hops up, flips over and dives into the ground head first, feet kicking, the mound coming up
// where it went in.
export async function diveIn(g, mound) {
  const me = g.me, s = me.s, p = me.pose, flip = chance(0.5) ? 1 : -1;
  setShape(me, 'normal', 'front');
  Object.assign(mound, { x: me.x, y: me.y, rows: 3, crater: false });
  p.eyes = 'down';
  await animate(140, g, t => { me.jump = -0.6 * s * Math.sin(t * Math.PI); });   // a crouch
  me.rotAround = 'center';
  p.legs = 'kick';
  await animate(300, g, t => { me.jump = 7 * s * Math.sin(t * Math.PI / 2); me.rot = flip * Math.PI * easeInOut(t); });
  let next = 0;
  await animate(340, g, t => {
    me.jump = 7 * s * (1 - t); me.sink = clamp(t * 1.2, 0, 1); mound.w = MOUND * t;
    const now = clockNow();
    if (now > next) { next = now + 40; crumbs(me.x, me.y, s, 2); }
  });
  Object.assign(me, { sink: 1, jump: 0, rot: 0, rotAround: 'feet' });
  p.legs = 'stand';
}

// Under the ground along `ledge` to x, the mound racing along over it, crumbs flying.
export async function tunnel(g, ledge, x, mound) {
  const me = g.me, s = me.s, x0 = me.x, ms = clamp(Math.abs(x - x0) / (SPEED * s), 0.25, 3) * 1000;
  let next = 0;
  await animate(ms, g, t => {
    const q = ledge.geom();
    if (!q) return;
    me.x = lerp(x0, x, easeInOut(t)); me.y = q.y;
    mound.x = me.x + (Math.floor(t * 30) % 2 ? 0.4 : -0.4) * s; mound.y = q.y;
    const now = clockNow();
    if (now > next) { next = now + 70; crumbs(me.x, q.y, s, 1, 0.5); }
  });
}

// Up and out: the ground bulges, it bursts out of it with a hop, the mound settles and it shakes
// the dirt off. look: where it looks once it's out ('up' to watch something fly).
export async function popOut(g, mound, { look = 'center' } = {}) {
  const me = g.me, s = me.s, p = me.pose;
  Object.assign(mound, { x: me.x, y: me.y, crater: false });
  setShape(me, 'normal', 'front');
  await animate(200, g, t => { mound.w = MOUND + 2 * t; mound.x = me.x + (Math.floor(t * 20) % 2 ? 0.5 : -0.5) * s; });   // the ground bulges
  mound.x = me.x;
  crumbs(me.x, me.y, s, 12, 1.3);
  p.eyes = 'wide';
  await animate(240, g, t => { me.sink = 1 - easeOut(t); });
  me.sink = 0;
  await animate(280, g, t => { me.jump = 4 * s * Math.sin(t * Math.PI); mound.w = (MOUND + 2) * (1 - t * 0.4); });
  me.jump = 0;
  p.eyes = look;
  await shakeOff(g, mound);
}

// A shake from side to side, dirt flying off it, while the mound flattens.
async function shakeOff(g, mound) {
  const me = g.me, s = me.s, w0 = mound.w;
  me.rotAround = 'feet';
  await animate(520, g, t => {
    me.rot = 0.1 * Math.sin(t * Math.PI * 6) * (1 - t);
    mound.w = w0 * (1 - t);
    if (Math.random() < 0.3) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y - rand(3, 9) * s, vx: rand(-9, 9) * s, vy: -rand(3, 8) * s,
      g: 70 * s, life: 400, size: 0.6, color: pick(DIRT), fade: 1 });
  });
  me.rot = 0;
  mound.w = 0;
}

// The pest flung up off its surface, tumbling, until it falls back and is gone.
async function flung(g, mite) {
  const s = mite.s, x0 = mite.x, y0 = mite.y, drift = (chance(0.5) ? 1 : -1) * 5 * s;
  mite.ledge = null;
  await animate(900, g, t => {
    mite.x = x0 + drift * t; mite.y = y0 - 26 * s * 4 * t * (1 - t) - 4 * s * t;
    mite.face = Math.floor(t * 12) % 2 ? 1 : -1;
    mite.hit = t < 0.25 ? 1 : 0;
  });
  killMite(mite);
}

const groundOf = me => (me.anchor ? baseOf(me.anchor) : null);
// How far it digs in to sleep: everything below its nose.
const nose = me => clamp(1 - 6.5 / (me.shape.bh + me.shape.leg), 0, 1);

export default {
  label: 'Digs in',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, there = baseOf(spot);
    let end = spotPoint(me, spot);
    if (!end) return;
    const mound = moundOf(me);
    try {
      await diveIn(g, mound);
      const q = from?.geom();
      if (q && from.id === there.id) await tunnel(g, from, end.x, mound);
      else {
        // To another surface: the mound runs off that way, and it comes up over there.
        if (q) await tunnel(g, from, clamp(me.x + Math.sign(end.x - me.x) * 30 * me.s, q.x1 + 4 * me.s, q.x2 - 4 * me.s), mound);
        await animate(200, g, t => { mound.w = MOUND * (1 - t); });
        await wait(250, g);
        end = spotPoint(me, spot) || end;
        me.x = end.x; me.y = end.y; me.s = spotScale(me, spot);
      }
      await popOut(g, mound);
    } finally {
      props.delete(mound);
      Object.assign(me, { sink: 0, rot: 0, jump: 0, rotAround: 'feet' });
    }
  },
  async attack(g, mite) {
    const me = g.me;
    standHere(me);                                              // up on its feet first, if it sits
    const base = me.anchor?.rest === 'stand' ? groundOf(me) : null;
    if (!base?.geom()) { killMite(mite); return; }              // (up in the air there's no ground to dig into)
    const mound = moundOf(me), p = me.pose;
    me.moving = true;
    try {
      await diveIn(g, mound);
      // The mound races over to it and stops right under it (a wide one's side, near the end of the
      // surface).
      await tunnel(g, base, restingX(me, base, mite.x), mound);
      if (mite.foe) {
        // The first jolt launches the other one. No more blows from underground as it flies.
        await wait(38, g);
        mite.hit = 1;
        const dir = Math.sign(mite.foe.x - me.x) || 1;
        const flight = !mite.missed && knockFlying(g, mite, dir, { high: 26, far: 20, ms: 900, turns: 1 });
        await popOut(g, mound, { look: flight ? 'up' : 'center' });
        await flight;
        p.eyes = 'center';
        return;
      }
      // A rumble under its feet...
      await animate(380, g, t => { mound.x = me.x + (Math.floor(t * 24) % 2 ? 0.5 : -0.5) * me.s; mite.hit = Math.floor(t * 10) % 2; });
      mite.hit = 0;
      // ...and up it bursts, the pest flying.
      const flight = flung(g, mite);
      flight.catch(() => {});                                   // awaited below; cut short, it just stops
      await popOut(g, mound, { look: 'up' });
      await flight;
      p.eyes = 'center';
    } finally {
      props.delete(mound);
      Object.assign(me, { sink: 0, rot: 0, jump: 0, rotAround: 'feet', moving: false });
      const q = base.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };   // it stays where it came up
    }
  },
  sleep: {
    // Its z's rise from the top of its head, sticking out of the ground.
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - (1 - me.sink) * (me.shape.bh + me.shape.leg) * me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s, to = nose(me), mound = moundOf(me), x0 = me.x;
      me.burrow = mound;
      setShape(me, 'normal', 'front');
      Object.assign(mound, { rows: 2, crater: true });
      let next = 0;
      try {
        await animate(1100, g, t => {
          me.sink = to * easeInOut(t);
          me.x = x0 + (Math.floor(t * 28) % 2 ? 0.5 : -0.5) * s * (1 - t);   // it wriggles in
          mound.w = (me.shape.bw + 4) * Math.min(1, t * 1.5);
          const now = clockNow();
          if (now > next) { next = now + 60; crumbs(me.x, me.y, s, 2, 0.8); }
        });
      } finally { me.x = x0; }
    },
    // In its burrow the rim of dirt stays around it (and goes along when a window moves).
    sleeping(me) {
      if (me.burrow) { me.burrow.x = me.x; me.burrow.y = me.y; }
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, mound = me.burrow || moundOf(me), from = me.sink;
      me.burrow = null;
      try {
        crumbs(me.x, me.y, s, 8);
        await animate(260, g, t => { me.sink = from * (1 - easeOut(t)); });
        me.sink = 0;
        await animate(260, g, t => { me.jump = 3 * s * Math.sin(t * Math.PI); });
        me.jump = 0;
        mound.crater = false;
        await shakeOff(g, mound);
      } finally {
        props.delete(mound);
        me.sink = 0;
      }
    },
  },
};
