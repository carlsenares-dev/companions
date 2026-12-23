// A drawing in the pixel editor, and everything that can be done to it. A source is plain data (its shape is
// written down in engine/made-source.js); each function here gives a new one and leaves the one it got as it
// was. What didn't change is the same object in both, so keeping many of them costs little (createHistory).
// One that can't do what it was asked (no color left, a drawing too large), or that changes nothing, gives back the
// very source it got: createHistory takes that for no step.
//
//   let source = emptySource('legs', 16, 16);
//   source = paint(source, 'front', [[3, 4], [4, 4]], '#3db4f5');
//   source = setPart(source, 'front', 'eyes', { how: 'painted', boxes: [[3, 4, 4, 4]] });
//   const { design } = build(source);                       // plans/free.js
//
// view: "front" or "side"; "side" only does something while the side is drawn by hand.
// Marks (the boxes of its eyes, legs, arms and hanging parts, its mouth and its head) stay where they are while
// squares are painted, and go along when the drawing is shifted or gets another edge. Painting never moves what
// was found by itself either: foundAgain (guess.js) looks once more after a stroke.
//
// Its skins stay as they are whatever is done to the drawing: no function here but the four for skins (addSkin ...) changes
// one, and Undo needs nothing for them. The build step fits them to what it is then (plans/skins.js), and there it says
// what somebody sees of a skin after each of these changes, and what is said about it.

import { boxOf, cleanPart, cleanSource, headOf, mayPick, mouthOf, partIn, picksOf, FREE_BY, KINDS, LARGEST, MOST, PAINT_LETTERS, PARTS, SMALLEST, same } from '../engine/made-source.js';

import { cleanName } from '../engine/made-name.js';
import { cleanOwnSkin } from '../engine/own-file.js';
import { alone } from './arms.js';

export { cleanSource, FREE_BY, KINDS, LARGEST, MOST, PAINT_LETTERS, partIn, PARTS, SMALLEST };

const EMPTY = '.', NONE = Object.freeze({ how: 'none' });
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const changed = (source, next) => (same(source, next) ? source : next);

// A new drawing of width x height with nothing on it. What can be found by itself is looked for as it's painted.
export function emptySource(kind = 'legs', width = 16, height = 16) {
  if (!KINDS.includes(kind)) throw new Error(`No kind of body is called ${kind}`);
  const [w, h] = [width, height].map(n => clamp(Math.round(n) || SMALLEST, SMALLEST, LARGEST)), found = () => ({ how: 'auto', boxes: [] });
  return { plan: 'free', by: FREE_BY, kind, ...(kind === 'floats' && { height: 2 }), colors: {},
    front: { art: Array(h).fill(EMPTY.repeat(w)), eyes: found(), legs: kind === 'legs' ? found() : NONE, arms: found(), hanging: kind === 'floats' ? found() : NONE },
    side: { from: 'front' }, picks: {} };
}

// ---------- its views ----------
// The view of that name, or null: a side that isn't drawn has no squares.
export const viewOf = (source, view) => (view === 'front' ? source.front : view === 'side' && source.side?.from === 'drawn' ? source.side : null);
const withView = (source, view, change) => ({ ...source, [view]: { ...source[view], ...change } });
// The same rows for those that didn't change; no change at all gives the source back.
function withArt(source, view, art, more = {}) {
  const was = source[view].art, rows = art.map((row, r) => (row === was[r] ? was[r] : row));
  return rows.length === was.length && rows.every((row, r) => row === was[r]) && !Object.keys(more).length ? source : withView(source, view, { art: rows, ...more });
}
const grid = art => art.map(row => [...row]);
const rowsOf = cells => cells.map(row => row.join(''));

