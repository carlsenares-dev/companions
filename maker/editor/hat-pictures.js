// Companions with a hat on that somebody is making, as the engine draws them: small pictures. (Where it sits: engine/hat-place.js.)
import { clockNow } from '../../engine/clock.js';
import { drawCompanion, makeCompanion, setShape, snapShape } from '../../engine/companion.js';
import { env } from '../../engine/core.js';
import { placeOf, squaresOf } from '../../engine/hat-place.js';
import { showHat } from '../../engine/outfits.js';
import { lookFor } from '../../engine/skins.js';
import { hangStill } from '../../ui/draw-portrait.js';

// How many squares it is wide on each side of its middle, and high: without a hat of its own.
export function sizeOf(design) {
  const all = squaresOf(design), columns = all.map(({ c }) => c), rows = all.map(({ r }) => r);
  return { side: Math.max(-Math.min(...columns), Math.max(...columns) + 1), high: -Math.min(...rows) };
}

// Draws it into a canvas of so many CSS pixels, its feet on the lower edge, in its own colors or in `look`. hat: one somebody made, or null.
// scale: CSS pixels a square of it. isTurned: from the side, facing left. rows: only so many of its own from the top down, the rest is cut off.
export function drawWith(canvas, design, hat, { wide, high, scale, look = lookFor(design, 'original'), isTurned = false, rows = Infinity }) {
  const dpr = globalThis.devicePixelRatio || 1, k = Math.max(1, Math.floor(scale * dpr)), pen = canvas.getContext('2d');
  const head = hat ? showHat(hat, placeOf) : 'none';
  canvas.width = Math.round(wide * dpr); canvas.height = Math.round(high * dpr);
  Object.assign(canvas.style, { width: `${wide}px`, height: `${high}px` });
  const one = Object.assign(makeCompanion(design, k), { look, outfit: { body: 'none', head }, x: Math.round(canvas.width / 2), y: canvas.height + Math.max(0, sizeOf(design).high - rows) * k }), was = env.ctx;
  if (isTurned) { setShape(one, 'side', 'side', -1); snapShape(one); }
  hangStill(one);
  env.ctx = pen;
  try { drawCompanion(one, clockNow()); } finally { env.ctx = was; }
}
// The largest scale at which it fits there with a hat of so many rows, in whole and half pixels.
export function scaleFor(design, { wide, high, hat = 0, most = 12 }) {
  const { side, high: tall } = sizeOf(design);
  return Math.max(1, Math.min(most, Math.floor(2 * Math.min(wide / (2 * side), high / (tall + hat))) / 2));
}
