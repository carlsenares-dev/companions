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
// A skin says what it says by the letters the drawing had when it was colored, and while it's here none of those is given to another
// color. But a skin can be away for a while: it was deleted and comes back, or it was made in the finished companion while its drawing
// was open in the editor (maker/skins-in-drawing.js). Meanwhile one of its letters can have become free, by mergeColors, by Undo or with
// an animation, and a new color or a new animation has it now. Then two things have one letter, and what somebody chose for the first
// would color the second. So what comes in gets another letter there, and what is here stays as it is:
//   withSkins    a drawing comes to the skins that are in its companion's file: the drawing gets the other letter, in its squares, its
//                pictures and in "follows". Nothing is seen of that, and no skin is ever changed by what is done to a drawing. The editor
//                goes on with the letters it has, so by then one thing can have two: at the next save it gets the one of the file again,
//                which skins were colored on meanwhile
//   skinFor      a skin comes into a drawing: the skin gets it, in its colors and in the drawings it was colored on. What it says of the
//                old thing waits in it. So no change of a skin ever changes the drawing, and work that is open on that still fits
// A letter is still the same thing when it has the same color as before, or when one of its squares is where it was, however much else was
// painted since: so another color for all of it (changeColor) is no other thing, and the skin's color for it counts as before. And
// while a skin was in the drawing all the time, none of its letters can have gone to anything else. What is here under another letter is
// the same thing when it has the same color (and, for a drawing that comes in, when no other skin says something about it). What isn't
// here at all can wait in several skins: under one letter only if it's the same thing in them.
// Known limits: what got another color and was moved away from all of its places in between counts as something new. Its color in the skin
// waits, and the build step says so (plans/skins.js). So it does when two skins know one thing under two letters: one of them got another
// letter while something new had the old one, and an Undo brought the old thing back. It can only have one of the two, and in the other skin
// its color has to be chosen again. When all 64 letters are taken, both keep theirs. And when all are listed, a skin can get the letter of
// a color that nothing has any more (skinFor); whoever paints with that very color again then gets the skin's color for it there. (Its entry
// stays in the table all the same: without it the drawing would be another one for work that is open on it.) What is painted anew where a
// skin knew something that went in the same save counts as that. What got another color while the file has it under another letter than a
// skin does is nothing that skin knows any more: its color waits. And when a color gets another letter, what the build step decides by the
// letter can turn out otherwise: of two colors with just as many squares around a hole or an eye, which one that gets (plans/free.js). The halves of
// eyes in two colors have their letters from the build step, in the order they are read in: when they change places, what a skin
// says about one of them is said about the other.
//
// The pictures of its animations stay as they were painted, too, wherever the drawing goes (plans/plays.js says what is seen of
// them then). But they are painted in the same colors, so what is done to a color is done to it in them as well: changeColor and
// mergeColors. A letter that a picture has, or that one of those goes along with ("follows"), is never given to another color.
// (Each step of Undo has its own colors and its own "follows", so what goes with an animation is there again with it.)

