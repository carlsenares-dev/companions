// Cut back across the wind. A little fan of spray comes off the high rail.
import { animate, easeOut } from '../core.js';
import { emit } from '../particles.js';
import { props } from '../stage.js';
import { boardProp } from './dukeprops.js';
import { letDown } from './letdown.js';

export default {
  label: 'Air surf',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, offset = { x: 0, y: 0 };
    let board, next = 0;
    function mount(u) {
      board ??= boardProp(me, offset);
      offset.x = Math.round(19 * (1 - easeOut(u)));
      me.jump = (3 * u + 5 * Math.sin(Math.PI * u)) * me.s;
      offset.y = Math.round(me.jump / me.s - 3);
      board.alpha = Math.min(1, u * 3);
      p.legs = 'spread';
    }
    return letDown(spot, g, from, {
      opens: 240, sink: 28, sway: [-12, 1620], tilt: 0.39,
      leave: g => animate(360, g, mount),
      frame({ t, open, left }) {
        if (!open) return;
        mount(open);
        me.rotAround = 'feet';
        p.armL = 1.45 + me.rot * 2; p.armR = 1.45 - me.rot * 2;
        if (t < next || left < 4 || Math.abs(me.rot) < 0.15) return;
        next = t + 65;
        const s = me.s, d = -Math.sign(me.rot);
        emit({ kind: 'sprite', art: [[0, 0, '#699FC2'], [d, 0, '#AEECFC'], [2 * d, -1, '#FFFFFF']],
          x: me.x + d * 8 * s, y: me.y - 4 * s, scale: s, vx: d * 24 * s, vy: -11 * s, life: 270, fade: 1 });
      },
      async lands(g) {
        if (!board) return;
        mount(1);
        await animate(390, g, t => {
          mount(1 - t);
          offset.x *= -1;
          p.armR = 2.3 + 0.5 * Math.sin(12 * t);
        });
      },
      clean: () => props.delete(board),
    });
  },
};
