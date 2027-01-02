// The sea god's chariot: a great golden scallop shell drawn by two hippocampi, galloping on a road
// of water through the air. It raises its trident and calls; a stream of water comes pouring down
// out of the sky and the chariot comes galloping down it, the sea horses' manes streaming, and
// pulls up beside it on a swirl of foam. It steps in and takes the reins, and they ride: the road of
// water runs out ahead of the team in a high arc and falls away behind them as rain, the chariot
// pitching with the climb and the dive. Over the spot they rein in; it steps down, and the chariot
// gallops off up into the sky and is gone in a burst of spray.
//
// The hippocampi are hippocampi.js's, the shell is in its own gold ("G", "Y", "g" of its look) and
// the water is its outfit's sea (water.js).

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { letterColor } from './fire.js';
import { waterOf, stream, splash, drops, bezier } from './water.js';
import { drawHippocampus, hippoColors } from './hippocampi.js';
import { drawTurned } from './weapons.js';
import { stepOver } from '../travel.js';

const TEAM = [[12, -13], [16, -15]];      // where each hippocampus's chest is (near, far), from the rider's feet, facing right
const HAND = [3, -6];                      // the rider's hands (where the reins start)
const HOVER = 5;                           // how far above a surface it hangs
const SPEED = 50;                          // its pixels per second through the air, about

// The shell's pixels around the rider's feet, facing right ([col, row, color]): its fan of gold
// ribs rising behind the rider (back), or its bowl in front of the rider's legs with a curl of foam
// under it (front).
function shellPx(gold, water, now, back) {
  const [Y, G, g] = gold, px = [];
  if (back) {
    for (let ang = 0; ang < 26; ang++) {                                     // rib by rib
      const a = Math.PI * (0.55 + ang / 26 * 0.55), rib = ang % 3 === 0;
      for (let k = 3; k <= 9; k++) px.push([Math.round(-4 + Math.cos(a) * k), Math.round(-1 - Math.sin(a) * k), k === 9 ? Y : rib ? g : G]);
    }
    return px;
  }
  for (let c = -7; c <= 7; c++) for (let r = -3; r <= 2; r++) {
    if (Math.hypot(c / 7.5, (r + 3) / 5.5) > 1) continue;
    px.push([c, r, r === -3 ? Y : (c + 20) % 3 === 0 ? g : G]);
  }
  for (let c = -8; c <= 8; c++) px.push([c, 3 + Math.round(Math.sin(c * 0.9 + now / 90)), Math.sin(c * 1.7 - now / 70) > 0.2 ? water[0] : water[1]]);
  return px;
}

