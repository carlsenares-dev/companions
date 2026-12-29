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
//
// Which thing a letter is for: a color that nothing has any more is gone in the same step, with its letter and its name (tidy). So what has a
// color is always something that is there, and nothing can become what isn't. The letter can go to something else then, but the name a color
// gets with it is never given twice ("names" in engine/made-source.js), and a skin notes the names of what it was colored on ("of" in
// engine/own-file.js). So a drawing is saved in the very letters the editor has, and a skin stays as it was colored, whatever became of the
// drawing meanwhile: in another window, with Undo, or while the skin was deleted. What a skin says of a letter counts as long as the drawing
// has that name under it. Else it waits in the skin until that thing is back: counted() is the skin without what waits, for whoever shows it
// or colors it, and the build step says which colors wait (plans/skins.js). A letter without a name is what had it first, in both.
// Known limits:
//   - What is gone and then painted again is something new, also in the same color and place: a hat that is erased and painted anew, or filled
//     red and then pink again, eyes that are drawn one square further. A skin's color for it waits, and has to be chosen again. (Not with Undo,
//     nor when it was cut or copied and is pasted: thingsIn. Unless something else has its very color by then, or its letter: the rest of that
//     same color, changed meanwhile, or something new, also another color of the same piece, when no letter was left that no skin speaks of, or
//     when the skin came later, from another window or from the deleted ones.)
//   - So is a color that was changed in the editor of an animation (keepPlay): what a skin says of the one it was waits.
//   - A file written by hand can have two colors that are the very same (no step here leaves two such in the drawing). What a skin says of one
//     of them can be on the other then, where the build step has only the color to go by (letterOf and body.main in plans/free.js).
//   - A color that waits is gone once that skin is colored again.
//   - What somebody painted square by square in a skin belongs to those squares, not to what was there: something new painted in the same
//     place has that paint in the skin.
//   - The halves of eyes in two colors have their letters from the build step, in the order they are read in: when they change places, what a
//     skin says about one of them is said about the other.
//   - A companion and an unfinished drawing of it that are both from before colors had names can have one letter for two things. When a skin
//     is colored on the companion and that drawing is used after it, the skin's color is on the other thing. It's seen at once and can be
//     colored again, and it happens once: from then on what is new has a name. (So can what is copied from one of them into the
//     other, or from one companion from before into another one: there it can have the skin's color of something that is gone.)
//
// The pictures of its animations stay as they were painted, too, wherever the drawing goes (plans/plays.js says what is seen of
// them then). But they are painted in the same colors, so what is done to a color is done to it in them as well: changeColor and
// mergeColors. A letter that a picture has, or that one of those goes along with ("follows"), is never given to another color.
// (Each step of Undo has its own colors and its own "follows", so what goes with an animation is there again with it.)

