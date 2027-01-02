// Something to dust (Kratt), its own way with the mouse pointer: whoever has the pointer gives the orders
// here. It hurries over. "Work?" No answer. Then it dusts the pointer. For that it takes the broom out from
// under itself, so its bucket sits right on its spoons, holds it up on its rake and brushes all round the
// pointer until it gleams. It leaves at once when the pointer has something better to do.

import { clockNow } from '../clock.js';
import { wait, animate, clamp, lerp, rand, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { target, chase, eyesOn } from '../pointer-moves.js';
import { calm } from '../pointer.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { piecesOf, HOME } from './toolpieces.js';

const LOW = { ...HOME, bucket: [0, -8, 0], broom: [3, -20, Math.PI], rake: [5, -11, Math.PI], ladle: [-8, -7, 0] };
const REACH = 15, SHORT = 9;     // how far from its bucket its broom gets, and how far from the pointer it stays (its pixels)
const DUST = ['#D8CFC2', '#BFB4A4', '#E6BE55'], TIME = 2600;

export default {
  label: 'Cleans pointer',
  pointer: {
    size: 'medium',
    again: [40, 120],
    async play(g, { shown }) {
      const me = g.me, p = me.pose, s = me.s;
      const there = () => (shown || calm() ? target(me, shown) : null);
      if (!there()) return;
      eyesOn(me, there());
      await wait(300, g);
      await chase(g, { shown });
      standHere(me);
      if (!me.anchor || !there()) return;
      setShape(me, 'normal', 'front');
      let tools = null;
      try {
        eyesOn(me, there());
        p.variant = 'oh';
        await say(g, 'Work?', 900);
        p.variant = null;
        if (!there()) return;
        tools = piecesOf(me);
        tools.eyes = 'up';
        await tools.move(g, LOW, { ms: 320, gap: 60, high: 3, order: ['broom', 'bucket', 'rake', 'ladle'] });
        const t0 = clockNow(), at = { x: LOW.broom[0], y: LOW.broom[1] };
        let next = 0, gone = false;
        await animate(TIME, g, t => {
          const q = there(), now = clockNow();
          if (gone || !q) { gone = true; return; }
          // As near to it as the broom gets, and never over it.
          const dx = (q.x - me.x) / s, dy = (q.y - me.y) / s + 12, far = Math.hypot(dx, dy) || 1, r = clamp(far - SHORT, 6, REACH), a = Math.atan2(dx, -dy);
          const brush = Math.sin((now - t0) / 70) * 0.35 * Math.min(1, t * 5);
          at.x = lerp(at.x, Math.sin(a + brush) * r, 0.35); at.y = lerp(at.y, -12 - Math.cos(a + brush) * r, 0.35);
          const lean = Math.atan2(at.x, -(at.y + 10));
          tools.list.broom = { x: at.x, y: at.y, rot: Math.PI + lean };
          tools.list.rake = { x: at.x * 0.6 + 1, y: lerp(-9, at.y, 0.5), rot: Math.PI + lean };
          tools.eyes = Math.abs(dx) < 8 ? 'up' : dx > 0 ? 'right' : 'left';
          tools.hop = Math.floor(now / 120) % 2;
          if (now > next) { next = now + 90; fx.emit({ kind: 'square', x: q.x + rand(-5, 5) * s, y: q.y + rand(-2, 6) * s, vx: rand(-5, 5) * s, vy: -rand(0, 4) * s, g: 26 * s, life: rand(380, 640), size: rand(0.5, 1), color: DUST[Math.floor(rand(0, 3))], fade: 1 }); }
        });
        tools.hop = 0;
        const q = there();
        if (q && !gone) {
          tools.variant = 'grin';
          for (const [x, y] of [[-5, -3], [6, 2], [1, -7]]) { fx.star(q.x + x * s, q.y + y * s, 480); await wait(170, g); }
        }
        await tools.build(g, HOME, 80);
        tools.done(); tools = null;
        if (q && !gone) { p.variant = 'grin'; await happyHop(g, 1); await wait(300, g); }
      } finally {
        if (tools) tools.done();
        if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' });
      }
    },
  },
};
