// Paint: single squares of a drawing in a color of their own, as a grid beside its letters. A skin somebody made
// for themselves has it (in design.json's "skins", by a key that starts with "my-"), besides what every skin can have:
//   "ink": { "colors": { "a": "#ff5fa2" },                 what there is to paint with, by letters of its own
//            "plain": { "W": "#ff5fa2" },                  the color of a letter where nothing is painted square by
//                                                          square: in drawings without a grid, on limbs, tail and items.
//                                                          It's under a color the person chose for that letter, and over
//                                                          the one from a skin of ours (skins.js, "under")
//            "drawings": { "front": ["..aa.."], ... } }    a grid as large as the drawing with that key: a letter of
//                                                          "colors", or "." for a square that keeps its own color
// What a file may say in it: cleanInk in design-check.js.
// A drawing's key is its view ("front", "side", or "left" for a left side drawn by itself), with a look
// ("front.shy") or the size it's drawn for ("side@10x6", "sized").
//
// The letters under the paint stay, so whatever goes by letters works as without it. A square the rig draws has its
// paint as a fourth value, [column, row, tag, ink]: a letter of "colors", "." where its drawing has a grid and it
// isn't painted, and none where its drawing has no grid. Whoever copies squares takes it along (square in
// pixels.js), and a look makes a color of it (look.color in skins.js).
//
// Pure: nothing from the browser, and nothing it reads is changed.

// The drawing of a body with that key, or undefined.
export function drawingOf(body, key) {
  const [, view, look, size] = /^(front|side|left)(?:\.([^.@]+)|@(\d+x\d+))?$/.exec(key) || [];
  const of = view === 'front' ? body : view === 'side' ? body.side : view && body.side?.left;
  return (look ? of?.variants?.[look] : size ? of?.sized?.[size] : of)?.art;
}

// The key of the drawing that shows a look in that view (rig.js: artOf; none: ''). A view that hasn't drawn it shows its main
// one, and without that what the front shows. (A left side with no plain drawing of its own shows the right one's.)
export function keyShown(body, view, look) {
  const { side } = body, left = view === 'left' && side?.left, profile = view !== 'front' && (left || side);
  if (profile?.variants?.[look]?.art) return `${left ? 'left' : 'side'}.${look}`;
  if (left?.art) return 'left';
  if (profile && side.art) return 'side';
  return body.variants?.[look]?.art ? `front.${look}` : 'front';
}

// The paint of one square of a drawing, as the fourth value of a square that shows it.
export const inkAt = (body, key, col, row) => body.ink?.drawings[key]?.[row]?.[col];

// The fourth value where a square may show another letter than the drawing has there (shut eyes, a light that is off):
// `same` says whether it's still that one. A changed letter shows itself, not the paint.
export const inked = (ink, same) => (same || ink === undefined ? ink : '.');
