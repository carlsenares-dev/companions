// From a drawing in the pixel editor (its source: engine/made-source.js) to a companion's design.
//
//   const { design, notes, parts, skins, plays, letters, problem } = build(source, { name: 'Pebble' });
//
// The design is all the engine needs, and what the check of designs gives back unchanged (cleanDesign in
// engine/design-check.js). The same source always gives the same design. What a person painted is never changed:
// the parts that move are cut out of it, and at rest they're drawn where they were painted. In this order:
//
//   1. Eyes or legs that were added in one view, where the other has painted ones or some the engine can't show beside
//      them, are painted into their drawing, as they look at rest (alike). It grows by the rows and columns they need, up
//      to 48 (trim); what goes further than that is left out, with a note.
//      Every square of the drawing belongs to one thing: an eye, else an arm, a leg, a hanging part, else the body
//      (claimed, cutOut). All boxes are read from the drawing as it was painted.
//   2. Where an arm lay over the body, what is around it fills the gap; where it stuck out, nothing.
//   3. The engine draws legs and hanging parts behind the body. So a leg is only what's painted under the lowest row
//      of the rest, and a hanging part what isn't in the middle of the body: the other squares stay in the body. It
//      has one length for all legs, from the front and from the side: the lowest rows, as many as both views have.
//      What a view's legs have above those stays in its body too.
//   4. Empty edges go, and everything named in squares of the drawing moves along.
//   5. Eyes like one of the engine's own become that one, others stay painted and get letters of their own.
//   6. The side view, sizes, moves. In one that is made from the front, everything painted in its face turns with the eyes, by one
//      map of the front's columns, and a body under its head doesn't (sideFromFront). In one nobody drew, a painted arm goes toward
//      the front until it's off the eyes and the mouth, as far as its body goes ("armCol", "armColR").
//   7. The skins somebody made for it, each fitted to the body as it is now (skins.js).
//   8. The animations they drew for it, those that are picked, laid into all of that (plays.js). In "moves" everything is as if
//      they weren't picked, but for "idle" where only they are.
//
// problem: there is no design. "empty": less than 4 squares of the body are left, "flat": the body is only one row
// high or one column wide, "too-big": more than the engine takes, `what`: "legs", "arms", "hanging" or "all". The first two
// with `what`: "side" when it's the side somebody draws that has too little.
//
// notes, codes for what a person should know:
//   no-legs     it should have legs and has none: it moves like one without
//   legs-short  a leg doesn't come out under the body, so it stays part of it
//   legs-part   its legs are longer in one view than in the other: there only their lower part moves, the rest stays
//               part of the body
//   legs-cut    its legs don't all fit under it, or beside it: its drawing would be larger than one can be. A part of
//               them isn't there
//   hanging-in  a hanging part lies over the body, so it stays part of it
//   arms-out    an arm painted over the body is beside it at rest, or behind it further down, where that is seen: not where
//               the body has the arm's own color there
//   arms-height an arm begins lower than its body: it goes to its end
//   arms-far    an arm is further in, or further away, than it can be drawn
//   eyes-still  its eyes don't look around (they blink)
//   eyes-bare   all its eyes in front have the color of what's around them: there is nothing to blink with
//   side-bare   the same in a side that's drawn
//   side-gone   nothing is left of the body in a side without the face: its mouth is all of it
//   eyes-open   its eyes have too many colors to shut
//   eyes-cut    an added eye goes over the edge of the largest drawing there can be: what doesn't fit isn't there
//   side-legs   seen from the side it has the front's legs (none is known there, or none comes out under the body). Where a
//               person said that it has none there, it has none
//   side-arms   seen from the side it has the front's arm (none is known there; or it's a thin pair, which the engine always
//               shows, also where a person said that it has none there)
//   side-far, side-height   as arms-far and arms-height, for the arm of a side that's drawn
//   side-only   an arm marked in the side view stays part of the body: in front none is painted, or a thin pair
//   pick-<as>   a move that was picked ("walk", "travel" ...) doesn't work with this body
//
// skins: what a person should know of the skins they made for it, only of those with something: [{ id, again, colors, why }], see
// skins.js. Missing when it has none.
//
// plays: the same for the animations they drew for it, only of those that are picked and can't play: [{ id, why }], see plays.js.
// Missing when it has none.
//
// parts: what was worked out, in squares of the drawing as it was painted, for the outlines in an editor:
//   { front, side (null: not drawn) }, each { eyes, legs, arms, hanging: [box], turn: [[x, y] for each arm, in half
//   squares], head: { cols, top } }. Added parts aren't in it: addedIn has those.
//
// letters: what is painted and has only a color in the design, or a letter of its own there, with the letter it's painted in:
//   { legs: "G", iris: "K", white: "W" } for thin legs and eyes like one of the engine's, { "Â": "K" } for the letters of painted
//   eyes. Two letters can have the very same color, so the color doesn't say it.
//
// Each arm is the one that was painted: its size, its height, how far in it begins, where it turns, and whether it hangs down or
// points out. One that was painted going up from the body ("lift", goesUp) never turns: a raised arm would have what it holds upside
// down. Only what the right one has different is said twice (../arms.js). An added arm has its place in "row" and "at": in front
// "at" is how many columns further in than the drawing's edge it begins, in a side that's drawn by hand how many columns the one there
// is from the middle of its row. There "right" says nothing about places.

import { cleanName, isMadeId } from '../../engine/made-file.js';
import { COLOR_LETTERS, KEPT_LETTERS, MOVE_LETTERS, NEEDS } from '../../engine/design-check.js';
import { MADE_DEFAULTS, MADE_MOVES } from '../../engine/made-moves.js';
import { LARGEST, ONE, PAINT_LETTERS, partIn, same, SOME } from '../../engine/made-source.js';
import { armOf, armsInView, eachArm, nearColumn, rowOfArm } from '../../engine/arms.js';
import { partsOn, pickLines } from '../../engine/careful.js';
import * as looks from '../../engine/color.js';
import { buildCompanion } from '../../engine/rig.js';
import { lookFor } from '../../engine/skins.js';
import { asideOf, together } from '../arms.js';
import { AROUND, bodyUnder, headOf, lowestMouth, runs, spotsOf } from '../guess.js';
import { lettersUsed } from '../source.js';
import { playsOn } from './plays.js';
import { skinsOn } from './skins.js';

const EMPTY = '.', HOLE = '';                                  // HOLE: a square that was cut out
const SHARE = 0.85;                                            // how wide the side made from the front is
// What the engine takes (engine/design-check.js; a wide hanging part swings less, at most SWAY squares).
const MOST = { arm: [6, 16], leg: [8, 16], hanging: [16, 32], inset: 8, squares: 6000, shut: 64 }, SWAY = 2;
// Letters for painted eyes and for what was added: all of the check's but those that painting and moves use.
const EYE_LETTERS = [...COLOR_LETTERS].filter(ch => !PAINT_LETTERS.includes(ch) && !KEPT_LETTERS.includes(ch) && !MOVE_LETTERS.has(ch)).slice(0, 128);

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sum = list => list.reduce((a, b) => a + b, 0);
const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
const rowsOf = cells => cells.map(row => row.map(ch => ch || EMPTY).join(''));
const mirrored = art => art.map(row => [...row].reverse().join(''));
const equal = (a, b) => a.length === b.length && a.every((row, i) => row === b[i]);
const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const lightness = hex => { const [r, g, b] = channels(hex); return 0.3 * r + 0.59 * g + 0.11 * b; };
const darker = hex => `#${channels(hex).map(v => Math.round(v * 0.6).toString(16).padStart(2, '0')).join('')}`;   // (as the engine shuts an eye)

// The letter there is most of; of as many the one the drawing got first.
const order = new Map([...PAINT_LETTERS, ...EYE_LETTERS].map((ch, i) => [ch, i]));
function mostOf(letters) {
  const count = new Map();
  for (const ch of letters) count.set(ch, (count.get(ch) || 0) + 1);
  return [...count].reduce((best, one) => (!best || one[1] > best[1] || (one[1] === best[1] && order.get(one[0]) < order.get(best[0])) ? one : best), null)?.[0];
}
// Whether two that touch are one to a person: they look the same, or both are nearly black.
const seemsOne = (a, b) => looks.apart(a, b) < looks.ALIKE || Math.max(looks.lightness(a), looks.lightness(b)) < 0.3;
class Problem extends Error { constructor(problem, what) { super(problem); this.answer = { problem, ...(what && { what }) }; } }
// Too little on a side that somebody draws is said of the side: the front can be fine.
const ofSide = does => { try { return does(); } catch (e) { if (e instanceof Problem) e.answer.what ??= 'side'; throw e; } };

export function build(source, { name } = {}) {
  try { return made(source, cleanName(name) || 'Unnamed'); } catch (e) { if (e instanceof Problem) return e.answer; throw e; }
}

// The colors something is drawn in: { letter: color }. A letter that only an animation has is another thing's. What is painted here in its
// color would be that thing (letterOf).
const colorsDrawn = source => { const used = lettersUsed(source); return Object.fromEntries(Object.entries(source.colors).filter(([ch]) => used.has(ch))); };

function made(source, name) {
  const notes = new Set(), { kind } = source, letters = colorsDrawn(source), views = { front: source.front, side: source.side?.from === 'drawn' ? source.side : null };
  const asDrawn = { ...views }, mainColor = () => mainOfFront(asDrawn, kind, letters);
  alike(views, 'eyes', { front: 0, side: 0 }, letters, { mainColor, always: amongLegs(views.front, kind) || amongLegs(views.side, kind) });
  const { front, drawn, walks } = cutUp(views, kind, letters, notes);

  const arms = armsOf(front, drawn, letters, notes);
  if (drawn) ofSide(() => trim(drawn, arms?.near && { rows: rowsAtRest(arms.near), column: arms.near.edge }, walks, notes));
  trim(front, arms, walks, notes);
  const eyes = eyesOf(front, drawn, views, letters, notes);
  const legs = walks ? legsOf(front, drawn, letters, notes) : { style: 'none', length: kind === 'floats' ? source.height : 0 };
  const mouth = mouthOn(front, source.front);
  const side = source.faces ? turnedAsItIs(front, eyes, mouth) : drawn ? drawnSide(drawn, eyes, mouthOn(drawn, source.side)) : source.side?.from === 'plain' ? plainSide(front, mouth, eyes) : sideFromFront(front, mouth, eyes, legs, letters);
  if (source.side?.from === 'plain' && !side.art.some(row => row.some(ch => ch && ch !== EMPTY))) notes.add('side-gone');

  const body = { kind: 'art', art: rowsOf(front.art), palette: {}, eyes: eyes.fields, legs: legs.fields || legs, fit: 'careful', side: { art: rowsOf(side.art) } };
  if (source.faces) body.faces = 'right';
  if (arms) body.arms = armFields(arms, front, notes);
  // (An arm that isn't there from the side: one of empty squares.)
  if (drawn?.none.arms && body.arms?.style === 'block') body.arms.sideArt = Array(body.arms.length ?? 4).fill(EMPTY.repeat(body.arms.width ?? 2));
  const head = headIn(front, front.boxes);
  if (!isWhole(head, front)) body.head = head;
  if (mouth) body.mouths = [middleOf(mouth.box)];
  Object.assign(body.side, sideMarks(side, { front, drawn, near: arms?.near, arms: body.arms, legs, walks, notes }));
  const hanging = hangingFields(front, drawn);
  if (hanging.front) body.hanging = hanging.front;
  if (hanging.side) body.side.hanging = hanging.side;
  // What was painted in doesn't change its main color, which skins and "@main" go by.
  if (front.under || drawn?.under) { const main = mainColor(); if (lookFor({ body: { ...body, palette: letters } }).main !== main) body.main = Object.keys(letters).find(ch => letters[ch] === main); }
  body.palette = paletteOf(body, letters);

  const shapes = shapesOf(body, source.firm), moves = movesOf(source, body, walks ? 'legs' : kind === 'floats' ? 'floats' : 'noLegs', notes);
  if (squaresOf(body, shapes) > MOST.squares) throw new Problem('too-big', 'all');
  const own = source.skins && skinsOn(body, source.skins, source);
  const whole = { name, body, ...(shapes && { shapes }), outfits: ['head'], moves, ...(source.pointerOn && { does: { pointer: true } }), ...(own && { skins: own.skins }) };
  const played = source.plays && playsOn(whole, source);
  return { design: played ? played.design : whole, notes: [...notes], ...(own && { skins: own.notes }), ...(played && { plays: played.notes }), letters: { ...eyes.from, ...(legs.from && { legs: legs.from }) },
    parts: { front: outlines(front, source.front, arms?.pivots ?? [], head), side: drawn && outlines(drawn, source.side, arms?.sidePivots ?? [], side.head) } };
}

