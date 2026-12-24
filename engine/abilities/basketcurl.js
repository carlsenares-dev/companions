// Napping in his basket, as Krampus does after a long St. Nicholas night: he swings the big wicker
// basket off his back (his look "bare", without it) and sets it down with a thump, hops in and
// settles with a wriggle, sunk down to his chin, horns and ears over the rim and his long tongue
// lolling out over it. He rises and falls with his breath. Waking, he springs out with a clatter
// and the basket goes back on his back.

import { env, wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { clank } from './chainrattle.js';

const SUNK = 0.12;               // how far down in it he sits (of his height): to his chin
const DUST = ['#E9E2D8', '#D8CFC2'];

// His basket set down, its bottom middle at (0, 0), in his skin's wicker colors (L, l, d): the far
// rim, behind him, and the front wall, over him. Wider at the top, woven.
const TALL = 10;
const rows = list => list.flatMap((line, r) => [...line].flatMap((ch, c) => (ch === '.' ? [] : [[c - line.length / 2, r - TALL, '@' + ch]])));
const BACK = rows(['.dddddddddddddddddddd.']);
const FRONT = rows([
  '......................',
  'LlLlLlLlLlLlLlLlLlLlLl',
  'dddddddddddddddddddddd',
  '.LLLlLLLlLLLlLLLlLLLl.',
  '.lLLLlLLLlLLLlLLLlLLL.',
  '.LLLlLLLlLLLlLLLlLLLl.',
  '..lLLLlLLLlLLLlLLLlL..',
  '..LLLlLLLlLLLlLLLlLL..',
  '..lLLLlLLLlLLLlLLLlL..',
  '..dddddddddddddddddd..',
]);
const RIM = 1;                   // the row of the front drawing that's its rim (from the top)

// The basket on a surface at x (it stays there when the surface moves); with `tongue`, his tongue
// hangs over the rim.
function basketProp(me, ledge, x) {
  const q = ledge.geom(), s = me.s;
  const b = { kind: 'krampusBasket', owner: me, ledge, dx: x - q.x1, x, y: q.y, s, alpha: 1, tongue: false };
  b.draw = now => blit(BACK, b.x - s / 2, b.y, s, now, me.look);
  b.drawFront = now => {
    blit(FRONT, b.x - s / 2, b.y, s, now, me.look);
    const mouth = me.design.body.mouths?.[0];
    if (!b.tongue || !me.sleeping || !mouth) return;
    // His tongue, out of his mouth ("mouths" in his design) over the rim and down the front, in his skin's colors.
    const m = pointOf(me, mouth), top = b.y - (TALL - RIM) * s;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
      env.ctx.fillStyle = me.look.color(r === 2 ? '@t' : '@T', 0, 0, now);
      env.ctx.fillRect(Math.round(m.x - s + c * s), Math.round(top + r * s), s, s);
    }
  };
  props.add(b);
  return b;
}

const baskets = new WeakMap();

export default {
  label: 'Naps in his basket',
  sleep: {
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - (1 - me.sink) * (me.shape.bh + me.shape.leg) * me.s + 3 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s, base = me.anchor && baseOf(me.anchor);
      baskets.delete(me);
      if (!base?.geom()) return;                             // nowhere to set it down: he dozes as he is
      setShape(me, 'normal', 'front');
      // Off his back and down with a thump.
      p.variant = 'bare';
      const basket = basketProp(me, base, me.x);
      baskets.set(me, basket);
      fx.burst(me.x, me.y, s, DUST, 8, 6, 0, 300);
      clank(me, { notes: 1, links: 2 });
      await wait(320, g);
      // In he hops, and settles down with a wriggle.
      Object.assign(p, { armL: 'up', armR: 'up' });
      await animate(460, g, t => { me.jump = 4 * 8 * s * t * (1 - t); });
      me.jump = 0;
      Object.assign(p, { armL: 'none', armR: 'none' });
      pulse(me, 'squash');
      await animate(500, g, t => { me.sink = SUNK * easeOut(t); });
      me.rotAround = 'feet';
      await animate(420, g, t => { me.rot = 0.06 * Math.sin(t * 4 * Math.PI) * (1 - t); });
      me.rot = 0;
      basket.tongue = true;
    },
    // Snug: he rises and falls a little with his breath.
    sleeping(me, now) {
      if (props.has(baskets.get(me))) me.sink = SUNK * (0.85 + 0.15 * Math.sin(now / 900));
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, basket = baskets.get(me);
      baskets.delete(me);
      if (!basket) return;
      basket.tongue = false;
      // Up and out with a clatter, and the basket goes back on his back while he's in the air.
      const sunk = me.sink;
      Object.assign(p, { armL: 'up', armR: 'up' });
      await animate(520, g, t => {
        me.jump = 4 * 9 * me.s * t * (1 - t);
        me.sink = sunk * (1 - easeInOut(Math.min(1, t * 2)));
        if (t > 0.55 && props.has(basket)) { props.delete(basket); p.variant = null; fx.puff(basket.x, basket.y - 4 * basket.s, basket.s); }
      });
      me.jump = 0; me.sink = 0;
      props.delete(basket);
      p.variant = null;
      Object.assign(p, { armL: 'side', armR: 'side' });
      pulse(me, 'squash');
      clank(me, { notes: 2, links: 3 });
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
