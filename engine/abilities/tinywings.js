import { wait } from '../core.js';
import { props } from '../stage.js';
import { beatWings, ripples } from './oldoneparts.js';
import { letDown } from './letdown.js';

export default {
  label: 'Tiny wings',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    const before = new Set(props);
    return letDown(spot, g, from, {
      sink: 43, opens: 180,
      async leave(g) {
        p.variant = 'spread';
        p.eyes = 'closed';
        await wait(480, g);
      },
      frame({ t }) {
        // Only the wings are in a hurry.
        p.eyes = 'center';
        p.armL = p.armR = 0.6;
        p.legs = 'stand';
        if (t % 1050 < 790) beatWings(me, 76);
        else p.variant = 'sway';
      },
      async lands(g) {
        ripples(me, () => me, { far: 17, every: 0, ms: 670 });
        p.variant = 'beat';
        await wait(210, g);
        p.variant = 'spread';
        await wait(320, g);
        p.variant = 'sway';
        await wait(200, g);
      },
      clean() {
        // The last heavy footstep on the ledge can still be rippling, too.
        for (const o of props) if (o.owner === me && o.kind === 'ripples' && !before.has(o)) props.delete(o);
      },
    });
  },
};
