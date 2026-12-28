// A companion as it stands, for whoever colors it: all of it on one grid, its arms, legs, tail and eyes too, and for each
// square where it comes from. The rig says that (engine/rig.js takes a square's paint along: here that is the square's own
// address), so nothing about where a limb goes is worked out a second time. No page is needed for it.
//
//   const figures = createFigures(design, id, coloring.hasIris)
//   figures.at(pose, skin) → { pose, w, h, squares, index, axis }, or null where nothing is to be seen
//   figures.colors(pose, skin) → for each of its squares the color it's seen in, "#rrggbb"
//   thingAt(figure, i, { things, skin }) → what somebody means who clicks the square with that number (below)
//   colorThings(design, skin, id) → those things: for each letter all the letters that are one thing with it
//
// design: the companion's own. id: the key the skin has in it. skin: what the engine draws, worn() in ../coloring.js.
// pose: a drawing of its body by its key (engine/ink.js): "front", "side", "left", "front.sit", "side@10x6". It stands in that
// look at that look's own size, with its limbs, without an outfit and without anything of a moment (engine/at-rest.js).
//
// squares: [{ c, r, key, col, row, letter, part, as }], c and r counted from the grid's top left corner. One of three kinds:
//   key, col, row    a square of that drawing (its own body, an arm, a tail, what hangs behind it ...), with its letter. It can
//                    be painted by itself
//   part             a limb in one color, or an eye the engine draws: "arms", "legs", "white", "iris", "eye" ... (PARTS in
//                    ../coloring.js). It has no squares of its own, so it's colored as a whole.
//                    as: the letter whose color an eye has as long as it has none of its own
//   neither          something that isn't its own: a thing in its hand. A letter it may have all the same
// index: Map from r * w + c to the number of the square there. axis: true when it's as good as the same on both sides of its
// middle, which is the middle of the grid then: what is colored on one half has its place on the other.
//
// What a click means, thingAt: { letters, part, squares, paint }
//   squares   the numbers of the squares that light up and change
//   letters   what is colored: all shades of one thing (ui/colorgroups.js), or [part]
//   paint     true: somebody painted there, square by square, so it's these squares that are meant, those beside one another
//             in that same paint, and no letters. The thing under them doesn't light up there, for it wouldn't change there
// null where there is nothing to color.
import { limbColors } from '../../engine/arms.js';
import { standsAtRest, laidFlat } from '../../engine/at-rest.js';
import { isBlockDrawing } from '../../engine/block.js';
import { limbDrawings } from '../../engine/drawings.js';
import { drawingsOf } from '../../engine/own-skin.js';
import { colorOf } from '../../engine/pixels.js';
import { buildCompanion, shapesOf } from '../../engine/rig.js';
import { lookFor } from '../../engine/skins.js';
import { colorGroups } from '../../ui/colorgroups.js';
import { hasIris, PARTS } from '../coloring.js';

// The eyes' colors while their squares are looked for: as texts that nothing else has.
const EYES = { white: '#0D0001', iris: '#0D0002' };
const TWINS = 0.7;                                             // how much of it has a square across from it, when both sides are alike (a tail or a cape may stand out)
const EYE_OF = new Map(Object.entries(EYES).map(([part, color]) => [color, part]));

// A color as the rig names it, "@O" or "@~O" (a shade of it): its letter.
const letterIn = tag => /^@[~^_+]?(.+)$/.exec(tag)?.[1] ?? null, eyeLetter = ({ eyes }, part) => letterIn(eyes?.[part === 'eye' ? 'color' : part]);

export const viewOf = pose => /^[a-z]+/.exec(pose)[0];

// The design as it stands in that pose: { design, pose }, or null.
function standing(design, name) {
  const [, view, look, w, h] = /^(front|side|left)(?:\.([^@]+)|@(\d+)x(\d+))?$/.exec(name) ?? [], side = view !== 'front', shapes = shapesOf(design);
  if (!view) return null;
  const rest = standsAtRest(design, side ? 'side' : 'front') ?? standsAtRest(design, 'front');
  const { body } = design, of = view === 'front' ? body : view === 'side' ? body.side : body.side?.left, own = look && of?.variants?.[look]?.art;
  const pose = { ...rest.pose, view: side ? 'side' : 'front', face: view === 'left' ? -1 : 1, ...(look && { variant: look }), ...(own && { bw: own[0].length, bh: own.length }) };
  if (!w) return { design: rest.design, pose };
  // (One that is drawn for a size stands as the shape of that size does.)
  const shape = Object.values(shapes).find(({ bw, bh }) => bw === Number(w) && bh === Number(h)), sized = of?.sized;
  const still = view === 'front' ? { ...rest.design.body, sized } : { ...rest.design.body, side: view === 'side' ? { ...rest.design.body.side, sized } : rest.design.body.side };
  return { design: { ...rest.design, body: still }, pose: { ...pose, bw: Number(w), bh: Number(h), leg: shape?.leg ?? pose.leg } };
}

// Each square of each drawing as its own address, as if that were its paint.
function addresses(body) {
  const drawings = {};
  for (const [key, rows] of [...drawingsOf(body), ...limbDrawings(body)]) drawings[key] = rows.map((row, r) => Array.from(row, (letter, c) => ({ key, col: c, row: r, letter })));
  return { colors: {}, plain: {}, drawings };
}

