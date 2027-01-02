// Sledding down from somewhere high (the Snowman): a little wooden sled with red runners pops up
// under him in a puff of snow, he turns side-on toward the edge, pushes off twice with a twig and
// whooshes to the edge, sails off it nose down, lands with a bump and a spray of snow and glides
// on, slowing (as Tux glides: slide.js), to where he's going; there he hops off and the sled is gone in a puff. Dropped from
// the air, the sled pops up under him and he rides it down, skidding on a little where he lands; a
// short drop is just a plop. It's only a way down ("down": true): asked to go up, it takes the
// general way up it uses most, or jumps.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, clamp, rand, pick, easeOut } from '../core.js';
import { setShape, pulse, spotPoint } from '../companion.js';
import { walkOn, baseOf, upInstead } from '../travel.js';
import { props } from '../stage.js';
import { blit, mirror, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { sprinkle, FLAKES } from './snowfall.js';
import { glide } from './slide.js';

const SEAT = 3;                  // how high the sled's seat is, its rider's pixels
const SPEED = 46;                // sledding speed, its pixels per second at the edge
const G = 300;                   // gravity, its pixels per second squared (a dropped companion's)
const POP = 10;                  // the little lift off an edge, its pixels per second upward
const SKID = 16;                 // how far it skids on after coming down from the air, its pixels
const SHORT = 14;                // a drop shorter than this (its pixels) is just a plop

// The sled facing right, its runners on the ground at (0, 0): wooden slats on red runners that curl
// up at the front.
const SLED = sprite(`
..............rr
.bBBBBBBBBBBBb..R
...R...R....R...R
.RRRRRRRRRRRRRRR.
`, { B: '#C08A4E', b: '#94643A', R: '#D3333D', r: '#A62530' }, -8, -4);
const SLED_LEFT = mirror(SLED);

// The sled as a prop under its rider's feet, turning with it (it tips nose down off an edge).
function sledProp(me, dir) {
  const k = { kind: 'sled', owner: me, alpha: 1 };
  k.draw = now => {
    const s = me.s, ctx = env.ctx, X = Math.round(me.x), feet = Math.round(me.y - me.jump + me.bob);
    ctx.save();
    ctx.globalAlpha = k.alpha;
    if (me.rot) { ctx.translate(X, feet); ctx.rotate(me.rot); ctx.translate(-X, -feet); }
    blit(dir > 0 ? SLED : SLED_LEFT, X, feet + SEAT * s, s, now, null);
    ctx.restore();
  };
  props.add(k);
  return k;
}

// Snow sprayed up from under the runners, behind it.
function spray(me, dir, strength = 1) {
  const s = me.s;
  fx.emit({ kind: 'square', x: me.x - dir * 8 * s, y: me.y - s, vx: -dir * rand(6, 14) * s * strength, vy: -rand(4, 10) * s * strength,
    g: 30 * s, life: rand(300, 500), size: rand(0.5, 0.9), color: pick(FLAKES), shrink: true, fade: 0.9 });
}

// Up onto the sled as it pops up under it, facing dir.
async function getOn(g, dir) {
  const me = g.me, s = me.s;
  setShape(me, 'side', 'side', dir);
  await wait(160, g);
  fx.puff(me.x, me.y - 2 * s, s, '#F4F8FF');
  const sled = sledProp(me, dir);
  await animate(240, g, t => { me.jump = SEAT * s * t + 4 * 2 * s * t * (1 - t); });
  me.jump = SEAT * s;
  pulse(me, 'sideSquash');
  return sled;
}

// Off the sled, which goes in a puff; facing you again.
async function getOff(g, sled) {
  const me = g.me, s = me.s;
  await animate(260, g, t => { me.jump = SEAT * s * (1 - t) + 4 * 2 * s * t * (1 - t); });
  me.jump = 0;
  fx.puff(me.x + me.face * 6 * s, me.y - 2 * s, s, '#F4F8FF');
  props.delete(sled);
  pulse(me, 'sideSquash');
  sprinkle(me, me.x, me.y - s, 3, 0.6);
  await wait(160, g);
}

// Through the air from where it is (moving vx, its pixels a second, starting up at `pop`) down onto
// the spot's surface, tipping nose down as it falls.
async function fly(g, spot, vx, pop, dir) {
  const me = g.me, s = me.s, x0 = me.x, y0 = me.y;
  let end = spotPoint(me, spot);
  me.rotAround = 'feet';
  for (const t0 = clockNow(); ;) {
    await tick(g);
    const t = (clockNow() - t0) / 1000;
    end = spotPoint(me, spot) || end;
    me.x = x0 + vx * t;
    me.y = Math.min(end.y, y0 - pop * s * t + 0.5 * G * s * t * t);
    me.rot = dir * clamp(Math.atan2(G * s * t - pop * s, Math.abs(vx) + 1) * 0.5, -0.25, 0.5);
    if (me.y >= end.y) break;
  }
  me.rot = 0;
}

// Down with a bump and a burst of snow, glides on to the spot if it's ahead, hops off, and goes the
// rest of the way (back) on its own.
async function landing(g, spot, sled, dir) {
  const me = g.me, s = me.s;
  for (let k = 0; k < 10; k++) spray(me, k % 2 ? dir : -dir, 0.9);
  await animate(180, g, t => { me.jump = SEAT * s + Math.sin(t * Math.PI) * 1.5 * s; });
  me.jump = SEAT * s;
  const end = spotPoint(me, spot), ledge = baseOf(spot);
  if (end && (end.x - me.x) * dir > 0) await glide(g, ledge, end.x, SPEED * 0.8);
  await getOff(g, sled);
  const pt = spotPoint(me, spot);
  if (pt && Math.abs(pt.x - me.x) > 1) await walkOn(ledge, pt.x, g);
  setShape(me, 'normal', 'front');
  await wait(160, g);
}

// From the surface it's on: on the sled, a push or two, and off the edge toward the spot.
async function sledOff(g, ledge, spot) {
  const me = g.me, p = me.pose, s = me.s, q = ledge.geom();
  let end = spotPoint(me, spot);
  if (!q || !end) return;
  // The edge toward the spot, or, when the spot is under this surface, the edge nearer to it.
  let dir = Math.sign(end.x - me.x) || me.face;
  if ((end.x - (dir > 0 ? q.x2 : q.x1)) * dir < 0) dir = end.x - q.x1 < q.x2 - end.x ? -1 : 1;
  const edge = () => { const e = ledge.geom(); return e ? (dir > 0 ? e.x2 : e.x1) : me.x; };
  const sled = await getOn(g, dir);
  try {
    // Two pushes with a twig, and away.
    const run = Math.abs(edge() - me.x), push = Math.min(run * 0.3, 6 * s);
    for (let k = 0; k < 2; k++) {
      const x0 = me.x;
      await animate(260, g, t => { p.armR = -0.6 + 0.9 * t; me.x = x0 + dir * push / 2 * easeOut(t); const e = ledge.geom(); if (e) me.y = e.y; });
      spray(me, dir, 0.5);
    }
    p.armR = 'side';
    const d0 = me.x, left = Math.abs(edge() - d0);
    await animate(Math.max(150, left / (SPEED * s) * 1000), g, t => {
      const e = ledge.geom(); if (e) me.y = e.y;
      me.x = d0 + (edge() - d0) * t * t;
      if (Math.random() < 0.4) spray(me, dir);
    });
    // Off the edge, aimed to come down a little before the spot and glide into it.
    end = spotPoint(me, spot) || end;
    const x0 = me.x, h = Math.max(1, end.y - me.y), T = (POP * s + Math.sqrt((POP * s) ** 2 + 2 * G * s * h)) / (G * s);
    const base = baseOf(spot).geom(), ahead = (end.x - x0) * dir;
    let land = ahead > 10 * s ? end.x - dir * Math.min(24 * s, ahead * 0.5) : x0 + dir * 10 * s;
    if (base) land = clamp(land, base.x1 + 8 * s, base.x2 - 8 * s);
    await fly(g, spot, (land - x0) / T, POP, dir);
    await landing(g, spot, sled, dir);
  } finally { props.delete(sled); }
}

// Dropped (or with no surface under it): the sled pops up under it in the air and it rides it down,
// skidding on a little the way there's more room (the spot moves along with it).
async function rideDown(g, spot) {
  const me = g.me, s = me.s, q = baseOf(spot).geom();
  let end = spotPoint(me, spot);
  if (!end || !q) return;
  const dir = q.x2 - end.x >= end.x - q.x1 ? 1 : -1;
  setShape(me, 'side', 'side', dir);
  me.pose.eyes = 'wide';
  fx.puff(me.x, me.y, s, '#F4F8FF');
  const sled = sledProp(me, dir);
  try {
    me.jump = SEAT * s;
    const x0 = me.x, y0 = me.y;
    for (const t0 = clockNow(); ;) {
      await tick(g);
      const t = (clockNow() - t0) / 1000;
      end = spotPoint(me, spot) || end;
      me.y = Math.min(end.y, y0 + 0.5 * G * s * t * t);
      me.x = x0 + (end.x - x0) * clamp((me.y - y0) / Math.max(1, end.y - y0), 0, 1);
      if (me.y >= end.y) break;
    }
    me.pose.eyes = 'center';
    if (spot.ledge === baseOf(spot) && spot.rest !== 'lean') spot.dx = clamp(end.x + dir * SKID * s, q.x1 + 9 * s, q.x2 - 9 * s) - q.x1;
    await landing(g, spot, sled, dir);
  } finally { props.delete(sled); }
}

// A short drop: down it plops with a puff of snow.
async function plop(g, spot) {
  const me = g.me, s = me.s, y0 = me.y, x0 = me.x;
  let end = spotPoint(me, spot);
  if (!end) return;
  const T = Math.sqrt(2 * Math.max(1, end.y - y0) / (G * s)) * 1000;
  await animate(T, g, t => { end = spotPoint(me, spot) || end; me.x = x0 + (end.x - x0) * t; me.y = y0 + (end.y - y0) * t * t; });
  pulse(me, 'squash');
  sprinkle(me, me.x, me.y - s, 6, 0.8);
  await wait(160, g);
}

export default {
  label: 'Sled ride',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);    // not down: another way up, or a jump
    const on = from?.geom();
    try {
      if (on && Math.abs(on.y - me.y) < 3 && me.x >= on.x1 - 2 && me.x <= on.x2 + 2) await sledOff(g, from, spot);
      else if (end.y - me.y < SHORT * me.s) await plop(g, spot);
      else await rideDown(g, spot);
    } finally {
      me.jump = 0; me.rot = 0; me.rotAround = 'feet';
      me.pose.armR = 'side';
    }
  },
};
