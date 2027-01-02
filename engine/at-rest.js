// A companion laid flat: which square of the grid shows what, of all that the rig draws over each other (standing.js,
// lay-plays.js, play-pictures.js). And how it stands at rest: its main drawing at its own size with its limbs, its tail and
// what hangs from it or behind it, without an outfit and without anything of a moment: no light that blinks or flickers,
// no step of its idle animation, no clock's hands, what hangs from it straight down.
//
// Squares are counted as in rig.js: column 0 begins at its middle, row -1 is the lowest one above the ground.
//
// (Small on purpose: play-pictures.js asks it how high a picture stands, and brings it along on a website, with the file of
// a companion that has animations of its own.)

import { asDrawing } from './block.js';
import { opaque } from './color.js';
import { colorOf } from './pixels.js';
import { buildCompanion, shapesOf } from './rig.js';
import { lookFor } from './skins.js';

// Its drawing of a view, or undefined. (A side view can be without one of its own: then it has none here. Of a block it's the one
// that block.js has.)
export function mainOf(design, view) {
  const { body } = asDrawing(design);
  return (view === 'side' ? body.side : body)?.art;
}

// The design with nothing in it that changes by itself, and the pose it stands in: { design, pose }, or null without a
// drawing for that view.
// (Nor with the light and dark edges some skins give a block: each square has just its letter.)
export function standsAtRest(given, view) {
  const design = asDrawing(given), art = mainOf(design, view);
  if (!art) return null;
  const { body } = design, side = body.side && { ...body.side, sized: undefined };
  return { design: { ...design, body: { ...body, side, sized: undefined, cycle: undefined, flicker: undefined, blink: undefined, hands: undefined, edged: undefined } },
    pose: { view, face: 1, bw: art[0].length, bh: art.length, leg: shapesOf(design)[view === 'side' ? 'side' : 'normal'].leg, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', pace: 0 } };
}

// What shows on each square of what buildCompanion gave: a Map from a number for the square (squareOf) to
// { c, r, tag, color, layer, at }: its column and row, its tag, its color ("#rrggbb", a see-through one as if it were
// solid; what can't be seen at all isn't there), and which pixel of which layer that is. look: colors the tags.
export function laidFlat({ layers }, look) {
  const top = new Map(), colors = new Map();
  const colorNow = (tag, c, r) => { if (!colors.has(tag)) { const color = colorOf(tag, c, r, 0, look); colors.set(tag, opaque(color) ? color.slice(0, 7).toLowerCase() : null); } return colors.get(tag); };
  const put = (c, r, tag, layer, at) => { const color = colorNow(tag, c, r); if (color) top.set(squareOf(c, r), { c, r, tag, color, layer, at }); };
  layers.forEach(({ px, limb }, layer) => { if (px) px.forEach(([c, r, tag], at) => put(c, r, tag, layer, at)); else for (const [c, r, at] of underLimb(limb)) put(c, r, limb.px[at][2], layer, at); });
  return top;
}
export const squareOf = (c, r) => (r + 512) * 1024 + c + 512;

// The squares of the grid that a turned limb covers by more than half: [column, row, which of its pixels covers the most of it].
const FINE = 16;                                               // (so many points to a side of a square are asked)
export function underLimb({ px, pivot: [x0, y0], ox, oy, w, n, angle }) {
  // (Counted in a grid of numbers, since a frame of it is laid flat for every animation that is laid in: own[row * cols + column] is
  // which pixel lies there, or -1. found: those met in one square, in that order.)
  const cos = Math.cos(angle), sin = Math.sin(angle), out = [], cols = 1 + Math.max(-1, ...px.map(([j]) => j)), rows = 1 + Math.max(-1, ...px.map(([, k]) => k)), own = new Int16Array(cols * rows).fill(-1), hits = new Int16Array(px.length);
  px.forEach(([j, k], at) => { own[k * cols + j] = at; });
  const xs = [], ys = [];
  for (const x of [ox, ox + w]) for (const y of [oy, oy + n]) { xs.push(x0 + x * cos - y * sin); ys.push(y0 + x * sin + y * cos); }
  for (let r = Math.floor(Math.min(...ys)); r < Math.max(...ys); r++) for (let c = Math.floor(Math.min(...xs)); c < Math.max(...xs); c++) {
    const found = [];
    let all = 0;
    for (let i = 0; i < FINE; i++) for (let j = 0; j < FINE; j++) {
      const dx = c + (j + 0.5) / FINE - x0, dy = r + (i + 0.5) / FINE - y0, row = Math.floor(dy * cos - dx * sin - oy), col = Math.floor(dx * cos + dy * sin - ox);
      const at = row >= 0 && row < rows && col >= 0 && col < cols ? own[row * cols + col] : -1;
      if (at >= 0) { all++; if (!hits[at]++) found.push(at); }
    }
    if (all > FINE * FINE / 2) out.push([c, r, found.reduce((most, at) => (hits[at] > hits[most] ? at : most))]);
    for (const at of found) hits[at] = 0;
  }
  return out;
}

// It at rest in its own colors: { squares (laidFlat), lowest: the row of its lowest square, rig, design, pose }, or null
// without a drawing for that view or with nothing to see.
export function atRest(design, view) {
  const rest = standsAtRest(design, view);
  if (!rest) return null;
  const { design: still, pose } = rest, rig = buildCompanion(still, pose, 0), squares = laidFlat(rig, lookFor(design));
  return squares.size ? { ...rest, rig, squares, lowest: [...squares.values()].reduce((low, { r }) => Math.max(low, r), -Infinity) } : null;
}
