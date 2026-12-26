// Paint: single squares of a drawing in a color of their own, as a grid beside its letters. A skin somebody made
// for themselves has it (in design.json's "skins", by a key that starts with "my-"), besides what every skin can have:
//   "ink": { "colors": { "a": "#ff5fa2" },                 what there is to paint with, by letters of its own
//            "plain": { "W": "#ff5fa2" },                  the color of a letter where nothing is painted square by
//                                                          square: in drawings without a grid, on limbs without a
//                                                          drawing and on items.
//                                                          It's under a color the person chose for that letter, and over
//                                                          the one from a skin of ours (skins.js, "under")
//            "drawings": { "front": ["..aa.."], ... } }    a grid as large as the drawing with that key: a letter of
//                                                          "colors", or "." for a square that keeps its own color
// What a file may say in it: cleanInk in design-check.js.
//
// The companion made from a player skin can have paint too, in its body (made-file.js checks it): the same "colors" and
// "drawings", no "plain", and
//            "follows": { "a": "É" }                        the letter of the body a color goes along with in every look but its
//                                                          original one; without one, a painted square has there what is under it
//
// A drawing's key is its view ("front", "side", or "left" for a left side drawn by itself), with a look
// ("front.shy") or the size it's drawn for ("side@10x6", "sized"). What is drawn beside the body (limbDrawings):
//   "arm", "armR", "armSide"       its arm ("art" in "arms"; both have it unless there is "armR"), the right one's own
//                                  ("artR") and the one seen from the side ("sideArt")
//   "leg", "legSide"               its leg, and the one seen from the side; where each leg has its own: "leg.0", "leg.1"
//   "leftArm", "leftLeg"           those of a left side drawn by itself
//   "tail", "tailTip"              its tail and the tip of it; "tail.sit", "tailTip.sit" where a look draws it anew,
//                                  "leftTail.sit", "leftTailTip.sit" where one of the left side does
//   "behind.0", "sideBehind.0", "leftBehind.0"   what lies behind it in that view, by its number in the list; where a
//                                  look has its own there, "behind.flap.0", "sideBehind.flap.0", "leftBehind.flap.0"
//   "hanging.0", "sideHanging.0"   what hangs from it, by its number in the list
// A grid lies on the rows as the design has them, and is mirrored with them. What has no drawing (an arm in one color)
// has no key.
//
// The letters under the paint stay, so whatever goes by letters works as without it. A square the rig draws has its
// paint as a fourth value, [column, row, tag, ink]: a letter of "colors", "." where its drawing has a grid and it
// isn't painted, and none where its drawing has no grid. Whoever copies squares takes it along (square in
// pixels.js), and a look makes a color of it (look.color in skins.js).
//
// Pure: nothing from the browser, and nothing it reads is changed.

// The key of the drawing that shows a look in that view (rig.js: artOf; none: ''). A view that hasn't drawn it shows its main
// one, and without that what the front shows. (A left side with no plain drawing of its own shows the right one's.)
export function keyShown(body, view, look) {
  const { side } = body, left = view === 'left' && side?.left, profile = view !== 'front' && (left || side);
  if (profile?.variants?.[look]?.art) return `${left ? 'left' : 'side'}.${look}`;
  if (left?.art) return 'left';
  if (profile && side.art) return 'side';
  return body.variants?.[look]?.art ? `front.${look}` : 'front';
}

// What lies behind it when it shows that look in that view: the list, and what the keys of its drawings begin with. (rig.js draws
// by this. A look can have its own, also none, or have all of that in its drawing: "hanging": false.)
export function behindShown(body, view, look) {
  const { side } = body, left = view === 'left' && side?.left, profile = view !== 'front' && (left || side), shown = profile || body, own = shown.variants?.[look];
  const word = left ? 'leftBehind' : profile ? 'sideBehind' : 'behind';
  return own?.behind ? { word: `${word}.${look}`, list: own.behind } : { word, list: (own?.hanging !== false && shown.behind) || [] };
}

// The paint of one square of a drawing, as the fourth value of a square that shows it.
export const inkAt = (body, key, col, row) => body.ink?.drawings[key]?.[row]?.[col];

// The fourth value where a square may show another letter than the drawing has there (shut eyes, a light that is off):
// `same` says whether it's still that one. A changed letter shows itself, not the paint.
export const inked = (ink, same) => (same || ink === undefined ? ink : '.');
