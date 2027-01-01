// What somebody does with an animation that has several things in it (engine/scene-file.js), each as a function: a scene in, another one out. A
// scene is never changed, and what stays the same in it is the very same object. Which button does what, what is chosen, and Undo: scene-work.js.
//
// Two words that are never mixed:
//   step       an entry in a row's `steps`: one small picture in the row somebody sees
//   drawing    an entry in `pictures`. Several steps can show one
// row: its number, from the back. i: the number of a step in its row. when: which steps something is done to:
//   "all"               every step of each row
//   { row, steps }      what is chosen: these steps of that row (numbers). Another row takes the steps it shows at the times when those begin
//
// Every action gives { scene, no, ... }. no: why nothing was done, and then scene is the one that was given; else it's missing:
//   "rows", "steps", "pictures", "colors", "time", "area"     that would be more than there may be (tooMuch in scene-file.js)
//   "size"      the file would be longer than one may be       "far"     it would be outside of where something can be
//   "paper"     a drawing can't be that large                  "gone"    it isn't there in that picture, so it has no place
//   "self"      that can't be done to the companion            "last"    its last picture stays
//   "drawn"     a drawn picture can't be seen from another side          "number"  that is no number
//   "nothing"   there is nothing of that kind to be done
// i: the step that is chosen then, where it's another one than before.
//
//   added(scene, object, at)            a copy of an object in a row of its own, in front of all, in every picture. row; note: "longer" when the round
//                                       got longer for it, "first" when only its first picture is there, since there was no room for all
//   moved(scene, rows, when, by)        all alike, so far as each of them can go. by: how far that was
//   snapped(scene, row, i, at, without) what is near where it would be put, or null: { at, on: a row, place }. place: "sit", "sit2", "stand" (places), "top"
//                                       and "beside". without: rows that don't count, as those that are moved along
//   seated(scene, i, sits)              the companion sits in that step, or stands
//   nextTo(scene, i, object)            where a thing goes that is new: on the ground beside the companion, where there's more room
//   nextPicture(scene, row, i)          the same once more after it, with the same drawing.   duplicated: with one of its own
//   removed(scene, row, steps)          a thing without steps goes (`went`), and a companion keeps one
//   shifted(scene, row, i, to)          a step to another place in its row
//   lasts(scene, row, steps, ms)        how long they show. ms: what it was set to; limit: "least" or "most" when somebody wanted less or more
//   rounds(scene, n)                    how often it plays
//   ordered(scene, rows, way)           "back" or "front", by one. rows: where they are then.   plane(scene, rows, when, to)    "behind", "front" or null
//   takenAway(scene, rows)              and what stood on them comes down. down: those that came down, by their numbers then
//   turned(scene, when, to)             the companion looks "left", "front" or "right"
//   gone(scene, row, when, on)          false: a thing isn't there in these. true: it's there, from there on until it's there anyway
//   onlyFirst(scene, row)               one drawing all the time
//   called(scene, row, name)            another name, row null: of the animation
//   renewed(scene, row, object)         it looks like that object now, and says that it's from that one. Where it is and how long stays
//   sheetOf(scene, row, i)              what has the drawings of that step: the row, or for the companion its view ({ view, ...}). withSheet() puts another one there
//   apart(scene, i)                     the companion's drawing in that step is shown by no other
//   drawnAs(scene, i, made, at)         the companion's own figure in that step becomes a drawing. made: { view, on, colors, follows, was, drawing }
//   grown(scene, row, i, edges, how)    more paper around the drawing of a step: { left, top, right, bottom }. What is drawn stays where it is.
//                                       how: { under: { front, side }, faces } of the companion (heightUnder, body.faces)
//   copied(scene, picks, whose)         a piece to paste, or null. picks: { row, steps } or { rows }. whose: id of the companion
//   pasted(scene, row, i, piece, whose) steps after that one, with drawings of their own, or rows in front of all. rows, or steps: the new ones; note: "place" when only where it is and
//                                       how long it shows came along
//   movement(scene, i, made)            drawn pictures of the companion after that step, from where it is there. made: { view, on, colors, follows, back, pictures }
//
// Who stands on what isn't in a file. It's worked out from where they are at the time a step begins: something stands on a thing when its lowest
// painted square is as high as the top of that, or as one of its places, give or take half a square, and lies over it. Of the companion only its feet count, three squares
// to each side. When that is taken away it comes down, as far as to what is still under it, or to the ground; and what stood on that comes
// along. In the air it comes down by as much as where it last stood, so a hop keeps its height. Known limits: what something glides to
// is asked for only at the beginning of the next step; and a companion that sat somewhere and was drawn on there is a drawing whose legs hang below the seat, so it's
// in the air then, and comes down only when it stood or sat in a step before. A third: a drawing that grows while it glides over to another one of another width
// moves by half a square on the way, since only the places at both ends are worked out anew.
import { LIMITS, bytesIn, markOf } from '../../engine/made-file.js';
import { cleanName } from '../../engine/made-name.js';
import { LARGEST, PAINT_LETTERS, same } from '../../engine/made-source.js';
import { BOUNDS, MOST, PARTS, VIEWS, tooMuch } from '../../engine/scene-file.js';
import { goalOf, pictureOf, placeAt, pointAt, roundOf, stepAt } from '../../engine/scene-times.js';
import { rowsIn } from '../edges.js';

