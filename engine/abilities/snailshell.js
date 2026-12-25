// Into its shell and back out, the way a snail does: its eye stalks pull in and its soft body
// slides in after them, and there's only its shell on the ground (its design's "shell" look, at its
// own size); coming out, its eye stalks peek out first (its "peek" look) and blink, then it slides
// out with a little stretch. Not an ability itself: what its hops, its drop, its fright and its naps
// share.

import { wait, animate, rand, pick } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import * as fx from '../particles.js';

// The look at its own size (side-on, facing `face`), snapped to at once.
function lookAt(me, name, face) {
  const art = me.design.body.side.variants[name].art;
  me.pose.variant = name;
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face };
  snapShape(me);
}

// A few glistening drops as it squishes in or out.
function glisten(me, n = 4) {
  const s = me.s;
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: me.x + me.face * rand(2, 6) * s, y: me.y - rand(0, 3) * s, vx: rand(-6, 6) * s, vy: -rand(4, 9) * s, g: 40 * s,
      life: rand(220, 340), size: rand(0.35, 0.55), color: pick(['#FFFFFF', '#E3F0FB', '#D3DFEE']), fade: 0.9 });
  }
}

// In it goes, facing `face`. quick: in a fright.
export async function tuckIn(g, face = g.me.face, { quick = false } = {}) {
  const me = g.me;
  setShape(me, 'side', 'side', face);
  await wait(quick ? 40 : 200, g);
  pulse(me, 'sideSquash');
  await wait(quick ? 40 : 110, g);
  lookAt(me, 'peek', face);
  await wait(quick ? 50 : 140, g);
  lookAt(me, 'shell', face);
  glisten(me, quick ? 5 : 3);
  await wait(quick ? 80 : 200, g);
}

// A tremble in its shell (still frightened).
export async function tremble(g, ms = 500) {
  const me = g.me;
  me.rotAround = 'center';
  try { await animate(ms, g, t => { me.rot = 0.06 * Math.sin(t * ms / 18); }); } finally { me.rot = 0; me.rotAround = 'feet'; }
}

// Back out: its eye stalks peek out for `peek` ms first (a blink), then it slides out side-on.
export async function comeOut(g, { peek = 600 } = {}) {
  const me = g.me, p = me.pose;
  if (peek) {
    lookAt(me, 'peek', me.face);
    p.eyes = 'center';
    await wait(peek * 0.6, g);
    p.blink = true; await wait(110, g); p.blink = false;
    await wait(peek * 0.4, g);
  }
  p.variant = null;
  setShape(me, 'side', 'side', me.face);
  snapShape(me);
  pulse(me, 'sideSquash');
  glisten(me, 2);
  await wait(200, g);
}
