// What somebody says about a drawing by pointing at it: where its eyes, mouth, arms, legs and what dangles are, ready ones that
// lie over it, the dot an arm turns at, and where its hat sits. All of these can be taken hold of, moved and made
// larger or smaller in the same way. Pure, like tools.js: a source in, another one out, or the very same one when
// nothing changed.
//
//   marksOf(source, view, part)   what there is to take hold of: [{ id, part, i, box, how, sizes, goes }]
//     part    "eyes", "mouth", "arms", "legs", "hanging" (with the dots of its arms), or "head" (the line its hat sits on)
//     id      "eyes:0", "turn:1" (an arm's dot), "head". Ready arms in front: "arms:0" is the left one, "arms:1" the right one
//     box     [first column, first row, last column, last row]; a dot has `at` instead, [x, y] in half squares
//     how     "auto", "painted", "added" (as in the source), "turn" or "head"
//     sizes   whether it can be larger or smaller: [across, down]     goes: whether it can be taken away
//   markMoved(source, view, id, by, mirror)         moved by [columns, rows], a dot by half squares
//   markSized(source, view, id, way, by, mirror)    way: the sides that move, [-1 left | 0 | 1 right, -1 top | 0 | 1 bottom]
//   markGone(source, view, id, mirror)              without it; the hat sits where it looks right again
//   readyPlaced(source, view, part, boxes)          ready ones each where its box is then, or as near to that as markMoved lets it
//                                                   come. boxes: by their i, nothing for one that stays as it is
//   framed(source, view, part, box, mirror)         one more, over colored squares (of its mouth: that one and no other)
//   added(source, view, part, kind)                 ready ones: a kind of READY, in its main color (wide arms a shade darker, where
//                                                   they lie against that)
//   tinted(source, view, part, color, i)            ready ones in another color; i: only that arm
//   mouthFor(source, view, kind)                    where a ready mouth goes, a kind of MOUTHS, and its color: { box, color }
//   eyeTaken(source, view, eye)                     what eyeAt (../guess.js) found under a click
//   without(source, view, part), lookedFor(source, view, part)      none, and found by itself again
//   unmixed(source)                                 without what may not be beside each other, see below
//   mouthAgain(source)                              its mouth found by itself, in both views, where a person hasn't said anything
//   settled(source)                                 both of these: what every step ends with
// mirror: its other half goes along, by as much as it goes itself. Of two arms that's the other one, whatever each looks like; of
// eyes and legs the one that lies as far on the other side, or nearest to that. Nothing gets a new place because mirror is
// switched. Without mirror each is changed alone. Ready eyes and ready legs have one size and color for all of them, ready arms
// one kind for both. In the side view one arm is seen (the left one, or the one there is); mirror then says whether the other one
// gets the same size.
//
// Ready ones and colored ones are never mixed: a kind that is ready in one view is in the other one too, or isn't there at
// all (../README.md, "Known limits of that mix"). So adding some takes the marks off the colored ones in both views, and
// marking colored ones takes the ready ones out of both. What was colored stays colored. Those see to it themselves, because what
// is done says which of them go; unmixed sees to it after everything else (work.js keeps no step without it).
//
// Ready ones can have another size or color in each view (those of a copied companion have). What is done to them in one view is
// done in the other one, too, but nothing else changes there: see handedOn.
import { armsIn, foundAgain, hangingIn, legsIn, mouthIn, runs } from '../guess.js';
import { eachArm } from '../../engine/arms.js';
import { same } from '../../engine/made-source.js';
import { apart as unlike, fromLab, toLab } from '../../engine/color.js';
import { alone, apart, asideOf, inCommon, together } from '../arms.js';
import { addedIn, build, turnOf } from '../plans/free.js';
import { LARGEST, MOST, partIn, PARTS, resize, setPart, viewOf, withLegs } from '../source.js';
import { isBlank, isInside, squaresIn } from './tools.js';

export { isBlank };

// The ready ones there are, the first is what somebody most likely wants.
export const READY = {
  eyes: { round: { style: 'pupil' }, bead: { style: 'bead' }, dot: { style: 'notch' }, bar: { style: 'block' } },
  legs: { thin2: { n: 2 }, thin4: { n: 4 }, block2: { n: 2, style: 'block' }, block4: { n: 4, style: 'block' } },
  arms: { thin: {}, block: { style: 'block' } },
};
// The ready mouths, and how many rows high each is. They're no part that lies over the drawing: they are colored on it and
// framed, so somebody can go on coloring them.
export const MOUTHS = { line: 1, open: 2 };
const PLACE = { eyes: ['at'], legs: ['cols'], arms: ['row', 'at'] };   // of a ready one: never the same in both views
const INSET = 8, WIDEST = { legs: 8, arms: 6 }, LONGEST = 16;  // as many squares as the engine takes
const NONE = { how: 'none' }, FOUND = { how: 'auto', boxes: [] };
const DARK = '#1b2a40', PALE = '#ffffff';

const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
const clamp = (v, lo, hi) => Math.min(Math.max(lo, hi), Math.max(lo, v));
const sizeOf = view => [view.art[0].length, view.art.length];
export const otherOf = name => (name === 'front' ? 'side' : 'front');
const equal = (a, b) => a.every((v, i) => v === b[i]);
const mirrored = ([c0, r0, c1, r1], w) => [w - 1 - c1, r0, w - 1 - c0, r1];
export const partOf = id => (id === 'head' ? 'head' : id.startsWith('turn') ? 'arms' : id.split(':')[0]);
export const mostOf = (view, part) => (part === 'arms' && view === 'side' ? 1 : MOST[part]);   // (from the side one arm is seen)

