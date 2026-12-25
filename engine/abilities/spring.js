// Springing onto it, like a coiled spring (Clippy, a paperclip, is one): it faces the pest and
// lets it come a little closer, coils down low, then springs up in a high arc and comes down right
// on top of it, squashing it flat. It bounces off once and lands beside the spot.

import { wait, animate, lerp, clamp, isCurrent } from '../core.js';
import { pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';

const squash = mite => ['#FFFFFF', mite.colors[2], mite.colors[0]];   // white and the pest's own colors

// One spring through the air to x, `height` of its pixels high at the top, over ms.
async function leap(g, x, height, ms) {
  const me = g.me, x0 = me.x, s = me.s, { bw, bh, leg } = me.shapes.normal;
  await animate(ms, g, t => {
    me.x = lerp(x0, x, t);
    me.jump = 4 * height * s * t * (1 - t);
    // Stretched long on the way up, back to itself on the way down.
    me.shape = t < 0.5 ? { bw: bw - 1, bh: bh + 2, leg } : { bw, bh, leg };
  });
  me.jump = 0;
}

export async function springOnto(g, mite) {
  const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, normal = me.shapes.normal, duel = !!mite.foe;
  const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
  const inside = x => (geo ? clamp(x, geo.x1 + 6 * s, geo.x2 - 6 * s) : x);
  p.eyes = dir > 0 ? 'right' : 'left';
  await miteTo(g, mite, me.x + dir * 18 * s, 600);
  // Coiled down low, ready to go...
  me.target = { ...normal, bw: normal.bw + 2, bh: normal.bh - 4, view: 'front', face: me.face };
  await wait(duel ? 240 : 450, g);
  me.target = { ...normal, view: 'front', face: me.face };
  me.moving = true;
  try {
    // ...boing: up and down onto it.
    await leap(g, inside(mite.x), 12, duel ? 400 : 520);
    pulse(me, 'squash');
    mite.hit = 1;
    fx.burst(mite.x, mite.y - s, s, squash(mite), 10, 8, 30, 380);
    killMite(mite);
    await wait(duel ? 80 : 160, g);
    // A bounce off it, back the way it came.
    await leap(g, inside(me.x - dir * 9 * s), 5, duel ? 300 : 360);
    pulse(me, 'squash');
  } finally {
    if (isCurrent(g)) { me.moving = false; me.jump = 0; me.shape = { ...normal }; }
  }
  const q = base?.geom();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };   // it stays where it landed
  await wait(duel ? 60 : 200, g);
}

export default {
  label: 'Springs onto it',
  attack: springOnto,
};
