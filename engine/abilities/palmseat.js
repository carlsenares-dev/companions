// The hand gets there first. Once he's comfortable it remembers to wave.
import { animate, easeInOut, lerp } from '../core.js';
import { tailHand, homeOf, waves } from './tailhand.js';
import { everyFrame } from './footing.js';
import { letDown } from './letdown.js';

export default {
  label: 'Palm seat',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let hand;
    function reach(k, below) {
      hand ??= tailHand(me);
      const q = homeOf(me), s = me.s;
      hand.x = lerp(q.x, me.x + 5 * s, k) + 5 * s * Math.sin(Math.PI * k);
      hand.y = lerp(q.y, me.y + (below - 2) * s, k);
      hand.rot = -Math.PI / 2 * k;
      hand.look = k > 0.7 ? 'flat' : 'open';
      hand.slack = 1 + k;
    }
    return letDown(spot, g, from, {
      sink: 46,
      frame({ t, left, u }) {
        const k = easeInOut(Math.min(1, t / 430 + u ** 4));
        p.eyes = k < 0.6 ? 'right' : 'down';
        p.variant = 'oops';
        p.legs = 'spread';
        p.sit = left < 9;
        me.jump = (p.sit ? 6 : 0) * me.s;
        reach(k, Math.min(10, left));
      },
      async lands(g) {
        me.jump = 6 * me.s;
        p.legs = 'spread'; p.eyes = 'closed'; p.variant = 'smile';
        await animate(380, g, () => reach(1, 0));
        p.eyes = 'right'; p.sit = false;
        await animate(430, g, t => {
          me.jump = (3 * (1 - t) + 5 * Math.sin(t * Math.PI)) * me.s;
          reach(1 - easeInOut(t), 0);
        });
        await waves(everyFrame(g, () => Object.assign(hand, homeOf(me))), hand, 1);
      },
      clean: () => hand?.end(),
    });
  },
};
