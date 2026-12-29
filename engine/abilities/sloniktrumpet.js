// A three-note greeting through its upturned trunk, with a little whole-body rock.
import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { trunkTip } from './slonikparts.js';

export default {
  label: 'Trumpets',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'side', 'side', me.face || 1);
    await wait(250, g);
    p.variant = 'trumpet';
    try {
      p.eyes = 'closed';
      for (let i = 0; i < 3; i++) {
        const q = trunkTip(me), color = ['#74A9D1', '#A492D4', '#D4B76C'][i];
        fx.emit({ kind: 'sprite', art: NOTES[i % 2].map(([c, r]) => [c, r, color]), x: q.x + me.face * s, y: q.y - 4 * s,
          vx: me.face * 4 * s, vy: -6 * s, life: 900, scale: Math.max(1, Math.round(s * 0.65)), wobble: true, fade: 1 });
        await animate(i === 2 ? 680 : 420, g, t => { me.rot = -me.face * 0.055 * Math.sin(Math.PI * t); });
        await wait(160, g);
      }
    } finally { me.rot = 0; p.variant = null; p.eyes = 'center'; }
    setShape(me, 'normal', 'front');
    await wait(220, g);
  },
};