// Whether one of its added eyes is lower than the body of one with legs.
const amongLegs = (view, kind) => kind === 'legs' && view?.eyes.how === 'added' && view.eyes.at.some(([, r]) => r > claimed(view, { legs: true, arms: 2 }).low);
// Its views cut up, once legs that only one of them can show are painted in: { front, drawn (null without a side of its
// own), walks (whether it has legs) }.
function cutUp(views, kind, letters, notes) {
  const has = { legs: kind === 'legs', arms: 2 };
  // Limbs that only the side view has stay part of it. One arm is drawn there; a thin one points forward, whatever is
  // painted.
  const shown = piecesOf(views.front, claimed(views.front, has), 'arms'), sideArm = shown.length > 0 && !areThin(shown), bothAdded = [views.front, views.side].every(view => view?.arms.how === 'added'), hasAside = { ...has, arms: (sideArm || bothAdded) && 1 };
  if (views.side && kind === 'legs') alike(views, 'legs', { front: claimed(views.front, has).low + 1, side: claimed(views.side, hasAside).low + 1 }, letters);
  const whole = claimed(views.front, has), walks = kind === 'legs' && (whole.long > 0 || !!whole.added.legs), aside = views.side && claimed(views.side, { ...hasAside, legs: walks });
  const long = Math.max(whole.long, aside?.long ?? 0), length = whole.long && aside?.long ? Math.min(whole.long, aside.long) : long;   // (rows of legs)
  const front = cutOut(views.front, whole, length, notes), drawn = aside && ofSide(() => cutOut(views.side, aside, length, notes));
  if (drawn && !sideArm && views.side.arms.boxes?.length) notes.add('side-only');
  if (kind === 'legs' && !walks) notes.add('no-legs');
  if (long > length) notes.add('legs-part');
  return { front, drawn, walks };
}
// The color the engine takes as the main one: what there is most of in front, without anything that was added. (As it
// is before any of that is painted in, so that a part looks the same whether it's painted in or not.)
function mainOfFront({ front, side }, kind, letters) {
  const bare = view => (view?.eyes.how === 'added' ? { ...view, eyes: { how: 'none' } } : view);
  const { art, under } = cutUp({ front: bare(front), side: bare(side) }, kind, { ...letters }, new Set()).front;
  const own = rowsOf(under ? art.map((row, r) => row.map((ch, c) => (under[r][c] === EMPTY ? EMPTY : ch))) : art);
  return lookFor({ body: { kind: 'art', art: own, palette: letters, eyes: {} } }).main;
}

// ---------- 1: parts that were added in one view only ----------
// The engine shows a kind of part one way in both views: eyes of its own or painted ones, legs of one length and width.
// So where the other view has painted ones, or ones it can't show beside these, the added ones are painted into their
// view ({ front, side }, changed here; side: null when it isn't drawn). under: the row where each view's legs begin.
// always: also when the engine could show them (it has no place for its own eyes lower than the body).
// mainColor: gives what "@main" stands for.
function alike(views, part, under, letters, { mainColor, always = false } = {}) {
  const { front, side } = views, ours = front[part], theirs = side?.[part], added = q => q?.how === 'added';
  const isPainted = theirs?.boxes?.some(([c0, r0, c1, r1]) => side.art.slice(r0, r1 + 1).some(row => /[^.]/.test(row.slice(c0, c1 + 1))));
  const alone = added(ours) && added(theirs) ? !(part === 'eyes' ? eyeAside(ours, theirs) : same({ ...ours, cols: 0 }, { ...theirs, cols: 0 })) : added(theirs) || (added(ours) && isPainted);
  if (!alone && !always) return;
  if (added(ours)) views.front = paintedIn(front, part, 'front', under.front, letters, mainColor);
  if (added(theirs)) views.side = paintedIn(side, part, 'side', under.side, letters, mainColor);
}
// A view with its added eyes or legs as painted ones: the squares the engine draws of them at rest, each in the color it
// has there, and a box for each part. Eyes are painted over what is there, legs from the row `low` on where nothing is.
// The drawing gets the rows and columns they need, more than there may be too: trim leaves out what doesn't fit.
//   under   the drawing without them        size   how large it was, [columns, rows]
function paintedIn(view, part, turned, low, letters, mainColor) {
  const { art } = view, w = art[0].length, h = art.length, legs = part === 'legs', { squares, boxes } = asAdded(view, part, turned, low, letters, mainColor);
  const wide = Math.max(w, ...squares.map(q => q[0] + 1)), high = Math.max(h, ...squares.map(q => q[1] + 1)), under = range(0, high).map(r => (art[r] ?? '').padEnd(wide, EMPTY)), cells = under.map(row => [...row]);
  for (const [c, r, color] of squares) cells[r][c] = letterOf(color, letters);
  return { ...view, art: rowsOf(cells), under: view.under ?? under, size: view.size ?? [w, h], [part]: { how: 'painted', boxes: boxes.map(([c0, r0, c1, r1]) => [c0, Math.max(0, r0), Math.min(wide - 1, c1), legs ? high - 1 : Math.min(high - 1, r1)]) } };
}
// How a view's added eyes or legs look at rest, wherever they are: { squares: [[column, row, color]], boxes: one for each }.
function asAdded(view, part, turned, low, letters, mainColor) {
  const { how, ...fields } = view[part], { art } = view, w = art[0].length, h = art.length, legs = part === 'legs';
  const main = Object.values(fields).some(value => /^@.*main$/.test(value)) && mainColor();
  const body = { kind: 'art', art, palette: { ...letters, ...(main && { main }) }, ...(main && { main: 'main' }), fit: 'careful', eyes: { style: 'none', at: [] }, legs: { style: 'none', length: 0 }, [part]: fields }, look = lookFor({ body });
  const { px, L0, top, bottom } = buildCompanion({ body }, { view: legs ? turned : 'front', face: 1, bw: w, bh: h, leg: body.legs.length ?? 1, eyes: 'center', legs: 'stand', pace: 0 }, 0);
  // (Its pixels begin with the body's, one for each square. Legs are all there is under the body.)
  const drawn = legs ? px.filter(q => q[1] > bottom).map(([x, y, tag]) => [x - L0, y - bottom - 1 + low, tag]) : px.slice(art.join('').replaceAll(EMPTY, '').length).map(([x, y, tag]) => [x - L0, y - top, tag]);
  const squares = legs ? drawn.filter(([c, r]) => (art[r]?.[c] ?? EMPTY) === EMPTY) : drawn;
  const [ew, eh] = legs ? [fields.style === 'block' ? fields.width ?? 2 : 1, fields.length ?? 1] : eyeSize(fields), above = legs ? 0 : glowOver(fields);
  const places = legs ? fields.cols.map(c => [clamp(c, 0, w - 1), low]) : fields.at;
  return { squares: squares.map(([c, r, tag]) => [c, r, tag[0] === '#' ? tag : look.color(tag, 0, 0, 0)]), boxes: places.map(([c, r]) => [c, r - above, c + ew - 1, r + eh - 1]) };
}
// What was added to a view, for an editor that shows it over the drawing: { squares: [[column, row, color]], boxes: { eyes, legs,
// arms: [box] } }, in squares of the drawing, also beyond its edges. Arms begin at the edges of the body that is built, on one of
// its rows (stands: the first and the last of them); got: what build gave for this source. (In front the left one first; from
// the side the one that is seen.)
export function addedIn(source, name, got = null) {
  const view = name === 'front' ? source.front : source.side, boxes = {}, squares = [], more = {};
  // (With next to nothing colored there is no main color yet, and then it can be any.)
  const main = () => { try { return mainOfFront({ front: source.front, side: source.side?.from === 'drawn' ? source.side : null }, source.kind, { ...source.colors }); } catch (e) { if (e instanceof Problem) return Object.values(source.colors)[0] ?? '#000000'; throw e; } };
  const body = got?.design?.body, isOn = (c, r) => (view.art[r]?.[c] ?? EMPTY) !== EMPTY;
  if (view.arms.how === 'added' && body?.arms) {
    const { arms } = body, block = arms.style === 'block', aside = name === 'side', seen = aside ? body.side : body, wide = seen.art[0].length, thick = arm => (block ? arm.width : 2);
    const was = got.parts[name].head, { cols, top } = seen.head || { cols: [0], top: 0 }, dx = cols[0] - was.cols[0], dy = top - was.top;   // (how far it was moved)
    more.stands = [-dy, seen.art.length - 1 - dy];
    boxes.arms = (aside ? [armsInView(arms, true, 1).R] : eachArm(arms)).map(arm => {
      const c0 = (aside ? (block ? nearColumn(arms, arm, seen) : wide) : arm.which === 'L' ? (arm.at ?? 0) - thick(arm) : wide - (arm.at ?? 0)) - dx, r0 = rowOfArm(arms, arm, aside ? seen.armRow : undefined) - dy, long = block ? arm.length : 1;
      // (From the front they're behind the body.)
      for (let r = r0; r < r0 + long; r++) for (let c = c0; c < c0 + thick(arm); c++) if (block && aside ? true : !isOn(c, r)) squares.push([c, r, block && r - r0 >= arm.sleeve ? arm.hand ?? arm.color : arm.color]);
      return [c0, r0, c0 + thick(arm) - 1, r0 + long - 1];
    });
  }
  for (const part of ['legs', 'eyes']) if (view[part].how === 'added' && (part === 'eyes' || source.kind === 'legs')) {
    const low = part === 'legs' ? claimed(view, { legs: true, arms: name === 'front' ? 2 : 1 }).low + 1 : 0, own = asAdded(view, part, name, low, source.colors, main);
    boxes[part] = own.boxes;
    squares.push(...new Map(own.squares.map(one => [`${one[0]},${one[1]}`, one])).values());   // (the last one drawn there)
  }
  return { squares, boxes, ...more };
}
// The letter of a color; one that no letter has yet gets the next of those that are left.
function letterOf(color, letters) {
  const hex = color.toLowerCase(), letter = [...order.keys()].find(ch => letters[ch]?.toLowerCase() === hex) ?? EYE_LETTERS.find(ch => !letters[ch]);
  letters[letter] ??= hex;
  return letter;
}

// ---------- 1 to 3: cutting the drawing up ----------
const FIRST = ['eyes', 'arms', 'legs', 'hanging'];             // whose a square in two boxes is

