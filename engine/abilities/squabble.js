// A squabble (RGB): two of the three fall out. They turn to each other with narrowed eyes, little
// red anger marks popping up over them, and shove each other, once, twice, then turn their
// backs on each other and sulk, while the third looks from one to the other and hops anxiously. One
// peeks back, then the other; they shuffle together, and all three huddle up close and glow into one
// white pixel: made up, a heart floating up. Then they're three again, the best of friends.

import { wait, animate, chance, may, easeInOut, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { trio, hop, homeDx, huddleDx } from './rgbbars.js';
import { huddleUp } from './colormix.js';

// A little red anger mark popping up over (x, y).
const MARK = [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]].map(([c, r]) => [c, r, '#F0384A']);
const anger = (x, y, s) => fx.emit({ kind: 'sprite', art: MARK, x, y, vx: 0, vy: -3 * s, life: 520, scale: Math.max(1, Math.round(s * 0.6)) });

// The outer bars sulk, peek back, and close ranks while the middle one watches.
async function quiet(g) {
  const me = g.me;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const t = trio(me), [a, c, b] = t.bars;
  try {
    a.eyes = 'right'; b.eyes = 'left';
    await wait(850, g);
    a.eyes = 'left'; b.eyes = 'right'; c.eyes = 'left';
    await animate(1300, g, u => {
      a.dx = homeDx(me, a.i) - Math.round(easeInOut(u));
      b.dx = homeDx(me, b.i) + Math.round(easeInOut(u));
    });
    c.eyes = 'right';
    await wait(1000, g);
    a.eyes = 'right';
    c.eyes = 'left';
    await wait(950, g);
    b.eyes = 'left';
    await wait(800, g);
    const from = t.bars.map(o => o.dx);
    await animate(1400, g, u => {
      for (const o of t.bars) o.dx = Math.round(lerp(from[o.i], huddleDx(me, o.i), easeInOut(u)));
    });
    for (const o of t.bars) o.eyes = 'shut';
    await animate(1000, g, u => { for (const o of t.bars) o.glow = easeInOut(u); });
    await wait(900, g);
    await animate(1400, g, u => {
      for (const o of t.bars) { o.glow = 1 - easeInOut(u); o.dx = Math.round(lerp(huddleDx(me, o.i), homeDx(me, o.i), easeInOut(u))); }
    });
  } finally {
    t.end();
  }
}

export default {
  label: 'Argues',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    turn(me, 0);
    setShape(me, 'normal', 'front');
    const s = me.s, t = trio(me);
    // Two next to each other fall out; the third watches.
    const [a, b, c] = chance(0.5) ? [t.bars[0], t.bars[1], t.bars[2]] : [t.bars[2], t.bars[1], t.bars[0]];
    const toward = (x, o) => (o.dx > x.dx ? 'right' : 'left'), away = (x, o) => (o.dx > x.dx ? 'left' : 'right');
    const over = x => [me.x + x.dx * s, me.y - (me.shapes.normal.bh + 2) * s];
    try {
      a.eyes = toward(a, b); b.eyes = toward(b, a);
      await wait(350, g);
      a.eyes = b.eyes = 'cross';
      c.eyes = toward(c, a);
      // They shove each other, back and forth, anger marks popping.
      const shove = async (x, y) => {                    // x leans in and y is pushed back a pixel
        const dir = Math.sign(y.dx - x.dx), x0 = x.dx, y0 = y.dx;
        anger(...over(x), s);
        x.k = -1;
        await animate(130, g, u => { x.dx = x0 + dir * u; });
        y.k = 1;
        await animate(150, g, u => { y.dx = y0 + dir * u; });
        x.k = 0;
        await animate(180, g, u => { x.dx = x0 + dir * (1 - u); y.dx = y0 + dir * (1 - u); });
        y.k = 0;
      };
      for (let k = 0; k < 2; k++) {
        await shove(a, b);
        await shove(b, a);
        c.eyes = c.eyes === toward(c, a) ? toward(c, b) : toward(c, a);
      }
      // Backs turned: they sulk, and the third looks from one to the other and hops anxiously.
      a.eyes = away(a, b); b.eyes = away(b, a);
      a.k = b.k = 1;
      for (let k = 0; k < 3; k++) { c.eyes = k % 2 ? toward(c, a) : 'up'; await wait(380, g); }
      await hop(g, c, c.dx, 0, { height: 2.5, ms: 300 });
      c.eyes = toward(c, b);
      await wait(300, g);
      // One peeks back, then the other...
      a.k = b.k = 0;
      a.eyes = toward(a, b);
      await wait(450, g);
      b.eyes = toward(b, a);
      await wait(300, g);
      a.eyes = b.eyes = 'open';
      // ...and all three huddle up: one white pixel, made up.
      await huddleUp(g, t, { heart: true });
      await Promise.all(t.bars.map(o => hop(g, o, homeDx(me, o.i), 0, { height: 3, ms: 340 })));
      for (const o of t.bars) o.eyes = 'open';
    } finally {
      t.end();
    }
    squish(me, 1);
    await wait(80, g);
    await wobble(g, 1);
    await wait(300, g);
  },
};