// ---------- its colors ----------
// An added part can name a color by its letter: "@K", or "@~K" for a shade of it. "@main" is the drawing's main color,
// whichever that is, and no letter's.
const isTag = value => value[0] === '@' && !value.endsWith('main');
const sameColor = (a, b) => a.toLowerCase() === b.toLowerCase();
const isColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
// Every letter a view or a part of one is drawn in or names, added to `used`.
function lettersIn(value, used = new Set()) {
  if (typeof value === 'string') { if (isTag(value)) used.add(value.at(-1)); } else if (Array.isArray(value)) value.forEach(inner => lettersIn(inner, used));
  else if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) if (/^(art|artR|sideArt)$/.test(key)) for (const ch of inner.flat().join('')) used.add(ch); else lettersIn(inner, used);
  return used;
}
// Every letter a skin of it says something about: what somebody chose for a letter would color whatever gets it next.
const said = new WeakMap();
function lettersSaid({ palette, colors, drawings }) {
  return new Set([...Object.keys(palette), ...Object.keys(colors), ...Object.values(drawings).flatMap(({ on }) => on).join('')].filter(key => key.length === 1));
}
function isSaid(source, letter) {
  return !!source.skins?.some(skin => { if (!said.has(skin)) said.set(skin, lettersSaid(skin)); return said.get(skin).has(letter); });
}
// The letter a color has here, with the colors it's in then: the one it has, a free one, or one nothing is drawn in
// any more (but for `taken`, letters that are about to be used). One that a skin says something about only when there is no
// other: then the drawing isn't the one that was colored, and that is said of the skin. Null when all are taken.
function letterFor(source, color, taken = []) {
  const { colors } = source, hex = color.toLowerCase(), has = Object.keys(colors).find(ch => sameColor(colors[ch], hex));
  if (has) return { letter: has, colors };
  let letter = [...PAINT_LETTERS].find(ch => !Object.hasOwn(colors, ch) && !isSaid(source, ch));
  if (!letter) {
    const used = new Set(taken);
    for (const view of ['front', 'side']) if (viewOf(source, view)) lettersIn(source[view], used);
    const left = [...PAINT_LETTERS].filter(ch => !used.has(ch));
    letter = left.find(ch => !isSaid(source, ch)) ?? left[0];
  }
  return letter ? { letter, colors: { ...colors, [letter]: hex } } : null;
}
// Whether another color can still be painted (it has at most MOST.colors).
export const hasRoomFor = (source, color) => letterFor(source, color) !== null;

// Letters drawn as others, everywhere: { from: to }, all of them at once.
function renamed(value, letters) {
  if (typeof value === 'string') return isTag(value) && Object.hasOwn(letters, value.at(-1)) ? value.slice(0, -1) + letters[value.at(-1)] : value;
  if (Array.isArray(value)) return value.map(inner => renamed(inner, letters));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, /^(art|artR|sideArt)$/.test(key) ? swapRows(inner, letters) : renamed(inner, letters)]));
}
const swapRows = (rows, letters) => rows.map(row => (Array.isArray(row) ? swapRows(row, letters) : [...row].map(ch => letters[ch] ?? ch).join('')));
// The colors an added part names or is drawn in, by their letters here: { letter: "#rrggbb" }. And the same part in another
// drawing, with the letters those colors have there: { source, part }, that drawing with the colors it didn't have yet. Null when
// there is no room for them.
export const partColors = (source, part) => Object.fromEntries([...lettersIn(part)].filter(ch => Object.hasOwn(source.colors, ch)).map(ch => [ch, source.colors[ch].toLowerCase()]));
export function withPartColors(source, part, colors) {
  const letters = {}, used = lettersIn(part);
  let next = source;
  for (const [ch, color] of Object.entries(colors)) {
    if (!used.has(ch)) continue;
    const found = letterFor(next, color, Object.values(letters));
    if (!found) return null;
    letters[ch] = found.letter;
    if (found.colors !== next.colors) next = { ...next, colors: found.colors };
  }
  return { source: next, part: renamed(part, letters) };
}

