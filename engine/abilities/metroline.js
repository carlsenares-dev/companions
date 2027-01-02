// Taking the metro (Coo). Pigeons in big cities really do: on at one station, off at another, no ticket. A line
// draws itself across the screen the way it looks on the map, straight and at 45 degrees, with a ring for each
// station. Its one little carriage rolls in, the door slides open, she hops in and looks out of the window all the
// way. There's a stop in the middle on longer trips. It isn't hers.
//
// The line is read anew from both ends every frame, so it keeps up with a window that moves. Only when one has moved
// are the squares it goes over worked out again: a line across a big screen has thousands.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, chance, pick, easeOut, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { mixHex } from '../color.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';

const LINES = ['#E5484D', '#F2A81D', '#2FA66A', '#2F86E0', '#9A5BD6', '#F0719B'];
const SPEED = 72;                       // riding, her pixels per second

// The way from a to b as a map draws it: straight, at 45 degrees, and straight again. at(u) is the point
// u (0..1) along it, and `length` how long it is (screen pixels).
export function mapWay(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, w = Math.abs(dx), h = Math.abs(dy), sx = Math.sign(dx) || 1, sy = Math.sign(dy) || 1;
  const mid = w >= h ? [{ x: a.x + sx * (w - h) / 2, y: a.y }, { x: b.x - sx * (w - h) / 2, y: b.y }]
    : [{ x: a.x + dx / 2, y: a.y + sy * w / 2 }, { x: a.x + dx / 2, y: b.y - sy * w / 2 }];
  const pts = [a, ...mid, b], lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y)), length = lens.reduce((x, y) => x + y, 0);
  const at = u => {
    let left = clamp(u, 0, 1) * length, i = 0;
    while (i < 2 && left > lens[i]) left -= lens[i++];
    const k = lens[i] ? left / lens[i] : 0;
    return { x: lerp(pts[i].x, pts[i + 1].x, k), y: lerp(pts[i].y, pts[i + 1].y, k) };
  };
  return { at, length };
}

const RING = ['.###.', '#ooo#', '#ooo#', '#ooo#', '.###.'];
// The squares a way goes over, in order: [x, y, first, last], from which to which of its `n` steps it's in each.
function squaresOf(way, s) {
  const a = way.at(0), n = Math.max(1, Math.ceil(way.length / (s * 0.5))), list = [];
  let was = null;
  for (let i = 0; i <= n; i++) {
    const p = way.at(i / n), x = Math.round(a.x + Math.round((p.x - a.x) / s) * s), y = Math.round(a.y + (Math.round((p.y - a.y) / s) - 2) * s);
    if (was && was[0] === x && was[1] === y) was[3] = i; else list.push(was = [x, y, i, i]);
  }
  return { n, list };
}
// The line on the screen: `from` to `to` (0..1) of its way, and its stations, [where on it, how big (0..1)].
export function lineProp(me, way, color, s) {
  const line = { kind: 'metroline', owner: me, layer: -1, from: 0, to: 0, stations: [] };
  let squares = null, of = null;
  line.draw = () => {
    const ctx = env.ctx, w = way(), a = w.at(0), b = w.at(1), ends = [a.x, a.y, b.x, b.y].join();
    if (of !== ends) { squares = squaresOf(w, s); of = ends; }
    const from = Math.floor(line.from * squares.n), to = line.to * squares.n;
    ctx.fillStyle = color;
    for (const [x, y, first, last] of squares.list) if (last >= from && first <= to) ctx.fillRect(x, y, 2 * s, 2 * s);
    for (const st of line.stations) if (st.k > 0.3) {
      const p = w.at(st.u), u = Math.max(1, Math.round(s * st.k));
      blit(RING.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 2, r - 3, ch === '#' ? color : '#FFFFFF']]))), p.x, p.y - s, u, clockNow(), null);
    }
  };
  props.add(line);
  return line;
}