const HALF = 0.5, FEET = 3, CATCHES = 3, NEARLY = 1e-6;        // squares: how exactly something stands on a thing, how far its feet go to each side, from how far it catches
const [LEAST_MS, MOST_MS] = BOUNDS.step;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const tidy = v => Math.round(v * 1e9) / 1e9 + 0;               // (without what counting in halves and thirds leaves behind, and no -0)
const without = (of, ...keys) => Object.fromEntries(Object.entries(of).filter(([key]) => !keys.includes(key)));
export const isSelf = row => row.is === 'self';
export const selfIn = ({ rows }) => rows.findIndex(isSelf);
export const viewIn = step => (step.side ? 'side' : 'front');
export const beginOf = ({ steps }, i) => steps.slice(0, i).reduce((ms, step) => ms + step.ms, 0);
const placeIn = ({ at = [0, 0] }) => at;
const lettersIn = pictures => { const all = new Set(pictures.flatMap(({ art }) => [...art.join('')])); all.delete('.'); return all; };
// The steps of a row that something is done to.
export const stepsIn = ({ rows }, n, when) => (when === 'all' ? rows[n].steps.map((_, i) => i) : when.row === n ? [...when.steps].sort((a, b) => a - b)
  : [...new Set(when.steps.map(i => stepAt(rows[n], beginOf(rows[when.row], i))))]);

// ---------- what a file has of it ----------
// (Somebody's work knows more of the companion's drawings than a file has: figure-pictures.js.)
const plainView = ({ on, colors, follows, pictures }) => ({ on, colors, follows, pictures: pictures.map(({ art, head }) => ({ art, ...(head && { head }) })) });
const plains = new WeakMap();
function plainRow(row) {
  if (!isSelf(row)) return row;
  if (!plains.has(row)) plains.set(row, { ...row, ...Object.fromEntries(VIEWS.filter(view => row[view]).map(view => [view, plainView(row[view])])) });
  return plains.get(row);
}
export const plain = scene => ({ ...scene, rows: scene.rows.map(plainRow) });
// How long its file is, in bytes; `for` counts as one of the longest ids. (Each row is counted once, as long as it stays the same.)
const lengths = new WeakMap(), lengthOf = row => { if (!lengths.has(row)) lengths.set(row, bytesIn(JSON.stringify(plainRow(row)))); return lengths.get(row); };
const AROUND = bytesIn(JSON.stringify({ format: 'companion-scene', version: 1, for: 'x'.repeat(64), scene: 0 }));
export const bytesOf = scene => AROUND + bytesIn(JSON.stringify({ ...scene, rows: [] })) + scene.rows.reduce((sum, row) => sum + lengthOf(row) + 1, 0);

// ---------- another scene ----------
const refused = (scene, no, more) => ({ scene, no, ...more });
// What an action gives: the new scene, if there may be as much as that.
function done(before, after, more = {}) {
  if (after === before) return { scene: before, ...more };
  const no = tooMuch(after) ?? (bytesOf(after) > LIMITS.file ? 'size' : null);
  return no ? refused(before, no) : { scene: after, ...more };
}
const withRow = (scene, n, row) => (row === scene.rows[n] ? scene : { ...scene, rows: scene.rows.map((other, at) => (at === n ? row : other)) });
const changed = (scene, n, its, of) => withRow(scene, n, { ...scene.rows[n], steps: scene.rows[n].steps.map((step, i) => (its.includes(i) ? of(step, i) : step)) });

// A row with other steps. A drawing that none of them shows any more is gone, and the numbers of the others move along; of a thing that is shown in none
// the one with the number `stays` is left. Its places are squares of the first drawing and go with that one.
function withSteps(row, steps, stays = 0) {
  if (!isSelf(row)) {
    const { pictures, pics } = shown(row.pictures, steps, () => true, stays);
    return pictures === row.pictures ? { ...row, steps } : { ...(pics[0] === undefined ? without(row, 'places') : row), pictures, steps: steps.map(step => (step.gone ? step : { ...step, pic: pics[step.pic] })) };
  }
  let next = { ...row, steps };
  for (const view of VIEWS) {
    if (!row[view]) continue;
    const isHere = step => step.pic !== undefined && viewIn(step) === view, { pictures, pics } = shown(row[view].pictures, steps, isHere);
    if (pictures === row[view].pictures) continue;
    next = { ...(pictures.length ? { ...next, [view]: { ...row[view], pictures } } : without(next, view)), steps: next.steps.map(step => (isHere(step) ? { ...step, pic: pics[step.pic] } : step)) };
  }
  return next;
}
// { pictures: those that are shown, pics: old number -> new one }.
function shown(pictures, steps, isHere, stays) {
  const its = new Set(steps.filter(step => !step.gone && isHere(step)).map(({ pic }) => pic));
  if (!its.size && stays !== undefined) its.add(stays);
  const left = pictures.filter((_, i) => its.has(i)), pics = {};
  pictures.forEach((_, i) => { if (its.has(i)) pics[i] = Object.keys(pics).length; });
  return { pictures: left.length === pictures.length ? pictures : left, pics };
}
const putAfter = (list, i, more) => [...list.slice(0, i + 1), ...more, ...list.slice(i + 1)];
// Drawings that come from somewhere else, in the letters of a sheet: a thing's row, or the companion's from one side. { sheet, pics: the number each
// has there }, or null when there are too many colors. One that is there already isn't put in a second time, but where they are to be `apart`: then none is one
// from before. A letter only counts as the same with the same color, and where it follows the same of the companion.
function joined(sheet, drawings, from, { apart = false } = {}) {
  const used = lettersIn(sheet.pictures), colors = { ...sheet.colors }, follows = sheet.follows && { ...sheet.follows }, to = {}, hex = color => color.slice(0, 7).toLowerCase();
  const isAlike = (one, ch) => Object.hasOwn(colors, one) && hex(colors[one]) === hex(from.colors[ch]) && follows?.[one] === from.follows?.[ch];
  let isNew = false;
  for (const ch of lettersIn(drawings)) {
    let letter = [ch, ...Object.keys(colors)].find(one => isAlike(one, ch));
    if (!letter) {
      const idle = Object.keys(colors).find(one => !used.has(one));
      letter = Object.keys(colors).length < MOST.colors ? [ch, ...PAINT_LETTERS].find(one => !Object.hasOwn(colors, one)) ?? idle : idle;
      if (!letter) return null;
      isNew = true; colors[letter] = from.colors[ch];
      if (follows) { delete follows[letter]; if (from.follows?.[ch]) follows[letter] = from.follows[ch]; }
    }
    to[ch] = letter; used.add(letter);
  }
  const pictures = [...sheet.pictures], isSwapped = Object.entries(to).some(([ch, letter]) => ch !== letter), pics = drawings.map(one => {
    const art = isSwapped ? one.art.map(row => row.replace(/[^.]/g, ch => to[ch])) : one.art, its = pictures.indexOf(one), known = apart ? -1 : its >= 0 && !isSwapped ? its : pictures.findIndex(other => same(other.art, art) && same(other.head ?? null, one.head ?? null));
    return known < 0 ? pictures.push({ ...one, art }) - 1 : known;
  });
  return { sheet: { ...sheet, colors, ...(follows && { follows }), ...(isNew && sheet.was && { was: null }), pictures }, pics };
}
// What two pictures of the companion were drawn on is one and the same as long as nothing in it differs: one of them can name a color more, which only it follows.
const isOneBase = (one, other) => same(one.art, other.art) && Object.keys(one.palette).every(ch => !Object.hasOwn(other.palette, ch) || other.palette[ch] === one.palette[ch]);
const withBase = (sheet, { palette }) => (Object.keys(palette).every(ch => Object.hasOwn(sheet.on.palette, ch)) ? sheet : { ...sheet, on: { ...sheet.on, palette: { ...palette, ...sheet.on.palette } } });