// Which part each painted square of a view belongs to. has: its legs or not, and how many arms.
//   whose     rows of { part, i }, null for the body's and for empty ones
//   added     the parts that aren't in the drawing
//   boxesOf   the boxes of a part that count
//   low       the last row of the body and what hangs from it: legs begin under it
//   long      how many rows its legs go down from there, 0 without any
function claimed(view, has) {
  const h = view.art.length, w = view.art[0].length, whose = Array.from({ length: h }, () => Array(w).fill(null)), added = {};
  // (From the side one arm is drawn, the first; another one stays part of the body.)
  const boxesOf = part => ((view[part].how === 'auto' || view[part].how === 'painted') && has[part] !== false ? view[part].boxes.slice(0, part === 'arms' ? has.arms : undefined) : []);
  for (const part of FIRST) if (view[part].how === 'added' && has[part] !== false) added[part] = view[part];
  if (added.legs) added.legs = { ...added.legs, cols: added.legs.cols.map(c => clamp(c, 0, w - 1)) };   // (as the engine places them)
  for (const part of FIRST) boxesOf(part).forEach(([c0, r0, c1, r1], i) => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (view.art[r][c] !== EMPTY) whose[r][c] ??= { part, i };
  });
  // A leg is what's painted under the lowest row of the body and of what hangs from it.
  const under = (added.hanging?.parts || []).map(({ at, art }) => at[1] + art.length - 1);
  let low = Math.max(-1, ...under);
  whose.forEach((row, r) => { if (row.some((one, c) => view.art[r][c] !== EMPTY && one?.part !== 'legs' && one?.part !== 'arms')) low = Math.max(low, r); });
  return { whose, added, boxesOf, low, long: Math.max(0, whose.findLastIndex(row => row.some(one => one?.part === 'legs')) - low) };
}
// What was cut out of a view as a part, { box, art, turn, over, lift }: box around its squares, which can be fewer than were marked.
// over: whether the body has other colors now where an arm was painted over it.
function piecesOf(view, { whose, boxesOf }, part, overs) {
  return boxesOf(part).flatMap((box, i) => {
    const mine = (r, c) => whose[r][c]?.part === part && whose[r][c].i === i, cells = [];
    for (let r = box[1]; r <= box[3]; r++) for (let c = box[0]; c <= box[2]; c++) if (mine(r, c)) cells.push([c, r]);
    if (!cells.length) return [];                              // nothing is painted there
    const cs = cells.map(q => q[0]), rs = cells.map(q => q[1]), tight = [Math.min(...cs), Math.min(...rs), Math.max(...cs), Math.max(...rs)];
    const turn = view[part].turn?.[i] ?? null;
    return [{ box: tight, turn, over: part === 'arms' && !!overs?.has(i), ...(part === 'arms' && { lift: goesUp(view, whose, cells, tight, turn) }),
      art: range(tight[1], tight[3] + 1).map(r => range(tight[0], tight[2] + 1).map(c => (mine(r, c) ? view.art[r][c] : EMPTY)).join('')) }];
  }).sort((a, b) => a.box[0] - b.box[0] || a.box[1] - b.box[1]);
}
// Whether an arm was painted going up from the body: more than half of its squares are above the row it hangs on. That is the
// row of its dot, if a person put one there. Else the highest row that has the body beside it (none: its top), so an arm that lies
// along the body from its top down hangs, whatever its colors. Only what it holds up doesn't count: heldUp gives the row of the hand.
function goesUp(view, whose, cells, [, top, , low], turn) {
  const { art } = view, isBody = (c, r) => (art[r][c] ?? EMPTY) !== EMPTY && (!whose[r][c] || whose[r][c].part === 'eyes');
  const beside = cells.flatMap(([c, r]) => [-1, 1].filter(to => isBody(c + to, r)).map(to => ({ c, r, to, ch: art[r][c] })));
  const row = turn ? Math.min(low, Math.floor(turn[1] / 2)) : heldUp(view, isBody, cells, beside) ?? Math.min(...(beside.length ? beside.map(q => q.r) : [top]));
  return 2 * cells.filter(q => q[1] < row).length > cells.length;
}
// The row of the hand of an arm that holds something against its head, null where that isn't certain. beside: its squares that have
// the body beside them, on the side `to`. Its hand is the first that goes on into the body in the same color. What touches the body
// above that, all in other colors, is something it holds
//   - when it touches the face (up to the chin) and further down is off the body before the hand comes, as beside a neck. Without
//     eyes nobody knows the face: then only when the hand reaches out from under it, too.
//   - when it lies along the body all the way down to the hand, only if the hand is painted on the body as a spot of its own (one
//     that goes all the way through is a belt), and if there are eyes, only from beside those to the chin at most.
function heldUp(view, isBody, cells, beside) {
  const { art } = view, joins = beside.filter(({ c, r, to, ch }) => art[r][c + to] === ch), hand = joins.reduce((a, b) => (b.r < a.r ? b : a), joins[0]), above = hand ? beside.filter(q => q.r < hand.r) : [];
  if (!above.length || above.some(q => q.ch === hand.ch)) return null;
  const { c, r: row, to, ch } = hand, face = faceRows(view), rows = new Set(above.map(q => q.r)), high = Math.min(...rows), isOff = range(high, row).some(r => !rows.has(r));
  if (isOff && (face ? high <= face.chin : !cells.some(q => q[0] === c && q[1] === row - 1))) return row;
  if (face && (high > face.eyes || row - 1 > face.chin)) return null;
  const last = Math.max(...joins.filter(q => q.c === c && q.to === to).map(q => q.r)), isIts = (c, r) => isBody(c, r) && art[r][c] === ch, ends = c => isIts(c, row) && !isIts(c, row - 1) && !(last + 1 < art.length && isIts(c, last + 1));
  let end = c + to;
  while (ends(end)) end += to;
  return end !== c + to && isBody(end, row) ? row : null;
}
// The last row of a view's eyes, and of its face: that of its mouth, without one as far under the eyes as those are high. Null
// without eyes.
function faceRows(view) {
  const { how, at, boxes = [] } = view.eyes, all = how === 'added' ? at.map(([, r]) => [r, r + eyeSize(view.eyes)[1] - 1]) : boxes.map(box => [box[1], box[3]]);
  if (!all.length) return null;
  const top = Math.min(...all.map(q => q[0])), eyes = Math.max(...all.map(q => q[1]));
  return { eyes, chin: chinOf(top, eyes, partIn(view, 'mouth').boxes?.[0]) };
}
const chinOf = (top, low, mouth) => (mouth ? mouth[3] : 2 * low - top + 1);
// Everything read from one view, in its own squares until trim moves it:
//   art       the body, its eyes in it, as rows of letters
//   base      the same with what is under the eyes
//   eyes, arms, legs, hanging   what was cut out: { box, art } (eyes: only looked at)
//   added, low   as above, but its legs are only the last `length` rows: what they have above those is the body's
//   under   as in paintedIn, if something was
//   none    whether a person said that it has no legs or arms here
//   must    the last column and row there has to be room for: what's further is a leg's above those rows, or goes over
//           the edge of its drawing
function cutOut(view, claim, length, notes) {
  const { whose, added } = claim, low = claim.low + Math.max(0, claim.long - length), legs = new Set(), out = new Set();
  whose.forEach((row, r) => row.forEach((one, c) => {
    if (one?.part !== 'legs') return;
    legs.add(one.i);
    if (r > claim.low) out.add(one.i);
    if (r <= low) row[c] = null;
  }));
  if (out.size < legs.size) notes.add('legs-short');

  const art = whose.map((row, r) => row.map((one, c) => (one && one.part !== 'eyes' ? HOLE : view.art[r][c])));
  const isEye = (r, c) => whose[r]?.[c]?.part === 'eyes';
  const holes = art.flatMap((row, r) => row.flatMap((ch, c) => (ch === HOLE ? [{ c, r, one: whose[r][c], over: covered(art, r, c) }] : []))), hung = new Map(), overs = new Set();
  for (const { c, r, one, over } of holes) {
    if (one.part === 'hanging') hung.set(one.i, hung.get(one.i) || !over);
    if (!over) art[r][c] = EMPTY;
    else if (one.part === 'hanging') { art[r][c] = view.art[r][c]; whose[r][c] = null; }
  }
  if ([...hung.values()].includes(false)) notes.add('hanging-in');
  fillHoles(art, isEye);
  for (const { c, r, one, over } of holes) if (over && one.part === 'arms' && art[r][c] !== view.art[r][c]) overs.add(one.i);
  const pieces = Object.fromEntries(FIRST.map(part => [part, piecesOf(view, claim, part, overs)]));

  const { size = [view.art[0].length, view.art.length] } = view, under = view.under && art.map((row, r) => row.map((_, c) => view.under[r]?.[c] ?? EMPTY)), before = (r, c) => under[r][c];   // (what was painted, where added parts are painted in now)
  if (sum(art.map((row, r) => row.filter((ch, c) => ch !== EMPTY && (!under || before(r, c) !== EMPTY)).length)) < 4) throw new Problem('empty');
  const base = art.map((row, r) => row.map((ch, c) => (!isEye(r, c) ? ch : under && before(r, c) !== EMPTY ? before(r, c) : HOLE)));
  fillHoles(base, undefined, mainOf(art));                     // (one that is all eye shuts it in its main color)
  return { art, base, ...pieces, added, low, under, none: { legs: view.legs.how === 'none', arms: view.arms.how === 'none' }, must: [size[0] - 1, Math.min(claim.low, size[1] - 1)], boxes: pieces.eyes.map(eye => eye.box), head: view.head || null, dx: 0, dy: 0 };
}
// Whether a square that was cut out lay over the body: there is body on both sides of it, across or up and down.
function covered(art, r, c) {
  const body = (dr, dc) => {
    let y = r, x = c;
    do { y += dr; x += dc; } while (art[y]?.[x] === HOLE);
    return art[y]?.[x] !== undefined && art[y][x] !== EMPTY;
  };
  return (body(0, -1) && body(0, 1)) || (body(-1, 0) && body(1, 0));
}
// Gives every hole the color most squares around it have, from its edge inwards. What has nothing around it gets the
// drawing's main color, or `main` where nothing else is left. skip: squares whose color doesn't count.
function fillHoles(art, skip = () => false, main = null) {
  let holes = art.flatMap((row, r) => row.flatMap((ch, c) => (ch === HOLE ? [[c, r]] : [])));
  while (holes.length) {
    const found = holes.map(([c, r]) => mostOf(AROUND.flatMap(([dc, dr]) => { const ch = art[r + dr]?.[c + dc]; return ch && ch !== EMPTY && !skip(r + dr, c + dc) ? [ch] : []; })));
    if (!found.some(Boolean)) { const color = mainOf(art, skip) ?? mainOf(art) ?? main ?? EMPTY; for (const [c, r] of holes) art[r][c] = color; return; }
    holes.forEach(([c, r], i) => { if (found[i]) art[r][c] = found[i]; });
    holes = holes.filter((_, i) => !found[i]);
  }
}
const mainOf = (art, skip = () => false) => mostOf(art.flatMap((row, r) => row.filter((ch, c) => ch && ch !== EMPTY && !skip(r, c))));

// ---------- 4: empty edges ----------
// Leaves out the empty rows and columns around the body, and adds the ones its parts need: legs and hanging parts lie
// inside the drawing's columns, hanging parts inside its rows. What goes further than it must (view.must) is left out where the
// drawing would be too large with it. Afterwards all of the view is in squares of the new drawing; dx, dy: how far it moved.
function trim(view, arms, walks, notes) {
  const { art, base, added, must } = view, w = art[0].length, solid = art.flatMap((row, r) => row.flatMap((ch, c) => (ch !== EMPTY ? [[c, r]] : [])));
  const cs = solid.map(q => q[0]), rs = solid.map(q => q[1]), box = [Math.min(...cs), Math.min(...rs), Math.max(...cs), Math.max(...rs)];
  if (box[0] === box[2] || box[1] === box[3]) throw new Problem('flat');
  const [, first, , last] = box, legs = walks ? view.legs : [], all = [box[2], box[3]];   // (all: the last column and row of all there is)
  // The body's own last row, also when nothing is painted in it: a leg can have a gap there.
  if (legs.length) { all[0] = Math.max(all[0], ...legs.map(leg => leg.box[2])); all[1] = Math.max(all[1], view.low); }
  box[2] = Math.min(box[2], must[0]);
  box[3] = Math.min(box[3], must[1]);
  let much = null;                                             // (the first part it gets too big with)
  const hold = (c0, r0, c1, r1, what) => {
    box[0] = Math.min(box[0], c0); box[1] = Math.min(box[1], r0); box[2] = Math.max(box[2], c1); box[3] = Math.max(box[3], r1);
    if (box[2] - box[0] >= LARGEST || box[3] - box[1] >= LARGEST) much ??= what;
  };
  for (const { box: [c0, r0, c1, r1] } of view.hanging) hold(c0, r0, c1, r1, 'hanging');
  for (const { at: [c, r], art: rows } of added.hanging?.parts || []) hold(c, r, c + rows[0].length - 1, r + rows.length - 1, 'hanging');
  for (const { box: [c0, , c1] } of legs) hold(c0, box[1], Math.min(c1, must[0]), box[3], 'legs');
  if (walks) for (const c of added.legs?.cols || []) hold(c, box[1], Math.min(w - 1, c + (added.legs.width ?? 1) - 1), box[3], 'legs');
  // An added eye beside the body or over it stays where it is. (Legs begin right under the body.)
  if (added.eyes) for (const [c, r] of added.eyes.at) hold(c, clamp(r - glowOver(added.eyes), 0, box[3]), Math.min(w, c + eyeSize(added.eyes)[0]) - 1, walks ? box[3] : r, 'eyes');
  // An arm that goes higher than the body keeps its place, one that goes lower too: then the body isn't on the ground.
  if (arms?.rows) hold(box[0], arms.rows[0], box[2], walks ? box[3] : arms.rows[1], 'arms');
  if (much) throw new Problem('too-big', much);
  hold(box[0], box[1], Math.min(Math.max(box[2], all[0]), box[0] + LARGEST - 1), Math.min(Math.max(box[3], all[1]), box[1] + LARGEST - 1));
  roomFor(view, box, legs, notes);
  view.high = Math.min(last, box[3]) - first + 1;              // rows of the body alone
  // Arms that begin as far in on both sides of the body do so in its drawing too: it gets empty columns where something else
  // sticks out on one side.
  if (arms?.left && arms.right && arms.left.edge - Math.min(...cs) === Math.max(...cs) + 1 - arms.right.edge) {
    const left = arms.left.edge - box[0], right = box[2] + 1 - arms.right.edge;
    if (box[2] - box[0] + 1 + Math.abs(left - right) <= LARGEST) hold(box[0] - Math.max(0, right - left), box[1], box[2] + Math.max(0, left - right), box[3], 'arms');
  }
  // The engine draws nothing narrower than 4 columns.
  const more = Math.max(0, 4 - (box[2] - box[0] + 1));
  hold(box[0] - Math.floor(more / 2), box[1], box[2] + Math.ceil(more / 2), box[3]);
  // The arm of a side view begins inside its drawing, so one that begins behind the body or in front of it gets empty columns up
  // to there, as many as there is room for. (stands: where legs that nobody drew there go, the first column and how many.)
  const [from, till] = [box[0], box[2]];
  if (arms?.column !== undefined) { const c0 = Math.max(Math.min(from, arms.column), till - LARGEST + 1); hold(c0, box[1], Math.min(Math.max(till, arms.column), c0 + LARGEST - 1), box[3]); }
  view.stands = [from - box[0], till - from + 1];
  const wide = box[2] - box[0] + 1, high = box[3] - box[1] + 1;
  const cut = rows => range(box[1], box[3] + 1).map(r => range(box[0], box[2] + 1).map(c => rows[r]?.[c] ?? EMPTY));
  const moved = ([c0, r0, c1, r1]) => [c0 - box[0], r0 - box[1], c1 - box[0], r1 - box[1]];
  Object.assign(view, { art: cut(art), base: cut(base), dx: -box[0], dy: -box[1], low: view.low - box[1], boxes: view.boxes.map(moved) });
  for (const part of FIRST) view[part] = view[part].map(piece => ({ ...piece, box: moved(piece.box) }));
  view.top = view.art.findIndex(row => row.some(ch => ch !== EMPTY));   // the body's first row
  if (view.head) view.head = { cols: view.head.cols.map(c => clamp(c - box[0], 0, wide - 1)), top: clamp(view.head.top - box[1], 0, high - 1) };
}
// Leaves out what isn't in the box: its legs begin under it then, and eyes end at its edge. (Legs may stick out of a
// drawing at its sides, but not what stays in the body of longer ones. The engine has none that begins right of the last
// column: what is left of one behind another there gets empty columns first.)
function roomFor(view, [, , right, low], legs, notes) {
  const isOut = (c, r) => c > right || r > low, isEye = (c, r) => view.boxes.some(([c0, r0, c1, r1]) => c >= c0 && c <= c1 && r >= r0 && r <= r1);
  view.art.forEach((row, r) => row.forEach((ch, c) => { if (ch !== EMPTY && isOut(c, r)) notes.add(isEye(c, r) ? 'eyes-cut' : 'legs-cut'); }));
  view.boxes = view.boxes.map(([c0, r0, c1, r1]) => [c0, r0, Math.min(c1, right), Math.min(r1, low)]);
  if (!legs.length) return;
  const up = Math.max(0, view.low - low);
  if (up) notes.add('legs-cut');
  view.low -= up;
  view.legs = legs.map(({ box: [c0, r0, c1, r1], art, ...leg }) => {
    const more = Math.max(0, c0 - right);
    return { ...leg, box: [c0 - more, r0 - up, c1, r1 - up], art: art.map(row => EMPTY.repeat(more) + row) };
  });
}
// What a view shows of the parts that were found, in squares of the drawing as it was painted (source: that view).
function outlines(view, source, pivots, head) {
  const back = ([c0, r0, c1, r1]) => [c0 - view.dx, r0 - view.dy, c1 - view.dx, r1 - view.dy];
  const boxes = Object.fromEntries(FIRST.map(part => [part, source[part].how === 'added' ? [] : view[part].map(piece => back(piece.box))]));
  return { ...boxes, turn: pivots, head: { cols: head.cols.map(c => c - view.dx), top: head.top - view.dy } };
}

