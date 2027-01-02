// Rolling in a blaze, Firefox's way of going far: it tucks in its arms and legs and spins up on
// the spot like a wheel revving, kicking up dust while flames start licking off it, then shoots
// off in a long arc, a blazing ball wrapped in fire with a comet's tail of flames and embers. It
// comes down short of the spot, rolls the rest of the way while the fire dies down into smoke,
// and settles upright.
//
// The fire is drawn around the ball on every frame (fireRing), longest on the side it trails;
// other fiery abilities can use it too.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, easeInOut, easeOut, animate, rand, pick, hash } from '../core.js';
import { spotPoint, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { groundLift } from './roll.js';

export const FIRE = ['#FFF6B0', '#FFD84A', '#FF9B1F', '#F05A12', '#C9301A'];
const SMOKE = ['#8E8A86', '#B3AEA8', '#6F6A66'];
const DUST = ['#E9E2D8', '#D8CFC2'];
const SPEED = 75;                      // its pixels per second in the air: fast
const ROLL = 16;                       // how far it rolls on after touching down, in its pixels

// How far its body's middle is above its feet, in its pixels (where companion.js turns it
// around 'center').
const middleRow = me => -me.shape.leg - me.shape.bh / 2;

// The middle of its body on screen (where a ball turns around).
export function middleOf(me) {
  return { x: me.x, y: me.y - me.jump + me.bob + middleRow(me) * me.s };
}

// Flames all around the ball, `heat` (0..1) how big, flickering, longest away from the way it's
// going (dx, dy). Drawn behind it on its own pixel grid, so only the rim of fire shows.
export function fireRing(me) {
  const ring = { kind: 'fireRing', owner: me, heat: 0, dx: 1, dy: 0, draw(now) {
    if (ring.heat <= 0.02) return;
    const s = me.s, ctx = env.ctx, X = Math.round(me.x), Y = Math.round(me.y - me.jump + me.bob), m = middleRow(me);
    const R = Math.max(me.shape.bw, me.shape.bh) / 2, reach = Math.ceil(R + 10), beat = Math.floor(now / 70);
    const len = Math.hypot(ring.dx, ring.dy) || 1, ux = ring.dx / len, uy = ring.dy / len;
    for (let j = Math.floor(m - reach); j <= Math.ceil(m + reach); j++) {
      for (let i = -reach; i <= reach; i++) {
        const x = i + 0.5, y = j + 0.5 - m, d = Math.hypot(x, y);
        if (d < R - 1.5) continue;
        const back = Math.max(0, -(x * ux + y * uy) / d);                      // 1 straight behind it
        const flicker = 0.55 + 0.45 * hash(Math.round(Math.atan2(y, x) * 5) + 50, 7, beat);
        const k = (d - (R - 1.5)) / (ring.heat * (3 + 7 * back * back) * flicker);
        if (k > 1) continue;
        ctx.fillStyle = FIRE[Math.min(FIRE.length - 1, Math.floor(k * FIRE.length))];
        ctx.fillRect(X + i * s, Y + j * s, s, s);
      }
    }
  } };
  props.add(ring);
  return ring;
}

// A flame or an ember flying off it, behind (dx, dy: the way it's going).
function trail(me, dx, dy, smoke = false) {
  const s = me.s, c = middleOf(me), len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const R = Math.max(me.shape.bw, me.shape.bh) / 2;
  fx.emit({ kind: 'square', x: c.x - ux * R * s + rand(-2, 2) * s, y: c.y - uy * R * s + rand(-2, 2) * s,
    vx: -ux * rand(6, 14) * s + rand(-2, 2) * s, vy: -uy * rand(6, 14) * s - rand(2, 6) * s,
    life: rand(260, 520), size: rand(0.6, 1.1), color: smoke ? pick(SMOKE) : pick(FIRE), shrink: true, fade: smoke ? 0.6 : 1 });
}

export default {
  label: 'Fire roll',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, s = me.s, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1, R = Math.max(me.shape.bw, me.shape.bh) / 2 * s;
    const ring = fireRing(me);
    ring.dx = dir;
    Object.assign(p, { legs: 'none', armL: 'none', armR: 'none', eyes: dir > 0 ? 'right' : 'left' });
    me.rotAround = 'center';
    try {
      // Spinning up on the spot, faster and faster, dust flying and the fire catching.
      let spin = 0, last = clockNow();
      await animate(700, g, t => {
        const now = clockNow(), dt = (now - last) / 1000; last = now;
        spin += dir * (2 + 22 * t * t) * dt;
        me.rot = spin;
        me.jump = groundLift(me, me.rot) * s;
        ring.heat = easeOut(t) * 0.7;
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x - dir * rand(2, 5) * s, y: me.y - s, vx: -dir * rand(8, 18) * s, vy: -rand(4, 10) * s,
          g: 40 * s, life: rand(250, 400), size: rand(0.5, 0.8), color: pick(DUST), shrink: true, fade: 0.9 });
        if (t > 0.4 && Math.random() < 0.4) trail(me, dir, 0);
      });
      // Off it shoots: a long arc up over both ends and down to just short of the spot.
      const geoAt = () => baseOf(spot).geom();
      const touch = () => { const q = geoAt(), e = spotPoint(me, spot) || end; return q ? { x: clamp(e.x - dir * ROLL * s, q.x1 + R, q.x2 - R), y: q.y } : e; };
      const x0 = me.x, y0 = me.y, j0 = me.jump;
      let land = touch();
      const dist = Math.hypot(land.x - x0, land.y - y0), dur = clamp(dist / (SPEED * s), 0.7, 1.9) * 1000;
      const down = land.y > y0 + 10 * s;                          // going down needs little lift
      const peak = Math.min(y0, land.y) - (down ? 4 * s : clamp(dist * 0.25, 10 * s, 32 * s));
      let px = me.x, py = me.y;
      ring.heat = 1;
      await animate(dur, g, t => {
        land = touch();
        me.x = lerp(x0, land.x, easeInOut(t));
        me.y = t < 0.5 ? lerp(y0, peak, easeOut(t * 2)) : lerp(peak, land.y, (t - 0.5) * 2 * ((t - 0.5) * 2));
        me.jump = j0 * (1 - t) + groundLift(me, me.rot) * s * t;
        const vx = me.x - px, vy = me.y - py; px = me.x; py = me.y;
        if (Math.hypot(vx, vy) > 0.1) { ring.dx = vx; ring.dy = vy; }
        me.rot += dir * Math.max(0.12, Math.hypot(vx, vy) / R * 1.3);
        trail(me, ring.dx, ring.dy);
        if (Math.random() < 0.5) trail(me, ring.dx, ring.dy);
      });
      // Touchdown: a squash and a spray of sparks, then it rolls on to the spot as the fire dies.
      pulse(me, 'squash');
      fx.burst(me.x, me.y - s, s, FIRE, 12, 12, 30, 420);
      fx.burst(me.x, me.y, s, DUST, 6, 6, 0, 320);
      ring.dx = dir; ring.dy = 0;
      const xa = me.x;
      await animate(clamp(Math.abs((spotPoint(me, spot) || end).x - xa) / (30 * s), 0.35, 0.8) * 1000, g, t => {
        const q = geoAt(), e = spotPoint(me, spot) || end;
        const x = lerp(xa, e.x, easeOut(t));
        me.rot += (x - me.x) / R;
        me.x = x; if (q) me.y = q.y;
        me.jump = groundLift(me, me.rot) * s;
        ring.heat = 1 - t;
        if (Math.random() < 0.35) trail(me, dir, 0, t > 0.4);
      });
      ring.heat = 0;
      // Upright again, with a last puff of smoke.
      const r0 = me.rot, r1 = Math.round(r0 / (2 * Math.PI)) * 2 * Math.PI;
      await animate(220, g, t => { me.rot = lerp(r0, r1, t); me.jump = groundLift(me, me.rot) * s; });
      for (let i = 0; i < 6; i++) trail(me, 0, 1, true);
    } finally {
      props.delete(ring);
      me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
    }
    pulse(me, 'squash');
  },
};