// ---------- where things are ----------
// row -> { begins: when each step does, boxes: of the steps that keep their place }.
const seen = new WeakMap();
function lookAt(row) {
  if (!seen.has(row)) { let ms = 0; seen.set(row, { begins: row.steps.map(step => { ms += step.ms; return ms - step.ms; }), boxes: [] }); }
  return seen.get(row);
}
// How far what is painted goes in its paper, [left, right, up, down] from the lower left corner: that is what somebody sees standing somewhere. (All of it, as
// long as it's empty.)
const painted = new WeakMap();
function paintedIn(art) {
  if (!painted.has(art)) {
    const w = art[0].length, h = art.length, rows = art.flatMap((row, r) => (/[^.]/.test(row) ? [r] : [])), firsts = rows.map(r => art[r].search(/[^.]/)), lasts = rows.map(r => art[r].replace(/\.+$/, '').length);
    painted.set(art, rows.length ? [Math.min(...firsts), Math.max(...lasts), h - rows[0], h - 1 - rows.at(-1)] : [0, w, h, 0]);
  }
  return painted.get(art);
}
// Where a thing is then: { left, right, up, down, points: its places, { sit: [right, up] ... } }, or null when it isn't there.
function boxAt(row, ms) {
  const { begins, boxes } = lookAt(row), i = Math.max(0, begins.findLastIndex(from => from <= ms)), step = row.steps[i], stays = goalOf(row, i) === i;
  if (step.gone) return null;
  if (stays && boxes[i]) return boxes[i];
  const { at, turn, size } = placeAt(row, ms), { art } = pictureOf(row, step), w = art[0].length, h = art.length, how = { w, h, at, turn, size, by: step.by };
  const [left, right, up, down] = paintedIn(art), corners = [[left, down], [right, down], [left, up], [right, up]].map(([x, y]) => pointAt(x, y, how)), [xs, ys] = [0, 1].map(axis => corners.map(corner => corner[axis]));
  const [first] = row.pictures, from = Math.floor(w / 2) - Math.floor(first.art[0].length / 2);
  const points = Object.fromEntries(['sit', 'sit2', 'stand'].filter(name => row.places?.[name]).map(name => { const [c, r] = row.places[name]; return [name, pointAt(c + from, first.art.length - r, how)]; }));
  const box = { left: Math.min(...xs), right: Math.max(...xs), up: Math.max(...ys), down: Math.min(...ys), points };
  if (stays) boxes[i] = box;
  return box;
}
// What of it stands: { left, right, down }, or null.
function feetAt(row, ms) {
  if (!isSelf(row)) return boxAt(row, ms);
  const [x, y] = placeAt(row, ms).at;
  return { left: x - FEET, right: x + FEET, down: y };
}
// (Asked of the feet and a box.)
const isOver = (feet, box) => box.left < feet.right - NEARLY && box.right > feet.left + NEARLY;
// How high something can stand on it: its top and its places.
const heightsOf = ({ up, points }) => [up, ...Object.values(points).map(point => point[1])];
const holds = (box, feet) => !!box && isOver(feet, box) && heightsOf(box).some(up => Math.abs(up - feet.down) <= HALF + NEARLY);
// Whether anything holds a row up then. (Not the ground.)
const isHeld = ({ rows }, n, ms, some = () => true) => { const feet = feetAt(rows[n], ms); return !!feet && rows.some((row, at) => at !== n && !isSelf(row) && some(at) && holds(boxAt(row, ms), feet)); };