// All squares of one color get another. When the drawing has that color already, the two become one.
export function changeColor(source, letter, color) {
  if (!Object.hasOwn(source.colors, letter) || !isColor(color)) return source;
  const other = Object.keys(source.colors).find(ch => ch !== letter && sameColor(source.colors[ch], color));
  if (other) return mergeColors(source, letter, other);
  return sameColor(source.colors[letter], color) ? source : { ...source, colors: { ...source.colors, [letter]: color.toLowerCase() } };
}
// The squares of the first color get the second, and the first is gone.
export function mergeColors(source, from, into) {
  if (from === into || ![from, into].every(ch => Object.hasOwn(source.colors, ch))) return source;
  const { [from]: gone, ...colors } = source.colors;
  return { ...source, colors, front: renamed(source.front, { [from]: into }), ...(viewOf(source, 'side') && { side: renamed(source.side, { [from]: into }) }) };
}

// ---------- painting ----------
// squares: [[column, row], ...]; those outside the drawing are left out. color: "#rrggbb", or null for nothing.
export function paint(source, view, squares, color) {
  const drawn = viewOf(source, view), inside = drawn && squares.filter(([c, r]) => drawn.art[r]?.[c] !== undefined);
  if (!inside?.length || (color !== null && !isColor(color))) return source;
  const found = color === null ? { letter: EMPTY, colors: source.colors } : letterFor(source, color);
  if (!found) return source;
  const cells = new Map();                                     // row -> its squares, only of the rows that are painted
  for (const [c, r] of inside) { if (!cells.has(r)) cells.set(r, [...drawn.art[r]]); cells.get(r)[c] = found.letter; }
  const next = withArt(source, view, drawn.art.map((row, r) => (cells.has(r) ? cells.get(r).join('') : row)));
  return next === source || found.colors === source.colors ? next : { ...next, colors: found.colors };
}
// from: a square, [column, row], or a list of them (one and its mirror image). Each is filled with all of its color that
// touch it side by side, as they are in the drawing before any of them is, and all of it is one change.
export function fill(source, view, from, color) {
  const art = viewOf(source, view)?.art, squares = [], seen = new Set();
  if (!art) return source;
  for (const [c, r] of Array.isArray(from[0]) ? from : [from]) {
    const of = art[r]?.[c], next = of === undefined ? [] : [[c, r]];
    while (next.length) {
      const [x, y] = next.pop(), key = y * LARGEST + x;
      if (art[y]?.[x] !== of || seen.has(key)) continue;
      seen.add(key); squares.push([x, y]);
      next.push([x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]);
    }
  }
  return paint(source, view, squares, color);
}

