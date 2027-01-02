// Polishing its shield and checking its reflection: it drives its spear into the ground, turns
// side-on and rubs its shield with a rag until it sparkles, then turns back, holds the shield up
// beside it and looks at itself in it. A shine runs across the bronze; it likes what it sees. Then
// it takes its spear back. It needs its own spear, shield and rag (its "items", see weapons.js).

import { clockNow } from '../clock.js';
import { wait, animate, rand } from '../core.js';
import { setShape, pulse, pointOf, handPoint } from '../companion.js';
import * as fx from '../particles.js';
import { EMPTY, plantSpear, pullSpear, designOf } from './weapons.js';

const SHINE = ['#FFFFFF', '#FFF6D6'];

export default {
  label: 'Shines shield',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.random() < 0.5 ? 1 : -1;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    const stuck = await plantSpear(g, 8);
    try {
      // Side-on, the rag in its hand, rubbing the shield in little circles; it starts to sparkle.
      setShape(me, 'side', 'side', dir);
      await wait(260, g);
      p.grip = designOf(me).items?.rag ? 'rag' : EMPTY;
      const shield = designOf(me).body.side?.shield || [5, 11];   // the middle of its shield in its side view
      const t0 = clockNow();
      await animate(2200, g, t => {
        const a = (clockNow() - t0) / 130;
        p.armR = 0.75 + 0.3 * Math.sin(a); p.wrist = 0.4 * Math.cos(a);
        if (Math.random() < 0.12) {
          const c = pointOf(me, shield), r = rand(0, 2.8) * s, b = rand(0, Math.PI * 2);
          fx.emit({ kind: 'star', x: c.x + Math.cos(b) * r, y: c.y + Math.sin(b) * r, life: rand(300, 480) });
        }
      });
      Object.assign(p, { grip: EMPTY, wrist: 0, armR: 'side' });
      // Back to the front, the shield up beside it: it looks at itself in it, and a shine runs across.
      setShape(me, 'normal', 'front');
      await wait(220, g);
      p.armL = 'hold';
      await wait(250, g);
      p.eyes = 'left';
      await wait(350, g);
      const c = handPoint(me, 'L');
      for (let k = -3; k <= 3; k++) {
        for (const d of [-1, 0]) fx.emit({ kind: 'square', x: c.x + (k + d) * s * 0.7, y: c.y - (k - d) * s * 0.7, life: 90, size: 0.6, color: SHINE[(k + 3) % 2], fade: 0.9 });
        await wait(36, g);
      }
      fx.star(c.x + s, c.y - 2 * s, 520);
      await wait(250, g);
      // It likes what it sees.
      pulse(me, 'stretch');
      fx.heart(me.x, me.bbox ? me.bbox.t : me.y - 16 * s, s);
      await wait(700, g);
      p.eyes = 'center'; p.armL = 'side';
      await wait(200, g);
    } finally {
      Object.assign(p, { wrist: 0, armL: 'side', eyes: 'center' });
      if (me.view === 'side') setShape(me, 'normal', 'front');
    }
    await pullSpear(g, stuck);
  },
};
