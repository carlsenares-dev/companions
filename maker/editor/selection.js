// What is done with the squares somebody has selected on the grid: moved, flipped, emptied, copied and put down again, each with
// all that belongs to them. Pure, like tools.js: a source in, another one out, or the very same one when nothing changed.
//
//   moved(source, view, box, by)       put down [columns, rows] further, over what is there; empty squares cover nothing
//   flipped(source, view, box, way)    way: "across" or "down"
//   emptied(source, view, box)         without its squares and what belongs to them
//   pieceOf(source, view, box)         what is copied, see below; null where nothing is
//   pieceAt(piece, place, size)        the same with its corner at a place in a drawing of that size: cut to what is on it, or null
//   placeFor(piece, size)              where it goes there: where it was copied from, or the middle when that isn't all there
//   laid(source, view, piece, place)   the drawing with it on, null when there is no room for its colors
//
// What belongs to them is what lies in the box as a whole: the frames around its eyes, arms (with their dots), legs, what dangles
// and its mouth, the line its hat sits on, and ready eyes, arms and legs. Those are no squares, so their boxes count (marks.js);
// what stands out over the drawing's edge goes by the squares at that edge. Ready legs hang under all there is, so they go along
// with the squares they hang from, and are gone only with the last ones over them.
//
//   piece: { at: [column, row] of its corner, size: [columns, rows], cells: [[column, row, "#rrggbb"], ...] counted from there,
//            things: { "#rrggbb": [letter, name] },          which thing each of its colors is: put back, it is that again (letterFor in ../source.js)
//            marks: { eyes, legs, arms, hanging, mouth, head },                  (only those there are; none, no `marks`)
//            from: { view, at, was, left } }     where it comes from: that view and place, the source, and what is left of it without
//            the piece. Only when that takes more than squares. By that, what is put back is as it was (asItWas)
//   mark:  { how: "painted" | "auto" | "added", boxes: [box] counted from there, too, ...the rest of the PART (made-source.js) }.
//            The box of a ready leg is what it hangs from: its columns, in the last row above it that has something. Ready ones
//            that name colors by their letters have those beside it: colors: { letter: "#rrggbb" }
import { alone, asideOf, paired, turnedOver } from '../arms.js';
import { boxOf, same } from '../../engine/made-source.js';
import { flip, lay, move, partColors, partIn, PARTS, setPart, thingsIn, viewOf, withLegs, withMoreLegs, withPartColors } from '../source.js';
import { endsOf, markGone, marksOf, mostOf, otherOf, READY, readyOn, readyPlaced, settled, touch, withArms } from './marks.js';
import { again, boxBetween, painted } from './tools.js';

const ALL = [...PARTS.filter(part => part !== 'arms'), 'mouth', 'head', 'arms'];   // (ready arms last: they hang on the body that all the others make)
const VIEWS = ['front', 'side'];
const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sizeOf = view => [view.art[0].length, view.art.length];

// A moved or pasted piece is itself what Undo takes back, even when it leaves the picture unchanged.
export const isMoved = one => one?.kind === 'float' && (!!one.pasted || one.by.some(v => v !== 0));
export const unchangedMove = (one, now) => isMoved(one) && one.of === now;

const middle = ([a, b]) => (a + b) / 2;
// Whether a box lies in another one, on a grid of that size. (Past an edge it goes by the squares at that edge.)
const isIn = ([a, b, c, d], [c0, r0, c1, r1], [w, h]) => clamp(a, 0, w - 1) >= c0 && clamp(b, 0, h - 1) >= r0 && clamp(c, 0, w - 1) <= c1 && clamp(d, 0, h - 1) <= r1;