// ---------- moving the drawing ----------
// What a view says of its mouth once that is somewhere else (place: a box -> where it is then, or null when it's gone).
function mouthMoved(view, place) {
  const { how, boxes } = partIn(view, 'mouth'), box = boxes?.[0] && place(boxes[0]);
  return how === 'none' ? view.mouth : !box ? undefined : how === 'auto' ? { how, boxes: [box] } : box;
}
// A view's marks when its squares move by [dx, dy] in a drawing that is w by h then. What falls off is cut, and a
// mark with nothing left goes. The line its hat sits on goes on beside it instead, as long as anything is painted there
// (art: its squares then). What was added isn't one of the squares: arms and hanging parts can lie under the last
// row and stay there.
function movedMarks(view, dx, dy, w, h, art) {
  const box = b => boxOf([b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy], w, h), marks = {}, before = view.art[0].length;
  for (const part of PARTS) marks[part] = movedPart(part, view[part], box, dx, dy, w, h, before);
  const head = view.head && art.some(row => /[^.]/.test(row)) && { cols: view.head.cols.map(c => clamp(c + dx, 0, w - 1)), top: clamp(view.head.top + dy, 0, h - 1) };
  return { ...marks, mouth: mouthMoved(view, box), head: head || undefined };
}
function movedPart(part, value, box, dx, dy, w, h, before) {
  if (value.how === 'none') return value;
  if (value.how !== 'added') {
    const all = value.boxes.map(box), kept = all.map((b, i) => (b ? i : -1)).filter(i => i >= 0);
    if (value.how === 'painted' && !kept.length) return NONE;
    const point = p => (p && p[0] + 2 * dx >= 0 && p[0] + 2 * dx <= 2 * w && p[1] + 2 * dy >= 0 && p[1] + 2 * dy <= 2 * h ? [p[0] + 2 * dx, p[1] + 2 * dy] : null);
    return { ...value, boxes: kept.map(i => all[i]), ...(value.turn && { turn: kept.map(i => point(value.turn[i])) }) };
  }
  if (part === 'eyes') {
    const inside = ([c, r]) => c >= 0 && c < w && r >= 0 && r < h;
    const at = value.at.map(([c, r]) => [c + dx, r + dy]).filter(inside);
    return at.length ? { ...value, at } : NONE;
  }
  if (part === 'legs') {
    // (One beside the drawing already isn't cut.)
    const cols = value.cols.map(c => c + dx), kept = cols.map((c, i) => ((c >= 0 && c < w) || value.cols[i] < 0 || value.cols[i] >= before ? i : -1)).filter(i => i >= 0);
    return kept.length === cols.length ? { ...value, cols } : kept.length ? withLegs({ ...value, cols }, kept) : NONE;
  }
  if (part === 'arms') {
    // (Each by itself: one that goes over the top edge is gone, and the other one stays.)
    const { row, only, right } = value, goes = r => r >= 0 && r + dy < 0, [left, other] = [only !== 'right' && !goes(row), only === 'right' ? !goes(row) : !only && !goes(right?.row ?? row)];
    const next = { ...value, row: row + dy, ...(right?.row !== undefined && { right: { ...right, row: right.row + dy } }) };
    return left && other ? next : !left && !other ? NONE : only ? next : alone(next, left ? 'left' : 'right');
  }
  const parts = value.parts.flatMap(({ at: [c, r], art }) => {
    const x = c + dx, y = r + dy, rows = art.slice(Math.max(0, -y)).map(row => row.slice(Math.max(0, -x), Math.max(0, w - x)));
    return rows.some(row => /[^.]/.test(row)) ? [{ at: [Math.max(0, x), Math.max(0, y)], art: rows }] : [];
  });
  return parts.length ? { ...value, parts } : NONE;
}
// The drawing of each added leg: the engine takes a list of them in turn, and draws a single one mirrored for the legs on the
// right half (a single one for the side view for all as it is).
const turned = rows => rows.map(row => [...row].reverse().join('')), isList = art => Array.isArray(art?.[0]);
const legDrawings = ({ cols, art }) => (isList(art) ? cols.map((_, i) => art[i % art.length]) : art && cols.map((_, i) => (i >= cols.length / 2 ? turned(art) : art)));
// Added legs of which only these stay, each with the drawing it had.
export function withLegs({ cols, art, sideArt, ...value }, kept) {
  const own = legDrawings({ cols, art });
  const alike = art && !isList(art) && kept.every((of, i) => same(own[of], i >= kept.length / 2 ? turned(art) : art));
  return { ...value, cols: kept.map(i => cols[i]), ...(art && { art: alike ? art : kept.map(i => own[i]) }),
    ...(sideArt && { sideArt: isList(sideArt) ? kept.map(i => sideArt[i % sideArt.length]) : sideArt }) };
}
// The opposite: added legs with some more, from left to right. Of those only their columns and drawings count. Null when some are
// drawn and some aren't.
export function withMoreLegs(legs, more) {
  const all = [legs, more].flatMap(one => { const own = legDrawings(one), { cols, sideArt } = one; return cols.map((c, i) => ({ c, art: own?.[i], sideArt: isList(sideArt) ? sideArt[i % sideArt.length] : sideArt })); }).sort((a, b) => a.c - b.c);
  if (['art', 'sideArt'].some(key => all.some(one => !one[key] !== !all[0][key]))) return null;
  const { art, sideArt } = all[0], alike = art && all.every((one, i) => same(one.art, i >= all.length / 2 ? turned(art) : art)), asideAlike = all.every(one => same(one.sideArt, sideArt));
  return { ...legs, cols: all.map(one => one.c), ...(art && { art: alike ? art : all.map(one => one.art) }), ...(sideArt && { sideArt: asideAlike ? sideArt : all.map(one => one.sideArt) }) };
}
// Its squares, moved into a drawing of w by h.
const movedArt = (art, dx, dy, w, h) => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => art[r - dy]?.[c - dx] ?? EMPTY).join(''));

