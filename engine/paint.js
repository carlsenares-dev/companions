// What a person chose to take a picked color, and what not: "paint" in a companion's settings (settings.js),
//   { "top#4E9B47": true, "head#F0C09A": false, … }
// true: it takes the color of a shared skin (skins.js), false: it stays as it is, null: as its design says ("paint"
// and "keep" in its body, and what it has of its own for some of these skins). {}: all of them as it says. An own skin
// of a design isn't changed by it.
//
// A color's name is its letter in the design, or "arms", "hands", "legs" and "feet" for limbs in one color. Where the
// right arm is described by itself, "armsR" and "handsR" are its own; a choice that has no such name yet means both
// arms with "arms", and both hands with "hands" (arms.js). Only the import of player skins hands its letters out anew each time
// (other eyes, other arms), so there it's the part and the color: "head", "top" (the body and the arms) or "legs",
// and "top-skin" or "legs-skin" for what the import takes for bare skin there (clothes can have the same color).
// Found from the drawing, and nothing in it. Eyes have none: they never take the color. Single squares are chosen under a name of
// their own, "squares": paint-squares.js.
//
// A choice says something about every color the drawing had. One that isn't in it is new, the drawing is another
// one by now: it does what the nearest one of its part does (the import blends close shades a little
// differently each time), or else what its design says.
//
// The website brings this module only to a visitor who chose something, or who opens the menu (runtime/paint.js): its
// script has web/paint-later.js in its place, with what skins.js and runtime/paint.js take from here.
import { armDrawings, RIGHT_COLORS } from './arms.js';
import { ALIKE, apart, farApart, lightness, toLab } from './color.js';

export { inSquares } from './paint-squares.js';

// Whether it's here: a stand-in says no.
export const HERE = true;

const NEAR = 0.04;               // how close the nearest one has to be (OKLab: color.js)

// ---------- parts and names ----------
// The letters of its eyes: those that become others while they shut or look to a side, for eyes that are part of the
// drawing, and those the engine draws eyes with (rig.js: drawEyes), unless the drawing or a limb has them anywhere else:
// then it's a color of its body, and the eyes go along with that.
const eyesOf = body => {
  const { eyes, art, side, arms, legs } = body, limbs = [arms, legs].map(limb => [limb?.art ?? '', limb?.artR ?? '', limb?.sideArt ?? '']).flat(Infinity).join(''), letters = new Set([eyes?.closed, eyes?.gaze?.left, eyes?.gaze?.right].flatMap(map => Object.keys(map || {})));
  const isElsewhere = ch => !!limbPart(ch) || limbs.includes(ch) || [[art, eyes.at], [side?.art, side?.eyes]].some(([rows, at = []]) => rows?.some((row, r) => [...row].some((its, c) => its === ch && !at.some(([ec, er]) => c >= ec - 1 && c <= ec + (eyes.w || 2) && r >= er - 1 && r <= er + 2))));
  for (const def of [eyes, side?.eye]) for (const tag of [def?.white, def?.iris, def?.glow]) if (tag?.[0] === '@' && !isElsewhere(tag.replace(/^@[~^_+]?/, ''))) letters.add(tag.replace(/^@[~^_+]?/, ''));
  return letters;
};
// For what somebody clicks on (ui/colorgroups.js, ui/recolor.js): the engine's eyes in no letter's color, as a pose or a
// look takes them ("eyeColors", "eyes"). A square of an eye is never one to choose, also where it's in a color of its
// body and goes along with that (Neko's highlight).
export const eyesApart = ({ eyes, side }) => Object.fromEntries(['white', 'iris', 'glow'].filter(of => [eyes, side?.eye].some(def => def?.[of]?.[0] === '@')).map(of => [of, '#000000']));

