// Her chariot drawn by golden-horned deer, the hinds of Ceryneia. She raises her bow and calls; a
// glint of moonlight high in the sky, and the chariot comes gliding down out of it: a silver car
// curved like a crescent moon on one silver wheel, two hinds with golden antlers galloping on the
// air before it, silver sparkles streaming off the wheel and their hooves. It pulls up beside her
// and she steps aboard, takes the golden reins, and they climb away in a long arc, the team
// pitching with the climb, and glide down over the spot; the hinds rear as they rein in, she steps
// down, and the chariot gallops off up into the sky and fades into moonlight.
//
// The car is drawn in her own palette letters (V, v, x: the silver of her bow; G: gold), so it takes on
// her outfit; the hinds are deer.js's and the light is her outfit's (moonlight.js).

import { clockNow } from '../clock.js';
import { env, density, clamp, lerp, rand, pick, wait, animate, easeOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit, linePx } from '../pixels.js';
import { mixHex } from '../color.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { stepOver } from '../travel.js';
import { ride, roughLength } from './chariot.js';
import { drawDeer, deerColors, deerPoint } from './deer.js';
import { moonOf, flare, motes } from './moonlight.js';

// The car, facing right: a crescent lying on its back, its front horn high, open at the back where
// she stands. Columns are from her middle, rows from her feet (her floor is row 0).
const CAR = [
  '...........xV.',
  '..........xVv.',
  'x........xVv..',
  'Vx......xVVv..',
  'vVVGGGGGVVvx..',
  '.xvVVVVVvvx...',
  '..xxxxxxx.....',
];
const CAR_LEFT = -6, FLOOR = 4;                 // the car's left column, and the row she stands on
const WHEEL = { c: [0, 2], r: 3 };              // the wheel's middle (from her feet) and its radius
const TEAM = [[21, 3], [17, 3]];                // where each hind stands (far, near): x from her middle, the ground y from her feet
const POLE = [[6, 0], [12, -6]];                // from the car's front up to the near hind's chest
const HAND = [2, -5];                           // her hands, where the reins start
const SPAN = { l: -10, r: 34, t: -24, b: 8 };   // what's drawn lies within these, her pixels around her feet
const HOVER = 5, SPEED = 58;                    // how far above a surface it hangs, and its pixels per second through the air

// The wheel's pixels around its middle, its spokes turned by `turn`.
function wheelPx(turn, r = WHEEL.r) {
  const px = [];
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    const d = Math.hypot(x, y);
    if (d > r + 0.5) continue;
    if (d > r - 0.6) { px.push([x, y, '@x']); continue; }
    if (d < 1) { px.push([x, y, '@G']); continue; }
    if (Math.abs(Math.sin(2 * (Math.atan2(y, x) - turn))) * d < 0.6) px.push([x, y, '@v']);
  }
  return px;
}

// The whole chariot facing right, her feet at (x, y): the team and the pole (back), or the car,
// the wheel and the reins (front, in front of her).
function drawChariot(c, x, y, now, back) {
  const { s, look } = c, at = ([dc, dr]) => ({ x: x + dc * s, y: y + dr * s });
  if (back) {
    TEAM.forEach(([dc, dr], i) => {
      const d = { x: x + dc * s, y: y + dr * s, dir: 1, gait: 'gallop', phase: c.phase + i * 1.3, rot: 0, graze: false, s };
      drawDeer(d, s, i === 0 ? c.far : c.colors, now);
    });
    const a = at(POLE[0]), b = at(POLE[1]), len = Math.round(Math.hypot(b.x - a.x, b.y - a.y) / s);
    drawTurned(Array.from({ length: len }, (_, k) => [0, -k, k % 3 ? '@v' : '@x']), a.x, a.y, s, Math.atan2(b.x - a.x, a.y - b.y), look, now);
    return;
  }
  const car = [];
  CAR.forEach((row, r) => [...row].forEach((ch, k) => { if (ch !== '.') car.push([CAR_LEFT + k, r - FLOOR, '@' + ch]); }));
  blit(car, x, y, s, now, look);
  const w = at(WHEEL.c);
  blit(wheelPx(c.turn), w.x - s / 2, w.y - s / 2, s, now, look);
  if (c.reins) {                                              // the golden reins, from her hands to the near hind's mouth
    const near = { x: x + TEAM[1][0] * s, y: y + TEAM[1][1] * s, dir: 1, gait: 'gallop', phase: c.phase + 1.3, rot: 0, s };
    const mouth = deerPoint(near, 15.5, 5.5), bob = Math.round(Math.sin(c.phase) * 0.6);
    blit(linePx(HAND[0], HAND[1], Math.round((mouth.x - x) / s), Math.round((mouth.y - y) / s) + bob, c.gold), x, y, s, now, null);
  }
}

