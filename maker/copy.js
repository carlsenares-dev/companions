// One of our companions as a drawing in the pixel editor: what somebody begins with who wants one like it, but their own.
//
//   copyOf(design)  → { source, lost } or null
//
//   source  as cleanSource (engine/made-source.js) gives it back. It has the companion's drawing, its own limbs and eyes as
//           ready parts beside it, its mouth marked if the design says where it is, and painted in what else is seen of it at
//           rest: a tail, a cape, what it holds. Painted in, that stands still. It moves as every drawn companion does. Each of
//           its colors has a name (begun in source.js), so a copy is ready to begin with wherever somebody asks for one
//   lost    what stays with the companion it was made from, in this order:
//             moves       ways to walk, travel, sleep, attack or pass the time that only it has, and what glows around it
//             poses       drawings for some of them, or of another form of it
//             skins       skins of its own
//             seeThrough  a color that was see-through is solid
//             moving      something of it that moves stands still, or moves in a simpler way
//             held        what it holds stands still
//             blink       its eyes shut in another way
// null: it can't be copied like this. It is larger than a drawing can be, or the copy would look different at rest (more than
// LIMIT of its squares, in any view), move in another way, or not blink where the companion does.
//
// The same design always gives the same copy but for those names, which are others each time, and isn't changed. Nothing from the browser.
//
// Of its eyes, arms, legs and what hangs from it each comes in the first of these ways that looks as it does on the
// companion (waysOf):
//   ready    with the engine's fields the design has for them, as far as a source knows them (ADDED). Of its arms it can be only
//            those in front, or only one
//   painted  in the drawing, with a frame around each. Legs are framed from the row under the body on, or, where something
//            else reaches down between them, only from below that: what is above stays part of the body. What still reaches
//            down there isn't painted
//   none     in the drawing, as part of the body. Never its legs
//
// Squares are counted as in its main drawing of that view, [0, 0] top left. Those outside have numbers below 0, or beyond it.
// The copy stands on the same ground, with that drawing in the same place.

import { NEEDS, kindOf } from '../engine/design-check.js';
import { ADDED, FREE_BY, LARGEST, MOST, PAINT_LETTERS, SMALLEST, cleanPart, cleanSource, mayPick, same } from '../engine/made-source.js';
import { laidFlat, mainOf, squareOf, standsAtRest } from '../engine/at-rest.js';
import { partsOn } from '../engine/careful.js';
import { ACTIONS } from '../engine/catalog.js';
import { opaque } from '../engine/color.js';
import { MADE_MOVES } from '../engine/made-moves.js';
import { colorOf } from '../engine/pixels.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { figureOf } from '../engine/standing.js';
import { alone, apart, asideOf, together } from './arms.js';
import { build } from './plans/free.js';
import { apart as unlike } from './shades.js';
import { begun } from './source.js';

export const LIMIT = 0.03;                                     // of the squares the companion shows
const EMPTY = '.', NONE = Object.freeze({ how: 'none' }), LEG = 8;   // (LEG: how wide a leg can be)
const ROUNDS = 12;                                             // (as good as always 2 or 3 are enough)
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const at = (c, r) => `${c},${r}`, placeOf = key => key.split(',').map(Number);

// Clawd is a block without a drawing, so its copy was drawn by hand.
const DRAWN = { clawd: { plan: 'free', by: FREE_BY, kind: 'legs', colors: { B: '#D77757', K: '#211A16' },
  front: { art: ['..BBBBBBBBBBBB..', '..BBKBBBBBBKBB..', 'BBBBBBBBBBBBBBBB', '..BBBBBBBBBBBB..', '...B.B....B.B...'],
    eyes: { how: 'painted', boxes: [[4, 1, 4, 1], [11, 1, 11, 1]] }, legs: { how: 'painted', boxes: [[3, 4, 3, 4], [5, 4, 5, 4], [10, 4, 10, 4], [12, 4, 12, 4]] },
    arms: { how: 'painted', boxes: [[0, 2, 1, 2], [14, 2, 15, 2]] }, hanging: { how: 'none' } },
  side: { from: 'front' }, picks: { walk: 'walk', sleep: 'bed', attack: 'sword' } } };

