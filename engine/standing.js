// A companion as it stands at rest, as a grid of squares in letters: what somebody begins a picture of an animation from,
// where every picture is the whole figure, its limbs and eyes painted in.
//
//   standingFigure(design, view, { colors, later })  → { art, colors, follows, parts, under } or null
//
//   art      rows of letters, "." for nothing. The lowest row is the lowest square there is of it; it's as wide in odd or
//            even as the main drawing of that view, whose middle is its middle, and no wider or higher than it has to be
//            (4 by 2 at least: the engine draws nothing smaller). From the side it faces right
//   colors   letter -> "#rrggbb", for the letters in art: the color as it looks, a see-through one as if it were solid.
//            Without `colors` given the letters are the first of PAINT_LETTERS, in the order they come in art, and the
//            colors are in small letters. With them (those of a made companion's source) a square takes the letter that has
//            its color there, of several the first in the order of PAINT_LETTERS, and only a color that isn't there gets a
//            free letter, one of `later` only when no other is free. There are at most 32 letters without, 64 with those
//            given: beyond that the colors with the fewest squares take the nearest of the others
//   follows  letter -> the letter of the design that is drawn there, or the name of the limb that has that color ("arms",
//            "hands", "armsR", "handsR", "legs", "feet": arms.js), for those that have one: the engine's own eyes have none.
//            Two of these with one color are two letters here too; with `colors` given they share one, and it follows the
//            one with the most squares (one that the design draws as another now and then, as an eye that shuts, only when
//            there is no other)
//   parts    { eyes, arms, legs, tail, hanging }: each a list of parts, from the left to the right, and each part a list of
//            the squares that can be seen of it, [column, row] in art. A part that can't be seen isn't there. What a hand
//            holds belongs to its arm, a painted eye is the squares that change when it shuts or looks aside, and
//            those around an eye of the engine's belong to that one
//   under    how many rows its lowest square lies below the last row of its main drawing, where the rig puts that: as many
//            as its legs are long; 0 for one without, or more where an arm or what it holds reaches further down. What hangs
//            from the body never does (hangingLimbs in careful.js). Below 0 when the last rows of its drawing are empty
//
// null: it has no drawing for that view (of a block it's the one block.js has), there is nothing to see, or the grid would be larger than 48.
// It is what the rig draws (at-rest.js), and nothing is worked out here a second time. Pure: nothing from the browser, and
// the design isn't changed.

import { limbColors } from './arms.js';
import { atRest, mainOf, squareOf, underLimb } from './at-rest.js';
import { asDrawing } from './block.js';
import { toLab } from './color.js';
import { LIMITS, PAINT_LETTERS, drawnAs } from './design-check.js';
import { buildCompanion } from './rig.js';
import { lookFor } from './skins.js';

const MOST = 32;                                               // letters, where no colors are given

export function standingFigure(design, view, { colors, later = [] } = {}) {
  const figure = figureOf(design, view), frame = figure && frameOf(figure);
  if (!frame) return null;
  const { left, top, w, h } = frame, cells = Array.from({ length: h }, () => Array(w).fill('.')), place = ({ c, r }) => [c - left, r - top];
  const squares = [...figure.squares.values()].sort(inOrder), { letters, ...named } = lettersFor(squares, asDrawing(design).body, colors, later);
  squares.forEach((q, i) => { const [c, r] = place(q); cells[r][c] = letters[i]; });
  const parts = Object.fromEntries(Object.entries(figure.parts).map(([kind, list]) => [kind, list.map(part => [...part].sort(inOrder).map(place))]));
  return { art: cells.map(row => row.join('')), ...named, parts, under: figure.lowest - figure.rig.bottom };
}
const inOrder = (a, b) => a.r - b.r || a.c - b.c;

// The grid around some squares: { left, top, w, h }, or null when it would be too large. (No smaller than the engine draws
// a body, or a picture that begins with it would be stretched: bodyNow in rig.js.)
function frameOf({ squares, lowest, wide }) {
  const all = [...squares.values()], cs = all.map(q => q.c), first = Math.min(...cs), last = Math.max(...cs), h = Math.max(2, lowest - Math.min(...all.map(q => q.r)) + 1);
  let w = 4 + wide % 2;
  while (-Math.floor(w / 2) > first || w - 1 - Math.floor(w / 2) < last) w += 2;
  return w > LIMITS.side || h > LIMITS.side ? null : { left: -Math.floor(w / 2), top: lowest - h + 1, w, h };
}

// ---------- its squares, and whose they are ----------

// It at rest (atRest) with the parts its squares belong to, or null: { squares, lowest, rig, design, pose, parts (as above,
// but each a list of `squares`; `engine` on a square says that the engine draws an eye there), lies: the squares of each eye
// the engine draws, a Set of them (squareOf) for one after the other, wide: how wide its main drawing is }.
export function figureOf(design, view) {
  const rest = atRest(design, view);
  return rest && { ...rest, ...partsOf(rest, [...rest.squares.values()]), wide: mainOf(design, view)[0].length };
}

