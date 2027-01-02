// By letter train (Termi), its way to somewhere far. It types SL, which isn't quite what it meant, and there it
// is: rails out of = signs lay themselves over to where it's going, a wagon types itself in under its feet and a
// steam engine in front of it, and off it goes, puffing o and O, its wheels spinning / - \ |. Behind the last sign
// the train falls into its letters, one after the other, and Termi hops off.
//
// Straight across, the rails are one long curve that sets off level and arrives level. Where that would be too
// steep they go up in two: out to the side, and from there back, as a train does on a mountain, the engine pushing.

import { env, wait, tick, animate, clamp, clockNow, isCurrent, easeInOut, rand } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { hopTo } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { commandLine, putAway, letterPx } from './commandline.js';
import { onSpot, placeOn, settingOff } from './footing.js';

// The engine and the wagon, going right: * is where a wheel turns. A letter stands on a tile of dark screen, 4 by 6
// of its font's pixels.
const ENGINE = ['___    U ', '|O|  ~ H ', '|_|=====D', '(*)-(*)->'], WAGON = ['[______]', '-(*)(*)-'];
const COL = 4, ROW = 6, CHIMNEY = 7.5;                 // (the chimney's middle: so many letters from the engine's back end)
const RIDE = 2 * ROW + 1;                              // how high over the rails the wagon's floor is
const REST = 4 * COL + 1;                              // half a wagon: so far the rails go on at both ends
const SPIN = ['|', '/', '-', '\\'], TURNED = { '(': ')', ')': '(', '[': ']', ']': '[', '>': '<', D: '(' };
const facing = (art, dir) => (dir > 0 ? art : art.map(row => [...row].reverse().map(ch => TURNED[ch] ?? ch).join('')));
// What it puffs: o and O.
const STEAM = '#8E8E9A', BIG_O = letterPx('O').map(([c, r]) => [c - 1, r - 4, STEAM]), SMALL_O = [[-1, -1], [0, 0], [1, -1], [0, -2]].map(q => [...q, STEAM]);
const STEPS = 48;
// How far it is by t (both 0..1): it takes a moment to get going, and to stop.
const pace = t => (t < 0.2 ? t * t / 0.32 : t > 0.8 ? 1 - (1 - t) * (1 - t) / 0.32 : (t - 0.1) / 0.8);

// A stretch of rails from a to b that sets off and arrives level: its length and at(d), the point so far along it
// ({ x, y, angle }, the angle of the rails there); level on both sides of it.
function stretch(a, b) {
  const h = (b.x - a.x) * 0.42, pts = [], sg = Math.sign(b.x - a.x) || 1;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS, m = 1 - t;
    const x = m * m * m * a.x + 3 * m * m * t * (a.x + h) + 3 * m * t * t * (b.x - h) + t * t * t * b.x, y = (m * m * m + 3 * m * m * t) * a.y + (3 * m * t * t + t * t * t) * b.y;
    pts.push({ x, y, d: i ? pts[i - 1].d + Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y) : 0 });
  }
  const len = pts[STEPS].d;
  return { len, sg, at(d) {
    if (d <= 0) return { x: a.x + sg * d, y: a.y, angle: 0 };
    if (d >= len) return { x: b.x + sg * (d - len), y: b.y, angle: 0 };
    let i = 1;
    while (pts[i].d < d) i++;
    const p = pts[i - 1], q = pts[i], f = (d - p.d) / (q.d - p.d || 1);
    return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, angle: Math.atan2((q.y - p.y) * sg, Math.max(1e-6, (q.x - p.x) * sg)) };
  } };
}

// The whole line from a to b: one stretch or two, and which way the engine looks (dir) all the time.
export function lay(a, b, s) {
  const dx = b.x - a.x, dy = Math.abs(b.y - a.y);
  if (Math.abs(dx) >= 0.85 * dy) return { dir: Math.sign(dx) || 1, legs: [stretch(a, b)] };
  const dir = (a.x + b.x) / 2 < env.W / 2 ? 1 : -1, out = Math.max(0.5 * dy, 26 * s), far = dir > 0 ? Math.max(a.x, b.x) + out : Math.min(a.x, b.x) - out;
  const turn = { x: clamp(far, 20 * s, Math.max(20 * s, env.W - 20 * s)), y: (a.y + b.y) / 2 };
  return { dir, legs: [stretch(a, turn), stretch(turn, b)] };
}