// ---------- the carriage ----------
// 24 by 17 of her pixels, its (0, 0) at the middle of its rails. A lit room behind her, its side in front of her with
// a big window, and the door under that window, which slides back.
const W = 24, H = 17, HOLE = { c0: 10, c1: 21, r0: 3, r1: 9 }, DOOR_TO = 14;
const PANE = '#BFE6FF', IN = 2;         // (IN: how high its floor is, her pixels)
function shellPixels(color, door, dir) {
  const light = mixHex(color, 1.28), dark = mixHex(color, 0.74), px = [];
  for (let r = 0; r < H - 1; r++) {
    const inset = r === 0 ? 3 : r === 1 ? 1 : 0;
    for (let c = inset; c < W - inset; c++) {
      if (c >= HOLE.c0 && c <= HOLE.c1 && r >= HOLE.r0) {
        if (r <= HOLE.r1) continue;                                                    // the window
        if (r <= DOOR_TO && c > HOLE.c0 + (HOLE.c1 - HOLE.c0) * (1 - door)) continue;   // the door, as far as it's open
      }
      const small = c >= 3 && c <= 7 && r >= 4 && r <= 8;                              // a little window at the back
      const tag = small ? (r - c === 1 || r - c === 0 ? '#F4FBFF' : PANE)
        : r <= 1 ? light : r === 11 ? '#FFFFFF' : r >= H - 3 ? dark
        : c === W - 2 && r >= 12 && r <= 13 ? '#FFF3A8' : (c === HOLE.c0 - 1 || c === HOLE.c1 + 1) && r >= HOLE.r0 && r <= DOOR_TO ? dark : color;
      px.push([c, r, tag]);
    }
  }
  for (const c of [3, 4, 5, 17, 18, 19]) px.push([c, H - 1, '#3B3F4B'], [c, H - 2, '#3B3F4B']);
  return px.map(([c, r, t]) => [dir > 0 ? c - W / 2 : W / 2 - 1 - c, r - H, t]);
}
// inside: whether she's in it, and seen through its window and its door; else it stands behind her.
function carProp(me, color, dir) {
  const car = { kind: 'metrocar', owner: me, x: me.x, y: me.y, s: me.s, door: 0, alpha: 0, bob: 0, inside: false };
  let made = null, madeFor = null;
  const at = () => [car.x, car.y - 2 * car.s + car.bob];
  car.draw = now => {
    const [x, y] = at(), s = car.s, c0 = dir > 0 ? HOLE.c0 - W / 2 : W / 2 - 1 - HOLE.c1, w = HOLE.c1 - HOLE.c0 + 1;
    const ctx = env.ctx, X = Math.round(x), Y = Math.round(y);
    ctx.fillStyle = '#FFF0C9'; ctx.fillRect(X + c0 * s, Y + (HOLE.r0 - H) * s, w * s, (DOOR_TO - HOLE.r0 + 1) * s);
    ctx.fillStyle = '#F3D9A0'; ctx.fillRect(X + c0 * s, Y + (HOLE.r1 + 1 - H) * s, w * s, s);
    if (!car.inside) side(now);
  };
  car.drawFront = now => { if (car.inside) side(now); };
  function side(now) {
    const key = Math.round(car.door * 13), [x, y] = at();
    if (madeFor !== key) { made = shellPixels(color, car.door, dir); madeFor = key; }
    blit(made, x, y, car.s, now, null);
    // The pane: a slanting shine, so it reads as glass.
    const ctx = env.ctx, c0 = dir > 0 ? HOLE.c0 - W / 2 : W / 2 - 1 - HOLE.c1, a = ctx.globalAlpha;
    ctx.globalAlpha = a * 0.4; ctx.fillStyle = '#FFFFFF';
    for (let r = 0; r < 5; r++) ctx.fillRect(Math.round(x) + (c0 + 5 - r) * car.s, Math.round(y) + (HOLE.r0 + r - H) * car.s, 2 * car.s, car.s);
    ctx.globalAlpha = a;
  }
  props.add(car);
  return car;
}

