// Peas (Heinzel), against a pest: that's how the tailor's wife of Cologne caught them out, with peas on the
// stairs, and he has never forgotten it. He takes a handful out of his apron and rolls them along the
// ground. The pest runs onto them, its legs go in all directions, it skids, turns over in the air and is
// gone. He keeps well away from the peas himself, and hops over the last one.

import { clockNow } from '../clock.js';
import { wait, animate, rand, clamp, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { miteTo, killMite } from '../acts.js';

const PEAS = 9, GREEN = ['#7CC04A', '#5FA336', '#A5DB6E'];

export default {
  label: 'Throws peas under its feet',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    let peas = null;
    try {
      setShape(me, 'side', 'side', dir);
      p.eyes = 'center'; p.armR = 'crossed';                  // a hand in his apron
      await wait(duel ? 180 : 420, g);
      p.armR = Math.PI * 0.8;
      await wait(140, g);
      pulse(me, 'sideSquash');
      p.armR = 'hold';
      // Off they roll: each comes to lie a little further on, up to where it stands.
      const x0 = me.x + dir * 8 * s, reach = Math.max(12 * s, Math.abs(mite.x - x0) - (duel ? 0 : 4 * s)), t0 = clockNow(), y = mite.y;
      const list = Array.from({ length: PEAS }, (_, i) => ({ far: reach * (0.45 + 0.6 * i / (PEAS - 1)), ms: rand(330, 520), high: rand(3, 7), color: GREEN[i % 3], kick: null }));
      const place = (q, now) => {
        const t = clamp((now - t0) / q.ms, 0, 1), u = 1 - (1 - t) ** 2;
        if (q.kick) { const k = (now - q.kick.at) / 1000; return { x: x0 + dir * q.far + q.kick.vx * k, y: Math.min(y, y - q.kick.vy * k + 60 * s * k * k) }; }
        return { x: x0 + dir * q.far * u, y: y - Math.abs(Math.sin(t * Math.PI * 2)) * q.high * s * (1 - t) - (t < 0.25 ? 6 * s * (1 - t * 4) : 0) };
      };
      peas = { kind: 'peas', owner: me, drawFront(now) { for (const q of list) { const at = place(q, now); blit([[0, 0, q.color]], at.x - s / 2, at.y - s, s, now, null); } } };
      props.add(peas);
      await wait(duel ? 380 : 520, g);
      p.armR = 'side';
      const kick = () => { for (const q of list) if (Math.random() < 0.6) q.kick = { at: clockNow(), vx: rand(-14, 14) * s, vy: rand(8, 26) * s }; };
      if (!duel) {
        // It comes for him, right over them.
        await miteTo(g, mite, me.x + dir * (8 * s + reach * 0.72), 380);
        kick();
        await animate(520, g, t => {                          // skidding on the spot
          if (!mite.alive) return;
          mite.dx += Math.round(Math.sin(t * 40)) * 0.5 * s;
          if (Math.random() < 0.3) fx.emit({ kind: 'square', x: mite.x, y: mite.y - s, vx: rand(-9, 9) * s, vy: -rand(3, 9) * s, g: 40 * s, life: 260, size: 0.5, color: '#EDE7DF', fade: 1 });
        });
      } else kick();
      mite.hit = 1;
      fx.star(mite.x, mite.y - 4 * s, 420);
      fx.burst(mite.x, mite.y - 3 * s, s, [...GREEN, '#FFFFFF'], 9, 11, 20, 380);
      killMite(mite);
      if (!duel) {
        // One of them rolls back to him. He gets out of its way.
        const back = list[0];
        back.kick = { at: clockNow(), vx: -dir * (back.far / s + 8) * s, vy: 0 };
        for (const q of list.slice(1)) if (!q.kick) q.kick = { at: clockNow(), vx: rand(-6, 6) * s, vy: rand(5, 15) * s };
        p.eyes = 'wide';
        await wait(700, g);
        await animate(330, g, t => { me.jump = 4 * 5 * s * t * (1 - t); });
        me.jump = 0;
        p.eyes = 'center'; p.variant = 'smile';
        await wait(450, g);
      } else await wait(200, g);
    } finally {
      if (peas) props.delete(peas);
      if (isCurrent(g)) { me.jump = 0; Object.assign(p, { armR: 'side', eyes: 'center', variant: null }); }
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
