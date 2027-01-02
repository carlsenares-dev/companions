// Pomegranate seeds (Persephone): side-on to the pest, the flower in her hand turns into a
// pomegranate in a swirl of petals. She holds it out and squeezes, it bursts open, and she flings
// its seeds at the pest in a spray of rubies, one after another, each gleaming as it flies. They
// pelt it, a little red splash with each, and the last finishes it. The rind goes up in petals and
// her flower is back in her hand.
//
// Six seeds, as she ate. In a duel they're aimed where the other will be (from afar).

import { wait, animate, lerp, rand, pick, easeOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { EMPTY, groundOf } from './weapons.js';
import { FRUIT } from './pomegranate.js';
import { petals, petalsOf } from './blossoms.js';

const RED = { R: '#C8243C', r: '#8A1428', S: '#FF3355', P: '#F2E2C8', c: '#6E1020' };
const OPEN = ['.S.S.', 'RSPSR', 'RSSSr', '.rRr.'].flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, RED[ch]]])));
const SEEDS = 6;
const SEED = ['#FF3355', '#E0203E'], GLINT = '#FFFFFF';

export default {
  label: 'Seed spray',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const k = Math.max(1, Math.round(s * 0.7));
    const target = () => (mite.foe ? { x: mite.x, y: mite.y } : { x: mite.x, y: groundOf(mite) - 2 * s });
    // The middle of the fruit: held out before her. (Her arm is short, and over her hand it would be over her face.)
    const middle = () => { const h = handPoint(me, 'R'); return { x: h.x + dir * (0.5 * s + 2.5 * k), y: h.y }; };
    const fruit = { kind: 'pomegranate', owner: me, alpha: 1, look: null, drawFront(now) {
      if (!fruit.look) return;
      const at = middle();
      blit(fruit.look === 'open' ? OPEN : FRUIT, at.x - 2.5 * k, at.y - 2.5 * k, k, now, null);
    } };
    props.add(fruit);
    try {
      setShape(me, 'side', 'side', dir);
      await wait(200, g);
      p.eyes = dir > 0 ? 'right' : 'left';
      // Her flower turns into a pomegranate in a swirl of petals.
      const h0 = middle();
      await animate(380, g, t => {
        const a = t * 11, r = (1 - t) * 7 * s;
        fx.emit({ kind: 'square', x: h0.x + Math.cos(a) * r, y: h0.y + Math.sin(a) * r * 0.6, life: 240, size: rand(0.4, 0.7), color: pick(petalsOf(me)), fade: 0.9 });
      });
      p.grip = EMPTY;
      fruit.look = 'whole';
      fx.star(h0.x, h0.y - s, 380);
      await wait(250, g);
      // Held out, and she squeezes: it bursts open.
      await animate(260, g, t => { p.armR = lerp(0, 1.9, easeOut(t)); });
      await wait(120, g);
      fruit.look = 'open';
      pulse(me, 'sideSquash');
      const h1 = middle();
      fx.burst(h1.x, h1.y, s, [RED.S, RED.R, RED.P], 10, 8, 30, 340);
      await wait(160, g);
      // The fling: the seeds fly at it one after another, each in its own arc.
      await animate(180, g, t => { p.armR = lerp(1.9, 1.1, t * t); });
      const from = middle(), flights = [];
      for (let i = 0; i < SEEDS; i++) {
        const last = i === SEEDS - 1;
        flights.push((async () => {
          await wait(i * 70, g);
          const spread = { x: rand(-2, 2) * s, y: rand(-2, 2) * s }, high = rand(4, 9) * s, to0 = target();
          const ms = Math.min(520, Math.max(260, Math.abs(to0.x - from.x) / (90 * s) * 1000));
          await animate(ms, g, t => {
            const to = target(), x = lerp(from.x, to.x + spread.x, t), y = lerp(from.y, to.y + spread.y, t) - Math.sin(Math.PI * t) * high;
            fx.emit({ kind: 'square', x, y, life: 20, size: 0.6, color: SEED[i % 2], fade: 1 });
            if (Math.random() < 0.3) fx.emit({ kind: 'square', x: x - dir * s * 0.4, y: y - s * 0.4, life: 20, size: 0.3, color: GLINT, fade: 1 });
          });
          const q = target();
          fx.burst(q.x + spread.x, q.y + spread.y, s, [SEED[0], RED.R, GLINT], last ? 12 : 4, last ? 10 : 6, 20, last ? 380 : 220);
          if (last) killMite(mite);
          else mite.hit = mite.hit ? 0 : 1;
        })());
      }
      flights.forEach(f => f.catch(() => {}));
      await Promise.all(flights);
      // The rind goes up in petals, and her flower's back.
      await wait(200, g);
      const h2 = middle();
      fruit.look = null;
      petals(me, h2.x, h2.y, { n: 8, vy: -10, spread: 7 });
      p.armR = 'side';
      p.grip = null;
      fx.star(h2.x, h2.y - 2 * s, 360);
    } finally {
      props.delete(fruit);
      Object.assign(p, { armR: 'side', grip: null, eyes: 'center' });
    }
    await wait(200, g);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
