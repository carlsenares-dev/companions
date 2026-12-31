import { animate, wait } from '../core.js';
import { props } from '../stage.js';
import { rotorProp } from './antennacopter.js';
import { letDown } from './letdown.js';

export default {
  label: 'Rotor descent',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let rotor;
    function spin(rate) {
      p.variant = 'bald';
      p.eyes = rate < 1 ? 'up' : 'down';
      p.armL = p.armR = 0.18 * rate;
      (rotor ??= rotorProp(me, true)).spin = 1 + 5.3 * rate * rate;
    }
    return letDown(spot, g, from, {
      opens: 460, sink: 18,
      async leave(g) {
        p.variant = 'perk'; p.eyes = 'up';
        await wait(160, g);
        await animate(420, g, spin);
      },
      frame({ open }) { if (open) spin(open); },
      async lands(g) {
        if (!rotor) return;
        await animate(360, g, t => spin(1 - t));
        props.delete(rotor);
        p.variant = 'droop';
        await wait(180, g);
        p.variant = 'perk';
        await wait(140, g);
      },
      clean: () => props.delete(rotor),
    });
  },
};
