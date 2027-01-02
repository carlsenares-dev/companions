// The little leaf tumbles past one ear and unfurls. One last gust puts it back.
import { animate, clamp, easeInOut, lerp } from '../core.js';
import { sprite } from '../pixels.js';
import { props } from '../stage.js';
import { leafPx, LEAF_COLORS } from './leaftrick.js';
import { drawTurned } from './weapons.js';
import { headTop } from './ontop.js';
import { letDown } from './letdown.js';

const small = leafPx();
const broad = sprite(`
.......................GGG
.........GGGGGGGGGGGGGGgg
......GGGlGGGlGGGlGGgggg
....GGGGGGlGGGlGGgggggg
ssgglllllllllllllgggg
....gggglggglggggggd
......dgggggggggdd
.........dddddd`, { ...LEAF_COLORS, l: '#CDE878', d: '#387C47' }, -12, -2);

export default {
  label: 'Leaf swing',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let u;
    const leaf = { owner: me, kind: 'leaf', drawFront(now) {
      const h = headTop(me), s = me.s, v = easeInOut(u);
      const x = lerp(h.x, me.x, v) + me.face * Math.sin(Math.PI * u) * 14 * s;
      const y = lerp(h.y, me.y - me.jump, v);
      const grow = clamp((u - 0.6) / 0.4, 0, 1);
      const px = grow ? broad.map(([c, r, k]) => [Math.round(c * grow), r, k]) : small;
      drawTurned(px, x, y, s, grow ? me.rot : u * 9, me.look, now);
    } };
    function ride(t, swing) {
      props.add(leaf);
      u = t; p.eyes = t < 0.5 ? 'up' : 'down';
      me.rotAround = 'feet';
      me.rot = swing * 0.26;
      me.jump = (5 + 4 * swing ** 2) * me.s * t;
    }
    return letDown(spot, g, from, {
      opens: 620, sink: 15, sway: [12, 2520],
      leave: g => animate(790, g, t => ride(Math.max(0, (t - 0.2) / 0.8), 0)),
      frame({ open, swing }) { if (open) ride(open, swing); },
      async lands(g) {
        if (!props.has(leaf)) return;
        ride(1, 0);
        await animate(650, g, t => ride(1 - t, 0));
        p.eyes = 'closed';
        await animate(260, g, t => { leaf.alpha = 1 - t; });
      },
      clean: () => props.delete(leaf),
    });
  },
};