// ---------- ready ones ----------
// What a ready leg hangs from: { box, from: the columns that count }. What is colored right above it, or where nothing is, all
// that is colored in that row.
function hold(art, [c0, start, c1]) {
  const row = art.slice(0, start).findLastIndex(line => /[^.]/.test(line)), colored = range(0, art[0].length - 1).filter(c => row >= 0 && art[row][c] !== '.'), over = colored.filter(c => c >= c0 && c <= c1);
  return { box: [c0, row, c1, row], from: over.length ? over : colored };
}
// The ready ones of a part that lie in a box as a whole: [{ i, id, box }], as marksOf counts them.
function readyIn(source, name, part, area) {
  const view = viewOf(source, name);
  if (view?.[part].how !== 'added') return [];
  return marksOf(source, name, part).map(({ i, id, box }) => ({ i, id, box, ...(part === 'legs' && hold(view.art, box)) }))
    .filter(({ box, from = [] }) => box[1] <= box[3] && (part !== 'legs' || from.length > 0) && isIn(box, area, sizeOf(view)) && from.every(c => c >= area[0] && c <= area[2]));
}
// Whether a leg has nothing to hang from any more without what is in a box: no square in its columns, or none at all where those are empty.
function isBare(art, [c0, , c1], [a, b, c, d]) {
  const all = art.flatMap((row, r) => [...row].flatMap((ch, col) => (ch === '.' ? [] : [[col, r]]))), over = all.filter(([col]) => col >= c0 && col <= c1);
  return (over.length ? over : all).every(([col, r]) => col >= a && col <= c && r >= b && r <= d);
}
// The ready ones that lay in a box, after what was colored in it has gone somewhere else. place: a box -> where it's to be then. What
// is said of an arm is counted from the edge of its body, so it can have gone along already: each is moved by what is
// missing, as near as it may come. across: what has another half changes places with it.
function along(was, source, name, area, place, across = false) {
  let next = source;
  for (const part of Object.keys(READY)) {
    const all = readyIn(was, name, part, area), boxes = [];
    // (Where nothing stands up any more arms stay as they are said.)
    if (!all.length || (part === 'arms' && !readyOn(next, name)?.stands)) continue;
    const turns = across && (part === 'arms' ? name === 'front' && (all.length > 1 || (!!was.front.arms.only && isAcross(was, next, all[0].box, place))) : true);
    all.forEach(({ i, box }, k) => { boxes[!turns ? i : part === 'arms' ? 1 - i : all[all.length - 1 - k].i] = place(box); });
    if (turns && part === 'arms') next = withArms(next, turnedOver(next.front.arms));
    next = readyPlaced(next, name, part, boxes);
  }
  return next;
}
// Whether one arm alone is to be on the other side of its body. (Flipped by itself it stays where it was.)
function isAcross(was, is, box, place) {
  const [before, after] = [[was, box], [is, place(box)]].map(([{ front }, [c0, , c1]]) => middle([c0, c1]) - middle(endsOf(front.art)));
  return before * after <= 0;
}

// ---------- moved, flipped, emptied ----------
export function moved(source, name, area, [dx, dy]) {
  if (!dx && !dy) return source;
  return along(source, again(source, move(source, name, area, dx, dy), name), name, area, ([a, b, c, d]) => [a + dx, b + dy, c + dx, d + dy]);
}
export function flipped(source, name, area, way = 'across') {
  const view = viewOf(source, name), box = view && boxOf(area, ...sizeOf(view)), across = way === 'across';
  if (!box) return source;
  const [c0, r0, c1, r1] = box;
  return along(source, again(source, flip(source, name, box, way), name), name, box, ([a, b, c, d]) => (across ? [c0 + c1 - c, b, c0 + c1 - a, d] : [a, r0 + r1 - d, c, r0 + r1 - b]), across);
}
export function emptied(source, name, area) {
  const view = viewOf(source, name);
  if (!view) return source;
  // (The last one first, so that the others keep their numbers.)
  const ready = Object.keys(READY).flatMap(part => readyIn(source, name, part, area).filter(({ box }) => part !== 'legs' || isBare(view.art, box, area))).reverse().reduce((next, { id }) => markGone(next, name, id, false), source);
  const [c0, r0, c1, r1] = area, bare = painted(ready, name, range(r0, r1).flatMap(r => range(c0, c1).map(c => [c, r])), null);
  // Frames go with their last square. Here also those that were waiting for one.
  return ALL.reduce((next, part) => {
    const mark = markOf(next, name, part), stays = mark && mark.how !== 'added' ? mark.boxes.flatMap((box, k) => (isIn(box, area, sizeOf(view)) ? [] : [k])) : [];
    if (!mark || mark.how === 'added' || stays.length === mark.boxes.length) return next;
    return setPart(next, name, part, part === 'mouth' || part === 'head' ? null : only(part, mark, stays));
  }, bare);
}

