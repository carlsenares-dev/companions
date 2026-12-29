// Vanishing, a ghost's way to get somewhere far (Mallow): it gives you a little wave and fades
// away in a swirl of wisps, and a moment later a swirl gathers where it's going and it fades back
// in there, blinking. A short way it floats over instead (waft.js).

import { wait, animate, rand, easeInOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale, tripLength } from '../companion.js';
import * as fx from '../particles.js';
import { waftTo } from './waft.js';

const FAR = 40;                  // nearer than this (its pixels) it floats over instead

// A swirl of wisps in its colors, out from its middle (or in toward it).
function swirl(me, inward) {
  const s = me.s, cx = me.x, cy = me.y - 8 * s, colors = ['@main', '@L', '@s'].map(t => me.look.color(t, 0, 0, 0));
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, r = rand(6, 10) * s, v = rand(9, 14) * s;
    fx.emit({ kind: 'square', x: cx + (inward ? Math.cos(a) * r : 0), y: cy + (inward ? Math.sin(a) * r : 0),
      vx: Math.cos(a + 0.6) * v * (inward ? -1 : 1), vy: Math.sin(a + 0.6) * v * (inward ? -1 : 1) - 3 * s,
      life: rand(450, 650), size: rand(0.5, 0.9), color: colors[i % 3], shrink: true, fade: 0.7 });
  }
}

export default {
  label: 'Disappears',
  size: 'medium',
  goes: (me, spot) => tripLength(me, spot) >= FAR,
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    const end = spotPoint(me, spot);
    if (!end) return;
    if (Math.hypot(end.x - me.x, end.y - me.y) < FAR * me.s) return waftTo(g, spot);
    setShape(me, 'normal', 'front');
    try {
      // Bye-bye: a wave, and it fades away in a swirl.
      p.eyes = 'center';
      for (let k = 0; k < 2; k++) { p.armR = 'up'; await wait(160, g); p.armR = 'side'; await wait(140, g); }
      p.eyes = 'closed';
      swirl(me, false);
      await animate(550, g, t => { me.alpha = 1 - easeInOut(t); me.bob = -Math.round(2 * t * me.s); });
      me.alpha = 0;
      await wait(450, g);
      // There, it gathers again out of a swirl.
      const there = spotPoint(me, spot) || end;
      Object.assign(me, { x: there.x, y: there.y, s: spotScale(me, spot), bob: -2 * me.s });
      swirl(me, true);
      await wait(200, g);
      await animate(550, g, t => { me.alpha = easeInOut(t); me.bob = -Math.round(2 * (1 - t) * me.s); });
      pulse(me, 'stretch');
      p.eyes = 'center';
    } finally {
      Object.assign(me, { alpha: 1, bob: 0 });
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    await wait(200, g);
  },
};
