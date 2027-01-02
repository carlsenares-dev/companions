// The chariot of the sun, which Apollo drives across the sky (as Helios does): he raises his hand to
// the sky and the sun blazes out up there; out of it comes his chariot, a golden car on a wheel that
// is itself a little sun, its rays turning, drawn by two pale golden horses whose manes, tails and
// hooves burn with sunlight. It pulls up beside him, the horses rearing, and he steps aboard and
// drives it the sun's way: up in one long, high arc and down again over the spot, a blaze of light
// around the team and a wake of golden sparks behind the wheel. He steps down, and the chariot
// climbs away into the sky and is gone in a flash of sunlight.
//
// The horses, their gallop, the pitch with the climb and the curve it rides are Ares's war chariot's
// (chariot.js: chariotProp, ride, roughLength); the car, the sun wheel, the coats and the light are
// his own, in the colors of the outfit he wears (apollosun.js).

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, wait, animate, easeOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { stepOver } from '../travel.js';
import { chariotProp, ride, roughLength, pointAt } from './chariot.js';
import { rays, sparkle } from './sunlight.js';
import { sunOf, sunProp } from './apollosun.js';

// The car, facing right: a golden box with a panel in his mantle's color and a curled front rail,
// open at the back. Row 6 is its floor, where he stands; columns are from his middle.
const CAR = [
  '..........jY.',
  '.........gGj.',
  '.........GPg.',
  'gGGGGGGGgGPPg',
  'GYYYYYYYGPPPg',
  'gPPPPPPPPPPPg',
  '.ggggggggggg.',
];
const CAR_LEFT = -7, FLOOR = 6;
const CAR_PX = CAR.flatMap((row, r) => [...row].flatMap((ch, k) => (ch === '.' ? [] : [[CAR_LEFT + k, r - FLOOR, '@' + ch]])));
const WHEEL = { c: [-2, 1], r: 4 };            // the wheel's middle (from his feet) and its radius
const HOVER = 6;                               // how far above a surface it hangs, so the wheel stays clear
const SPEED = 58;                              // its pixels per second through the air, about

// The wheel, a little sun: a white-hot hub, six golden spokes turned by `turn`, sunlight between
// them and a deep gold rim.
function wheelPx(turn, sun) {
  const px = [], { r } = WHEEL;
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    const d = Math.hypot(x, y);
    if (d > r + 0.5) continue;
    if (d > r - 0.6) { px.push([x, y, sun[3]]); continue; }
    if (d < 1) { px.push([x, y, sun[0]]); continue; }
    const a = Math.atan2(y, x) - turn, near = Math.abs(Math.sin(3 * a)) * d;
    px.push([x, y, near < 0.6 ? sun[2] : sun[1]]);
  }
  return px;
}

// The front layer (in front of him): the car, and the wheel with its rays turning round it.
function drawCar(c, x, y, now) {
  const s = c.s;
  blit(CAR_PX, x, y, s, now, c.look);
  const w = { x: x + WHEEL.c[0] * s, y: y + WHEEL.c[1] * s };
  rays(c.owner, w.x, w.y, WHEEL.r, 0.6 + 0.25 * Math.sin(now / 140), c.fire, now);
  blit(wheelPx(c.turn, c.fire), w.x - s / 2, w.y - s / 2, s, now, null);
}

