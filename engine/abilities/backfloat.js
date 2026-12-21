// Floating on its back, as a sea otter does: from where it stands in the middle of a pond (pond.js)
// it hops in with a splash and turns over onto its back (its design's "float" look, side-on, a
// drawing of its own), paws on its chest, bobbing gently on the water; and climbs out again on the
// side it faces and lands on its feet. With no pond it lies down on its back where it is. Not an
// ability itself: its sleeping in kelp, its lunch on its chest and holding hands with the
// capybara use it.

import { wait, animate, lerp, clamp, easeOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { splash } from './water.js';
import { inWater, waterLine, waterOf } from './pond.js';

const UNDER = 1;                      // rows of it under water as it floats

// Over onto its back in `look` (a side view look, "float" by default), facing `face`, all at once.
export function onBack(me, face, look = 'float') {
  const art = me.design.body.side?.variants?.[look]?.art;
  Object.assign(me.pose, { legs: 'none', sit: false, variant: art ? look : null });
  me.target = art ? { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face } : { ...me.shapes.sideLie, view: 'side', face };
  snapShape(me);
}

// The height it floats at in the pond (me.jump), and a gentle bob on the water around it.
export const floatHeight = (me, pond) => inWater(me, pond, UNDER);
export const bobbing = (me, base, now) => { me.jump = base + (Math.sin(now / 650) > 0.2 ? 0 : me.s); };

// Into the pond (or, with none, down on its back where it is): a little hop, a splash, and it's
// floating on its back facing `face`. Returns the height it floats at.
export async function floatIn(g, pond, face) {
  const me = g.me, s = me.s;
  setShape(me, 'side', 'side', face);
  await wait(200, g);
  if (!pond) { onBack(me, face); await wait(200, g); return 0; }
  await animate(300, g, t => { me.jump = Math.sin(Math.PI * t) * 6 * s + t * 2 * s; });
  onBack(me, face);
  splash(me, me.x, waterLine(pond), waterOf(pond), 0.9);
  const h = floatHeight(me, pond);
  await animate(500, g, t => { me.jump = lerp(2 * s, h, easeOut(t)); });
  me.jump = h;
  return h;
}

// Out of the pond on the side it faces, or the side `dir` says (or up off its back, with no pond),
// onto its feet.
export async function floatOut(g, pond, dir = g.me.face || 1) {
  const me = g.me, p = me.pose, s = me.s, face = dir;
  Object.assign(p, { legs: 'stand', variant: null });
  setShape(me, 'side', 'side', face);
  snapShape(me);
  if (!pond) { await wait(200, g); return; }
  const base = me.anchor ? baseOf(me.anchor) : null, q = base?.geom();
  const x0 = me.x, h0 = me.jump, x1 = q ? clamp(pond.x + face * (pond.r + 5) * s, q.x1 + 6 * s, q.x2 - 6 * s) : x0;
  splash(me, me.x, waterLine(pond), waterOf(pond), 0.6);
  me.moving = true;
  try {
    await animate(420, g, t => { me.x = lerp(x0, x1, t); me.jump = lerp(h0, 0, t) + Math.sin(Math.PI * t) * 8 * s; });
  } finally {
    me.moving = false; me.jump = 0;
    if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
  }
}
