// A block that a player skin builds with, as a picture for `picture` and `fitScale` in portrait.js: in its own colors as they are in the
// look it has. who: { design, look }.
import { drawBlock, HIGH, LONG } from '../engine/abilities/playerblocks.js';

export function blockPicture({ design, look }, kind) {
  const canvas = document.createElement('canvas'), w = LONG + 2, h = HIGH + 2;
  canvas.width = w; canvas.height = h;
  drawBlock({ design, look, s: 1 }, w / 2, h - 1, { kind, ctx: canvas.getContext('2d') });
  return { canvas, w, h };
}