export function copyOf(design) {
  const copy = copied(design);
  return copy && { ...copy, source: begun(copy.source) };
}
function copied(design) {
  const { body } = design;
  if (!mainOf(design, 'front')) {
    const source = Object.hasOwn(DRAWN, design.id) ? cleanSource(DRAWN[design.id]) : null;
    return source && { source, lost: lostOf(design, { source, views: [], how: {} }) };
  }
  // (One that always faces the same way has one drawing: the one from the front, which it shows whenever it stands.)
  const views = (body.faces !== 'right' && body.side?.art ? ['front', 'side'] : ['front']).map(name => seen(design, name));
  if (views.includes(null)) return null;
  const ways = waysOf(design, views);
  if (!ways.legs.length) return null;
  const step = { eyes: 0, arms: 0, hanging: 0, legs: 0 }, colors = colorsOf(design, views);
  for (;;) {
    const how = Object.fromEntries(Object.entries(ways).map(([part, all]) => [part, all[step[part]]])), got = tried(design, views, colors, how);
    const copy = got && !got.wrong.length ? finished(design, views, got, how) : got;
    if (!copy?.wrong) return copy;
    for (const part of copy.wrong) if (++step[part] >= ways[part].length) return null;
  }
}

// The ways each part can come in, the first one first.
function waysOf({ body }, views) {
  const has = part => views.some(view => view.parts[part].length), ready = { eyes: body.eyes?.style !== 'none' && has('eyes'), arms: !!body.arms && body.arms.style !== 'none', hanging: has('hanging') };
  const longs = views.map(view => view.long).filter(Boolean), long = longs.length ? Math.min(...longs) : 0;
  return {
    eyes: [...(ready.eyes ? ['ready'] : []), ...(has('eyes') ? ['painted'] : []), 'none'],
    // (An arm can be too far in for a ready one, where the drawing got wider at its side, or covered by what it holds. Then only the
    // front has ready arms, or there is only one.)
    arms: [...(ready.arms ? ['ready', ...(views.length > 1 ? ['front'] : []), 'left', 'right'] : []), 'none'],
    hanging: [...(ready.hanging ? ['ready'] : []), 'none'],
    // (A number: painted, that many rows long.)
    legs: kindOf(body) === 'legs' ? [...(views[0].long && longs.every(n => n === long) ? ['ready'] : []), ...Array.from({ length: long }, (_, i) => long - i)] : ['none'],
  };
}