export function moved(scene, rows, when, [dx, dy]) {
  const its = rows.map(n => [n, stepsIn(scene, n, when).filter(i => !scene.rows[n].steps[i].gone)]).filter(([, steps]) => steps.length);
  const places = its.flatMap(([n, steps]) => steps.map(i => placeIn(scene.rows[n].steps[i])));
  if (!places.length) return refused(scene, 'gone', { by: [0, 0] });
  const reach = (by, axis, [lo, hi]) => { const all = places.map(at => at[axis]); return clamp(by, Math.min(0, lo - Math.min(...all)), Math.max(0, hi - Math.max(...all))); };
  const by = [reach(dx, 0, BOUNDS.right), reach(dy, 1, BOUNDS.up)];
  if (!by[0] && !by[1]) return dx || dy ? refused(scene, 'far', { by }) : { scene, by };
  let next = scene;
  for (const [n, steps] of its) next = changed(next, n, steps, step => ({ ...step, at: placeIn(step).map((v, axis) => tidy(v + by[axis])) }));
  // (Who is pulled off a seat stands. Who sat on the ground or in the air stays as it is.)
  for (const [n, steps] of its) if (isSelf(scene.rows[n])) next = changed(next, n, steps, (step, i) => { const ms = beginOf(scene.rows[n], i); return step.sit && isHeld(scene, n, ms) && !isHeld(next, n, ms) ? without(step, 'sit') : step; });
  return done(scene, next, { by });
}

export function snapped(scene, n, i, at, not = []) {
  const row = scene.rows[n], step = row.steps[i], ms = beginOf(row, i);
  if (step.gone) return null;
  const near = [], add = (on, place, to) => { const by = Math.hypot(to[0] - at[0], to[1] - at[1]); if (by <= CATCHES + NEARLY && [BOUNDS.right, BOUNDS.up].every(([lo, hi], axis) => to[axis] >= lo && to[axis] <= hi)) near.push({ by, on, place, at: to.map(tidy) }); };
  const mine = !isSelf(row) && boxAt(row, ms), was = placeAt(row, ms).at, edge = name => mine[name] - was[name === 'left' || name === 'right' ? 0 : 1];   // (counted from `at`)
  // The nearest of some, if that isn't too far away: else it stays where it is. (Its middle over the other's by whole squares, or one row of squares would lie
  // half over the next.)
  const caught = (v, all) => { const one = all.reduce((best, to) => (Math.abs(to - v) < Math.abs(best - v) ? to : best)); return Math.abs(one - v) <= CATCHES ? one : v; };
  scene.rows.forEach((other, on) => {
    const box = on === n || not.includes(on) || isSelf(other) ? null : boxAt(other, ms);
    if (!box) return;
    for (const [place, point] of Object.entries(box.points)) add(on, place, point);
    if (!mine) { add(on, 'top', [clamp(at[0], box.left, box.right), box.up]); return; }
    const [left, right, down] = ['left', 'right', 'down'].map(edge), x = caught(at[0], [box.left - left, box.right - right, at[0] + Math.round((box.left + box.right - left - right) / 2 - at[0])]), y = caught(at[1], [box.down - down]);
    if (x + left < box.right && x + right > box.left) add(on, 'top', [x, box.up - down]);
    for (const to of [box.right - left, box.left - right]) add(on, 'beside', [to, y]);
  });
  const order = ['sit', 'sit2', 'stand', 'top', 'beside'];
  const [best] = near.sort((a, b) => a.by - b.by || order.indexOf(a.place) - order.indexOf(b.place) || b.on - a.on);
  return best ? { at: best.at, on: best.on, place: best.place } : null;
}

export function seated(scene, i, sits) {
  const n = selfIn(scene), { steps } = scene.rows[n];
  if (sits && steps[i].pic !== undefined) return refused(scene, 'drawn');
  return !!steps[i].sit === !!sits ? { scene } : done(scene, changed(scene, n, [i], step => (sits ? { ...step, sit: true } : without(step, 'sit'))));
}

// ---------- things come and go ----------
export function nextTo(scene, i, { pictures: [{ art }] }) {
  const [x] = placeIn(scene.rows[selfIn(scene)].steps[i]), away = 2 * FEET + Math.ceil(art[0].length / 2), to = Math.round(x) + (x > 0 ? -away : away);
  return [clamp(to, ...BOUNDS.right), 0];
}
export function added(scene, { id, name, colors, pictures, places }, at) {
  if (!isWithin(at)) return refused(scene, 'far');
  const round = roundOf(scene), own = pictures.reduce((ms, one) => ms + (one.ms ?? 0), 0), among = scene.rows.reduce((n, { steps }) => n + steps.length, 0);
  const row = (all, steps) => ({ is: 'thing', name: cleanName(name), ...(id && { from: { id, mark: markOf({ colors, pictures, ...(places && { places }) }) } }), colors, pictures: all.map(({ art }) => ({ art })), ...(places && { places }),
    steps: steps.map(([pic, ms]) => ({ ms, pic, at: [...at] })) });
  // One after the other, again and again, until the round is over.
  const times = [];
  for (let ms = 0; pictures.length > 1 && (ms < round || times.length < pictures.length) && times.length <= MOST.steps;) {
    const pic = times.length % pictures.length, isFirst = times.length < pictures.length && own > round, left = isFirst ? pictures[pic].ms : Math.min(pictures[pic].ms, round - ms);
    if (left <= 0) break;
    if (left < LEAST_MS) times.at(-1)[1] += left; else times.push([pic, left]);
    ms += left;
  }
  const runs = times.length && times.length <= MOST.steps && among + times.length <= MOST.together && Math.max(round, own) * scene.times <= MOST.ms;
  const next = runs ? row(pictures, times) : row([pictures[0]], [[0, round]]), note = pictures.length < 2 ? null : !runs ? 'first' : own > round ? 'longer' : null;
  return done(scene, { ...scene, rows: [...scene.rows, next] }, { row: scene.rows.length, ...(note && { note }) });
}
export function renewed(scene, n, { id, colors, pictures, places }) {
  const row = scene.rows[n];
  if (isSelf(row)) return refused(scene, 'self');
  const last = pictures.length - 1, next = { ...without(row, 'places'), from: { id, mark: markOf({ colors, pictures, ...(places && { places }) }) }, colors, pictures: pictures.map(({ art }) => ({ art })), ...(places && { places }), steps: row.steps.map(step => (step.gone ? step : { ...step, pic: Math.min(step.pic, last) })) };
  return same(next, row) ? { scene } : done(scene, withRow(scene, n, next));
}

