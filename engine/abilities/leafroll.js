// The leaves it throws up come down on its spines.
import { animate, clamp, easeOut, lerp, wait } from '../core.js';
import { pointOf, spotPoint } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { strike } from './catposes.js';
import { curlUp, uncurl } from './curlball.js';
import { nestProp, flurry, LEAVES } from './nest.js';
import { LEAF } from './snack.js';
import { everyFrame } from './footing.js';
import { letDown } from './letdown.js';

export default {
  label: 'Autumn tumble',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let heap, arc = 0, off = 0;
    const leaves = { owner: me, kind: 'leaves', drawFront(now) {
      const s = me.s;
      for (const [i, col] of [3, 8].entries()) {
        const q = pointOf(me, [col, 1]), t = clamp(arc - i * 0.14, 0, 1);
        const x = lerp(me.x + (i ? 10 : -10) * s, q.x, t) + s * (2 * Math.sin(t * Math.PI * 2) - me.face * (i ? 18 : 10) * off);
        const y = lerp(me.y - 2 * s, q.y, t) + s * (10 * off ** 2 - 12 * Math.sin(t * Math.PI));
        blit(LEAF, x, y, s, now, null);
      }
    } };
    return letDown(spot, g, from, {
      sink: 56,
      leave: g => curlUp(g, me.face, { quick: true }),
      frame({ u, left }) {
        if (u > 0.1 || p.variant === 'ball') {
          if (p.variant !== 'ball') strike(me, 'ball');
          p.legs = 'none';
          me.rotAround = 'center';
          me.rot = me.face * Math.PI * 4 * Math.max(0, (u - 0.1) / 0.9);
        }
        if (left > 32) return;
        const q = spotPoint(me, spot);
        if (!q) return;
        heap ??= nestProp(me, LEAVES, { ledge: spot.ledge, x: q.x, w: 26, h: 6, s: me.s });
        Object.assign(heap, q, { ledge: null, s: me.s, grown: easeOut(Math.min(1, (32 - left) / 20)) });
      },
      async lands(g) {
        const here = everyFrame(g, () => { heap.x = me.x; heap.y = me.y; });
        strike(me, 'ball');
        flurry(heap, LEAVES, 14);
        await animate(220, here, t => { heap.h = 6 - 4 * easeOut(t); });
        await uncurl(here, { peek: g.duel || me.hurry ? 0 : 260 });
        props.add(leaves);
        await animate(600, here, t => { arc = 1.14 * t; heap.grown = 1 - t; });
        props.delete(heap);
        if (!g.duel && !me.hurry) await wait(340, g);
        await animate(300, g, t => { me.jump = 2 * me.s * Math.sin(t * Math.PI); off = t; });
      },
      clean() { props.delete(heap); props.delete(leaves); },
    });
  },
};
