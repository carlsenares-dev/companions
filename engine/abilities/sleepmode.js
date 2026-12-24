// Sleeping the way a screen does: it dims down, eyes shut, and its z's come out of a code comment,
// a green "//" by its head with the z's rising from it like the comment's text. Waking, it lights
// back up. On an edge it sits down to sleep; on the floor it stays on its feet.

import { wait, animate } from '../core.js';
import { applyRest } from '../companion.js';
import { mixHex } from '../color.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { FLOOR } from '../world.js';
import * as fx from '../particles.js';

const DIM = 0.55;                 // how bright it stays, asleep (1: not dimmed at all)
const STEPS = 6;                  // the dimming goes in this many steps
const SLASHES = sprite(`
..C..C
.C..C.
C..C..
`, { C: '#6A9955' }, 0, -3);

// A color dimmed by `level` (0..1, in steps); a rainbow skin's colors stay as they are. (A pixel on
// standby dims the same way: standby.js.)
const dimmed = new Map();
export function dim(color, level) {
  const step = Math.round(level * STEPS) / STEPS;
  if (color[0] !== '#' || color.length !== 7 || step <= 0) return color;
  const key = color + step;
  if (!dimmed.has(key)) dimmed.set(key, mixHex(color, 1 - (1 - DIM) * step));
  return dimmed.get(key);
}

// Where its z's start: just above its head, a little to the side.
const zeds = me => ({ x: me.x + 4 * me.s, y: (me.bbox ? me.bbox.t : me.y - 12 * me.s) + me.s });
const naps = new WeakMap();

export default {
  label: 'Dims to sleep',
  sleep: {
    async fallAsleep(g) {
      const me = g.me;
      if (me.anchor?.rest === 'stand' && me.anchor.ledge !== FLOOR) { me.anchor.rest = 'sit'; applyRest(me, me.anchor); }
      me.pose.eyes = 'closed';
      // The nap: how dim it is and its comment, drawn in front. It's dimmed only while the nap is
      // on stage, so a nap cut short (its things cleared away) leaves it bright again.
      const nap = { kind: 'sleepmode', redraw: 'still', owner: me, level: 0, comment: false, drawFront(now) {
        if (!nap.comment) return;
        const z = zeds(me), k = Math.max(1, Math.round(me.s * 0.55));
        blit(SLASHES, z.x - 7 * k, z.y, k, now, null);
      } };
      naps.set(me, nap);
      props.add(nap);
      me.tint = c => (props.has(nap) ? dim(c, nap.level) : c);
      await animate(700, g, t => { nap.level = t; });
      nap.comment = true;
      await wait(300, g);
    },
    zeds,
    async wakeUp(g) {
      const me = g.me, nap = naps.get(me);
      naps.delete(me);
      if (!nap) return;
      // It lights back up, with a glint.
      nap.comment = false;
      await animate(350, g, t => { nap.level = 1 - t; });
      props.delete(nap);
      me.tint = null;
      fx.star(me.x + 3 * me.s, (me.bbox ? me.bbox.t : me.y - 12 * me.s) + 2 * me.s, 400);
      await wait(150, g);
    },
  },
};
