// A good scratch behind the ear, the old desktop cat's way (Neko, the classic's "kaki"): sitting up
// facing you, it brings a hind leg up behind its ear and scratches away (its "kaki1" and "kaki2"
// looks: the paw up and down), eyes shut, leaning into it, a few tufts of fur flying.

import { wait, rand } from '../core.js';
import * as fx from '../particles.js';
import { sitUp } from './nekowash.js';

// Scratching for about ms.
export async function scratch(g, ms = 1400) {
  const me = g.me, p = me.pose, s = me.s, fur = [me.look.color('@W', 0, 0, 0), me.look.color('@w', 0, 0, 0)];
  try {
    me.rot = 0.07;                                          // leaning into it (a smooth turn of the whole drawing)
    for (let t = 0; t < ms; t += 180) {
      p.variant = 'kaki1'; await wait(90, g);
      p.variant = 'kaki2'; await wait(90, g);
      if (Math.random() < 0.35) fx.emit({ kind: 'square', x: me.x + 6 * s, y: me.y - 11 * s, vx: rand(2, 6) * s, vy: -rand(2, 5) * s, g: 9 * s, life: 420, size: 0.5, color: fur[Math.floor(Math.random() * 2)], fade: 0.8 });
    }
  } finally { p.variant = null; me.rot = 0; }
}

export default {
  label: 'Scratches ear',
  size: 'small',
  async idle(g) {
    await sitUp(g);
    await scratch(g, rand(1100, 1800));
    g.me.pose.blink = true; await wait(140, g); g.me.pose.blink = false;
    await wait(250, g);
  },
};
