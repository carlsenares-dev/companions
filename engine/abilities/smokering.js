// Smoke and little flames from a small dragon's nose and mouth (the baby dragon's): wisps curling
// up from its nostrils, a smoke ring that floats up and widens, and a puff of fire. Not an ability
// itself: what its sneezes, its flame, its roar, its flight and its naps share. The fire is its
// own (fire.js: its outfit's flame letters, or plain fire).

import { clockNow } from '../clock.js';
import { env, rand, pick } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { ballPx } from './fire.js';
import { cellPoint } from './heads.js';
import { blit } from '../pixels.js';

export const SMOKE = ['#E6E1DC', '#CFC8C1', '#B7AFA7', '#F4F1EE'];

// Its nose on screen ("nose" in its design), in the look it has on: the look's own, else its side
// view's (turned) or its body's, in that look's drawing (curled up, it's somewhere else).
export function noseOf(me) {
  const body = me.design.body, side = me.view === 'side' && body.side, v = me.pose.variant;
  const at = (side ? body.side.variants : body.variants)?.[v]?.nose || (side ? body.side.nose : body.nose);
  return at ? cellPoint(me, at) : { x: me.x, y: me.y - (me.shape.bh / 2 + me.shape.leg) * me.s };
}

// The way its face points: side-on the way it faces, else 0 (at you).
export const facing = me => (me.view === 'side' ? me.face : 0);

// Little wisps of smoke curling up from (x, y).
export function wisp(me, { x, y } = noseOf(me), n = 2, colors = SMOKE, slow = false) {
  if (slow) {
    // Keep the squares together in one curl, still following its nose.
    const smoke = { kind: 'wisp', owner: me, alpha: 0, rise: 0, drawFront() {
      const q = noseOf(me), s = me.s;
      for (let i = 0; i < n; i++) {
        const up = Math.round(smoke.rise) + i, dx = Math.round(Math.sin(up * 0.9) + up / 4);
        env.ctx.fillStyle = colors[i % colors.length];
        env.ctx.fillRect(Math.round(q.x - s / 2) + dx * s, Math.round(q.y - s / 2) - up * s, s, s);
      }
    } };
    props.add(smoke);
    return smoke;
  }
  const s = me.s, dir = facing(me);
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + rand(-0.5, 0.5) * s, y, vx: (dir * rand(1, 3) + rand(-1.5, 1.5)) * s, vy: -rand(4, 8) * s,
      life: rand(500, 800), size: rand(0.35, 0.6), color: pick(colors), shrink: true, fade: 0.8, wobble: true });
  }
}

// A smoke ring from (x, y): it floats up `rise` of its pixels, drifting `dir`-wards, widening
// from a little loop to a big one as it thins out, over ms.
export function smokeRing(me, x, y, { dir = 0, rise = 14, ms = 1700, colors = SMOKE } = {}) {
  const s = me.s, t0 = clockNow();
  const prop = { kind: 'smokering', owner: me, drawFront(now) {
    const t = (now - t0) / ms;
    if (t >= 1) { props.delete(prop); return; }
    // An oval loop, a little flattened, its hole growing as it widens.
    const rx = 2 + 2.2 * Math.sqrt(t), ry = rx * 0.7, cx = x + dir * 5 * s * t, cy = y - rise * s * (1 - (1 - t) * (1 - t));
    const ctx = env.ctx, a = ctx.globalAlpha;
    ctx.globalAlpha = a * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85) * 0.9;
    for (let rr = -Math.ceil(ry); rr <= Math.ceil(ry); rr++) for (let c = -Math.ceil(rx); c <= Math.ceil(rx); c++) {
      const d = Math.hypot(c / rx, rr / ry);
      if (d > 1.12 || d < 0.62) continue;
      ctx.fillStyle = rr < 0 ? colors[3] : rr > 0 ? colors[1] : colors[0];
      ctx.fillRect(Math.round(cx + c * s - s / 2), Math.round(cy + rr * s - s / 2), s, s);
    }
    ctx.globalAlpha = a;
  } };
  props.add(prop);
  return prop;
}

// A puff of fire from (x, y), toward dir (-1, 1; 0: at you): a little ball of flame that bursts out
// and burns away in a few embers and a wisp of smoke. size: its radius at the biggest, its pixels.
export function firePuff(me, x, y, fire, { dir = 0, size = 2.2, ms = 420 } = {}) {
  const s = me.s, t0 = clockNow(), reach = dir ? 5 : 0, drop = dir ? 0 : 1.5;
  const prop = { kind: 'firepuff', owner: me, drawFront(now) {
    const t = (now - t0) / ms;
    if (t >= 1) { props.delete(prop); return; }
    const r = size * (t < 0.3 ? 0.5 + t / 0.6 : 1 - (t - 0.3) / 0.7 * 0.85);
    blit(ballPx(r, fire, now), x + dir * reach * s * Math.sqrt(t) - s / 2, y + drop * s * t - 1.5 * s * t - s / 2, s, now, null);
  } };
  props.add(prop);
  for (let i = 0; i < 7; i++) {
    const a = dir ? (dir > 0 ? 0 : Math.PI) + rand(-0.7, 0.7) : rand(0, 2 * Math.PI);
    fx.emit({ kind: 'square', x, y, vx: Math.cos(a) * rand(8, 16) * s, vy: Math.sin(a) * rand(5, 11) * s - 3 * s, g: 10 * s,
      life: rand(300, 520), size: rand(0.35, 0.65), color: pick(fire.slice(0, 4)), shrink: true, fade: 1 });
  }
  // and the wisp of smoke it leaves where it burns out
  fx.emit({ kind: 'square', x: x + dir * reach * s, y: y - 2 * s, vx: rand(-1, 1) * s, vy: -rand(3, 5) * s, life: 900, size: 0.7, color: SMOKE[1], shrink: true, fade: 0.6, wobble: true });
  return prop;
}
