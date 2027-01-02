// Beeping a little tune, a little robot's song (Beep): its screen smiles, and it beeps a short tune,
// a note floating up from its antenna on every beep, bobbing on its wheel and rocking from side to
// side to the beat; on the last, long note it spins round once on its wheel and beams.

import { wait, animate } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';

const COLORS = ['#7DF3FF', '#FF8FC2', '#FFE066', '#8EE68A'];
const TUNE = [1, 1, 2, 1, 1, 2, 1, 1, 1, 3];   // each beep's length, in beats
const BEAT = 230;                              // ms

export default {
  label: 'Beep song',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    setShape(me, 'normal', 'front');
    me.rotAround = 'feet';
    try {
      p.variant = 'happy';
      await wait(300, g);
      let side = 1;
      for (const [i, beats] of TUNE.entries()) {
        // Beep: a note floats up off its antenna.
        const tip = pointOf(me, [5, 0]), color = COLORS[i % COLORS.length];
        fx.emit({ kind: 'sprite', art: NOTES[i % 2].map(([c, r]) => [c, r, color]), x: tip.x - s, y: tip.y - 2 * s, vx: side * 3 * s, vy: -9 * s,
          life: 1200, scale: Math.max(1, Math.round(s * 0.6)), wobble: true });
        // A bob on its wheel, rocking over to one side.
        const from = me.rot, to = side * 0.08;
        await animate(BEAT * beats, g, t => { me.jump = Math.sin(Math.min(1, t * beats) * Math.PI) * 0.8 * s; me.rot = from + (to - from) * Math.min(1, t * 2); });
        side = -side;
      }
      me.jump = 0;
      // The last note held: round it spins on its wheel, and beams.
      me.rot = 0;
      for (const turn of [1, 0, -1, 0]) {
        turnTo(me, turn);
        await wait(110, g);
      }
      fx.star(me.x + 4 * s, (me.bbox ? me.bbox.t : me.y - 14 * s), 420);
      await wait(700, g);
    } finally {
      p.variant = null;
      me.rot = 0; me.jump = 0;
    }
  },
};
