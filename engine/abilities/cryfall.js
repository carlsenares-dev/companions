import { wait } from '../core.js';
import { props } from '../stage.js';
import { ringsProp } from './skywaves.js';
import { letDown } from './letdown.js';

export default {
  label: 'Scream cushion',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let rings;
    return letDown(spot, g, from, {
      async leave(g) { p.variant = 'calm'; await wait(240, g); },
      flight({ height }) {
        const breaths = Math.max(1, Math.min(7, Math.round(height / 18)));
        const duration = breaths * 0.94;
        rings = ringsProp(me, { down: true, far: 24 });
        return { duration, at(t) {
          const phase = t / 0.94, a = phase * 2 * Math.PI;
          const down = height * t / duration + Math.min(4, height / (5 * breaths)) * Math.sin(a);
          rings.on = phase % 1 < 0.65;
          p.variant = rings.on ? 'loud' : 'calm';
          p.pace = rings.on ? 4 : 1;
          return { down, open: 1, rot: rings.on ? 0.045 * Math.sin(t * 48) : 0 };
        } };
      },
      frame({ left }) {
        p.eyes = 'down';
        rings.floor = me.y + left * me.s;
        if (rings.on) props.add(rings);
      },
      async lands(g) {
        props.delete(rings);
        p.variant = 'mute';
        p.eyes = 'wide';
        await wait(370, g);
      },
      clean: () => props.delete(rings),
    });
  },
};
