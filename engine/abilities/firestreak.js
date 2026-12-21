// A streak of fire across the sky, the phoenix's way to somewhere far: it crouches with flames
// licking up round it, bursts into fire and shoots off its surface, wings folded tight and burning
// white-hot, a long tail of fire streaming behind it, arcs high over to the spot and comes down in
// a burst of flame that leaves the ground burning a moment. Up, down or across.
//
// The fire is its own (fire.js): each of its outfits streaks across in its own colors.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, wait, animate } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { fireOf, ballPx, burning, pillar } from './fire.js';
import { touchDown } from './firewings.js';

const SPEED = 110;              // its pixels per second through the sky
const TRAIL = 340;              // ms its tail of fire lasts behind it

// Its middle on screen, as last drawn.
const middle = me => (me.bbox ? { x: (me.bbox.l + me.bbox.r) / 2, y: (me.bbox.t + me.bbox.b) / 2 } : { x: me.x, y: me.y - 8 * me.s });

// The tail of fire behind it, drawn behind everyone: a ball of fire at each place it was over the
// last TRAIL ms, big and white-hot just behind it, small and deep red at the end.
function trailProp(me, fire) {
  const points = [];
  const prop = { kind: 'firetrail', owner: me, alpha: 1, points, draw(now) {
    while (points.length && now - points[0].t > TRAIL) points.shift();
    const ctx = env.ctx, s = me.s;
    for (const q of points) {
      const a = (now - q.t) / TRAIL, r = (1 - a) * 4.5 + 0.5;
      ctx.globalAlpha = prop.alpha * (1 - a * a);
      const hot = [fire[Math.min(4, Math.round(a * 3))], ...fire.slice(Math.min(3, Math.round(a * 3)))];
      blit(ballPx(r, hot, now), q.x - s / 2, q.y - s / 2, s, now, null);
    }
    ctx.globalAlpha = 1;
  } };
  props.add(prop);
  return prop;
}

// Burning white-hot: its colors blended toward its brightest flame, flickering.
export const ablaze = (fire, k) => c => (c[0] === '#' ? blendHex(c.slice(0, 7), fire[0].slice(0, 7), k * (0.75 + 0.25 * Math.sin(clockNow() / 40))) : c);

export default {
  label: 'Streaks across the sky in fire',
  async travel(spot, g) {
    const me = g.me, p = me.pose, fire = fireOf(me);
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || me.face || 1;
    let trail = null;
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    try {
      // Down into a crouch, flames licking up round it and its feathers glowing hotter.
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      await animate(480, g, t => {
        me.tint = ablaze(fire, 0.5 * t);
        if (Math.random() < 0.8 * t) fx.emit({ kind: 'square', x: me.x + rand(-9, 9) * s0, y: me.y - rand(0, 3) * s0, vx: rand(-2, 2) * s0, vy: -rand(8, 16) * s0,
          life: rand(220, 380), size: rand(0.4, 0.8), color: pick(fire.slice(0, 4)), shrink: true, fade: 1 });
      });
      // Off in a burst of fire: up over a high arc, wings folded tight, burning white-hot.
      pillar(me, me.x, me.y, fire, { w: 2, h: 9, ms: 420 });
      fx.burst(me.x, me.y - 4 * s0, s0, fire.slice(0, 4), 16, 14, -6, 460);
      setShape(me, 'side', 'side', dir);
      p.legs = 'none';
      trail = trailProp(me, fire);
      const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0);
      const peak = Math.min(y0, end.y) - clamp(dist * 0.25, 10 * s0, 50 * s0);
      me.rotAround = 'center';
      let last = { x: me.x, y: me.y };
      await animate(clamp(dist / (SPEED * s0), 0.7, 2.4) * 1000, g, t => {
        end = spotPoint(me, spot) || end;
        // Fast off the ground and slowing over the top, then on down onto the spot.
        const k = t < 0.5 ? 0.5 * (1 - (1 - 2 * t) ** 2) : 0.5 + 0.5 * (2 * t - 1) ** 1.6, c = 2 * peak - (y0 + end.y) / 2;
        me.x = lerp(x0, end.x, k);
        me.y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * c + k * k * end.y;
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.5) / 0.4, 0, 1)));
        // It leans into the climb and the drop (a smooth turn of the whole drawing).
        const vx = me.x - last.x, vy = me.y - last.y;
        if (Math.abs(vx) + Math.abs(vy) > 0.5) me.rot = dir * clamp(Math.atan2(vy, Math.abs(vx)), -0.45, 0.45);
        last = { x: me.x, y: me.y };
        me.tint = ablaze(fire, 0.55);
        const m = middle(me);
        trail.points.push({ x: m.x, y: m.y, t: clockNow() });
        for (let n = 0; n < 2; n++) fx.emit({ kind: 'square', x: m.x - dir * rand(2, 8) * me.s, y: m.y + rand(-4, 4) * me.s, vx: -dir * rand(4, 12) * me.s, vy: rand(-4, 4) * me.s,
          life: rand(280, 520), size: rand(0.4, 0.9), color: pick(fire), shrink: true, fade: 0.9 });
      });
      end = spotPoint(me, spot) || end;
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0, rotAround: 'feet' });
      // Down in a burst of flame; the fire goes out of its feathers.
      const s = me.s;
      fx.burst(me.x, me.y - 3 * s, s, fire.slice(0, 4), 16, 13, -6, 460);
      burning(me, me.x, me.y, fire, { wide: 6, tall: 3, life: 1100 });
      animate(TRAIL, g, t => { trail.alpha = 1 - t; }).catch(() => {});
      await animate(300, g, t => { me.tint = ablaze(fire, 0.55 * (1 - t)); });
      me.tint = null;
      await touchDown(g, fire);
    } finally {
      if (trail) props.delete(trail);
      Object.assign(me, { tint: null, rot: 0, rotAround: 'feet' });
      Object.assign(p, { variant: null, legs: 'stand' });
    }
  },
};