// ---------- the companion ----------
// What is seen of it in a view, or null:
//   art, W, H   its main drawing and its size
//   shown       Map(square → color)
//   parts       { eyes, arms, legs, hanging }: the squares of each
//   long        how many rows its legs go down from the drawing (to the ground: a slanted one can reach below it)
//   L0          the column where the engine puts the drawing (rig.js)
//   through     whether some of it is see-through
function seen(design, name) {
  const figure = figureOf(design, name);
  if (!figure) return null;
  const { rig: { L0, top, bottom }, squares, parts } = figure, art = mainOf(design, name), W = art[0].length, H = art.length, key = q => at(q.c - L0, q.r - top);
  const look = lookFor(design), through = [...squares.values()].some(({ tag, c, r }) => opaque(colorOf(tag, c, r, 0, look)) < 255);
  return { name, art, W, H, L0, through, shown: new Map([...squares.values()].map(q => [key(q), q.color])), parts: Object.fromEntries(Object.entries(parts).map(([part, list]) => [part, list.map(one => one.map(key))])),
    long: clamp(Math.max(...parts.legs.flat().map(q => q.r), bottom) - bottom, 0, -1 - bottom) };
}
// The letters of its colors: { letter: the one for a letter of the design ("." for one that can't be seen), value: the same for a
// field of a ready part, whatever it holds, of: the one for a color that shows, kept: the color it gets, all: letter → color }. With more colors
// than a drawing can have, the one with the fewest squares gets the letter of the one most like it, again and again.
function colorsOf(design, views) {
  const { body } = design, { arms = {}, legs = {}, eyes, hanging, side } = body, look = lookFor(design), count = new Map();
  const solid = ch => { const color = ch === EMPTY || ch === ' ' ? '' : colorOf(ch === MAIN ? look.main : `@${ch}`, 0, 0, 0, look); return color && opaque(color) ? color.slice(0, 7).toLowerCase() : null; };
  const add = (color, n = 0) => { if (color) count.set(color, (count.get(color) ?? 0) + n); };
  for (const view of views) { view.art.join('').split('').forEach(ch => add(solid(ch))); view.shown.forEach(color => add(color, 1)); }
  for (const rows of [arms.art, arms.artR, arms.sideArt, legs.art, legs.sideArt, ...[hanging, side?.hanging].flatMap(q => (q?.parts ?? []).map(part => part.art))]) (rows ?? []).flat().join('').split('').forEach(ch => add(solid(ch)));
  for (const [, ch] of JSON.stringify([eyes, side?.eye]).matchAll(NAMED)) add(solid(ch));

  const into = new Map(), left = [...count.keys()], less = (a, b) => (count.get(b) < count.get(a) ? b : a);
  while (left.length > MOST.colors) {
    const [few] = left.splice(left.indexOf(left.reduce(less)), 1), near = left.reduce((best, color) => (unlike(color, few) < unlike(best, few) ? color : best));
    count.set(near, count.get(near) + count.get(few));
    into.set(few, near);
  }
  const kept = color => { while (into.has(color)) color = into.get(color); return color; }, of = color => PAINT_LETTERS[left.indexOf(kept(color))], letter = ch => { const color = solid(ch); return color ? of(color) : EMPTY; };
  const value = v => (typeof v !== 'string' ? v : v[0] === '#' ? v.slice(0, 7) : v[0] === '@' ? v.replace(/(main|.)$/u, letter) : v);
  return { letter, value, of, kept, all: Object.fromEntries(left.map((color, i) => [PAINT_LETTERS[i], color])) };
}
const MAIN = 'main', NAMED = /"@~?(main|.)"/gu;                // (how an eye's color names a letter of the design)

// ---------- a copy with each part in one of its ways ----------
// What that gives: { source, design (what is built from it), drawings: each view's (placed), wrong: the parts that have to come in
// another way }. null: it can't be built, or is too large. What the copy doesn't show as the companion does is painted in, until
// nothing more can be done about it.
function tried(design, views, colors, how) {
  const { body } = design, floats = kindOf(body) === 'floats', leg = body.legs?.length ?? 0;
  // How far below its drawing something reaches in every view, so that one that floats is that much larger, and lower.
  const extra = floats ? clamp(Math.min(...views.map(({ H, shown }) => Math.max(...[...shown.keys()].map(key => placeOf(key)[1])) - H + 1)), 0, leg - 1) : 0;
  const wide = Math.max(1, ...views.flatMap(view => view.parts.legs.map(boxOf)).map(box => box[2] - box[0] + 1));
  // first: the row from which on nothing but legs is painted, and nothing at all where they are ready ones.
  const drawings = views.map(view => {
    const first = view.H + (typeof how.legs === 'number' ? view.long - how.legs : extra), squares = new Map();
    view.art.forEach((row, r) => [...row].forEach((ch, c) => { const letter = colors.letter(ch); if (letter !== EMPTY) squares.set(at(c, r), letter); }));
    const legs = typeof how.legs === 'number' ? legsFrom(view, first, wide) : [], eyes = how.eyes === 'painted' ? eyesIn(view) : [];
    for (const key of legs.flat()) squares.set(key, colors.of(view.shown.get(key)));
    return { ...view, first, squares, slants: legs.some(slanted), boxes: { legs: legs.map(boxOf), eyes: eyes.map(boxOf) }, arms: { left: body.arms?.at ?? 0, right: body.arms?.at ?? 0, aside: 0 } };
  });
  if (drawings.some(({ boxes: { legs }, slants }) => legs.some((box, i) => box[2] - box[0] >= LEG || legs.slice(0, i).some(other => box[0] <= other[2] && other[0] <= box[2])) || (slants && how.legs > 1))) return { wrong: ['legs'] };
  for (let round = 0; ; round++) {
    for (const drawing of drawings) drawing.frame = frameOf(drawing);
    if (drawings.some(({ frame: { w, h } }) => w > LARGEST || h > LARGEST)) return null;
    const { source, wrong } = sourceOf(design, drawings, colors, how, floats ? leg - extra : 0);
    if (wrong.length) return { wrong };
    const got = build(source);
    if (!got.design) return null;
    for (const drawing of drawings) { drawing.placed = placed(got, drawing); drawing.copy = seen(got.design, drawing.name); }
    if (round < ROUNDS && (drawings.map(drawing => armsMoved(design, got.design, drawing, how)).includes(true) || drawings.map(drawing => painted(drawing, colors)).includes(true))) continue;
    return { source, design: got.design, drawings, wrong: wrongOf(drawings, colors) };
  }
}
const boxOf = keys => { const places = keys.map(placeOf), cs = places.map(q => q[0]), rs = places.map(q => q[1]); return [Math.min(...cs), Math.min(...rs), Math.max(...cs), Math.max(...rs)]; };