export default {
  label: 'Takes metro',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s, a = { x: me.x, y: me.y };
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face || 1, color = pick(LINES), s1 = spotScale(me, spot);
    const way = () => mapWay(a, end = spotPoint(me, spot) || end);
    let line = null, car = null;
    try {
      // The map draws itself, station to station.
      setShape(me, 'side', 'side', dir);
      line = lineProp(me, way, color, s);
      const here = { u: 0, k: 0 }, there = { u: 1, k: 0 };
      line.stations.push(here, there);
      await animate(160, g, t => { here.k = t; });
      await animate(clamp(way().length / (300 * s), 0.25, 0.8) * 1000, g, t => { line.to = easeInOut(t); });
      await animate(140, g, t => { there.k = t; });
      // In rolls the carriage, and the door opens.
      car = carProp(me, color, dir);
      await animate(380, g, t => { car.alpha = Math.min(1, t * 2); car.x = a.x - dir * 8 * s * (1 - easeOut(t)); });
      await animate(170, g, t => { car.door = t; });
      if (chance(0.4)) await say(g, 'All aboard!', 700);
      pulse(me, 'sideSquash');
      await animate(200, g, t => { me.jump = s * (IN * t + 2 * 4 * t * (1 - t)); if (t > 0.5) { car.inside = true; p.legs = 'none'; } });
      me.jump = IN * s;
      await animate(170, g, t => { car.door = 1 - t; });
      // Along the line, swaying, looking out.
      const long = way().length / s, stop = long > 80, ms = clamp(long / SPEED, 0.8, 3.4) * 1000 * (me.hurry ? 0.6 : 1);
      if (stop) line.stations.push({ u: 0.5, k: 1 });
      const ride = (from, to, time) => animate(time, g, t => {
        const u = lerp(from, to, easeInOut(t)), q = way().at(u), clack = Math.sin(u * long / 3.2);
        me.s = Math.round(lerp(s, s1, clamp((u - 0.4) / 0.2, 0, 1))); car.s = me.s;
        Object.assign(car, { x: q.x, y: q.y, bob: clack > 0.75 ? -Math.max(1, Math.round(me.s * 0.4)) : 0 });
        Object.assign(me, { x: q.x, y: q.y, jump: IN * me.s, bob: car.bob });
        line.from = u;
        for (const st of line.stations) if (st.u < u - 0.06) st.k = Math.max(0, st.k - 0.08);   // (behind her the line is gone)
        p.variant = Math.sin(u * long / 9) > 0.55 ? 'lead' : null;
      });
      if (stop) {
        await ride(0, 0.5, ms * 0.55);
        fx.star(car.x, car.y - 20 * me.s, 380);
        p.variant = 'lead'; await wait(260, g);
        p.variant = 'trail2'; await wait(300, g);
        p.variant = null; await wait(140, g);
      }
      await ride(stop ? 0.5 : 0, 1, stop ? ms * 0.55 : ms);
      // Her stop.
      Object.assign(me, { x: end.x, y: end.y, bob: 0 });
      car.bob = 0; p.variant = null;
      await animate(170, g, t => { car.door = t; });
      car.inside = false; p.legs = 'stand';
      await animate(220, g, t => { me.jump = me.s * (IN * (1 - t) + 2 * 4 * t * (1 - t)); });
      me.jump = 0;
      const x0 = car.x;
      await animate(420, g, t => { car.door = Math.max(0, 1 - t * 2.4); car.x = x0 + dir * 12 * me.s * t * t; car.alpha = 1 - t * t; there.k = 1 - t; });
    } finally {
      if (line) props.delete(line);
      if (car) props.delete(car);
      Object.assign(me, { jump: 0, bob: 0 });
      Object.assign(p, { variant: null, legs: 'stand' });
    }
    turnTo(me, dir);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
