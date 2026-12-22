// The dotted line behind a bee, the way children draw it: a dot every few pixels where she has been,
// fading away again. And a loop in the air, as she flies it. Not an ability itself: her flights,
// dances and dives all leave it (beeline.js, waggledance.js, honeyfill.js, stingdive.js).

import { clockNow } from '../clock.js';
import { env, animate } from '../core.js';
import { props } from '../stage.js';

const GAP = 3;                      // how far apart the dots are, her pixels

// The line behind `me`: at() is where its next dot may go (her middle, unless said), read every
// frame while it's on. life: how long a dot lasts (ms). stop() ends it; it goes once it has faded.
export function trailProp(me, { life = 1300, color = '#E9A01F', at = null } = {}) {
  const dots = [], middle = at || (() => ({ x: me.x, y: me.y - me.jump - (me.shape.leg + me.shape.bh / 2) * me.s }));
  const trail = { kind: 'buzztrail', owner: me, on: true, alpha: 1, life,
    add(q) { const last = dots[dots.length - 1]; if (!last || Math.hypot(q.x - last.x, q.y - last.y) >= GAP * me.s) dots.push({ x: q.x, y: q.y, born: clockNow() }); },
    stop() { trail.on = false; } };
  trail.draw = now => {
    if (trail.on) trail.add(middle());
    while (dots.length && now - dots[0].born > trail.life) dots.shift();
    if (!dots.length && !trail.on) { props.delete(trail); return; }
    const ctx = env.ctx, a = ctx.globalAlpha, s = Math.max(1, Math.round(me.s * 0.9));
    ctx.fillStyle = color;
    for (const d of dots) {
      ctx.globalAlpha = a * Math.min(1, (1 - (now - d.born) / trail.life) * 2);
      ctx.fillRect(Math.round(d.x - s / 2), Math.round(d.y - s / 2), s, s);
    }
    ctx.globalAlpha = a;
  };
  props.add(trail);
  return trail;
}

// A loop the loop from where she is, side-on: up and over backwards and round again, r of her pixels
// across the middle, her whole body turning with it. dir: the way she flies into it.
export async function loop(g, dir, { r = 8, ms = 620 } = {}) {
  const me = g.me, x0 = me.x, up = me.jump, R = r * me.s;
  me.rotAround = 'center';
  await animate(ms, g, t => {
    const a = t * Math.PI * 2;
    me.x = x0 + dir * R * Math.sin(a);
    me.jump = up + R * (1 - Math.cos(a));
    me.rot = -dir * a;
  });
  Object.assign(me, { x: x0, jump: up, rot: 0, rotAround: 'feet' });
}
