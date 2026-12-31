// Up in its own steam (Mocha), its way to somewhere far. The steam gathers over the mug into a picture, as it does now
// and then, but this time it's a hot-air balloon, all cream and milk foam, and it holds: the mug hangs under it as the basket.
// It goes the way a balloon does: slowly straight up, until it's higher than where it wants to go, then the breeze takes it
// across. It's warm up there and it's so very early. It nods off, the coffee cools, the balloon goes limp and hangs over like
// a nightcap, and down they come. Just above the ground it's wide awake, and one big puff catches them.

import { env, wait, animate, lerp, clamp, clockNow, hash, isCurrent, pick, rand, easeInOut, easeOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { ceiling } from '../world.js';
import { blendHex } from '../color.js';
import { linePx, blit } from '../pixels.js';
import * as fx from '../particles.js';
import { bodyPoint } from './snooze.js';
import { billow, brew, brim } from './mugparts.js';
import { onSpot, placeOn, settingOff } from './footing.js';

const SLOW = 1.75;                               // how much longer than anybody else would it takes on its way up, across and down: a balloon drifts (not in a duel)
const HALF = 9, TALL = 21, LINES = 5;            // the balloon: half its width, its height, and how long the lines down to the mug are (its pixels)
const SQUAT = 7;                                 // close under the top of the screen it gets flat against that, down to so many rows
const WIDEST = 0.58;                             // how far up it's widest, 0..1
const GORES = 7;                                 // the stripes that show of it
const FOAM = '#FFFDF7';                          // milk
const CLEAR = 22, OFF = 12;                      // how far above the higher of the two places it crosses: going up or across, and going down (its pixels)
const LOW = 3, CAUGHT = 11, HOVER = 7;           // how far above its place the puff catches it, how far up that takes it, and where it lets go of the balloon
const PUFF = 900, SWAY = 460;                    // how long the catching takes, and how slowly it swings, ms
const calm = t => t * t * (3 - 2 * t);

// A value on its way through [when, value] pairs, gently from each to the next.
function along(t, stops) {
  const i = stops.findIndex(([at]) => t < at);
  if (i === 0) return stops[0][1];
  if (i < 0) return stops.at(-1)[1];
  const [t0, a] = stops[i - 1], [t1, b] = stops[i];
  return lerp(a, b, easeInOut((t - t0) / (t1 - t0)));
}
// How wide it is from its neck (0) to its top (1). Limp (0..1), what air it has is all at its top.
const bulge = (u, limp) => (u < WIDEST ? lerp(0.3, 1, Math.sin(u / WIDEST * Math.PI / 2) ** (1 + 2 * limp)) : Math.sqrt(1 - ((u - WIDEST) / (1 - WIDEST)) ** 2));

// Its squares, [col, row, how far round it that is: -1..1] from the middle of its neck, whichever way it bends.
function squares({ wide, high, limp, dir }, now) {
  const n = Math.round(TALL * high), spine = [], out = [];
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, bend = dir * limp * 2.3 * Math.min(1, u / 0.7) ** 1.4;
    spine.push({ x, y, cos: Math.cos(bend), sin: Math.sin(bend), w: Math.max(1, HALF * wide * bulge(u, limp) + 0.4 * Math.sin(now / 260 + i * 0.8)) });
    x += Math.sin(bend); y -= Math.cos(bend);
  }
  const reach = Math.ceil(HALF * wide) + 1, [l, r, t, b] = [Math.min, Math.max].flatMap(f => [f(...spine.map(q => q.x))]).concat([Math.min, Math.max].map(f => f(...spine.map(q => q.y))));
  for (let row = Math.floor(t - reach); row <= b + (limp ? reach : 0); row++) for (let col = Math.floor(l - reach); col <= r + reach; col++) {
    let near = null, best = Infinity;
    for (const q of spine) { const d = (col - q.x) ** 2 + (row - q.y) ** 2; if (d < best) { best = d; near = q; } }
    const dx = col - near.x, dy = row - near.y, side = dx * near.cos + dy * near.sin, past = dx * near.sin - dy * near.cos;
    if (Math.abs(side) <= near.w && (near !== spine[0] || past > -0.75) && (near !== spine.at(-1) || past < 0.5)) out.push([col, row, side / (near.w + 0.5)]);
  }
  return out;
}