export function takenAway(scene, rows) {
  const out = new Set(rows.filter(n => !isSelf(scene.rows[n])));
  if (!out.size) return refused(scene, 'self');
  const next = scene.rows.map(row => ({ ...row, steps: [...row.steps] })), falls = new Map(), down = new Set();
  // A thing where it is by now, or null.
  const nowAt = (n, ms) => {
    if (out.has(n)) return null;
    const { begins } = lookAt(scene.rows[n]), i = Math.max(0, begins.findLastIndex(from => from <= ms)), to = goalOf(scene.rows[n], i);
    const by = fall(n, i), then = to === i ? by : fall(n, to), box = boxAt(scene.rows[n], ms);
    if (!box || (!by && !then)) return box;
    const lower = placeAt(scene.rows[n], ms).at[1] - placeAt(next[n], ms).at[1];
    return { ...box, up: box.up - lower, down: box.down - lower, points: Object.fromEntries(Object.entries(box.points).map(([name, [x, y]]) => [name, [x, y - lower]])) };
  };
  // On what a step stands: { at: the row, over: how high above the lower edge of that }, on the ground { at: null }, in the air null.
  const footings = new Map(), footing = (n, i) => {
    const key = n * MOST.steps + i;
    if (!footings.has(key)) footings.set(key, footingOf(n, i));
    return footings.get(key);
  };
  const footingOf = (n, i) => {
    const row = scene.rows[n], ms = lookAt(row).begins[i], feet = row.steps[i] && !row.steps[i].gone ? feetAt(row, ms) : null, at = feet && feet.down > HALF ? scene.rows.findLastIndex((other, k) => k !== n && !isSelf(other) && holds(boxAt(other, ms), feet)) : null;
    return !feet || at === -1 ? null : { at, over: at === null ? 0 : feet.down - boxAt(scene.rows[at], ms).down };
  };
  // Only passing by: as high as the back of a bench in the middle of a hop from its seat and back onto it.
  const passes = (n, i) => { const [before, its, then] = [i - 1, i, i + 1].map(k => footing(n, k)); return !!before && !!its && !!then && its.at !== null && before.at === its.at && then.at === its.at && before.over < its.over - HALF && then.over < its.over - HALF; };
  const standsIn = (n, i) => !!footing(n, i) && !passes(n, i);
  // How far a step of a row comes down. What it stood on has come down before. (Two that stand on each other, at different times: the one that is asked for
  // first stays.)
  function fall(n, i) {
    const key = n * MOST.steps + i;
    if (falls.has(key)) return falls.get(key);
    falls.set(key, 0);
    const row = scene.rows[n], ms = lookAt(row).begins[i], step = row.steps[i], feet = feetAt(row, ms);
    if (!feet || feet.down <= HALF) return 0;
    const under = scene.rows.flatMap((other, at) => { const box = at === n || isSelf(other) ? null : boxAt(other, ms); return box && isOver(feet, box) ? [{ at, box }] : []; }), stoodOn = passes(n, i) ? [] : under.filter(({ box }) => holds(box, feet));
    let most = Infinity;
    if (!stoodOn.length) {
      // In the air: as far as where it last stood.
      let last = i - 1;
      while (last >= 0 && !standsIn(n, last)) last--;
      most = last < 0 ? 0 : fall(n, last);
    }
    if (most <= NEARLY) return 0;
    // What is still under it. (What was over it before isn't, wherever that is by now. What it stood on carries it just as before.)
    const highest = under.filter(({ box }) => heightsOf(box).some(up => up <= feet.down + HALF + NEARLY)).reduce((high, { at, box }) => {
      const its = nowAt(at, ms), old = heightsOf(box), rest = up => (Math.abs(up - feet.down) <= HALF + NEARLY ? feet.down - up : 0);
      return its ? Math.max(high, ...heightsOf(its).flatMap((up, k) => (old[k] <= feet.down + HALF + NEARLY ? [up + rest(old[k])] : []))) : high;
    }, 0);
    // (Its paper can only be so far below the ground, whatever is painted on it.)
    const by = tidy(Math.min(most, Math.max(0, feet.down - highest), placeIn(step)[1] - BOUNDS.up[0]));
    if (by <= NEARLY) return 0;
    falls.set(key, by); down.add(n);
    const lower = { ...step, at: [placeIn(step)[0], tidy(placeIn(step)[1] - by)] };
    // (It stays seated on what it sat on, where that came down with it, and where there is another seat. Anywhere else it stands.)
    const landed = feet.down - by, isAt = (v, to) => Math.abs(v - to) <= HALF + NEARLY;
    const sits = () => landed > HALF && (stoodOn.some(({ at, box }) => { const its = nowAt(at, ms); return !!its && isAt(box.up - its.up, by); })
      || under.some(({ at }) => { const { points = {} } = nowAt(at, ms) ?? {}; return ['sit', 'sit2'].some(name => points[name] && isAt(points[name][0], placeIn(step)[0]) && isAt(points[name][1], landed)); }));
    next[n].steps[i] = step.sit && !sits() ? without(lower, 'sit') : lower;
    return by;
  }
  scene.rows.forEach((row, n) => { if (!out.has(n)) row.steps.forEach((_, i) => fall(n, i)); });
  const left = scene.rows.flatMap((row, n) => (out.has(n) ? [] : [n]));
  return done(scene, { ...scene, rows: left.map(n => (down.has(n) ? next[n] : scene.rows[n])) }, { down: left.flatMap((n, at) => (down.has(n) ? [at] : [])) });
}