import { boxOf, cleanPart, cleanSource, headOf, isObject, mayPick, mouthOf, partIn, picksOf, FREE_BY, KINDS, LARGEST, MOST, PAINT_LETTERS, PARTS, PLAYED, SMALLEST, same } from '../engine/made-source.js';
import { limbColors } from '../engine/arms.js';
import { withoutPlays } from '../engine/lay-plays.js';
import { cleanName, isMadeId, newColorName } from '../engine/made-name.js';
import { MADE_DEFAULTS } from '../engine/made-moves.js';
import { LIMBS, cleanOwnSkin, cleanPlay, isPaint, solidsOf } from '../engine/own-file.js';
import { isSwitched } from '../engine/play-moments.js';
import { isPicture } from '../engine/plays-here.js';
import { alone } from './arms.js';
import { rowsIn } from './edges.js';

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
// Every letter a skin says something about. (Only those a drawing can have. The build step gives more, to the halves of an eye in two
// colors, and a skin is colored on what it built.)
const said = new WeakMap();
function lettersSaid(skin) {
  const { palette, colors, drawings } = skin;
  if (!said.has(skin)) said.set(skin, new Set([...Object.keys(palette), ...Object.keys(colors), ...Object.values(drawings).flatMap(({ on }) => on).join('')].filter(isPaint)));
  return said.get(skin);
}
// Every letter something is drawn in, also the parts that were added.
export function lettersUsed(source) {
  const used = new Set();
  for (const view of ['front', 'side']) if (viewOf(source, view)) lettersIn(source[view], used);
  return used;
}
// Every letter the pictures of an animation have.
const pictured = new WeakMap();
function lettersOf(play) {
  if (!pictured.has(play)) pictured.set(play, new Set([...new Set(play.pictures.flatMap(({ art }) => art).join(''))].filter(ch => ch !== EMPTY)));
  return pictured.get(play);
}
// Every letter these animations need: those, and what they go along with.
export function lettersPlayed(plays = [], follows = {}) {
  const used = new Set(plays.flatMap(play => [...lettersOf(play)]));
  for (const ch of [...used]) if (Object.hasOwn(follows, ch) && isPaint(follows[ch])) used.add(follows[ch]);
  return used;
}
// Whether only its animations need a letter.
function playedOnly(source, drawn = lettersUsed(source)) {
  const { plays, follows = {} } = source, all = new Set([...lettersPlayed(plays), ...Object.entries(follows).flat()]);
  return ch => all.has(ch) && !drawn.has(ch);
}
// The first letter no color has yet, else one whose color goes in this very step: none of those in `taken` (a test). undefined when all are.
// Those that a skin of this drawing says something about come last: what had one of them can still be put back, and has it again then.
const inSkins = ({ skins = [] }) => new Set(skins.flatMap(skin => [...lettersSaid(skin)]));
export function freeLetter(source, taken) {
  const all = [...PAINT_LETTERS].filter(ch => !taken(ch)), later = inSkins(source), first = all.filter(ch => !later.has(ch)), letters = first.length ? first : all;
  return letters.find(ch => !Object.hasOwn(source.colors, ch)) ?? letters[0];
}
// This source with these colors and names. (A letter can have no name: null, or none at all.)
function withColors(source, colors, names) {
  const all = Object.entries(names).filter(([, name]) => name), { names: were, ...nameless } = source;
  return { ...(all.length ? source : nameless), colors, ...(all.length && { names: Object.fromEntries(all) }) };
}
// This source with a letter for a color. Whatever had it before, it's another thing from here on, so it gets a name of its own ("names" in
// engine/made-source.js), unless it's put back (name: the one it had). Nothing else in here gives a letter to a color.
const withLetter = (source, letter, color, name = newColorName()) => withColors(source, { ...source.colors, [letter]: color.toLowerCase() }, { ...source.names, [letter]: name });
// For old colors without names, the letter itself is the only name the drawing has.
export const lettersByName = source => new Map(Object.keys(source.colors).map(ch => [source.names?.[ch] ?? ch, ch]));
// A drawing that begins: each of its colors has a name nothing had before, also when it had one. What two begin from can be the same (a page
// has its copy ready, a shape is there for everybody), and when Undo leads back to the first question, another one can take its place, with
// the same letters for other things. Only for one that begins, never for one that goes on: its skins have noted the names it has.
export function begun(source) {
  const letters = Object.keys(source.colors);
  return letters.length ? { ...source, names: Object.fromEntries(letters.map(ch => [ch, newColorName()])) } : source;
}
// The end of every step that can be the end of a color: without those that nothing has any more, no square, part or picture, nor what a picture
// goes along with. The same object when there are none. (A step that covers a color and brings it again asks once, at its end.) before: the
// source as it was. What has left the drawing since, and stays for the animations alone, gets another name, or the next in its color would be it.
function tidy(source, before = source) {
  const { colors, names = {} } = source, had = lettersUsed(before), drawn = lettersUsed(source), isPlayed = playedOnly(source, drawn);
  const all = Object.keys(colors).filter(ch => drawn.has(ch) || isPlayed(ch)), left = all.filter(ch => had.has(ch) && !drawn.has(ch)), its = of => Object.fromEntries(all.map(ch => [ch, of(ch)]));
  return !left.length && all.length === Object.keys(colors).length ? source : withColors(source, its(ch => colors[ch]), its(ch => (left.includes(ch) ? newColorName() : names[ch])));
}
// The letter a color has in the drawing: { letter, source }, the one it has, or a free one and the drawing with it. Of two with that
// color it's the one that is drawn in. One that only pictures have is the drawing's too from then on, but not when it goes along with
// something else there. `taken`: letters that are about to be used. Null when all are taken. Of what is put back, [its letter, its name] as in
// thingsIn: it has them again when the drawing doesn't have that color, and the letter is free or only pictures have it, in that color.
function letterFor(source, color, taken = [], [own, name] = []) {
  const { colors, follows = {} } = source, hex = color.toLowerCase(), all = Object.keys(colors).filter(ch => sameColor(colors[ch], hex)), drawn = lettersUsed(source), isPlayed = playedOnly(source, drawn);
  const here = all.find(ch => drawn.has(ch)) ?? all.find(ch => !isPlayed(ch));
  if (!here && own && (all.includes(own) || !Object.hasOwn(colors, own))) return { letter: own, source: withLetter(source, own, hex, name) };
  const has = here ?? all.find(ch => (follows[ch] ?? ch) === ch);
  if (has) return { letter: has, source };
  const letter = freeLetter(source, ch => drawn.has(ch) || isPlayed(ch) || taken.includes(ch));
  return letter ? { letter, source: withLetter(source, letter, hex) } : null;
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
// there is no room for them. (The one function here that leaves colors nothing has: setPart, with that part, is to come next.)
// things: what each color was where the part comes from, { "#rrggbb": [letter, name] }: thingsIn, of a part or of a whole piece.
export const partColors = (source, part) => Object.fromEntries([...lettersIn(part)].filter(ch => Object.hasOwn(source.colors, ch)).map(ch => [ch, source.colors[ch].toLowerCase()]));
export const thingsIn = (source, part) => Object.fromEntries(Object.entries(partColors(source, part)).map(([ch, color]) => [color, [ch, source.names?.[ch] ?? null]]));
export function withPartColors(source, part, colors, things = {}) {
  const letters = {}, used = lettersIn(part);
  let next = source;
  for (const [ch, color] of Object.entries(colors)) {
    if (!used.has(ch)) continue;
    const found = letterFor(next, color, Object.values(letters), things[color]);
    if (!found) return null;
    letters[ch] = found.letter;
    next = found.source;
  }
  return { source: next, part: renamed(part, letters) };
}

// All squares of one color get another, in the pictures of its animations too. When the drawing has that color already, the two
// become one. (Where only pictures have it, both stay. And one that only pictures have goes along with no other any more, or
// nothing would be seen of its new color.)
export function changeColor(source, letter, color) {
  if (!Object.hasOwn(source.colors, letter) || !isColor(color)) return source;
  const isPlayed = playedOnly(source), other = Object.keys(source.colors).find(ch => ch !== letter && sameColor(source.colors[ch], color) && !isPlayed(ch));
  if (other) return mergeColors(source, letter, other);
  if (sameColor(source.colors[letter], color)) return source;
  const { plays = [], follows = {} } = source, { [letter]: goal = letter, ...others } = follows, next = { ...source, colors: { ...source.colors, [letter]: color.toLowerCase() } };
  return tidy(alongWith(goal !== letter && isPlayed(letter) ? withAnimations(next, plays, others) : next, letter));
}
// The squares of the first color get the second, and the first is gone. In the pictures it's one letter from then on where
// "follows" says the same of both. Else the first one stays, for them alone, in the second color (and goes along with no third one
// any more): one of the two goes along with something in a skin that the other doesn't.
export function mergeColors(source, from, into) {
  if (from === into || ![from, into].every(ch => Object.hasOwn(source.colors, ch))) return source;
  const next = { ...source, front: renamed(source.front, { [from]: into }), ...(viewOf(source, 'side') && { side: renamed(source.side, { [from]: into }) }) };
  return changed(source, tidy(mergedInPlays(next, from, into, playedOnly(source)(from)), source));
}
// isPlayed: whether only pictures had the first one. Then it doesn't go along with an arm or a leg any more either, or its new
// color wouldn't be seen (as in changeColor).
function mergedInPlays({ plays = [], follows: was = {}, ...source }, from, into, isPlayed) {
  const follows = Object.fromEntries(Object.entries(was).map(([ch, to]) => [ch, to === from ? into : to])), isOne = follows[from] === follows[into], stays = !isOne && plays.some(play => lettersOf(play).has(from));
  if (!stays || (Object.hasOwn(follows, from) && (isPlayed || isPaint(follows[from])) && follows[from] !== into)) delete follows[from];
  const swapped = play => (lettersOf(play).has(from) ? { ...play, pictures: play.pictures.map(one => (one.art.some(row => row.includes(from)) ? { ...one, art: swapRows(one.art, { [from]: into }) } : one)) } : play);
  return alongWith(withAnimations({ ...source, colors: { ...source.colors, [from]: source.colors[into] }, plays, follows: was }, isOne ? plays.map(swapped) : plays, follows), into);
}
// Letters that only pictures have and that go along with this one have its color, too. (It counts for them when nothing is drawn
// in this one any more.)
function alongWith(source, letter) {
  const { colors, follows = {} } = source, isPlayed = playedOnly(source), along = Object.keys(follows).filter(ch => ch !== letter && follows[ch] === letter && isPlayed(ch));
  return along.length ? { ...source, colors: { ...colors, ...Object.fromEntries(along.map(ch => [ch, colors[letter]])) } } : source;
}
// (What is as before is the same object.)
function withAnimations({ plays: were = [], follows: was = {}, ...source }, plays, follows) {
  const isSame = plays.length === were.length && plays.every((play, i) => play === were[i]);
  return { ...source, ...(plays.length && { plays: isSame ? were : plays }), ...(Object.keys(follows).length && { follows: same(follows, was) ? was : follows }) };
}

// ---------- painting ----------
// squares: [[column, row], ...]; those outside the drawing are left out. color: "#rrggbb", or null for nothing.
export const paint = (source, view, squares, color) => tidy(painted(source, view, squares, color) ?? source, source);
// The same in the middle of a step: what it covered is still there. Null when there is no room for the color. was: as in letterFor.
function painted(source, view, squares, color, was) {
  const drawn = viewOf(source, view), inside = drawn && squares.filter(([c, r]) => drawn.art[r]?.[c] !== undefined);
  if (!inside?.length || (color !== null && !isColor(color))) return source;
  const found = color === null ? { letter: EMPTY, source } : letterFor(source, color, [], was);
  if (!found) return null;
  const cells = new Map();                                     // row -> its squares, only of the rows that are painted
  for (const [c, r] of inside) { if (!cells.has(r)) cells.set(r, [...drawn.art[r]]); cells.get(r)[c] = found.letter; }
  return withArt(found.source, view, drawn.art.map((row, r) => (cells.has(r) ? cells.get(r).join('') : row)));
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
function movedMarks(view, dx, dy, w, h, art, paper = false) {
  const box = b => boxOf([b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy], w, h), marks = {}, before = view.art[0].length;
  for (const part of PARTS) marks[part] = movedPart(part, view[part], box, dx, dy, w, h, before, paper);
  const head = view.head && (paper || art.some(row => /[^.]/.test(row))) && { cols: view.head.cols.map(c => clamp(c + dx, 0, w - 1)), top: clamp(view.head.top + dy, 0, h - 1) };
  return { ...marks, mouth: mouthMoved(view, box), head: head || undefined };
}
function movedPart(part, value, box, dx, dy, w, h, before, paper) {
  if (value.how === 'none') return value;
  if (value.how !== 'added') {
    const all = value.boxes.map(box), kept = all.map((b, i) => (b ? i : -1)).filter(i => i >= 0);
    if (value.how === 'painted' && !kept.length) return NONE;
    const point = p => (p && p[0] + 2 * dx >= 0 && p[0] + 2 * dx <= 2 * w && p[1] + 2 * dy >= 0 && p[1] + 2 * dy <= 2 * h ? [p[0] + 2 * dx, p[1] + 2 * dy] : null);
    return { ...value, boxes: kept.map(i => all[i]), ...(value.turn && { turn: kept.map(i => point(value.turn[i])) }) };
  }
  if (part === 'eyes') {
    const inside = ([c, r]) => c >= 0 && c < w && r >= 0 && r < h;
    const at = value.at.map(([c, r]) => [c + dx, r + dy]).filter(at => paper || inside(at));
    return at.length ? { ...value, at } : NONE;
  }
  if (part === 'legs') {
    // (One beside the drawing already isn't cut.)
    const cols = value.cols.map(c => c + dx), kept = cols.map((c, i) => (paper || (c >= 0 && c < w) || value.cols[i] < 0 || value.cols[i] >= before ? i : -1)).filter(i => i >= 0);
    return kept.length === cols.length ? { ...value, cols } : kept.length ? withLegs({ ...value, cols }, kept) : NONE;
  }
  if (part === 'arms') {
    // (Each by itself: one that goes over the top edge is gone, and the other one stays.)
    const { row, only, right } = value, goes = r => r >= 0 && r + dy < 0, [left, other] = [only !== 'right' && !goes(row), only === 'right' ? !goes(row) : !only && !goes(right?.row ?? row)];
    const next = { ...value, row: row + dy, ...(right?.row !== undefined && { right: { ...right, row: right.row + dy } }) };
    return paper || left && other ? next : !left && !other ? NONE : only ? next : alone(next, left ? 'left' : 'right');
  }
  const parts = value.parts.flatMap(({ at: [c, r], art }) => {
    const x = c + dx, y = r + dy;
    if (paper) return [{ at: [x, y], art }];
    const rows = art.slice(Math.max(0, -y)).map(row => row.slice(Math.max(0, -x), Math.max(0, w - x)));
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
function placed(source, view, dx, dy, w, h, paper = false) {
  const drawn = viewOf(source, view);
  const art = rowsIn(drawn.art, [w, h], [dx, dy]), { mouth, head, ...marks } = movedMarks(drawn, dx, dy, w, h, art, paper), { mouth: a, head: b, ...rest } = drawn;
  // An added part that couldn't be kept where it goes to (a hanging one that ends further down than a drawing can)
  // holds all of it where it is.
  if (PARTS.some(part => marks[part].how === 'added' && !same(cleanPart(part, marks[part], art, source.colors), marks[part]))) return source;
  const next = { ...source, [view]: { ...rest, art, ...marks, ...(mouth && { mouth }), ...(head && { head }) } };
  return changed(source, paper ? next : tidy(next, source));
}
// The whole drawing by [dx, dy] squares; what goes over the edge is gone. Nothing happens when an added part doesn't
// fit there.
export function shift(source, view, dx, dy) {
  const drawn = viewOf(source, view);
  return drawn && (dx || dy) ? placed(source, view, dx, dy, drawn.art[0].length, drawn.art.length) : source;
}
// More squares at its edges, or fewer (less than 0). Nothing happens when it would get too small or too large, or an
// added part doesn't fit then. The room tool checks for cuts itself and keeps the marks and colors as given.
export function resize(source, view, { left = 0, top = 0, right = 0, bottom = 0 }, { paper = false } = {}) {
  const drawn = viewOf(source, view);
  if (!drawn || !(left || top || right || bottom)) return source;
  const w = drawn.art[0].length + left + right, h = drawn.art.length + top + bottom;
  return [w, h].every(n => n >= SMALLEST && n <= LARGEST) ? placed(source, view, left, top, w, h, paper) : source;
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
  return changed(source, tidy(withMarks(withArt(source, view, rowsOf(cells)), view, box, ([a, b, c, d]) => [a + dx, b + dy, c + dx, d + dy], ([x, y]) => [x + 2 * dx, y + 2 * dy]), source));
}

// ---------- a piece of a drawing ----------
// The squares of a piece (pieceOf in editor/selection.js; cells: [[column, row, "#rrggbb"], ...], counted from its corner) laid
// over a drawing, the corner at [column, row]: over what is there, nothing over nothing, and what is outside is left out. null when
// there is no room for its colors. things: as in withPartColors.
export function lay(source, view, { cells, things = {} }, [c0, r0]) {
  const art = viewOf(source, view)?.art, byColor = new Map();
  if (!art) return source;
  for (const [c, r, color] of cells) if (art[r0 + r]?.[c0 + c] !== undefined) byColor.set(color, [...(byColor.get(color) ?? []), [c0 + c, r0 + r]]);
  let next = source;
  for (const [color, squares] of byColor) next &&= painted(next, view, squares, color, things[color]);
  return next && tidy(next, source);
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
  return got ? changed(source, tidy(withView(source, view, { [part]: got }), source)) : source;
}
// A PART about its mouth the way a view says it.
const mouthSaid = value => (value?.how === 'painted' ? value.boxes?.[0] ?? NONE : value?.how === 'auto' && !value.boxes?.length ? null : value);
// { from: "front" }: made from the front, { from: "plain" }: the same without a face, { from: "drawn", ...VIEW }: by
// hand. Without a drawing that one starts as the side it had, or as the front.
export function setSide(source, side) {
  const start = side?.from === 'drawn' && !side.art ? { from: 'drawn', ...(viewOf(source, 'side') || source.front) } : side;
  const got = source.faces ? null : cleanSource({ ...source, side: start })?.side;
  return got && got.from === side?.from ? changed(source, tidy({ ...source, side: got }, source)) : source;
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
  return !!right === !!faces ? source : tidy(right ? { ...rest, faces: 'right' } : { ...rest, side: side || { from: 'front' } }, source);
}
// as: "walk", "hop", "sleep" or "attack" with a move's name, "travel", "idle" or "no" with a list of them; null
// for what it does by itself. An animation of its own has its id for a name, only in the place it was made for.
// At a switched moment its id alone, without a list, joins what is picked there, or what it
// does by itself when nothing is; with MOST.idle there already nothing changes. An id that is in that pick already can stay in it.
export function pickMove(source, as, value) {
  const { [as]: was, ...rest } = source.picks, isIts = id => (typeof id === 'string' && [was].flat().includes(id)) || !!source.plays?.some(play => play.id === id && play.as === as), may = name => mayPick(as, name) || isIts(name);
  if (value === null) return was === undefined ? source : { ...source, picks: rest };
  if (isSwitched(as) && isIts(value)) return isPicked(source.picks, { id: value, as }) ? source : changed(source, { ...source, picks: pickedToo(source, { id: value, as }) });
  const ok = Array.isArray(value) ? value.every(may) : may(value);
  const got = ok ? picksOf({ [as]: value })[as] : undefined;
  if (got === undefined) return source;
  const pointerOn = as === 'pointer' && isIts(got) && isMadeId(got);
  return same(got, was) && (!pointerOn || source.pointerOn) ? source : { ...source, picks: { ...rest, [as]: got }, ...(pointerOn && { pointerOn }) };
}

// ---------- its skins ----------
// A skin is what coloring.result() gives (coloring.js), or what cleanOwnSkin (engine/own-file.js) gives for one without "from".
// Anything else changes nothing. Whether the file has room for it is for room.js to say.
// It is colored on the design without its animations (withoutPlays in engine/lay-plays.js). Of one that was colored with them in it
// the drawings of their pictures are left out: a skin says nothing about those, and they would be most of the file.
const skinOf = json => { const got = cleanOwnSkin(json, { inFile: false }); return got && !got.left ? withoutPictures(json) : null; };
function withoutPictures(skin) {
  const keys = Object.keys(skin.drawings), left = keys.filter(key => !isPicture(key.slice(key.indexOf('.') + 1)));
  return left.length === keys.length ? skin : { ...skin, drawings: Object.fromEntries(left.map(key => [key, skin.drawings[key]])) };
}
const having = ({ skins, ...source }, next) => (next.length ? { ...source, skins: next } : source);
// One more, as the last, or behind the nearest of those that stood before it (after: their ids, in their order) that is still there; none
// is: as the first. Not when there are MOST.skins already, or a skin or an animation with its id.
export function addSkin(source, json, after = null) {
  const { skins = [], plays = [] } = source, skin = skins.length < MOST.skins && skinOf(json);
  if (!skin || [...skins, ...plays].some(({ id }) => id === skin.id)) return source;
  const at = after ? 1 + skins.findLastIndex(({ id }) => id === after.findLast(one => skins.some(it => it.id === one))) : skins.length;
  return { ...source, skins: skins.toSpliced(at, 0, skin) };
}
// The one with its id becomes this one.
export function replaceSkin(source, json) {
  const at = source.skins?.findIndex(({ id }) => id === json?.id) ?? -1, skin = at >= 0 && skinOf(json);
  return !skin || same(source.skins[at], skin) ? source : { ...source, skins: source.skins.map((one, i) => (i === at ? skin : one)) };
}
// Another name, and nothing else. A text that shows nothing is no name.
export function renameSkin(source, id, name) {
  const skin = source.skins?.find(one => one.id === id), called = cleanName(name);
  return skin && called ? replaceSkin(source, { ...skin, name: called }) : source;
}
// Those of `all` that aren't among these skins, under whatever id. Each of them counts for one: of two that are just the same both have to be there.
export function missingIn(skins = [], all = []) {
  const left = [...skins], takes = isIt => { const at = left.findIndex(isIt); return at >= 0 && left.splice(at, 1).length > 0; };
  return all.filter(one => !takes(it => same(it, one))).filter(one => !takes(it => same({ ...it, id: one.id }, one)));
}
export function removeSkin(source, id) {
  const left = source.skins?.filter(one => one.id !== id);
  return left && left.length < source.skins.length ? having(source, left) : source;
}

// This drawing with these skins in the place of its own, and nothing else. When they are the same it's the very source it got.
export const withSkins = (source, skins) => (same(source.skins ?? [], skins) ? source : having(source, skins));

// The letters of a skin that are something else in this drawing than what it was colored for: what it says of them waits.
export function waitingIn(skin, { colors, names }) {
  return [...lettersSaid(skin)].filter(ch => Object.hasOwn(colors, ch) && skin.of?.[ch] !== names?.[ch]);
}
// The skin as it counts on this drawing: the very same one when nothing in it waits. Else a copy in which each letter that waits is another
// one, which no drawing has and nothing else gives, not to a picture either (WAITING). It's for looking at and for coloring, and is never kept:
// whoever is handed one back asks uncounted for the skin itself. (For the same letters it's the same copy: the build step knows a skin by its object.)
const WAITING = [...PAINT_LETTERS].map((_, i) => String.fromCharCode(0x250 + i)), COPIES = 4;
const copies = new WeakMap(), originals = new WeakMap();        // a skin -> the letters that wait -> its copy; the drawings of a copy -> its skin
export function counted(skin, source) {
  const waits = waitingIn(skin, source), which = waits.join('');
  if (!which) return skin;
  if (!copies.has(skin)) copies.set(skin, new Map());
  const known = copies.get(skin);
  if (!known.has(which)) {
    const as = Object.fromEntries(waits.map(ch => [ch, WAITING[PAINT_LETTERS.indexOf(ch)]])), lettered = all => Object.fromEntries(Object.entries(all).map(([ch, value]) => [as[ch] ?? ch, value]));
    const drawings = Object.fromEntries(Object.entries(skin.drawings).map(([name, one]) => [name, { ...one, on: swapRows(one.on, as) }]));
    known.set(which, { ...skin, palette: lettered(skin.palette), ...(skin.of && { of: lettered(skin.of) }), colors: lettered(skin.colors), drawings });
    originals.set(drawings, skin);
    if (known.size > COPIES) known.delete(known.keys().next().value);
  }
  return known.get(which);
}
// The skin that such a copy is of, with the id and the name the copy has by now. Any other skin is what it is.
export function uncounted(skin) {
  const its = originals.get(skin.drawings);
  return its ? { ...its, id: skin.id, name: skin.name } : skin;
}

// ---------- its animations ----------
// Those that are picked for their moment, in the order they are laid into the design. Within a moment the order of the picks counts.
export function pickedOf({ plays = [], picks }) {
  const byId = new Map(plays.map(play => [play.id, play]));
  return PLAYED.flatMap(as => [picks[as] ?? []].flat().map(id => byId.get(id)).filter(play => play?.as === as));
}
const isPicked = (picks, { id, as }) => [picks[as]].flat().includes(id);
// What a companion of that kind has by itself in a place with several. (The ready dances aren't in any.)
const readyIn = (kind, as) => MADE_DEFAULTS[kind][as] ?? [];
// The picks with this one, too. (There can be several for now and then, and several dances. The first of them joins what the companion
// does there by itself. When there is no room for one more they stay as they are.)
function pickedToo({ picks, kind }, { id, as }) {
  if (!isSwitched(as)) return { ...picks, [as]: id };
  const list = picks[as] ?? readyIn(kind, as);
  return list.length < MOST.idle ? { ...picks, [as]: [...list, id] } : picks;
}
// The picks without it, wherever it is. What the companion does by itself there is back, unless something else is picked beside it.
// taken: somebody took it off there. When nothing is left then, they took everything off, and nothing is what it does. (Without a dance
// of its own it does the ready ones, either way.)
function unpicked({ picks, kind }, id, taken = false) {
  if (!Object.values(picks).some(value => value === id || value.includes(id))) return picks;
  return Object.fromEntries(Object.entries(picks).flatMap(([as, value]) => {
    if (!isSwitched(as)) return value === id ? [] : [[as, value]];
    const left = value.filter(one => one !== id), ready = readyIn(kind, as), isBack = left.length < value.length && (left.length ? same(left, ready) : !taken || !ready.length);
    return isBack ? [] : [[as, left]];
  }));
}

// What the pictures go along with on this body. (An arm or a leg that is one color and no drawing has no letter there, so a picture
// goes along with the limb. That holds for one that was added, and for a painted one as long as it has the color it had: once
// somebody paints over it, the pictures stay as they are, as with any other square.)
export function followsNow({ colors, follows = {}, front }, body) {
  const limbs = limbColors(body), isAdded = limb => front[/^(legs|feet)$/.test(limb) ? 'legs' : 'arms'].how === 'added';
  return Object.fromEntries(Object.entries(follows).filter(([ch, to]) => isPaint(to) || !limbs[to] || isAdded(to) || sameColor(limbs[to], colors[ch])));
}

// The colors the pictures show, including an added limb that changed color since they were painted.
export function shownColors(source, design) {
  const { colors } = source, named = design && { ...design.body.palette, ...limbColors(design.body) };
  const others = !design ? [] : Object.entries(followsNow(source, design.body)).filter(([ch, to]) => named[to] && named[to] !== colors[ch]).map(([ch, to]) => [ch, named[to]]);
  return others.length ? { ...colors, ...Object.fromEntries(others) } : colors;
}

export const inPlayLetters = (play, to) => ({ ...play, pictures: play.pictures.map(one => ({ ...one, art: swapRows(one.art, to) })) });

// What the editor of animations is opened with:  createPlayWork(playToOpen(source, design, id))  (editor/play-work.js).
//   design    what the build step made of the source. It's opened on the one without animations, whichever this is
//   id        of the one to go on with, none for a new one
// null: there is none with that id, or no design (nothing can be built).
export function playToOpen(source, whole, id = null) {
  const { colors } = tidy(source), { plays = [] } = source, play = id === null ? null : plays.find(one => one.id === id);
  if (play === undefined || !whole) return null;
  const design = withoutPlays(whole), follows = followsNow(source, design.body), used = new Set([...lettersUsed(source), ...lettersPlayed(plays.filter(one => one !== play), source.follows)]);
  return { design, play, colors, follows, reserved: Object.keys(colors).filter(ch => used.has(ch)), later: [...inSkins(source)], others: { plays: pickedOf(source).filter(one => one !== play), colors, follows } };
}

// Takes in what that editor answers ({ play, colors, follows }), all of it in one step: a new one, as the last, or in the place of
// the one with its id. Gives { source, picked, problem }.
//   pick      true: it's picked for its moment, false: it isn't. Without it a new one is, and one whose moment has changed;
//             any other stays as it was. One whose moment has changed leaves the pick of the old one in any case
//   picked    whether it's picked now. Not when there are MOST.idle already for this moment: it's kept all the same
//   problem   null, or why nothing has changed: "most" (there are MOST.plays), "colors" (there is no letter left for one of
//             its colors) or "wrong" (it isn't an animation, or a skin has its id)
// Whether the file has room for it is for room.js to say, as with skins.
//
// Of the colors only those in its pictures come in. Its letters stay, but where one is taken here it gets one of its own: where
// it has another color (and the one here is the drawing's or another animation's), and where another animation has
// it and "follows" says something else of it. What nothing needs any more of the one it replaces goes with that.
export function keepPlay(source, answer, { pick, exact = false } = {}) {
  const { plays = [], skins = [], follows: shared = {}, colors: here } = source, no = problem => ({ source, picked: false, problem });
  const given = solidsOf(answer?.colors, isPaint), { play = null, left } = cleanPlay(answer?.play, given) ?? {}, says = isObject(answer?.follows) ? answer.follows : {};
  if (!play || left || skins.some(({ id }) => id === play.id)) return no('wrong');
  const { id, as } = play, was = plays.find(one => one.id === id), others = plays.filter(one => one !== was);
  if (!was && plays.length >= MOST.plays) return no('most');

  const mine = lettersOf(play), drawn = lettersUsed(source), theirs = new Set(others.flatMap(one => [...lettersOf(one)])), needed = lettersPlayed(others, shared), isSettled = ch => drawn.has(ch) || needed.has(ch);
  const follows = { ...shared }, to = {};
  let colored = source;
  // (What it follows is a letter of the source, or a limb. The build step's own letters mean something else with the next stroke.)
  // (An arm or a leg that has another color at the moment isn't told to the editor: followsNow. What wasn't changed there still
  // goes along with it.)
  const rests = ch => (!exact && was && LIMBS.includes(shared[ch]) && lettersOf(was).has(ch) && sameColor(here[ch], given[ch]) ? shared[ch] : undefined);
  const followed = ch => (typeof says[ch] === 'string' && (Object.hasOwn(here, says[ch]) || LIMBS.includes(says[ch])) ? says[ch] : rests(ch));
  const isFree = ch => !Object.hasOwn(here, ch) || !isSettled(ch) || (sameColor(here[ch], given[ch]) && (!theirs.has(ch) || shared[ch] === followed(ch)));
  const taken = new Set([...mine].filter(isFree)), itsOwn = [...mine].filter(ch => !taken.has(ch)), goals = new Set([...mine].map(followed));
  for (const ch of taken) to[ch] = ch;
  for (const ch of itsOwn) {
    const letter = freeLetter(source, one => isSettled(one) || taken.has(one) || goals.has(one));
    if (!letter) return no('colors');
    taken.add(letter); to[ch] = letter;
  }
  for (const [ch, letter] of Object.entries(to)) {
    const goal = followed(ch), color = !drawn.has(letter) && drawn.has(goal) ? here[goal] : given[ch];
    if (!Object.hasOwn(here, letter) || !sameColor(here[letter], color)) colored = withLetter(colored, letter, color);
    if (goal) follows[letter] = goal; else delete follows[letter];
  }
  const lettered = itsOwn.length ? inPlayLetters(play, to) : play;
  const kept = was && same(was, lettered) ? was : lettered, next = settled(colored, was ? plays.map(one => (one === was ? kept : one)) : [...plays, kept], follows);

  const wanted = pick ?? (!was || was.as !== as || isPicked(source.picks, was)), moved = was && was.as !== as;
  if (was && (moved || !wanted)) next.picks = unpicked(source, id);
  if (wanted && !isPicked(next.picks, kept)) next.picks = pickedToo(next, kept);
  if (wanted && as === 'pointer') next.pointerOn = true;
  const picked = isPicked(next.picks, kept);
  return { source: changed(source, next), picked, problem: null, ...(as === 'travel' && wanted && !picked && { says: 'twelve' }) };
}
// A source with these animations. What only others needed goes: their letters, and what "follows" says of letters no picture has.
function settled(source, plays, follows) {
  const inPictures = new Set(plays.flatMap(play => [...lettersOf(play)]));
  return tidy(withAnimations(source, plays, Object.fromEntries(Object.entries(follows).filter(([ch]) => inPictures.has(ch)))));
}
// The one with its id is played at its moment, in the place of what was picked there, or beside it for now and then and as a dance
// (pickMove). on: false, it isn't any more, and the companion does what it did before. The animation itself stays in either case.
export function pickPlay(source, id, on = true) {
  const play = source.plays?.find(one => one.id === id);
  if (!play) return source;
  return on ? pickMove(source, play.as, id) : isPicked(source.picks, play) ? { ...source, picks: unpicked(source, id, true) } : source;
}
// Another name, and nothing else. A text that shows nothing is no name.
export function renamePlay(source, id, name) {
  const play = source.plays?.find(one => one.id === id), called = cleanName(name);
  return play && called && called !== play.name ? { ...source, plays: source.plays.map(one => (one === play ? { ...play, name: called } : one)) } : source;
}
// It goes with its picks and with the colors only it had. Where it was picked the companion does what it does by itself.
export function removePlay(source, id) {
  const play = source.plays?.find(one => one.id === id);
  return play ? { ...settled(source, source.plays.filter(one => one !== play), source.follows ?? {}), picks: unpicked(source, id) } : source;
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
