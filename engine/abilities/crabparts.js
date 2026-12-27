// Clawd's parts for its moves (noodling, headfull, littlehelpers, todosteps): its body is a plain
// block, so it can be any size at all, and there are tiny ones of it that run errands. Not an ability itself.

import { env, readable } from '../core.js';
import { buildCompanion } from '../rig.js';
import { blit } from '../pixels.js';

// Its body `bw` wide and `bh` high on legs `leg` long from now on: it gets there a pixel at a time,
// or `at` once.
export function sized(me, bw, bh, leg = 1, { view = 'front', face = me.face, at = false } = {}) {
  me.target = { bw, bh, leg, view, face };
  if (at) { me.shape = { bw, bh, leg }; me.view = view; me.face = face; }
}

// How big the pixels of what floats over a companion are: words, pictures, lists. They're measured
// by the screen's companions, so they can be read over a small one too.
export const inkUnit = () => Math.max(1, Math.floor(readable() * 0.45));

// ---------- the tiny ones ----------
// One as big as a third of it, in its skin, its feet at (x, y). legs, arms and eyes as in a pose.
// (Not narrower than 8: on a block of 6 its two eyes stand right beside each other and look like one. tools/crab-tiny.test.mjs)
export const TINY = { bw: 8, bh: 3, leg: 1 };
export const tinyUnit = me => Math.max(1, Math.round(me.s * 0.5));
export function drawTiny(me, now, { x, y, s = tinyUnit(me), face = 1, legs = 'stand', armL = 'side', armR = 'side', eyes = 'center', shape = TINY, alpha = 1 }) {
  if (alpha <= 0) return;
  const rig = buildCompanion(me.look.design || me.design, { legs, armL, armR, eyes, face, view: 'front', sit: false, outfit: { body: 'none', head: 'none' },
    extra: me.look.extra, eyeColors: me.look.eyes, ...shape }, now);
  const ctx = env.ctx, a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  blit(rig.px, x, y, s, now, me.look, null, ctx);
  ctx.globalAlpha = a;
}