// What a step shows, where nobody has said it: as in the nearest one before that has it, else after.
function lookFrom({ steps }, i) {
  const one = steps.slice(0, i + 1).findLast(step => !step.gone) ?? steps.slice(i).find(step => !step.gone);
  return one ? without(one, 'ms', 'glide') : { pic: 0, at: [0, 0] };
}
export function gone(scene, n, when, on) {
  const row = scene.rows[n], its = stepsIn(scene, n, when);
  if (isSelf(row)) return refused(scene, 'self');
  if (!on) {
    const there = its.filter(i => !row.steps[i].gone);
    return there.length ? done(scene, withRow(scene, n, withSteps(row, row.steps.map((step, i) => (there.includes(i) ? { ms: step.ms, gone: true } : step)), row.steps[there[0]].pic))) : { scene };
  }
  if (when === 'all') return its.some(i => row.steps[i].gone) ? done(scene, changed(scene, n, its.filter(i => row.steps[i].gone), (step, i) => ({ ms: step.ms, ...lookFrom(row, i) }))) : { scene };
  const [i] = its;
  if (!row.steps[i].gone) return { scene };
  // From the time on at which the chosen one begins, also where that is in the middle of this one.
  let to = i;
  while (row.steps[to + 1]?.gone) to++;
  const look = lookFrom(row, i), before = (when.row === n ? 0 : beginOf(scene.rows[when.row], when.steps[0]) - beginOf(row, i)), isCut = before >= LEAST_MS, rest = row.steps[i].ms - before;
  const hidden = isCut ? [{ ms: before, gone: true }] : [], here = row.steps.slice(i, to + 1).map(({ ms }, k) => ({ ms: isCut && !k ? rest : ms, ...look })), after = row.steps.slice(to + 1);
  // (What is left of it can be too short for a step, or its row over by then: the last one goes on to the end of the round, else the next begins that much earlier.)
  if (isCut && rest < LEAST_MS) {
    if (i === row.steps.length - 1) here[0].ms = Math.max(LEAST_MS, roundOf(scene) - beginOf(row, i) - before);
    else { here.shift(); const list = here.length ? here : after; list[0] = { ...list[0], ms: list[0].ms + rest }; }
  }
  return done(scene, withRow(scene, n, { ...row, steps: [...row.steps.slice(0, i), ...hidden, ...here, ...after] }), { i: i + hidden.length });
}

// ---------- the steps of a row ----------
export function nextPicture(scene, n, i) {
  const row = scene.rows[n];
  return done(scene, withRow(scene, n, { ...row, steps: putAfter(row.steps, i, [{ ...row.steps[i] }]) }), { i: i + 1 });
}
export function duplicated(scene, n, i) {
  const row = scene.rows[n], step = row.steps[i];
  if (isSelf(row) || step.gone) return nextPicture(scene, n, i);
  const pictures = [...row.pictures, { ...row.pictures[step.pic] }];
  return done(scene, withRow(scene, n, { ...row, pictures, steps: putAfter(row.steps, i, [{ ...step, pic: pictures.length - 1 }]) }), { i: i + 1 });
}
export function removed(scene, n, its) {
  const row = scene.rows[n], steps = row.steps.filter((_, i) => !its.includes(i));
  if (steps.length === row.steps.length) return { scene };
  if (!steps.length) return isSelf(row) ? refused(scene, 'last') : { ...takenAway(scene, [n]), went: true };
  return done(scene, withRow(scene, n, withSteps(row, steps, row.steps.find(step => !step.gone)?.pic)), { i: Math.max(0, Math.min(...its) - 1) });
}
export function shifted(scene, n, i, to) {
  const row = scene.rows[n], steps = row.steps.filter((_, at) => at !== i), at = clamp(to, 0, steps.length);
  if (at === i) return { scene, i };
  steps.splice(at, 0, row.steps[i]);
  return done(scene, withRow(scene, n, { ...row, steps }), { i: at });
}
export function lasts(scene, n, its, ms) {
  if (!Number.isFinite(ms)) return refused(scene, 'number');
  const next = clamp(Math.round(ms), LEAST_MS, MOST_MS), limit = next > ms + HALF ? { limit: 'least' } : next < ms - HALF ? { limit: 'most' } : {}, others = its.filter(i => scene.rows[n].steps[i].ms !== next);
  return others.length ? done(scene, changed(scene, n, others, step => ({ ...step, ms: next })), { ms: next, ...limit }) : { scene, ms: next, ...limit };
}
export function rounds(scene, n) {
  if (!Number.isFinite(n)) return refused(scene, 'number');
  const times = clamp(Math.round(n), 1, MOST.times);
  return times === scene.times ? { scene } : done(scene, { ...scene, times });
}
export function onlyFirst(scene, n) {
  const row = scene.rows[n], steps = [];
  if (isSelf(row)) return refused(scene, 'self');
  for (const step of row.steps) {
    const one = step.gone ? step : { ...step, pic: 0 }, last = steps.at(-1);
    if (last && !last.glide && last.ms + one.ms <= MOST_MS && same({ ...last, ms: 0 }, { ...one, ms: 0 })) steps[steps.length - 1] = { ...last, ms: last.ms + one.ms }; else steps.push(one);
  }
  return row.pictures.length === 1 && steps.length === row.steps.length ? refused(scene, 'nothing') : done(scene, withRow(scene, n, withSteps(row, steps)), { i: 0 });
}

