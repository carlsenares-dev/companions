// He calls the others (Nila), against a pest: a king doesn't fight. He throws up his head and howls, and out of
// nowhere come three jackals, not blue at all, run right over it and are gone again. He looks at the sky. He
// has never seen them before.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { say } from '../speech.js';
import { strike } from './catposes.js';
import { bodyPoint } from './snooze.js';
import { drawJackal, redyed, noCrown, howlRings, onFours } from './bluedye.js';

const DUST = ['#E9E2D8', '#D8CFC2', '#CDBFA8'];
const FAR = 46;                  // how far off they come from and go to (his pixels)

export default {
  label: 'Calls the other jackals',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe, n = duel ? 2 : 3;
    let pack = null;
    try {
      onFours(me, 'side', dir);
      await wait(duel ? 60 : 220, g);
      strike(me, 'howl', dir);
      const q = bodyPoint(me, me.design.body.side.variants.howl.mouths[0]);
      if (duel) { howlRings(me, q.x, q.y, dir); await wait(170, g); howlRings(me, q.x, q.y, dir); } else {
        const call = say(g, 'Awoooo!', 620);
        call.catch(() => {});
        for (let k = 0; k < 3; k++) { howlRings(me, q.x, q.y, dir); await wait(270, g); }
        await call;
      }
      // There they come, from behind him, past him and over it.
      const aim = mite.x, y = me.y, x0 = me.x - dir * FAR * s, x1 = aim + dir * FAR * s, gap = 17 * s, total = Math.abs(x1 - x0) + gap * (n - 1);
      let gone = 0;
      const at = i => gone - i * gap;
      pack = { kind: 'jackals', owner: me, drawFront(now) {
        for (let i = n - 1; i >= 0; i--) {
          const d = at(i), whole = Math.abs(x1 - x0);
          if (d <= 0 || d >= whole) continue;
          const near = Math.min(d, whole - d) / (14 * s), stride = d / (2.6 * s) + i;
          drawJackal(me, now, { x: x0 + dir * d, y, face: dir, stride, bob: -Math.round(Math.abs(Math.sin(stride)) * 2.4) * s, alpha: clamp(near, 0, 1), tone: i % 2 });
        }
      } };
      props.add(pack);
      let over = 0, next = 0;
      await animate(total / ((duel ? 170 : 105) * s) * 1000, g, t => {
        gone = lerp(0, total, t);
        const now = clockNow();
        if (now > next) { next = now + 70; for (let i = 0; i < n; i++) { const d = at(i); if (d > 8 * s && d < Math.abs(x1 - x0) - 8 * s) fx.emit({ kind: 'square', x: x0 + dir * (d - 8 * s), y: y - s / 2, vx: -dir * 5 * s, vy: -5 * s, g: 20 * s, life: 340, size: 0.8, color: DUST[i % 3], fade: 0.9 }); } }
        // Each of them steps on it, and the last one was one too many.
        while (over < n && at(over) >= Math.abs(aim - x0) - 4 * s) {
          over++;
          fx.burst(aim, y - 3 * s, s, [...DUST, '#FFFFFF'], 9, 11, 26, 360);
          if (duel) { if (over === 1) { mite.hit = 1; killMite(mite); } } else if (mite.alive) { mite.hit = 1; if (over === n) killMite(mite); }
        }
        if (!duel && mite.alive && over && over < n) mite.hit = Math.floor(now / 80) % 2;
      });
      props.delete(pack); pack = null;
      if (duel) return;
      // Who, those? Never seen them.
      onFours(me); p.eyes = 'center';
      await wait(420, g);
      p.eyes = dir > 0 ? 'right' : 'left'; await wait(420, g);
      p.eyes = 'up'; await wait(1000, g);
      p.eyes = 'center'; await wait(200, g);
    } finally {
      if (pack) props.delete(pack);
      if (p.variant === 'howl') onFours(me, 'side', dir);
      p.eyes = 'center';
      setShape(me, 'normal', 'front');
    }
  },
};