// The squares of each leg from row `first` on. Where it shows no legs in this view (it sits), all there is from there on is legs,
// side by side and each `wide`: as wide as they are in the other view, or they'd turn beside their middle there.
function legsFrom({ parts, long, shown, H }, first, wide) {
  const low = keys => keys.filter(key => { const r = placeOf(key)[1]; return r >= first && r < H + long; }), legs = new Map();
  if (long) return parts.legs.map(low).filter(keys => keys.length);
  const all = low([...shown.keys()]), cs = all.map(key => placeOf(key)[0]), left = Math.min(...cs), each = Math.max(wide, Math.ceil((Math.max(...cs) - left + 1) / MOST.legs));
  for (const key of all) { const i = Math.floor((placeOf(key)[0] - left) / each); legs.set(i, [...(legs.get(i) ?? []), key]); }
  return [...legs.values()];
}
// Whether a leg begins beside the middle of its frame, where it turns: walking it would come off the body.
function slanted(leg) {
  const [c0, r0, c1] = boxOf(leg), [t0, , t1] = boxOf(leg.filter(key => placeOf(key)[1] === r0));
  return Math.abs(t0 + t1 - c0 - c1) > 2;
}
// The squares of each eye that is drawn: those that change when it shuts, and what is right beside them in one of their colors.
function eyesIn({ parts, shown }) {
  return parts.eyes.map(eye => {
    const mine = new Set(eye), colors = new Set(eye.map(key => shown.get(key)));
    for (const [c, r] of eye.map(placeOf)) for (const dc of [-1, 0, 1]) for (const dr of [-1, 0, 1]) if (colors.has(shown.get(at(c + dc, r + dr)))) mine.add(at(c + dc, r + dr));
    return [...mine];
  });
}

// The grid around a drawing and all that was painted beside it: how many columns and rows there are before the drawing's first
// ones, and its size.
function frameOf({ W, H, squares }) {
  const places = [...squares.keys()].map(placeOf), cs = places.map(q => q[0]), rs = places.map(q => q[1]), left = Math.max(0, -Math.min(...cs)), top = Math.max(0, -Math.min(...rs));
  return { left, top, w: Math.max(SMALLEST, left + Math.max(W, Math.max(...cs) + 1)), h: Math.max(SMALLEST, top + Math.max(H, Math.max(...rs) + 1)) };
}
// Where the companion's own drawing lies in the copy that was built, as [column, row] of its first square there.
function placed({ design: { body }, parts }, { name, frame }) {
  const { cols, top } = (name === 'side' ? body.side : body).head || { cols: [0], top: 0 }, was = parts[name].head;
  return [frame.left + cols[0] - was.cols[0], frame.top + top - was.top];
}