// ---------- in front of each other, and which way it looks ----------
export function ordered(scene, rows, way) {
  const order = scene.rows.map((_, n) => n), step = way === 'front' ? 1 : -1, last = order.length - 1;
  for (let k = 0; k < last; k++) {
    const at = way === 'front' ? last - 1 - k : k + 1;
    if (rows.includes(order[at]) && !rows.includes(order[at + step])) [order[at], order[at + step]] = [order[at + step], order[at]];
  }
  return order.every((n, at) => n === at) ? refused(scene, 'nothing', { rows }) : done(scene, { ...scene, rows: order.map(n => scene.rows[n]) }, { rows: rows.map(n => order.indexOf(n)) });
}
export function plane(scene, rows, when, to) {
  let next = scene, there = 0;
  for (const n of rows) {
    const its = stepsIn(scene, n, when).filter(i => !scene.rows[n].steps[i].gone), others = its.filter(i => (scene.rows[n].steps[i].plane ?? null) !== to);
    there += its.length;
    if (others.length) next = changed(next, n, others, step => (to ? { ...step, plane: to } : without(step, 'plane')));
  }
  return there ? done(scene, next) : refused(scene, 'gone');
}
export function turned(scene, when, to) {
  const n = selfIn(scene), row = scene.rows[n], view = to === 'front' ? 'front' : 'side', facing = to === 'front' ? {} : { side: true, ...(to === 'left' && { left: true }) };
  const isSo = step => (view === 'front' ? !step.side : !!step.side && !!step.left === (to === 'left')), can = step => step.pic === undefined || viewIn(step) === view;
  const its = stepsIn(scene, n, when).filter(i => !isSo(row.steps[i])), able = its.filter(i => can(row.steps[i]));
  if (!able.length) return its.length ? refused(scene, 'drawn') : { scene };
  // (Seen from another side it has other joints. Those that turn there, too, stay as they are.)
  return done(scene, changed(scene, n, able, step => {
    const joints = viewIn(step) === view ? step.joints : Object.fromEntries(Object.entries(step.joints ?? {}).filter(([part]) => PARTS[view].includes(part) && Object.hasOwn(row.uses?.[view] ?? {}, part)));
    return { ...without(step, 'side', 'left', 'joints'), ...facing, ...(joints && Object.keys(joints).length && { joints }) };
  }));
}
export function called(scene, n, text) {
  const name = cleanName(text), one = n === null ? scene : scene.rows[n];
  if (!name || isSelf(one) || name === one.name) return { scene };
  return done(scene, n === null ? { ...scene, name } : withRow(scene, n, { ...one, name }));
}

// ---------- drawings ----------
export function sheetOf({ rows }, n, i) {
  const row = rows[n];
  if (!isSelf(row)) return row;
  const view = viewIn(row.steps[i]);
  return row[view] ? { view, was: null, ...row[view] } : null;
}
// (A place whose square was painted in the first drawing and isn't any more goes: nobody would see where that seat is.)
function stillPlaced(before, row) {
  if (!row.places || before.pictures[0] === row.pictures[0]) return row;
  const isOn = ({ pictures: [{ art }] }, [c, r]) => (art[r]?.[c] ?? '.') !== '.', all = Object.entries(row.places), left = all.filter(([, place]) => !isOn(before, place) || isOn(row, place));
  return left.length === all.length ? row : { ...without(row, 'places'), ...(left.length && { places: Object.fromEntries(left) }) };
}
export const withSheet = (scene, n, sheet) => done(scene, withRow(scene, n, isSelf(scene.rows[n]) ? { ...scene.rows[n], [sheet.view]: without(sheet, 'view') } : stillPlaced(scene.rows[n], sheet)));
export function apart(scene, i) {
  const n = selfIn(scene), row = scene.rows[n], step = row.steps[i], view = viewIn(step);
  if (step.pic === undefined || !row.steps.some((one, at) => at !== i && one.pic === step.pic && viewIn(one) === view)) return { scene };
  const pictures = [...row[view].pictures, { ...row[view].pictures[step.pic] }];
  return done(scene, withRow(scene, n, { ...changed(scene, n, [i], one => ({ ...one, pic: pictures.length - 1 })).rows[n], [view]: { ...row[view], pictures } }));
}
export function drawnAs(scene, i, { view, on, drawing, ...from }, at) {
  const n = selfIn(scene), row = scene.rows[n], had = row[view], got = had ? joined(had, [drawing], from) : { sheet: { on, ...from, pictures: [drawing] }, pics: [0] };
  if (!got) return refused(scene, 'colors');
  if (at.some((v, axis) => v < [BOUNDS.right, BOUNDS.up][axis][0] || v > [BOUNDS.right, BOUNDS.up][axis][1])) return refused(scene, 'far');
  const { scene: next, no } = done(scene, withRow(scene, n, { ...changed(scene, n, [i], step => ({ ...without(step, 'sit', 'joints'), pic: got.pics[0], at: at.map(tidy) })).rows[n], [view]: withBase(got.sheet, on) })), its = apart(next, i);
  return no ?? its.no ? refused(scene, no ?? its.no) : its;
}
export function grown(scene, n, i, { left = 0, top = 0, right = 0, bottom = 0 }, { under = {}, faces, most = [LARGEST, LARGEST] } = {}) {
  const row = scene.rows[n], { pic } = row.steps[i], view = viewIn(row.steps[i]), sheet = sheetOf(scene, n, i), one = pictureOf(row, row.steps[i]);
  if (!one) return refused(scene, 'gone');
  if (!left && !top && !right && !bottom) return { scene };
  const w = one.art[0].length, h = one.art.length, size = [w + left + right, h + top + bottom], self = isSelf(row), isShown = step => step.pic === pic && (!self || viewIn(step) === view);
  if (size.some((v, axis) => v > most[axis])) return refused(scene, 'paper');
  const drawing = { ...one, art: rowsIn(one.art, size, [left, top]), ...(one.head && { head: { cols: one.head.cols.map(c => c + left), top: one.head.top + top } }) };
  // (The old lower left corner stays where it was, and with it all the rest: what is around it is turned and sized like it.)
  const steps = row.steps.map(step => {
    if (!isShown(step)) return step;
    const how = { turn: step.turn, size: step.size, by: step.by, self, under: self ? under[view] ?? 0 : 0, mirrored: self && !!step.left && (view === 'side' || faces === 'right') };
    const was = pointAt(0, 0, { ...how, w, h }), is = pointAt(left, bottom, { ...how, w: size[0], h: size[1] });
    return { ...step, at: placeIn(step).map((v, axis) => tidy(v + was[axis] - is[axis])) };
  });
  if (steps.some(step => isShown(step) && (placeIn(step)[0] < BOUNDS.right[0] || placeIn(step)[0] > BOUNDS.right[1] || placeIn(step)[1] < BOUNDS.up[0] || placeIn(step)[1] > BOUNDS.up[1]))) return refused(scene, 'far');
  const pictures = sheet.pictures.map((other, k) => (k === pic ? drawing : other)), places = !self && pic === 0 && row.places && Object.fromEntries(Object.entries(row.places).map(([name, [c, r]]) => [name, [c + left, r + top]]));
  return done(scene, withRow(scene, n, self ? { ...row, steps, [view]: { ...row[view], pictures } } : { ...row, steps, pictures, ...(places && { places }) }));
}

