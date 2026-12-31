// The headphones go on. The whole wave pulses under both feet.
import { wait } from '../core.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { wavePixels } from './soundwave.js';
import { letDown } from './letdown.js';

export default {
  label: 'Beat lift',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let level, gap;
    const wave = { owner: me, kind: 'wave', draw(now) {
      const px = wavePixels(now, level, 1.6, 13);
      blit(px, me.x, me.y + gap * me.s, me.s, now, null);
    } };
    return letDown(spot, g, from, {
      opens: 420, sink: 23,
      async leave(g) {
        p.armR = 'up'; await wait(180, g);
        p.variant = 'phones'; p.armR = 'side';
      },
      frame({ t, left, open, fell }) {
        const rise = fell ? open : Math.min(1, t / 300);
        if (!rise || left < 2) return props.delete(wave);
        props.add(wave);
        const beat = Math.max(0, Math.cos(t * Math.PI / 280)) ** 3;
        level = Math.min(rise, left / 8) * (1.1 + beat * 0.62);
        gap = Math.round(7 * (1 - rise) ** 2);
        p.variant = beat > 0.4 ? 'phonesBeat' : 'phones';
        p.armL = 0.3 + beat;
        p.eyes = left > 12 ? 'closed' : 'down';
      },
      async lands(g) {
        props.delete(wave);
        if (p.variant) { p.armR = 'up'; await wait(200, g); p.variant = null; }
        await wait(120, g);
      },
      clean: () => props.delete(wave),
    });
  },
};