// ---------- arms ----------
// An arm as the engine takes it: hanging down, its inner side on the left (the right arm). It turns at the middle of a
// square as wide as it is at its top, or where a person put the dot (then it gets empty squares around it). across: it was
// painted pointing out, so that's how it's held at rest. lift: it was painted going up, so it never turns (engine/arms.js), and
// its dot says nothing about how it's drawn.
function limbOf({ box: [c0, r0, c1, r1], art, turn, over, lift }, left) {
  const wide = c1 - c0 + 1, long = r1 - r0 + 1, across = wide > long, rows = left ? mirrored(art) : art;
  const hanging = across ? range(0, wide).map(k => range(0, long).map(j => rows[long - 1 - j][k]).join('')) : rows;
  const [w, n] = across ? [long, wide] : [wide, long], arm = { left, across, w, n, art: hanging, box: [c0, r0, c1, r1], turn, over, lift };
  if (turn && !lift) {
    const inward = left ? 2 * (c1 + 1) - turn[0] : turn[0] - 2 * c0;                 // in half squares, from its inner and its top edge
    const [x, y] = across ? [2 * (r1 + 1) - turn[1], inward] : [inward, turn[1] - 2 * r0];
    arm.x = clamp(x, Math.max(0, 2 * w - MOST.arm[0]), Math.min(2 * w, MOST.arm[0]));
    arm.y = clamp(y, 0, MOST.arm[0]);
    arm.need = Math.max(arm.x, 2 * w - arm.x, arm.y);
  }
  return arm;
}
// Its squares in a drawing `width` wide, and where the engine has to put that: edge, the column its inner side is at
// (for a left arm the one after it), and its row. own: the same column for its own squares.
function fitted(arm, width) {
  const { left, across, w, art, box: [c0, r0, c1, r1], need } = arm;
  const inner = need ? Math.floor((width - arm.x) / 2) : 0, top = need ? Math.floor((width - arm.y) / 2) : 0, outer = Math.max(0, width - w - inner);
  const rows = [...Array(top).fill(EMPTY.repeat(width)), ...art.map(row => (EMPTY.repeat(inner) + row + EMPTY.repeat(outer)).slice(0, width))];
  const out = across ? top : inner;                            // how many empty squares are on its inner side as it was painted
  const row = across ? r1 + inner - width + 1 : r0 - top;
  return { rows, edge: left ? c1 + 1 + out : c0 - out, own: left ? c1 + 1 : c0, row };
}
// From which row to which its squares are at rest.
const rowsAtRest = ({ row, rows, across, width }) => {
  const solid = across ? range(0, width).filter(k => rows.some(text => text[width - 1 - k] !== EMPTY)) : rows.flatMap((text, r) => (/[^.]/.test(text) ? [r] : []));
  return [row, row + (solid.at(-1) ?? 0)];
};
// One row of two squares in one color is what the engine calls a stick arm; it keeps pointing out. Both have to be one, or the only one.
const areThin = arms => arms.length > 0 && arms.every(({ box: [c0, r0, c1, r1], art, turn }) => !turn && r0 === r1 && c1 === c0 + 1 && art[0][0] === art[0][1]);
// Each arm and the one seen from the side (near), still in squares of the drawing as it was painted; null without arms.
function armsOf(front, drawn, colors, notes) {
  if (front.added.arms) {
    if (drawn && !drawn.added.arms && !(drawn.none.arms && front.added.arms.style === 'block')) notes.add('side-arms');
    return { added: front.added.arms };
  }
  if (!front.arms.length) return null;
  const middle = q => (q.box[0] + q.box[2]) / 2, solid = front.art.flatMap(row => row.flatMap((ch, c) => (ch !== EMPTY ? [c] : []))), centre = (Math.min(...solid) + Math.max(...solid)) / 2;
  const [one, two] = front.arms, thin = areThin(front.arms), fit = (arm, width = Math.max(arm.w, arm.need || 0)) => {
    if (arm.w > MOST.arm[0]) throw new Problem('too-big', 'arms');
    const got = { ...arm, ...fitted(arm, width), width };
    if (got.rows.length > MOST.arm[1]) throw new Problem('too-big', 'arms');
    return { ...got, length: got.rows.length, ...(thin && { color: colors[arm.art[0][0]] }) };
  };
  const arms = [limbOf(one, two ? true : middle(one) <= centre), ...(two ? [limbOf(two, false)] : [])].map(arm => fit(arm)), [first] = arms;
  let near = drawn?.arms.length ? limbOf(drawn.arms[0], false) : null;
  if (near) {
    // (As large as the first arm where it fits into that: one size does for both.)
    const same = near.w <= first.width && (near.need || 0) <= first.width && fitted(near, first.width).rows.length <= first.length;
    near = same ? { ...fit(near, first.width), length: first.length } : fit(near);
  }
  if (drawn && !near && (thin || !drawn.none.arms)) notes.add('side-arms');
  // The body is in front of an arm at rest: one painted over it goes out to the body's edge beside its top. That's the end of the
  // stretch it touches with its inner side, or lies in: what comes after a gap (a tail) isn't in front of it.
  if (arms.some(arm => arm.over)) notes.add('arms-out');
  for (const arm of arms) {
    const [c0, , c1] = arm.box, all = runs(rowsOf([front.art[clamp(arm.row, 0, front.art.length - 1)]])[0]), on = (from, to) => all.find(([a, b]) => a <= to && b >= from);
    const run = on(arm.own - 1, arm.own) ?? on(c0, c1), edge = !run ? arm.own : arm.left ? run[0] : run[1] + 1;
    if (arm.left ? edge < arm.own : edge > arm.own) { arm.edge += edge - arm.own; notes.add('arms-out'); }
  }
  const turns = arm => arm.turn || turnOf(arm.box, arm.left), rows = arms.map(rowsAtRest);
  return { left: arms.find(arm => arm.left) || null, right: arms.find(arm => !arm.left) || null, thin, near, rows: [Math.min(...rows.map(q => q[0])), Math.max(...rows.map(q => q[1]))], pivots: arms.map(turns), sidePivots: near ? [turns(near)] : [] };
}
// Where an arm turns by itself, in half squares: the middle of a square at its top, or at its inner end when it points out.
export function turnOf([c0, r0, c1, r1], left) {
  const wide = c1 - c0 + 1, long = r1 - r0 + 1, thick = Math.min(wide, long);
  return [wide <= long ? c0 + c1 + 1 : left ? 2 * (c1 + 1) - thick : 2 * c0 + thick, 2 * r0 + thick];
}
// The rows of an arm as they are at rest: one that is held out points forward (or to the right).
const heldAtRest = ({ rest, rows, width }) => (rest === 'hold' ? range(0, width).map(k => rows.map(text => text[width - 1 - k]).join('')) : rows);
const longAs = (rows, length, width) => [...rows, ...Array(Math.max(0, length - rows.length)).fill(EMPTY.repeat(width))];
const placed = (arms, dy, high) => ({ ...arms, row: clamp(arms.row + dy, 0, high - 1) });
function armFields(arms, front, notes) {
  const high = front.art.length, wide = front.art[0].length;
  if (arms.added) { const { how, right, ...fields } = arms.added; return { ...placed(fields, front.dy, high), ...(right && { right: right.row === undefined ? right : placed(right, front.dy, high) }) }; }
  const { left, right, near, thin } = arms;
  const own = arm => {
    if (!arm) return null;
    const row = arm.row + front.dy, inset = arm.left ? arm.edge + front.dx : wide - arm.edge - front.dx, got = { row: clamp(row, 0, high - 1), at: clamp(inset, -MOST.inset, MOST.inset) };
    if (got.at !== inset) notes.add('arms-far');
    if (got.row !== row) notes.add('arms-height');
    return { ...got, ...(thin ? { color: arm.color } : { width: arm.width, length: arm.length, ...(arm.across && { rest: 'hold' }), ...(arm.lift && { lift: true }) }) };
  };
  if (thin) return together({}, own(left), own(right));
  // The engine draws `art` for the first arm, mirrored if that's the left one, and `artR` for a right one that differs.
  const [first, other] = left && right ? [left, right] : [left ?? right, null], alike = !other || equal(first.rows, other.rows), rest = arm => (arm.across ? 'hold' : 'side');
  const aside = near && { ...(near.width !== first.width && { width: near.width }), ...(near.length !== first.length && { length: near.length }), ...(near.across !== first.across && { rest: rest(near) }), ...(near.lift !== first.lift && { lift: near.lift }) };
  return { ...together({ style: 'block' }, own(left), own(right), { alike }), art: first.rows, ...(!alike && { artR: other.rows }), ...(near && { sideArt: longAs(near.rows, near.length, near.width) }), ...(aside && Object.keys(aside).length && { side: aside }) };
}

// ---------- legs ----------
// The legs' drawings, all `width` wide and `length` long from the row under the body on.
function legPieces(view) {
  const top = view.low + 1, length = Math.max(...view.legs.map(leg => leg.box[3])) - view.low, width = Math.max(...view.legs.map(leg => leg.box[2] - leg.box[0] + 1));
  return { length, width, cols: view.legs.map(leg => leg.box[0]), arts: view.legs.map(({ box: [, r0], art }) => [...Array(r0 - top).fill(EMPTY.repeat(art[0].length)), ...art]) };
}
const asWide = (art, width) => art.map(row => row.padEnd(width, EMPTY));
// Whether the engine, with one drawing for all legs, would show these: as drawn on the left half, mirrored on the right.
const oneForAll = arts => arts.every((art, i) => equal(art, i >= arts.length / 2 ? mirrored(arts[0]) : arts[0]));

function legsOf(front, drawn, colors, notes) {
  if (front.added.legs) {
    const { how, ...fields } = front.added.legs, cols = fields.cols.map(c => c + front.dx);
    const own = drawn?.added.legs ? drawn.added.legs.cols.map(c => c + drawn.dx) : null;
    if (drawn && !drawn.added.legs && !drawn.none.legs) notes.add('side-legs');
    return { fields: { ...fields, cols }, cols, side: own, width: fields.width ?? (fields.style === 'block' ? 2 : 1) };
  }
  const { length, cols, arts: painted, width: wide } = legPieces(front), sides = drawn?.legs.length ? legPieces(drawn) : null, width = Math.max(wide, sides?.width ?? 0);
  if (width > MOST.leg[0] || length > MOST.leg[1]) throw new Problem('too-big', 'legs');
  if (drawn && !sides && !drawn.none.legs) notes.add('side-legs');
  const arts = painted.map(art => asWide(longAs(art, length, art[0].length), width)), one = arts[0][0][0];
  const turned = sides?.arts.map(art => asWide(longAs(art, length, art[0].length), width));   // (as long as in front: cutOut)
  const single = oneForAll(arts), shown = i => (single ? (i >= turned.length / 2 ? mirrored(arts[0]) : arts[0]) : arts[i % arts.length]);
  const sideArt = !turned || turned.every((art, i) => equal(art, shown(i))) ? null : turned.every(art => equal(art, turned[0])) ? turned[0] : turned;
  const stick = width === 1 && length <= 2 && !sideArt && one !== EMPTY && arts.every(art => art.every(row => row === one));
  return { cols, side: sides?.cols ?? null, width, ...(stick && { from: one }), fields: stick ? { cols, color: colors[one], ...(length > 1 && { length }) }
    : { style: 'block', cols, width, length, art: single ? arts[0] : arts, ...(sideArt && { sideArt }) } };
}
// The columns of its legs in a side view `w` wide: about where they are in front, none in a column of another, with
// a square between them where there is room. When they don't all fit, only as many as do.
function legsAside(cols, width, from, w) {
  const n = Math.min(cols.length, Math.max(1, Math.floor(w / width))), gap = w - n * width >= n - 1 ? 1 : 0, out = [];
  const wanted = n === cols.length ? cols : range(0, n).map(i => cols[Math.round(i * (cols.length - 1) / Math.max(1, n - 1))]);
  for (const c of [...wanted].sort((a, b) => a - b)) out.push(Math.max(Math.round(c * w / from), out.length ? out.at(-1) + width + gap : 0));
  for (let i = n - 1, most = w - width; i >= 0; i--) { out[i] = Math.max(0, Math.min(out[i], most)); most = out[i] - width - gap; }
  return out;
}

