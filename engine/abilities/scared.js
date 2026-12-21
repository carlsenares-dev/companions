// Scared: eyes wide, its knees knocking together, the whole of it trembling, and a drop of sweat
// flying off its head. Not an ability itself: other moves use it when something gives a companion a
// fright (a boo, a bug).

import { clockNow } from '../clock.js';
import { tick } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';

const DROP = [[0, 0, '#BFE9FF'], [0, 1, '#7CC8F2'], [1, 1, '#BFE9FF'], [0, 2, '#7CC8F2']];

// A drop of sweat flying off the side of its head and falling.
export function sweat(me) {
  const s = me.s, top = me.bbox ? me.bbox.t : me.y - 18 * s, side = me.view === 'side' ? -me.face : Math.random() < 0.5 ? -1 : 1;
  const x0 = me.x + side * (me.shape.bw / 2 - 1) * s, y0 = top + 3 * s, t0 = clockNow();
  const drop = { kind: 'sweat', owner: me };
  drop.drawFront = now => {
    const t = (now - t0) / 1000;
    if (t > 0.6) { props.delete(drop); return; }
    blit(DROP, x0 + side * 9 * s * t, y0 - 8 * s * t + 30 * s * t * t, s, now, null);
  };
  props.add(drop);
}

// Trembling for ms: knees knocking (its legs in and out), a shake, eyes wide, now and then a drop
// of sweat. Its arms stay as they are (hands up to its face, if the caller put them there).
export async function shiver(g, ms = 700) {
  const me = g.me, p = me.pose, t0 = clockNow(), legs = p.legs, stride = p.stride, rot = me.rot, around = me.rotAround;
  p.eyes = 'wide';
  sweat(me);
  try {
    while (clockNow() - t0 < ms) {
      await tick(g);
      const k = Math.floor((clockNow() - t0) / 55);
      // Knees in, knees out (side-on: a little forward and back).
      if (me.view === 'side') { p.legs = 'walk'; p.stride = k % 2 ? 0.25 : -0.25; } else p.legs = k % 2 ? 'walkA' : 'walkB';
      me.rot = rot + (k % 2 ? 0.035 : -0.035);
      if (Math.random() < 0.01) sweat(me);
    }
  } finally {
    p.legs = legs; p.stride = stride; me.rot = rot; me.rotAround = around;
  }
}