// A plain hex color for blending (a skin's color can be another kind; then a warm white).
const warm = col => (/^#[0-9A-Fa-f]{6}$/.test(col) ? col : '#FFF2B0');

// A blaze of light around the whole team, behind everyone, following the chariot.
function blazeProp(c) {
  const prop = { kind: 'sunblaze', owner: c.owner, alpha: 0, draw(now) {
    const s = c.s, q = pointAt(c, 9, -8), R = 34 * s * (1 + 0.04 * Math.sin(now / 180)), ctx = env.ctx;
    const glow = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, R);
    glow.addColorStop(0, warm(c.fire[1])); glow.addColorStop(1, warm(c.fire[1]) + '00');
    ctx.save();
    ctx.globalAlpha *= 0.32 * c.alpha;
    ctx.fillStyle = glow;
    ctx.fillRect(q.x - R, q.y - R, 2 * R, 2 * R);
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}

// The wake of sunlight behind the wheel as it flies: sparks that hang a moment and fade.
function wake(c) {
  const s = c.s, q = pointAt(c, WHEEL.c[0] - WHEEL.r, WHEEL.c[1] + rand(-2, 2));
  fx.emit({ kind: 'square', x: q.x, y: q.y, vx: -c.dir * rand(1, 4) * s, vy: rand(-1, 1) * s, life: rand(500, 900), size: rand(0.4, 0.8), color: pick(c.fire.slice(0, 3)), shrink: true, fade: 0.9 });
}

export default {
  label: 'Sun chariot',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, W = env.W, dir = Math.sign(end.x - me.x) || (me.x > W / 2 ? -1 : 1);
    const sun = sunOf(me), coat = [blendHex(warm(sun[2]), '#FFFFFF', 0.35), blendHex(warm(sun[1]), '#FFFFFF', 0.35), '#FFFFFF'];
    const far = coat.map(k => blendHex(k, warm(sun[3]), 0.3));       // the far horse a deeper gold (not darker: pale gold goes olive)
    // He raises his hand to the sky, and high up there the sun blazes out.
    p.eyes = 'up'; p.armL = 'up';
    const sky = { x: clamp(me.x - dir * 60 * s, 20 * s, W - 20 * s), y: Math.max(16 * s, me.y - 78 * s) };
    const disk = sunProp(me, { x: sky.x, y: sky.y, r: 1, rays: 0, alpha: 0 });
    let c = null, blaze = null;
    try {
      await animate(560, g, t => { disk.alpha = Math.min(1, t * 2); disk.r = 1 + 5 * easeOut(t); disk.rays = t; });
      sparkle(me, sky.x, sky.y, 14, 14);
      // Out of it drives the chariot, sweeping down to pull up beside him, the horses rearing.
      c = chariotProp(me, sky.x, sky.y + 4 * s, dir, { coat, far, fire: sun, car: drawCar, hands: [4, -6] });
      blaze = blazeProp(c);
      c.speed = 1.2;
      const stop = () => ({ x: me.x, y: me.y - HOVER * s }), from = { x: c.x, y: c.y };
      await ride(g, c, () => [from, { x: from.x + dir * 6 * s, y: stop().y - 8 * s }, { x: stop().x - dir * 34 * s, y: stop().y + 2 * s }, stop()], 1350,
        { ease: easeOut, rear: true, fn: t => { c.alpha = Math.min(1, t * 3); disk.alpha = 1 - t; disk.r = 6 - 3 * t; } });
      props.delete(disk);
      await animate(220, g, t => { c.pitch = lerp(c.pitch, 0, t); });
      p.armL = 'side'; p.eyes = dir > 0 ? 'right' : 'left';
      // Aboard, facing the way.
      setShape(me, 'side', 'side', dir);
      await stepOver(g, c, true, () => ({ x: c.x, y: c.y }));
      setShape(me, 'side', 'side', dir);
      me.moving = true;
      c.reins = true;
      Object.assign(p, { armR: 'side', eyes: dir > 0 ? 'right' : 'left' });
      // The sun's way: up in one long high arc, and down over the spot.
      const goal = () => { end = spotPoint(me, spot) || end; return { x: end.x, y: end.y - HOVER * s }; };
      const start = { x: c.x, y: c.y }, b0 = goal(), D = Math.abs(b0.x - start.x), charge = !!g.duel;
      const lift = charge ? 14 * s : clamp(D * 0.35 + 14 * s, 28 * s, 64 * s);
      const peak = Math.max(26 * s, Math.min(start.y, b0.y) - lift);
      const arc = () => { const b = goal(); return [start, { x: lerp(start.x, b.x, 0.2), y: peak }, { x: lerp(start.x, b.x, 0.8), y: peak }, b]; };
      const ms = charge ? clamp(roughLength(arc()) / (SPEED * 2 * s), 0.9, 1.8) : clamp(roughLength(arc()) / (SPEED * s), 1.6, 3.8);
      c.speed = charge ? 1.9 : 1.4;
      await ride(g, c, arc, ms * 1000, { rider: me, rear: true, fn: () => {
        me.bob = Math.round(Math.sin(clockNow() / 110) * 0.5 * s);
        if (Math.random() < 0.9) wake(c);
        if (Math.random() < 0.08) { const q = pointAt(c, rand(-6, 30), rand(-20, 2)); fx.star(q.x, q.y, 420); }
      } });
      await animate(200, g, t => { c.pitch = lerp(c.pitch, 0, t); me.rot = c.pitch; });
      me.bob = 0; me.rot = 0;
      c.reins = false;
      // Down onto the spot.
      await stepOver(g, c, false, () => spotPoint(me, spot), spotScale(me, spot));
      // The chariot climbs away into the sky and is gone in a flash of sunlight.
      const off = { x: c.x, y: c.y }, away = c.dir;
      c.speed = 1.6;
      await ride(g, c, () => [off, { x: off.x + away * 20 * s, y: off.y - 6 * s }, { x: off.x + away * 40 * s, y: off.y - 30 * s }, { x: off.x + away * 54 * s, y: off.y - 60 * s }], 1100,
        { ease: t => t * t, fn: t => { c.alpha = 1 - Math.max(0, (t - 0.65) / 0.35); wake(c); } });
      const flash = pointAt(c, 10, -8);
      sparkle(me, flash.x, flash.y, 18, 14);
      props.delete(c); props.delete(blaze); c = blaze = null;
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
      await wait(200, g);
    } finally {
      props.delete(disk);
      if (c) props.delete(c);
      if (blaze) props.delete(blaze);
      Object.assign(p, { armL: 'side' });
      me.bob = 0; me.rot = 0;
    }
  },
};
