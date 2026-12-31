// What there is to know about a picture that somebody makes of a companion, whatever it's for: what its letters show and which one a new
// color gets, where a hat sits on it, whether its eyes are in it, and the companion as it stands, which is where such a picture begins.
// Without a page, and nothing is remembered but what was worked out. The animation's work (play-work.js) stands on it.
//
//   picture   { art, head, finds, set, cut }. art: rows of letters, "." for nothing.
//             head: the hat's line, { cols: [from, to], top }, or none. finds: it's still to be worked out (headFor). set: whether
//             somebody said it. (undefined: it came with a file. Another place than would be found was set by somebody: isSet.)
//             cut: { head, at }: there was no room for that line, `at` is where it would be (inFrame)
//   sheet     { view, pictures, colors, follows, was }: pictures from one side ("front", "side") that share their letters. Each can have a
//             size of its own. colors: letter -> "#rrggbb". follows: letter -> the letter or limb of the companion whose color
//             it shows. was: letter -> the letter of the standing figure it was, null when nobody knows: then it's worked out
//
// Both can have more than that, and it stays with them: an animation's state is a sheet with a moment and numbers. They are never
// changed. Who changes something gets another sheet, and what is the same in it is the very same object.
//
//   const figures = createFigurePictures(design, { follows, shared, later, source, played })
//     design          the companion, one with a drawing (asDrawing in engine/block.js)
//     follows         what the letters followed that were there from the start
//     shared          the letters that aren't these pictures' alone. What those say never changes from here
//     later           letters that a new color gets only when there is no other
//     source          only for pictures in the letters of a companion somebody made: { colors, plays }, all colors of its source and its
//                     other animations. (There is room for 64 letters then, else for the 32 that a file of its own can have)
//     played(sheet, art)    { rows, by }: a picture's rows as they play, and how far right and down those lie in it. Without it they play
//                     as they are. The very same rows for the same ones: what was found out goes by them
//
//   standing(view)    the companion as it stands (standingFigure in engine/standing.js), or null: nothing can be made of it
//   begun(view)       { colors, follows, was } for pictures that are made of that
//   madeOn(view, follows)     the drawing they are made on, for a file's "on"
//   blinks(look, view)        whether it can blink in a picture, `look` being what layPlays made of it. null: it never does, seen from there
//
//   shades(sheet)     letter -> the color it shows in
//   colorsIn(sheet)   the colors that are in its pictures, in the order of its letters
//   pickedUp(sheet, letter)   what the color picker was on, for `picked` below: that very letter, as long as it's still the same
//   hasRoom(sheet, color, picked)     whether there is a letter for that color. Without one: for a color that is new
//   used(sheet)       { colors, follows } for a file: without what only these pictures had, and have no more
//   keeps(sheet)      it's a step that Undo knows: its letters are given to nothing else as long as there are others
//
//   touching(sheet, i, squares)                   all squares of a picture that touch one of these and show its color
//   (These three give another sheet, or null when there is no letter left.)
//   painted(sheet, i, squares, color, picked)     squares of one picture in a color, or empty (null). null also when they are so already
//   recolored(sheet, from, to)                    every square that shows in one color gets another, each letter by itself
//   lettered(sheet, cells, copied)                the letters for a piece, [[column, row, color, letter]]: { next: the sheet, cells: [[column,
//                     row, letter]] }. copied: { follows }, what its letters followed when it was copied here. null: it's from anywhere else
//
//   headFor(sheet, picture)   its hat's line, or undefined
//   isSet(sheet, picture)     whether somebody said it
//   settled(sheet, picture)   one whose hat stays where it is, however its squares or their letters change
//   repainted(sheet, picture, art)    with other squares: its hat goes along, unless somebody put it somewhere
//   withHead, unset, headMoved        somebody said it, it's to be worked out again, and where dragging takes it
//   onPaper, inFrame, framed, offset, headAt, clipHead, headBox, remembered       a picture and its line in another size
//
// Letters. What a letter shows in is what the companion shows there: the color of what it follows, else its own. Two letters with one
// color stay two as long as there's room. Which letter a square gets:
//   colored       (also a piece that was copied from somewhere else) one that has that color all the while, of several the one with
//                 the most squares, else a new one. So white next to the white of an eye stays white in a blink, and one who colors
//                 that eye larger has squares there that don't shut with it
//   picked up     the very letter of the square the color picker was on, also one that shuts with the eyes. If nothing has it any
//                 more it's a color like any other
//   as it was     its own: what has that color already and is colored in it again, and what was copied here
//   recolored     its own, which follows nothing from then on. A shared letter stays as it is, and its squares get another one:
//                 one of the source's that has the new color all the while, else a new one
//   begun with    (the companion as it stands) the source's that has that color: standingFigure
// A new letter is one that no step Undo knows has, as long as there are some.
// There can be 32 letters in a file, 64 with those of a source. When all are in use and one more is needed, two that show in one
// color become one, in the same step. First two that follow the same, or nothing: they were never to be told apart. Else the
// one with the fewest squares becomes another one, and in some skins those squares have another color then. In the companion's own
// look nothing changes, whatever its eyes do, whatever it wears and wherever it faces: a letter that shuts with the eyes, turns
// over, flickers, comes off with a hat, is drawn over one, isn't under clothes or is a little see-through only becomes one that
// does the same. A shared one never goes, but another can become it. No hat moves. There is no room when there are no such two,
// so before there are 32 colors only where some of them do something of that kind.
//
// It doesn't know when a picture shows, how long, or what it's for; which one is open and what is in the hand; whether all of them
// can be laid into the companion (engine/lay-plays.js). Known limits: what a move of the companion draws in other letters for a while
// (pose.swap: what floats in a slime's tummy) isn't known here: two that only differ in that can become one. And a kept picture
// that is opened again knows a color that was changed by where most of its squares are: where most of them were moved besides, its
// hats can count as set by hand, and stay where they are when a head is moved.
import { limbColors } from '../../engine/arms.js';
import { mainOf } from '../../engine/at-rest.js';
import { headIn, headOn } from '../../engine/beginnings.js';
import { PAINT_LETTERS, drawnAs } from '../../engine/design-check.js';
import { same } from '../../engine/made-source.js';
import { lookFor, skinsFor } from '../../engine/skins.js';
import { standingFigure } from '../../engine/standing.js';
import { rowsIn } from '../edges.js';
import { areaAt } from './tools.js';

