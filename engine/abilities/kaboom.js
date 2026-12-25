// A blast in the pixels of whoever goes off: a flash, a ball of fire that opens into a ring, and smoke. It's over by itself in half a
// second. Not an ability itself (blast, minefield, fiftyfifty, stepon).

import { clockNow } from '../clock.js';
import { env, clamp, hash, rand, pick, easeOut } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { SHARDS } from './tiles.js';

const LIFE = 520;
const FIRE = ['#FFFFFF', '#FFF0A6', '#FFC94A', '#F58A34', '#D9503A'];
export const SMOKE = ['#6B6A78', '#8C8B98', '#B4B2BC'];

// At at() ({ x, y } on screen), ground(): where the ground is under it, size: how far it reaches (its pixels), shards: with pieces of
// a tile.
export function kaboom(me, at, { size = 14, shards = 0, ground = () => me.y } = {}) {
  const s = me.s, q0 = at(), o = { kind: 'kaboom', owner: me, alpha: 1, t0: clockNow() };
  o.drawFront = now => {
    const t = (now - o.t0) / LIFE;
    if (t >= 1) { props.delete(o); return; }
    const q = at(), ctx = env.ctx, out = size * easeOut(clamp(t * 1.5, 0, 1)), low = (ground() - q.y) / me.s - 1, hole = t < 0.3 ? 0 : size * easeOut((t - 0.3) / 0.7) * 1.02, n = Math.ceil(out);
    const X = Math.round(q.x), Y = Math.round(q.y);
    for (let r = -n; r <= Math.min(n, low); r++) for (let c = -n; c <= n; c++) {
      // Its edge has teeth.
      const a = Math.atan2(r, c), d = Math.hypot(c, r) + (hash(Math.round(a * 4), 3, 8) - 0.4) * out * 0.3;
      if (d > out || d < hole) continue;
      const k = clamp(Math.floor((d / Math.max(1, out)) * 3.2 + t * 3), 0, 4);
      ctx.fillStyle = FIRE[k]; ctx.fillRect(X + c * s, Y + r * s, s, s);
    }
  };
  props.add(o);
  for (let k = 0; k < 9; k++) {
    const a = rand(-Math.PI, 0), v = rand(4, 13) * s;
    fx.emit({ kind: 'square', x: q0.x + Math.cos(a) * 5 * s, y: q0.y + Math.sin(a) * 4 * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3 * s, life: rand(700, 1300), size: rand(1.4, 2.8), color: pick(SMOKE), fade: 0.4 });
  }
  if (shards) fx.burst(q0.x, q0.y, s, SHARDS, shards, 26, 46, 900);
  return o;
}

// A little smoke that still comes off somebody afterwards.
export const smoulder = who => fx.emit({ kind: 'square', x: who.x + rand(-4, 4) * who.s, y: (who.bbox?.t ?? who.y - 10 * who.s) + rand(0, 3) * who.s, vx: rand(-1, 1) * who.s, vy: -rand(4, 8) * who.s, life: rand(600, 1000), size: rand(0.8, 1.6), color: pick(SMOKE), fade: 0.4 });
