// Belly-sliding, like a penguin tobogganing (Tux). It flops onto its belly (its design's lying look:
// the side view's "slide" variant, head forward) and slides along the surface it's on, fast at
// first, slowing to a stop where it wants to be, snow spraying up behind it; then it pushes itself
// back up. A long way along one surface it slides instead of walking (see waddle.js). To get down
// to somewhere lower it slides off the edge, shoots through the air belly first, lands with a bump
// and slides on to the spot. Dropped from the air, it belly-flops down and slides to a stop. It's
// only a way down ("down": true): asked to go up, it takes the general way up it uses most, or
// jumps. flop, getUp and glide are for other abilities too (napping on its belly).

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, rand, easeOut } from '../core.js';
import { setShape, snapShape, spotPoint, bodyAt } from '../companion.js';
import { freeBeside } from '../apart.js';
import { walkOn, baseOf, upInstead } from '../travel.js';
import * as fx from '../particles.js';

const SPEED = 40;                // sliding speed, its pixels per second at the start
const G = 300;                   // gravity, its pixels per second squared (a dropped companion's)
const POP = 12;                  // the little hop off an edge, its pixels per second upward
const SNOW = ['#FFFFFF', '#E3F0FB', '#C3DBF0'];
const TIP = 0.7;                 // how far it tips forward before it flops down (radians)
const SKID = 14;                 // how far it skids after a belly-flop, its pixels

const lying = me => me.design.body.side?.variants?.slide?.art;

// Snow kicked up behind it as it slides.
export function spray(me, dir, strength = 1) {
  const s = me.s, half = (me.shape.bw / 2) * s;
  fx.emit({ kind: 'square', x: me.x - dir * half, y: me.y - s, vx: -dir * rand(6, 14) * s * strength, vy: -rand(4, 10) * s * strength,
    g: 30 * s, life: rand(300, 500), size: rand(0.5, 0.9), color: SNOW[Math.floor(rand(0, SNOW.length))], shrink: true, fade: 0.9 });
}

// Onto its belly, facing dir: turned side-on, it tips forward and flops down, with a puff of snow.
export async function flop(g, dir) {
  const me = g.me, p = me.pose, art = lying(me);
  setShape(me, 'side', 'side', dir);
  await wait(220, g);
  me.rotAround = 'feet';
  await animate(170, g, t => { me.rot = dir * TIP * t * t; });
  me.rot = 0;
  Object.assign(p, { sit: false, variant: art ? 'slide' : null, legs: 'none', armL: 'none', armR: 'none' });
  me.target = art ? { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face: dir } : { ...me.shapes.sideLie, view: 'side', face: dir };
  snapShape(me);
  for (let k = 0; k < 5; k++) spray(me, -dir, 0.6);
}

// Back up on its feet: it pushes itself up, still turned.
export async function getUp(g) {
  const me = g.me, p = me.pose, face = me.face;
  Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side' });
  me.target = { ...me.shapes.side, view: 'side', face };
  snapShape(me);
  me.rotAround = 'feet';
  await animate(200, g, t => { me.rot = face * TIP * 0.6 * (1 - t) * (1 - t); });
  me.rot = 0;
  await wait(120, g);
}

// Lying on its belly, it slides along `ledge` to x (screen x, read against the ledge as it moves),
// starting at `speed` and slowing to a stop there. False if the surface goes away.
export async function glide(g, ledge, x, speed = SPEED) {
  const me = g.me, geo = ledge.geom();
  if (!geo) return false;
  const d0 = me.x - geo.x1, d1 = x - geo.x1, dist = Math.abs(d1 - d0), dir = Math.sign(d1 - d0) || me.face;
  if (dist < 0.5) return true;
  const ms = clamp(2 * dist / (speed * me.s), 0.25, 4) * 1000;   // easing out from `speed` covers the way in this time
  let last = 0;
  for (const t0 = clockNow(); ;) {
    await tick(g);
    const t = Math.min(1, (clockNow() - t0) / ms), q = ledge.geom();
    if (!q) return false;
    me.x = q.x1 + d0 + (d1 - d0) * easeOut(t); me.y = q.y;
    if (t - last > 0.04 && t < 0.8) { last = t; spray(me, dir, 1 - t); }
    if (t >= 1) return true;
  }
}

// Along its surface to x on its belly: down, slide, up, and facing you again (unless stayTurned).
export async function slideAlong(g, ledge, x, { stayTurned = false } = {}) {
  const me = g.me, dir = Math.sign(x - me.x) || me.face;
  await flop(g, dir);
  const ok = await glide(g, ledge, x);
  await getUp(g);
  if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
  return ok;
}