const IN_FILE = 32;                                            // colors a file of their own has

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const solid = color => color.slice(0, 7).toLowerCase();
export const only = (of, keeps) => Object.fromEntries(Object.entries(of).filter(([ch]) => keeps(ch)));
export const swapped = (art, to) => art.map(row => { const next = [...row].map(ch => to[ch] ?? ch).join(''); return next === row ? row : next; });
// What `of` works out for something, once for each.
export const once = of => { const known = new WeakMap(); return one => { if (!known.has(one)) known.set(one, of(one)); return known.get(one); }; };

// ---------- a picture and its hat's line in another size ----------
// (Its middle stays in the middle, and its lowest row at the bottom.)
export const sizeOfArt = art => [art[0].length, art.length];
export const offset = ([w, h], [wide, high]) => [Math.floor(wide / 2) - Math.floor(w / 2), high - h];
export const headAt = ({ cols, top }, [dx, dy]) => ({ cols: cols.map(c => c + dx), top: top + dy });
export const headBox = ({ cols: [left, right], top }) => [left, top, right, top];
export const clipHead = ({ cols, top }, [w, h]) => ({ cols: cols.map(c => clamp(c, 0, w - 1)), top: clamp(top, 0, h - 1) });
export const remembered = one => one.cut && same(one.cut.head, one.head) ? one.cut.at : one.head;
// Its squares in a frame, its lowest row `down` rows under the frame's. null: one that is colored would be outside.
export function framed(art, [w, h], down = 0) {
  const [dc, dr] = offset(sizeOfArt(art), [w, h + down]), rows = Array.from({ length: h }, () => Array(w).fill('.'));
  for (let r = 0; r < art.length; r++) for (let c = 0; c < art[r].length; c++) {
    if (art[r][c] === '.') continue;
    if (rows[r + dr]?.[c + dc] === undefined) return null;
    rows[r + dr][c + dc] = art[r][c];
  }
  return rows.map(row => row.join(''));
}
// Only the paper is another. A hat can have both its visible line and the place it would have with more room.
export function onPaper(one, size) {
  const by = offset(sizeOfArt(one.art), size);
  return { ...one, art: rowsIn(one.art, size, by),
    ...(one.head && { head: headAt(one.head, by) }),
    ...(one.cut && { cut: { head: headAt(one.cut.head, by), at: headAt(one.cut.at, by) } }) };
}
// In a frame, with its hat, or null: it isn't whole there. A hat for which there is no room sits on the edge, and `cut` has where it
// would be: as long as nobody puts it somewhere else it's there again when there is room.
export function inFrame({ cut, ...one }, size, down = 0) {
  const art = framed(one.art, size, down);
  if (!art || !one.head) return art && { ...one, art };
  const [w, h] = size, at = headAt(remembered({ ...one, cut }), offset(sizeOfArt(one.art), [w, h + down])), head = clipHead(at, size);
  return { ...one, art, head, ...(!same(head, at) && { cut: { head, at } }) };
}