function placed(source, view, dx, dy, w, h) {
  const drawn = viewOf(source, view);
  const art = movedArt(drawn.art, dx, dy, w, h), { mouth, head, ...marks } = movedMarks(drawn, dx, dy, w, h, art), { mouth: a, head: b, ...rest } = drawn;
  // An added part that couldn't be kept where it goes to (a hanging one that ends further down than a drawing can)
  // holds all of it where it is.
  if (PARTS.some(part => marks[part].how === 'added' && !same(cleanPart(part, marks[part], art, source.colors), marks[part]))) return source;
  return changed(source, { ...source, [view]: { ...rest, art, ...marks, ...(mouth && { mouth }), ...(head && { head }) } });
}
// The whole drawing by [dx, dy] squares; what goes over the edge is gone. Nothing happens when an added part doesn't
// fit there.
export function shift(source, view, dx, dy) {
  const drawn = viewOf(source, view);
  return drawn && (dx || dy) ? placed(source, view, dx, dy, drawn.art[0].length, drawn.art.length) : source;
}
// More squares at its edges, or fewer (less than 0). Nothing happens when it would get too small or too large, or an
// added part doesn't fit then.
export function resize(source, view, { left = 0, top = 0, right = 0, bottom = 0 }) {
  const drawn = viewOf(source, view);
  if (!drawn || !(left || top || right || bottom)) return source;
  const w = drawn.art[0].length + left + right, h = drawn.art.length + top + bottom;
  return [w, h].every(n => n >= SMALLEST && n <= LARGEST) ? placed(source, view, left, top, w, h) : source;
}

// ---------- a selection ----------
// box: the squares picked, [first column, first row, last column, last row]. A mark that lies in it as a whole goes
// along (its eyes, when the head is moved). Ready ones, which aren't squares: editor/selection.js.
const within = ([a, b, c, d], [c0, r0, c1, r1]) => a >= c0 && b >= r0 && c <= c1 && d <= r1;
function withMarks(source, view, area, place, point) {
  const drawn = viewOf(source, view), marks = {}, [w, h] = [drawn.art[0].length, drawn.art.length];
  const inside = p => p && p[0] >= 0 && p[0] <= 2 * w && p[1] >= 0 && p[1] <= 2 * h ? p : null;
  for (const part of PARTS) {
    const value = drawn[part];
    if (!value.boxes?.some(box => within(box, area))) continue;
    const all = value.boxes.map(box => (within(box, area) ? boxOf(place(box), w, h) : box)), kept = all.map((box, i) => (box ? i : -1)).filter(i => i >= 0);
    const turn = value.turn?.map((p, i) => (p && within(value.boxes[i], area) ? inside(point(p)) : p));
    marks[part] = kept.length || value.how === 'auto' ? { ...value, boxes: kept.map(i => all[i]), ...(turn && { turn: kept.map(i => turn[i]) }) } : NONE;
  }
  const { mouth, head, ...rest } = drawn, lips = partIn(drawn, 'mouth').boxes?.[0], line = head && [head.cols[0], head.top, head.cols[1], head.top];
  const face = lips && within(lips, area) ? mouthMoved(drawn, box => boxOf(place(box), w, h)) : mouth, brow = line && within(line, area) ? boxOf(place(line), w, h) : line;
  if (!Object.keys(marks).length && face === mouth && brow === line) return source;
  return { ...source, [view]: { ...rest, ...marks, ...(face && { mouth: face }), ...(brow && { head: brow === line ? head : { cols: [brow[0], brow[2]], top: brow[1] } }) } };
}
// "across": left becomes right, "down": top becomes bottom.
export function flip(source, view, area, way = 'across') {
  const drawn = viewOf(source, view), box = drawn && boxOf(area, drawn.art[0].length, drawn.art.length);
  if (!box) return source;
  const [c0, r0, c1, r1] = box, across = way === 'across', cells = grid(drawn.art);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cells[r][c] = drawn.art[across ? r : r0 + r1 - r][across ? c0 + c1 - c : c];
  const place = ([a, b, c, d]) => (across ? [c0 + c1 - c, b, c0 + c1 - a, d] : [a, r0 + r1 - d, c, r0 + r1 - b]);
  return changed(source, withMarks(withArt(source, view, rowsOf(cells)), view, box, place, ([x, y]) => (across ? [2 * (c0 + c1 + 1) - x, y] : [x, 2 * (r0 + r1 + 1) - y])));
}
// Lifted out and put down [dx, dy] squares further, over what is there; nothing goes over nothing.
export function move(source, view, area, dx, dy) {
  const drawn = viewOf(source, view), box = drawn && boxOf(area, drawn.art[0].length, drawn.art.length);
  if (!box || !(dx || dy)) return source;
  const [c0, r0, c1, r1] = box, cells = grid(drawn.art);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cells[r][c] = EMPTY;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (drawn.art[r][c] !== EMPTY && cells[r + dy]?.[c + dx] !== undefined) cells[r + dy][c + dx] = drawn.art[r][c];
  return changed(source, withMarks(withArt(source, view, rowsOf(cells)), view, box, ([a, b, c, d]) => [a + dx, b + dy, c + dx, d + dy], ([x, y]) => [x + 2 * dx, y + 2 * dy]));
}