// The same drawing again, with a sign in place of the letters of each part: it has the same pixels in the same places, so
// a square's tag there says whose it is. (The rig takes any letter, and gives an eye whatever colors the pose names.)
const SIGNS = { behind: '\uE000', hanging: '\uE001', arms: '\uE002', legs: '\uE003', tail: '\uE004', items: '\uE005' }, EYE = 'eye';
const PART = new Map(Object.entries(SIGNS).map(([part, sign]) => [sign, part]));
const signed = (art, sign) => (Array.isArray(art) ? art.map(one => signed(one, sign)) : typeof art === 'string' ? art.replace(/[^. ]/g, sign) : art);
const withSigns = (of, sign, ...keys) => of && { ...of, ...Object.fromEntries(keys.filter(key => of[key]).map(key => [key, signed(of[key], sign)])) };
function signedAll({ body, items = {}, ...design }) {
  const view = of => of && { ...withSigns(of, SIGNS.behind, 'behind'), hanging: of.hanging && { ...of.hanging, parts: of.hanging.parts.map(q => withSigns(q, SIGNS.hanging, 'art')) } };
  const { tail } = body.side || {}, side = body.side && { ...view(body.side), tail: tail && { ...withSigns(tail, SIGNS.tail, 'art'), tip: withSigns(tail.tip, SIGNS.tail, 'art') } };
  return { ...design, items: Object.fromEntries(Object.entries(items).map(([name, item]) => [name, withSigns(item, SIGNS.items, 'art')])),
    body: { ...view(body), side, arms: withSigns(body.arms, SIGNS.arms, 'art', 'artR', 'sideArt'), legs: withSigns(body.legs, SIGNS.legs, 'art', 'sideArt') } };
}
// Whose a pixel is by its tag there: a part, "items", "behind", or null for the body's own. (Without a drawing a limb has a
// name for a letter. A color that is no tag is a thing of the engine's own, in a hand.)
const partOf = tag => (tag === EYE ? 'eyes' : tag[0] !== '@' ? 'items' : /^@~?arms|^@hands/.test(tag) ? 'arms' : /^@(legs|feet)$/.test(tag) ? 'legs' : PART.get(tag.slice(1)) ?? null);
const pixelsOf = ({ px, limb }) => px || limb.px;

function partsOf({ design, pose, rig }, squares) {
  const { body } = design, { eyes = {}, side } = body, glow = (pose.view === 'side' && side.eye?.glow) || eyes.glow;
  const marked = signedAll(design), marks = { ...pose, eyeColors: { white: EYE, iris: EYE, ...(glow && { glow: EYE }) } }, { layers } = buildCompanion(marked, marks, 0);
  const parts = { eyes: [], arms: [], legs: [], tail: [], hanging: [] }, known = new Map(), painted = [];
  const add = (part, which, q) => { const key = `${part} ${which}`; if (!known.has(key)) { known.set(key, []); parts[part].push(known.get(key)); } known.get(key).push(q); };
  // A limb that turns has a layer of its own. Thin arms and legs are among the body's pixels: an arm to each side, a leg in each column.
  const alone = layers.map(layer => pixelsOf(layer).every(q => partOf(q[2]) !== null)), holds = layers.map((_, i) => armThatHolds(rig.layers, layers, i));
  // On which squares each of the engine's eyes lies, one by one. (Where two do, the last one shows.)
  const lies = eyePlaces(body, pose.view).map(place => new Set(buildCompanion(withEyes(marked, pose.view, [place]), marks, 0).px.filter(q => q[2] === EYE).map(([c, r]) => squareOf(c, r))));
  const changing = new Set([eyes.closed, eyes.gaze?.left, eyes.gaze?.right].flatMap(swap => Object.keys(swap || {})));
  for (const q of squares) {
    const part = partOf(pixelsOf(layers[q.layer])[q.at][2]);
    q.engine = part === 'eyes';
    if (part === 'eyes') add(part, lies.findLastIndex(all => all.has(squareOf(q.c, q.r))), q);
    else if (part === 'arms') add(part, alone[q.layer] ? q.layer : q.c < 0 ? 'left' : 'right', q);
    else if (part === 'legs') add(part, alone[q.layer] ? q.layer : `column ${q.c}`, q);
    else if (part === 'items') add('arms', holds[q.layer], q);
    else if (part === 'hanging') add(part, q.layer, q);
    else if (part === 'tail') add(part, 0, q);
    else if (part === null && changing.has(q.tag.slice(1))) painted.push(q);
  }
  for (const spot of spots(painted)) { const eye = parts.eyes.find(eye => eye.some(a => spot.some(b => touch(a, b)))); if (eye) eye.push(...spot); else parts.eyes.push(spot); }
  const leftmost = part => Math.min(...part.map(q => q.c)), highest = part => Math.min(...part.map(q => q.r));
  for (const list of Object.values(parts)) list.sort((a, b) => leftmost(a) - leftmost(b) || highest(a) - highest(b));
  return { parts, lies };
}
// The layer of the arm that holds what is in layer `thing`: the one that is nearest to it. (It lies in its fist.)
function armThatHolds(layers, marked, thing) {
  const whose = marked.map(layer => pixelsOf(layer).length > 0 && [...new Set(pixelsOf(layer).map(q => partOf(q[2])))].join()), lie = i => layers[i].px || underLimb(layers[i].limb);
  if (whose[thing] !== 'items') return null;
  const its = lie(thing), far = i => Math.min(...lie(i).flatMap(([c, r]) => its.map(q => Math.hypot(q[0] - c, q[1] - r))));
  return whose.flatMap((part, i) => (part === 'arms' ? [[far(i), i]] : [])).reduce((near, one) => (one[0] < near[0] ? one : near), [Infinity, thing])[1];
}

