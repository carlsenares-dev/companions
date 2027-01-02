import { animate } from '../core.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { bubblePx, melt, wellUp } from './goo.js';
import { headTop } from './ontop.js';
import { letDown } from './letdown.js';

export default {
  label: 'Goo balloon',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let r = 0, stretch = 0;
    const blob = { kind: 'goobubble', owner: me, drawFront(now) {
      if (!r) return;
      const s = me.s, q = headTop(me), px = [];
      for (let k = 0; k <= stretch; k++) {
        const w = k < 2 || k > stretch - 2 ? 2 : 1;
        for (let x = -w; x <= w; x++) px.push([x, -k, x === w ? '@g' : x < 0 ? '@h' : '@G']);
      }
      blit(px, q.x - s / 2, q.y - s / 2, s, now, me.look);
      const film = bubblePx(r);
      for (const cell of film) if (cell[1] > 0 && cell[2] === '@h') cell[2] = '@g';
      blit(film, q.x - s / 2, q.y - (stretch + r) * s, s, now, me.look);
    } };
    function blow(open, pull) {
      props.add(blob);
      r = Math.round(7 * open);
      stretch = Math.round(pull * open);
      p.variant = open < 1 ? 'oh' : 'happy';
      p.eyes = open < 1 ? 'up' : 'down';
    }
    return letDown(spot, g, from, {
      opens: 440, sway: [3, 1250], tilt: 0.13,
      leave: g => animate(490, g, t => blow(t, 0)),
      frame({ t, open }) {
        if (open) blow(open, 6 * Math.sin(t / 225) ** 2);
      },
      async lands(g) {
        if (!r) return;
        const neck = stretch;
        await animate(280, g, t => blow(1 - t * t, neck));
        await melt(g, 140);
        await wellUp(g, 360);
      },
      clean: () => props.delete(blob),
    });
  },
};
