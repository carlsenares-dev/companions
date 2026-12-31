// A hard puff through the trunk, then another. The spray fans out at the bottom.
import { animate, easeOut } from '../core.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { trunkTip, WATER } from './slonikparts.js';
import { drops } from './water.js';
import { letDown } from './letdown.js';

export default {
  label: 'Trunk fountain',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let length, puff;
    const jet = { kind: 'fountain', owner: me, drawFront(now) {
      const q = trunkTip(me), s = me.s, px = [], flow = Math.floor(now / 32);
      for (let r = 0; r < length; r++) {
        const w = Math.round(r / length * (1 + puff));
        for (let x = -w; x <= w; x++) {
          const k = x === w ? 3 : x === 0 && (flow - r) % 6 < 3 ? 0 : 2;
          px.push([x, r, WATER[k]]);
        }
      }
      if (length > 2) for (const d of [-1, 1]) {
        for (let j = 0; j < 11; j++) {
          if (j > 6 && (flow - j) % 4 < 2) continue;
          const y = length - 1 - Math.round((3 + puff * 2) * Math.sin(j * Math.PI / 11));
          px.push([d * j, y, WATER[2]], [d * j, y + 1, WATER[3]]);
        }
      }
      blit(px, q.x - s, q.y, s, now);
    } };
    return letDown(spot, g, from, {
      opens: 260, sink: 24,
      frame({ t, left, open, fell }) {
        if (!open) return;
        props.add(jet);
        const power = fell ? open : Math.min(1, t / 300);
        puff = (1 - Math.cos(t / 118)) / 2;
        me.jump = (2 + 4 * puff) * me.s * power * Math.min(1, left / 8);
        length = Math.round(Math.min(12 + 9 * puff, left + me.jump / me.s + 1) * power);
        p.legs = 'spread'; p.eyes = puff > 0.88 ? 'closed' : 'down';
      },
      async lands(g) {
        if (!props.delete(jet)) return;
        drops(me, me.x, me.y, WATER, { n: 16, up: 0.5 });
        p.eyes = 'closed';
        await animate(380, g, t => { me.rot = Math.sin(t * 15) * 0.15 * (1 - easeOut(t)); });
      },
      clean: () => props.delete(jet),
    });
  },
};