// Off the edge of the surface it's on, through the air belly first, down onto the spot's surface.
async function slideOff(g, ledge, spot) {
  const me = g.me, s = me.s, q = ledge.geom();
  let end = spotPoint(me, spot);
  if (!q || !end) return;
  // The edge toward the spot, or, when the spot is under this surface, the edge nearer to it.
  let dir = Math.sign(end.x - me.x) || me.face;
  if ((end.x - (dir > 0 ? q.x2 : q.x1)) * dir < 0) dir = end.x - q.x1 < q.x2 - end.x ? -1 : 1;
  const edge = () => { const e = ledge.geom(); return e ? (dir > 0 ? e.x2 : e.x1) : me.x; };
  await flop(g, dir);
  // Fast to the edge, pushing off.
  const d0 = me.x, run = Math.abs(edge() - d0);
  await animate(Math.max(150, run / (SPEED * s) * 1000), g, t => { const e = ledge.geom(); if (e) me.y = e.y; me.x = d0 + (edge() - d0) * t; if (Math.random() < 0.5) spray(me, dir); });
  // Through the air: aimed to land a little before the spot and slide into it.
  end = spotPoint(me, spot) || end;
  const x0 = me.x, y0 = me.y, h = Math.max(1, end.y - y0), T = (POP * s + Math.sqrt((POP * s) ** 2 + 2 * G * s * h)) / (G * s);
  const base = baseOf(spot).geom(), ahead = (end.x - x0) * dir;
  let land = ahead > 10 * s ? end.x - dir * Math.min(24 * s, ahead * 0.5) : x0 + dir * 8 * s;
  if (base) land = clamp(land, base.x1 + 8 * s, base.x2 - 8 * s);
  const vx = (land - x0) / T;
  me.rotAround = 'center';
  for (const t0 = clockNow(); ;) {
    await tick(g);
    const t = (clockNow() - t0) / 1000;
    end = spotPoint(me, spot) || end;
    me.x = x0 + vx * t;
    me.y = Math.min(end.y, y0 - POP * s * t + 0.5 * G * s * t * t);
    me.rot = dir * clamp(Math.atan2(G * s * t - POP * s, Math.abs(vx) + 1) * 0.5, -0.3, 0.6);   // nose down as it falls
    if (me.y >= end.y) break;
  }
  me.rot = 0; me.rotAround = 'feet';
  await landing(g, spot, dir);
}

// Dropped: it belly-flops down onto the spot's surface, skids on a little the way there's more room, up to
// whoever stands there, and stays where it stops (the spot moves along with it).
async function bellyFlop(g, spot) {
  const me = g.me, p = me.pose, art = lying(me), s = me.s, q = baseOf(spot).geom();
  let end = spotPoint(me, spot);
  if (!end || !q) return;
  const dir = q.x2 - end.x >= end.x - q.x1 ? 1 : -1;
  Object.assign(p, { sit: false, variant: art ? 'slide' : null, legs: 'none', armL: 'none', armR: 'none', eyes: 'wide' });
  me.target = art ? { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face: dir } : { ...me.shapes.sideLie, view: 'side', face: dir };
  snapShape(me);
  const x0 = me.x, y0 = me.y;
  for (const t0 = clockNow(); ;) {
    await tick(g);
    const t = (clockNow() - t0) / 1000;
    end = spotPoint(me, spot) || end;
    me.y = Math.min(end.y, y0 + 0.5 * G * s * t * t);
    me.x = x0 + (end.x - x0) * clamp((me.y - y0) / Math.max(1, end.y - y0), 0, 1);
    if (me.y >= end.y) break;
  }
  p.eyes = 'center';
  if (spot.ledge === baseOf(spot) && spot.rest !== 'lean') {
    const [lo, hi] = freeBeside(me, { over: -2, passing: false })(q.x1 + 9 * s, q.x2 - 9 * s, end.y, s, bodyAt(me, 0, end.y, s)).find(([from, to]) => from <= end.x && end.x <= to) ?? [end.x, end.x];
    spot.dx = clamp(end.x + dir * SKID * s, lo, hi) - q.x1;
  }
  await landing(g, spot, dir);
}

// Down with a bump and a burst of snow, then on to the spot: sliding if it's ahead, else up and walking back.
async function landing(g, spot, dir) {
  const me = g.me, s = me.s;
  for (let k = 0; k < 10; k++) spray(me, k % 2 ? dir : -dir, 0.8);
  await animate(180, g, t => { me.jump = Math.sin(t * Math.PI) * 1.5 * s; });
  me.jump = 0;
  const end = spotPoint(me, spot), ledge = baseOf(spot);
  if (end && (end.x - me.x) * dir >= 0) await glide(g, ledge, end.x, SPEED * 0.8);
  await getUp(g);
  const pt = spotPoint(me, spot);
  if (pt && Math.abs(pt.x - me.x) > 1) await walkOn(ledge, pt.x, g);
  setShape(me, 'normal', 'front');
  await wait(160, g);
}

export default {
  label: 'Belly slide',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);    // not down: another way up, or a jump
    const on = from?.geom();
    if (on && Math.abs(on.y - me.y) < 3 && me.x >= on.x1 - 2 && me.x <= on.x2 + 2) await slideOff(g, from, spot);
    else await bellyFlop(g, spot);
  },
};