// wide, high: how full it is each way (1: full). limp: 0..1, how far it hangs over, to `dir`. gone: 0..1 how much of it has
// come apart again.
export function balloonProp(me) {
  const o = { kind: 'steamballoon', owner: me, wide: 0, high: 0, limp: 0, dir: 1, gone: 0, dx: 0, drawFront(now) {
    if (TALL * o.high < 2) return;
    const s = me.s, ctx = env.ctx, a = ctx.globalAlpha, at = brim(me), [milky, , coffee] = brew(me), cream = blendHex(FOAM, milky, 0.34), edge = blendHex(FOAM, coffee, 0.42);
    // (Its lines go round a hat. Where there is little room above the mug they are shorter, and then the balloon is flatter, too.)
    const hat = Math.max(0, -(me.rig?.hatTop ?? 0) - me.shape.bh - me.shape.leg), room = Math.floor((at.y - (ceiling() ?? 0)) / s) - hat;
    const line = clamp(room - Math.round(TALL * o.high), 1, LINES), flat = Math.max(SQUAT, room - line) / TALL, lines = line + hat, x = Math.round(at.x / s + o.dx), y = Math.round(at.y / s) - lines - Math.round(o.gone * 9);
    const all = squares({ ...o, high: Math.min(o.high, flat) }, now), key = (c, r) => c * 1000 + r, has = new Set(all.map(([c, r]) => key(c, r)));
    if (!o.gone && o.high > 0.4) for (const side of [-1, 1]) {
      const q = bodyPoint(me, [(me.shape.bw - 1) / 2 + side * 4, 0]);
      blit(linePx(Math.round(q.x / s), Math.round(q.y / s), x + side * 2, y, blendHex(FOAM, coffee, 0.75)), 0, 0, s, now, null);
    }
    for (const [c, r, round] of all) {
      if (hash(c, r, 7) < o.gone) continue;
      const rim = !has.has(key(c - 1, r)) || !has.has(key(c + 1, r)) || !has.has(key(c, r - 1)) || !has.has(key(c, r + 1));
      const gore = Math.floor((Math.asin(clamp(round, -1, 1)) / Math.PI + 0.5) * GORES);
      ctx.fillStyle = rim ? edge : gore % 2 ? cream : FOAM;
      ctx.globalAlpha = a * (1 - o.gone) * (rim ? 0.85 : 0.94);
      ctx.fillRect((x + c) * s, (y + r) * s, s, s);
    }
    ctx.globalAlpha = a;
  } };
  props.add(o);
  return o;
}

// All around it, and it stays behind as the mug shoots up out of it.
function bigPuff(me) {
  const { s } = me, at = brim(me), coffee = brew(me)[2], inks = [0.06, 0.16, 0.26].map(k => blendHex(FOAM, coffee, k));
  for (let i = 0; i < 18; i++) {
    const turn = i * 2.4, v = rand(5, 15);
    fx.emit({ kind: 'square', x: at.x + 3 * s * Math.cos(turn), y: at.y + 4 * s + 2 * s * Math.sin(turn), vx: v * s * Math.cos(turn), vy: (0.6 * v * Math.sin(turn) - 2) * s, life: rand(480, 900), size: rand(1.8, 3.4), color: pick(inks), shrink: true, fade: 0.9 });
  }
}

