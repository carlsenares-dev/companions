// Swallowing it whole, the way a basket takes a note: it opens wide and lets the pest come,
// hops right up to it, and the pest is sucked up into its open top, shrinking as it goes. A
// gulp, a chew or two with its eyes shut, and a little purple burp. In a duel the other one goes in
// head first and is too big for it: its legs kick out of the top, gulp after gulp, and out it comes again.
//
// It needs an "open" look (its top open wide); the pest goes in where its top is.

import { wait, animate, lerp, clamp, isCurrent } from '../core.js';
import { pulse } from '../companion.js';
import { miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { mouthOf } from './burp.js';
import { grab, homeOf, inside, isFlat, put, sizeOf, throwOut } from './caught.js';

// In a duel: head over heels into its open top, where the other one is stuck, its legs in the air. Two gulps, and with a burp
// it's out again.
async function gulpDown(g, mite) {
  const me = g.me, s = me.s, p = me.pose, F = mite.foe, dir = Math.sign(F.x - me.x) || 1;
  if (!grab(mite)) { p.eyes = 'wide'; await wait(260, g); return; }
  const home = homeOf(mite), from = { x: F.x, y: F.y }, s0 = mite.s, small = Math.max(1, Math.round(s0 * 0.7)), size = sizeOf(F);
  // A flat one goes in on its side: that way more of it sticks out. (`h`: how long it is, the way it goes in.)
  const flat = isFlat(F), h = flat ? size.w : size.h, turned = flat ? Math.PI / 2 : Math.PI;
  let stuck = null, deep = 0;
  try {
    const over = () => { const q = mouthOf(me); return { x: q.x, y: q.y + (size.h / 2) * small }; };
    await animate(260, g, t => { const to = over(); put(mite, { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) - 4 * 7 * s * t * (1 - t), s: t > 0.5 ? small : s0, rot: -dir * turned * t }); });
    // (Upside down: what is left of it over the rim is its legs.)
    const rim = () => mouthOf(me).y + s;
    stuck = inside(me, mite, now => ({ x: me.x + Math.round(Math.sin(now / 38)) * 0.5 * s, y: rim() - (0.5 - deep) * h * small, s: small, rot: -dir * turned + 0.12 * Math.sin(now / 60), clip: { l: -1e5, t: -1e5, r: 1e5, b: rim() } }));
    fx.burst(me.x, rim(), s, mite.colors.slice(0, 3), 6, 7, 20, 300);
    p.eyes = 'closed';
    for (const to of [0.28, 0.52]) {
      const at = deep;
      pulse(me, 'squash');
      await animate(110, g, t => { deep = lerp(at, to, t); });
      pulse(me, 'stretch');
      await wait(120, g);
    }
    // Burp.
    p.eyes = 'wide';
    pulse(me, 'squash');
    await wait(90, g);
    const top = { x: me.x, y: rim() - h * 0.3 * small, s: small, rot: -dir * turned };
    props.delete(stuck);
    pulse(me, 'stretch');
    fx.burst(top.x, rim() - 2 * s, s, [...mite.colors.slice(0, 3), '#FFFFFF'], 12, 9, -6, 420);
    await throwOut(g, mite, home, { from: top, s: s0, ms: 420, high: 9 });
    mite.down();
    await wait(80, g);
  } finally { if (stuck) props.delete(stuck); }
}

export default {
  label: 'Swallow',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    p.eyes = dir > 0 ? 'right' : 'left';
    p.variant = 'open';
    try {
      await miteTo(g, mite, me.x + dir * 20 * s, 700);
      // A hop right up to it.
      const x0 = me.x, x1 = geo ? clamp(mite.x - dir * 9 * s, geo.x1 + 6 * s, geo.x2 - 6 * s) : x0;
      me.moving = true;
      try {
        await animate(320, g, t => { me.x = lerp(x0, x1, t); me.jump = 4 * 3 * s * t * (1 - t); });
      } finally { if (isCurrent(g)) { me.moving = false; me.jump = 0; } }
      if (geo && me.anchor) me.anchor = { ...me.anchor, dx: me.x - geo.x1 };
      pulse(me, 'squash');
      await wait(150, g);
      if (mite.foe) { await gulpDown(g, mite); return; }
      // In it goes: up off the ground in an arc into its open top, smaller and smaller.
      const from = { x: mite.x, y: mite.y }, s0 = mite.s;
      mite.ledge = null;
      await animate(480, g, t => {
        const to = mouthOf(me);
        mite.x = lerp(from.x, to.x, t);
        mite.y = lerp(from.y, to.y + 2 * s, t) - 4 * 5 * s * t * (1 - t);
        mite.s = Math.max(1, Math.round(s0 * (1 - 0.6 * t)));
        mite.face = -dir;
        if (Math.random() < 0.4) fx.emit({ kind: 'square', x: mite.x, y: mite.y - s, vx: 0, vy: 0, life: 260, size: 0.4, color: mite.colors[0], shrink: true, fade: 0.8 });
      });
      mite.alive = false;
      props.delete(mite);
      // Gulp.
      p.variant = null; p.eyes = 'closed';
      pulse(me, 'squash');
      await wait(260, g);
      for (let k = 0; k < 2; k++) { pulse(me, 'stretch'); await wait(170, g); pulse(me, 'squash'); await wait(170, g); }
      await wait(200, g);
      // A little burp, in the pest's colors.
      p.variant = 'open'; p.eyes = 'wide';
      const top = mouthOf(me);
      fx.burst(top.x, top.y - 2 * s, s, mite.colors.slice(0, 3), 8, 5, -12, 520);
      await wait(320, g);
    } finally {
      if (isCurrent(g)) p.variant = null;
    }
    p.eyes = 'center';
  },
};