// A layer of the chariot drawn facing right into its own canvas, then put on the screen at its
// place: pitched with the climb (a smooth turn of the whole drawing) and mirrored to face left.
const canvases = { back: document.createElement('canvas'), front: document.createElement('canvas') };
function place(c, now, back) {
  const cv = canvases[back ? 'back' : 'front'], cx = cv.getContext('2d'), s = c.s, dpr = density();
  const w = (SPAN.r - SPAN.l) * s, h = (SPAN.b - SPAN.t) * s, ctx = env.ctx;
  cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx.clearRect(0, 0, w, h);
  env.ctx = cx;
  try { drawChariot(c, -SPAN.l * s, -SPAN.t * s, now, back); } finally { env.ctx = ctx; }
  ctx.save();
  ctx.translate(Math.round(c.x), Math.round(c.y));
  ctx.rotate(c.pitch);
  ctx.scale(c.dir, 1);
  ctx.imageSmoothingEnabled = Math.abs(c.pitch) > 0.002;
  ctx.drawImage(cv, SPAN.l * s, SPAN.t * s, w, h);
  ctx.restore();
}

// Where a point of the chariot ([col, row] from her feet, facing right) is on screen now.
function pointAt(c, dc, dr) {
  const X = c.dir * dc * c.s, Y = dr * c.s, cos = Math.cos(c.pitch), sin = Math.sin(c.pitch);
  return { x: c.x + X * cos - Y * sin, y: c.y + X * sin + Y * cos };
}

// Silver sparkles streaming off the wheel and the hooves as it goes.
function sparkle(c) {
  const { s, dir, light } = c;
  if (Math.random() < 0.7) {
    const q = pointAt(c, WHEEL.c[0] - rand(1, 3), WHEEL.c[1] + WHEEL.r);
    fx.emit({ kind: 'square', x: q.x, y: q.y, vx: -dir * rand(8, 18) * s, vy: rand(-3, 3) * s, life: rand(260, 460), size: rand(0.35, 0.65), color: pick(light.slice(0, 3)), shrink: true, fade: 0.9 });
  }
  if (Math.random() < 0.6) {
    const q = pointAt(c, TEAM[rand(0, 1) < 0.5 ? 0 : 1][0] + rand(-6, 6), TEAM[0][1]);
    fx.emit({ kind: 'square', x: q.x, y: q.y, vx: -dir * rand(6, 14) * s, vy: rand(-2, 2) * s, life: rand(220, 400), size: rand(0.3, 0.6), color: pick(light.slice(0, 3)), shrink: true, fade: 0.9 });
  }
}

// The chariot as a prop: the team and pole behind everyone, the car and wheel in front of her while she's in it. It
// gallops all the time it's there (faster with `speed`), the hinds' legs and the wheel going round.
function chariotProp(me, x, y, dir) {
  const colors = deerColors(me);
  const c = { kind: 'deerchariot', owner: me, x, y, s: me.s, dir, pitch: 0, phase: 0, turn: 0, speed: 1, look: me.look, alpha: 0, last: null,
    reins: false, inside: false, colors, far: Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, mixHex(v, 0.78)])),
    light: moonOf(me), gold: colors.G };
  c.draw = now => {
    const dt = c.last === null ? 0 : Math.min(0.05, (now - c.last) / 1000);
    c.last = now;
    c.phase += dt * 15 * c.speed; c.turn += dt * 9 * c.speed;
    if (dt > 0 && c.alpha > 0.3) sparkle(c);
    place(c, now, true);
    if (!c.inside) place(c, now, false);
  };
  c.drawFront = now => { if (c.inside) place(c, now, false); };
  props.add(c);
  return c;
}