// ---------- copying ----------
export function copied(scene, { row, steps, rows }, whose = null) {
  if (rows) { const its = rows.filter(n => !isSelf(scene.rows[n])).sort((a, b) => a - b).map(n => scene.rows[n]); return its.length ? { rows: its } : null; }
  const from = scene.rows[row], its = [...steps].sort((a, b) => a - b).map(i => from.steps[i]);
  return its.length ? { steps: its, from, whose: isSelf(from) ? whose : null } : null;
}
const isWithin = ([x, y]) => x >= BOUNDS.right[0] && x <= BOUNDS.right[1] && y >= BOUNDS.up[0] && y <= BOUNDS.up[1];
export function pasted(scene, n, i, piece, whose = null) {
  if (piece.rows) {
    const [by] = [[1, 0], [-1, 0], [0, 0]].filter(([x]) => piece.rows.every(({ steps }) => steps.every(step => step.gone || isWithin([placeIn(step)[0] + x, 0]))));
    const its = piece.rows.map(row => ({ ...row, steps: row.steps.map(step => (step.gone ? step : { ...step, at: [tidy(placeIn(step)[0] + by[0]), placeIn(step)[1]] })) }));
    return done(scene, { ...scene, rows: [...scene.rows, ...its] }, { rows: its.map((_, k) => scene.rows.length + k) });
  }
  let row = scene.rows[n];
  const { from, steps } = piece, self = isSelf(row), first = steps.find(step => !step.gone), here = lookFrom(row, i), base = placeIn(here);
  const isAlike = view => !steps.some(step => step.pic !== undefined && viewIn(step) === view) || !row[view] || isOneBase(row[view].on, from[view].on);
  const isWhole = isSelf(from) === self && (!self || (piece.whose === whose && VIEWS.every(isAlike)));
  // (The first one lands where the row is, the others go on from there as they did from the first one.)
  const to = step => ({ at: placeIn(step).map((v, axis) => tidy(v - placeIn(first)[axis] + base[axis])) });
  if (first && !steps.every(step => step.gone || isWithin(to(step).at))) return refused(scene, 'far');
  let last = here;
  const next = !isWhole ? steps.map(step => (last = { ...last, ...(!step.gone && to(step)), ms: step.ms })) : steps.map(step => (step.gone ? step : { ...step, ...to(step) }));
  if (isWhole) for (const view of self ? VIEWS : [null]) {
    const isHere = step => !step.gone && step.pic !== undefined && (!self || viewIn(step) === view), source = self ? from[view] : from, pics = [...new Set(next.filter(isHere).map(({ pic }) => pic))];
    if (!pics.length) continue;
    const got = joined(self ? row[view] ?? { ...source, colors: {}, follows: {}, pictures: [] } : row, pics.map(pic => source.pictures[pic]), source, { apart: true });
    if (!got) return refused(scene, 'colors');
    row = self ? { ...row, [view]: withBase(got.sheet, source.on) } : got.sheet;
    next.forEach((step, k) => { if (isHere(steps[k])) next[k] = { ...step, pic: got.pics[pics.indexOf(steps[k].pic)] }; });
  }
  if (isWhole && self && from.uses) row = { ...row, uses: Object.fromEntries(VIEWS.filter(view => from.uses[view] || row.uses?.[view]).map(view => [view, { ...from.uses[view], ...row.uses?.[view] }])) };
  return done(scene, withRow(scene, n, { ...row, steps: putAfter(row.steps, i, next) }), { i: i + 1, steps: next.map((_, k) => i + 1 + k), ...(!isWhole && { note: 'place' }) });
}
export function movement(scene, i, { view, on, colors, follows, back = false, pictures }) {
  const n = selfIn(scene), row = scene.rows[n], had = row[view];
  if (had && !isOneBase(had.on, on)) return refused(scene, 'drawn');
  const got = joined(had ?? { on, colors: {}, follows: {}, pictures: [] }, pictures.map(({ art, head }) => ({ art, ...(head && { head }) })), { colors, follows });
  if (!got) return refused(scene, 'colors');
  const all = pictures.map((_, k) => k), round = back ? [...all, ...all.slice(1, -1).reverse()] : all, look = without(row.steps[i], 'ms', 'glide', 'sit', 'joints', 'side', 'pic');
  const steps = round.map(k => ({ ...look, ms: pictures[k].ms, pic: got.pics[k], ...(view === 'side' && { side: true }) }));
  return done(scene, withRow(scene, n, { ...row, [view]: withBase(got.sheet, on), steps: putAfter(row.steps, i, steps) }), { i: i + 1, steps: steps.map((_, k) => i + 1 + k) });
}
