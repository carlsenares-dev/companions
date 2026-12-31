// He takes both corners in his teeth. The wet end trails behind.
import { animate } from '../core.js';
import { pointOf } from '../companion.js';
import { blit, linePx } from '../pixels.js';
import { props } from '../stage.js';
import { onFours } from './bluedye.js';
import { letDown } from './letdown.js';

export default {
  label: 'Indigo cloth',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let length, age = 0;
    const cloth = { owner: me, kind: 'indigo', drawFront(now) {
      const s = me.s, d = me.face, mouth = pointOf(me, [15, 7]);
      const high = Math.round(((mouth.y - me.y) / s - me.rig.hatTop + 10) * Math.min(1, length * 2));
      const px = [], end = Math.round(Math.max(0, length * 2 - 1) * 29);
      for (let i = 0; i <= end; i++) {
        const x = (5 - i) * d, u = i / 29;
        const y = Math.round(-high - 3 + 4 * (2 * u - 1) ** 2 + 2 * u * Math.sin(i / 4 - age / 160));
        const hem = y + 3 + Math.round(3 * u);
        for (let r = y; r <= hem; r++) px.push([x, r, i % 12 === 3 || r === y ? '@l' : r === hem ? '@i' : r < y + 3 ? '@h' : '@I']);
        if (i === 0) for (let k = 0; k < 3; k++) px.push(...linePx(0, 0, x - d * k, hem, k ? '@h' : '@l'));
        if (i >= 23 && i % 3 === 2) {
          const drop = (age / 680 + i / 5) % 1;
          const r = hem + 1 + Math.round(drop ** 2 * 12);
          px.push([x, r, '@h'], [x, r + 1, '@I'], [x + d, r + 1, '@l']);
        }
      }
      blit(px, mouth.x - s / 2, mouth.y - s / 2, s, now, me.look);
    } };
    function catchCloth(u) {
      if (!props.has(cloth)) { onFours(me, 'side'); props.add(cloth); }
      length = u;
      cloth.alpha = Math.min(1, u * 5);
      p.eyes = 'up';
    }
    return letDown(spot, g, from, {
      opens: 480, sink: 28, sway: [4, 1950],
      leave: g => animate(430, g, catchCloth),
      frame({ t, open }) {
        if (!open) return;
        catchCloth(open);
        age = t; p.legs = 'walk'; p.stride = t / 170;
      },
      async lands(g) {
        if (!length) return;
        await animate(390, g, t => { length = 1 - t; cloth.alpha = 1 - t * t; });
      },
      clean() { props.delete(cloth); onFours(me); },
    });
  },
};
