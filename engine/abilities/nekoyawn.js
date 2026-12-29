// A big yawn, the old desktop cat's way (Neko, the classic's "akubi"): its ears go out to the
// sides, its eyes shut and its mouth opens wide (its "akubi" look), held a moment; then it smacks
// its lips and blinks. On its own it stretches first, front paws out and its back end up.

import { wait, animate, rand } from '../core.js';
import { setShape } from '../companion.js';
import { sitUp } from './nekowash.js';

export async function yawn(g) {
  const me = g.me, p = me.pose;
  try {
    p.variant = 'akubi';
    setShape(me, 'stretch');                                // a little taller as it opens up
    await wait(rand(800, 1100), g);
  } finally { p.variant = null; setShape(me, 'normal'); }
  p.eyes = 'closed'; await wait(220, g);
  p.eyes = 'center';
}

// A long stretch side-on: down in front, up behind, then back up.
async function stretch(g) {
  const me = g.me, side = me.shapes.side, face = Math.random() < 0.5 ? 1 : -1;
  setShape(me, 'side', 'side', face);
  await wait(320, g);
  me.rotAround = 'center';
  try {
    await animate(500, g, t => { me.rot = -face * 0.16 * t; me.target = { ...side, leg: side.leg - (t > 0.5 ? 1 : 0), view: 'side', face }; });
    await wait(600, g);
    await animate(350, g, t => { me.rot = -face * 0.16 * (1 - t); });
  } finally { me.rot = 0; me.rotAround = 'feet'; me.target = { ...side, view: 'side', face }; }
  await wait(150, g);
}

export default {
  label: 'Yawns',
  size: 'small',
  async idle(g) {
    if (g.me.anchor?.rest === 'stand') await stretch(g);
    await sitUp(g);
    await yawn(g);
    await wait(300, g);
  },
};
