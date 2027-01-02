// The right pan rises. He balances on the shaft until the feather is small again.
import { animate, easeInOut, lerp } from '../core.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import { balanceProp } from './weighheart.js';
import { plume } from './heartscale.js';
import { drawTurned } from './weapons.js';
import { glints } from './gilded.js';
import { letDown } from './letdown.js';

const vane = sprite(plume.join('\n'), { w: '#FFFDF4', c: '#639AB4', y: '@Y', g: '@g' }, -4, -10);

export default {
  label: 'Light as truth',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let scales, size;
    const feather = { owner: me, kind: 'feather', draw(now) {
      const s = me.s, q = scales.pan(1);
      const px = vane.map(([c, r, k]) => [Math.round(c * size), Math.round(r * size), k]);
      const x = lerp(q.x, me.x, size), y = lerp(q.y - 3 * s, me.y - me.jump, size);
      drawTurned(px, x, y, s, size * 1.24 + me.rot, me.look, now);
    } };
    function weigh(t) {
      scales ??= balanceProp(me, me.x, me.y);
      size = easeInOut(t);
      Object.assign(scales, { x: me.x - 16 * me.s, y: me.y, tilt: -0.22 * size,
        alpha: 1 - size, heart: 'pan', feather: t < 0.3 ? 'pan' : null });
      if (t >= 0.3) props.add(feather);
      else props.delete(feather);
      me.jump = size * 7 * me.s;
      p.armL = 1.4; p.eyes = t < 1 ? 'left' : 'closed';
    }
    return letDown(spot, g, from, {
      opens: 530, sink: 14, sway: [4, 3100],
      leave: g => animate(800, g, weigh),
      frame({ t, open, left }) {
        if (!open) return;
        weigh(open);
        me.rotAround = 'feet';
        me.rot = 0.13 * Math.sin(t / 350) * open * Math.min(1, left / 8);
        p.armL += me.rot;
      },
      async lands(g) {
        if (!scales) return;
        weigh(1);
        await animate(680, g, t => weigh(1 - t));
        glints(scales.x, scales.y - 12 * me.s, me.s);
        await animate(320, g, t => { scales.alpha = 1 - t; p.nod = 0.15 * Math.sin(t * Math.PI); });
      },
      clean() { props.delete(feather); props.delete(scales); },
    });
  },
};