// What the build step makes of a drawing, worked out once.
const results = new WeakMap();
const resultOf = source => { if (!results.has(source)) results.set(source, build(source)); return results.get(source); };
// The ready ones of a view as they look, { squares, boxes } (../plans/free.js); null when it has none.
const overs = new WeakMap();
export function readyOn(source, name) {
  const view = viewOf(source, name);
  if (!view || !Object.keys(READY).some(part => view[part].how === 'added')) return null;
  if (!overs.has(source)) overs.set(source, {});
  return (overs.get(source)[name] ??= addedIn(source, name, view.arms.how === 'added' ? standing(source, name) : null));
}
// (As long as nothing is colored in a side of its own nothing can be built. The front's arms hang where they do without it.)
function standing(source, name) {
  const got = resultOf(source);
  return got.design || name === 'side' || !viewOf(source, 'side') ? got : build({ ...source, side: { from: 'front' } });
}
// Where its hat sits: where a person said, or where it looks right. Null when nothing stands up yet.
export const headAt = (source, name) => viewOf(source, name)?.head ?? resultOf(source).parts?.[name]?.head ?? null;

// Whether an arm is one on the left.
function isLeft(view, i) {
  const { boxes } = view.arms, middle = ([c0, , c1]) => (c0 + c1) / 2;
  if (boxes.length > 1) return middle(boxes[i]) <= middle(boxes[1 - i]);
  const cs = view.art.flatMap(row => { const all = runs(row); return all.length ? [all[0][0], all.at(-1)[1]] : []; });
  return cs.length > 0 && middle(boxes[i]) <= (Math.min(...cs) + Math.max(...cs)) / 2;
}
const turnAt = (view, i, name) => view.arms.turn?.[i] ?? turnOf(tight(view.art, view.arms.boxes[i]), name === 'front' && isLeft(view, i));
// The part of a box that has something in it, or all of it when there is nothing.
function tight(art, [c0, r0, c1, r1]) {
  const cs = [], rs = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (art[r][c] !== '.') { cs.push(c); rs.push(r); }
  return cs.length ? [Math.min(...cs), Math.min(...rs), Math.max(...cs), Math.max(...rs)] : [c0, r0, c1, r1];
}

export function marksOf(source, name, part) {
  const view = viewOf(source, name);
  if (!view) return [];
  if (part === 'head') { const head = headAt(source, name); return head ? [{ id: 'head', part, i: 0, box: [head.cols[0], head.top, head.cols[1], head.top], how: 'head', sizes: [true, false], goes: !!view.head }] : []; }
  const { how, boxes, style } = partIn(view, part);
  if (how === 'added') {
    if (!READY[part]) return [];                               // (what dangles can only be framed, not added)
    const block = style === 'block', sizes = { eyes: [block || style === 'bead', style === 'bead'], legs: [block, true], arms: [block, block] }[part];
    const first = part === 'arms' && name === 'front' && view.arms.only === 'right' ? 1 : 0;
    return (readyOn(source, name).boxes[part] ?? []).map((box, k) => ({ id: `${part}:${k + first}`, part, i: k + first, box, how, sizes, goes: true }));
  }
  if (how === 'none') return [];
  return [...boxes.map((box, i) => ({ id: `${part}:${i}`, part, i, box, how, sizes: [true, true], goes: true, blank: isBlank(view.art, box) })),
    ...(part === 'arms' ? boxes.slice(0, mostOf(name, part)).map((_, i) => ({ id: `turn:${i}`, part, i, at: turnAt(view, i, name), how: 'turn', sizes: [false, false], goes: !!view.arms.turn?.[i] })) : [])];
}

// ---------- moving and sizing ----------
export const markMoved = (source, name, id, by, mirror) => (by[0] || by[1] ? changed(source, name, id, null, by, mirror) : source);
export const markSized = (source, name, id, way, by, mirror) => changed(source, name, id, way, by, mirror);
// (Each is moved in the drawing as it is, and then all of them put together: so it's built once, however many there are. Only from
// the side an arm goes to its row first: its place counts from the middle of that.)
export function readyPlaced(source, name, part, boxes) {
  if (part === 'arms' && name === 'side') {
    const go = (from, by) => { const [mark] = marksOf(from, name, part), to = mark && boxes[mark.i]; return to ? markMoved(from, name, mark.id, by(to, mark.box), false) : from; };
    return go(go(source, (to, box) => [0, to[1] - box[1]]), (to, box) => [to[0] - box[0], 0]);
  }
  const value = viewOf(source, name)[part], moved = new Map();
  for (const { id, i, box } of marksOf(source, name, part)) {
    const by = boxes[i] ? [boxes[i][0] - box[0], part === 'legs' ? 0 : boxes[i][1] - box[1]] : [0, 0];
    if (by[0] || by[1]) moved.set(i, markMoved(source, name, id, by, false));
  }
  if (moved.size < 2) return [...moved.values()][0] ?? source;
  if (part === 'arms') { const [left, right] = [0, 1].map(i => apart(moved.get(i).front.arms)); return withArms(source, together(value, left.left, right.right)); }
  const [key] = PLACE[part];
  return withReady(source, name, part, { ...value, [key]: value[key].map((place, i) => (moved.has(i) ? viewOf(moved.get(i), name)[part][key][i] : place)) });
}