// Which part of a player skin each letter it's drawn with is on (one: made-file.js), and what each letter of its
// shut eyes goes along with: the color beside its eyes that is most like it. Null for every other design.
const parts = new WeakMap();
function partsOf(design) {
  if (design.plan !== 'player') return null;
  if (!parts.has(design)) parts.set(design, findParts(design.body));
  return parts.get(design);
}
function findParts(body) {
  const { art, arms, legs, side, eyes } = body, { left } = side, of = new Map();
  const on = (part, ...drawings) => { for (const ch of drawings.flat(Infinity).join('')) if (ch !== '.') of.set(ch, part); };
  for (const drawing of [art, side.art, left?.art ?? []]) { on('head', drawing.slice(0, arms.row)); on('top', drawing.slice(arms.row)); }
  for (const list of [body.behind, side.behind, left?.behind]) on('head', (list || []).map(([, , rows]) => rows));
  on('top', arms.art, arms.artR, arms.sideArt, left?.arm ?? []);
  on('legs', legs.art, legs.sideArt, left?.leg ?? []);
  const eye = eyesOf(body), beside = new Set(), lids = new Map();
  art.slice(0, arms.row).forEach((row, r) => [...row].forEach((ch, c) => {
    if (eye.has(ch)) for (const near of [row[c - 1], row[c + 1], art[r - 1]?.[c], art[r + 1]?.[c]]) if (of.get(near) === 'head' && !eye.has(near)) beside.add(near);
  }));
  for (const lid of Object.values(eyes.closed || {})) if (!of.has(lid) && beside.size) lids.set(lid, nearest(body.palette[lid], [...beside], ch => body.palette[ch]));
  return { of, lids };
}
// (The colors a design gives its limbs, by their keys in skins.js: "arms", "hands", "legs", "feet".)
const limbPart = ch => (/^(arms|hands)/.test(ch) ? 'top' : /^(legs|feet)/.test(ch) ? 'legs' : null);

