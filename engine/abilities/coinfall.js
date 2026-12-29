// A heap of gold coins catches him (King Midas): from up high he steps off into the air, and as he
// falls, coins come pouring down below him and heap up just where he'll land. He lands in the gold
// with a splash of coins and a bounce, and the heap sinks back into the ground under him in a
// twinkle, setting him gently down. A small drop he just hops down, and onto a line of text
// (where a heap would cover the words) he comes down on his golden steps instead. It's his way
// down from anywhere.

import { may, wait, animate, lerp, clamp, easeOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { hopTo, baseOf } from '../travel.js';
import { props } from '../stage.js';
import goldsteps from './goldsteps.js';
import { heapProp, heapGoes, pour, splash, glitter, topOf } from './coinheap.js';

const LOW = 14;                  // a drop smaller than this (his pixels) he just hops down
const FALL = 150;                // how fast he falls, at the end (his pixels per second)

export default {
  label: 'Gold landing',
  size: 'medium',
  down: true,
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot);
    if (end.y - me.y < LOW * s0 || !may(g, 'big')) { await hopTo(() => spotPoint(me, spot), g, s1); return; }
    if (!heapGoes(baseOf(spot))) { await goldsteps.travel(spot, g); return; }
    const dir = Math.sign(end.x - me.x) || me.face || 1;
    const heap = heapProp(me, baseOf(spot), end.x, s1);
    try {
      // A little step off into the air, and down he goes, arms up, while the coins pour in below.
      setShape(me, 'side', 'side', dir);
      p.eyes = 'down';
      await wait(160, g);
      const pouring = pour(g, heap, 650);
      pouring.catch(() => {});
      Object.assign(p, { armL: 'up', armR: 'up' });
      const x0 = me.x, y0 = me.y, ms = clamp((Math.sqrt((end.y - y0) / s0) / Math.sqrt(FALL)) * 1600, 450, 1100);
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        me.x = lerp(x0, end.x, easeOut(Math.min(1, t * 1.4)));
        me.y = lerp(y0, end.y, t * t) - Math.sin(Math.PI * Math.min(1, t * 2)) * 3 * s0 * (1 - t);
        me.jump = topOf(heap) * t * t;
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.5) / 0.4, 0, 1)));
      });
      await pouring;
      me.x = end.x; me.y = end.y; me.s = s1; me.jump = topOf(heap);
      // Into the gold: splash, a bounce.
      setShape(me, 'normal', 'front');
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'closed' });
      splash(heap, 10);
      pulse(me, 'squash');
      const top = topOf(heap);
      await animate(320, g, t => { me.jump = top + 4 * 3 * s1 * t * (1 - t); });
      me.jump = top;
      glitter(heap, 3);
      p.eyes = 'center';
      p.swap = { M: 'o' };
      await wait(300, g);
      // The heap sinks away under him, setting him down.
      await animate(520, g, t => { heap.level = 1 - t; me.jump = topOf(heap); if (t > 0.3 && Math.random() < 0.25) glitter(heap, 1); });
      me.jump = 0;
      props.delete(heap);
      glitter(heap, 3);
      pulse(me, 'squash');
      await wait(150, g);
    } finally {
      props.delete(heap);
      p.swap = null;
      me.jump = 0;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