// A box with some of its sides moved, or all of it. It stays on the drawing, at least `least` and at most `most` squares large.
function boxAfter([c0, r0, c1, r1], way, [dx, dy], [w, h], [lw, lh] = [1, 1], [mw, mh] = [w, h]) {
  if (!way) { const x = clamp(dx, -c0, w - 1 - c1), y = clamp(dy, -r0, h - 1 - r1); return [c0 + x, r0 + y, c1 + x, r1 + y]; }
  return [way[0] < 0 ? clamp(c0 + dx, Math.max(0, c1 + 1 - mw), c1 + 1 - lw) : c0, way[1] < 0 ? clamp(r0 + dy, Math.max(0, r1 + 1 - mh), r1 + 1 - lh) : r0,
    way[0] > 0 ? clamp(c1 + dx, c0 + lw - 1, Math.min(w, c0 + mw) - 1) : c1, way[1] > 0 ? clamp(r1 + dy, r0 + lh - 1, Math.min(h, r0 + mh) - 1) : r1];
}
function changed(source, name, id, way, by, mirror) {
  const view = viewOf(source, name), mark = view && marksOf(source, name, partOf(id)).find(one => one.id === id);
  if (!mark) return source;
  const { part, i, how } = mark, size = sizeOf(view), [w] = size;
  if (how === 'head') { const box = boxAfter(mark.box, way && [way[0], 0], by, size); return setPart(source, name, 'head', { cols: [box[0], box[2]], top: box[1] }); }
  if (how === 'turn') {
    // (It stays on its arm.)
    const { boxes, turn } = view.arms, j = twinOf(boxes, i, w, mirror, part), put = (k, [x, y], dx) => { const [c0, r0, c1, r1] = boxes[k]; return [clamp(x + dx, 2 * c0, 2 * (c1 + 1)), clamp(y + by[1], 2 * r0, 2 * (r1 + 1))]; }, at = put(i, mark.at, by[0]);
    return equal(at, mark.at) ? source : setPart(source, name, 'arms', { ...view.arms, how: 'painted', turn: boxes.map((_, k) => (k === i ? at : k === j ? put(k, turnAt(view, k, name), -by[0]) : turn?.[k] ?? null)) });
  }
  if (how === 'added') return part === 'arms' ? armsChanged(source, name, mark, way, by, mirror) : readyChanged(source, name, mark, way, by, mirror);
  const value = partIn(view, part), { boxes, turn } = value, j = twinOf(boxes, i, w, mirror, part), next = boxes.map((box, k) => (k === i ? boxAfter(box, way, by, size) : k === j ? boxAfter(box, ...turned(way, by), size) : box));
  if (next.every((box, k) => equal(box, boxes[k]))) return source;
  return setPart(source, name, part, { ...value, how: 'painted', boxes: next, ...(turn && { turn: turn.map((p, k) => p && (way ? p : p.map((v, x) => v + 2 * (next[k][x] - boxes[k][x])))) }) });
}
// The same as it's done on the other half.
const turned = (way, [dx, dy]) => [way && [-way[0], way[1]], [-dx, dy]];
// Which one is its other half, or -1: see above, "mirror".
function twinOf(boxes, i, w, mirror, part) {
  if (!mirror) return -1;
  if (part === 'arms') return boxes.length === 2 ? 1 - i : -1;
  const half = ([c0, , c1]) => Math.sign(c0 + c1 - (w - 1)), off = (a, b) => mirrored(a, w).reduce((sum, v, k) => sum + Math.abs(v - b[k]), 0);
  const nearest = a => boxes.reduce((best, box, k) => (half(box) * half(boxes[a]) < 0 && (best < 0 || off(boxes[a], box) < off(boxes[a], boxes[best])) ? k : best), -1);
  const j = nearest(i);
  return j >= 0 && nearest(j) === i ? j : -1;
}

