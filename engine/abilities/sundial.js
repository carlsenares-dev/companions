// A day in ten seconds (Dusk). A little sun comes up beside it and goes over it, and it does what a
// shadow does: long and flat in the morning, away from the sun, shorter and shorter, at noon a
// tiny dot of a shadow looking straight up, and long again on the other side in the evening.
// The sun goes down, red, and it lies there content. Evening is its time.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, isCurrent, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sized } from './shadowcast.js';

const DAY = 7600;                // ms
const LONG = 38, NOON = 11;      // how long it gets and how short, its pixels
const HIGH = 24;                 // how high the sun goes, its pixels

const DISC = ['.###.', '#####', '#####', '#####', '.###.'];
const RAYS = [[[0, -4], [4, 0], [0, 4], [-4, 0]], [[3, -3], [3, 3], [-3, 3], [-3, -3]]];

// The sun at (x, y), its middle; `low`: how red it is (0..1); its rays turn a step now and then.
function drawSun(x, y, s, low, now, k) {
  const ctx = env.ctx, X = Math.round(x), Y = Math.round(y), a = ctx.globalAlpha;
  const color = low > 0.66 ? '#F26B3A' : low > 0.33 ? '#FF9C3A' : '#FFC93C';
  ctx.globalAlpha = a * k;
  ctx.fillStyle = color;
  DISC.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '#') ctx.fillRect(X + (c - 2) * s, Y + (r - 2) * s, s, s); }));
  for (const [c, r] of RAYS[Math.floor(now / 420) % 2]) ctx.fillRect(X + c * s, Y + r * s, s, s);
  ctx.globalAlpha = a;
}

export default {
  label: 'Day goes by',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, { bw, bh } = me.shapes.normal;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    if (!geo) return;
    const x0 = me.x, end = base === FLOOR ? castleLeft() : geo.x2;
    // Its room on either side: it never hangs over an end of what it lies on.
    const room = { '-1': Math.max(bw / 2, (x0 - geo.x1) / s - 1), 1: Math.max(bw / 2, (end - x0) / s - 1) };
    const sun = { kind: 'littleSun', owner: me, t: 0, k: 0, draw(now) {
      const a = Math.PI * sun.t, y = me.y - (4 + HIGH * Math.sin(a)) * s;
      drawSun(x0 - Math.cos(a) * 30 * s, y, s, Math.abs(1 - 2 * sun.t) ** 2, now, sun.k);
    } };
    // At t of the day (0..1): drawn out away from the sun, its near end where it lies.
    const at = t => {
      const u = 1 - 2 * t, dir = u > 0 ? 1 : -1, far = Math.abs(u);
      const long = Math.min(lerp(NOON, LONG, far ** 1.4), room[dir] + bw / 2);
      sized(me, long, far > 0.55 ? bh - 2 : far < 0.2 ? bh - 2 : bh - 1);
      me.x = x0 + dir * Math.max(0, (long - bw) / 2) * s;
      p.eyes = far < 0.3 ? 'up' : u > 0 ? 'left' : 'right';
    };
    me.moving = true;
    props.add(sun);
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'left';
      await animate(500, g, t => { sun.k = t; sized(me, lerp(bw, Math.min(LONG, room[1] + bw / 2), easeInOut(t)), bh - 2 * t); me.x = x0 + Math.max(0, (me.shape.bw - bw) / 2) * s; });
      const t0 = clockNow();
      await animate(DAY, g, () => { sun.t = Math.min(1, (clockNow() - t0) / DAY); at(sun.t); });
      p.eyes = 'closed';
      await animate(600, g, t => { sun.k = 1 - t; });
      props.delete(sun);
      await wait(1300, g);
      const w = me.shape.bw, x1 = me.x;
      await animate(420, g, t => { sized(me, lerp(w, bw, easeInOut(t)), lerp(bh - 2, bh, t)); me.x = lerp(x1, x0, easeInOut(t)); });
    } finally {
      props.delete(sun);
      if (isCurrent(g)) { me.moving = false; me.x = x0; p.eyes = 'center'; setShape(me, 'normal', 'front'); }
    }
    await wait(300, g);
  },
};