// Where the engine's eyes begin in the main drawing of a view, and the design with others in their place.
export const eyePlaces = ({ eyes, side }, view) => (eyes?.style === 'none' ? [] : (view === 'side' ? side.eyes : eyes?.at) ?? []);
export function withEyes(design, view, places) {
  const { body } = design;
  return { ...design, body: view === 'side' ? { ...body, side: { ...body.side, eyes: places } } : { ...body, eyes: { ...body.eyes, at: places } } };
}

// Squares that touch, also at a corner, as one list each.
const touch = (a, b) => Math.abs(a.c - b.c) <= 1 && Math.abs(a.r - b.r) <= 1;
function spots(squares) {
  const left = new Set(squares), out = [];
  for (const first of left) {
    const spot = [first];
    left.delete(first);
    for (const q of spot) for (const other of left) if (touch(q, other)) { left.delete(other); spot.push(other); }
    out.push(spot);
  }
  return out;
}

// ---------- letters ----------

// { letters: one for each of these squares, colors, follows }.
function lettersFor(squares, body, given, later) {
  const byColor = !!given, own = [...PAINT_LETTERS].filter(ch => byColor && Object.hasOwn(given, ch)), changes = drawnAs(body), named = { ...body.palette, ...limbColors(body) }, kinds = new Map();
  const letterOf = ({ tag }) => (tag[0] === '@' && Object.hasOwn(named, tag.slice(1)) ? tag.slice(1) : ''), kindOf = q => (byColor ? q.color : q.color + letterOf(q));
  // All that gets one letter: the squares of one color, and without colors given of one letter or limb of the design.
  for (const q of squares) {
    if (!kinds.has(kindOf(q))) kinds.set(kindOf(q), { color: q.color, count: 0, of: new Map(), letter: own.find(ch => given[ch].toLowerCase() === q.color) });
    const kind = kinds.get(kindOf(q)), letter = letterOf(q);
    kind.count++;
    if (letter) kind.of.set(letter, (kind.of.get(letter) || 0) + 1);
  }
  // (When there are too few, first those go that have the color of another one, then those with the fewest squares. Of as
  // many the one that comes first stays.)
  const free = [...PAINT_LETTERS].filter(ch => !own.includes(ch)).sort((a, b) => later.includes(a) - later.includes(b)).slice(0, byColor ? undefined : MOST), fresh = [...kinds.values()].filter(kind => !kind.letter);
  const twice = kind => fresh.some(other => other !== kind && other.color === kind.color && (other.count > kind.count || (other.count === kind.count && fresh.indexOf(other) < fresh.indexOf(kind))));
  const stay = new Set(fresh.length <= free.length ? fresh : [...fresh].sort((a, b) => twice(a) - twice(b) || b.count - a.count).slice(0, free.length));
  for (const kind of fresh) if (stay.has(kind)) kind.letter = free.shift();
  const colors = {}, follows = {}, all = { ...Object.fromEntries(own.map(ch => [ch, given[ch]])), ...Object.fromEntries([...stay].map(kind => [kind.letter, kind.color])) };
  for (const kind of kinds.values()) {
    const [first] = [...kind.of].sort(([a, n], [b, m]) => (changes(b).length === 1) - (changes(a).length === 1) || m - n);
    if (first && kind.letter) follows[kind.letter] = first[0];
  }
  // (Of several as near the one that stays what it is, so no part of a number shuts with the eyes.)
  const steady = ch => !follows[ch] || changes(follows[ch]).length === 1, calm = Object.keys(all).sort((a, b) => steady(b) - steady(a));
  for (const kind of kinds.values()) kind.letter ??= nearest(kind.color, all, calm);
  for (const { letter } of kinds.values()) colors[letter] = all[letter];
  return { letters: squares.map(q => kinds.get(kindOf(q)).letter), colors, follows };
}
// The letter of the color that looks most like it, of several the first in `letters`.
function nearest(color, all, letters) {
  const [l, a, b] = toLab(color), far = hex => { const q = toLab(hex); return Math.hypot(q[0] - l, q[1] - a, q[2] - b); };
  return letters.reduce((best, ch) => (far(all[ch]) < far(all[best]) ? ch : best));
}
