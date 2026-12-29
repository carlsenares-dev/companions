// The head tilt: something was said that might have been "walk". It looks up, its head goes over to
// one side, and over to the other, thinking it through; then it decides that whatever it was, it was
// good, and pants and wags.
//
// tilt() is for others that listen with their head on one side too (snowhunt.js: the fox). It needs
// a "neck" in the design's body: the joint its head turns on, seen from the front.

import { wait, animate, lerp, easeInOut, chance, rand } from '../core.js';
import { cast, setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';

const HUH = [[-1, 0], [0, 0], [1, 1], [0, 2], [0, 4]].map(([c, r]) => [c, r, '#FFE38A']);   // a "?"

// Its head over to one side (to: -1..1, 0 straight), over ms.
export async function tilt(g, to, ms = 260) {
  const p = g.me.pose, from = p.nod || 0;
  await animate(ms, g, t => { p.nod = lerp(from, to, easeInOut(t)); });
}

// Its tail going from side to side behind it, seen from the front (its "wag" look, or `looks`).
export async function wagFront(g, ms, looks = [null, 'wag']) {
  const p = g.me.pose, n = Math.round(ms / 130);
  try { for (let k = 0; k < n; k++) { p.variant = looks[k % 2]; await wait(130, g); } } finally { p.variant = null; }
}

export default {
  label: 'Tilts head',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    await wait(250, g);
    // Did somebody say something? (Toward whoever is nearest, or up at you.)
    const near = cast.filter(o => o !== me && o.alpha > 0.5).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    p.eyes = near && Math.abs(near.x - me.x) < 60 * s ? (near.x < me.x ? 'left' : 'right') : 'up';
    await wait(500, g);
    const side = chance(0.5) ? 1 : -1;
    try {
      await tilt(g, side);
      fx.emit({ kind: 'sprite', art: HUH, x: me.x + side * 6 * s, y: (me.bbox?.t ?? me.y - 15 * s) - 4 * s, vy: -2.5 * s, life: 1000, scale: Math.max(1, Math.round(s * 0.8)) });
      p.eyes = 'center';
      await wait(rand(800, 1200), g);
      await tilt(g, -side, 340);
      await wait(rand(700, 1000), g);
      if (chance(0.5)) { await tilt(g, side, 340); await wait(500, g); }
      await tilt(g, 0, 200);
    } finally { p.nod = 0; }
    // Whatever it was, it was good.
    await wagFront(g, 1600, ['pant', 'pantwag']);
    p.eyes = 'center';
    await wait(200, g);
  },
};
