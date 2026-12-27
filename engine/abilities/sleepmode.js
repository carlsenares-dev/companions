// Sleeping the way a screen does: it dims down, eyes shut, and its z's come out of a code comment,
// a green "//" by its head with the z's rising from it like the comment's text. Waking, it lights
// back up. On an edge it sits down to sleep; on the floor it stays on its feet.

import { napTint, endDrawing } from './temporary.js';
import { wait, animate } from '../core.js';
import { sitsToSleep } from '../companion.js';
import { mixHex } from '../color.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { Recent } from '../recent.js';
import * as fx from '../particles.js';

const DIM = 0.55;                 // how bright it stays, asleep (1: not dimmed at all)
const STEPS = 6;                  // the dimming goes in this many steps
const SLASHES = sprite(`
..C..C
.C..C.
C..C..
`, { C: '#6A9955' }, 0, -3);

// A solid hex color dimmed by `level` (0..1, in steps). Moving skins can supply a new color
// for each square in each frame. A pixel on standby dims the same way (standby.js).
const dimmed = new Recent(2048);
export function dim(color, level) {
  const step = Math.round(level * STEPS) / STEPS;
  if (color[0] !== '#' || color.length !== 7 || step <= 0) return color;
  const key = color + step;
  const kept = dimmed.get(key);
  if (kept !== undefined) return kept;
  const mixed = mixHex(color, 1 - (1 - DIM) * step);
  dimmed.set(key, mixed);
  return mixed;
}

// Where its z's start: just above its head, a little to the side.
const zeds = me => ({ x: me.x + 4 * me.s, y: (me.bbox ? me.bbox.t : me.y - 12 * me.s) + me.s });
const naps = new WeakMap();


export default {
  label: 'Sleep mode',
  sleep: {
    cutShort: endDrawing,
    async fallAsleep(g) {
      const me = g.me;
      sitsToSleep(me);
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
      napTint(me, c => (props.has(nap) ? dim(c, nap.level) : c));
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
      endDrawing(me);
      fx.star(me.x + 3 * me.s, (me.bbox ? me.bbox.t : me.y - 12 * me.s) + 2 * me.s, 400);
      await wait(150, g);
    },
  },
};
