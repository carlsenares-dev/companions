// Nose down, then just the white tip wagging above the drift.
import { animate, clamp, easeInOut } from '../core.js';
import { spotPoint } from '../companion.js';
import { props } from '../stage.js';
import { onFeet } from './catposes.js';
import { drift, snowBurst, wriggleOut, shake } from './snowdive.js';
import { everyFrame } from './footing.js';
import { letDown, freeFall } from './letdown.js';

export default {
  label: 'Tail in the snow',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let heap;
    function snow(w) {
      const q = spotPoint(me, spot);
      if (!q) return;
      heap ??= drift(me, q.x, q.y);
      Object.assign(heap, q, { w, s: me.s });
    }
    return letDown(spot, g, from, {
      walk: 'profile',                 // no prints left on the ledge
      flight(start) {
        onFeet(me);
        me.rotAround = 'center';
        return freeFall(start);
      },
      frame({ u, left }) {
        me.rot = me.face * Math.PI / 2 * easeInOut(Math.min(1, u * 1.6));
        p.tail = -0.45 * u;
        p.legs = 'spread';
        const k = clamp((28 - left) / 21, 0, 1);
        if (k) snow(22 * k);
      },
      async lands(g) {
        onFeet(me);
        me.rotAround = 'center';
        me.rot = me.face * Math.PI / 2;
        snowBurst(me.x, me.y, me.s);
        const here = everyFrame(g, () => snow(22));
        await animate(150, here, t => { me.sink = 0.81 * t; });
        p.legs = 'none';
        await animate(620, here, t => { p.tail = -0.45 + 0.56 * Math.sin(t * Math.PI * 4); });
        p.legs = 'stand';
        await wriggleOut(here, { hop: 8 });
        if (!g.duel && !me.hurry) await shake(here, 320);
        await animate(160, g, t => snow(22 * (1 - t)));
      },
      clean() { me.sink = 0; props.delete(heap); },
    });
  },
};
