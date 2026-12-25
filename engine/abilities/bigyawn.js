// An enormous yawn, in slow motion: up go its long arms, ever so slowly, its mouth opens wide (its
// "yawn" look) and its eyes shut; held a long moment, and down again. Now and then it nods off
// right there on its feet afterwards, tipping a little, until it wakes with a start.

import { wait, animate, chance, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';

const UP = Math.PI * 0.9;            // its arms at the top of the stretch (radians out from hanging down)

// The yawn. `peak(g)` runs while its mouth is open widest (instead of a plain wait): a yawn can
// blow a pest away (slowswipe.js).
export async function yawn(g, peak = null) {
  const me = g.me, p = me.pose;
  setShape(me, 'normal', 'front');
  try {
    await animate(1600, g, t => {
      p.armL = p.armR = UP * easeInOut(t);
      if (t > 0.35) { p.variant = 'yawn'; p.eyes = 'closed'; }
    });
    await (peak ? peak(g) : wait(1200, g));
    await animate(1400, g, t => {
      p.armL = p.armR = UP * (1 - easeInOut(t));
      if (t > 0.45) p.variant = null;
    });
  } finally { p.variant = null; p.armL = p.armR = 'side'; }
  p.eyes = 'center';
}

// Nodding off on its feet: its eyes close and it tips, slowly, a little forward, a z or two, then
// it wakes with a start and blinks.
export async function nodOff(g, ms = 2600) {
  const me = g.me, p = me.pose, s = me.s;
  const zeds = [0.3, 0.75];
  p.eyes = 'closed';
  me.rotAround = 'feet';
  try {
    await animate(ms, g, t => {
      me.rot = 0.07 * easeInOut(Math.min(1, t * 1.6));
      if (t > zeds[0]) { zeds.shift(); fx.zed(me.x + 4 * s, me.y - 13 * s, s); }
    });
  } finally { me.rot = 0; }
  p.eyes = 'wide';
  pulse(me, 'stretch');
  await wait(450, g);
  p.eyes = 'center';
}

export default {
  label: 'Yawns an enormous yawn',
  async idle(g) {
    const me = g.me;
    standHere(me);
    await yawn(g);
    await wait(400, g);
    if (!me.idle || chance(0.5)) await nodOff(g);   // (always when asked to: the preview's Show me)
  },
};