export default {
  label: 'Deer chariot',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, W = env.W, dir = Math.sign(end.x - me.x) || (me.x > W / 2 ? -1 : 1), light = moonOf(me);
    // She raises her bow and calls; a glint of moonlight high in the sky.
    p.eyes = 'up'; p.armL = 'up';
    await wait(380, g);
    const sky = { x: clamp(me.x - dir * 60 * s, 20 * s, W - 20 * s), y: Math.max(-30 * s, me.y - 80 * s) };
    flare(me, sky.x, Math.max(10 * s, sky.y + 30 * s), light, { n: 18, speed: 13, arm: 3 });
    let c = chariotProp(me, sky.x, sky.y, dir);
    try {
      // Down it glides out of the sky and pulls up beside her, the hinds rearing.
      const stop = () => ({ x: me.x, y: me.y - HOVER * s });
      c.speed = 1.2;
      await ride(g, c, () => [sky, { x: sky.x + dir * 6 * s, y: stop().y - 8 * s }, { x: stop().x - dir * 30 * s, y: stop().y + 2 * s }, stop()], 1350,
        { ease: easeOut, rear: true, fn: t => { c.alpha = Math.min(1, t * 3); } });
      await animate(220, g, t => { c.pitch = lerp(c.pitch, 0, t); });
      p.armL = 'side'; p.eyes = dir > 0 ? 'right' : 'left';
      // Aboard, the golden reins in her hands.
      setShape(me, 'side', 'side', dir);
      await stepOver(g, c, true, () => ({ x: c.x, y: c.y }));
      setShape(me, 'side', 'side', dir);
      me.moving = true;
      c.reins = true;
      // Up and away in one long arc, and gliding in over the spot.
      const goal = () => { end = spotPoint(me, spot) || end; return { x: end.x, y: end.y - HOVER * s }; };
      const from = { x: c.x, y: c.y }, D = Math.abs(goal().x - from.x), charge = !!g.duel;
      const peak = Math.max(26 * s, Math.min(from.y, goal().y) - (charge ? 12 * s : clamp(D * 0.3 + 12 * s, 24 * s, 56 * s)));
      const arc = () => { const b = goal(); return [from, { x: lerp(from.x, b.x, 0.25), y: peak }, { x: lerp(from.x, b.x, 0.75), y: peak }, b]; };
      c.speed = charge ? 1.9 : 1.4;
      const sway = () => { me.bob = Math.round(Math.sin(clockNow() / 120) * 0.5 * s); if (Math.random() < 0.25) motes(me, c.x - dir * 8 * s, c.y, light, { n: 1, spread: 2 }); };
      await ride(g, c, arc, clamp(roughLength(arc()) / (SPEED * (charge ? 2 : 1) * s), charge ? 0.8 : 1.6, 3.6) * 1000, { rider: me, rear: true, fn: sway });
      await animate(200, g, t => { c.pitch = lerp(c.pitch, 0, t); me.rot = c.pitch; });
      me.bob = 0; me.rot = 0;
      c.reins = false;
      // Down onto the spot.
      await stepOver(g, c, false, () => spotPoint(me, spot), spotScale(me, spot));
      // The chariot gallops off up into the sky and fades into moonlight.
      const off = { x: c.x, y: c.y }, away = c.dir;
      c.speed = 1.6;
      await ride(g, c, () => [off, { x: off.x + away * 20 * s, y: off.y - 4 * s }, { x: off.x + away * 44 * s, y: off.y - 26 * s }, { x: off.x + away * 60 * s, y: off.y - 56 * s }], 1100,
        { ease: t => t * t, fn: t => { c.alpha = 1 - Math.max(0, (t - 0.6) / 0.4); } });
      flare(me, c.x + away * 16 * s, c.y - 6 * s, light, { n: 16, speed: 12, arm: 3 });
      props.delete(c); c = null;
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
      await wait(200, g);
    } finally {
      if (c) props.delete(c);
      me.bob = 0; me.rot = 0;
      Object.assign(p, { armL: 'side' });
    }
  },
};