// ---------- a piece that is copied ----------
// All that is known of a part in a view, as a piece has it, but counted from the drawing's corner. Null when nothing is.
function markOf(source, name, part) {
  const view = viewOf(source, name);
  if (part === 'head') return view.head ? { how: 'painted', boxes: [[view.head.cols[0], view.head.top, view.head.cols[1], view.head.top]] } : null;
  const value = partIn(view, part);
  return value.how === 'none' || (value.how === 'added' && !READY[part]) ? null : value;
}
// Of a mark only some of what it has, each with what belongs to it. kept: which of its boxes.
function only(part, mark, kept) {
  const some = list => kept.map(k => list[k]), boxes = some(mark.boxes);
  if (kept.length === mark.boxes.length) return mark;
  if (mark.how !== 'added') return { ...mark, boxes, ...(mark.turn && { turn: some(mark.turn) }) };
  return part === 'eyes' ? { ...mark, boxes, at: some(mark.at) } : { ...(part === 'legs' ? withLegs(mark, kept) : alone(mark, kept[0] ? 'right' : 'left')), boxes };
}
// The opposite: what a view has of a part and some more of that, from left to right. Null when they can't be together.
const byPlace = ([a, b], [c, d]) => a - c || b - d;
function withMore(part, has, more) {
  if (part === 'arms' && has.how === 'added') return paired(has, more);
  if (part === 'legs' && has.how === 'added') return withMoreLegs(has, more);
  if (part === 'eyes' && has.how === 'added') return { ...has, at: [...has.at, ...more.at].sort(byPlace) };
  const all = [has, more].flatMap(({ boxes, turn }) => boxes.map((box, i) => ({ box, turn: turn?.[i] ?? null }))).sort((a, b) => byPlace(a.box, b.box));
  return { ...has, how: has.how === more.how ? has.how : 'painted', boxes: all.map(one => one.box), ...(all.some(one => one.turn) && { turn: all.map(one => one.turn) }) };
}
// The same mark counted from another corner, that many squares further to the left and up.
function counted({ boxes, ...mark }, [dx, dy]) {
  const point = (p, n = 1) => p && [p[0] + n * dx, p[1] + n * dy];
  return { ...mark, boxes: boxes.map(([a, b, c, d]) => [a + dx, b + dy, c + dx, d + dy]), ...(mark.turn && { turn: mark.turn.map(p => point(p, 2)) }),
    ...(Array.isArray(mark.at) && { at: mark.at.map(p => point(p)) }), ...(mark.cols && { cols: mark.cols.map(c => c + dx) }) };
}
// What lies in a box as a whole, counted from its corner: { marks }, or {} when there is nothing.
function marksIn(source, name, area) {
  const view = viewOf(source, name), marks = {};
  for (const part of ALL) {
    let mark = markOf(source, name, part), kept = [];
    if (mark?.how === 'added') {
      const all = marksOf(source, name, part), lies = readyIn(source, name, part, area), seen = name === 'side' && part === 'arms' ? alone(mark, mark.only ?? 'left') : mark;   // (from the side one arm is seen)
      mark = { ...seen, boxes: all.map(({ i, box }) => lies.find(one => one.i === i)?.box ?? box) }; kept = all.flatMap(({ i }, k) => (lies.some(one => one.i === i) ? [k] : []));
    } else if (mark) kept = mark.boxes.flatMap((box, k) => (isIn(box, area, sizeOf(view)) ? [k] : []));
    if (!kept.length) continue;
    const got = counted(only(part, mark, kept), [-area[0], -area[1]]), colors = got.how === 'added' ? partColors(source, got) : {};
    marks[part] = Object.keys(colors).length ? { ...got, colors } : got;
  }
  return Object.keys(marks).length ? { marks } : {};
}
export function pieceOf(source, name, area) {
  const art = viewOf(source, name)?.art, box = art && boxOf(area, art[0].length, art.length);
  if (!box) return null;
  const [c0, r0, c1, r1] = box, cells = range(r0, r1).flatMap(r => range(c0, c1).filter(c => art[r][c] !== '.').map(c => [c - c0, r - r0, source.colors[art[r][c]].toLowerCase()])), marks = marksIn(source, name, box);
  if (!cells.length && !marks.marks) return null;
  const things = thingsIn(source, { art: art.slice(r0, r1 + 1).map(row => row.slice(c0, c1 + 1)), ...marks }), left = settled(emptied(source, name, box)), isMore = VIEWS.some(one => viewOf(source, one) && ALL.some(part => !same(viewOf(source, one)[part], viewOf(left, one)[part])));
  return { at: [c0, r0], size: [c1 - c0 + 1, r1 - r0 + 1], cells, things, ...marks, ...(isMore && { from: { view: name, at: [c0, r0], was: source, left } }) };
}
export function pieceAt({ size: [w, h], cells, things, marks = {}, from }, [c0, r0], size) {
  const box = boxBetween([c0, r0], [c0 + w - 1, r0 + h - 1], size);
  if (!box) return null;
  const by = [c0 - box[0], r0 - box[1]], [wide, high] = [box[2] - box[0] + 1, box[3] - box[1] + 1], seen = [-by[0], -by[1], wide - 1 - by[0], high - 1 - by[1]];
  const left = cells.map(([c, r, color]) => [c + by[0], r + by[1], color]).filter(([c, r]) => c >= 0 && r >= 0 && c < wide && r < high);
  const stays = Object.entries(marks).flatMap(([part, mark]) => { const kept = mark.boxes.flatMap((one, k) => (isIn(one, seen, [w, h]) ? [k] : [])); return kept.length ? [[part, counted(only(part, mark, kept), by)]] : []; });
  return left.length || stays.length ? { at: box.slice(0, 2), size: [wide, high], cells: left, things, ...(stays.length && { marks: Object.fromEntries(stays) }), ...(from && { from: same([c0, r0], from.at) ? from : { ...from, at: null } }) } : null;
}
export const placeFor = ({ at, size }, room) => (at.every((v, i) => v + size[i] <= room[i]) ? at : at.map((_, i) => Math.floor((room[i] - size[i]) / 2)));