// The chariot as two props: the team behind everyone, the shell in front of its rider, once he's
// in it. c: { x, y (the rider's feet), dir, pitch, phase, speed, alpha, reins, inside }.
function chariot(me, x, y, dir) {
  const s = me.s, colors = hippoColors(me), water = waterOf(me), gold = ['Y', 'G', 'g'].map((k, i) => letterColor(me, k) || ['#FFF1A6', '#F4C02E', '#B5800F'][i]);
  const c = { x, y, dir, pitch: 0, phase: 0, speed: 1, alpha: 0, reins: false, inside: false, last: null };
  // A point of the chariot ([col, row] from the rider's feet, facing right) on screen, pitched.
  c.at = (dc, dr) => { const X = c.dir * dc * s, Y = dr * s, cos = Math.cos(c.pitch), sin = Math.sin(c.pitch); return { x: c.x + X * cos - Y * sin, y: c.y + X * sin + Y * cos }; };
  // Pixels of the chariot drawn turned with its pitch as one smooth piece, mirrored facing left.
  const paint = (px, now) => drawTurned(c.dir > 0 ? px : px.map(([dc, dr, color]) => [-dc, dr, color]), c.x, c.y, s, c.pitch, null, now);
  const team = { kind: 'seachariot', owner: me, alpha: 1, draw(now) {
    const dt = c.last === null ? 0 : Math.min(0.05, (now - c.last) / 1000), ctx = env.ctx, a = ctx.globalAlpha;
    c.last = now; c.phase += dt * 15 * c.speed;
    if (c.alpha <= 0) return;
    ctx.globalAlpha = a * c.alpha;
    paint(shellPx(gold, water, now, true), now);           // the shell's fan, behind its rider
    [1, 0].forEach(i => {                                  // the far one first
      const q = c.at(...TEAM[i]);
      drawHippocampus(q.x, q.y, s, { dir: c.dir, pitch: c.pitch * c.dir, phase: c.phase + i * 1.3, colors: i ? { ...colors, K: colors.k, k: colors.water[4] } : colors, now });
    });
    if (c.reins) {                                         // the reins, from its hands to the near one's mouth
      const h = c.at(...HAND), m = c.at(TEAM[0][0] + 10, TEAM[0][1] + 5), n = Math.ceil(Math.hypot(m.x - h.x, m.y - h.y) / s);
      ctx.fillStyle = '#3A2414';
      for (let k = 0; k <= n; k++) ctx.fillRect(Math.round(lerp(h.x, m.x, k / n) - s / 2), Math.round(lerp(h.y, m.y, k / n) + Math.sin(Math.PI * k / n) * s * 0.8 - s / 2), s, Math.max(1, Math.round(s / 2)));
    }
    if (!c.inside) paint(shellPx(gold, water, now, false), now);
    ctx.globalAlpha = a;
    if (dt > 0 && Math.random() < 0.7) {                   // spray off the hooves and the shell
      const q = c.at(rand(-8, 22), rand(0, 3));
      fx.emit({ kind: 'square', x: q.x, y: q.y, vx: -c.dir * rand(6, 14) * s, vy: rand(-2, 4) * s, g: 50 * s, life: rand(260, 420), size: rand(0.5, 0.85), color: pick(water.slice(0, 3)), fade: 1 });
    }
  } };
  const shell = { kind: 'seachariot', owner: me, alpha: 1, drawFront(now) {
    if (c.alpha <= 0 || !c.inside) return;
    const ctx = env.ctx, a = ctx.globalAlpha;
    ctx.globalAlpha = a * c.alpha;
    paint(shellPx(gold, water, now, false), now);
    ctx.globalAlpha = a;
  } };
  props.add(team); props.add(shell);
  c.remove = () => { props.delete(team); props.delete(shell); };
  return c;
}

const roughLength = ([a, b, cc, d]) => (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(cc.x - b.x, cc.y - b.y) + Math.hypot(d.x - cc.x, d.y - cc.y) + Math.hypot(d.x - a.x, d.y - a.y)) / 2;

// The chariot along a curve (curve(): its control points, read live), pitching with its climb
// and dive, on a road of water that runs out ahead of it and falls away behind. rider: who rides
// it (it moves along, leaning with it). fn(t) runs alongside.
async function ride(g, c, road, curve, ms, { ease = easeInOut, rider = null, fn = () => {} } = {}) {
  let last = { x: c.x, y: c.y };
  road.path = t => bezier(...curve(), t);
  road.from = 0; road.to = 0;
  await animate(ms, g, t => {
    const k = ease(t), q = bezier(...curve(), k), dx = q.x - last.x, dy = q.y - last.y;
    const want = Math.hypot(dx, dy) > 0.2 ? c.dir * clamp(Math.atan2(dy, Math.abs(dx)), -0.3, 0.3) : c.pitch;
    c.pitch = lerp(c.pitch, want, 0.12);
    c.x = q.x; c.y = q.y; last = q;
    road.to = Math.min(1, k + 0.2); road.from = Math.max(0, k - 0.15);
    if (rider) { rider.x = c.x; rider.y = c.y; rider.rot = c.pitch; }
    fn(t);
  });
}