// { source, wrong: the ready parts that go beyond what a source can have }.
function sourceOf(design, drawings, colors, how, height) {
  const { body } = design, { letter, value, all } = colors, wrong = new Set(), views = {};
  const rowsOf = rows => (Array.isArray(rows) ? rows.map(rowsOf) : [...rows].map(letter).join(''));
  const fields = (part, from) => ({ how: 'added', ...Object.fromEntries(ADDED[part].filter(key => from[key] !== undefined).map(key => [key, /^(art|artR|sideArt)$/.test(key) ? rowsOf(from[key]) : value(from[key])])) });
  for (const { name, art: shape, W, H, long, squares, boxes, arms: places, frame: { left, top, w, h } } of drawings) {
    const aside = name === 'side', own = aside ? body.side : body, move = ([c, r]) => [c + left, r + top], framed = part => (boxes[part].length ? { how: 'painted', boxes: boxes[part].map(([c0, r0, c1, r1]) => [...move([c0, r0]), ...move([c1, r1])]) } : NONE);
    const art = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => squares.get(at(c - left, r - top)) ?? EMPTY).join(''));
    const ready = {
      eyes: () => { const all = (aside ? own.eyes : body.eyes.at) ?? []; return all.length ? { ...fields('eyes', { ...body.eyes, ...(aside && own.eye) }), at: all.map(move) } : NONE; },
      legs: () => (long ? { ...fields('legs', body.legs), ...(long !== (body.legs.length ?? 1) && { length: long }), cols: ((aside && own.legs) || body.legs.cols).map(c => clamp(c, 0, W - 1) + left) } : NONE),
      arms: () => {
        const rowOf = row => clamp(row, 0, H - 1) + top;
        if (aside && how.arms === 'front') return NONE;
        if (aside) return asideOf(views.front.arms, { row: rowOf(own.armRow ?? body.arms.row), ...(places.aside && { at: places.aside }) });
        const all = fields('arms', { ...body.arms, at: 0, row: rowOf(body.arms.row) }), some = how.arms === 'left' || how.arms === 'right' ? alone(all, how.arms) : all, one = apart(some);
        const arms = together(some, one.left && { ...one.left, at: places.left }, one.right && { ...one.right, at: places.right });
        return { ...arms, ...(arms.right && arms.artR && !arms.sideArt && { sideArt: arms.artR }) };   // (one that has a place of its own would look from the side as in front)
      },
      hanging: () => { const parts = partsOn(body, aside ? own : undefined, W, H).map(({ at: place, art }) => ({ at: move(place), art: rowsOf(art) })); return parts.length ? { ...fields('hanging', { ...body.hanging, ...(aside && own.hanging) }), parts } : NONE; },
    };
    views[name] = { art };
    for (const part of ['eyes', 'legs', 'arms', 'hanging']) {
      const made = how[part] === 'none' ? NONE : how[part] === 'painted' || typeof how[part] === 'number' ? framed(part) : ready[part]();
      if (!same(made, cleanPart(part, made, art, all))) wrong.add(part);
      views[name][part] = made;
    }
    const mouth = mouthIn(shape, own);
    if (mouth) views[name].mouth = mouth.map((v, i) => v + (i % 2 ? top : left));
    if (own.head) views[name].head = { cols: own.head.cols.map(c => c + left), top: (own.head.top ?? 0) + top };
  }
  const faces = body.faces === 'right', side = !faces && { side: views.side ? { from: 'drawn', ...views.side } : { from: 'front' } };
  const source = { plan: 'free', by: FREE_BY, kind: kindOf(body), ...(height && { height: clamp(height, 1, MOST.height) }), ...(isFirm(design) && { firm: true }), ...(faces && { faces: 'right' }),
    colors: usedIn(Object.values(views), all), front: views.front, ...side, picks: {} };
  return { source, wrong: [...wrong] };
}
// Its mouth in a view as a box, where the design says one place for it: the squares right there whose letter covers little of the
// drawing and isn't that of the nose above, and all that goes on from them in the same letters (the corners of a smile can be a
// square away). Where there are none, that place alone. Null where it's beside the drawing.
const RARE = 0.08, WIDE = 6, NEAR = [[-1, -1], [0, -1], [1, -1], [-2, 0], [-1, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1]];
function mouthIn(art, { mouths, mouth, nose }) {
  const [place, second] = mouths ?? (mouth ? [mouth] : []);
  if (!place || second) return null;
  const [c0, r0] = place, left = Math.floor(c0), right = Math.ceil(c0), letterAt = ([c, r]) => art[r]?.[c] ?? EMPTY, all = art.join('').replaceAll(EMPTY, '');
  const above = nose && nose[1] < r0 ? letterAt(nose.map(Math.round)) : EMPTY, isRare = ch => ch !== EMPTY && ch !== above && all.split(ch).length - 1 < RARE * all.length;
  const lips = [r0, r0 + 1, r0 - 1].map(r => Array.from({ length: right - left + 3 }, (_, i) => [left - 1 + i, r]).filter(q => isRare(letterAt(q)))).find(row => row.length);
  if (!lips) return [left, right].some(c => letterAt([c, r0]) !== EMPTY) ? [left, r0, right, r0] : null;
  const letters = new Set(lips.map(letterAt)), known = new Set(lips.map(q => at(...q)));
  for (const [c, r] of lips) for (const [dc, dr] of NEAR) {
    const next = [c + dc, r + dr];
    if (known.has(at(...next)) || !letters.has(letterAt(next)) || Math.abs(next[0] - c0) > WIDE || Math.abs(next[1] - r0) > 1) continue;
    known.add(at(...next));
    lips.push(next);
  }
  return boxOf([...known]);
}
// The colors that are there: in a drawing, or named by a part.
function usedIn(views, all) {
  const drawings = views.flatMap(({ art, arms, legs, hanging }) => [art, arms.art, arms.artR, arms.sideArt, legs.art, legs.sideArt, ...(hanging.parts ?? []).map(q => q.art)]);
  const used = new Set([...drawings.flat(2).join(''), ...[...JSON.stringify(views.map(view => view.eyes)).matchAll(NAMED)].map(([, ch]) => ch)]);
  return Object.fromEntries(Object.entries(all).filter(([ch]) => used.has(ch)));
}
// Whether its body has the same size in every shape: it isn't squashed or stretched.
const isFirm = ({ shapes }) => !!shapes && new Set(['normal', 'squash', 'stretch', 'tall'].map(shape => shapes[shape]?.slice(0, 2).join())).size === 1;