export default {
  label: 'Steam balloon',
  size: 'big',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), stood = placeOn(from, me.x, me.y), dir = Math.sign(end.x - me.x) || 1, air = balloonProp(me);
    air.dir = dir;
    try {
      setShape(me, 'normal', 'front');
      await settingOff(g, from, stood, async g => {
        p.variant = 'thin'; p.eyes = 'up';
        await wait(250, g);
        p.variant = 'still';
        await animate(1150, g, t => { air.high = easeOut(t); air.wide = easeInOut(t); });
        pulse(me, 'squash');
        await wait(250, g);
      });
      const { x, y } = stood(), wide = Math.abs(end.x - x) / s0, least = s => (me.shape.bh + me.shape.leg) * s;
      // How high it crosses, and how high over its place it is `n` pixels up. (Never higher than the screen, unless it goes there: across
      // with something of the balloon under the screen's top, too.)
      const cruise = () => { const top = Math.min(y, end.y); return Math.max(top - (end.y - y > 26 * s0 ? OFF : CLEAR) * s0, Math.min(top, (ceiling() ?? 0) + least(s0) + (SQUAT + 2) * s0)); };
      const over = n => Math.max(end.y - n * me.s, Math.min(end.y, least(me.s)));
      const slow = me.hurry ? 1 : SLOW;
      // The three parts of its way, in ms. Each begins before the last one is over, so that it goes round the corners.
      const up = slow * clamp(700 + 17 * (y - cruise()) / s0, 1000, 2900), across = slow * clamp(250 + 8 * wide, 250, 2200), down = slow * clamp(800 + 10 * (end.y - cruise()) / s0, 1000, 2000);
      const crosses = up - 0.35 * Math.min(up, across), sinks = crosses + across - 0.3 * Math.min(across, down), caught = sinks + down, nods = sinks - 0.25 * across;
      let puffed = false, zed = 0;
      me.rotAround = 'top';
      await animate(caught + PUFF, g, t => {
        end = spotPoint(me, spot) || end;
        const ms = t * (caught + PUFF), part = (from, long) => clamp((ms - from) / long, 0, 1), sleeps = ms > nods && ms < caught, after = part(caught, PUFF);
        me.s = after ? s1 : s0;
        me.x = lerp(x, end.x, calm(part(crosses, across)));
        me.y = after ? over(along(after, [[0, LOW], [0.45, CAUGHT], [1, HOVER]]))
          : lerp(lerp(y, cruise(), calm(part(0, up))), Math.max(over(LOW), cruise()), calm(part(sinks, down)));
        const limp = after ? 1 - part(caught, 180) : calm(part(nods, caught - nods)), full = along(after, [[0, 0], [0.3, 1], [0.9, 0]]);
        me.rot = 0.06 * Math.sin(ms / SWAY) * (1 - 0.6 * limp) + dir * 0.2 * limp;
        Object.assign(air, { wide: 1 - 0.26 * limp + 0.3 * full, high: 1 - 0.14 * limp + 0.1 * full, limp, dx: 0.7 * Math.sin(ms / SWAY + 1) });
        p.eyes = sleeps ? 'sleep' : after ? (after < 0.6 ? 'wide' : 'down') : ms > nods - 450 ? 'down' : 'center';
        if (sleeps && clockNow() > zed) { zed = clockNow() + 750; const q = brim(me); fx.zed(q.x + 5 * me.s, q.y - me.s, me.s); }
        if (after && after < 0.6) billow(me); else p.variant = 'still';
        if (after && !puffed) { puffed = true; bigPuff(me); }
      });
      const drop = Math.max(0, end.y - me.y);
      Object.assign(me, { s: s1, rot: 0, rotAround: 'feet' });
      const there = onSpot(g, spot);
      await animate(600, there, t => { me.jump = drop * (1 - calm(t)); air.gone = t * 0.5; });
      me.jump = 0;
      pulse(me, 'squash');
      p.eyes = 'closed'; p.variant = 'thin';
      await animate(400, there, t => { air.gone = 0.5 + t * 0.5; });
    } finally {
      props.delete(air);
      if (isCurrent(g)) Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
      Object.assign(p, { variant: null, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
  },
};