// ---------- put down again ----------
// Its squares, and what belongs to them: a part this view has none of, or some of a part beside the others of it that are still
// there. (One that has its own eyes keeps them: a copied eye makes no third one.) They take the place of what is found there by itself
// in the same step.
export function laid(source, name, { size, cells, things, marks = {}, from }, place) {
  const squares = lay(source, name, { cells, things }, place), had = viewOf(source, name);
  if (!squares || !had) return squares;
  const next = ALL.filter(part => marks[part]).reduce((next, part) => put(next, had, name, part, marks[part], place, size, from, things), again(source, squares, name));
  return from ? asItWas(source, next, name, place, from) : next;
}
// What was taken out and is put back. In the same place, and with the squares there were around it, each part of this view that is just as
// it was left is as it was before. In the side that is what went from it with the front's, wherever in front the piece is put down.
const picture = (source, name) => viewOf(source, name).art.map(row => [...row].map(ch => source.colors[ch]?.toLowerCase()));   // (the same color can have two letters)
function asItWas(source, next, name, place, { view, at, was, left }) {
  if (view !== name || source.kind !== was.kind) return next;
  return VIEWS.filter(one => one !== name || same(place, at)).reduce((next, one) => {
    const [now, then, bare, is] = [source, was, left, next].map(of => viewOf(of, one));
    if (!now || !then || !same(picture(next, one), picture(was, one))) return next;
    const bring = (of, part) => { const its = then[part] ?? null, got = withPartColors(of, its, partColors(was, its), thingsIn(was, its)); return got ? setPart(got.source, one, part, got.part) : of; };
    const isBack = part => same(now[part], bare[part]) || (one !== name && then[part]?.how === 'added' && source.front[part]?.how !== 'added'), goes = part => one === name || (READY[part] && !same(source.front[part], next.front[part]));
    return ALL.filter(part => !same(is[part], then[part]) && isBack(part) && goes(part)).reduce(bring, next);
  }, next);
}
// Whether a view has none of a part. (A mouth somebody said isn't there is something that was said.)
function isFree(view, part) {
  if (part === 'head') return !view.head;
  const { how, boxes } = partIn(view, part);
  return how === 'none' ? part !== 'mouth' : how === 'auto' && !boxes.length;
}
// Whether that can be beside what the other view has: ready ones and colored ones are never mixed (marks.js), and nothing there is
// to go for this.
const styleOf = (part, { style }) => style ?? (part === 'eyes' ? 'pupil' : 'thin');
function goesWith(source, name, part, mark) {
  const other = READY[part] && viewOf(source, otherOf(name))?.[part], ready = mark.how === 'added';
  if (!other) return true;
  if (other.how === 'added') return name === 'side' && ready && styleOf(part, other) === styleOf(part, mark);
  return !ready || (name === 'front' && !other.boxes?.length);
}
// Whether it can be beside those of its kind that this view has: frames, or ready ones of one style and size (arms: the other one of
// two). Not on one of them, and never more than most.
function goesBeside(source, name, part, mark, boxes, most) {
  if (!READY[part]) return false;
  const has = viewOf(source, name)[part], ready = mark.how === 'added', hangs = ready && part === 'legs', there = marksOf(source, name, part).flatMap(({ box }) => (box ? [box] : []));
  const [old, more] = [there, boxes].map(all => all.map(([a, b, c, d]) => (hangs ? [a, 0, c, 0] : [a, b, c, d]))), sizeOfOne = ([[a, b, c, d]]) => [c - a, d - b];
  if (ready !== (has.how === 'added') || old.length + more.length > Math.min(most, mostOf(name, part)) || old.some(one => more.some(other => touch(one, other)))) return false;
  if (!ready) return true;
  if (styleOf(part, has) !== styleOf(part, mark)) return false;
  return part === 'arms' ? !!has.only && !!mark.only && has.only !== mark.only && !has.art === !mark.art : same(sizeOfOne(old), sizeOfOne(more)) && (has.length ?? 1) === (mark.length ?? 1);
}
// One part of a piece in a view, its corner at a place: all of it or nothing. Not when it's more than there can be, sticks out over
// the edge, is nothing this kind of body has, or when nothing stands up that ready arms could hang on. had: this view before its squares came.
function put(source, had, name, part, mark, [c0, r0], size, from, things) {
  const view = viewOf(source, name), [w, h] = sizeOf(view), kind = { legs: 'legs', hanging: 'floats' }[part] ?? source.kind;
  // (From the side one arm is seen, the left one of two.)
  const near = part === 'arms' && name === 'side' && mark.boxes.length > 1 ? only(part, mark, [mark.how !== 'added' && middle([mark.boxes[1][0], mark.boxes[1][2]]) < middle([mark.boxes[0][0], mark.boxes[0][2]]) ? 1 : 0]) : mark;
  if (source.kind !== kind || near.boxes.length > mostOf(name, part) || !near.boxes.every(box => isIn(box, [-c0, -r0, w - 1 - c0, h - 1 - r0], size))) return source;
  const { boxes, colors = {}, ...value } = counted(near, [c0, r0]), has = isFree(had, part) ? null : partIn(view, part);
  // (As many as there were where it comes from, or two.)
  const most = Math.max(2, from ? marksOf(from.was, from.view, part).filter(one => one.box).length : 0);
  if (has ? !goesBeside(source, name, part, value, boxes, most) : !goesWith(source, name, part, value)) return source;
  if (part === 'head') { const [[a, top, b]] = boxes; return setPart(source, name, part, { cols: [a, b], top }); }
  if (value.how !== 'added') {
    // (Those that were found by themselves and are found again, maybe with others, need nobody to say it.)
    const isFound = !has && value.how === 'auto' && boxes.every(box => partIn(view, part).boxes?.some(one => same(one, box)));
    return isFound ? source : setPart(source, name, part, has ? withMore(part, has, { ...value, boxes }) : { ...value, boxes });
  }
  // A side has the ready ones of the front. (Those that come from a side keep the size and color they had there.)
  const theirs = name === 'side' && !has && (part === 'arms' || from?.view !== 'side') ? source.front[part] : null, row = ([, r]) => clamp(r, 0, h - 1), places = part === 'eyes' ? { at: value.at } : { cols: value.cols };
  const own = part === 'arms' ? (theirs ? asideOf(theirs, { row: row(boxes[0]) }) : { ...value, row: row(boxes[0]), ...(value.right && { right: { ...value.right, row: row(boxes[1]) } }) })
    : has ? { ...places, ...(value.art && { art: value.art }), ...(value.sideArt && { sideArt: value.sideArt }) } : { ...(theirs ?? value), ...places };
  const got = theirs ? { source, part: own } : withPartColors(source, own, colors, things), all = got && (has ? withMore(part, has, got.part) : got.part);
  if (!all) return source;
  // (The row a side says is that of the first one in front, which can be another one now: as markGone has it.)
  const { row: low = 0, at: far } = viewOf(source, 'side')?.arms ?? {}, next = has && part === 'arms' ? withArms(got.source, all, { row: Math.max(0, low + all.row - has.row), ...(far !== undefined && { at: far }) }) : setPart(got.source, name, part, all), is = viewOf(next, name)[part];
  if (is.how !== 'added' || (part === 'arms' ? !readyOn(next, name)?.stands || !is.only !== !all.only : (is.at ?? is.cols).length !== (all.at ?? all.cols).length)) return source;
  return part === 'arms' ? readyPlaced(next, name, part, name === 'front' && value.only === 'right' ? [null, ...boxes] : boxes) : next;
}