// ---------- until it looks like it ----------
// Moves a view's ready arms to where the companion has them, since the copy's drawing can be wider. Whether one had to.
function armsMoved({ body }, { body: { arms, side, art } }, drawing, how) {
  if (how.arms === 'none' || (how.arms === 'front' && drawing.name === 'side')) return false;
  const { name, W, arms: places, placed: [dx] } = drawing, inset = body.arms.at ?? 0, block = body.arms.style === 'block';
  const now = name === 'front' ? { ...places, left: inset + dx, right: art[0].length - (W - inset + dx) } : { ...places, aside: block && arms ? places.aside + (body.side.armCol ?? W - inset) + dx - (side.armCol ?? 0) : 0 };
  drawing.arms = now;
  return !same(now, places);
}
// Goes through the squares where the copy looks different: each(square, the companion's color or undefined, what the copy has).
function eachWrong({ placed: [dx, dy], shown, copy }, colors, each) {
  const has = new Map([...copy.shown].map(([key, color]) => { const [c, r] = placeOf(key); return [at(c - dx, r - dy), color]; }));
  for (const key of new Set([...shown.keys(), ...has.keys()])) { const wanted = shown.has(key) ? colors.kept(shown.get(key)) : undefined; if (wanted !== has.get(key)) each(key, wanted); }
}
// Which part of the copy each square belongs to.
function partsIn({ placed: [dx, dy], copy }) {
  return new Map(Object.entries(copy.parts).flatMap(([part, list]) => list.flat().map(key => { const [c, r] = placeOf(key); return [at(c - dx, r - dy), part]; })));
}
// Paints in, or takes away, what is wrong in the body of a view. Whether there was anything.
function painted(drawing, colors) {
  const parts = partsIn(drawing), { squares, first } = drawing;
  let changed = false;
  eachWrong(drawing, colors, (key, wanted) => {
    const letter = wanted && colors.of(wanted);
    if (parts.has(key) || placeOf(key)[1] >= first || squares.get(key) === letter) return;
    changed = true;
    if (letter) squares.set(key, letter); else squares.delete(key);
  });
  return changed;
}
// The part that has to come in another way: none where the copy looks as the companion does, else the one most of what is
// wrong belongs to. (What is under the body and not of a ready part is something between the legs.)
function wrongOf(drawings, colors) {
  const count = {};
  let over = false;
  for (const drawing of drawings) {
    const parts = partsIn(drawing);
    let all = 0;
    eachWrong(drawing, colors, key => { const part = parts.get(key) ?? 'legs'; all++; count[part] = (count[part] ?? 0) + 1; });
    over ||= all > LIMIT * drawing.shown.size;
  }
  return over ? [Object.keys(count).reduce((most, part) => (count[part] > count[most] ? part : most))] : [];
}

