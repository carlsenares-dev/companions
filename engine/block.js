// Clawd's body is no drawing. It's a block, rows of equal width in any size at all (block-shape.js).
//
// Whoever colors single squares of it, or draws pictures of it, needs a drawing all the same. This is the one: the block as it
// stands, square by square, with one letter for its body. It's worked out from the design and is in no file. At rest the two
// look the same. In other sizes they don't: a drawing is made larger and smaller evenly, a block keeps its eyes. So the block is
// what moves about, with the paint on it, and the drawing is only shown for a picture of an animation, which is one.
//
//   asDrawing(design)          the design with that drawing for its body, or the one given when its body is a drawing already. The
//                              same design always gives the same one. With the pictures that are laid into the block's design. (A
//                              block that doesn't say how large it stands, in "shapes", has no drawing: it's given back, too)
//   asBlock(design, drawn)     the other way: the block's design with the plays, the moves and the skins of `drawn`, one that came
//                              of asDrawing(design), and with the pictures in it. The very design when nothing was laid in
//   isBlockDrawing(body)       whether a body is that drawing
//   sideOf(front)              the paint of its side, taken from the front's ({ on, ink }, as a skin's file has them)
//   sidePlaces(art)            and which square of the front each square of the side is, as matchOf gives it (carry.js)
//   colorsIn(skin)             the colors in a skin's file, by the names they have in the drawing
//   colorsFor(colors)          the other way: by the names they have in a file
//
// Pure: nothing from the browser, and nothing given to it is changed.

import { LETTER, placesOn } from './block-shape.js';

// ---------- the drawing ----------
// The block as it stands: { art, eyes, legs, arms }.
const standing = ([w, h], side) => { const { eyes, legs, arms } = placesOn(w, h, side); return { art: Array(h).fill(LETTER.repeat(w)), eyes, legs, arms }; };

const drawings = new WeakMap(), blocks = new WeakMap();        // a design -> its drawing; the body of a drawing -> the block's
export function asDrawing(design) {
  if (design.body.kind !== 'block' || !design.shapes) return design;
  if (!drawings.has(design)) {
    const { colors, shapes, body: { eyes, palette, variants, side, ink } } = design, front = standing(shapes.normal), turned = standing(shapes.side, true);
    // (edged: its first and last row have a light and a dark edge in some skins, as the block's have. See edged in rig.js.)
    drawings.set(design, { ...design, body: { kind: 'art', edged: true, main: LETTER, palette: { [LETTER]: colors.body, ...palette }, art: front.art,
      eyes: { ...eyes, at: front.eyes, color: colors.eye }, arms: { row: front.arms, color: colors.body }, legs: { cols: front.legs, color: colors.body },
      ...(variants && { variants }), ...(ink && { ink }), side: { art: turned.art, eyes: turned.eyes, legs: turned.legs, ...(side?.variants && { variants: side.variants }) } } });
  }
  return drawings.get(design);
}
export function asBlock(design, drawn) {
  if (drawn === asDrawing(design)) return design;
  const { plays, moves, skins, body } = drawn, { plays: were, moves: own, skins: mine, ...rest } = design;
  // (The same body for the same drawing: what is worked out for one is kept with it.)
  if (!blocks.has(body)) blocks.set(body, body === asDrawing(design).body ? design.body : blockOf(design.body, body));
  return { ...rest, ...(plays && { plays }), ...(moves && { moves }), ...(skins && { skins }), body: blocks.get(body) };
}
// The block with the pictures of that drawing: their looks, and the letters that only those have.
function blockOf({ palette: p, variants: v, side: s, ...block }, { palette: { [LETTER]: own, ...palette }, variants, side }) {
  return { ...block, ...(Object.keys(palette).length && { palette }), ...(variants && { variants }), ...(side.variants && { side: { variants: side.variants } }) };
}
export const isBlockDrawing = body => !!body.edged;

// ---------- its side, colored like the front ----------
// All its squares are alike, so nothing in the drawings says which of the front's is which from the side. This does: the column of
// the front that each column of the side shows. The squares of its eyes are on those of its eyes.
const SIDE_OF = [0, 0, 1, 2, 4, 6, 8, 9, 11];
export const sideOf = ({ on, ink }) => ({ on: on.map(() => LETTER.repeat(SIDE_OF.length)), ink: ink.map(row => SIDE_OF.map(c => row[c]).join('')) });
export const sidePlaces = ([row, ...more]) => Int16Array.from({ length: SIDE_OF.length * (more.length + 1) }, (_, at) => Math.floor(at / SIDE_OF.length) * row.length + SIDE_OF[at % SIDE_OF.length]);

// ---------- its colors in a skin's file ----------
// A file calls the body's color "body", as it did before there was a drawing: so an app from then shows it. That app has "body" in
// the palette too and knows no colors for arms and legs: in a file it saved, "body" means those as well, whatever it says about them.
export const isOlder = ({ palette }) => Object.hasOwn(palette ?? {}, 'body');
export function colorsIn(skin) {
  const { body, ...colors } = skin.colors;
  return body === undefined ? colors : { ...colors, ...(isOlder(skin) && { arms: body, legs: body }), [LETTER]: body };
}
export const colorsFor = ({ [LETTER]: body, ...colors }) => (body === undefined ? colors : { ...colors, body });
