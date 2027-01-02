// Squirting out of a bowl (Marigold): "Oh! A visitor!" She comes up to say hello, and squirts from the fright. Very
// well. She turns round once, and there's a visitor! That one gets it properly, and is washed away. In a duel it's the
// same visitor every time, which doesn't help.
//
// Her side look "upright" (1 and 2) has her nose up at the opening; the jet goes out there and over.

import { clockNow } from '../clock.js';
import { wait, animate, rand, pick, paced, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { miteTo } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { knockFlying } from './knockback.js';
import { bezier, drops, ripple, stream } from './water.js';
import { groundOf } from './weapons.js';
import { neckOf, slosh, turned, upright, waterIn } from './bowlroll.js';

export default {
  label: 'Water spit',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, water = waterIn(me), side = () => Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    let dir = side(), jet = null;
    const at = () => ({ x: mite.x, y: Math.min(groundOf(mite), mite.y) - 2.5 * s });
    // From the opening up, over and down on it.
    const path = t => {
      const a = neckOf(me), b = at(), high = Math.min(a.y, b.y) - (7 + Math.abs(b.x - a.x) / s * 0.12) * s;
      return bezier(a, { x: a.x + (b.x - a.x) * 0.12, y: high }, { x: a.x + (b.x - a.x) * 0.75, y: high }, b, t);
    };
    const nose = () => { p.variant = 'upright' + (1 + Math.floor(clockNow() / 80) % 2); };
    try {
      for (const again of [false, true]) {
        dir = side();
        turnTo(me, dir);
        p.eyes = 'wide';
        await wait(duel ? 80 : 130, g);
        if (!duel) await say(g, 'Oh! A visitor!', 620);
        else if (!again) { say(g, 'Oh! A visitor!', 760).catch(() => {}); await wait(480, g); }
        await animate(duel ? 120 : 200, g, nose);
        // The jet, the bowl pushed over a little by it.
        jet = stream(me, path, water, { w: again ? 3 : 1.6, front: true, bright: again });
        await animate(again ? 210 : 260, g, t => { jet.to = easeOut(t); nose(); turned(me, -dir * 0.12 * t); });
        const q = at();
        drops(me, q.x, q.y, water, { n: again ? 16 : 7, speed: again ? 34 : 20 });
        ripple(me, q.x, groundOf(mite), water, again ? 12 : 7);
        if (!again) {
          mite.hit = 1;
          miteTo(g, mite, mite.x + dir * 6 * s, 320).catch(() => {});
          await animate(duel ? 140 : 330, g, t => { nose(); turned(me, -dir * 0.12 * (1 - t)); if (!duel) mite.hit = t < 0.5 ? 1 : 0; });
        } else {
          const flown = knockFlying(g, mite, dir, { far: 20, high: 9, ...(duel && { ms: 660, turns: 1 }) });
          await animate(duel ? 260 : 420, g, () => { nose(); if (Math.random() < 0.5) { const w = at(); fx.emit({ kind: 'square', x: w.x, y: w.y, vx: dir * rand(4, 16) * s, vy: -rand(4, 16) * s, g: 70 * s, life: 420, size: 0.6, color: pick(water.slice(0, 3)), fade: 1 }); } });
          await animate(duel ? 140 : 200, g, t => { jet.from = t; turned(me, -dir * 0.12 * (1 - t)); });
          props.delete(jet); jet = null;
          if (duel) { upright(me); p.variant = null; p.eyes = 'center'; await slosh(paced(g, 0.6)); }
          await flown;
        }
        if (jet) { await animate(duel ? 100 : 150, g, t => { jet.from = t; }); props.delete(jet); jet = null; }
        upright(me);
        p.variant = null;
        p.eyes = 'center';
        if (!duel) await slosh(g);
        // Once round, and it's all new.
        if (!again) { turnTo(me, -dir); await wait(duel ? 150 : 480, g); }
      }
    } finally {
      if (jet) props.delete(jet);
      upright(me);
      Object.assign(p, { variant: null, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(duel ? 60 : 200, g);
  },
};
