import { animate, env, wait } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { drawBracket } from './brackets.js';
import { letDown } from './letdown.js';

export default {
  label: 'Bracket wings',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let angle = 0, height = 0;
    const pair = { kind: 'brackets', owner: me, draw() {
      const ctx = env.ctx;
      for (const d of [-1, 1]) {
        const q = pointOf(me, [d * me.face < 0 ? 1 : 11, 7]);
        ctx.save();
        ctx.translate(Math.round(q.x), Math.round(q.y));
        ctx.rotate(d * angle);
        drawBracket(me, d, 0, 0, height);
        ctx.restore();
      }
    } };
    function open(k) {
      props.add(pair);
      p.armR = 'none';
      height = Math.round(k * 12);
    }
    return letDown(spot, g, from, {
      async leave(g) { await animate(310, g, open); },
      frame({ t, open: k, left }) {
        if (!k) return;
        open(k);
        const flap = (1 - Math.cos(t / 100)) / 2;
        angle = k * (0.25 + 1.55 * flap) * Math.min(1, left / 6);
        me.bob = -Math.round(2 * me.s * flap * Math.min(1, left / 6));
        p.eyes = flap > 0.6 ? 'down' : 'up';
        p.legs = 'spread';
      },
      async lands(g) {
        if (!height) return;
        p.armR = 'none';
        for (let i = 1; i <= 5; i++) { p.variant = 'wink' + i; await wait(75, g); }
        p.variant = null;
        await animate(240, g, t => open(1 - t));
      },
      clean: () => props.delete(pair),
    });
  },
};
