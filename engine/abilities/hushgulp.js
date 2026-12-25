// Without a sound (Dusk): it lies down flat, just a shadow on the ground, and slides under the pest.
// The pest stands there and thinks nothing of it. Then the shadow comes up round it, closes over it
// and lies flat again, and there's no pest any more. Two pale eyes look left, and right. It wasn't
// anybody. In a duel the other one sinks into it, its arms in the air, struggles about in there, and shoots
// out again.

import { wait, animate, lerp, clamp, isCurrent, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { sized } from './shadowcast.js';
import { grab, homeOf, inside, sizeOf, throwOut } from './caught.js';

// In a duel: flat over to its feet and under them, and down it goes as in a bog, up to its eyes. The shadow closes over it and
// stands there, bulging, and its eyes show through. Then it's had enough of it.
async function sinkIn(g, mite, dir) {
  const me = g.me, s = me.s, p = me.pose, F = mite.foe, { bw, bh } = me.shapes.normal, s0 = mite.s;
  let it = null, home = null;
  try {
    me.moving = true;
    p.variant = 'flat';
    sized(me, bw, bh);
    const x0 = me.x, half = () => dir * ((bw + sizeOf(F).w) / 2 - 1) * s;
    await animate(380, g, t => { me.x = lerp(x0, F.x - half(), easeInOut(t)); sized(me, bw + 6 * Math.sin(Math.PI * t), bh); });
    if (!grab(mite)) { p.eyes = 'wide'; await wait(300, g); return; }
    home = homeOf(mite);
    me.view = 'front';
    const x1 = me.x, { w, h } = sizeOf(F), wide = Math.max(bw, w + 4);
    await animate(110, g, t => { me.x = lerp(x1, home().x, t); sized(me, lerp(bw, wide, t), bh); });
    // Down it goes.
    let deep = 0, rot = 0, alpha = 1, floor = 2;
    it = inside(me, mite, now => ({ x: me.x + Math.round(Math.sin(now / 40)) * 0.5 * s, y: me.y - (h / 2 - deep) * s0, s: s0, rot, alpha, clip: { l: -1e5, t: -1e5, r: 1e5, b: me.y - floor * s } }));
    await animate(260, g, t => { deep = 0.6 * h * t; rot = 0.12 * Math.sin(9 * t); });
    // The shadow closes over it...
    p.variant = null; p.eyes = 'none';
    const up = Math.max(bh, h + 3);
    await animate(130, g, t => { sized(me, wide, lerp(5, up, t)); deep = 0.6 * h * (1 - t); alpha = 1 - 0.55 * t; floor = 2 - t; });
    for (let k = 0; k < 4; k++) { sized(me, wide + (k % 2 ? -2 : 3), up + (k % 2 ? 2 : -1)); rot = k % 2 ? -0.25 : 0.25; await wait(105, g); }
    // ...and out it comes.
    props.delete(it);
    sized(me, wide + 3, 5);
    p.variant = 'flat'; p.eyes = 'center';
    fx.burst(me.x, me.y - 4 * s, s, ['#6C6480', '#A79FBD'], 10, 9, 4, 360);
    // (Beside it: where it stood is where the shadow is now.)
    const q = me.anchor && baseOf(me.anchor).geom(), off = dir * ((bw * s + w * s0) / 2 + 2 * s);
    const room = x => !q || (x > q.x1 + w * s0 / 2 && x < q.x2 - w * s0 / 2), side = room(home().x + off) || !room(home().x - off) ? off : -off;
    await throwOut(g, mite, () => ({ x: home().x + side, y: home().y }), { from: { x: me.x, y: me.y - (h / 2) * s0, s: s0 }, s: s0, ms: 420, high: 10 });
    mite.down();
    p.variant = null;
    await animate(120, g, t => sized(me, bw, lerp(5, bh, t)));
  } finally {
    if (it) props.delete(it);
    if (isCurrent(g)) { me.moving = false; Object.assign(p, { variant: null, eyes: 'center' }); setShape(me, 'normal', 'front'); }
  }
  const q = me.anchor && baseOf(me.anchor).geom();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
}

export default {
  label: 'Shadow trap',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, { bw, bh } = me.shapes.normal, dir = Math.sign(mite.x - me.x) || 1;
    const geo = () => me.anchor && baseOf(me.anchor).geom();
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    if (mite.foe) { await sinkIn(g, mite, dir); return; }
    await miteTo(g, mite, me.x + dir * 20 * s, 700);
    try {
      // Flat, and under it.
      me.moving = true;
      p.variant = 'flat';
      sized(me, bw, bh);
      await wait(260, g);
      const x0 = me.x, reach = () => { const q = geo(); return q ? clamp(mite.x, q.x1 + 4 * s, q.x2 - 4 * s) : mite.x; };
      await animate(620, g, t => {
        me.x = lerp(x0, reach(), easeInOut(t));
        sized(me, bw + 6 * Math.sin(Math.PI * t), bh);
      });
      me.view = 'front'; sized(me, bw, bh);
      await wait(420, g);
      // Up round it, and closed.
      const s0 = mite.s, y0 = mite.y;
      p.variant = null; p.eyes = 'wide';
      await animate(200, g, t => sized(me, bw - 2 * t, lerp(5, bh + 4, t)));
      p.eyes = 'closed';
      mite.ledge = null;
      await animate(170, g, t => { mite.s = Math.max(1, Math.round(s0 * (1 - 0.7 * t))); mite.y = y0 - s * t; mite.alpha = 1 - t; });
      mite.alive = false;
      props.delete(mite);
      await animate(260, g, t => sized(me, lerp(bw - 2, bw + 3, t), lerp(bh + 4, 3, t)));
      p.variant = 'flat';
      sized(me, bw, bh);
      await wait(700, g);
      // Nobody here but us shadows.
      p.variant = null; p.eyes = 'center';
      await animate(200, g, t => sized(me, bw, lerp(5, bh, t)));
      for (const e of ['left', 'right', 'center']) { p.eyes = e; await wait(300, g); }
    } finally {
      if (isCurrent(g)) { me.moving = false; Object.assign(p, { variant: null, eyes: 'center' }); setShape(me, 'normal', 'front'); }
    }
    const q = geo();
    if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
  },
};
