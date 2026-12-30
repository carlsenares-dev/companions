// Up onto a window like a felled tree (the player skins). A little way off it stacks a tower of its
// own blocks (playerblocks.js) under its feet, higher than the window. Up there it leans over to the
// window: the tower bends, and springs back. Too far back: its arms go round and round. And then the
// other way, slowly, and all of it goes, faster and faster, down over the window's edge. It rides
// along with its arms in the air, and steps off the end as it lands, as if off a tram, and doesn't
// look round. Behind it the tree comes apart.
//
// It comes now and then instead of stacking and bridging (playerbridge.js), and only where there's
// room for it: ground beside the window to stand the tower on, the sky above it, a place to step off.
// Where there isn't, it goes its usual way.

import { clockNow } from '../clock.js';
import { animate, tick, wait, clamp, lerp, rand, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { visibleOn } from '../world.js';
import * as fx from '../particles.js';
import { LONG, HIGH, blockWork } from './playerblocks.js';
import { cross, leap, bound, stackUp } from './playerbridge.js';
import { startle } from './warcry.js';

const LOW = 24, TALL = 119;      // the window is at least this high above it; the tower at most this tall (its pixels)
const NEAR = 0.4, FAR = 0.85;    // how far off the window it stands, of the window's height
const OVER = [4, 26];            // how much of it comes to lie on the window
const OFF = 8;                   // it steps off this far past its end
const WALK = 60;                 // it goes at most this far on foot in all, before and after
const ABOVE = 19;                // room for itself above the tower
const HALF = LONG / 2, FLAT = Math.PI / 2;
const FALLS = 86, FOLDS = 250;   // ms it takes to fall onto the edge (times the root of how tall it is), and to fold over it
const LIES = 230;                // ms it lies there before it comes apart
const DUST = ['#E9E2D8', '#D8CFC2'];

const smooth = t => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

// Where the tower goes: { x: where it stands on its own surface (screen), dir: the way it falls,
// over: how much of it lies on the window }, or null where there's no room for it.
export function treeSpot(me, spot, from) {
  const s = me.s, own = from?.geom?.(), target = baseOf(spot), there = target?.geom?.(), end = spotPoint(me, spot);
  if (!own || !there || !end || Math.abs(own.y - me.y) > 3 * s) return null;
  const rise = (own.y - there.y) / s;
  if (rise < LOW || rise > TALL) return null;
  let best = null;
  for (const dir of [1, -1]) {
    const edge = dir > 0 ? there.x1 : there.x2, inside = dir * (end.x - edge) / s;
    const over = clamp(inside - OFF, ...OVER);
    // Between these it's far enough off to fall, and not too tall.
    const lo = Math.max(14, NEAR * rise), long = TALL - over, hi = Math.min(FAR * rise + 6, long > rise ? HALF + Math.sqrt(long * long - rise * rise) : 0);
    if (inside < 6 || lo > hi) continue;
    const off = clamp(dir * (edge - me.x) / s, lo, hi), x = clamp(edge - dir * off * s, own.x1 + 8 * s, own.x2 - 8 * s), away = dir * (edge - x) / s;
    if (own.x2 - own.x1 < 16 * s || away < lo - 0.01 || away > hi + 0.01) continue;
    const tall = Math.hypot(away - HALF, rise) + over, walk = (Math.abs(x - me.x) / s) + Math.max(0, inside - over - OFF);
    if (walk > WALK || own.y - (tall + ABOVE) * s < 0) continue;
    if (!visibleOn(from, x, own.y, s) || !visibleOn(target, clamp(edge + dir * (over + OFF) * s, there.x1, there.x2), there.y, s)) continue;
    if (!best || walk < best.walk) best = { x, dir, over, walk };
  }
  return best;
}

// ---------- the tower as it bends and falls ----------
// Its side toward the window is a line from the tower's foot up along it (u: how far, its pixels),
// turned toward the window from upright by angle(u). The place `off` pixels away from that line into
// the tower, on screen, and how it's turned there:
function along(o, dir, s, angle, u, off) {
  let x = HALF, y = 0;
  const n = Math.max(1, Math.ceil(u / 3)), d = u / n, a = angle(u);
  for (let i = 0; i < n; i++) { const b = angle((i + 0.5) * d); x += Math.sin(b) * d; y += Math.cos(b) * d; }
  return { x: o.x + dir * (x - Math.cos(a) * off) * s, y: o.y - (y + Math.sin(a) * off) * s, rot: dir * a };
}

// plan: treeSpot()'s, for whoever has asked already.
export async function timber(spot, g, from, plan = treeSpot(g.me, spot, from)) {
  if (!plan) return cross(spot, g, from);
  const me = g.me, p = me.pose, s = me.s, { dir, over } = plan, target = baseOf(spot);
  const near = dir > 0 ? 'armR' : 'armL', free = dir > 0 ? 'armL' : 'armR';
  let work = null, end = spotPoint(me, spot);
  try {
    if (Math.abs(plan.x - me.x) > 3 * s) await bound(g, from, plan.x);
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(190, g);
    p.eyes = 'center';
    // Its foot on its surface, and from there the window's corner, read live (both may move): how far
    // it is, and the angle the tower leans on it at.
    const own = from.geom(), dx = me.x - (own?.x1 ?? me.x);
    let foot = { x: me.x, y: me.y }, corner = { x: 0, y: 0 };
    const at = () => { const q = from.geom(); if (q) foot = { x: q.x1 + dx, y: q.y }; return foot; };
    const edge = () => {
      const o = at(), q = target.geom();
      if (q) corner = { x: dir * ((dir > 0 ? q.x1 : q.x2) - o.x) / s - HALF, y: (o.y - q.y) / s };
      return { far: Math.hypot(corner.x, corner.y), lean: clamp(Math.atan2(corner.x, corner.y), 0.04, 1.4) };
    };
    const tall = edge().far + over;
    if (corner.x < 4 || corner.y < LOW / 2 || tall > TALL + HIGH) return await cross(spot, g, from);   // (a window moved meanwhile)
    work = blockWork(me, at);
    await stackUp(g, work, at, 0, tall);

    // Up there it bends the tower (its foot stands still) until it goes, at `gone`: it tips over its
    // foot onto the window's edge, and the end folds over that, bounces once, and lies on the window.
    let bend = 0, gone = Infinity, thumped = false;
    const falls = FALLS * Math.sqrt(tall);
    const fallen = () => Math.max(0, clockNow() - gone);       // (ms)
    const angleNow = () => {
      const { far, lean } = edge(), ms = fallen(), t = Math.min(1, ms / falls), late = ms - falls;
      const tip = lean * t ** 2.7, lag = bend * (1 - smooth(t * 2.4)) - 0.3 * lean * Math.sin(Math.PI * t);
      const f = clamp(late / FOLDS, 0, 1), after = late - FOLDS;
      const fold = after > 0 ? 1 - 0.16 * Math.abs(Math.sin(after / 75)) * Math.exp(-after / 110) : (f + f * f) / 2;
      return u => {
        const a = tip + lag * (Math.max(0, u) / tall) ** 1.4;
        return late > 0 ? lerp(a, FLAT, fold * smooth((u - far + 4) / 9)) : a;
      };
    };
    work.place = b => {
      const angle = angleNow(), high = HIGH - b.squeezed, q = along(at(), dir, s, angle, b.top - high / 2, HALF);
      if (!thumped && fallen() >= falls + FOLDS) { thumped = true; thump(); }
      // (A block turns round its middle; a squeezed one's isn't in the middle of its room.)
      const gap = b.squeezed / 2 * s;
      return { x: q.x + Math.sin(q.rot) * gap, y: q.y - Math.cos(q.rot) * gap + HIGH / 2 * s, rot: q.rot };
    };
    const thump = () => {
      const q = target.geom();
      if (q) for (let k = 0; k < 10; k++) fx.emit({ kind: 'square', x: (dir > 0 ? q.x1 : q.x2) + dir * rand(-1, over + 3) * s, y: q.y, vx: dir * rand(-6, 14) * s, vy: -rand(3, 12) * s, g: 30 * s, life: rand(240, 420), size: rand(0.6, 1), color: DUST[k % 2], shrink: true, fade: 0.9 });
    };
    // On top of it: in the middle, and on its upper corner once it's steep. How steep it is there.
    const ride = () => {
      const angle = angleNow(), steep = angle(tall), q = along(at(), dir, s, angle, tall, HALF + (HALF - 1) * smooth((steep - 0.5) / 0.7));
      me.x = q.x; me.y = q.y;
      return steep;
    };

    // It leans over to the window: the tower hardly bends.
    p.eyes = dir > 0 ? 'right' : 'left';
    await animate(430, g, t => { bend = 0.2 * easeInOut(t); ride(); me.rot = dir * 0.3 * easeInOut(t); p[near] = lerp(0, 1.75, t); p[free] = lerp(0, 0.5, t); });
    await animate(110, g, () => ride());
    // It springs back, too far: help!
    await animate(330, g, t => { bend = lerp(0.2, -0.36, easeInOut(t)); ride(); me.rot = dir * lerp(0.3, -0.34, easeInOut(t)); wheel(t * 330); });
    p.eyes = 'center'; p.legs = 'spread';
    await animate(420, g, t => { bend = -0.36 - 0.05 * Math.sin(t * 9); ride(); me.rot = -dir * (0.34 + 0.06 * Math.sin(t * 9)); wheel(330 + t * 420); });
    // And there it goes.
    gone = clockNow();
    startle(me, 110);
    p.legs = 'stand';
    let side = false;
    while (fallen() < falls + FOLDS * 0.62) {
      await tick(g);
      const steep = ride(), up = smooth(fallen() / 420);
      me.rot = lerp(-dir * 0.34, dir * 0.42 * Math.sin(Math.PI * clamp(steep / FLAT, 0, 1)) * (1 - smooth((fallen() - falls) / (FOLDS * 0.6))), up);   // (upright by the time it steps off)
      p.armL = lerp(1.6, 2.05 + 0.4 * Math.sin(clockNow() / 45), up); p.armR = lerp(1.6, 2.05 - 0.4 * Math.sin(clockNow() / 45), up);   // (any higher and they'd be behind its head)
      if (!side && fallen() > falls) { side = true; p.eyes = 'center'; setShape(me, 'side', 'side', dir); }
    }
    // Off its end, as if off a tram, and on to the spot.
    const live = () => (end = spotPoint(me, spot) || end);
    const step = () => {
      const l = live(), q = target.geom(), from = q && (dir > 0 ? q.x1 : q.x2);
      return !q || dir * (l.x - from) / s < over + OFF + 14 ? l : { x: from + dir * (over + OFF + 2) * s, y: q.y };
    };
    me.rot = 0; p.armL = 'side';
    await leap(g, step, { over: 1.5, ms: 230, scale: spotScale(me, spot) });
    work.letGo({ every: 42, after: LIES });
    if (Math.abs(live().x - me.x) > 3 * s) await bound(g, target, end.x);
    setShape(me, 'normal', 'front');
    pulse(me, 'squash');
    const x0 = me.x, y0 = me.y;
    await animate(420, g, t => { const e = live(), k = smooth(t * 5); me.x = lerp(x0, e.x, k); me.y = lerp(y0, e.y, k); });   // (the window may still be moving)
  } finally {
    work?.letGo({ every: 42 });
    Object.assign(me, { rot: 0, bob: 0, jump: 0 });
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', stride: 0, eyes: 'center' });
    setShape(me, 'normal', 'front');
  }

  // Its arms going round, one after the other.
  function wheel(ms) { p.armL = 1.6 + 1.15 * Math.sin(ms / 62); p.armR = 1.6 + 1.15 * Math.sin(ms / 62 + 1.9); }
}

export default {
  label: 'Falling tower',
  size: 'big',
  up: true,
  often: 1.5,
  needs: { up: LOW + 2, sky: OVER[1] + ABOVE + 9 },           // (as it leans over, the tower is longer than the window is high)
  // Where there's no room for the tower it goes another way (timber).
  goes: (me, spot, from) => !!treeSpot(me, spot, from),
  travel: (spot, g, from) => timber(spot, g, from),
};