// Of its size only what is another now.
const sizeAfter = (box, next, wide, high) => Object.fromEntries([wide, high].flatMap((key, k) => { const [was, is] = [box, next].map(one => one[k + 2] - one[k] + 1); return was === is ? [] : [[key, is]]; }));
function readyChanged(source, name, { part, i, box }, way, by, mirror) {
  const view = viewOf(source, name), value = view[part], all = readyOn(source, name).boxes[part], size = sizeOf(view), [w, h] = size, block = value.style === 'block';
  if (part === 'eyes') {
    const bead = value.style === 'bead', sized = (one, way, by) => boxAfter(one, way && [block || bead ? way[0] : 0, bead ? way[1] : 0], by, size, block ? [2, 1] : bead ? [1, 2] : undefined, block ? [6, 1] : [4, 6]), next = sized(box, way, by);
    if (equal(next, box)) return source;
    // (Its place isn't the corner of its box where it glows: that is a row higher.)
    const j = twinOf(all, i, w, mirror, part), to = (place, k, is) => place.map((v, x) => v + is[x] - all[k][x]), at = value.at.map((place, k) => (k === i ? to(place, k, next) : k === j ? to(place, k, sized(all[k], ...turned(way, by))) : place));
    return withReady(source, name, part, { ...value, at, ...sizeAfter(box, next, 'w', 'h') });
  }
  if (part === 'legs') {
    // (They begin right under it: only how long they are can be said, and where they are across.)
    const sized = (one, way, by) => boxAfter(one, way && [block ? way[0] : 0, way[1] > 0 ? 1 : 0], way ? by : [by[0], 0], [w, Math.max(h, one[1] + 1)], undefined, [WIDEST.legs, LONGEST]), next = sized(box, way, by);
    if (equal(next, box)) return source;
    const j = twinOf(all, i, w, mirror, part);
    return withReady(source, name, part, { ...value, cols: value.cols.map((c, k) => (k === i ? next[0] : k === j ? sized(all[k], ...turned(way, by))[0] : c)), ...sizeAfter(box, next, 'width', 'length') });
  }
  return source;
}
// Ready arms: each has its own place in front, its own size and color, and the side view has the same ones in a place of its own.
function armsChanged(source, name, { i }, way, by, mirror) {
  const own = viewOf(source, name).arms, arms = readyArms(source, name), block = arms.style === 'block', aside = name === 'side', { left, right } = apart(arms);
  if (way && !block) return source;
  // (It begins on a row of the body: no further out than that.)
  const [first, last] = readyOn(source, name).stands;
  // One of them, whose outer edge is on the right (out 1) or on the left (-1), after that; what it is from the side is said by `out` 1.
  const after = (arm, out, way, by) => {
    const { at = 0, width, length } = arm, row = clamp(arm.row, first, last);
    if (!way) return { ...arm, row: clamp(row + by[1], first, last), ...((block || !aside) && { at: clamp(at + (aside ? by[0] : -out * by[0]), -INSET, INSET) }) };
    const wide = way[0] ? clamp(width + way[0] * by[0], 1, WIDEST.arms) : width, more = wide - width;
    const long = way[1] ? clamp(length + way[1] * by[1], way[1] < 0 ? Math.max(1, length + row - last) : 1, Math.min(LONGEST, way[1] < 0 ? length + row - first : LONGEST)) : length;
    // (An arm's place is its inner edge; from the side its left one.)
    const inner = aside ? (way[0] < 0 ? -more : 0) : way[0] === out ? 0 : more;
    return { ...arm, width: wide, length: long, row: way[1] < 0 ? row - (long - length) : row, at: clamp(at + inner, -INSET, INSET) };
  };
  const isLeft = aside ? !!left : i === 0, seen = isLeft ? left : right, other = mirror ? (isLeft ? right : left) : null;
  if (aside) {
    // (Its place is this view's, its size that of the arm.)
    const { row, at, ...size } = after({ ...seen, row: own.row, at: own.at }, 1, way, by), resized = arm => arm && { ...arm, width: size.width, length: size.length };
    const { width, length } = other ? after({ ...other, row: own.row, at: own.at }, 1, way, by) : {}, theirs = other && { ...other, width, length };
    return withArms(source, way ? (isLeft ? together(arms, resized(left), theirs ?? right) : together(arms, null, resized(right))) : arms, { row, ...((at || own.at !== undefined) && { at }) });
  }
  const out = isLeft ? -1 : 1, next = after(seen, out, way, by), theirs = other ? after(other, -out, ...turned(way, by)) : isLeft ? right : left;
  return withArms(source, isLeft ? together(arms, next, theirs) : together(arms, theirs, next));
}
// The ready arms a view has, with their places in front if there are any.
const readyArms = (source, name) => (source.front.arms.how === 'added' ? source.front.arms : viewOf(source, name).arms);
// What was done to a ready one just now (was, is), done to the one of the other view as well: what is another now is so there, too, also
// what is gone. All the rest stays as it is there, and so does its place.
function handedOn(theirs, was, is, place) {
  const next = { ...theirs };
  for (const key of Object.keys({ ...was, ...is })) if (!place.includes(key) && !same(was[key], is[key])) { if (is[key] === undefined) delete next[key]; else next[key] = is[key]; }
  return next;
}
// Arms each by itself: one that is gone goes there, too, and one that is new comes.
function armsHandedOn(theirs, was, is) {
  const [had, has, own] = [was, is, theirs].map(apart), [a, b, c] = [was, is, theirs].map(inCommon), common = handedOn(c, a, b, []);
  const [left, right] = ['left', 'right'].map(one => (has[one] && (own[one] || !had[one]) ? handedOn(own[one] ?? has[one], had[one] ?? has[one], has[one], PLACE.arms) : null));
  return same([common, left, right], [c, own.left, own.right]) ? theirs : together(common, left, right, { alike: !is.right || !(theirs.right || was.only) });
}
// Other arms in front, and the same done to those of the side. place: where that has them now. (As a whole or not at all: too far out
// one would be left out.)
export function withArms(source, arms, place) {
  const { arms: was } = source.front, theirs = viewOf(source, 'side')?.arms, all = [];
  if (was.how === 'added') all.push(['front', arms]);
  if (theirs?.how === 'added') { const own = was.how === 'added' ? armsHandedOn(theirs, was, arms) : arms, { row, at } = theirs; all.push(['side', own === theirs && !place ? own : asideOf(own, place ?? { row, ...(at !== undefined && { at }) })]); }
  const next = all.reduce((of, [name, value]) => setPart(of, name, 'arms', value), source);
  return all.some(([name, value]) => { const got = viewOf(next, name).arms; return got.how === 'added' && !got.right !== !value.right; }) ? source : next;
}
// A ready one in a view, and in the other one what is another now but for its place.
function withReady(source, name, part, value) {
  const next = setPart(source, name, part, value), [was, is] = [source, next].map(of => viewOf(of, name)[part]), theirs = viewOf(next, otherOf(name))?.[part];
  return theirs?.how === 'added' ? setPart(next, otherOf(name), part, handedOn(theirs, was, is, PLACE[part])) : next;
}

