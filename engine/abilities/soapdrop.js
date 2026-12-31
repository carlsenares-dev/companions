import { animate, wait } from '../core.js';
import { props } from '../stage.js';
import { bubbleOf, pop, radiusOf } from './bubble.js';
import { letDown } from './letdown.js';

export default {
  label: 'Bubble drop',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, { bh, leg } = me.shapes.normal, half = (bh + leg) / 2, radius = radiusOf(me);
    let film;
    function close(open) {
      film ??= bubbleOf(me);
      film.up = Math.max(1, -(me.rig?.hatTop ?? 0) / 2 - half);
      film.r = radius + film.up + 1;
      film.wrap = open;
      me.jump = (radius + 1 - half) * me.s * open;
    }
    return letDown(spot, g, from, {
      opens: 460, sink: 16, sway: [5, 2100], tilt: 0.19,
      leave: g => animate(480, g, close),
      frame({ open }) {
        me.rotAround = 'center';
        if (open) close(open);
      },
      async lands(g) {
        if (!film) return;
        close(1);
        pop(me, film);
        film.r = 0;
        const up = me.jump;
        me.pose.eyes = 'closed';
        await animate(150, g, t => { me.jump = up * (1 - t * t); });
        me.pose.variant = 'nod';
        await wait(190, g);
      },
      clean: () => props.delete(film),
    });
  },
};
