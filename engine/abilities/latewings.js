// Halfway down she remembers. A hard brake, a bob back up and a very busy landing.
import { wait } from '../core.js';
import { PULL } from '../travel.js';
import { beat, clap } from './pigeonwings.js';
import { fallen, fallTime, letDown } from './letdown.js';

export default {
  label: 'Oh, wings!',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let age, clapped = false;
    return letDown(spot, g, from, {
      async leave(g) { p.variant = 'fluff'; await wait(300, g); p.variant = null; },
      flight({ height, pace }) {
        const half = height / 2, free = fallTime(half, pace);
        const speed = pace + PULL * free, brake = Math.min(0.24, half * 0.9 / (speed || 1));
        const caught = half + speed * brake / 2;
        const settle = Math.max(0.5, (height - caught) / 26);
        return { duration: free + brake + settle, at(t) {
          age = t - free;
          if (age < 0) return { down: fallen(t, pace), open: 0 };
          const k = Math.min(1, age / (brake || 1)), u = Math.max(0, age - brake) / settle;
          const down = half + (caught - half) * k * (2 - k) + (height - caught) * u ** 2;
          return { down: down - Math.min(4, half / 2) * Math.sin(Math.PI * Math.min(1, u * 2)), open: 1 };
        } };
      },
      frame({ open, left }) {
        if (!open) { p.eyes = 'down'; p.legs = 'spread'; return; }
        if (!clapped) { clap(me); clapped = true; }
        p.eyes = age < 0.4 ? 'wide' : 'down';
        p.variant = left < 4 ? 'out' : beat(me, age * 1000, 185);
        p.legs = left < 6 ? 'stand' : 'none';
      },
      async lands(g) {
        p.variant = 'fluff'; p.eyes = 'left'; await wait(230, g);
        p.eyes = 'right'; await wait(210, g);
      },
    });
  },
};