// ---------- hanging parts ----------
const hangsOf = view => [...view.hanging.map(({ box, art }) => ({ at: [box[0], box[1]], art })), ...(view.added.hanging?.parts || []).map(({ at, art }) => ({ at: [at[0] + view.dx, at[1] + view.dy], art }))];
function hangingFields(front, drawn) {
  const parts = hangsOf(front), own = drawn && hangsOf(drawn), all = [...parts, ...(own || [])];
  if (all.some(({ art }) => art[0].length > MOST.hanging[0] || art.length > MOST.hanging[1])) throw new Problem('too-big', 'hanging');
  if (!all.length) return {};
  const { turn: wanted = 8, every } = front.added.hanging || {}, widest = Math.floor(Math.asin(Math.min(1, SWAY / Math.max(...all.map(({ art }) => art[0].length)))) * 180 / Math.PI);
  const turn = Math.min(wanted, widest);
  // (How far they swing is written once, at the front, also when only the side view has any.)
  return { ...((parts.length || turn !== 8) && { front: { parts, ...(turn !== 8 && { turn }), ...(every && { every }) } }), ...(own && (parts.length || own.length) && { side: { parts: own } }) };
}

// ---------- 5: eyes ----------
// An eye without the squares around it that have the color of what's under it: { box, cells: rows of letters }.
function eyeIn(view, [c0, r0, c1, r1]) {
  const bare = (r, c) => view.art[r][c] === view.base[r][c], row = r => range(c0, c1 + 1).every(c => bare(r, c)), col = c => range(r0, r1 + 1).every(r => bare(r, c));
  const box = [c0, r0, c1, r1];
  if (range(r0, r1 + 1).every(row)) return { box, bare: true, cells: rowsOf(range(r0, r1 + 1).map(r => view.art[r].slice(c0, c1 + 1))) };
  while (row(r0)) r0++;
  while (row(r1)) r1--;
  while (col(c0)) c0++;
  while (col(c1)) c1--;
  return { box: [c0, r0, c1, r1], bare: false, cells: rowsOf(range(r0, r1 + 1).map(r => view.art[r].slice(c0, c1 + 1))) };
}
// The engine's own eyes, each with what it looks like at rest: (letters, width, height, which eye) -> the letter at a square.
// They become one only when that's exactly what was painted.
const OWN = {
  notch: { colors: [1], fits: (w, h) => w === 1 && h === 1, at: ([dark]) => () => dark },
  bead: { colors: [1, 2], fits: (w, h, n) => w <= 3 && h <= 4 && w * h > 1 && (h > 1 || n === 1), at: ([dark, pale]) => (r, c) => (r === 0 && c === 0 ? pale ?? dark : dark) },
  pupil: { colors: [2], fits: (w, h) => w === 2 && h === 2, at: ([dark, pale], w, h, i) => (r, c) => (r === 1 && c === (i === 0 ? 1 : 0) ? dark : pale) },
  block: { colors: [2], fits: (w, h) => w >= 2 && w <= 6 && h === 1, at: ([dark, pale], w, h, i) => (r, c) => (c === (i === 0 ? w - 1 : 0) ? dark : pale) },
};
const USUAL = { notch: [1, 1], bead: [2, 3], pupil: [2, 2], block: [2, 1] };   // how wide and high they are without a size
function ownStyle(front, side, colors) {
  const all = [front, side], one = front[0] || side[0], kinds = [...new Set(one.cells.join(''))];
  if (kinds.length > 2 || kinds.includes(EMPTY)) return null;
  const size = eyes => [eyes[0].cells[0].length, eyes[0].cells.length], pairs = kinds.length === 1 ? [[kinds[0]]] : [kinds, [kinds[1], kinds[0]]];
  const matches = (style, used) => all.every(eyes => !eyes.length || (([w, h]) => OWN[style].fits(w, h, used.length) && eyes.every(({ cells }, i) => {
    const shown = OWN[style].at(used, w, h, i);
    return cells.length === h && cells.every((row, r) => row.length === w && [...row].every((ch, c) => ch === shown(r, c)));
  }))(size(eyes)));
  for (const style of Object.keys(OWN)) for (const used of pairs) {
    if (!OWN[style].colors.includes(used.length) || !matches(style, used)) continue;
    const [w, h] = size(front.length ? front : side), [dark, pale = dark] = used.map(ch => colors[ch]), usual = USUAL[style];
    const fields = { style, ...(style === 'block' ? { iris: dark, white: pale } : { color: dark, ...(style !== 'notch' && { white: pale }) }), ...(w !== usual[0] && { w }), ...(h !== usual[1] && { h }) };
    const [sw, sh] = side.length ? size(side) : [w, h];
    return { fields, eye: { ...(sw !== w && { w: sw }), ...(sh !== h && { h: sh }) }, low: style === 'bead' && (h === 1 || sh === 1), from: { iris: used[0], white: used.at(-1) } };
  }
  return null;
}

// The colors of an eye's column that is nearest the front, from its top down (i: which eye in front).
function eyeEdge({ own, fields, front }, i, letters) {
  const { box: [c0, r0, c1, r1], cells } = front[i], style = fields.style ?? 'pupil';
  if (cells.length) return cells.map(row => letters[row.at(-1)]);
  const at = own && OWN[style]?.at([fields.iris ?? fields.color ?? '#1A1A1A', fields.white ?? (style === 'notch' ? undefined : '#FFFFFF')], c1 - c0 + 1, r1 - r0 + 1, i);
  return at ? range(r0, r1 + 1).map(r => at(r - r0, c1 - c0)) : [];
}

// How big one of the engine's own is: [columns, rows].
const eyeSize = ({ style = 'pupil', w = 2, h = 3 }) => ({ notch: [1, 1], pupil: [2, 2], block: [w, 1], bead: [w, h] }[style]);
const glowOver = ({ style, glow }) => (style === 'notch' && glow ? 1 : 0);   // rows above it
// What eyes added in the side view have that those added in front don't, as a design says it: its side view's "eye".
// Null when it can't: another style, or another color for a part of them that has none there.
function eyeAside(front, side) {
  const style = q => q.style ?? 'pupil', dark = q => q.iris ?? ((style(q) !== 'block' && q.color) || '#1A1A1A'), pale = q => (style(q) === 'notch' ? '' : q.white ?? '#FFFFFF');
  if (style(front) !== style(side) || front.lid !== side.lid || front.glow !== side.glow) return null;
  const [w, h] = eyeSize(front), [sw, sh] = eyeSize(side);
  return { ...(sw !== w && { w: sw }), ...(sh !== h && { h: sh }), ...(pale(side) !== pale(front) && { white: pale(side) }), ...(dark(side) !== dark(front) && { iris: dark(side) }) };
}
// The "lid" for beads one row high, which would look the same shut: a shade of what is under them. Null when that isn't
// the same for all of them: the engine has one for all.
function lidUnder(views) {
  const under = new Set(views.flatMap(([view, places]) => places.map(([c, r]) => view.base[r][c])));
  return under.size === 1 ? `@~${[...under][0] === EMPTY ? 'main' : [...under][0]}` : null;
}

// Its eyes in every view: { fields (in the design), at, side: the places in the side view, eye: other sizes there, front: [{ box, cells }] }.
// Painted ones get their letters here, in front.art and drawn.art.
function eyesOf(front, drawn, views, letters, notes) {
  if (front.added.eyes) return addedEyes(front, drawn);
  const inFront = front.boxes.map(box => eyeIn(front, box)), inSide = drawn ? drawn.boxes.map(box => eyeIn(drawn, box)) : [];
  const keep = views.front.eyes.keep || views.side?.eyes.keep, seen = [...inFront, ...inSide];
  if (!seen.length) return { fields: { style: 'none', at: [] }, front: [], side: [] };
  const at = eyes => eyes.map(({ box }) => [box[0], box[1]]), own = keep || seen.some(eye => eye.bare) ? null : ownStyle(inFront, inSide, letters);
  const lid = own?.low && lidUnder([[front, at(inFront)], ...(drawn ? [[drawn, at(inSide)]] : [])]);
  if (own && lid !== null) {
    front.art = front.base.map(row => [...row]);
    if (drawn) drawn.art = drawn.base.map(row => [...row]);
    return { own: true, fields: { ...own.fields, at: at(inFront), ...(lid && { lid }) }, side: at(inSide), eye: own.eye, front: inFront, from: own.from };
  }
  const from = {}, swaps = paintedEyes([[front, inFront], ...(drawn ? [[drawn, inSide]] : [])], letters, from);
  if (!swaps) notes.add('eyes-open');
  for (const [note, eyes] of [['eyes-bare', inFront], ['side-bare', inSide]]) if (eyes.length && eyes.every(eye => eye.bare)) notes.add(note);
  if (!keep && !swaps?.gaze && (!swaps || swaps.closed)) notes.add('eyes-still');
  // Where sunglasses go: the middle of each.
  const middle = eyes => eyes.map(({ box: [c0, r0, c1, r1] }) => [c0 + Math.floor((c1 - c0) / 2), r0 + Math.max(0, Math.floor((r1 - r0 - 1) / 2))]);
  return { fields: { style: 'none', at: middle(inFront), ...swaps }, side: middle(inSide), front: inFront, from };
}
function addedEyes(front, drawn) {
  const { how, ...fields } = front.added.eyes, at = (view, places) => places.map(([c, r]) => [clamp(c + view.dx, 0, view.art[0].length - 1), clamp(r + view.dy, 0, view.art.length - 1)]);
  const [w, h] = eyeSize(fields), places = at(front, fields.at), aside = drawn?.added.eyes ? at(drawn, drawn.added.eyes.at) : [], eye = drawn?.added.eyes && eyeAside(front.added.eyes, drawn.added.eyes);
  const low = fields.style === 'bead' && !fields.lid && (h === 1 || eye?.h === 1), lid = low && lidUnder([[front, places], ...(drawn ? [[drawn, aside]] : [])]);
  return { own: true, fields: { ...fields, at: places, ...(low && { lid: lid ?? '@~main' }) }, side: aside, eye, front: places.map(([c, r]) => ({ box: [c, r, c + w - 1, r + h - 1], cells: [] })) };
}

// Painted eyes keep their colors and get letters of their own, which are drawn as others for a while: shut, one row of
// it stays as a line in its darkest color; looking aside, an eye of two squares changes their places. Writes the
// letters into the drawings, and which one each was into `from`, or gives null when there would be too many.
function paintedEyes(views, letters, from) {
  const closed = {}, gaze = { left: {}, right: {} }, given = new Map(), written = [], free = EYE_LETTERS.filter(ch => !letters[ch]);
  const own = (key, color) => { if (!given.has(key)) given.set(key, { letter: free[given.size], color }); return given.get(key).letter; };
  for (const [view, eyes] of views) for (const { box: [c0, r0, c1, r1], bare } of eyes) {
    if (bare) continue;
    const cells = range(r0, r1 + 1).flatMap(r => range(c0, c1 + 1).flatMap(c => (view.art[r][c] === EMPTY || view.art[r][c] === view.base[r][c] ? [] : [{ r, c, ch: view.art[r][c], under: view.base[r][c] }])));
    const middle = r0 + Math.floor((r1 - r0 + 1) / 2), line = cells.map(q => q.r).reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a));
    const dark = cells.map(q => q.ch).reduce((a, b) => (lightness(letters[b]) < lightness(letters[a]) ? b : a));
    const flat = cells.every(q => q.r === line && q.ch === dark);    // it looks shut already: then it gets a little darker than what's around it
    const shut = q => (q.r !== line ? q.under : flat ? own(`shade ${q.under}`, darker(letters[q.under])) : dark);
    const two = r0 === r1 && c1 === c0 + 1 && cells.length === 2 && cells[0].ch !== cells[1].ch;
    const names = cells.map((q, i) => own(two ? `two ${cells.map(p => p.ch).join('')} ${i}` : `${q.ch} ${shut(q)}`, letters[q.ch]));
    cells.forEach((q, i) => { closed[names[i]] = shut(q); written.push([view, q, names[i]]); });
    if (two) { const [a, b] = names; Object.assign(cells[0].ch === dark ? gaze.right : gaze.left, { [a]: b, [b]: a }); }
  }
  if (given.size > free.length || Object.keys(closed).length > MOST.shut) return null;
  for (const [view, { r, c, ch }, letter] of written) { view.art[r][c] = letter; from[letter] = ch; }
  for (const { letter, color } of given.values()) letters[letter] = color;
  const looks = Object.fromEntries(Object.entries(gaze).filter(([, swap]) => Object.keys(swap).length));
  return { ...(written.length && { closed }), ...(Object.keys(looks).length && { gaze: looks }) };
}