// The names of a design's colors: Map(letter -> name). colors: all it's drawn in, by letter. A letter of a player
// skin that isn't on its figure (its sword's) has none, and nor has one that can't be seen, or a right arm's where there
// is just one arm ("arms" is that one's then, on whichever side it is).
export function namesOf(design, colors) {
  const eye = eyesOf(design.body), its = partsOf(design), names = new Map();
  if (design.body.kind !== 'art') return names;
  for (const [ch, hex] of Object.entries(colors)) {
    if (eye.has(ch) || !/^#[0-9A-F]{6}$/i.test(hex) || (RIGHT_COLORS[ch] && design.body.arms?.only)) continue;
    const part = its && (its.of.get(ch) ?? limbPart(ch));
    if (!its) names.set(ch, ch); else if (part) names.set(ch, part + (part !== 'head' && design.body.paint?.includes(ch) === false ? '-skin' : '') + hex.toUpperCase());
  }
  return names;
}

// ---------- what a choice does ----------
const unlike = (a, b) => farApart(toLab(a), toLab(b));
const nearest = (hex, list, colorOf) => list.reduce((best, one) => { const d = unlike(hex, colorOf(one)); return d < best.d ? { d, one } : best; }, { d: Infinity }).one;

// What a choice says about a color, by its name: true, false, or null for what the design says.
function saysOf(paint) {
  const split = name => name.replace('-skin', '').split('#'), chosen = Object.entries(paint).map(([name, on]) => [...split(name), on]).filter(([, hex]) => hex);
  return name => {
    const own = [name, RIGHT_COLORS[name]].find(key => Object.hasOwn(paint, key));
    if (own) return paint[own];
    const [part, hex] = split(name), like = hex && chosen.filter(([its]) => its === part).map(([, its, on]) => [apart('#' + hex, '#' + its), on]).sort((a, b) => a[0] - b[0])[0];
    return like && like[0] < NEAR ? like[1] : null;
  };
}

// The letters that stay as they are, with the choice over what the design says (keep: a Set of them), which of them do
// because the person wants them to (held), and which take the color only because the person wants that (wanted).
function staysWith(design, colors, keep, paint) {
  const stays = new Set(keep), held = new Set(), wanted = new Set(), says = saysOf(paint);
  const hold = ch => { stays.add(ch); held.add(ch); }, want = ch => { if (stays.delete(ch)) wanted.add(ch); };
  for (const [ch, name] of namesOf(design, colors)) {
    const on = says(name);
    if (on === true) want(ch); else if (on === false) hold(ch);
  }
  // Lids go with the face, where that isn't as its design says. Eyes that change along with the rest don't on a
  // face that stays.
  for (const [lid, face] of partsOf(design)?.lids ?? []) if (held.has(face)) hold(lid); else if (wanted.has(face)) want(lid);
  const shut = design.body.eyes?.closed || {};
  for (const [eye, lid] of Object.entries(shut)) if (held.has(lid)) hold(eye);
  // (Those that don't shut into another color go along with what is most like them.)
  const its = eyesOf(design.body), others = Object.keys(colors).filter(ch => !its.has(ch));
  for (const eye of its) if (!shut[eye] && colors[eye] && !keep.has(eye) && held.has(nearest(colors[eye], others, ch => colors[ch]))) hold(eye);
  return { stays, held, wanted };
}

// The same for the colors that only the pictures of its animations have (added: letter -> color): nobody could choose
// anything about them. One does what the nearest color of the drawing does, if that is near enough, else what the design
// says, and stays where the main color does: there is nothing it could be placed around.
function addedToo({ added, colors, main, keep }, choice) {
  const { stays, held, wanted } = choice;
  for (const [ch, hex] of Object.entries(added)) {
    const near = nearest(hex, Object.keys(colors), one => colors[one]), its = apart(hex, colors[near]) < NEAR ? near : null;
    if (held.has(its) || (!wanted.has(its) && held.has(main) && !keep.has(main))) { stays.add(ch); held.add(ch); }
    else if (wanted.has(its) && stays.delete(ch)) wanted.add(ch);
  }
  return choice;
}

// The choice (paint) after these names were all switched on or off. usual: the letters that stay with nothing chosen,
// a Set for each of the shared skins (skins.js: usualIn). What was clicked holds in all of them, so it is only null,
// "as its design says", where that is the same in every one. It says something about every color there is; {} when all
// of them are as usual. (What was said of single squares stays.)
export function choose(names, { squares, ...paint }, usual, changed, on) {
  const says = saysOf(paint), next = [...names].map(([ch, name]) => [name, !changed.has(name) ? says(name) : usual.every(stays => stays.has(ch) === !on) ? null : on]);
  return { ...(next.every(([, its]) => its === null) ? {} : Object.fromEntries(next)), ...(squares && { squares }) };
}

// What its shades are placed around when its main color stays: [[letter in the middle, letters around it], …].
// Of our designs it's the color they are drawn in most, besides the main one. A player skin has a middle for each
// part: on its head what is on top of it (its hair or hat: around its face, dark hair would come out black in every
// color), and on the others what it wears there most. The drawing alone decides that, so that a click on one color
// never moves another's shade.
function middles(design, colors, main) {
  const its = partsOf(design), eye = eyesOf(design.body), { art, arms, legs, side, paint } = design.body, partOf = ch => (its ? its.of.get(ch) ?? limbPart(ch) ?? 'top' : '');
  const top = its && [art, side.art, side.left?.art ?? []].map(rows => rows.slice(0, 2)), much = {};
  for (const ch of [art, armDrawings(arms), legs?.art ?? []].flat(Infinity).join('')) if (colors[ch] && !eye.has(ch) && partOf(ch) !== 'head') much[ch] = (much[ch] || 0) + 1;
  for (const ch of (top || []).flat().join('')) if (partOf(ch) === 'head') much[ch] = (much[ch] || 0) + 1;
  return [...new Set(Object.keys(colors).map(partOf))].map(part => {
    const letters = Object.keys(colors).filter(ch => partOf(ch) === part), drawn = letters.filter(ch => much[ch]).sort((a, b) => much[b] - much[a]);
    const other = drawn.filter(ch => part !== partOf(main) || unlike(colors[ch], colors[main]) > ALIKE);
    return [(paint && other.find(ch => paint.includes(ch))) ?? other[0] ?? drawn[0] ?? letters[0], letters];
  });
}

// A design's palette in the shared skins (pal: skins.js) with a person's choice over it. held: what stays because the person
// wants it to, wanted: what takes the color only because of that.
export function chosenPalette(design, pal, paint) {
  const { stays, held, wanted } = addedToo(pal, staysWith(design, pal.colors, pal.keep, paint));
  return { ...pal, keep: stays, held, wanted, around: held.has(pal.main) && !pal.keep.has(pal.main) ? middles(design, pal.colors, pal.main) : pal.around, placed: new Map() };
}

// Eyes never take the color. With a choice there can be another color around them than the skin or the design counts
// on: then they are as they were drawn where that is as it was drawn, and light or dark where they would hardly show
// any more. look: as it is without this; now, before: its colors by letter with the choice (its eyes are put there)
// and without it; pal: its palette (skins.js: chosenPalette).
const UNSEEN = 0.15, LIGHT_EYE = '#F3F0EA', DARK_EYE = '#1E1A17', MOVING = ['rainbow', 'aurora'];
export function clearEyes(design, look, pal, now, before) {
  const { eyes, art, side } = design.body, closed = Object.entries(eyes?.closed || {});
  // A person's shared color has no hand-checked palette to compare with.
  if (!before && (design.body.kind !== 'art' || design.body.edged)) {
    look.eye = lightness(look.main) > 0.55 ? DARK_EYE : LIGHT_EYE;
    return;
  }
  // The colors a letter has, one after the other in a skin that moves.
  const around = letter => (MOVING.includes(look.fx) && !pal.keep.has(letter) ? Array.from({ length: 24 }, (_, i) => look.color('@' + letter, i % 5, i % 7, i * 410).slice(0, 7)) : [now[letter]]);
  const unseen = (eye, letter) => around(letter).some(hex => apart(eye, hex) < UNSEEN);
  const showing = (eye, letter) => (unseen(eye, letter) ? lightness(now[letter]) > 0.55 ? DARK_EYE : LIGHT_EYE : eye);
  if (eyes?.style === 'none') {                                     // drawn into the picture: each view has its own
    for (const view of [art, side?.art, side?.left?.art]) {
      const its = closed.filter(([eye]) => view?.some(row => row.includes(eye)));
      if (before && its.every(([, lid]) => now[lid] === before[lid])) continue;
      for (const [eye, lid] of its) if (now[lid] === pal.colors[lid]) now[eye] = pal.colors[eye];
      if (its.every(([eye, lid]) => unseen(now[eye], lid))) for (const [eye, lid] of its) now[eye] = showing(now[eye], lid);
    }
    return;
  }
  if (!before) {
    // One iris has to show both from the front and from the side. Where there is a white, check
    // against that. A bead or a notch is drawn straight on the face.
    const resolve = tag => tag.startsWith('#') ? tag : look.color(tag, 0, 0, 0);
    const pairs = [design.body, side].flatMap(view => {
      const first = view === design.body ? eyes.at?.[0] : view?.eyes?.[0];
      if (!first) return [];
      const def = { ...eyes, ...view.eye, ...look.eyes }, iris = resolve(def.iris || (eyes.style === 'block' ? '#1A1A1A' : 'E'));
      if (!['bead', 'notch'].includes(eyes.style)) return [[iris, resolve(def.white || '#FFFFFF')]];
      const face = besideEye(view.art, first, def, now);
      return now[face] ? [[iris, now[face]]] : [];
    });
    if (pairs.some(([iris, face]) => apart(iris, face) < UNSEEN)) {
      const contrast = hex => Math.min(...pairs.map(([, face]) => apart(hex, face)));
      const iris = [DARK_EYE, LIGHT_EYE, '#807A77'].sort((a, b) => contrast(b) - contrast(a))[0];
      look.eyes = { ...look.eyes, iris };
    }
    return;
  }
  if (!['bead', 'notch'].includes(eyes?.style) || !eyes.at?.length || !art) return;   // (the others have a white of their own)
  const face = besideEye(art, eyes.at[0], eyes, now), iris = look.eyes?.iris || eyes.iris;
  if (!face || now[face] === before[face]) return;
  if (!iris) look.eye = showing(now[face] === pal.colors[face] ? pal.eye : look.eye, face);
  else if (iris[0] === '#') look.eyes = { ...look.eyes, iris: showing(iris, face) };
}
function besideEye(art, [c, r], eyes, now) {
  const [w, h] = eyes.style === 'bead' ? [eyes.w || 2, eyes.h || 3] : [1, 1], count = {};
  for (let y = r - 1; y <= r + h; y++) for (let x = c - 1; x <= c + w; x++) if (y < r || y === r + h || x < c || x === c + w) { const ch = art[y]?.[x]; if (now[ch]) count[ch] = (count[ch] || 0) + 1; }
  return Object.keys(count).sort((a, b) => count[b] - count[a])[0];
}