// ---------- a piece of a drawing ----------
// The squares of a piece (pieceOf in editor/selection.js; cells: [[column, row, "#rrggbb"], ...], counted from its corner) laid
// over a drawing, the corner at [column, row]: over what is there, nothing over nothing, and what is outside is left out. null when
// there is no room for its colors.
export function lay(source, view, { cells }, [c0, r0]) {
  const art = viewOf(source, view)?.art, byColor = new Map();
  if (!art) return source;
  for (const [c, r, color] of cells) if (art[r0 + r]?.[c0 + c] !== undefined) byColor.set(color, [...(byColor.get(color) ?? []), [c0 + c, r0 + r]]);
  let next = source;
  for (const [color, squares] of byColor) { if (!hasRoomFor(next, color)) return null; next = paint(next, view, squares, color); }
  return next;
}

// ---------- what a person says about it ----------
// part: "eyes", "legs", "arms" or "hanging" with a PART, "mouth" with a PART or a box, "head" with { cols, top } (null for
// the last two: nothing is known of it, or worked out). What isn't one changes nothing.
export function setPart(source, view, part, value) {
  const drawn = viewOf(source, view);
  if (!drawn) return source;
  const [w, h] = [drawn.art[0].length, drawn.art.length];
  if (part === 'mouth' || part === 'head') {
    const { [part]: was, ...rest } = drawn, said = part === 'mouth' ? mouthSaid(value) : value, got = said === null ? null : part === 'mouth' ? mouthOf(said, w, h) : headOf(said, w, h);
    return got ? changed(source, withView(source, view, { [part]: got })) : said === null && was ? { ...source, [view]: rest } : source;
  }
  const got = PARTS.includes(part) ? cleanPart(part, value, drawn.art, source.colors) : null;
  return got ? changed(source, withView(source, view, { [part]: got })) : source;
}
// A PART about its mouth the way a view says it.
const mouthSaid = value => (value?.how === 'painted' ? value.boxes?.[0] ?? NONE : value?.how === 'auto' && !value.boxes?.length ? null : value);
// { from: "front" }: made from the front, { from: "plain" }: the same without a face, { from: "drawn", ...VIEW }: by
// hand. Without a drawing that one starts as the side it had, or as the front.
export function setSide(source, side) {
  const start = side?.from === 'drawn' && !side.art ? { from: 'drawn', ...(viewOf(source, 'side') || source.front) } : side;
  const got = source.faces ? null : cleanSource({ ...source, side: start })?.side;
  return got && got.from === side?.from ? changed(source, { ...source, side: got }) : source;
}
// kind: "legs", "noLegs" or "floats", that one with its height above the ground (1 to 12 rows). Legs, or what hangs
// from one that floats, are looked for from then on if there were none (foundAgain in guess.js finds them at once). The
// same kind again keeps what a person said about them, also with another height.
export function setKind(source, kind, height = source.height ?? 2) {
  if (!KINDS.includes(kind)) return source;
  const { height: was, ...rest } = source, part = { legs: 'legs', floats: 'hanging' }[kind];
  let next = { ...rest, kind, ...(kind === 'floats' && { height: clamp(Math.round(height) || 1, 1, MOST.height) }) };
  if (part && kind !== source.kind) for (const view of ['front', 'side']) if (viewOf(next, view)?.[part].how === 'none') next = withView(next, view, { [part]: { how: 'auto', boxes: [] } });
  return changed(source, next);
}
// Firm: it never squashes or stretches.
export function setFirm(source, on) {
  const { firm, ...rest } = source;
  return !!on === !!firm ? source : on ? { ...rest, firm: true } : rest;
}
// Whether the front is drawn looking to the right. Then there is no other side.
export function setFacing(source, right) {
  const { faces, side, ...rest } = source;
  return !!right === !!faces ? source : right ? { ...rest, faces: 'right' } : { ...rest, side: side || { from: 'front' } };
}
// as: "walk", "hop", "sleep" or "attack" with a move's name, "travel", "idle" or "no" with a list of them; null
// for what it does by itself.
export function pickMove(source, as, value) {
  const { [as]: was, ...rest } = source.picks;
  if (value === null) return was === undefined ? source : { ...source, picks: rest };
  const ok = Array.isArray(value) ? value.every(name => mayPick(as, name)) : mayPick(as, value);
  const got = ok ? picksOf({ [as]: value })[as] : undefined;
  return got === undefined || same(got, was) ? source : { ...source, picks: { ...rest, [as]: got } };
}

