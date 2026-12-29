// Tossing its mane (the Unicorn): side-on, it throws its head up and gives its rainbow mane a toss,
// once, twice, the mane flicking up (its side view's "toss" look) and sparkles in its colors flying
// off it; then a little shake, and it stands proud, eyes shut, a twinkle on its horn.

import { wait, animate, rand, chance } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { MANE, maneOf, hornSparkle, hornTip } from './hornmagic.js';

// Sparkles flying off its mane: from n of its mane's pixels in the look it's in now, each in its own color.
function maneSparkles(me, n) {
  const side = me.design.body.side, look = side?.variants?.[me.pose.variant] || side, art = look?.art || side?.art;
  if (!art) return;
  const cells = art.flatMap((row, r) => [...row].flatMap((ch, c) => (MANE.includes(ch) ? [[c, r, MANE.indexOf(ch)]] : [])));
  const colors = maneOf(me), s = me.s;
  for (let k = 0; k < n && cells.length; k++) {
    const [c, r, i] = cells[Math.floor(Math.random() * cells.length)], q = pointOf(me, [c, r]);
    fx.emit({ kind: 'square', x: q.x, y: q.y, vx: -me.face * rand(3, 9) * s, vy: -rand(4, 10) * s, g: 12 * s,
      life: rand(380, 620), size: rand(0.4, 0.7), color: colors[i], shrink: true, fade: 0.9 });
  }
}

export default {
  label: 'Shakes mane',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    const dir = chance(0.5) ? 1 : -1;
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(300, g);
    try {
      // A toss, and another, sparkles flying off its mane.
      for (let k = 0; k < 2; k++) {
        await animate(180, g, t => { p.nod = -0.45 * t; });
        p.variant = 'toss';
        maneSparkles(me, 10);
        await wait(260, g);
        p.variant = null;
        await animate(220, g, t => { p.nod = -0.45 * (1 - t); });
        await wait(160, g);
      }
      // A little shake, and it stands proud.
      me.rotAround = 'feet';
      await animate(420, g, t => { me.rot = 0.06 * Math.sin(t * Math.PI * 6) * (1 - t); if (Math.random() < 0.3) maneSparkles(me, 1); });
      me.rot = 0;
      p.eyes = 'closed';
      p.nod = -0.15;
      hornSparkle(me, 6, 5);
      { const tip = hornTip(me); fx.star(tip.x, tip.y - me.s, 480); }
      await wait(800, g);
    } finally {
      Object.assign(p, { variant: null, nod: 0, eyes: 'center' });
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