import { boxOf, cleanPart, cleanSource, headOf, isObject, mayPick, mouthOf, partIn, picksOf, FREE_BY, KINDS, LARGEST, MOST, PAINT_LETTERS, PARTS, PLAYED, SMALLEST, same } from '../engine/made-source.js';
import { limbColors } from '../engine/arms.js';
import { withoutPlays } from '../engine/lay-plays.js';
import { cleanName, newColorName } from '../engine/made-name.js';
import { MADE_DEFAULTS } from '../engine/made-moves.js';
import { LIMBS, cleanOwnSkin, cleanPlay, isPaint, solidsOf } from '../engine/own-file.js';
import { drawingsOf, limbsOf } from '../engine/own-skin.js';
import { isPicture } from '../engine/plays-here.js';
import { sameInPlace } from '../engine/stay.js';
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
// Every letter a skin of it says something about: what somebody chose for a letter would color whatever gets it next. (Only those a drawing
// can have. The build step gives more, to the halves of an eye in two colors, and a skin is colored on what it built.)
const said = new WeakMap();
function lettersSaid(skin) {
  const { palette, colors, drawings } = skin;
  if (!said.has(skin)) said.set(skin, new Set([...Object.keys(palette), ...Object.keys(colors), ...Object.values(drawings).flatMap(({ on }) => on).join('')].filter(isPaint)));
  return said.get(skin);
}
const isSaid = (source, letter) => !!source.skins?.some(skin => lettersSaid(skin).has(letter));
// Every letter something is drawn in, also the parts that were added.
function lettersUsed(source) {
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
function lettersPlayed(plays = [], follows = {}) {
  const used = new Set(plays.flatMap(play => [...lettersOf(play)]));
  for (const ch of [...used]) if (Object.hasOwn(follows, ch) && isPaint(follows[ch])) used.add(follows[ch]);
  return used;
}
// Whether only its animations need a letter.
function playedOnly(source, drawn = lettersUsed(source)) {
  const { plays, follows = {} } = source, all = plays ? new Set([...lettersPlayed(plays), ...Object.entries(follows).flat()]) : new Set();
  return ch => all.has(ch) && !drawn.has(ch);
}
// The first letter no color has yet, else one that nothing is painted in any more: none of those in `taken` (a test). One that
// a skin says something about only when there is no other: then the drawing isn't the one that was colored, and that is said
// of the skin. undefined when all are taken.
function freeLetter(source, taken) {
  const letters = [...PAINT_LETTERS].filter(ch => !taken(ch));
  return letters.find(ch => !Object.hasOwn(source.colors, ch) && !isSaid(source, ch)) ?? letters.find(ch => !isSaid(source, ch)) ?? letters[0];
}
// This source with a letter for a color that didn't have it. Whatever had it before, it's another thing from here on, so it gets a name
// of its own ("names" in engine/made-source.js). Nothing else in here gives a letter to a color.
const withNew = (source, letter, color) => ({ ...source, colors: { ...source.colors, [letter]: color.toLowerCase() }, names: { ...source.names, [letter]: newColorName() } });
// A drawing that begins, with a name for each of its colors: when Undo leads back to the first question, another one can take its place,
// with the same letters for other things.
export const begun = source => Object.keys(source.colors).filter(ch => !source.names?.[ch]).reduce((now, ch) => withNew(now, ch, source.colors[ch]), source);
// Without the names of colors that are gone.
function pruned(source) {
  const { names, ...rest } = source, all = Object.keys(names ?? {}), left = all.filter(ch => Object.hasOwn(source.colors, ch));
  return left.length === all.length ? source : { ...rest, ...(left.length && { names: Object.fromEntries(left.map(ch => [ch, names[ch]])) }) };
}
// The letter a color has in the drawing: { letter, source }, the one it has, or a free one and the drawing with it. Of two with that
// color it's the one that is drawn in. One that only pictures have is the drawing's too from then on, but not when it goes along with
// something else there. `taken`: letters that are about to be used. Null when all are taken.
function letterFor(source, color, taken = []) {
  const { colors, follows = {} } = source, hex = color.toLowerCase(), all = Object.keys(colors).filter(ch => sameColor(colors[ch], hex));
  let has = all[0], drawn = null;
  if (has && source.plays) {
    drawn = lettersUsed(source);
    const isPlayed = playedOnly(source, drawn);
    has = all.find(ch => drawn.has(ch)) ?? all.find(ch => !isPlayed(ch)) ?? all.find(ch => (follows[ch] ?? ch) === ch);
  }
  if (has) return { letter: has, source };
  drawn ??= lettersUsed(source);
  const isPlayed = playedOnly(source, drawn), letter = freeLetter(source, ch => drawn.has(ch) || isPlayed(ch) || taken.includes(ch));
  return letter ? { letter, source: withNew(source, letter, hex) } : null;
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
  return alongWith(goal !== letter && isPlayed(letter) ? withAnimations(next, plays, others) : next, letter);
}
// The squares of the first color get the second, and the first is gone. In the pictures it's one letter from then on where
// "follows" says the same of both. Else the first one stays, for them alone, in the second color (and goes along with no third one
// any more): one of the two goes along with something in a skin that the other doesn't.
export function mergeColors(source, from, into) {
  if (from === into || ![from, into].every(ch => Object.hasOwn(source.colors, ch))) return source;
  const { [from]: gone, ...colors } = source.colors;
  const next = { ...source, colors, front: renamed(source.front, { [from]: into }), ...(viewOf(source, 'side') && { side: renamed(source.side, { [from]: into }) }) };
  return pruned(source.plays || source.follows ? mergedInPlays(next, from, into, playedOnly(source)(from)) : next);
}
// isPlayed: whether only pictures had the first one. Then it doesn't go along with an arm or a leg any more either, or its new
// color wouldn't be seen (as in changeColor).
function mergedInPlays({ plays = [], follows: was = {}, ...source }, from, into, isPlayed) {
  const follows = Object.fromEntries(Object.entries(was).map(([ch, to]) => [ch, to === from ? into : to])), isOne = follows[from] === follows[into], stays = !isOne && plays.some(play => lettersOf(play).has(from));
  if (!stays || (Object.hasOwn(follows, from) && (isPlayed || isPaint(follows[from])) && follows[from] !== into)) delete follows[from];
  const swapped = play => (lettersOf(play).has(from) ? { ...play, pictures: play.pictures.map(one => (one.art.some(row => row.includes(from)) ? { ...one, art: swapRows(one.art, { [from]: into }) } : one)) } : play);
  const next = { ...source, colors: { ...source.colors, ...(stays && { [from]: source.colors[into] }) } };
  return alongWith(withAnimations({ ...next, plays, follows: was }, isOne ? plays.map(swapped) : plays, follows), into);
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
export function paint(source, view, squares, color) {
  const drawn = viewOf(source, view), inside = drawn && squares.filter(([c, r]) => drawn.art[r]?.[c] !== undefined);
  if (!inside?.length || (color !== null && !isColor(color))) return source;
  const found = color === null ? { letter: EMPTY, source } : letterFor(source, color);
  if (!found) return source;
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
// for what it does by itself. An animation of its own has its id for a name, only in the place it was made for ("fly" has nothing
// else). For "idle" its id alone, without a list, joins what is picked there, or what it does by itself when nothing is; with
// MOST.idle there already nothing changes. An id that is in that pick already can stay in it.
export function pickMove(source, as, value) {
  const { [as]: was, ...rest } = source.picks, isIts = id => (typeof id === 'string' && [was].flat().includes(id)) || !!source.plays?.some(play => play.id === id && play.as === as), may = name => mayPick(as, name) || isIts(name);
  if (value === null) return was === undefined ? source : { ...source, picks: rest };
  if (as === 'idle' && isIts(value)) return isPicked(source.picks, { id: value, as }) ? source : changed(source, { ...source, picks: pickedToo(source, { id: value, as }) });
  const ok = Array.isArray(value) ? value.every(may) : may(value);
  const got = ok ? picksOf({ [as]: value })[as] : undefined;
  return got === undefined || same(got, was) ? source : { ...source, picks: { ...rest, [as]: got } };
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

// ---------- a skin and a drawing that come together ----------
// Which letter is another thing by now: see the head. Both sides as { colors, drawn: { name: rows } }; drawings with the same name are
// compared. (The squares are only looked at where a color says that there is something to ask.)
function othersIn(letters, was, now) {
  const recolored = letters.filter(ch => Object.hasOwn(now.colors, ch) && !(was.colors[ch] && sameColor(was.colors[ch], now.colors[ch])));
  if (!recolored.length) return recolored;
  const still = new Set();
  for (const [name, rows] of Object.entries(now.drawn())) {
    const signs = rows.join('');
    if (!was.drawn[name] || !recolored.some(ch => !still.has(ch) && signs.includes(ch))) continue;
    sameInPlace(was.drawn[name], rows).places.forEach((place, at) => { if (place >= 0) still.add(signs[at]); });
  }
  return recolored.filter(ch => !still.has(ch));
}
// A drawing as it was painted, one as its companion has it (body: that of the design built of it), and the one a skin was colored on.
const asPainted = source => Object.fromEntries([...['front', 'side'].filter(view => viewOf(source, view)).flatMap(view => drawnIn(source[view], `${view} as painted`)),
  ...(source.plays ?? []).flatMap(({ id, pictures }) => pictures.map(({ art }, i) => [`${id} ${i}`, art]))]);
// Every drawing in a view and in the parts that were added, by where it is; a color that is named by its letter is one of a single square.
function drawnIn(value, at) {
  if (typeof value === 'string') return isTag(value) ? [[at, [value.at(-1)]]] : [];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) => (!/^(art|artR|sideArt)$/.test(key) ? drawnIn(inner, `${at} ${key}`) : Array.isArray(inner[0]) ? inner.map((rows, i) => [`${at} ${key} ${i}`, rows]) : [[`${at} ${key}`, inner]]));
}
// (A side that nobody painted is worked out from the front, narrower: there something new can be where another thing was, and in the front it isn't.)
function asBuilt(given, source) {
  const body = typeof given === 'function' ? given() : given;
  return body ? Object.fromEntries([...drawingsOf(body), ...limbsOf(body)].filter(([key]) => viewOf(source, 'side') || !/^(side|left)|Side$/.test(key))) : {};
}
const asColored = ({ palette, drawings }) => ({ colors: palette, drawn: Object.fromEntries(Object.entries(drawings).map(([key, { on }]) => [key, on])) });

// The letters of a drawing, and for each the one that the same drawing has there in other letters.
function lettersBetween(source, other) {
  const [from, to] = [source, other].map(one => Object.values(asPainted(one)).flat().join(''));
  return Object.fromEntries([...from].map((ch, i) => [ch, to[i]]));
}
// Those of its letters that something has, the ones it's drawn in first, then those that only its pictures have.
function lettersHere(source) {
  const drawn = lettersUsed(source), isPlayed = playedOnly(source, drawn), rank = ch => (drawn.has(ch) ? 0 : isPlayed(ch) ? 1 : 2);
  return { all: Object.keys(source.colors).sort((a, b) => rank(a) - rank(b)), isUsed: ch => rank(ch) < 2 };
}

// This drawing with these skins in the place of its own. from: the source they were in till now, null when that isn't known. sent: that same
// drawing in the letters it has in the editor, when those are others. body: of the design built of this drawing, or a function that gives it
// (it's mostly not needed). When nothing changes it's the very source it got.
export function withSkins(source, skins, { from = null, sent = null, body = null } = {}) {
  const next = same(source.skins ?? [], skins) ? source : having(source, skins), now = { colors: source.colors, drawn: () => ({ ...asPainted(source), ...asBuilt(body, source) }) }, has = ch => Object.hasOwn(source.colors, ch);
  // (What a skin of its own says something about is still that, if that skin is still there and says the same.)
  const isIts = ch => !!source.skins?.some(one => lettersSaid(one).has(ch) && skins.some(it => it.id === one.id && lettersSaid(it).has(ch) && it.palette[ch] === one.palette[ch]));
  const said = new Set(skins.flatMap(skin => [...lettersSaid(skin)])), asked = [...said].filter(ch => !isIts(ch)), isThere = ch => !!from && Object.hasOwn(from.colors, ch), sayers = ch => skins.filter(skin => lettersSaid(skin).has(ch));
  // (What the editor calls a letter of the file. Of a color that nothing there has, only that it isn't what something else is called. After
  // an Undo a letter can be something else here than when it was sent: then it's no name any more.)
  const called = sent ? lettersBetween(from, sent) : {}, gone = new Set(sent ? othersIn(Object.values(called), { colors: sent.colors, drawn: asPainted(sent) }, now) : []);
  const names = Object.fromEntries(Object.entries(called).filter(([ch, name]) => ch === name || !gone.has(name))), nameOf = ch => names[ch] ?? (Object.values(names).includes(ch) ? null : ch), rest = sent ? Object.keys(from.colors).filter(ch => !said.has(ch) && names[ch]) : [];
  const were = [...asked, ...rest].filter(ch => isThere(ch) && has(nameOf(ch))), others = new Set(were.length ? othersIn(were.map(nameOf), { colors: (sent ?? from).colors, drawn: asPainted(sent ?? from) }, now) : []);
  // Which letter here is which one there: { here: there }. First those that are still the same thing as in the file, or else as in a skin.
  const to = Object.fromEntries([...said].filter(ch => isIts(ch) && has(ch)).map(ch => [ch, ch])), isLost = ch => !Object.values(to).includes(ch);
  const stay = letters => { for (const ch of were) if (letters.includes(ch) && !others.has(nameOf(ch)) && !to[nameOf(ch)]) to[nameOf(ch)] = ch; };
  stay(asked);
  // (A name in the file that no skin says anything about doesn't count against what a skin knows.)
  const isElse = ch => nameOf(ch) !== ch && (!!names[ch] || Object.keys(names).some(one => names[one] === ch && said.has(one)));
  for (const ch of asked.filter(isLost)) if (has(ch) && !isElse(ch) && !to[ch] && sayers(ch).some(skin => !othersIn([ch], asColored(skin), now).length)) to[ch] = ch;
  // Then those that are here under another letter: what has their color, and is nothing that another skin says something about.
  const { all, isUsed } = lettersHere(source), isOwn = ch => !!to[ch] || (isThere(ch) && !said.has(ch) && sameColor(from.colors[ch], source.colors[ch]));
  for (const ch of asked.filter(isLost)) {
    const colors = [...(isThere(ch) ? [from.colors[ch]] : []), ...sayers(ch).flatMap(({ palette }) => palette[ch] ?? [])], found = all.find(one => !isOwn(one) && colors.some(color => sameColor(color, source.colors[one])));
    if (found) to[found] = ch;
  }
  stay(rest);
  // And what is something new has a letter that is nobody's.
  const goals = new Set(Object.values(to));
  for (const ch of all) if (!to[ch] && (said.has(ch) || goals.has(ch))) {
    const letter = freeLetter(next, one => goals.has(one) || (one !== ch && has(one) && isUsed(one)));
    if (letter && letter !== ch && !said.has(letter)) { to[ch] = letter; goals.add(letter); } else if (goals.has(ch) && isUsed(ch)) return next;
  }
  // (The drawing is a person's only one. Whatever goes wrong above: what can't be read back as it is here doesn't come out. It keeps its
  // letters then, as when all are taken.)
  const its = relettered(next, Object.fromEntries(Object.entries(to).filter(([ch, letter]) => ch !== letter)));
  return its === next || same(cleanSource(its), its) ? its : next;
}
// The same drawing with other letters for some of its colors: { from: to }. (What had one of those and isn't used any more goes.)
function relettered(source, letters) {
  const { colors, plays, follows } = source, to = ch => letters[ch] ?? ch, goals = Object.values(letters);
  if (!goals.length) return source;
  const lettered = of => Object.fromEntries(Object.entries(of).filter(([ch]) => letters[ch] || !goals.includes(ch)).map(([ch, its]) => [to(ch), its]));
  return pruned({ ...source, colors: lettered(colors), ...(source.names && { names: lettered(source.names) }),
    front: renamed(source.front, letters), ...(viewOf(source, 'side') && { side: renamed(source.side, letters) }),
    ...(plays && { plays: plays.map(play => ([...lettersOf(play)].some(ch => letters[ch]) ? { ...play, pictures: play.pictures.map(one => ({ ...one, art: swapRows(one.art, letters) })) } : play)) }),
    ...(follows && { follows: Object.fromEntries(Object.entries(follows).map(([ch, goal]) => [to(ch), to(goal)])) }) });
}
// This skin as it goes into the drawing: the same one, or one with other letters for what isn't there any more. body: of the design built of
// that drawing. colors: those the drawing had when the skin went out of it. (Every letter that the skin it takes the place of says
// something about is still the same thing.)
export function skinFor(source, skin, { body = null, colors = {} } = {}) {
  const own = lettersSaid(skin), had = source.skins?.find(({ id }) => id === skin.id), others = source.skins?.filter(one => one !== had), hasColor = ch => Object.hasOwn(source.colors, ch);
  const isKnown = ch => (had && lettersSaid(had).has(ch)) || (colors[ch] && hasColor(ch) && sameColor(colors[ch], source.colors[ch]));
  const letters = {}, { all, isUsed } = lettersHere(source), isFree = one => !own.has(one) && !isSaid({ skins: others }, one) && !Object.values(letters).includes(one);
  // (What the drawing hasn't got can wait in another skin under the same letter, and be something else there.)
  const asked = [...own].filter(ch => !isKnown(ch)), isOther = (ch, one) => othersIn([ch], asColored(skin), { colors: one.palette, drawn: () => asColored(one).drawn }).length > 0;
  const waiting = asked.filter(ch => { const sayers = hasColor(ch) ? [] : (others ?? []).filter(one => one.palette[ch]); return sayers.length && sayers.every(one => isOther(ch, one)); });
  for (const ch of [...othersIn(asked, asColored(skin), { colors: source.colors, drawn: () => asBuilt(body, source) }), ...waiting]) {
    // (What has its color here is what it was. Else one that no color has yet. When all are listed, one that nothing has any more.)
    const isIt = one => isUsed(one) && !own.has(one) && !Object.values(letters).includes(one) && skin.palette[ch] && sameColor(skin.palette[ch], source.colors[one]);
    const letter = all.find(isIt) ?? [...PAINT_LETTERS].find(one => isFree(one) && !hasColor(one)) ?? [...PAINT_LETTERS].find(one => isFree(one) && !isUsed(one));
    if (letter) letters[ch] = letter;
  }
  if (!Object.keys(letters).length) return skin;
  const keyed = all => Object.fromEntries(Object.entries(all).map(([key, color]) => [letters[key] ?? key, color]));
  return { ...skin, palette: keyed(skin.palette), colors: keyed(skin.colors), drawings: Object.fromEntries(Object.entries(skin.drawings).map(([key, one]) => [key, { ...one, on: swapRows(one.on, letters) }])) };
}

// ---------- its animations ----------
// Those that are picked for their moment, in the order they are laid into the design: walk, fly, sleep, attack, and those for now and
// then as they were picked.
export function pickedOf({ plays = [], picks }) {
  const byId = new Map(plays.map(play => [play.id, play]));
  return PLAYED.flatMap(as => [picks[as] ?? []].flat().map(id => byId.get(id)).filter(play => play?.as === as));
}
const isPicked = (picks, { id, as }) => [picks[as]].flat().includes(id);
// The picks with this one, too. (There can be several only for now and then. The first of those joins what the companion does by
// itself. When there is no room for one more they stay as they are.)
function pickedToo({ picks, kind }, { id, as }) {
  if (as !== 'idle') return { ...picks, [as]: id };
  const list = picks.idle ?? MADE_DEFAULTS[kind].idle;
  return list.length < MOST.idle ? { ...picks, idle: [...list, id] } : picks;
}
// The picks without it, wherever it is. What the companion does by itself there is back, unless something else is picked beside it.
function unpicked({ picks, kind }, id) {
  if (!Object.values(picks).some(value => value === id || value.includes(id))) return picks;
  const { idle, ...others } = picks, left = idle?.filter(one => one !== id), isBack = left && left.length < idle.length && (!left.length || same(left, MADE_DEFAULTS[kind].idle));
  return { ...Object.fromEntries(Object.entries(others).filter(([, value]) => value !== id)), ...(left && !isBack && { idle: left }) };
}

// What the pictures go along with on this body. (An arm or a leg that is one color and no drawing has no letter there, so a picture
// goes along with the limb. That holds for one that was added, and for a painted one as long as it has the color it had: once
// somebody paints over it, the pictures stay as they are, as with any other square.)
export function followsNow({ colors, follows = {}, front }, body) {
  const limbs = limbColors(body), isAdded = limb => front[/^(legs|feet)$/.test(limb) ? 'legs' : 'arms'].how === 'added';
  return Object.fromEntries(Object.entries(follows).filter(([ch, to]) => isPaint(to) || !limbs[to] || isAdded(to) || sameColor(limbs[to], colors[ch])));
}

// What the editor of animations is opened with:  createPlayWork(playToOpen(source, design, id))  (editor/play-work.js).
//   design    what the build step made of the source. It's opened on the one without animations, whichever this is
//   id        of the one to go on with, none for a new one
// null: there is none with that id, or no design (nothing can be built).
export function playToOpen(source, whole, id = null) {
  const { colors, plays = [] } = source, play = id === null ? null : plays.find(one => one.id === id);
  if (play === undefined || !whole) return null;
  const design = withoutPlays(whole), follows = followsNow(source, design.body), used = new Set([...lettersUsed(source), ...lettersPlayed(plays.filter(one => one !== play), source.follows)]);
  return { design, play, colors, follows, reserved: Object.keys(colors).filter(ch => used.has(ch) || isSaid(source, ch)), others: { plays: pickedOf(source).filter(one => one !== play), colors, follows } };
}

// Takes in what that editor answers ({ play, colors, follows }), all of it in one step: a new one, as the last, or in the place of
// the one with its id. Gives { source, picked, problem }.
//   pick      true: it's picked for its moment, false: it isn't. Without it a new one is, and one whose moment has changed;
//             any other stays as it was. One whose moment has changed leaves the pick of the old one in any case
//   picked    whether it's picked now. Not when there are MOST.idle for now and then already: it's kept all the same
//   problem   null, or why nothing has changed: "most" (there are MOST.plays), "colors" (there is no letter left for one of
//             its colors) or "wrong" (it isn't an animation, or a skin has its id)
// Whether the file has room for it is for room.js to say, as with skins.
//
// Of the colors only those in its pictures come in. Its letters stay, but where one is taken here it gets one of its own: where
// it has another color (and the one here is the drawing's, a skin's or another animation's), and where another animation has
// it and "follows" says something else of it. What nothing needs any more of the one it replaces goes with that.
export function keepPlay(source, answer, { pick } = {}) {
  const { plays = [], skins = [], follows: shared = {}, colors: here } = source, no = problem => ({ source, picked: false, problem });
  const given = solidsOf(answer?.colors, isPaint), { play = null, left } = cleanPlay(answer?.play, given) ?? {}, says = isObject(answer?.follows) ? answer.follows : {};
  if (!play || left || skins.some(({ id }) => id === play.id)) return no('wrong');
  const { id, as } = play, was = plays.find(one => one.id === id), others = plays.filter(one => one !== was);
  if (!was && plays.length >= MOST.plays) return no('most');

  const mine = lettersOf(play), drawn = lettersUsed(source), theirs = new Set(others.flatMap(one => [...lettersOf(one)])), needed = lettersPlayed(others, shared), isSettled = ch => drawn.has(ch) || needed.has(ch) || isSaid(source, ch);
  const follows = { ...shared }, to = {};
  let colored = source;
  // (What it follows is a letter of the source, or a limb. The build step's own letters mean something else with the next stroke.)
  // (An arm or a leg that has another color at the moment isn't told to the editor: followsNow. What wasn't changed there still
  // goes along with it.)
  const rests = ch => (was && LIMBS.includes(shared[ch]) && lettersOf(was).has(ch) && sameColor(here[ch], given[ch]) ? shared[ch] : undefined);
  const followed = ch => (typeof says[ch] === 'string' && (Object.hasOwn(here, says[ch]) || LIMBS.includes(says[ch])) ? says[ch] : rests(ch));
  const isFree = ch => (Object.hasOwn(here, ch) ? !isSettled(ch) || (sameColor(here[ch], given[ch]) && (!theirs.has(ch) || shared[ch] === followed(ch))) : !isSaid(source, ch));
  const taken = new Set([...mine].filter(isFree)), itsOwn = [...mine].filter(ch => !taken.has(ch)), goals = new Set([...mine].map(followed));
  for (const ch of taken) to[ch] = ch;
  for (const ch of itsOwn) {
    const letter = freeLetter(source, one => isSettled(one) || taken.has(one) || goals.has(one));
    if (!letter) return no('colors');
    taken.add(letter); to[ch] = letter;
  }
  for (const [ch, letter] of Object.entries(to)) {
    const goal = followed(ch), color = !drawn.has(letter) && drawn.has(goal) ? here[goal] : given[ch];
    if (!Object.hasOwn(here, letter) || !sameColor(here[letter], color)) colored = withNew(colored, letter, color);
    if (goal) follows[letter] = goal; else delete follows[letter];
  }
  const lettered = itsOwn.length ? { ...play, pictures: play.pictures.map(one => ({ ...one, art: one.art.map(row => [...row].map(ch => to[ch] ?? ch).join('')) })) } : play;
  const kept = was && same(was, lettered) ? was : lettered, next = settled(colored, was ? plays.map(one => (one === was ? kept : one)) : [...plays, kept], follows, was);

  const wanted = pick ?? (!was || was.as !== as || isPicked(source.picks, was)), moved = was && was.as !== as;
  if (was && (moved || !wanted)) next.picks = unpicked(source, id);
  if (wanted && !isPicked(next.picks, kept)) next.picks = pickedToo(next, kept);
  return { source: changed(source, next), picked: isPicked(next.picks, kept), problem: null };
}
// A source with these animations. What only `was` needed goes: its letters, and what "follows" says of letters no picture has.
function settled(source, plays, follows, was) {
  const inPictures = new Set(plays.flatMap(play => [...lettersOf(play)])), left = Object.fromEntries(Object.entries(follows).filter(([ch]) => inPictures.has(ch)));
  const needed = new Set([...lettersUsed(source), ...lettersPlayed(plays, left)]), gone = was ? [...lettersPlayed([was], source.follows)].filter(ch => !needed.has(ch) && !isSaid(source, ch)) : [];
  const colors = gone.length ? Object.fromEntries(Object.entries(source.colors).filter(([ch]) => !gone.includes(ch))) : source.colors;
  return withAnimations(pruned({ ...source, colors }), plays, left);
}
// Another name, and nothing else. A text that shows nothing is no name.
export function renamePlay(source, id, name) {
  const play = source.plays?.find(one => one.id === id), called = cleanName(name);
  return play && called && called !== play.name ? { ...source, plays: source.plays.map(one => (one === play ? { ...play, name: called } : one)) } : source;
}
// It goes with its picks and with the colors only it had. Where it was picked the companion does what it does by itself.
export function removePlay(source, id) {
  const play = source.plays?.find(one => one.id === id);
  return play ? { ...settled(source, source.plays.filter(one => one !== play), source.follows ?? {}, play), picks: unpicked(source, id) } : source;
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
