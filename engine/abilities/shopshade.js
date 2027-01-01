// The big claw cranks the awning out and back in.
import { animate, easeOut } from '../core.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { topAt } from './topof.js';
import { letDown } from './letdown.js';

export default {
  label: 'Shop awning',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let width, flap;
    const shade = { owner: me, kind: 'awning', drawFront(now) {
      const px = [], s = me.s, y = me.y - me.jump + (me.rig.hatTop - 3) * s;
      for (const d of [-1, 1]) {
        const roof = topAt(me, d * 0.52);
        if (!roof) continue;
        const x = Math.floor((roof.x - me.x) / s);
        for (let r = 0; r <= Math.round((roof.y - y) / s); r++) px.push([x, r, '@d']);
      }
      for (let c = -width; c < width; c++) {
        const red = Math.floor((c + 2) / 4) % 2 === 0;
        const hem = (c + 13) % 4 < 2 ? 2 : 1;
        const top = -4 + Math.max(0, Math.abs(c + 0.5) - width + 3.5);
        for (let r = top; r <= hem + flap; r++) {
          const dark = r === 0 || r === hem + flap;
          px.push([c, r, red ? dark ? '@r' : '@R' : dark ? '@e' : '@N']);
        }
      }
      blit(px, me.x, y, s, now, me.look);
    } };
    function crank(k, t) {
      props.add(shade);
      width = 4 + Math.round(10 * k);
      flap = Math.sin(t / 120) > 0 ? 1 : 0;
      p.armR = 1.25 + 0.7 * Math.sin(k * 13);
      p.eyes = k < 1 ? 'up' : 'down';
    }
    return letDown(spot, g, from, {
      opens: 520, sink: 18, sway: [5, 2450],
      async leave(g) { await animate(680, g, t => crank(t, 0)); },
      frame({ t, open }) {
        if (!open) return;
        crank(open, t);
        p.legs = 'walk'; p.stride = t / 95;
      },
      async lands(g) {
        if (width) await animate(580, g, t => crank(1 - easeOut(t), 0));
      },
      clean: () => props.delete(shade),
    });
  },
};