// ---------- one less, one more ----------
export function markGone(source, name, id, mirror) {
  const view = viewOf(source, name), mark = view && marksOf(source, name, partOf(id)).find(one => one.id === id);
  if (!mark?.goes) return source;
  const { part, i, how } = mark, [w] = sizeOf(view), value = partIn(view, part);
  if (how === 'head') return setPart(source, name, 'head', null);
  if (how === 'turn') return withTurns(source, name, value.turn.map((p, k) => (k === i || k === twinOf(value.boxes, i, w, mirror, part) ? null : p)));
  if (how === 'added' && part === 'arms') {
    if (mirror || name === 'side' || value.only) return without(source, name, part);
    // (The one that stays is as much higher or lower from the side as it is in front.)
    const next = alone(value, i ? 'left' : 'right'), { row, at } = viewOf(source, 'side')?.arms ?? {};
    return withArms(source, next, { row: Math.max(0, row + next.row - value.row), ...(at !== undefined && { at }) });
  }
  const all = how === 'added' ? readyOn(source, name).boxes[part] : value.boxes, j = twinOf(all, i, w, mirror, part), stays = (_, k) => k !== i && k !== j;
  if (!all.some(stays)) return without(source, name, part);
  if (how === 'added') return setPart(source, name, part, part === 'legs' ? withLegs(value, value.cols.flatMap((c, k) => (stays(c, k) ? [k] : []))) : { ...value, at: value.at.filter(stays) });
  return setPart(source, name, part, { ...value, how: 'painted', boxes: value.boxes.filter(stays), ...(value.turn && { turn: value.turn.filter(stays) }) });
}
function withTurns(source, name, turn) {
  const { turn: _, ...arms } = viewOf(source, name).arms;
  return setPart(source, name, 'arms', turn.some(Boolean) ? { ...arms, turn } : arms);
}
// It takes the place of those it lies on. Null when there are as many as there can be.
export function framed(source, name, part, box, mirror) {
  if (part === 'mouth') return setPart(source, name, part, box);   // (there is one)
  const view = viewOf(source, name), [w] = sizeOf(view), value = view[part], own = value.how === 'auto' || value.how === 'painted' ? value : { boxes: [] };
  const twin = mirrored(box, w), pair = mirror && !equal(twin, box) && (twin[0] > box[2] || twin[2] < box[0]) ? [box, twin] : [box];
  if (own.how === 'painted' && pair.every(one => own.boxes.some(old => equal(old, one)))) return source;
  const stays = own.boxes.map((one, i) => ({ box: one, turn: own.turn?.[i] ?? null })).filter(old => !pair.some(one => touch(old.box, one)));
  if (stays.length + pair.length > mostOf(name, part)) return null;
  const all = [...stays, ...pair.map(one => ({ box: one, turn: null }))].sort((a, b) => a.box[0] - b.box[0] || a.box[1] - b.box[1]);
  return setPart(withoutReady(source, name, part), name, part, { ...own, how: 'painted', boxes: all.map(q => q.box), ...(own.turn && { turn: all.map(q => q.turn) }) });
}
const addedAt = (source, name, part) => { const view = viewOf(source, name); return !!view && partIn(view, part).how === 'added'; };
// Ready ones taken out of the other view: what is colored there is looked for instead.
function withoutReady(source, name, part) {
  const other = otherOf(name);
  return addedAt(source, other, part) ? lookedForIn(source, other, part) : source;
}
const lookedForIn = (source, name, part) => foundAgain(setPart(source, name, part, FOUND), name);
export const lookedFor = (source, name, part) => lookedForIn(withoutReady(source, name, part), name, part);
// The one rule, whatever was done and in whatever order (another kind of body and back, an edge cut off ...): the side has ready
// ones only where the front has some, and where the front has some the side has those or none.
export function unmixed(source) {
  const { front } = source, side = viewOf(source, 'side');
  return Object.keys(READY).filter(part => side && side[part].how !== 'none' && (side[part].how === 'added') !== (front[part].how === 'added')).reduce((next, part) => setPart(next, 'side', part, NONE), source);
}
// Its mouth goes by its eyes, whatever is said of those or happens to them, so this is asked after every step (work.js).
export function mouthAgain(source) {
  return ['front', 'side'].filter(name => viewOf(source, name)).reduce((next, name) => {
    if (partIn(viewOf(next, name), 'mouth').how !== 'auto') return next;
    const box = mouthOf(next, name);
    return setPart(next, name, 'mouth', box && { how: 'auto', boxes: [box] });
  }, source);
}
export const settled = source => mouthAgain(unmixed(source));
const mouthOf = (source, name) => { const { art, eyes } = viewOf(source, name); return mouthIn(art, (eyes.how === 'added' ? readyOn(source, name).boxes.eyes : eyes.boxes) ?? []); };
// Whether something would be found by itself. (Eyes need a click to begin with.)
export function canBeFound(source, name, part) {
  if (part === 'mouth') return !!mouthOf(source, name);
  const { art } = viewOf(source, name), look = { legs: source.kind === 'legs' && legsIn, hanging: source.kind === 'floats' && hangingIn, arms: name === 'front' && armsIn }[part];
  return !!look && look(art).boxes.length > 0;
}
// (One that is ready in front and not there from the side is fine. The other way round it would be mixed.)
export const without = (source, name, part) => setPart(name === 'front' && addedAt(source, 'side', part) ? setPart(source, 'side', part, NONE) : source, name, part, NONE);

export const touch = ([a0, b0, a1, b1], [c0, d0, c1, d1]) => a0 <= c1 && c0 <= a1 && b0 <= d1 && d0 <= b1;
// An eye the finder is sure about is looked for again when it's colored anew; one a person said yes to stays where it is.
export function eyeTaken(source, name, { box, twin, sure }) {
  const value = viewOf(source, name).eyes, fresh = [box, twin].filter(Boolean), old = value.how === 'auto' || value.how === 'painted' ? value.boxes.filter(one => !fresh.some(q => touch(one, q))) : [];
  const boxes = [...old, ...fresh].sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, MOST.eyes);
  return setPart(withoutReady(source, name, 'eyes'), name, 'eyes', { ...(value.keep && { keep: true }), how: sure && (value.how !== 'painted' || !old.length) ? 'auto' : 'painted', boxes });
}