// ---------- 6: the side view ----------
// Each gives { art, eyes: places, boxes, mouth: its box or missing, legs, head, high, top }: squares of its own drawing. Those that
// nobody painted also say where its face is, which an arm stays off: face, the boxes of its eyes and its mouth.
const faceOf = (eyes, mouth) => [...eyes, ...(mouth ? [mouth] : [])];
const turnedAsItIs = (front, eyes, mouth) => ({ ...front, eyes: eyes.fields.at, mouth: mouth?.box, legs: null, head: headIn(front, front.boxes), face: faceOf(eyes.front.map(eye => eye.box), mouth?.box) });
const drawnSide = (drawn, eyes, mouth) => ({ ...drawn, eyes: eyes.side, eye: eyes.eye, mouth: mouth?.box, legs: null, head: headIn(drawn, drawn.boxes) });
// The mouth in a view that was trimmed, null where none is known or nothing is painted. source: that view as it was painted.
//   { box, cells: [{ c, r, ch }], those of its squares that aren't what is around it, base: the face without it }
function mouthOn(view, source) {
  const said = partIn(source, 'mouth').boxes?.[0];
  if (!said) return null;
  const [c0, r0, c1, r1] = said.map((v, i) => v + (i % 2 ? view.dy : view.dx)), base = view.base.map(row => [...row]), was = [];
  for (let r = Math.max(0, r0); r <= Math.min(r1, base.length - 1); r++) for (let c = Math.max(0, c0); c <= Math.min(c1, base[0].length - 1); c++) if (base[r][c] !== EMPTY) { was.push({ c, r, ch: base[r][c] }); base[r][c] = HOLE; }
  if (!was.length) return null;
  fillHoles(base);
  const cells = was.filter(q => q.ch !== base[q.r][q.c]);
  return { base, cells, box: around((cells.length ? cells : was).map(q => [q.c, q.r])) };
}
// Where moves find it (a bite that is passed on, a smile): the middle of its box, between two squares too.
const middleOf = ([c0, r0, c1, r1]) => [(c0 + c1) / 2, (r0 + r1) / 2];
function plainSide(front, mouth, eyes) {
  return { ...front, face: faceOf(eyes.front.map(eye => eye.box), mouth?.box), art: (mouth?.base ?? front.base).map(row => [...row]), eyes: [], boxes: [], legs: null, head: headIn(front, front.boxes) };
}
// A side for a body that's about the same all round: a little narrower, its eyes closer together and near the front, everything
// painted in its face turned along with them, and a gap between its legs.
//   Its outline is the body with the columns left out that show it least (pickLines). What isn't turned shows just these: a body under
//   its head (bodyUnder in ../guess.js), and all of one without eyes.
//   Its front eye stands where the body lets it, and those behind it make room for what is painted between them (withRoom).
//   The head's colors come by one map for all its rows (turned): a column of the side shows one column of the front, and never one
//   further back than the column before it shows. An eye's columns show at its new place. Of the columns in front of the last eye and
//   between two eyes some go, behind the first eye some show twice: those that are missed least (turning), between two eyes as many
//   from either half, so that what is in the middle between them stays there. At the ends of a row it's the outline's map where that
//   costs less, for what is painted there (rowsOfFace).
// So a nose stays over its mouth and on its muzzle, and a patch stays round its eye. What it costs: things wider than two squares get
// narrower with the face, and a thin line across it (a scar, the frame of glasses) can get a gap.
function sideFromFront(front, itsMouth, eyes, legs, letters) {
  const { base } = front, W = base[0].length, w = Math.max(4, Math.round(W * SHARE)), mouth = eyes.front.length ? itsMouth : null;
  const boxes = eyes.front.map(eye => eye.box), last = boxes.length ? boxes.reduce((a, b) => (b[2] > a[2] ? b : a)) : null;
  const cols = pickLines(range(0, W).map(c => (mouth?.base ?? base).map(row => row[c])), w), shape = base.map(row => cols.map(c => row[c]));
  let places = [];
  // The last column of its face: where the shortest row of its foremost eye ends.
  const endOf = rows => Math.min(rows[0].length - 1, ...rows.slice(Math.max(0, last[1]), last[3] + 1).map(row => row.findLastIndex(ch => ch !== EMPTY)).filter(c => c >= 0));
  if (last) {
    const wide = last[2] - last[0] + 1, ahead = Math.max(0, endOf(base) - last[2]);   // squares of the face in front of it
    // (Beside an outline or hair that looks like it, up to two squares thick, it would be a part of that: a square stays between them
    // where there is one in front.)
    const rim = Math.max(0, ...eyeEdge(eyes, boxes.indexOf(last), letters).map((color, i) => {
      const isLikeIt = ch => !!color && !!letters[ch] && seemsOne(color, letters[ch]), [inFront, here] = [base, shape].map(rows => {
        const row = rows[last[1] + i] ?? [], end = row.findLastIndex(ch => ch !== EMPTY);
        return end - row.findLastIndex((ch, c) => c <= end && !isLikeIt(ch));
      });
      return inFront <= 2 && !isLikeIt(base[last[1] + i]?.[last[2] + 1]) ? here : 0;
    }));
    const near = clamp(endOf(shape) + 1 - Math.max(rim && ahead > rim ? rim + 1 : 1, Math.round(ahead * 0.4)) - wide, 0, w - Math.max(2, wide));
    for (const [c0, r0, c1, r1] of [...boxes].reverse()) {
      // How far back it goes for each one on its rows that is further to the front: a column stays between them, or two where there are
      // two in front (for a nose and a mouth) and it doesn't stand further back for it than in front.
      const own = c1 - c0 + 1, beside = boxes.slice(boxes.length - places.length).flatMap((q, i) => {
        const next = places[i][0] - own - 1;
        return q[1] > r1 || q[3] < r0 ? [] : [q[0] - c1 > 2 && c0 < next ? next - 1 : next];
      });
      const c = clamp(Math.min(near - Math.round((last[0] - c0) * 0.7), ...beside), 0, Math.max(0, w - own));
      places.unshift([c, r0, Math.min(w, c + own) - 1, r1]);     // (an eye across the whole face can be wider than its side)
    }
  }
  // What is under its head isn't turned by its face.
  const low = last ? bodyUnder(base, mouth ? Math.max(...faceOf(boxes, mouth.box).map(q => q[3])) : lowestMouth(boxes)) : 0;
  const pick = last && turning(base.slice(0, low));
  if (last) places = withRoom(pick, boxes, places, asideBy(shape, places) - LEAST_ASIDE);
  const from = last ? turned(pick, W, w, boxes, places) : cols;
  // Its mouth is where its columns show. Where fewer than two of them do (eyes so close together that nothing has room between
  // them, a hat whose pattern needs the others) or a part of it would be gone (an end of a smile, a tooth), the face is turned
  // without it and it is painted there whole.
  const lips = mouth?.cells.length ? [from.findIndex(c => c >= mouth.box[0]), mouth.box[1], from.findLastIndex(c => c <= mouth.box[2]), mouth.box[3]] : undefined;
  const parts = columns => columns.map(c => base.slice(mouth.box[1], mouth.box[3] + 1).map(row => row[c]).join('')).filter((part, i, all) => part !== all[i - 1]).join();   // (columns that are alike, side by side, are one)
  const shows = lips && lips[0] >= 0 && lips[2] - lips[0] >= Math.min(1, mouth.box[2] - mouth.box[0]) && parts(from.slice(lips[0], lips[2] + 1)) === parts(range(mouth.box[0], mouth.box[2] + 1));
  const known = [...boxes.map((q, i) => [q, places[i]]), ...(shows ? [[mouth.box, lips]] : [])];
  const rows = [...(last ? rowsOfFace((lips && !shows ? mouth.base : base).slice(0, low), shape.slice(0, low), cols, from, known, middleOf(around(boxes.flatMap(([c0, r0, c1, r1]) => [[c0, r0], [c1, r1]])))[0]) : []), ...shape.slice(low)];
  if (!eyes.own) eyes.front.forEach(({ box: [c0, r0, c1, r1], bare }, i) => {
    if (bare) return;
    const to = places[i][0] - c0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= Math.min(c1, w - 1 - to); c++) if (front.art[r][c] !== base[r][c]) rows[r][c + to] = front.art[r][c];
  });
  if (lips && !shows) {
    const [c0, , c1] = mouth.box, isEye = (c, r) => places.some(q => c >= q[0] && c <= q[2] && r >= q[1] && r <= q[3]);
    lips[0] = clamp(Math.round(((lips[0] < 0 ? w - 1 : lips[0]) + lips[2] - c1 + c0) / 2), 0, Math.max(0, w - 1 - c1 + c0));
    lips[2] = lips[0] + c1 - c0;
    for (const { c, r, ch } of mouth.cells) { const x = c - c0 + lips[0]; if ((rows[r][x] ?? EMPTY) !== EMPTY && !isEye(x, r)) rows[r][x] = ch; }
  }
  const at = eyes.fields.at.map(([c, r], i) => [clamp(places[i][0] + c - boxes[i][0], 0, w - 1), r]);
  const head = front.head && { cols: [cols.findIndex(c => c >= front.head.cols[0]), cols.findLastIndex(c => c <= front.head.cols[1])], top: front.head.top };
  const side = { ...front, art: rows, eyes: at, boxes: places, mouth: lips, face: faceOf(places, lips), legs: legs.cols ? legsAside(legs.cols, legs.width, W, w) : null, head: head && head.cols[0] >= 0 && head.cols[0] <= head.cols[1] ? head : null };
  return { ...side, head: headIn(side, places) };
}
// What stands between two columns of the front, from either half of it: each half as pick (turning) takes it.
const halves = (lo, hi) => { const half = lo + 1 + ((hi - lo - 1) >> 1); return [[lo, half], [half - 1, hi]]; };
const frontFirst = boxes => boxes.map((_, i) => i).sort((a, b) => boxes[b][0] - boxes[a][0]);
// How far the middle between its eyes is in front of the middle of the body on their rows, in columns, and how far it stays: any
// less, and it looks straight at somebody or the other way. (More, and a muzzle on a small head has no room.)
const LEAST_ASIDE = 0.5;
function asideBy(shape, places) {
  const [c0, r0, c1, r1] = around(places.flatMap(([a, b, c, d]) => [[a, b], [c, d]])), cols = shape.slice(Math.max(0, r0), r1 + 1).flatMap(row => row.flatMap((ch, c) => (ch === EMPTY ? [] : [c])));
  return cols.length ? (c0 + c1 - Math.min(...cols) - Math.max(...cols)) / 2 : 0;
}
// The places of its eyes with room for what is painted between them. The foremost keeps its own: that it looks to the side is what
// somebody sees first. Those behind it go back together, until nothing between two of them has to be lost, but no further than what
// is behind them all can do without, nor so far that the middle between them all goes back by more than `most`.
function withRoom(pick, boxes, places, most) {
  const order = frontFirst(boxes), back = order.at(-1), behind = pick.least(-1, boxes[back][0]), moved = places.map(place => [...place]);
  let left = Math.max(0, Math.floor(2 * most + 1e-9));         // (the middle goes half as far as the last of them)
  for (let n = 1; n < order.length; n++) {
    const ahead = order[n - 1], i = order[n], rest = order.slice(n);
    if (boxes[i][2] >= boxes[ahead][0]) continue;              // (one over the other)
    const needs = sum(halves(boxes[i][2], boxes[ahead][0]).map(half => pick.least(...half))), by = clamp(needs - (moved[ahead][0] - moved[i][2] - 1), 0, Math.max(0, Math.min(left, moved[back][0] - behind, ...rest.map(k => moved[k][0]))));
    left -= by;
    for (const k of rest) { moved[k][0] -= by; moved[k][2] -= by; }
  }
  return moved;
}
// Which column of the front, W wide, each of the w columns of such a side shows where its face is. boxes and places: its eyes in
// front and here.
function turned(pick, W, w, boxes, places) {
  const from = Array(w).fill(null), order = frontFirst(boxes);
  // The eyes' columns first (of two that can't both be right the one nearer the front).
  const fits = ([x, c]) => from.every((at, k) => at === null || (k < x ? at <= c : k > x ? at >= c : at === c));
  for (const i of order) { const pairs = range(places[i][0], places[i][2] + 1).map(x => [x, boxes[i][0] + x - places[i][0]]); if (pairs.every(fits)) for (const [x, c] of pairs) from[x] = c; }
  // The rest: of the columns between two that are known, the ones that are missed least. Between two eyes as many from
  // either half, where both can do without them.
  for (let x = 0, end; x < w; x = end + 1) {
    for (end = x; end < w && from[end] === null; end++);
    const lo = x ? from[x - 1] : -1, hi = end < w ? from[end] : W, n = end - x, [one, two] = halves(lo, hi);
    const [least, more] = [one, two].map(half => pick.least(...half)), some = least + more > n ? (n + 1) >> 1 : clamp((n + 1) >> 1, least, n - more);
    (x && end < w && hi - lo > 2 ? [...pick(...one, some), ...pick(...two, n - some)] : pick(lo, hi, n)).forEach((c, k) => { from[x + k] = c; });
  }
  return from;
}
// pick(lo, hi, n): which of the front's columns between lo and hi show when n columns of the side are theirs: their numbers in
// order, some left out or some twice. One goes at a time, the one that costs least, and what went before counts. A square in the
// color there is most of costs nothing: room between things goes first. Any other costs more the shorter its run in its row is as the
// columns show then: one out of a long run is hardly missed. The last room
// between two things, not the body's own edges, costs a whole column (a freckle would lie against the mouth). Something is lost by what
// costs two or more: taking one of the last two squares of a run (a thin line would have a gap, a nose would be half of one; two that are part
// of something wider, like a muzzle beside its nose, may lose one), or the last room between two spots of one color (a nose would run
// into the patch beside it).
// pick.least(lo, hi): how few of them can show without anything lost.
function turning(base) {
  const high = base.length, W = base[0].length, main = mainOf(base), [spot, wide, thing] = range(0, 3).map(() => base.map(() => []));
  // For each square its spot, how wide its run in the row is, and whether that is a thing or the body's own edge (shaded, outlined).
  spotsOf(base).forEach((squares, s) => { for (const [c, r] of squares) spot[r][c] = s; });
  base.forEach((row, r) => runs(row).forEach(([first, last]) => {
    for (let c = first, b; c <= last; c = b) {
      for (b = c + 1; row[b] === row[c]; b++);
      for (let i = c; i < b; i++) { wide[r][i] = b - c; thing[r][i] = c > first && b <= last; }
    }
  }));
  // What it costs to take each of the columns that show, from the one at `at` on, `count` of them.
  const costs = (show, at, count) => {
    const out = Array(count).fill(0), add = (i, v) => { if (i >= at && i < at + count) out[i - at] += v; };
    for (let r = 0; r < high; r++) for (let a = 0, b; a < show.length; a = b + 1) {
      const row = base[r], ch = row[show[a]];
      for (b = a; row[show[b + 1]] === ch; b++);
      if (b < at || a >= at + count) continue;
      const before = row[show[a - 1]] ?? EMPTY;
      if (a === b && before !== EMPTY && [-1, 0, 1].some(dr => base[r + dr]?.[show[a + 1]] === before && spot[r + dr][show[a + 1]] !== spot[r][show[a - 1]])) add(a, 3 * high);
      else if (a === b && ch === main && thing[r][show[a - 1]] && thing[r][show[b + 1]]) add(a, high);
      if (ch === EMPTY || ch === main) continue;
      const n = b - a + 1, is = spot[r][show[a]], ofMore = n > 1 && [-1, 1].some(dr => [a - 1, a, b, b + 1].filter(i => spot[r + dr]?.[show[i]] === is).length > 2);
      for (let i = a; i <= b; i++) add(i, n > 2 || ofMore ? wide[r][show[i]] ** 1.5 / n ** 2 : 2 * high);
    }
    return out;
  };
  // The columns between lo and hi that still show, in the order they go, each with what it costs.
  let shown = range(0, W), known = {};
  const zone = (lo, hi) => {
    if (known[[lo, hi]]) return known[[lo, hi]];
    const show = [...shown], at = show.findIndex(c => c > lo), gone = known[[lo, hi]] = [];
    for (let count = show.filter(c => c > lo && c < hi).length; count > 0; count--) {
      const all = costs(show, at, count), cost = Math.min(...all);
      gone.push({ c: show.splice(at + all.indexOf(cost), 1)[0], cost });
    }
    return gone;
  };
  const pick = (lo, hi, n) => {
    const gone = zone(lo, hi), all = gone.slice(Math.max(0, gone.length - n)).map(q => q.c);
    if (!gone.length) return Array(n).fill(clamp(lo, 0, W - 1));
    shown = shown.filter(c => c <= lo || c >= hi || all.includes(c));
    known = {};                                                // (what goes next to a column that is gone already costs something else)
    // (More than there are: some show twice.)
    const price = ({ c, cost }) => (0.01 + cost) * all.filter(is => is === c).length;
    while (all.length < n) all.push(gone.reduce((a, b) => (price(b) < price(a) ? b : a)).c);
    return all.sort((a, b) => a - b);
  };
  pick.least = (lo, hi) => { const gone = zone(lo, hi), first = gone.findIndex(({ cost }) => cost > 2 * high - 1); return first < 0 ? 0 : gone.length - first; };
  return pick;
}
// The rows of such a side: the face's map (from) in the middle of each, and the outline's (cols) at its ends where that costs less. There
// the face's map leaves out what is painted at the end of a row that is shorter than the face, and shows an outline there twice. known:
// its eyes and its mouth, [its box in front, its box here] each, which stay where they are. middle: the column between its eyes.
// A spot with something wrong asks for it, from either end as far in as it reaches in each of its rows, or as far as it does on this side
// of the middle (an outline goes all round). What a row costs: of each run of one color the share of its squares that is gone beside what
// the face's map leaves of it, or too many beside how wide it is in front, 2 when nothing is left; and, for what lies beside the spot
// that asks, how far it is from where the face shows it: half of that, squared, so a nose that goes two columns from its place costs half
// as much as one that is gone. Of the room between two of them only that some is left, where the face's map leaves some.
function rowsOfFace(base, shape, cols, from, known, middle) {
  const W = base[0].length, w = cols.length, main = mainOf(base), eyes = known[0][0][1], inRow = base.map(runs);
  // What each square shows by the face's map: a column of its row. Where that is beside the row it's the color of the next row toward the
  // eyes that has something there, if this one has it too (one more square of cells), else the row's own end.
  const cells = base.map(row => [...row]), own = shape.map((row, r) => row.map((ch, x) => {
    const c = from[x], [a, b] = inRow[r].find(q => q[1] >= cols[x]) ?? [];
    if (ch === EMPTY || (c >= a && c <= b)) return ch === EMPTY ? cols[x] : c;
    let near = r;
    while (base[near][c] === EMPTY && near !== eyes) near += Math.sign(eyes - near);
    return base[near][c] !== EMPTY && base[r].includes(base[near][c]) ? cells[r].push(base[near][c]) - 1 : clamp(c, a, b);
  }));
  // ends: for each row, before which column of the side the outline's map holds, and from which on.
  const ends = base.map(() => [0, w]), shown = (r, [till, since]) => own[r].map((c, x) => (x < till || x >= since ? cols[x] : c >= W ? c : clamp(c, till ? cols[till - 1] + 1 : 0, since < w ? cols[since] - 1 : W - 1)));
  // Whether they leave its eyes and its mouth alone: none of its columns shows a second time, and one is left for what is between
  // it and an end that doesn't reach it.
  const isFree = (r, [till, since]) => known.every(([[a, , b], [c0, r0, c1, r1]]) => r < r0 || r > r1
    || (till <= c0 && since > c1 && (!till || cols[till - 1] + (till < c0) < a) && (since === w || cols[since] - (since > c1 + 1) > b)));
  // The runs of a row, and for each of its columns the number of the run there. room: only what is between things. of: its spot.
  const spots = spotsOf(base), spotAt = base.map(() => []);
  spots.forEach((squares, s) => { for (const [c, r] of squares) spotAt[r][c] = s; });
  const runsIn = base.map((row, r) => {
    const all = [], at = row.map((ch, c) => { if (ch === EMPTY) return -1; if (row[c - 1] !== ch) all.push({ room: ch === main, of: spotAt[r][c], wide: 0, usual: 0 }); all.at(-1).wide++; return all.length - 1; });
    for (const c of from) if (at[c] >= 0) all[at[c]].usual++;
    // (One more square of cells is one more of that color's first run, but no room between two things.)
    at.push(...cells[r].slice(W).map(ch => (ch === main ? -1 : at[row.indexOf(ch)])));
    own[r].forEach((c, x) => { if (at[c] >= 0) all[at[c]].x ??= x; });
    return { all, at };
  });
  // What each run of a row costs with these ends: [what is wrong with it, how far it is from where the face shows it].
  const costs = (r, at) => {
    const { all, at: runAt } = runsIn[r], count = all.map(() => 0), first = [];
    shown(r, at).forEach((c, x) => { const i = runAt[c]; if (i >= 0) { count[i]++; first[i] ??= x; } });
    return all.map(({ room, wide, usual, x }, i) => {
      const n = count[i];
      if (room) return [n || !usual || !i || i === all.length - 1 ? 0 : 1, 0];
      return n ? [Math.max(0, Math.min(wide, usual || wide) - n, n - wide) / wide, Math.abs(first[i] - (x ?? first[i]))] : [2, 0];
    });
  };
  spots.forEach((squares, s) => {
    // Its rows with the outline's map from one end as far in as it reaches there: [[row, its ends], ...].
    const withEnd = (end, half) => {
      const reach = new Map();
      for (const [c, r] of squares) { const x = cols.indexOf(c); if (x >= 0 && (!half || (end ? c > middle : c < middle))) reach.set(r, end ? Math.min(reach.get(r) ?? w, x) : Math.max(reach.get(r) ?? 0, x + 1)); }
      return [...reach].map(([r, x]) => [r, end ? [ends[r][0], Math.min(ends[r][1], x)] : [Math.max(ends[r][0], x), ends[r][1]]]);
    };
    // What it saves for the spot itself, less what it costs all others. (What it would save for one of those that one asks for itself.)
    const saved = ([r, at]) => {
      const now = costs(r, ends[r]), then = costs(r, at);
      return sum(runsIn[r].all.map(({ of }, i) => (of === s ? now[i][0] - then[i][0] + (now[i][1] - then[i][1]) / w : Math.min(0, now[i][0] - then[i][0] + (now[i][1] / 2) ** 2 - (then[i][1] / 2) ** 2))));
    };
    for (let time = 0; time < 2; time++) {                      // (the end that helps most first, then the other)
      let most = 1e-9, best = null;
      for (const option of [withEnd(0, false), withEnd(0, true), withEnd(1, false), withEnd(1, true)]) {
        if (!option.some(([r]) => costs(r, ends[r]).some(([wrong], i) => wrong && runsIn[r].all[i].of === s)) || !option.every(([r, at]) => isFree(r, at))) continue;
        const all = sum(option.map(saved));
        if (all > most) [most, best] = [all, option];
      }
      if (!best) break;
      for (const [r, at] of best) ends[r] = at;
    }
  });
  return cells.map((row, r) => shown(r, ends[r]).map(c => row[c]));
}

