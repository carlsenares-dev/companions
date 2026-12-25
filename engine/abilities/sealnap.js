// Sealed for the night, an envelope's nap: it sits down (on an edge; on the floor it stays on its
// feet), shuts its eyes, and a red wax seal with a heart is pressed onto the point of its flap,
// thunk. It sleeps sealed. Waking, the seal pops off in red crumbs and its flap flips open for a
// big yawn (its design's "open" look), then shuts again.
//
// The seal goes on the design's "seal" point ([col, row] of its drawing), else the middle of it.

import { wait, animate } from '../core.js';
import { applyRest, pointOf, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { FLOOR } from '../world.js';
import * as fx from '../particles.js';

const SEAL = sprite(`
.rrr.
rHrHr
rHHHr
rrHrr
.rrr.
`, { r: '#C8323A', H: '#F2868C' }, -2, -2);
const WAX = ['#C8323A', '#E5484D', '#8E1F27'];
const seals = new WeakMap();

// Where its seal goes on screen.
function sealAt(me) {
  const body = me.design.body;
  return pointOf(me, body.seal || [body.art[0].length / 2 - 0.5, body.art.length / 2]);
}

export default {
  label: 'Seals itself to sleep',
  sleep: {
    async fallAsleep(g) {
      const me = g.me;
      if (me.anchor?.rest === 'stand' && me.anchor.ledge !== FLOOR) { me.anchor.rest = 'sit'; applyRest(me, me.anchor); }
      me.pose.eyes = 'closed';
      await wait(300, g);
      // The seal, pressed on: big, then down to size.
      const seal = { kind: 'seal', redraw: 'still', owner: me, size: 0, drawFront(now) {
        if (me.view !== 'front') return;
        const at = sealAt(me), k = Math.max(1, Math.round(me.s * 0.6 * seal.size));
        blit(SEAL, at.x - k / 2, at.y - k / 2, k, now, null);
      } };
      seals.set(me, seal);
      props.add(seal);
      await animate(200, g, t => { seal.size = 1.6 - 0.6 * t; });
      seal.size = 1;
      pulse(me, 'squash');
      fx.star(sealAt(me).x, sealAt(me).y, 400);
      await wait(300, g);
    },
    zeds: me => ({ x: me.x + 5 * me.s, y: (me.bbox ? me.bbox.t : me.y - 10 * me.s) + me.s }),
    async wakeUp(g) {
      const me = g.me, p = me.pose, seal = seals.get(me);
      seals.delete(me);
      if (seal) {                                    // pop!
        const at = sealAt(me);
        props.delete(seal);
        fx.burst(at.x, at.y, me.s, WAX, 10, 9, 60, 450);
      }
      // A big yawn with its flap wide open.
      if (me.design.body.variants?.open) {
        p.variant = 'open';
        pulse(me, 'stretch');
        await wait(700, g);
        p.variant = null;
      }
      await wait(150, g);
    },
  },
};