export default {
  label: 'Sea chariot',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, W = env.W, dir = Math.sign(end.x - me.x) || (me.x > W / 2 ? -1 : 1), water = waterOf(me);
    // It raises its trident and calls; water pours down out of the sky.
    p.eyes = 'up'; p.armR = 'up';
    await wait(380, g);
    const sky = { x: clamp(me.x - dir * 60 * s, 20 * s, W - 20 * s), y: Math.max(-30 * s, me.y - 70 * s) };
    // The road of water, along the curve it's riding (lane.path, set by ride), under the team.
    const lane = stream(me, t => (lane.path ? lane.path(t) : sky), water, { w: 3 });
    const c = chariot(me, sky.x, sky.y, dir);
    let gone = false;
    try {
      // Down it gallops out of the sky and pulls up beside it on a swirl of foam.
      const stop = () => ({ x: me.x - dir * 4 * s, y: me.y - HOVER * s });
      c.speed = 1.3;
      await ride(g, c, lane, () => [sky, { x: sky.x + dir * 10 * s, y: stop().y - 30 * s }, { x: stop().x - dir * 30 * s, y: stop().y }, stop()], 1500,
        { ease: easeOut, fn: t => { c.alpha = Math.min(1, t * 3); } });
      await animate(240, g, t => { c.pitch = lerp(c.pitch, 0, t); lane.from = lerp(lane.from, 1, t); });
      splash(me, c.x, me.y, water, 0.8);
      p.armR = 'side'; p.eyes = dir > 0 ? 'right' : 'left';
      // Aboard: a hop up into the shell, turning to face the way.
      setShape(me, 'side', 'side', dir);
      await stepOver(g, c, true, () => ({ x: c.x, y: c.y }));
      setShape(me, 'side', 'side', dir);                        // (a hop lands facing you)
      me.moving = true;
      c.reins = true;
      Object.assign(p, { armR: 'hold', armL: 'hold', eyes: dir > 0 ? 'right' : 'left' });
      const streaming = t => { const now = clockNow(); me.bob = Math.round(Math.sin(now / 110) * 0.5 * s); p.tail = 0.9 + Math.sin(now / 130) * 0.2; };
      // Off in a high arc, the road of water running out ahead and falling away behind as rain.
      const goal = () => { end = spotPoint(me, spot) || end; return { x: end.x, y: end.y - HOVER * s }; };
      const from = { x: c.x, y: c.y }, b0 = goal(), D = Math.hypot(b0.x - from.x, b0.y - from.y), charge = !!g.duel;
      const peak = Math.max(24 * s, Math.min(from.y, b0.y) - (charge ? 14 * s : clamp(D * 0.3 + 12 * s, 24 * s, 54 * s)));
      const arc = () => { const b = goal(); return [from, { x: lerp(from.x, b.x, 0.2), y: peak }, { x: lerp(from.x, b.x, 0.8), y: peak }, b]; };
      c.speed = charge ? 1.9 : 1.5;
      const ms = clamp(roughLength(arc()) / (SPEED * (charge ? 2 : 1) * s), 1.4, 3.6) * 1000;
      await ride(g, c, lane, arc, ms, { rider: me, fn: t => {
        streaming(t);
        if (Math.random() < 0.6) { const q = lane.path(Math.max(0, lane.from - 0.02)); drops(me, q.x, q.y, water, { n: 1, speed: 6, up: 0 }); }
      } });
      await animate(220, g, t => { c.pitch = lerp(c.pitch, 0, t); me.rot = c.pitch; lane.from = lerp(lane.from, 1, t); });
      me.bob = 0; p.tail = 0; me.rot = 0;
      c.reins = false;
      Object.assign(p, { armR: 'side', armL: 'side' });
      // Down onto the spot.
      await stepOver(g, c, false, () => spotPoint(me, spot), spotScale(me, spot));
      // The chariot gallops off up into the sky and is gone in a burst of spray.
      const off = { x: c.x, y: c.y }, away = c.dir;
      c.speed = 1.6;
      await ride(g, c, lane, () => [off, { x: off.x + away * 20 * s, y: off.y - 4 * s }, { x: off.x + away * 44 * s, y: off.y - 26 * s }, { x: off.x + away * 58 * s, y: off.y - 54 * s }], 1100,
        { ease: t => t * t, fn: t => { c.alpha = 1 - Math.max(0, (t - 0.65) / 0.35); } });
      fx.burst(c.x + away * 14 * s, c.y - 8 * s, s, [water[0], water[0], water[1], water[2]], 22, 14, 10, 560);
      fx.star(c.x + away * 14 * s, c.y - 10 * s, 500);
      c.remove(); props.delete(lane); gone = true;
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
      await wait(200, g);
    } finally {
      if (!gone) { c.remove(); props.delete(lane); }
      Object.assign(p, { tail: 0, armL: 'side', armR: 'side' });
      me.bob = 0; me.rot = 0;
    }
  },
};