// Where a hat sits: where a person said, or as it looks.
function headIn(view, eyes) {
  if (view.head) return { cols: [...view.head.cols], top: view.head.top };
  const { cols, top } = headOf(rowsOf(view.art), eyes);
  return { cols, top };
}
const isWhole = ({ cols, top }, view) => top === 0 && cols[0] === 0 && cols[1] === view.art[0].length - 1;

// The marks of the side view that differ from what the engine takes without them.
function sideMarks(side, { front, drawn, near, arms, legs, walks, notes }) {
  const out = {}, w = side.art[0].length, h = side.art.length;
  if (side.eyes.length) out.eyes = side.eyes;
  if (side.eye && Object.keys(side.eye).length) out.eye = side.eye;
  if (walks) out.legs = drawn?.none.legs ? [] : side.legs || (drawn && !legs.side ? legsAside(legs.cols, legs.width, front.art[0].length, drawn.stands[1]).map(c => c + drawn.stands[0]) : legs.side) || legs.cols;
  if (!isWhole(side.head, side)) out.head = side.head;
  if (side.mouth) out.mouths = [middleOf(side.mouth)];
  // A pack sits from a quarter down, at most nine rows of the body high, at its back edge there.
  const { high, top } = side, first = top + Math.round(high / 4), rows = high < 7 ? [top, top + high - 1] : [first, first + Math.min(9, Math.max(2, Math.round(high * 0.6))) - 1];
  // (Of the row in the middle its widest stretch: a tail behind it isn't its back.)
  const col = runs(rowsOf(side.art)[Math.round((rows[0] + rows[1]) / 2)]).reduce((best, run) => (!best || run[1] - run[0] > best[1] - best[0] ? run : best), null)?.[0] ?? 0;
  if (col || rows[0] || rows[1] !== h - 1) out.back = { col, rows };
  if (!arms) return out;
  const own = front.added.arms && drawn?.added.arms, wanted = (near ?? own)?.row + drawn?.dy, armRow = near || own ? clamp(wanted, 0, h - 1) : drawn ? clamp(Math.round(arms.row * h / front.art.length), 0, h - 1) : arms.row;
  if (near && armRow !== wanted) notes.add('side-height');
  if (armRow !== arms.row) out.armRow = armRow;
  if (arms.style !== 'block') return out;
  const wide = arms.width ?? 2, at = runs(rowsOf(side.art)[armRow]);
  if (near && (near.edge + drawn.dx < 0 || near.edge + drawn.dx >= w)) notes.add('side-far');
  const middle = clamp(near ? near.edge + drawn.dx : (at.length ? Math.round((at[0][0] + at.at(-1)[1] + 1 - wide) / 2) : Math.round((w - wide) / 2)) + (own?.at ?? 0), 0, w - 1);
  // A painted arm in a side that nobody painted: the near one, which is another one each way where they differ.
  const [right, left] = [1, -1].map(face => (drawn || front.added.arms ? middle : offTheFace(side, arms, armsInView(arms, true, face).R, middle)));
  out.armCol = right;
  if (left !== right) out.armColR = left;
  return out;
}
// The column (as "armCol" says it) of an arm that would begin at `col`: it goes toward the front while something of it lies on an
// eye or on the mouth, but no further than to the body's last column in its row (the first of its rows that has some of the body),
// and to the drawing's.
function offTheFace({ art, face }, arms, arm, col) {
  const top = rowOfArm(arms, arm), rows = heldAtRest(arm), w = art[0].length, squares = rows.flatMap((text, k) => [...text].flatMap((ch, j) => (ch === EMPTY ? [] : [[j, top + k]])));
  const at = c => nearColumn(arms, arm, { armCol: c }), covers = c => squares.some(([j, r]) => face.some(([c0, r0, c1, r1]) => c + j >= c0 && c + j <= c1 && r >= r0 && r <= r1));
  const last = rows.map((_, k) => art[top + k]?.findLastIndex(ch => ch !== EMPTY) ?? -1).find(c => c >= 0) ?? w - 1;
  while (col < w - 1 && at(col) < last && covers(at(col))) col++;
  return col;
}

// ---------- colors, sizes, moves ----------
// The colors of the letters that are drawn, or can be, wherever in the body one is named: in a drawing, by eyes that shut
// or look aside, or as "@K" (also "@~K", a shade of it; "@main" is no letter's).
function paletteOf(body, letters) {
  const used = new Set(), read = (value, key) => {
    if (typeof value === 'string') { const letter = key === 'main' ? value : /^@[\^_~+]?(.)$/u.exec(value)?.[1]; if (letter) used.add(letter); }
    else if (/^(art|artR|sideArt)$/.test(key)) for (const ch of value.flat().join('')) used.add(ch);
    else if (key === 'closed') for (const ch of Object.entries(value).flat()) used.add(ch);
    else if (key === 'gaze') for (const swap of Object.values(value)) read(swap, 'closed');
    else if (value && typeof value === 'object') for (const [name, inner] of Object.entries(value)) read(inner, name);
  };
  read(body, 'body');
  return Object.fromEntries([...used].filter(ch => ch !== EMPTY && letters[ch]).map(ch => [ch, letters[ch]]));
}

