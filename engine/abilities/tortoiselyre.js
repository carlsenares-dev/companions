// His first invention: a lyre with a tortoise-shell soundbox. He cradles it, plucks a little
// phrase, listens, then answers himself with a quicker run of golden notes.
import { wait, animate } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { EMPTY, itemPx, drawTurned } from './weapons.js';
import { starlightOf } from './starlight.js';

export default {
  label: 'Plays his tortoise-shell lyre',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, light = starlightOf(me);
    standHere(me); setShape(me, 'normal', 'front');
    const lyre = { kind: 'tortoiseLyre', owner: me, alpha: 0, drawFront(now) {
      drawTurned(itemPx(me, 'lyre'), me.x - 2 * s, me.y - 4 * s, s, -0.08, me.look, now);
    } };
    props.add(lyre);
    try {
      Object.assign(p, { grip: EMPTY, armL: 'hold', armR: 'hold', eyes: 'down' });
      await animate(250, g, t => { lyre.alpha = t; });
      for (let i = 0; i < 7; i++) {
        if (i === 3) { p.eyes = 'closed'; await wait(500, g); }
        await animate(i < 3 ? 280 : 180, g, t => { p.armR = 1.3 + 0.35 * Math.sin(t * Math.PI * 2); });
        const q = handPoint(me, 'R');
        fx.emit({ kind: 'sprite', art: NOTES[i % NOTES.length].map(([c, r]) => [c, r, light[1 + i % 3]]),
          x: me.x + (i % 2 ? 4 : -4) * s, y: me.y - 12 * s, vy: -8 * s, vx: (i % 2 ? 2 : -2) * s, life: 1000, scale: Math.max(1, Math.round(s * 0.65)), wobble: true });
        fx.star(q.x, q.y, 220);
        await wait(i < 3 ? 220 : 110, g);
      }
      p.eyes = 'closed';
      await wait(500, g);
      await animate(250, g, t => { lyre.alpha = 1 - t; });
    } finally {
      props.delete(lyre);
      Object.assign(p, { grip: null, armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
