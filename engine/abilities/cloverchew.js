// Chewing, a cow's life's work: she lowers her head side-on, comes up with a sprig of clover hanging
// out of the corner of her mouth, faces you and chews, her jaw going round and round, looking at
// nothing in particular, the sprig getting shorter and shorter. A gulp, and she's content. Now and
// then it's a four-leaf clover: it glitters gold as it goes, and she jumps for joy.
//
// Its design draws the looks "chewL" and "chewR" (her jaw to either side) and "mouths" in its body.

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, chance, pick, easeInOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { bodyPoint } from './snooze.js';

const GREEN = ['#4E9A3B', '#76BF4D', '#3B7A2E'], GOLD = ['#C78A1F', '#F6C644', '#FFE08A'];
// The sprig, its stem from (0, 0) out and down, its leaves at the end: three, or four.
const STEM = [[0, 0], [1, 0], [2, 1], [3, 1], [4, 2]];
const LEAVES = { 3: [[5, 1], [6, 1], [5, 2], [6, 2], [4, 3], [5, 3], [6, 3], [5, 4]], 4: [[5, 0], [6, 0], [4, 1], [5, 1], [6, 1], [7, 1], [5, 2], [6, 2], [7, 2], [4, 3], [5, 3], [6, 3]] };

// The sprig in the corner of her mouth: `left` (1..0) of it still sticks out.
function sprigProp(me, lucky, side) {
  const c = lucky ? GOLD : GREEN, px = [...STEM.map(q => [...q, c[0]]), ...LEAVES[lucky ? 4 : 3].map(([x, y], i) => [x, y, i % 3 === 1 ? c[2] : c[1]])];
  const prop = { kind: 'sprig', owner: me, left: 1, side, drawFront() {
    const s = me.s, ctx = env.ctx, at = me.view === 'side' ? bodyPoint(me, me.design.body.side.mouths[0]) : pointOf(me, me.design.body.mouths[0]);
    const dir = me.view === 'side' ? me.face : prop.side, eaten = Math.round((1 - prop.left) * 8), from = me.view === 'side' ? 0 : 3;
    for (const [x, y, color] of px) {
      if (x < eaten) continue;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(at.x + dir * (from + x - eaten) * s - s / 2), Math.round(at.y + (y - Math.min(1, eaten / 3)) * s - s / 2), s, s);
    }
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Eats clover',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, lucky = chance(0.2), face = chance(0.5) ? 1 : -1;
    standHere(me);
    if (!me.anchor) return;
    let sprig = null;
    try {
      // Down goes her head, a tug, and up she comes with it.
      setShape(me, 'side', 'side', face);
      await wait(320, g);
      await animate(520, g, t => { p.nod = easeInOut(t); });
      for (let k = 0; k < 2; k++) {
        await animate(200, g, t => { p.nod = 1 - 0.12 * Math.sin(Math.PI * t); });
        for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: me.x + face * (me.shape.bw / 2 + rand(-1, 1)) * s, y: me.y - s, vx: rand(-5, 5) * s, vy: -rand(4, 9) * s, g: 40 * s, life: 380, size: 0.5, color: pick(GREEN), fade: 1 });
      }
      sprig = sprigProp(me, lucky, face);
      await animate(460, g, t => { p.nod = 1 - easeInOut(t); });
      p.nod = 0;
      setShape(me, 'normal', 'front');
      await wait(420, g);
      // Round and round goes her jaw.
      const t0 = clockNow(), ms = 4200;
      let look = 0;
      while (clockNow() - t0 < ms) {
        const t = (clockNow() - t0) / ms;
        p.variant = Math.floor((clockNow() - t0) / 210) % 2 ? 'chewL' : 'chewR';
        sprig.left = Math.max(0, 1 - t * 1.15);
        if (t > look) { look += 0.24; p.eyes = pick(['center', 'left', 'right', 'closed', 'up']); if (lucky) fx.star(me.x + face * rand(4, 12) * s, me.y - rand(4, 9) * s, 420); }
        await wait(70, g);
      }
      props.delete(sprig); sprig = null;
      // Gulp.
      p.variant = null; p.eyes = 'closed';
      pulse(me, 'squash');
      await wait(420, g);
      if (lucky) {
        p.eyes = 'wide';
        fx.burst(me.x, me.y - 9 * s, s, ['#FFFFFF', ...GOLD], 16, 12, 6, 620);
        await happyHop(g, 2);
      } else fx.heart(me.x, me.y - (me.shapes.normal.bh + 4) * s, s);
      await wait(420, g);
    } finally {
      if (sprig) props.delete(sprig);
      Object.assign(p, { nod: 0, variant: null, eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