// ---------- its skins ----------
// A skin is what coloring.result() gives (coloring.js), or what cleanOwnSkin (engine/own-file.js) gives for one without "from".
// Anything else changes nothing. Whether the file has room for it is for room.js to say.
const skinOf = json => { const got = cleanOwnSkin(json, { inFile: false }); return got && !got.left ? json : null; };
const withSkins = ({ skins, ...source }, next) => (next.length ? { ...source, skins: next } : source);
// One more, as the last. Not when there are MOST.skins already, or one with its id.
export function addSkin(source, skin) {
  const { skins = [] } = source;
  return skins.length < MOST.skins && skinOf(skin) && !skins.some(({ id }) => id === skin.id) ? { ...source, skins: [...skins, skin] } : source;
}
// The one with its id becomes this one.
export function replaceSkin(source, skin) {
  const at = source.skins?.findIndex(({ id }) => id === skin?.id) ?? -1;
  return at < 0 || !skinOf(skin) || same(source.skins[at], skin) ? source : { ...source, skins: source.skins.map((one, i) => (i === at ? skin : one)) };
}
// Another name, and nothing else. A text that shows nothing is no name.
export function renameSkin(source, id, name) {
  const skin = source.skins?.find(one => one.id === id), called = cleanName(name);
  return skin && called ? replaceSkin(source, { ...skin, name: called }) : source;
}
export function removeSkin(source, id) {
  const left = source.skins?.filter(one => one.id !== id);
  return left && left.length < source.skins.length ? withSkins(source, left) : source;
}

// ---------- undo ----------
// The steps of one drawing, at most `steps` to go back. push(source) after each change; the same one again is no step.
export function createHistory(source, { steps = 200 } = {}) {
  let all = [source], at = 0;
  const can = () => ({ undo: at > 0, redo: at < all.length - 1 });
  return {
    now: () => all[at],
    push(next) {
      if (next === all[at]) return next;
      all = [...all.slice(Math.max(0, at + 1 - steps), at + 1), next];
      at = all.length - 1;
      return next;
    },
    undo() { if (can().undo) at--; return all[at]; },
    redo() { if (can().redo) at++; return all[at]; },
    can,
  };
}
