// Sitting down on its haunches for a while, like a dog, a cat or a fox told to sit: it turns
// side-on and sits (its design's "sit" side view: a drawing of its own, its legs drawn in,
// standing on the ground, as tall as it stands so its head stays put), looks about, sweeps its
// tail now and then, and gets up again. sitDown and standUp are for other abilities too (a cat
// sits down before it kneads or swats).

import { clockNow } from '../clock.js';
import { wait, rand, chance } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { wag } from './wag.js';

// Down onto its haunches, facing `face` (1 right, -1 left). False if it has no sitting drawing.
export async function sitDown(g, face) {
  const me = g.me, p = me.pose, art = me.design.body.side?.variants?.sit?.art;
  if (!art) return false;
  setShape(me, 'side', 'side', face);
  await wait(300, g);
  Object.assign(p, { variant: 'sit', legs: 'none' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face };
  snapShape(me);                                             // its own drawing at its own size, at once
  await wait(250, g);
  return true;
}

// Up on its legs again, and facing front.
export async function standUp(g) {
  const me = g.me, p = me.pose;
  Object.assign(p, { variant: null, legs: 'stand', tail: 0 });
  setShape(me, 'side', 'side', me.face);
  snapShape(me);
  await wait(250, g);
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'Sits down',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    if (me.anchor?.rest !== 'stand') return;
    const face = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1;
    if (!await sitDown(g, face)) return;
    const end = clockNow() + rand(4000, 7000);
    while (clockNow() < end) {
      const r = Math.random();
      if (r < 0.3) { p.eyes = chance(0.5) ? 'left' : 'right'; await wait(rand(500, 900), g); p.eyes = 'center'; }
      else if (r < 0.55 && me.design.body.side?.tail) await wag(g, rand(700, 1100), 0.3);
      else if (r < 0.7) { p.blink = true; await wait(140, g); p.blink = false; }
      await wait(rand(500, 1100), g);
    }
    await standUp(g);
  },
};
