// Washing its face, the old desktop cat's way (Neko, the classic's "jare"): sitting up facing you,
// it lifts a front paw to its cheek with its eyes shut and licks it, and rubs, a few times over (its
// "wash1" and "wash2" looks), then a blink, all clean.
//
// sitUp() and wash() are for its play with the pointer too (nekochase.js), as are scratch and yawn
// (nekoscratch.js, nekoyawn.js).

import { wait, rand } from '../core.js';
import { setShape, resetPose } from '../companion.js';
import { standHere } from '../acts.js';

// Sitting up facing you (its front drawing is the cat sitting, as the classic's "stop").
export async function sitUp(g) {
  const me = g.me;
  standHere(me);
  resetPose(me);
  setShape(me, 'normal', 'front');
  await wait(220, g);
}

// `rounds` of licking the paw and rubbing the cheek.
export async function wash(g, rounds = 3) {
  const p = g.me.pose;
  try {
    for (let k = 0; k < rounds; k++) {
      for (let i = 0; i < 3; i++) { p.variant = 'wash1'; await wait(170, g); p.variant = 'wash2'; await wait(150, g); }
      p.variant = null;
      await wait(rand(250, 450), g);
    }
  } finally { p.variant = null; }
}

export default {
  label: 'Washes face',
  size: 'small',
  async idle(g) {
    const p = g.me.pose;
    await sitUp(g);
    await wash(g, 3);
    p.blink = true; await wait(140, g); p.blink = false;
    await wait(300, g);
  },
};
