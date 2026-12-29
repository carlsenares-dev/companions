// One picture of an animation for the tab Moves. Compare the squares in the same view, from the middle of its feet.
import { laidFlat } from '../engine/at-rest.js';
import { drawCompanion, makeCompanion, rigOf } from '../engine/companion.js';
import { env } from '../engine/core.js';
import { plays, shapeIn } from '../engine/play-pictures.js';
import { lookFor } from '../engine/skins.js';
import { lazyPicture } from '../ui/portrait.js';
import { measure } from './stage-world.js';

// The size and ground of tools/stills/film.js, measured on the companion as it came.
const SIZE = { w: 236, h: 116 }, scales = new WeakMap();
function scaleOf(base) {
  if (!scales.has(base)) {
    const { up, side } = measure(makeCompanion(base, 1));
    scales.set(base, up <= 20 && side <= 13 ? 4 : up <= 27 && side <= 18 ? 3 : 2);
  }
  return scales.get(base);
}

export function mostChanged(me, play) {
  const { design, look, shapes } = me, { view, steps } = play;
  const squares = () => laidFlat(rigOf(me, 0), look);
  Object.assign(me.pose, { pace: 0, variant: null });
  Object.assign(me, { view, shape: view === 'side' ? shapes.side : shapes.normal });
  const standing = squares(), seen = new Set();
  let best = null, most = -1;
  for (const [i, [variant]] of steps.entries()) {
    if (seen.has(variant)) continue;
    seen.add(variant);
    me.pose.variant = variant;
    me.shape = shapeIn(look.design || design, play, i);
    const now = squares();
    if (!now.size) continue;
    let changed = standing.size;
    for (const [at, { color }] of now) {
      if (!standing.has(at)) changed++;
      else if (standing.get(at).color === color) changed--;
    }
    if (changed > most) { most = changed; best = { variant, shape: me.shape }; }
  }
  return best;
}

export function animationStill(base, alone, skin, paint) {
  return lazyPicture(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: SIZE.w, height: SIZE.h }), picture = { canvas, ...SIZE };
    const { design, why } = alone(), play = design?.plays?.[0];
    if (why || !play) return picture;
    const me = makeCompanion(design, scaleOf(base));
    me.look = lookFor(design, skin, paint);
    if (!plays(me, play)) return picture;
    const best = mostChanged(me, play);
    if (!best) return picture;
    me.pose.variant = best.variant;
    me.shape = best.shape;
    me.x = SIZE.w / 2; me.y = SIZE.h - 3 * me.s;
    const ctx = canvas.getContext('2d'), before = env.ctx;
    ctx.fillStyle = 'rgba(138,138,138,.42)';
    ctx.fillRect(0, me.y, SIZE.w, SIZE.h);
    env.ctx = ctx;
    try { drawCompanion(me, 0); } finally { env.ctx = before; }
    return picture;
  }, SIZE);
}
