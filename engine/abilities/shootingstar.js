// Shooting across the screen like a shooting star, a living sparkle's own way to somewhere far
// (Spark): it turns the way it's going, crouches and glows brighter as sparkles gather round it,
// and with a burst it's off, streaking along a high arc white-hot, a long rainbow tail behind it and
// sparkles falling off it, and comes down in a shower of sparkles, beaming. Up, down or across; a
// short way it floats over instead (starfloat.js).
//
// tailProp is its rainbow tail, for its other moves (a loop-the-loop: rainbowloop.js).

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, wait, animate } from '../core.js';
import { setShape, spotPoint, spotScale, tripLength } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { starlightOf } from './starlight.js';
import { RAINBOW, BRIGHT, glowing, middleOf as middle } from './twinkle.js';
import { floatTo } from './starfloat.js';

const SPEED = 150;               // its pixels per second through the sky
const TAIL = 480;                // ms its tail lasts behind it
const WIDE = 2.6;                // how far its tail reaches out from its middle line just behind it, its pixels
const FAR = 40;                  // nearer than this (its pixels) it floats over instead

// Its tail, drawn behind everyone: where its middle was over the last `life` ms, widest and white-hot
// just behind it, then through the rainbow, thinner and thinner. Its squares sit on a grid of the
// star's own pixel size, so the tail stays as crisp as the star. Add points with add(x, y, t).
export function tailProp(me, life = TAIL, wide = WIDE) {
  const points = [], hot = starlightOf(me)[0];
  const prop = { kind: 'startail', owner: me, alpha: 1, points, draw(now) {
    while (points.length && now - points[0].t > life) points.shift();
    const ctx = env.ctx, s = me.s, base = ctx.globalAlpha;
    ctx.globalAlpha = base * prop.alpha;
    for (const q of points) {                                   // oldest first, so the newest is on top
      const a = (now - q.t) / life, r = wide * (1 - a) + 0.3, n = Math.ceil(r);
      ctx.fillStyle = a < 0.1 ? hot : BRIGHT[Math.min(BRIGHT.length - 1, Math.floor(((a - 0.1) / 0.9) * BRIGHT.length))];
      for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
        if (x * x + y * y <= r * r) ctx.fillRect(Math.round(q.x / s + x) * s, Math.round(q.y / s + y) * s, s, s);
      }
    }
    ctx.globalAlpha = base;
  } };
  // A point where its middle is now, and the ones between it and the last, so the tail is one ribbon
  // however fast it goes.
  prop.add = (x, y, t) => {
    const last = points[points.length - 1], n = last ? Math.min(12, Math.floor(Math.hypot(x - last.x, y - last.y) / me.s)) : 0;
    for (let i = 1; i < n; i++) points.push({ x: lerp(last.x, x, i / n), y: lerp(last.y, y, i / n), t: lerp(last.t, t, i / n) });
    points.push({ x, y, t });
  };
  props.add(prop);
  return prop;
}

export default {
  label: 'Shooting star',
  size: 'big',
  goes: (me, spot) => tripLength(me, spot) >= FAR,
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (Math.hypot(end.x - me.x, end.y - me.y) < FAR * me.s) return floatTo(g, spot);
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || me.face || 1, light = starlightOf(me);
    const sparkles = [...light.slice(0, 2), ...RAINBOW];
    let tail = null;
    try {
      // It turns the way it's going, crouches and glows brighter, sparkles gathering into it.
      setShape(me, 'side', 'side', dir);
      await wait(180, g);
      p.eyes = 'closed';
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      await animate(460, g, t => {
        me.tint = glowing(me, 0.55 * t);
        if (Math.random() < 0.5) {
          const a = rand(0, Math.PI * 2), d = rand(7, 11) * s0, m = middle(me);
          fx.emit({ kind: 'square', x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d, vx: -Math.cos(a) * d * 2.2, vy: -Math.sin(a) * d * 2.2,
            life: 380, size: rand(0.4, 0.7), color: pick(sparkles), shrink: true, fade: 1 });
        }
      });
      // Off with a burst, along a high arc, its tail streaming behind it.
      fx.burst(me.x, me.y - 2 * s0, s0, [...light.slice(0, 3), ...RAINBOW], 16, 14, 0, 460);
      setShape(me, 'side', 'side', dir);
      p.eyes = 'wide';
      tail = tailProp(me);
      const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0);
      const peak = Math.min(y0, end.y) - clamp(dist * 0.22, 10 * s0, 46 * s0);
      me.rotAround = 'center';
      let last = { x: me.x, y: me.y };
      await animate(clamp(dist / (SPEED * s0), 0.6, 2) * 1000, g, t => {
        end = spotPoint(me, spot) || end;
        // Fast off the ground, easing over the top, then faster and faster down onto the spot.
        const k = t < 0.5 ? 0.5 * (1 - (1 - 2 * t) ** 2) : 0.5 + 0.5 * (2 * t - 1) ** 1.6, c = 2 * peak - (y0 + end.y) / 2;
        me.x = lerp(x0, end.x, k);
        me.y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * c + k * k * end.y;
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.5) / 0.4, 0, 1)));
        // It leans into the climb and the drop (a smooth turn of the whole drawing).
        const vx = me.x - last.x, vy = me.y - last.y;
        if (Math.abs(vx) + Math.abs(vy) > 0.5) me.rot = dir * clamp(Math.atan2(vy, Math.abs(vx)), -0.4, 0.4);
        last = { x: me.x, y: me.y };
        me.tint = glowing(me, 0.3);
        const m = middle(me), s = me.s;
        tail.add(m.x, m.y, clockNow());
        if (Math.random() < 0.6) fx.emit({ kind: 'square', x: m.x - dir * rand(2, 7) * s, y: m.y + rand(-3, 3) * s, vx: -dir * rand(2, 8) * s, vy: rand(2, 9) * s,
          g: 10 * s, life: rand(380, 620), size: rand(0.4, 0.7), color: pick(BRIGHT), shrink: true, fade: 0.95 });
        if (Math.random() < 0.08) fx.star(m.x - dir * rand(4, 10) * s, m.y + rand(-4, 4) * s, 380);
      });
      // Down in a shower of sparkles, glowing still, and the glow fades.
      end = spotPoint(me, spot) || end;
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0, rotAround: 'feet' });
      const s = me.s;
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        fx.emit({ kind: 'square', x: me.x, y: me.y - s, vx: Math.cos(a) * 20 * s, vy: Math.sin(a) * 9 * s - 5 * s, life: 460, size: 0.7,
          color: k % 2 ? RAINBOW[(k >> 1) % RAINBOW.length] : light[1], shrink: true, fade: 0.95 });
      }
      fx.star(me.x - 6 * s, me.y - 12 * s, 480);
      fx.star(me.x + 7 * s, me.y - 9 * s, 560);
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      me.shape = { ...me.shapes.sideSquash };
      animate(TAIL, g, t => { tail.alpha = 1 - t; }).catch(() => {});
      await animate(420, g, t => { me.tint = glowing(me, 0.3 * (1 - t)); });
      me.tint = null;
      setShape(me, 'side', 'side', dir);
      await wait(200, g);
      p.eyes = 'center';
      setShape(me, 'normal', 'front');
      await wait(160, g);
    } finally {
      if (tail) props.delete(tail);
      Object.assign(me, { tint: null, rot: 0, rotAround: 'feet' });
    }
  },
};