// Its size in every shape, only where the engine's own don't do: one that is firm has the same in all, and one up to 5
// rows high would lie two rows flat or lose its face.
function shapesOf({ art, side, legs }, firm) {
  const [W, H, w, h] = [art[0].length, art.length, side.art[0].length, side.art.length], leg = legs.length ?? 1, longer = legs.length ?? 2;
  if (firm) return { normal: [W, H, leg], squash: [W, H, leg], stretch: [W, H, leg], tall: [W, H, leg], side: [w, h, leg], sideSquash: [w, h, leg], lean: [w, h, leg], lie: [W, H, 0], sideLie: [w, h, 0] };
  if (Math.min(H, h) > 5) return null;
  const lower = n => Math.max(Math.min(3, n), n - 1), narrower = Math.max(4, W - 1);
  return { normal: [W, H, leg], squash: [W + 1, lower(H), leg], stretch: [narrower, H + 1, leg], tall: [narrower, H + 1, longer],
    side: [w, h, leg], sideSquash: [w + 1, lower(h), leg], lean: [w, h, longer], lie: [W + 1, lower(H), 0], sideLie: [w, h, 0] };
}

// The moves for its kind of body, with what a person picked over them. (An animation of theirs is none: where one is picked, this is
// as if nothing was.)
function movesOf({ picks: all, firm }, body, kind, notes) {
  const picks = Object.fromEntries(Object.entries(all).map(([as, some]) => [as, Array.isArray(some) ? some.filter(isMove) : isMove(some) && some]));
  if (all.idle?.length && !picks.idle.length) delete picks.idle;
  const moves = structuredClone(MADE_DEFAULTS[kind]), works = id => Object.entries(MADE_MOVES[id].needs || {}).every(([need, wanted]) => NEEDS[need](wanted, body));
  for (const as of ONE) if (picks[as]) { if (works(picks[as])) moves[as] = picks[as]; else notes.add(`pick-${as}`); }
  for (const as of SOME) if (picks[as]) {
    const fit = picks[as].filter(works);
    if (fit.length < picks[as].length) notes.add(`pick-${as}`);
    if (fit.length || !picks[as].length) moves[as] = fit;
  }
  // One that floats also goes every short way with its first way to travel, so that one has to go up too.
  if (kind === 'floats') { const first = moves.travel.find(id => !MADE_MOVES[id].down) ?? MADE_DEFAULTS.floats.travel[0]; moves.travel = [first, ...moves.travel.filter(id => id !== first)].slice(0, 12); }
  const no = [...new Set([...(picks.no || []), ...(firm ? ['lean'] : [])])];
  return no.length ? { ...moves, no } : moves;
}

const isMove = id => !isMadeId(id);

// The most squares one picture of it can have, counted a little high.
function squaresOf({ art, side, arms, legs, eyes, hanging }, shapes) {
  const area = Math.max(art.length * art[0].length, side.art.length * side.art[0].length, ...Object.values(shapes || {}).map(([w, h]) => w * h));
  const hangs = q => sum((q?.parts || []).map(part => part.art.length * part.art[0].length));
  // (One held out toward you is as long as it's wide.)
  const inArms = all => sum(all.map(({ width, length }) => width * Math.max(width, length)));
  return area + (arms ? Math.max(inArms(eachArm(arms)), inArms([armOf(arms, 'side')])) + 12 : 0) + Math.max(hangs(hanging), hangs(side.hanging))
    + (legs.cols ? Math.max(legs.cols.length, side.legs?.length ?? 0) * (legs.width ?? 2) * Math.max(2, legs.length ?? 2) : 0) + 8 * (eyes.w ?? 2) * ((eyes.h ?? 3) + 1);
}

// ---------- the side view, to paint on ----------
// The side that is shown now, made from the front or without its face, as if somebody had painted it: a VIEW with its
// limbs and eyes in it and a mark on each, in squares of a drawing as large as the front's where that's enough.
//
//   const side = sideToPaint(source);                          // null: there is none to make, nothing is on it, or it can't be built
//   source = setSide(source, { from: 'drawn', ...side });
//
// What is built from that looks the same standing still, in front and from the side. What can't be the same:
//   - Of two painted arms that differ, the made side shows the left one facing right and the right one facing left. A drawn
//     side has one arm in it, the left one, and shows that both ways.
//   - An arm lies over the body, so the squares under it aren't painted. When it swings, what's around it shows there;
//     an eye, a leg or an edge of the body that it covers as a whole is gone. (Where nothing would be left of the
//     body, the arm isn't painted.)
//   - What hangs behind the body or a leg is only painted where it shows, so that's all there is of it when it swings.
//   - A thin pair of arms isn't in the drawing: the engine draws it at the side too, always the same.
//   - Parts that were added stay added, with their places. Added arms stand at the edge of the side, and one that's drawn is
//     only as wide and high as what is on it: with added eyes or legs beside the body they can be further in or out there.
export function sideToPaint(source) {
  if (source.faces || source.side?.from === 'drawn') return null;
  const got = build(source);
  if (!got.design) return null;
  for (const withArm of [true, false]) {
    const view = sidePainted(source, got, withArm);
    if (!view) return null;
    const { design } = build({ ...source, side: { from: 'drawn', ...view } });
    if (!design) continue;
    // An added arm stays where it was: its place there is counted from the body in its row, which can be cut otherwise now.
    const column = ({ body: { side: { armCol = 0, art } } }) => armCol - Math.min(...art.map(row => row.search(/[^.]/)).filter(c => c >= 0)), off = view.arms.style === 'block' ? column(got.design) - column(design) : 0;
    return off ? { ...view, arms: { ...view.arms, at: clamp(off, -8, 8) } } : view;
  }
  return null;
}
function sidePainted(source, { design: { body }, parts, letters }, withArm) {
  const { side, arms, legs, eyes } = body, w = side.art[0].length, h = side.art.length, W = body.art[0].length, head = body.head || { cols: [0], top: 0 };
  // How far the front was moved when its empty edges went. The side stands in the middle of where the front does.
  const dx = head.cols[0] - parts.front.head.cols[0], dy = head.top - parts.front.head.top, middle = Math.round((W - w) / 2) - dx;
  const cells = new Map(), marks = { eyes: [], legs: [], arms: [], hanging: [] };   // "column,row" of the side -> its letter
  const letter = ch => [ch, letters[ch]].find(one => Object.hasOwn(source.colors, one));
  const put = (c, r, ch) => { cells.set(`${c},${r}`, letter(ch)); return [c, r]; };
  const paint = (art, c0, r0) => around(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === EMPTY ? [] : [put(c0 + c, r0 + r, ch)]))));

  const isAdded = part => source.front[part].how === 'added';
  // Ready eyes, each as far aside as it went. (Which one is the first says where they look. Those that were painted in went
  // from left to right.)
  let ready = [];
  if (isAdded('eyes') && side.eyes) {
    const { at: places } = source.front.eyes, order = places.map((_, i) => i);
    if (amongLegs(source.front, source.kind)) order.sort((a, b) => places[a][0] - places[b][0] || places[a][1] - places[b][1]);
    order.forEach((of, i) => { if (side.eyes[i]) ready[of] = [places[of][0] + side.eyes[i][0] - eyes.at[i][0] + dx, places[of][1] + dy]; });
    ready = ready.filter(Boolean);
  }
  const [wide, high] = eyeSize(source.front.eyes) ?? [0, 0], underReady = ready.flatMap(([c, r]) => range(r, r + high).flatMap(y => range(c, c + wide).map(x => [x, y])));
  if (!isAdded('hanging')) for (const { at: [c, r], art } of partsOn(body, side, w, h)) marks.hanging.push(paint(art, c, r));
  if (side.legs && !isAdded('legs')) {
    const n = side.legs.length, long = legs.length ?? 1, each = Array.isArray(legs.art?.[0]);
    side.legs.forEach((c, i) => {
      const art = !legs.art ? Array(long).fill('legs') : each ? legs.art[i % legs.art.length] : i >= n / 2 ? mirrored(legs.art) : legs.art;
      marks.legs.push(legs.art ? paint(art, c, h) : around(art.map((color, k) => put(c, h + k, color))));
    });
  }
  paint(side.art, 0, 0);
  if (!isAdded('eyes')) (side.eyes || []).forEach(([c, r], i) => {
    const own = OWN[eyes.style], [wide, high] = [eyes.w ?? USUAL[eyes.style]?.[0], eyes.h ?? USUAL[eyes.style]?.[1]];
    if (own) {
      const look = own.at(['iris', 'white'], wide, high, i);
      for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) if (c + x < w) put(c + x, r + y, look(y, x));
      marks.eyes.push([c, r, Math.min(w - 1, c + wide - 1), r + high - 1]);
      return;
    }
    // One that was painted: its box in front, as far aside as its middle went, and of that what isn't the face.
    const [c0, r0, c1, r1] = parts.front.eyes[i], to = c - eyes.at[i][0] + dx, box = [Math.max(0, c0 + to), r0 + dy, Math.min(w - 1, c1 + to), r1 + dy];
    const painted = range(box[1], box[3] + 1).flatMap(y => range(box[0], box[2] + 1).flatMap(x => (EYE_LETTERS.includes(side.art[y]?.[x]) ? [[x, y]] : [])));
    marks.eyes.push(around(painted) ?? box);
  });
  let turn = null;
  if (withArm && arms?.style === 'block' && !isAdded('arms')) {
    // (Looking right it shows the left arm where the two differ. One that is held out points forward.)
    const arm = armsInView(arms, true, 1).R, { width } = arm, row = rowOfArm(arms, arm, side.armRow), col = nearColumn(arms, arm, side), art = heldAtRest(arm), box = paint(art, col, row);
    if (box) marks.arms.push(box);
    // (Where it has a gap over a ready eye the drawing has one too: all that is painted in its box is the arm's, and that lies over the eye.)
    if (box) for (const [c, r] of underReady) if (c >= box[0] && c <= box[2] && r >= box[1] && r <= box[3] && art[r - row]?.[c - col] === EMPTY) cells.delete(`${c},${r}`);
    // (It turns at the middle of a square as wide as its drawing, which can be larger than what is painted. One that is lifted
    // has its dot in its hand, so that it's still one that goes up: over the body nothing else tells.)
    if (box && arm.lift) turn = [box[0] + box[2] + 1, 2 * box[3] + 1]; else if (box && (box[0] !== col || box[1] !== row)) turn = [2 * col + width, 2 * row + width];
  }

  // The drawing it goes into: the front's size, more where something sticks out, and never too large.
  // (A ready eye beside all of it needs room too.)
  const all = around([...[...cells.keys()].map(key => key.split(',').map(Number)), ...underReady]);
  if (!all) return null;                                       // (nothing is on it)
  const size = [source.front.art[0].length, source.front.art.length];
  const from = [middle, -dy].map((at, i) => Math.max(at, -all[i])), long = size.map((n, i) => Math.min(LARGEST, Math.max(n, all[i + 2] + from[i] + 1)));
  const at = from.map((v, i) => Math.min(v, long[i] - 1 - all[i + 2])), place = ([a, b, c, d]) => [a + at[0], b + at[1], c + at[0], d + at[1]];
  // (What the front has and this doesn't show stays as it is in front: "none" would take it away.)
  const part = (name, more) => { const boxes = marks[name].filter(Boolean).map(place); return boxes.length ? { how: 'painted', boxes, ...more } : name === 'arms' && arms ? { how: 'auto', boxes: [] } : { how: 'none' }; };
  const view = { art: range(0, long[1]).map(r => range(0, long[0]).map(c => cells.get(`${c - at[0]},${r - at[1]}`) ?? EMPTY).join('')),
    eyes: part('eyes', source.front.eyes.keep && { keep: true }), legs: part('legs'), arms: part('arms', turn && { turn: [turn.map((v, i) => v + 2 * at[i])] }), hanging: part('hanging') };
  if (isAdded('eyes') && side.eyes) view.eyes = { ...source.front.eyes, at: ready.map(([c, r]) => [c + at[0], r + at[1]]) };
  if (isAdded('legs') && side.legs) view.legs = { ...source.front.legs, cols: side.legs.map(c => c + at[0]) };
  if (isAdded('arms')) view.arms = asideOf(source.front.arms, { row: (side.armRow ?? arms.row) + at[1] });
  if (isAdded('hanging')) view.hanging = { ...source.front.hanging, parts: partsOn(body, side, w, h).map(q => ({ at: q.at.map((v, i) => v + at[i]), art: q.art })) };
  // (Its mouth went as far aside as its middle. "None" is said of the whole companion.)
  const lips = partIn(source.front, 'mouth'), aside = side.mouths && side.mouths[0][0] - body.mouths[0][0];
  if (aside !== undefined) view.mouth = place(lips.boxes[0].map((v, i) => v + (i % 2 ? dy : dx + aside))).map((v, i) => clamp(v, 0, long[i % 2] - 1)); else if (lips.how === 'none') view.mouth = lips;
  if (source.front.head) { const { cols, top } = side.head || { cols: [0, w - 1], top: 0 }; view.head = { cols: cols.map(c => c + at[0]), top: top + at[1] }; }
  return view;
}
// The smallest box with all of these squares in it, or null for none.
function around(squares) {
  if (!squares.length) return null;
  const cs = squares.map(q => q[0]), rs = squares.map(q => q[1]);
  return [Math.min(...cs), Math.min(...rs), Math.max(...cs), Math.max(...rs)];
}