export default {
  label: 'Letter train',
  size: 'big',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s, u = Math.max(1, Math.round(s0 * 0.45));
    let end = spotPoint(me, spot);
    if (!end) return;
    const from = placeOn(start, me.x, me.y), route = () => lay({ x: laid.x, y: laid.y - 3 * u }, { x: end.x, y: end.y - 3 * u }, s0);
    let laid = from(), line = route();
    // Where the ride is: on which stretch, how far along it; the rails that are there (from, to: 0..1 of all of
    // them); how many letters of the train there are; those that have fallen off.
    const ride = { leg: 0, d: 0, laid: 0, gone: 0, typed: 0, rolled: 0, fallen: new Set() };
    const cars = [{ art: facing(WAGON, line.dir), k: 0 }, { art: facing(ENGINE, line.dir), k: (WAGON[0].length + ENGINE[0].length) / 2 * COL * u + 2 * COL * u }];
    let count = 0;
    for (const car of cars) { car.cells = car.art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === ' ' ? [] : [{ ch, r, c }]))); for (const q of car.cells) q.i = count++; }
    // Where something `k` in front of Termi is (by the way the engine looks).
    const at = k => { const leg = line.legs[ride.leg]; return leg.at(ride.d + (leg.sg === line.dir ? k : -k)); };
    const point = (q, x, y) => ({ x: q.x + x * Math.cos(q.angle) - y * Math.sin(q.angle), y: q.y + x * Math.sin(q.angle) + y * Math.cos(q.angle) });
    const ink = (tag, now) => me.look.color(tag, 0, 0, now);
    const corner = (car, q) => [(q.c - car.art[0].length / 2) * COL * u, (q.r - car.art.length) * ROW * u];
    const letterOf = q => (q.ch === '*' ? SPIN[((Math.floor(ride.rolled / (5 * u)) * line.dir) % 4 + 4) % 4] : q.ch);
    const rails = { kind: 'letterRails', owner: me, layer: -1, draw(now) {
      const ctx = env.ctx, all = line.legs.reduce((w, l) => w + l.len, 0) + 2 * REST * u, step = 5 * u;
      ctx.fillStyle = ink('@L', now);
      let before = REST * u;
      line.legs.forEach((leg, i) => {
        const from = i ? 0 : -REST * u, to = leg.len + (i === line.legs.length - 1 ? REST : ENGINE[0].length * COL + REST) * u;
        for (let d = Math.ceil(from / step) * step; d <= to; d += step) {
          const share = Math.min(1, (before + d) / all);
          if (share > ride.laid || share < ride.gone) continue;
          const q = leg.at(d);
          ctx.save();
          ctx.translate(Math.round(q.x), Math.round(q.y));
          ctx.rotate(q.angle);
          ctx.fillRect(-1.5 * u, 0, 3 * u, u); ctx.fillRect(-1.5 * u, 2 * u, 3 * u, u);
          ctx.restore();
        }
        before += leg.len;
      });
    } };
    const train = { kind: 'letterTrain', owner: me, drawFront(now) {
      const ctx = env.ctx, dark = ink('@D', now), light = ink('@P', now);
      for (const car of cars) {
        const q = at(car.k), here = car.cells.filter(cell => cell.i < ride.typed && !ride.fallen.has(cell.i));
        ctx.save();
        ctx.translate(Math.round(q.x), Math.round(q.y));
        ctx.rotate(q.angle);
        ctx.fillStyle = dark;
        for (const cell of here) { const [x, y] = corner(car, cell); ctx.fillRect(Math.round(x) - u, y - u, (COL + 1) * u, (ROW + 1) * u); }
        ctx.fillStyle = light;
        for (const cell of here) { const [x, y] = corner(car, cell); for (const [c, r] of letterPx(letterOf(cell))) ctx.fillRect(Math.round(x) + c * u, y + r * u, u, u); }
        ctx.restore();
      }
    } };
    // A letter comes off the train and falls, tile and all.
    const drop = (car, cell) => {
      if (cell.i >= ride.typed || ride.fallen.has(cell.i)) return;
      ride.fallen.add(cell.i);
      const now = clockNow(), [x, y] = corner(car, cell), q = point(at(car.k), x + 2 * u, y + 3 * u), dark = ink('@D', now), light = ink('@P', now);
      const art = [...Array(35).keys()].map(i => [i % 5 - 2, Math.floor(i / 5) - 3, dark]).concat(letterPx(letterOf(cell)).map(([c, r]) => [c - 1, r - 2, light]));
      fx.emit({ kind: 'sprite', art, x: q.x, y: q.y, vx: line.dir * rand(1, 9) * s0, vy: -rand(2, 13) * s0, g: 60 * s0, life: rand(420, 760), scale: u });
    };
    let puffed = 0;
    const steam = () => {
      const now = clockNow();
      if (now < puffed || ride.fallen.size) return;
      puffed = now + 170;
      const car = cars[1], n = car.art[0].length, c = line.dir > 0 ? CHIMNEY : n - CHIMNEY, q = point(at(car.k), (c - n / 2) * COL * u, -(car.art.length * ROW + 2) * u);
      const [puff, scale] = Math.random() < 0.5 ? [BIG_O, 2 * u] : [SMALL_O, Math.ceil(1.5 * u)];
      fx.emit({ kind: 'sprite', art: puff, x: q.x, y: q.y, vx: -line.dir * rand(1, 5) * s0, vy: -rand(6, 10) * s0, life: rand(700, 1100), scale, wobble: true });
    };
    // Termi on its wagon; and where it comes from and where it's going, which may have moved.
    const aboard = (up = 1) => {
      const q = at(0), f = point(q, 0, -RIDE * u * up);
      me.x = f.x; me.y = f.y; me.rot = q.angle * up;
    };
    const look = () => {
      const to = spotPoint(me, spot) || end, off = from();
      if (Math.max(Math.abs(to.x - end.x), Math.abs(to.y - end.y), Math.abs(off.x - laid.x), Math.abs(off.y - laid.y)) < 0.5) return;
      end = to; laid = off;
      const next = route();
      if (next.dir === line.dir && next.legs.length === line.legs.length) line = next;
    };
    const typing = commandLine(me), there = onSpot(g, spot);
    try {
      await settingOff(g, start, from, async g => {
        p.eyes = 'up';
        await typing.open(g);
        await typing.type(g, 'SL', 150);
        await wait(150, g);
        await typing.enter(g);
      });
      p.eyes = 'wide';
      props.add(rails); props.add(train);
      // The rails lay themselves, the train is typed: first the wagon, right under its feet.
      const first = cars[0].cells.length;
      me.rotAround = 'feet';
      await animate(850, g, t => {
        look();
        ride.laid = easeInOut(clamp(t * 1.15, 0, 1));
        ride.typed = Math.floor(t * count);
        aboard(clamp(ride.typed / first, 0, 1));
        if (t > 0.35 && typing.k) typing.k = Math.max(0, typing.k - 0.2);
      });
      ride.laid = 1; ride.typed = count;
      typing.done();
      p.eyes = line.dir > 0 ? 'right' : 'left';
      await animate(120, g, () => { look(); aboard(); });

      // Off it goes, chuff by chuff.
      const all = line.legs.reduce((w, l) => w + l.len, 0), time = clamp(all / (48 * s0) * 1000, 1900, 3800);
      p.armL = p.armR = 'up';
      for (let i = 0; i < line.legs.length; i++) {
        ride.leg = i;
        const t0 = clockNow(), ms = time * line.legs[i].len / all, before = i ? line.legs[0].len : 0;
        for (let t = 0; t < 1;) {
          await tick(g);
          look();
          t = Math.min(1, (clockNow() - t0) / ms);
          const leg = line.legs[i], d = leg.len * pace(t), chuff = Math.floor(clockNow() / 90) % 2;
          ride.rolled += (d - ride.d) * leg.sg * line.dir;
          ride.d = d;
          aboard();
          if (chuff) me.y -= Math.max(1, Math.round(u / 2));
          me.s = i === line.legs.length - 1 && t > 0.6 ? spotScale(me, spot) : s0;
          ride.gone = clamp((before + d) / (all + 2 * REST * u) - 0.02, 0, 1);
          steam();
          // Past the last sign its letters come off, the first ones first.
          if (leg.sg === line.dir && i === line.legs.length - 1) {
            const car = cars[1];
            for (const cell of car.cells) if (d + car.k + line.dir * (corner(car, cell)[0] + 2 * u) > leg.len + REST * u) drop(car, cell);
          }
        }
        if (i < line.legs.length - 1) { pulse(me, 'squash'); ride.d = line.legs[i].len; await wait(160, g); ride.d = 0; }
      }
      // There. All that's left of it falls down, and Termi hops off.
      p.armL = p.armR = 'side'; p.eyes = 'wide';
      ride.laid = 0;
      for (const car of cars) for (const cell of car.cells) drop(car, cell);
      me.rot = 0;
      await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
      pulse(me, 'squash');
      p.eyes = 'closed';
      await wait(280, there);
    } finally {
      props.delete(rails); props.delete(train);
      putAway(g, typing);
      if (isCurrent(g)) { me.rot = 0; Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' }); }
    }
    setShape(me, 'normal', 'front');
    await wait(100, there);
  },
};