// ---------- what comes out ----------
// The copy, once it is built with its moves and seen from every side: { source, lost }, { wrong } (as above) or null.
function finished(design, views, { source: bare, design: { body }, drawings }, how) {
  const source = cleanSource({ ...bare, picks: picksOf(design, body) }), { design: copy } = build(source), different = new Set();
  if (kindOf(copy.body) !== kindOf(design.body)) return null;
  for (const { name, L0, placed: [dx], copy: { L0: there } } of drawings) for (const face of [1, -1]) {
    // (Facing left, all but a front that doesn't face a way is mirrored.)
    const shift = (name === 'side' || source.faces ? face : 1) * (there + dx - L0), [open, shut] = ['center', 'closed'].map(eyes => ({ is: figure(design, name, { face, eyes }), has: figure(copy, name, { face, eyes }, shift) }));
    const wrong = unalike(open.is, open.has);
    // (What is right on one side and wrong on the other is an arm.)
    if (wrong.size > LIMIT * open.is.size) return how.arms === 'none' ? null : { wrong: ['arms'] };
    if (unalike(open.is, shut.is).size && !unalike(open.has, shut.has).size) return null;
    if ([...unalike(shut.is, shut.has)].some(key => !wrong.has(key))) different.add('blink');
  }
  return { source, lost: lostOf(design, { source, views, how, different }) };
}
// It at rest in a view, facing one way, with its eyes like that: Map(square of the screen → color), `shift` columns moved back.
function figure(design, view, pose, shift = 0) {
  const rest = standsAtRest(design, view), rig = buildCompanion(rest.design, { ...rest.pose, ...pose }, 0);
  return new Map([...laidFlat(rig, lookFor(design)).values()].map(({ c, r, color }) => [squareOf(c - shift, r), color]));
}
const unalike = (a, b) => new Set([...a.keys(), ...b.keys()].filter(key => a.get(key) !== b.get(key)));

// Of its moves those that a drawn companion can have, and this one can do. A general way to travel that it never takes, it doesn't
// take because of its own ones: without any of them the copy can.
const works = (id, body) => Object.entries(MADE_MOVES[id].needs || {}).every(([need, wanted]) => NEEDS[need](wanted, body));
const GENERAL = new Set(ACTIONS.filter(action => action.general).map(({ id }) => id));
function picksOf({ moves = {} }, body) {
  const fits = as => id => mayPick(as, id) && works(id, body), one = as => fits(as)(moves[as]) && { [as]: moves[as] }, some = as => { const all = (moves[as] ?? []).filter(fits(as)); return all.length > 0 && { [as]: all }; };
  const travel = some('travel'), no = (moves.no ?? []).filter(id => mayPick('no', id) && (!GENERAL.has(id) || travel || kindOf(body) === 'floats'));
  return { ...one('walk'), ...one('hop'), ...one('sleep'), ...one('attack'), ...travel, ...some('idle'), ...(no.length && { no }) };
}
function lostOf({ body, moves = {}, skins }, { source: { picks }, views, how, different = new Set() }) {
  const { arms, legs, side } = body, has = value => !!value && Object.keys(value).length > 0;
  const lost = {
    moves: !!body.aura || Object.keys(moves).some(as => as !== 'no' && !same(moves[as], picks[as])),
    poses: [body.variants, side?.variants, side?.left, body.sized, side?.sized].some(has),
    skins: has(skins),
    seeThrough: views.some(view => view.through),
    moving: !!(side?.tail || legs?.splay || body.cycle || body.flicker || body.blink || body.hands) || (!!how.arms && how.arms !== 'ready' && !!arms && arms.style !== 'none')
      || (typeof how.legs === 'number' && views.some(({ long }) => long > how.legs)) || (how.hanging === 'none' && views.some(view => view.parts.hanging.length > 0)),
    held: !!(arms?.grip || arms?.gripL),
    blink: different.has('blink'),
  };
  return Object.keys(lost).filter(code => lost[code]);
}
