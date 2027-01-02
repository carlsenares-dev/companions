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
//                              of asDrawing(design), and with the pictures in it. The very design when nothing was laid in, and
//                              for the same body of `drawn` always the same body. `drawn` itself where asDrawing changed nothing
//   isBlockDrawing(body)       whether a body is that drawing
//   sideOf(front)              the paint of its side, taken from the front's ({ on, ink }, as a skin's file has them)
//   sidePlaces(art)            and which square of the front each square of the side is, as matchOf gives it (carry.js)
//   colorsIn(skin)             the colors in a skin's file, by the names they have in the drawing
//   colorsFor(colors)          the other way: by the names they have in a file
//   underEyes(paint, side)     the paint as it is drawn: with what lies under its eyes, too
//
// A block has no "side", with animations or without: it is as much of a block from there. The engine and many moves ask for that
// field where one with a drawing from the side turns or stands another way. So on a block the pictures from the side are in
// "sideVariants", which nobody reads but asDrawing.
//
// Pure: nothing from the browser, and nothing given to it is changed.

import { bringPainted, LETTER, placesOn } from './block-shape.js';
import { LIMB_LETTERS } from './plays-here.js';

// ---------- the drawing ----------
// The block as it stands: { art, eyes, legs, arms }.
const standing = ([w, h], side) => { const { eyes, legs, arms } = placesOn(w, h, side); return { art: Array(h).fill(LETTER.repeat(w)), eyes, legs, arms }; };

const drawings = new WeakMap(), blocks = new WeakMap();        // a design -> its drawing; the body of a drawing -> the block's
export function asDrawing(design) {
  if (design.body.kind !== 'block' || !design.shapes) return design;
  if (!drawings.has(design)) {
    const { colors, shapes, body: { eyes, palette, variants, sideVariants, ink } } = design, front = standing(shapes.normal), turned = standing(shapes.side, true);
    // (edged: its first and last row have a light and a dark edge in some skins, as the block's have. See edged in rig.js.)
    drawings.set(design, { ...design, body: { kind: 'art', edged: true, main: LETTER, palette: { [LETTER]: colors.body, ...palette }, art: front.art,
      eyes: { ...eyes, at: front.eyes, color: colors.eye }, arms: { row: front.arms, color: colors.body }, legs: { cols: front.legs, color: colors.body },
      ...(variants && { variants }), ...(ink && { ink }), side: { art: turned.art, eyes: turned.eyes, legs: turned.legs, ...(sideVariants && { variants: sideVariants }) } } });
  }
  return drawings.get(design);
}
export function asBlock(design, drawn) {
  const own = asDrawing(design);
  if (drawn === own) return design;
  if (design === own) return drawn;
  const { plays, moves, skins, body } = drawn, { plays: p, moves: m, skins: s, ...rest } = design;
  // (The same body for the same drawing: what is worked out for one is kept with it.)
  if (!blocks.has(body)) blocks.set(body, body === own.body ? design.body : blockOf(design.body, body));
  return { ...rest, ...(plays && { plays }), ...(moves && { moves }), ...(skins && { skins }), body: blocks.get(body) };
}
// The block with the pictures of that drawing: their looks, and the letters that only those have.
function blockOf({ palette: p, variants: v, sideVariants: s, ...block }, { palette: { [LETTER]: own, ...palette }, variants, side }) {
  return { ...block, ...(Object.keys(palette).length && { palette }), ...(variants && { variants }), ...(side.variants && { sideVariants: side.variants }) };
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

// ---------- under its eyes ----------
// The square an eye covers as it stands can't be painted, and it's seen as soon as the eye goes aside. So where nobody painted it, it
// has what most of the four squares next to it have; of two that as many have, a painted one before its own color, and then the one in
// its row. Only what is drawn is so: the file and the grid somebody colors on stay without it.
const covered = new WeakMap();                                 // a grid -> it with those squares
export function underEyes(paint, side) {
  if (!covered.has(paint)) {
    const grid = paint.map(row => [...row]), at = (c, r) => paint[r]?.[c];
    placesOn(grid[0].length, grid.length, side).eyes.forEach(([c, r], i) => {
      if (at(c, r) !== '.') return;
      // (In its row first the one away from the other eye, so both eyes of a face that is the same on both sides have the same.)
      const away = i ? 1 : -1, near = [at(c + away, r), at(c - away, r), at(c, r - 1), at(c, r + 1)].filter(Boolean), worth = ink => near.filter(one => one === ink).length + (ink === '.' ? 0 : 0.5);
      grid[r][c] = near.reduce((best, ink) => (worth(ink) > worth(best) ? ink : best));
    });
    covered.set(paint, grid.map(row => row.join('')));
  }
  return covered.get(paint);
}

// ---------- for the rig ----------
// Which column and row of the paint (a grid as large as the block at rest) each column and row of such a block shows, and that paint
// with what is under its eyes: { cols, rows, paint, shutOn }. shutOn: the paint each eye lies on, for when it's shut (a darker shade).
// What lies outside the eyes keeps its distance from the edge as they do, what lies between them gets wider and narrower, and so do
// the rows down to them and those under them. One too narrow for a face (the little ones) has the paint evenly spread.
const NARROW = 7;
export function paintOn(given, bw, bh, side) {
  const paint = underEyes(given, side), { length: h, 0: { length: w } } = paint, [[left, row], [right]] = placesOn(bw, bh, side).eyes, [[from, fromRow], [to]] = placesOn(w, h, side).eyes, evenly = (i, n, all) => Math.floor((i + 0.5) * all / n);
  const cols = Array.from({ length: bw }, (_, c) => (bw < NARROW ? evenly(c, bw, w) : c <= left ? c : c >= right ? w - bw + c : from + 1 + evenly(c - left - 1, right - left - 1, to - from - 1)));
  const rows = Array.from({ length: bh }, (_, r) => (r <= row ? evenly(r, row + 1, fromRow + 1) : fromRow + 1 + evenly(r - row - 1, bh - row - 1, h - fromRow - 1)));
  return { cols, rows, paint, shutOn: [left, right].map(c => paint[rows[row]][cols[c]]) };
}
// What is a block's own on a drawing of one: its edges, and with paint on that drawing its eyes shut in a shade of what they lie on, too.
function asOnBlock(body) {
  const { px, eyes, eyelids } = body;
  edge(px);
  if (px.some(([, , , ink]) => ink)) {
    const shutOn = eyes.map(([c, r]) => px.find(q => q[0] === c && q[1] === r)?.[3]);
    Object.assign(body, { shutOn, eyelids: eyelids?.map((lid, i) => (shutOn[i] && shutOn[i] !== '.' ? '' : lid)) });
  }
}
// The same light and dark edges on a drawing of a block, for the skins that have them: its first and its last row. Those are at
// least half as wide as its widest one, and what is colored like its arms or legs is none of it.
const LIMB_TAGS = new Set(Object.values(LIMB_LETTERS).map(letter => `@${letter}`));
function edge(px) {
  const its = px.filter(([, , tag]) => !LIMB_TAGS.has(tag)), wide = new Map();
  for (const [, r] of its) wide.set(r, (wide.get(r) ?? 0) + 1);
  const half = Math.max(...wide.values()) / 2, rows = [...wide.keys()].filter(r => wide.get(r) >= half), top = Math.min(...rows), low = Math.max(...rows);
  for (const one of its) if (one[1] === top || one[1] === low) one[2] = `@${one[1] === top ? '^' : '_'}${one[2].slice(1)}`;
}
bringPainted({ paintOn, asOnBlock });