// ---------- ready ones ----------
const lightness = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return 0.3 * r + 0.59 * g + 0.11 * b; };
// A color darker by a step that is seen at once, or lighter where it's nearly black.
const SAME = 0.06, STEP = 0.12;
const shaded = hex => { const [light, a, b] = toLab(hex); return fromLab([light > 0.35 ? light - STEP : light + STEP, a, b]).toLowerCase(); };
// The color most of it has.
function mainColor(source, view) {
  const count = new Map();
  for (const ch of view.art.join('')) if (ch !== '.') count.set(ch, (count.get(ch) ?? 0) + 1);
  return source.colors[[...count].sort((a, b) => b[1] - a[1])[0]?.[0]]?.toLowerCase() ?? DARK;
}
export const kindOf = (part, value) => (value.how !== 'added' ? null : Object.keys(READY[part]).find(kind => { const { style, n } = READY[part][kind]; return (style ?? null) === (part === 'eyes' ? value.style ?? 'pupil' : value.style ?? null) && (part !== 'legs' || (n > 2) === (value.cols.length > 2)); }));
// i: of that arm (1: the right one).
export const colorOf = (value, i = 0) => (value.style === 'block' && value.iris ? value.iris : (i && value.right?.color) || value.color)?.toLowerCase();
const inColor = (part, style, color) => (part === 'arms' && style === 'block' ? { color, hand: color } : part === 'eyes' && style === 'block' ? { color, iris: color, white: PALE }
  : part === 'eyes' && (style === 'bead' || style === 'pupil') ? { color, white: lightness(color) > 170 ? DARK : PALE } : { color });
