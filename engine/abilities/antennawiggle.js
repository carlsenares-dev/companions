// The Android robot's antennae: now and then they perk up as if they'd caught a signal and twitch in
// turn, left, right, left, right, a little signal wave going out from the tip of each one that
// twitches up, while it looks up at them. Then they settle back as they were.
//
// Its design draws the looks (front and side): "perk" (both straight up), "tiltL" and "tiltR" (one up,
// the other flat).

import { wait, rand } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';

const WAVE = ['#FFFFFF', '#B8F5D2'];
// A signal wave: a little arc, opening to the right (mirrored for the left).
const ARC = [[0, 0], [1, 1], [1, 2], [0, 3]];

// Its antenna tips in the "perk" look, on screen: [left, right].
const tips = me => (me.view === 'side' ? [[2, 0], [7, 0]] : [[2, 0], [8, 0]]).map(at => pointOf(me, at));

// A wave going out from a tip, to one side.
function signal(me, at, side) {
  const k = Math.max(1, Math.round(me.s * 0.6));
  const art = ARC.map(([c, r]) => [side * c, r, WAVE[r % 3 ? 1 : 0]]);
  fx.emit({ kind: 'sprite', art, x: at.x + side * 2 * me.s, y: at.y - 2 * k, vx: side * 9 * me.s, vy: -2 * me.s, life: 420, scale: k });
}

export default {
  label: 'Gets signal',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(150, g);
    try {
      // Up they go: a signal.
      p.eyes = 'up';
      p.variant = 'perk';
      fx.star(me.x, (me.bbox ? me.bbox.t : me.y - 18 * me.s) - me.s, 380);
      await wait(450, g);
      for (let k = 0; k < 4 + Math.floor(rand(0, 3)); k++) {
        const left = k % 2 === 0;
        p.variant = left ? 'tiltL' : 'tiltR';
        signal(me, tips(me)[left ? 0 : 1], left ? -1 : 1);
        await wait(170, g);
      }
      p.variant = 'perk';
      await wait(380, g);
    } finally { p.variant = null; }
    p.eyes = 'center';
    await wait(150, g);
  },
};
