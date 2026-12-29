// From a picture, or a part of it, to a drawing: both steps of picture.js, with what was seen in the part that was asked for
// last kept, so that another size or fewer colors don't look for it again. Pure, for a worker (picture-worker.js) and for a
// page that can't have one (picture-reader.js).
//
//   const draw = createDrawer(picture);                      // { width, height, data } as in picture.js
//   draw({ part, size, colors, background })                 // part: [left, top, width, height] in its pixels, or null: all of it
//     -> { art, colors, kept }, as drawingOf gives them, or { problem }: readPicture's, or "nothing" when nothing is left
//
// size and colors count only for what is shrunk. Pixel art keeps every square and every color, whatever they say.
import { COLORS, drawingOf, readPicture, SIZES } from './picture.js';

export function partOf({ width, data }, [left, top, w, h]) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) { const from = ((top + y) * width + left) * 4; out.set(data.subarray(from, from + w * 4), y * w * 4); }
  return { width: w, height: h, data: out };
}

export function createDrawer(picture) {
  let last = null;                                             // { key, picture, read, usual: Map(background -> the drawing at its suggested size) }
  return ({ part = null, size = SIZES.usual, colors, background }) => {
    const key = String(part);
    if (last?.key !== key) { const its = part ? partOf(picture, part) : picture; last = { key, picture: its, read: readPicture(its), usual: new Map() }; }
    const { picture: its, read, usual } = last;
    if (read.problem) return { problem: read.problem };
    if (!usual.has(background)) usual.set(background, drawingOf(its, read, { background, size: 'auto' }));
    let drawing = usual.get(background);
    if (drawing?.kept.as === 'small') {
      if (size === 'auto') size = drawing.kept.size;
      if (size !== drawing.kept.size || (colors ?? COLORS.usual) !== COLORS.usual) drawing = drawingOf(its, read, { size, colors, background });
    }
    return drawing ? { art: drawing.art, colors: drawing.colors, kept: drawing.kept } : { problem: 'nothing' };
  };
}