export function tinted(source, name, part, color, i = null) {
  const value = viewOf(source, name)?.[part];
  if (value?.how !== 'added') return source;
  const own = inColor(part, value.style, color);
  if (part !== 'arms') return withReady(source, name, part, { ...value, ...own });
  const arms = readyArms(source, name), { left, right } = apart(arms), all = i === null || !left || !right;
  return withArms(source, together(arms, left && (all || i === 0) ? { ...left, ...own } : left, right && (all || i === 1) ? { ...right, ...own } : right));
}
// The body's stretch in a row: the widest one, or in the nearest row that has something.
function stretch(art, r) {
  for (let far = 0; far < art.length; far++) for (const at of [r - far, r + far]) { const all = art[at] ? runs(art[at]) : []; if (all.length) return all.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a)); }
  return [0, art[0].length - 1];
}
// Where all that is colored begins and ends, but for what is known as a leg or an arm.
function bodyIn(view) {
  const limbs = ['legs', 'arms', 'hanging'].flatMap(part => view[part].boxes ?? []), rows = view.art.map((row, r) => [...row].map((ch, c) => (limbs.some(([c0, r0, c1, r1]) => c >= c0 && c <= c1 && r >= r0 && r <= r1) ? '.' : ch)).join(''));
  const art = rows.some(row => /[^.]/.test(row)) ? rows : view.art, top = Math.max(0, art.findIndex(row => /[^.]/.test(row))), last = art.findLastIndex(row => /[^.]/.test(row));
  return { art, top, last: last < 0 ? art.length - 1 : last };
}
// The first and the last column that has something.
export const endsOf = art => { const all = art.flatMap(row => { const some = runs(row); return some.length ? [some[0][0], some.at(-1)[1]] : []; }); return [Math.min(...all), Math.max(...all)]; };
// Where ready arms hang in front: { row, run: the body's stretch there }. A row can have several stretches (a tail beside it): the
// body's is the one in the middle of all that is colored, else the widest one, or of two as wide the one nearer the middle.
// They hang on the shoulders, the first row that is two columns narrower than its head and not wider again in the next one, thin
// ones a row further down. usual: their row on a body without shoulders. A round body gets narrower too, but goes on with it to
// the bottom. So under a head it either
//   isNotch     gets narrower at once (the row over it has at most two columns less than the head: a bowl and a balloon get
//               narrower bit by bit) and by more than any round body: by two columns less than a straight line from the head to
//               a row further down, or
//   isStraight  stays as wide from there on: at least four rows, no fewer than it took from the head to there, and at most a
//               quarter of all from there on are narrower again.
// Where a body splits (legs nobody framed, a tooth's roots: two pieces or more, one at least half as wide as another, and nothing in
// the middle; a thin tail beside a body is no split) both would hang on one of the pieces, so they begin over that; and where it's split from higher up than arms begin (a thin ring), one on each side of it all.
function hangsOn({ art, top, last }, middle, block, usual) {
  const wide = ([a, b]) => b - a + 1, off = ([a, b]) => Math.abs((a + b) / 2 - middle), isMiddle = ([a, b]) => a - 0.5 <= middle && middle <= b + 0.5;
  const body = art.map(row => { const all = runs(row); return all.find(isMiddle) ?? all.sort((p, q) => wide(q) - wide(p) || off(p) - off(q))[0]; });
  const high = last - top + 1, width = r => (body[r] ? wide(body[r]) : 0), headOf = r => range(top, r - 1).reduce((a, b) => (width(b) >= width(a) ? b : a), top);   // (the last row of the widest above r)
  const first = top + Math.ceil(high * 0.3), isSplit = r => { const all = runs(art[r]), [most, next] = all.map(wide).sort((p, q) => q - p); return all.length > 1 && 2 * next >= most && !all.some(isMiddle); };
  const lowest = (range(first, last).find(r => isSplit(r) && runs(art[r - 1] ?? '').some(isMiddle)) ?? last + 1) - 1;
  const isNotch = (r, head) => width(r - 1) >= width(head) - 2 && range(r + 1, last).some(b => (width(head) * (b - r) + width(b) * (r - head)) / (b - head) - width(r) >= 2);
  const isStraight = (r, head) => { const under = range(r, last).map(width), less = under.filter(n => n < width(r)).length; return under.length - less >= Math.max(4, r - head, 3 * less); };
  const isShoulder = r => { const head = headOf(r); return width(r) > 0 && width(r) <= width(head) - 2 && width(r + 1) <= width(r) && (isNotch(r, head) || isStraight(r, head)); };
  const found = range(first, Math.min(top + Math.floor(high * 0.75), lowest)).find(isShoulder), row = Math.min(found === undefined ? usual : !block && width(found + 1) ? found + 1 : found, lowest);
  const near = range(0, art.length - 1).filter(r => body[r]).sort((p, q) => Math.abs(p - row) - Math.abs(q - row))[0], all = near === undefined ? [[0, art[0].length - 1]] : runs(art[near]);
  return { row, run: near === undefined || isSplit(near) ? [all[0][0], all.at(-1)[1]] : body[near] };
}
const sizeOfEye = { pupil: [2, 2], bead: [2, 3], notch: [1, 1], block: [2, 1] };
// A ready one as it's first put there, in one view.
function placed(source, name, part, kind, color) {
  const view = viewOf(source, name), aside = name === 'side' || !!source.faces, { art, top, last } = bodyIn(view), high = last - top + 1, { n, ...fields } = READY[part][kind], block = fields.style === 'block', { style } = fields;
  if (part === 'eyes') {
    const [w, h] = sizeOfEye[style], r = clamp(top + Math.round(high * 0.35), top, Math.max(top, last - h)), [a, b] = stretch(art, r), wide = b - a + 1;
    const left = a + Math.max(0, Math.round((wide - 2 * w) * 0.28)), ahead = b + 1 - w - Math.max(wide > 4 ? 1 : 0, Math.round(wide * 0.12));
    const at = (aside ? [ahead - w - 1, ahead] : [left, a + b + 1 - w - left]).map(c => clamp(c, 0, view.art[0].length - w));
    return { ...fields, at: wide >= 2 * w + 1 ? at.map(c => [c, r]) : [[clamp(aside ? ahead : a + Math.floor((wide - w) / 2), 0, view.art[0].length - w), r]], ...inColor(part, style, color) };
  }
  if (part === 'legs') {
    const [a, b] = stretch(art, last), wide = b - a + 1, width = block ? clamp(Math.round(wide / (n > 2 ? 8 : 6)), 1, Math.max(1, Math.floor((wide - n + 1) / n))) : 1, length = clamp(Math.round(high / (block ? 4 : 5)), 1, 5);
    const first = a + (wide >= n * (width + 1) + 1 ? Math.max(1, Math.round((wide - n * width) * (n > 2 ? 0.08 : 0.16))) : 0), near = first + width + 1, half = n > 2 ? [first, near] : [first];
    return { ...fields, cols: [...half, ...half.map(c => a + b + 1 - width - c).reverse()].map(c => clamp(c, 0, view.art[0].length - width)), ...(block && { width }), length, ...inColor(part, style, color) };
  }
  const width = clamp(Math.round(high / 6), 1, 3), length = clamp(Math.round(high * 0.4), 2, 8), usual = clamp(top + Math.round(high * (block ? 0.45 : 0.5)), 0, last);
  // A wide one that lies against its own color would vanish in it: beside the body in front, over its middle from the side.
  const size = (row, [a, b]) => {
    const mid = Math.floor((a + b + 1 - width) / 2), beside = range(row, row + length - 1).flatMap(r => [a, b, ...range(mid, mid + width - 1)].map(c => source.colors[art[r]?.[c]]));
    return { ...(block && { width, length }), ...inColor(part, style, block && beside.some(own => own && unlike(own, color) < SAME) ? shaded(color) : color) };
  };
  if (aside || !view.art.some(line => runs(line).length)) return { ...fields, row: usual, ...size(usual, stretch(art, usual)) };
  // Each at its own end of the body, as far in from the ends of the drawing as that is. (What was an arm until now is the body's then.)
  const { row, run } = hangsOn({ art, top, last }, endsOf(view.art).reduce((a, b) => (a + b) / 2), block, usual), [first, end] = endsOf(bodyIn({ ...view, arms: NONE }).art);
  const [left, right] = [run[0] - first, end - run[1]].map(far => ({ row, at: clamp(far, 0, INSET), ...size(row, run) }));
  return together(fields, left, right);
}
// The row at half the height of a body, or the nearest that is half as wide as its widest one at least (not a jellyfish's tentacles).
function halfway(art, top, last) {
  const wide = art.map(row => Math.max(0, ...runs(row).map(([a, b]) => b - a + 1))), most = Math.max(...wide), half = top + Math.floor((last - top + 1) / 2), far = r => Math.abs(r - half);
  return range(top, last).filter(r => 2 * wide[r] >= most).sort((p, q) => far(p) - far(q))[0] ?? half;
}
// Where a ready mouth goes in a view, and its color; null where there is no room for one. It's under the eyes that are known, in
// the middle between them, or from the side under the front one and a square further to the front. Without eyes it's in the middle
// of the body. Only on colored squares of the body, none of an eye: the nearest place where it lies on one color (on no nose, and of two
// rather under it than over it) with body left under it, else the nearest there is. Its mouth until now is no reason to go elsewhere.
// It's about 3 squares wide. In the middle between two columns that would be half a square off, so there it's 2, or 4 on a wide body.
export function mouthFor(source, name, kind) {
  const view = viewOf(source, name), { art, top, last } = bodyIn(view), high = MOUTHS[kind], [old] = partIn(view, 'mouth').boxes ?? [];
  const eyes = (view.eyes.how === 'added' ? readyOn(source, name).boxes.eyes : view.eyes.boxes) ?? [], ahead = (name === 'side' || source.faces) && eyes.length ? eyes.reduce((a, b) => (b[2] > a[2] ? b : a)) : null;
  const low = ahead ? ahead[3] : eyes.length ? Math.max(...eyes.map(eye => eye[3])) : halfway(art, top, last), [a, b] = stretch(art, low), wide = b - a + 1;
  const twice = eyes.length ? Math.min(...eyes.map(eye => eye[0])) + Math.max(...eyes.map(eye => eye[2])) : a + b, width = ahead ? (wide < 8 ? 2 : 3) : twice % 2 ? (wide < 10 ? 2 : 4) : wide < 6 ? 1 : 3;
  const wish = eyes.length ? low + Math.max(2, Math.round(wide / 4)) : low, rows = eyes.length ? range(low + 1, wish + Math.round(wide * 0.4)) : range(top, last), first = ahead ? ahead[2] + 2 - width : (twice - width + 1) / 2;
  const isBody = ([c, r]) => (art[r]?.[c] ?? '.') !== '.' && !eyes.some(eye => isInside([c, r], eye));
  const lettersIn = box => squaresIn(box).filter(square => isBody(square) && !(old && isInside(square, old))).map(([c, r]) => art[r][c]).join('');
  const isPlain = box => new Set(lettersIn(box)).size < 2, isAbove = ([c0, , c1, r1]) => squaresIn([c0, r1 + 1, c1, r1 + 1]).every(isBody);
  const places = rows.flatMap(r => range(0, ahead ? width : 0).map(back => ({ far: Math.abs(r - wish) + back, box: [first - back, r, first - back + width - 1, r + high - 1] }))).sort((p, q) => p.far - q.far || q.box[1] - p.box[1]).map(q => q.box).filter(box => squaresIn(box).every(isBody));
  const box = places.find(one => isPlain(one) && isAbove(one)) ?? places.find(isPlain) ?? places[0];
  if (!box) return null;
  const under = lettersIn(box) || lettersIn([box[0] - 1, box[1] - 1, box[2] + 1, box[3] + 1]) || art.join('');
  return { box, color: lightness(mainColor(source, { art: [under] })) < 70 ? PALE : DARK };
}
// In both views, each where it fits there. The drawing gets the rows and columns they need to be seen, up to the largest.
export function added(source, name, part, kind) {
  const was = viewOf(source, name)[part], views = ['front', 'side'].filter(one => viewOf(source, one));
  if (kindOf(part, was) === kind) return source;
  const { front } = source, main = mainColor(source, front), fresh = part !== 'eyes' ? main : lightness(main) < 70 ? PALE : DARK;
  let next = source, shared = null;
  for (const one of views) {
    // (Each view keeps the color it has them in, if that is said as one.)
    const old = viewOf(source, one)[part], own = part !== 'arms' && [old, was].find(({ how }) => how === 'added'), color = own && /^#/.test(colorOf(own)) ? colorOf(own) : fresh, value = placed(source, one, part, kind, color), n = value.cols?.length ?? value.at?.length;
    // (Another kind of them stays where they were put, if there are as many. Larger eyes go as far in as they need to be on it.)
    const stay = old.how === 'added' && part !== 'arms' && (old.cols ?? old.at).length === n ? Object.fromEntries(PLACE[part].filter(key => old[key] !== undefined).map(key => [key, old[key]])) : {};
    const { at, cols, row, ...rest } = value;
    shared ??= rest;
    if (part === 'eyes' && stay.at) { const size = sizeOf(viewOf(source, one)), eye = sizeOfEye[shared.style]; stay.at = stay.at.map(place => place.map((v, i) => clamp(v, 0, size[i] - eye[i]))); }
    // (From the side they are those in front, in a place of their own.)
    next = setPart(next, one, part, part === 'arms' && one === 'side' ? asideOf(viewOf(next, 'front').arms, { row }) : { how: 'added', ...value, ...shared, ...(part !== 'arms' && inColor(part, shared.style, color)), ...stay });
  }
  if (part === 'arms' && front.arms.how === 'added') next = withPlaces(next, source, main);
  for (const one of views) next = withRoom(next, one, part);
  return next;
}
// Ready arms of another kind where the ones before were, each in its color, or just the one there was. One that still has the
// color it came with (main, or a shade of it) gets the one this kind comes with.
function withPlaces(source, before, main) {
  const { arms } = source.front, [is, was] = [arms, before.front.arms].map(apart), theirs = viewOf(before, 'side')?.arms, usual = [main, shaded(main)];
  const put = (arm, old) => old && { ...arm, row: old.row, at: old.at, ...(old.color && !usual.includes(old.color.toLowerCase()) && inColor('arms', arms.style, old.color)) };
  return withArms(source, together(arms, put(is.left, was.left), put(is.right, was.right)), theirs?.how === 'added' ? { row: theirs.row, ...(theirs.at !== undefined && { at: theirs.at }) } : undefined);
}
function withRoom(source, name, part) {
  const [w, h] = sizeOf(viewOf(source, name)), all = readyOn(source, name)?.boxes[part] ?? [];
  if (part === 'eyes' || !all.length) return source;
  const out = Math.max(0, ...all.map(([c0, , c1]) => Math.max(-c0, c1 - w + 1))), low = Math.max(0, ...all.map(([, , , r1]) => r1 - h + 1 + (part === 'legs' ? 2 : 0)));   // (and two rows more, so that legs can get longer)
  return resize(source, name, { left: Math.min(out, Math.floor((LARGEST - w) / 2)), right: Math.min(out, Math.floor((LARGEST - w) / 2)), bottom: Math.min(low, LARGEST - h) });
}
// Which of its marks go when an edge is cut off: "eyes", "legs" ..., the first of them, or null. (What was found by itself
// goes with its squares, and the drawing says how many of those go.)
export function marksCut(source, next, name) {
  const count = (part, value) => ({ painted: value.boxes, added: part === 'arms' ? value.how === 'added' && eachArm(value) : value.cols ?? value.parts ?? value.at })[value.how]?.length ?? 0;
  const [was, is] = [source, next].map(one => viewOf(one, name));
  return [...PARTS, 'mouth'].find(part => count(part, partIn(is, part)) < count(part, partIn(was, part))) ?? null;
}