// Somebody said where its hat sits, or it's worked out (again).
export const withHead = (one, head) => ({ ...one, head, set: true, finds: false });
export const unset = ({ cut, ...one }) => ({ ...one, head: undefined, set: false, finds: true });
// The line so many squares further, or one of its ends, [-1, 0] for the left one.
export function headMoved({ cols: [a, b], top }, end, [dx, dy], [w, h]) {
  if (end) return { cols: end[0] < 0 ? [clamp(a + dx, 0, b), b] : [a, clamp(b + dx, a, w - 1)], top };
  const by = clamp(dx, -a, w - 1 - b);
  return { cols: [a + by, b + by], top: clamp(top + dy, 0, h - 1) };
}
export const withPicture = (sheet, i, one) => ({ ...sheet, pictures: sheet.pictures.map((other, n) => (n === i ? one : other)) });

export function createFigurePictures(design, { follows: given = {}, shared: others = [], later = [], source = null, played = (_, art) => ({ rows: art, by: [0, 0] }) } = {}) {
  const { body } = design, shared = new Set(others), taken = new Set([...shared, ...later]);   // taken: the letters any step has, and those that come last
  // Its own letters and limbs with their colors, and all a letter is drawn as.
  const named = { ...body.palette, ...limbColors(body) }, changes = drawnAs(body);

  // ---------- the companion as it stands ----------
  const stands = {};
  // The colors of a source, to make it of. An animation can have added a letter that always shows in the color of its eyes (see
  // Letters). What is made of it gets one letter for a color: the added one only where the companion shows that color all the while,
  // too, else the one that shuts. The other is passed over.
  function sourceColors() {
    const { colors, plays } = source, drawn = new Set(plays.flatMap(({ pictures }) => pictures.flatMap(({ art }) => [...art.join('')]))), always = new Set(Object.keys(named).filter(to => changes(to).length === 1).map(to => solid(named[to])));
    const rank = ch => { const stays = !given[ch] || changes(given[ch]).length === 1; return always.has(solid(colors[ch])) ? +stays : !stays ? 2 : drawn.has(ch) ? 0 : 1; };
    const isPassed = ch => Object.keys(colors).some(one => solid(colors[one]) === solid(colors[ch]) && rank(one) > rank(ch));
    return Object.fromEntries(Object.entries(colors).map(([ch, color]) => [ch, isPassed(ch) ? `${solid(color)}ff` : color]));
  }
  // From a view: { figure, head, alike, plain }: the figure all is made of, where its hat sits, its letters -> the first one with the
  // same color, and the figure in only those. figure null: nothing can be made of it.
  function basis(view) {
    if (!stands[view]) {
      const figure = standingFigure(design, view, source ? { colors: sourceColors(), later } : {}), first = {}, alike = Object.fromEntries(Object.entries(figure?.colors ?? {}).map(([ch, color]) => [ch, (first[solid(color)] ??= ch)]));
      stands[view] = { figure, head: figure && headOn(figure, design, view), alike, plain: figure && { ...figure, art: swapped(figure.art, alike) } };
    }
    return stands[view];
  }
  const standing = view => basis(view).figure;
  // (Of what is shared only what nobody else has said yet is new.)
  function begun(view) {
    const { colors, follows } = standing(view);
    return { colors: source ? { ...source.colors, ...only(colors, ch => !Object.hasOwn(source.colors, ch)) } : { ...colors },
      follows: { ...follows, ...(source && given) }, was: Object.fromEntries(Object.keys(colors).map(ch => [ch, ch])) };
  }
  const madeOn = (view, follows) => { const art = mainOf(design, view), its = new Set([...art.join('').replaceAll('.', ''), ...Object.values(follows)]); return { view, palette: { ...only(body.palette, ch => its.has(ch)), ...limbColors(body) }, art: [...art] }; };
  function blinks(look, view) {
    if (!standing(view)?.parts.eyes.length) return null;
    const { style, closed = {} } = body.eyes ?? {};
    if (style !== 'none') return !!look?.eyes?.length;
    return Object.keys(closed).length ? look.art.some(row => [...row].some(ch => Object.hasOwn(closed, ch))) : null;
  }

  // ---------- its letters ----------
  // What a letter follows, "" for nothing, and letter -> the color it shows in.
  const followed = ({ follows: to }, ch) => (Object.hasOwn(named, to[ch] ?? '') ? to[ch] : '');
  const shades = once(sheet => Object.fromEntries(Object.entries(sheet.colors).map(([ch, color]) => [ch, solid(named[followed(sheet, ch)] ?? color)])));
  // How many squares each letter has, in a picture and in all of them, and which there are.
  const inArt = once(art => { const count = new Map(); for (const row of art) for (const ch of row) if (ch !== '.') count.set(ch, (count.get(ch) ?? 0) + 1); return count; });
  const squaresOf = once(sheet => { const count = new Map(); for (const { art } of sheet.pictures) for (const [ch, n] of inArt(art)) count.set(ch, (count.get(ch) ?? 0) + n); return count; });
  const lettersIn = once(sheet => new Set(squaresOf(sheet).keys()));
  const colorsIn = sheet => { const shown = shades(sheet), its = lettersIn(sheet); return [...new Set(Object.keys(sheet.colors).filter(ch => its.has(ch)).map(ch => shown[ch]))]; };
  function used(sheet) {
    const stays = ch => shared.has(ch) || lettersIn(sheet).has(ch);
    return { colors: only(sheet.colors, stays), follows: only(sheet.follows, ch => stays(ch) || !Object.hasOwn(sheet.colors, ch)) };
  }
  function keeps(sheet) { for (const ch of Object.keys(sheet.colors)) taken.add(ch); }
  // Whether a letter shows in its color all the while.
  const steady = (sheet, ch) => { const to = followed(sheet, ch); return !to || changes(to).length === 1; };
  // All a letter does in the companion's own look: what it's drawn as while a number on it is turned over, a light blinks, its
  // eyes shut or look aside and another light flickers, one over the other as in artBody (rig.js), what its eyes make of it, and
  // whether it comes off with a hat. Two that do the same can't be told apart there.
  const { reads = [], blink, flicker, hat: cap, eyes: { closed, gaze } = {}, opacity, overHat, dress, level } = body, looks = [closed, gaze?.left, gaze?.right], does = {};
  const SWAPS = [[Object.fromEntries(reads.flatMap(row => [...row].map((ch, i) => [ch, row.at(-1 - i)])))], blink ? [{ [blink.letter]: blink.off }] : [], looks, flicker?.frames ?? []];
  // How one is drawn: its color, how much of what is behind it shows through, and whether it's over a hat, under clothes and going
  // round in a bowl that turns.
  const drawnSo = (one, color = named[one]) => [solid(color), color.slice(7).toLowerCase(), opacity?.[one] ?? 1, ...[overHat, dress, level?.turns].map(some => !!some?.includes(one))];
  // (One that follows nothing is drawn as one of the companion's with that color, if there is any: layPlays. Where one of those is
  // drawn in a way of its own it does only the same as others that follow nothing.)
  const doneBy = (to, color) => JSON.stringify([looks.map(swap => swap?.[to] ?? null), !!to && !!cap?.letters.includes(to),
    SWAPS.reduce((all, swaps) => all.flatMap(one => [one, ...swaps.map(swap => swap?.[one] ?? one)]), [to]).map(one => drawnSo(one, named[one] ?? color))]);
  function doing(sheet, ch) {
    const to = followed(sheet, ch), color = solid(sheet.colors[ch]);
    return (does[to || color] ??= to || Object.keys(body.palette).every(one => solid(named[one]) !== color || same(drawnSo(one), drawnSo('', color))) ? doneBy(to, color) : color);
  }
  // In how many of its skins two letters show in two colors.
  const worn = {}, inSkins = (sheet, ch) => { const to = followed(sheet, ch); return (worn[to || sheet.colors[ch]] ??= skinsFor(design).map(key => (to ? lookFor(design, key).color(`@${to}`, 0, 0, 0) : sheet.colors[ch]).toLowerCase())); };
  const apart = (sheet, [a, b]) => { const [one, other] = [a, b].map(ch => inSkins(sheet, ch)); return one.filter((color, i) => color !== other[i]).length; };

  // ---------- a letter for a color ----------
  // What the color picker took: { letter, color, to }, `to` being what that followed.
  const pickedUp = (sheet, letter) => ({ letter, color: shades(sheet)[letter], to: followed(sheet, letter) });
  const pickedIn = (sheet, color, picked) => (picked?.color === color && lettersIn(sheet).has(picked.letter) && shades(sheet)[picked.letter] === color && followed(sheet, picked.letter) === picked.to ? picked.letter : null);
  // Those that can't be given to another color, `has` being the ones in the pictures: these, and what something else has. And
  // one that isn't in use, or null.
  const MOST = source ? PAINT_LETTERS.length : IN_FILE, inUse = (sheet, has) => new Set([...has, ...[...shared].filter(ch => source || Object.hasOwn(sheet.colors, ch))]);
  function freeLetter(sheet, has) {
    const busy = inUse(sheet, has), first = fits => [...PAINT_LETTERS].find(ch => !busy.has(ch) && fits(ch));
    // (Best one no step has. Then one of a step that was undone, and only then one of those that come last.)
    return busy.size >= MOST ? null : first(ch => !taken.has(ch) && !Object.hasOwn(sheet.colors, ch)) ?? first(ch => !later.includes(ch)) ?? first(() => true);
  }
  // When all are in use: [the letter that goes, the one it becomes], or null when none can. They do the same, and one that something
  // else has never goes. Best are two that follow the same, or nothing; else the one with the fewest squares goes, and becomes the
  // one that fewest skins show in another color, of several the one with the most squares. (One that a file has and no picture goes
  // first, and becomes nothing.)
  function pairIn(sheet, has) {
    const busy = [...inUse(sheet, has)], idle = !source && busy.find(ch => !has.has(ch)), count = squaresOf(sheet), n = ch => count.get(ch) ?? 0;
    if (idle) return [idle, null];
    const pairs = busy.filter(ch => !shared.has(ch)).flatMap(ch => busy.filter(one => one !== ch && doing(sheet, one) === doing(sheet, ch)).map(one => [ch, one])), differ = ([a, b]) => followed(sheet, a) !== followed(sheet, b);
    return pairs.sort((p, q) => differ(p) - differ(q) || n(p[0]) - n(q[0]) || apart(sheet, p) - apart(sheet, q) || n(q[1]) - n(p[1]))[0] ?? null;
  }
  // The sheet with room for one more letter: { next }, or { next, goes, stays } when two had to become one for that. null: there is
  // none left. Not a square of it looks another way, and no hat moves.
  function withRoom(sheet, has = lettersIn(sheet)) {
    if (inUse(sheet, has).size < MOST) return { next: sheet };
    const [goes, stays] = pairIn(sheet, has) ?? [];
    if (!goes) return null;
    const without = of => only(of, ch => ch !== goes), pictures = sheet.pictures.map(one => ({ ...settled(sheet, one), ...(inArt(one.art).has(goes) && { art: swapped(one.art, { [goes]: stays }) }) }));
    return { next: { ...sheet, colors: without(sheet.colors), follows: without(sheet.follows), was: without(wasIn(sheet)), pictures }, goes, stays };
  }
  // The letter for a color somebody chose, one that always shows in it: { ch, next } with the sheet that has it, and goes and stays
  // as above. null when there is none left. exact: the letter it is to be if there is one, whatever that does.
  function letterFor(sheet, color, exact, has = lettersIn(sheet)) {
    const shown = shades(sheet), busy = inUse(sheet, has), count = squaresOf(sheet), n = ch => count.get(ch) ?? 0;
    const known = exact ?? Object.keys(sheet.colors).filter(ch => shown[ch] === color && steady(sheet, ch)).sort((a, b) => busy.has(b) - busy.has(a) || n(b) - n(a))[0];
    if (busy.has(known)) {
      // Once its last square is gone, a color from the standing figure can be the source's plain color again.
      if (!exact && !has.has(known) && sheet.follows[known] && !given[known] && solid(sheet.colors[known]) === color) {
        return { ch: known, next: { ...sheet, follows: only(sheet.follows, ch => ch !== known) } };
      }
      return { ch: known, next: sheet };
    }
    const room = withRoom(sheet, has);
    if (!room) return null;
    const { next, goes, stays } = room, ch = known ?? freeLetter(next, [...has].filter(one => one !== goes)), without = of => only(of, one => one !== ch);
    return { ...room, ch, ...(!known && { next: { ...next, colors: { ...next.colors, [ch]: color }, follows: without(next.follows), was: without(wasIn(next)) } }) };
  }
  const hasRoom = (sheet, color = null, picked = null) => (color === null ? withRoom(sheet) : letterFor(sheet, color, pickedIn(sheet, color, picked))) !== null;

  // ---------- squares in another color ----------
  function painted(sheet, i, squares, color, picked = null) {
    const { art } = sheet.pictures[i], shown = shades(sheet), left = new Map(squaresOf(sheet)), rows = new Map();
    // (One that has that color already keeps its letter. A letter whose last squares these are isn't in use any more.)
    for (const [c, r] of squares) {
      const ch = art[r]?.[c];
      if (ch === undefined || (shown[ch] ?? null) === color || rows.get(r)?.has(c)) continue;
      if (!rows.has(r)) rows.set(r, new Set());
      rows.get(r).add(c);
      if (ch !== '.') left.set(ch, left.get(ch) - 1);
    }
    const got = !rows.size ? null : color === null ? { ch: '.', next: sheet } : letterFor(sheet, color, pickedIn(sheet, color, picked), new Set([...left.keys()].filter(ch => left.get(ch))));
    if (!got) return null;
    const { ch, next } = got, one = next.pictures[i];
    return withPicture(next, i, repainted(next, one, one.art.map((row, r) => (rows.has(r) ? [...row].map((was, c) => (rows.get(r).has(c) ? ch : was)).join('') : row))));
  }
  function touching(sheet, i, squares) {
    const shown = shades(sheet), rows = sheet.pictures[i].art.map(row => [...row].map(ch => shown[ch] ?? ''));
    return squares.flatMap(square => areaAt(rows, square));
  }
  function recolored(sheet, from, to) {
    // (A source has one letter for a color: what is shared there and has it already takes it in, but for one that changes with the eyes.)
    const intoOf = (sheet, ch) => { const shown = shades(sheet); return Object.keys(shown).find(one => one !== ch && shown[one] === to && steady(sheet, one) && (shared.has(one) || (shared.has(ch) && lettersIn(sheet).has(one)))); };
    const itsOf = sheet => [...lettersIn(sheet)].filter(ch => shades(sheet)[ch] === from), room = itsOf(sheet).some(ch => shared.has(ch) && !intoOf(sheet, ch)) ? withRoom(sheet) : { next: sheet };
    if (!room) return null;
    const { next: start } = room, before = wasIn(start), swap = {};
    let next = { ...start, was: before }, last = null;
    // (Beside the old one, so the color keeps its place in the row.)
    const put = (ch, letter) => Object.fromEntries(Object.entries(next.colors).filter(([one]) => one === ch || one !== letter).flatMap(([one, color]) => (one !== ch ? [[one, color]] : letter === ch ? [[ch, to]] : [[ch, color], [letter, to]])));
    for (const ch of itsOf(start)) {
      const into = intoOf(start, ch);
      if (into) { swap[ch] = into; continue; }
      // (What is shared stays as it is, its squares get another one. With one letter left they share it: they are one color now.)
      const free = shared.has(ch) ? freeLetter(next, [...lettersIn(start), ...Object.values(swap)]) : ch, letter = free ?? last;
      if (letter !== ch) { swap[ch] = letter; last = letter; }
      if (free) next = { ...next, colors: put(ch, letter), follows: only(next.follows, one => one !== letter), was: { ...next.was, [letter]: before[ch] } };
    }
    return { ...next, pictures: start.pictures.map(one => ({ ...settled(start, one), art: swapped(one.art, swap) })) };
  }
  // (What was copied here keeps its letters where they are still the same. From anywhere else it's colors somebody chose.)
  function lettered(sheet, cells, copied = null) {
    const to = new Map();
    let next = sheet;
    for (const [, , color, ch] of cells) {
      if (to.has(`${color} ${ch}`)) continue;
      const isSame = copied && shades(next)[ch] === color && followed(next, ch) === followed(copied, ch), got = letterFor(next, color, isSame ? ch : null, new Set([...lettersIn(next), ...to.values()]));
      if (!got) return null;
      for (const [one, letter] of to) if (letter === got.goes) to.set(one, got.stays);
      to.set(`${color} ${ch}`, got.ch); next = got.next;
    }
    return { next, cells: cells.map(([c, r, color, ch]) => [c, r, to.get(`${color} ${ch}`)]) };
  }

  // ---------- where a hat sits ----------
  // A picture's letters as those of the figure it was made from: by what they follow, else by where they are, else by their color.
  const wasIn = once(sheet => {
    if (sheet.was) return sheet.was;
    const { figure, head } = basis(sheet.view), shown = shades(sheet), its = Object.keys(figure?.colors ?? {}), lies = {};
    // (Where they are: with the hats over each other more than half of a letter's squares lie on squares of one of the figure's.)
    if (figure) for (const { art, head: at } of sheet.pictures) if (at) art.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.' || followed(sheet, ch)) return;
      const on = figure.art[r - at.top + head.top]?.[c - at.cols[0] + head.cols[0]] ?? '.', count = (lies[ch] ??= {});
      count[on] = (count[on] ?? 0) + 1;
    }));
    const under = ch => Object.keys(lies[ch] ?? {}).find(on => on !== '.' && lies[ch][on] * 2 > squaresOf(sheet).get(ch));
    return Object.fromEntries(Object.keys(shown).flatMap(ch => { const one = its.find(f => sheet.follows[ch] && figure.follows[f] === sheet.follows[ch]) ?? under(ch) ?? its.find(f => solid(figure.colors[f]) === shown[ch]); return one ? [[ch, one]] : []; }));
  });
  const heads = new WeakMap();                                 // rows -> { view, was, head }. (Both sides can have the very same rows.)
  // (Letters with one color count as one, so nothing is found somewhere else when two have become one.)
  function headFound(sheet, art, was = wasIn(sheet)) {
    const { plain, head, alike } = basis(sheet.view);
    if (!plain) return null;
    if (heads.get(art)?.was !== was || heads.get(art).view !== sheet.view) heads.set(art, { view: sheet.view, was, head: headIn(plain, head, art.map(row => row.replace(/[^.]/g, ch => alike[was[ch]] ?? '?'))) });
    return heads.get(art).head;
  }
  const found = once(() => new WeakMap());                     // sheet -> a picture's rows -> its line
  function headOnGrid(sheet, art) {
    const known = found(sheet);
    if (known.has(art)) return known.get(art);
    const { rows, by } = played(sheet, art), head = headFound(sheet, rows), on = head && headAt(head, by);
    known.set(art, on);
    return on;
  }
  const headFor = (sheet, one) => (one.finds ? headOnGrid(sheet, one.art) : one.head) ?? undefined;
  const isSet = (sheet, one) => one.set ?? (!!one.head && !same(one.head, headOnGrid(sheet, one.art)));
  const settled = (sheet, { finds, ...one }) => ({ ...one, head: headFor(sheet, { ...one, finds }), set: isSet(sheet, one) });
  const repainted = (sheet, one, art) => (isSet(sheet, one) ? { ...one, art, set: true } : unset({ ...one, art }));

  return { standing, begun, madeOn, blinks, shades, colorsIn, pickedUp, hasRoom, used, keeps, painted, touching, recolored, lettered, headFor, isSet, settled, repainted };
}