// A color somebody chose for "eye" can add an iris to what is drawn. The part stays the one it began with.
export function createFigures(design, id, separate) {
  const figures = new Map(), looks = new WeakMap();
  let addressed = null;                                        // the design with the addresses on it
  const lookOf = skin => { if (!looks.has(skin)) looks.set(skin, lookFor({ ...design, skins: { ...design.skins, [id]: skin } }, id)); return looks.get(skin); };
  const pixelsOf = layer => layer.px ?? layer.limb.px;

  function figureOf(name, skin) {
    const look = lookOf(skin), of = look.design ?? design, { body } = of;
    addressed ??= { ...of, body: { ...body, ink: addresses(body) } };
    const still = standing(addressed, name);
    if (!still) return null;
    const eyeColors = { white: EYES.white, ...((separate ?? hasIris(body, skin)) && { iris: EYES.iris }) };
    const rig = buildCompanion(still.design, { ...still.pose, extra: look.extra, eyeColors }, 0), seen = [...laidFlat(rig, look).values()];
    if (!seen.length) return null;
    // From the front it's as wide on both sides of its middle: between two columns, or in one.
    const { bw } = still.pose, front = viewOf(name) === 'front', odd = Math.round(bw) % 2, most = Math.max(...seen.map(({ c }) => (odd ? Math.abs(c) : c < 0 ? -c : c + 1)));
    const left = front ? -most : Math.min(...seen.map(({ c }) => c)), right = front ? most - (odd ? 0 : 1) : Math.max(...seen.map(({ c }) => c));
    const top = Math.min(...seen.map(({ r }) => r)), h = Math.max(...seen.map(({ r }) => r)) - top + 1, w = right - left + 1;
    const squares = seen.sort((a, b) => a.r - b.r || a.c - b.c).map(({ c, r, tag, layer, at }) => {
      const from = pixelsOf(rig.layers[layer])[at][3], name = letterIn(tag);
      const own = typeof from === 'object' ? from : { key: null, col: null, row: null, letter: null };
      const part = own.key ? null : EYE_OF.get(tag) ?? (tag === 'E' ? 'eye' : PARTS.includes(name) ? name : null);
      return { c: c - left, r: r - top, ...own, letter: own.letter ?? (part || !name ? null : name === 'main' ? body.main ?? null : name), part, as: part && eyeLetter(body, part), layer, at };
    });
    const index = new Map(squares.map(({ c, r }, i) => [r * w + c, i])), own = squares.filter(({ key, part }) => key || part), twin = ({ c, r }) => squares[index.get(r * w + w - 1 - c)];
    return { pose: name, w, h, squares, index, axis: front && body.faces === undefined && own.filter(one => twin(one)?.key || twin(one)?.part).length >= own.length * TWINS };
  }
  // (Where everything is doesn't depend on the colors, so it's looked for once.)
  function at(name, skin) {
    if (!figures.has(name)) figures.set(name, figureOf(name, skin));
    return figures.get(name);
  }
  // The rig once more, with the skin's own paint and eyes: what the engine shows there is what the grid shows.
  function colors(name, skin) {
    const figure = at(name, skin), look = lookOf(skin), still = figure && standing(look.design ?? design, name);
    if (!still) return [];
    const { layers } = buildCompanion(still.design, { ...still.pose, extra: look.extra, eyeColors: look.eyes }, 0);
    return figure.squares.map(({ layer, at: one }) => { const [c, r, tag, ink] = pixelsOf(layers[layer])[one]; return colorOf(tag, c, r, 0, look, ink).slice(0, 7).toLowerCase(); });
  }
  return { at, colors };
}

// ---------- what a click means ----------
// Which letters are one thing to a person, on the companion's own colors: Map letter -> all of its thing. skin: see createFigures.
// (A block is one thing with its arms and legs: all of it has one color. An arm or a leg is one by itself, as everybody's.)
export function colorThings(design, skin, id) {
  if (isBlockDrawing(design.body)) { const all = [design.body.main, ...Object.keys(limbColors(design.body))]; return new Map(all.map(letter => [letter, all])); }
  const { groups } = colorGroups(lookFor({ ...design, skins: { ...design.skins, [id]: skin } }, id).design ?? design), of = new Map();
  for (const { letters, hidden } of groups) for (const letter of letters) of.set(letter, [...letters, ...hidden]);
  return of;
}

const NEAR = [-1, 0, 1].flatMap(dr => [-1, 0, 1].map(dc => [dc, dr]));
export const inkOf = ({ key, col, row }, skin) => { const ink = key && skin.ink?.drawings?.[key]?.[row]?.[col]; return ink && ink !== '.' ? ink : null; };

export function thingAt(figure, i, { things, skin }) {
  const { w, squares, index } = figure, one = squares[i];
  if (!one) return null;
  const paint = inkOf(one, skin);
  if (paint) {
    const color = skin.ink.colors[paint], area = new Set([i]);
    for (const at of area) for (const [dc, dr] of NEAR) {
      const { c, r } = squares[at], next = c + dc < 0 || c + dc >= w ? undefined : index.get((r + dr) * w + c + dc), ink = next === undefined ? null : inkOf(squares[next], skin);
      if (ink && skin.ink.colors[ink] === color) area.add(next);
    }
    // (A square of a limb's drawing can be there twice: both arms are one.)
    const of = ({ key, col, row }) => `${key} ${col} ${row}`, has = new Set([...area].map(at => of(squares[at])));
    return { letters: null, part: null, squares: squares.flatMap((other, at) => (other.key && has.has(of(other)) ? [at] : [])), paint: true };
  }
  const letters = one.part ? [one.part] : one.letter ? things.get(one.letter) ?? [one.letter] : null;
  if (!letters) return null;
  const has = new Set(letters), goes = other => has.has(other.part ?? other.letter) || (has.has(other.as) && !skin.eyes?.[other.part]);
  return { letters, part: one.part, paint: false, squares: squares.flatMap((other, at) => (goes(other) && !inkOf(other, skin) ? [at] : [])) };
}
