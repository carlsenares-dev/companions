// Skins: how a companion is colored. One list of skins for every companion, plus skins a
// design adds for itself.
//
// A shared skin is a recipe that works on any drawing. The design's main color becomes the
// skin's color, and every other color in the drawing keeps its place in light and dark around
// it: a darker band stays darker, a highlight stays lighter, and colors that differ in the
// drawing stay different shades. So red Clawd is simply red, and red Foldi is a red folder
// with a darker red band.
//
// A design can say how its colors shade, fix single colors of a shared skin, or add skins of
// its own, in design.json:
//   "body": { "tones": { "Y": 0.16, "G": -0.16 } }    lightness of each letter next to the main color
//   "body": { "gap": 0.015 }   the smallest step between two shades (see GAP), for finely shaded textures
//   "skins": {
//     "white": { "colors": { "P": "#3A3A44" } },                        fix a color of a shared skin
//     "black": { "off": true },                                         leave out a shared skin
//     "canary": { "label": "Canary", "colors": { "R": "#F29900" } },    its own skin (needs a label)
//     "incognito": { "label": "Incognito", "colors": { ... }, "wear": { "head": "fedora", "glasses": true } }
//   }
//   "body": { "keep": ["E"] }    letters the shared skins leave as they are (glowing eyes)
//   "body": { "paint": ["T", "U", "arms", "legs"] }   only these are painted (clothes, not the face)
//                                (which ones, a person can choose otherwise for theirs: paint.js)
//   "body": { "opacity": { "X": 0.63 } }   letters drawn see-through, in any skin (a misty skirt);
//                                          an own skin's "opacity" replaces it ({}: all solid)
//   "skins": { "blank": { "label": "Blank", "eyes": { "white": "#FFFFFF", "iris": "#FFFFFF" } } }   eye colors of a skin
// Own skins only replace the colors they list. "wear" puts on a hat (when no other hat is
// chosen) and sunglasses (while awake) with the skin. "fx": "matrix" lets green code rain down
// the body (Termi's Matrix skin), "fx": "charged" a blue crackle drift over it (Zeus).
// "extra" adds little drawings to the body, in letters of the skin's colors, at [col, row] of the
// front and side art (flowers on its back): { "front": [[4, -2, ["rr", "tt"]]], "side": [...] }.
// A skin somebody made for themselves (its key starts with "my-") can color single squares: "ink" (ink.js). Started from
// a skin of the design's own it has all of that one too, and "under" lists the colors that came along with it:
//   "colors": { "S": "#E8854A", "T": "#D8A830" }, "under": ["T"]      S is the person's choice, T is from that skin
// What a letter's color is there, the first there is: the person's choice, what they painted on most of it ("plain" in
// "ink", where nothing is painted square by square), that skin's color, the design's. What they chose or painted stays
// still: no effect ("fx") moves over it. Everywhere else "colors" is read as in any skin.
//
// Body pixels carry tags like '@R' (palette letter R), '@arms', '@legs', '@body' (a block body, whose
// letter is B: block-shape.js) or '@main' (whatever the design's main color is). A role character after the '@' asks for a
// variant of that color: '^' the top row, '_' the bottom row, '~' the darker back side, '+' a
// tint that stands out from it (lighter, or darker on very light colors).
//
// Single squares can have a color of their own ("ink": ink.js). In a person's own skin that is their color whatever else
// moves. The paint in a player skin's body is part of its original look: in every other skin a painted square is colored
// like the letter its paint goes along with ("follows"), or without one like the letter under it.

import { RIGHT_COLORS, forBoth, limbColors } from './arms.js';
import { LETTER } from './block-shape.js';
import { hash, rand } from './core.js';
import { mixHex, hslToHex, lightness, opaque, ramp, toLab, fromLab } from './color.js';
import { HERE, chosenPalette, clearEyes, inSquares, namesOf } from './paint.js';
import * as fx from './particles.js';
import { LIMB_LETTERS, PICTURE_LETTERS } from './plays-here.js';

export const SKINS = {
  original: { label: 'Original' },
  red:      { label: 'Cool red', color: '#D8343F', eye: '#1F0D10' },
  blue:     { label: 'Blue', color: '#3D86E0', eye: '#0D1B2E' },
  green:    { label: 'Green', color: '#3FB56C', eye: '#0E2417' },
  white:    { label: 'White', color: '#F3F0EA', eye: '#2A2622', shade: '#CBC3B8' },
  black:    { label: 'Black', color: '#26262B', eye: '#F3F0EA', hi: '#45454E', dark: 1.35, closed: 1.55 },
  yellow:   { label: 'Yellow', color: '#F2C42E', eye: '#2A2108', stops: ['#2B1B05', '#9A5F0B', '#D8960F', '#F2C42E', '#FFF6CF'] },
  magenta:  { label: 'Magenta', color: '#D23FB0', eye: '#24091E' },
  rainbow:  { label: 'Rainbow', color: '#E05A5A', eye: '#1E1A17', fx: 'rainbow' },
  sparkle:  { label: 'Sparkle', color: '#C7B6F2', eye: '#2A2238', fx: 'sparkle', darkColor: '#A795D6',
    stops: ['#2A2140', '#A795D6', '#C7B6F2', '#E6DCFF', '#FFFFFF'] },
  gold:     { label: 'Gold', color: '#D9A92E', eye: '#2B1F07', fx: 'gold', hi: '#F0CE68', shade: '#A97D18', darkColor: '#A97D18',
    stops: ['#2E2105', '#A97D18', '#D9A92E', '#F0CE68', '#FFF8E1'] },
  // More moving skins.
  diamond:  { label: 'Diamond', color: '#8FD3F7', eye: '#0B2B3F', fx: 'diamond', hi: '#D2F0FF', shade: '#4C98C9', darkColor: '#4C98C9',
    stops: ['#0B2B3F', '#4C98C9', '#8FD3F7', '#D2F0FF', '#FFFFFF'] },
  lava:     { label: 'Lava', color: '#6E2C17', eye: '#FFD25A', fx: 'lava', stops: ['#140603', '#3A160C', '#6E2C17', '#9A4422', '#D27A3E'] },
  galaxy:   { label: 'Galaxy', color: '#4B3A9E', eye: '#F3EEFF', fx: 'galaxy', stops: ['#0A0820', '#211A55', '#4B3A9E', '#7F6AD8', '#D6CCFF'] },
  aurora:   { label: 'Aurora', color: '#2FD39A', eye: '#08201A', fx: 'aurora' },
};

// A file id can also belong to a drawn skin. Only the choice carries the prefix.
export const colorChoice = id => 'color:' + id;
export const colorId = choice => typeof choice === 'string' && /^color:my-[a-z0-9]{12}$/.test(choice) ? choice.slice(6) : null;
let brought = {};
export const recipe = key => SKINS[key] ?? (import.meta.companionsEmbed ? undefined : brought[key]);

// Each recipe owns its caches. Replacing the list releases them, including the previous shade tried in a preview.
export function bringColors(list) {
  brought = Object.fromEntries(list.map(({ id, name, colors: [hex] }) => {
    const choice = colorChoice(id), before = brought[choice];
    if (before?.hex === hex && before.label === name) return [choice, before];
    const [l, a, b] = toLab(hex), floor = lightness(SKINS.black.color);
    const like = Math.hypot(a, b) > 0.04 ? null : l >= 0.93 ? 'white' : l <= 0.30 ? 'black' : null;
    const color = l < floor ? fromLab([floor, a, b]) : hex;
    return [choice, { ...SKINS[like], like, color, hex, label: name ?? hex, looks: new WeakMap(), painted: new WeakMap() }];
  }));
}

// A still picture has no frame of its own. Only its synchronous look calculation sees this color.
export function tryingColor(design, color, paint) {
  const saved = brought;
  try {
    bringColors([color]);
    return lookFor(design, colorChoice(color.id), paint);
  } finally { brought = saved; }
}

// Lava: veins of molten rock flowing through a dark crust, hotter toward their middle.
const LAVA = [[1.45, '#FFE680'], [1.05, '#FFA024'], [0.7, '#E04A14']];
// A color this much lighter or darker than the body is one of its features (eyes, a mouth, a
// muzzle). The busy skins (sparkle, lava, galaxy) leave features plain, so the face stays clear.
const FEATURE = 0.2;
const BUSY = new Set(['sparkle', 'lava', 'galaxy']);

// Every skin a companion can wear: the shared ones it doesn't leave out, then its own.
export function skinsFor(design) {
  const mine = design.skins || {};
  const own = Object.entries(mine).filter(([k, s]) => !recipe(k) && s.label).map(([k]) => k);
  return [...Object.keys(SKINS).filter(k => !mine[k]?.off), ...own, ...import.meta.companionsEmbed ? [] : Object.keys(brought)];
}

// The Matrix effect: green code running down the body, from the bright head of a drop to its
// fading tail. Each column falls at its own speed, and the code flickers like changing letters.
const RAIN = ['#D8FFE0', '#6BFF95', '#2FD45E', '#1A9940', '#0F6128'];
const RAIN_SPAN = 26;   // rows between one drop and the next in a column
const RAIN_EMPTY = 0.3; // how many columns have no code at all
function matrixRain(c, r, now) {
  const col = c + 64, speed = 3.5 + hash(col, 11, 3) * 4;             // rows per second
  if (hash(col, 2, 9) < RAIN_EMPTY) return null;
  const head = ((now / 1000) * speed + hash(col, 7, 5) * RAIN_SPAN) % RAIN_SPAN;
  const behind = Math.floor((head - ((r % RAIN_SPAN) + RAIN_SPAN) % RAIN_SPAN + RAIN_SPAN) % RAIN_SPAN);
  if (behind >= RAIN.length) return null;
  if (behind > 0 && hash(c + 64, r + 64, Math.floor(now / 110)) < 0.3) return null;   // a gap between letters
  return RAIN[behind];
}

// ---------- the design's own colors ----------
// How often each letter is drawn in an art body.
function letterCounts(art) {
  const count = new Map();
  for (const ch of art.join('')) if (ch !== '.' && ch !== ' ') count.set(ch, (count.get(ch) || 0) + 1);
  return count;
}

// The palette: every color the body is drawn with, by key, which key is the main color, which ones the shared
// skins leave as they are (keep), what the others are placed around (around: [[key in the middle, keys], …]), and where
// they were placed so far (placed: see place). Worked out once for a body: all its skins start from it, and so does every
// choice a person makes, which gets one of its own (chosenPalette).
// The colors that only the pictures of its animations have (PICTURE_LETTERS) are apart from them, so a skin does with the
// drawing what it does without them. like: letter -> the limb it is for (LIMB_LETTERS), or the first letter or limb of the
// drawing with the same color; it goes wherever that one goes, which can be like another one itself (a block's arms). added: letter -> color, for the others.
const palettes = new WeakMap();
function paletteOf(design) {
  const body = design.body;
  if (!palettes.has(body)) palettes.set(body, body.kind === 'art' && !body.edged ? readPalette(body) : blockPalette(design));
  return palettes.get(body);
}
// A block has one color, by the letter that its drawing has (block.js: the same for both, and that one is "edged"). Its arms and legs go wherever that one
// goes, as long as no skin has another color for them.
function blockPalette({ body, colors }) {
  const its = readPalette({ palette: { ...body.palette, [LETTER]: colors.body }, main: LETTER, eyes: { color: colors.eye } });
  return { ...its, like: { ...its.like, body: LETTER, arms: LETTER, legs: LETTER, [LIMB_LETTERS.arms]: 'arms', [LIMB_LETTERS.legs]: 'legs' } };
}
function readPalette(body) {
  const limbs = limbColors(body), all = { ...body.palette, ...limbs }, colors = {}, like = {}, added = {};
  // (Everything erased, in an editor: its first color counts as the main one, or a gray.)
  const main = body.main || [...letterCounts(body.art)].sort((a, b) => b[1] - a[1])[0]?.[0] || Object.keys(all)[0] || 'main';
  all[main] ??= '#808080';
  for (const [k, hex] of Object.entries(all)) (k !== main && PICTURE_LETTERS.includes(k) ? added : colors)[k] = hex;
  for (const [k, hex] of Object.entries(added)) {
    const its = one => colors[one].toLowerCase() === hex.toLowerCase(), same = Object.keys(limbs).find(name => LIMB_LETTERS[name] === k && its(name)) ?? Object.keys(colors).find(its);
    if (same) { like[k] = same; delete added[k]; }
  }
  const keep = new Set(body.keep || []), named = (list, k) => list.includes(k) || list.includes(RIGHT_COLORS[k]);
  for (const k of Object.keys({ ...colors, ...added })) if (named(body.keep || [], k) || (body.paint && !named(body.paint, k))) keep.add(k);
  return { colors, main, eye: body.eyes.color || '#1A1A1A', tones: forBoth(body.tones) || {}, keep, around: [[main, Object.keys(colors)]], placed: new Map(), like, added };
}

// For the menu, what there is to choose: its colors by key, their names (Map(key -> name)), which keys its design keeps
// as they are, and its main one.
export function choicesOf(design) {
  const { colors, keep, main } = paletteOf(design);
  return { colors, keep, main, names: namesOf(design, colors) };
}

// And which of them stay with nothing chosen, in each of the shared skins it can wear: a design can have other colors for one.
export const usualIn = design => skinsFor(design).filter(key => recipe(key)?.color).map(key => lookFor(design, key).keep);

// How much of the drawing each color covers, largest first: [[color, share], ...]. For swatches.
function sharesOf(design, colors, main) {
  if (design.body.kind !== 'art') return [[colors[main], 1]];
  const byColor = new Map();
  let total = 0;
  for (const [ch, n] of letterCounts(design.body.art)) {
    const hex = colors[ch] ?? '#FF00FF';
    byColor.set(hex, (byColor.get(hex) || 0) + n);
    total += n;
  }
  return [...byColor].sort((a, b) => b[1] - a[1]).map(([hex, n]) => [hex, n / total]);
}

// ---------- recoloring by lightness ----------
// The smallest difference in lightness between two different colors. A design whose texture has
// many close shades (shaggy fur) sets a smaller "gap", so its shading stays as subtle
// in every skin as in the original instead of being pushed into stripes.
const GAP = 0.07;
const CRAMPED = 0.12;   // a skin this close to white (or black) has no room for lighter (or darker) details

// Pushes offsets apart so different colors stay at least `gap` apart, moving away from 0 (the
// main color), which stays where it is.
function spread(offsets, gap) {
  const out = new Map();
  const side = (list, dir) => {
    let prev = 0;
    for (const [hex, d] of list) { const v = dir > 0 ? Math.max(d, prev + gap) : Math.min(d, prev - gap); out.set(hex, v); prev = v; }
  };
  const all = [...offsets].filter(([, d]) => d !== null);
  side(all.filter(([, d]) => d >= 0).sort((a, b) => a[1] - b[1]), 1);
  side(all.filter(([, d]) => d < 0).sort((a, b) => b[1] - a[1]), -1);
  for (const [hex, d] of offsets) if (d === null) out.set(hex, 0);
  return out;
}

// How light each color is next to the main one, by letter: as the design's tones say, or as in the drawing.
const shadeIn = ({ colors, main, tones }, ref = lightness(colors[main])) => k => (colors[k] === colors[main] ? 0 : tones[k] ?? lightness(colors[k]) - ref);

// Where each of the design's colors lands on a skin whose main color has lightness La, by letter. Each
// color sits as far from the main color as it does in the drawing (or as the design's tones
// say), where there's room, and they squeeze together where there isn't. On a skin that is
// nearly white (or black), lighter (or darker) details go to the other side instead: a white
// Termi gets a dark prompt rather than an invisible one. A color that only its pictures have moves none of the others: it
// goes by its own lightness, squeezed as they are.
// What only a person wants colored is nearer to the main color than in the drawing: a black penguin's belly would be as
// white in red as before, and a click on it look like nothing.
const NEARER = 0.6;
function place(design, pal, La) {
  if (!pal.placed.has(La)) pal.placed.set(La, placeAll(design, pal, La));
  return pal.placed.get(La);
}
function placeAll(design, pal, La) {
  const at = new Map();
  for (const [middle, letters] of pal.around) {
    const { placed, beside } = placeAround(design, pal, La, middle, letters);
    for (const k of letters) at.set(k, placed.get(pal.colors[k]));
    if (middle === pal.main) for (const [k, hex] of Object.entries(pal.added)) at.set(k, beside(lightness(hex) - lightness(pal.colors[middle])));
  }
  for (const k of pal.wanted ?? []) if (at.has(k)) at.set(k, La + (at.get(k) - La) * NEARER);
  return at;
}
// placed: color -> lightness, of these letters' colors. beside: the lightness of another one so far from the one in the middle.
function placeAround(design, pal, La, main, letters) {
  const { colors } = pal, shade = shadeIn(pal), gap = design.body.gap ?? GAP;
  const offsets = new Map();
  for (const k of letters) {
    const hex = colors[k];
    if (!offsets.has(hex)) offsets.set(hex, hex === colors[main] ? null : shade(k) - shade(main));
  }
  let d = spread(offsets, gap);
  const most = sign => Math.max(0, ...[...d.values()].map(v => v * sign));
  const up = 1 - La, down = La;
  const over = most(1) > up && up < CRAMPED && down > up ? v => -Math.abs(v) : most(-1) > down && down < CRAMPED && up > down ? v => Math.abs(v) : null;
  if (over) d = spread(new Map([...d].map(([h, v]) => [h, h === colors[main] ? null : over(v)])), gap);
  const fitUp = Math.min(1, up / (most(1) || 1)), fitDown = Math.min(1, down / (most(-1) || 1));
  const fit = v => La + v * (v > 0 ? fitUp : fitDown);
  return { placed: new Map([...d].map(([h, v]) => [h, fit(v)])), beside: v => fit(over ? over(v) : v) };
}

// A color drawn a little see-through.
const seeThrough = (color, a) => color.slice(0, 7) + Math.round(a * 255).toString(16).padStart(2, '0');

// A host can hold the moving skins still (reduced motion, or a visitor's "Still"): they're drawn as
// at one moment and give off no sparkles or embers.
let heldAt = null;
export function holdSkins(on) { heldAt = on ? 0 : null; }

// ---------- a look: a design in a skin, ready to draw ----------
const looks = new WeakMap();

// paint: what a person chose to take a shared skin's color (paint.js). Where the code for that isn't here (yet), it's as
// without a choice.
export function lookFor(design, key = 'original', paint = null) {
  if (HERE && paint && recipe(key)?.color && Object.keys(paint).length) return chosenLook(design, key, paint);
  const cache = import.meta.companionsEmbed ? looks : recipe(key)?.looks ?? looks;
  let byKey = cache.get(design);
  if (!byKey) cache.set(design, (byKey = new Map()));
  if (!byKey.has(key)) byKey.set(key, makeLook(design, key));
  return byKey.get(key);
}

// There can be one for every click, so only the newest few are kept. `id` tells them apart (pictures are kept by it);
// `key` stays the skin's. (paint: for who makes
// another look of the same choice.)
const chosenLooks = new WeakMap(), KEPT = 6;
let made = 0;
function chosenLook(design, key, paint) {
  const cache = import.meta.companionsEmbed ? chosenLooks : recipe(key)?.painted ?? chosenLooks;
  if (!cache.has(design)) cache.set(design, new Map());
  const kept = cache.get(design), choice = key + JSON.stringify(paint);
  const look = kept.get(choice) ?? Object.assign(lookIn(design, key, paint), { id: `${key}${recipe(key)?.hex ?? ''}+${++made}`, paint });
  kept.delete(choice); kept.set(choice, look);
  if (kept.size > KEPT) kept.delete(kept.keys().next().value);
  return look;
}
// The choice by its colors, and over that what was said of single squares: one that takes the color has the one it would have if all of the
// drawing did.
function lookIn(design, key, { squares, ...paint }) {
  const look = makeLook(design, key, Object.keys(paint).length ? paint : null);
  if (!squares) return look;
  const all = Object.fromEntries([...namesOf(design, paletteOf(design).colors).values()].map(name => [name, true]));
  return inSquares(design, look, squares, { takes: lookFor(design, key, all), stays: lookFor(design) });
}

// A look with glowing eyes, for a companion that turned evil (fights.js): red, unless its design
// says otherwise ("evil": { "eyes": { "white", "iris" } } in design.json). Eyes drawn into the picture turn red too ("closed" in its eyes says which letters
// they are), and "colors" in "evil" recolors letters of its drawing.
const EVIL = { white: '#FF3030', iris: '#9E0000' };
const evilLooks = new WeakMap();
export function evilLook(design, look) {
  if (!evilLooks.has(look)) {
    const own = design.evil || {}, eyes = design.body.eyes || {}, pal = paletteOf(design).colors;
    const drawn = eyes.style === 'none' ? Object.keys(eyes.closed || {}).filter(k => pal[k]) : [];
    const light = Math.max(0, ...drawn.map(k => lightness(pal[k])));
    const colors = { ...Object.fromEntries(drawn.map(k => [k, lightness(pal[k]) > light - 0.05 ? EVIL.white : EVIL.iris])), ...forBoth(own.colors) };
    const notch = design.body.kind !== 'art';                // Clawd's one-pixel eyes: two pixels, glowing
    const base = look.color;
    // (Made from the look, not a copy of its fields: a look that something lies over has most of them from the one below.)
    evilLooks.set(look, Object.assign(Object.create(look), { eyes: { ...look.eyes, ...EVIL, ...(notch ? { iris: '#FF2020', glow: '#FFB8B8' } : {}), ...own.eyes },
      color: (tag, c, r, now, ink) => (tag[0] === '@' && colors[tag.slice(1)] ? colors[tag.slice(1)] : base(tag, c, r, now, ink)) }));
  }
  return evilLooks.get(look);
}

// An own skin with drawings of its own, an outfit ("body": its own "art", "side", "arms",
// "legs", "eyes", "behind"... and "items", over the design's; the drawings the same size as the
// design's): the design it's drawn with. Its new letters get their colors from its "colors". What a person painted
// goes along in the body, so everyone who draws that design draws the paint.
function outfitOf(design, own) {
  const b = design.body, o = own.body || {};
  const part = k => (o[k] && b[k] ? { ...b[k], ...o[k] } : o[k] ?? b[k]);
  const body = { ...b, ...o, side: part('side'), arms: part('arms'), legs: part('legs'), eyes: part('eyes'), ...(own.ink && { ink: own.ink }) };
  return { ...design, body, items: { ...design.items, ...own.items } };
}

// What somebody chose in a skin of their own: its colors, without those that came along from a skin of ours ("under").
// Nothing in any other skin.
export function chosenIn(key, skin) {
  if (!key.startsWith('my-') || !skin?.colors) return {};
  return forBoth(Object.fromEntries(Object.entries(skin.colors).filter(([k]) => !skin.under?.includes(k))));
}

// What a skin adds on top of its drawings, without the squares that would hide paint on the main one.
function besidePaint(extra, { drawings }) {
  const isPainted = (view, c, r) => (drawings[view]?.[r]?.[c] ?? '.') !== '.';
  return Object.fromEntries(Object.entries(extra).map(([view, all]) => [view, all.map(([c, r, rows]) => [c, r, rows.map((row, j) => [...row].map((ch, i) => (isPainted(view, c + i, r + j) ? '.' : ch)).join(''))])]));
}

// The static color of every key of the palette in a skin. (Not of one that is like another: parse gives it that one.)
function colorsIn(design, skin, pal, own) {
  const colors = { ...pal.colors, ...pal.added };
  if (skin.color) {
    const tones = skin.stops ? ramp(skin.stops) : ramp(['#000000', skin.color, '#FFFFFF']), at = (!import.meta.companionsEmbed && skin.hex ? placeAll : place)(design, pal, lightness(skin.color));
    for (const [middle, letters] of pal.around) for (const k of letters) if (!pal.keep.has(k)) colors[k] = colors[k] === pal.colors[middle] ? skin.color : tones.at(at.get(k));
    for (const k of Object.keys(pal.added)) if (!pal.keep.has(k)) colors[k] = tones.at(at.get(k));
  }
  Object.assign(colors, forBoth(own?.colors));
  for (const k of pal.held ?? []) colors[k] = pal.colors[k] ?? pal.added[k];      // (what a person wants to stay stays, whatever its design says for this skin)
  for (const [right, both] of Object.entries(RIGHT_COLORS)) if (pal.held?.has(both) && !pal.colors[right]) delete colors[right];   // (a right arm that only its skin has goes along with the left one)
  return colors;
}
// The colors a busy skin leaves plain (FEATURE), by key.
function featuresOf(pal) {
  const shade = shadeIn(pal), added = Object.keys(pal.added).filter(k => Math.abs(lightness(pal.added[k]) - lightness(pal.colors[pal.main])) > FEATURE);
  return new Set([...pal.around.flatMap(([middle, letters]) => letters.filter(k => Math.abs(shade(k) - shade(middle)) > FEATURE)), ...added]);
}

function makeLook(design, key, paint = null) {
  const skin = recipe(key) ?? SKINS.original, hex = !import.meta.companionsEmbed && skin.hex;
  const own = design.skins?.[import.meta.companionsEmbed ? key : skin.like || key];
  const drawn = own && (own.body || own.items || own.ink) ? outfitOf(design, own) : null;
  const pal = paint ? chosenPalette(design, paletteOf(design), paint) : paletteOf(design), main = pal.main, its = forBoth(own?.colors);
  // The skin's static color for every key of the palette. (Its own last: chosen for both arms, a color goes over the one a
  // skin of ours has for the right arm alone.)
  const colors = colorsIn(design, skin, pal, own), chosen = chosenIn(key, own), painted = forBoth(own?.ink?.plain) || {};
  Object.assign(colors, chosen);
  // Painted square by square: the colors of its squares, and those its letters have where there is no such paint. (Paint in
  // the body has none of those, and outside its original look only the letters it goes along with.)
  const inBody = own?.ink ? null : design.body.ink, isOriginal = !own && skin === SKINS.original;
  const inks = (isOriginal ? inBody : own?.ink)?.colors, follows = isOriginal ? null : inBody?.follows, plain = own?.ink ? { ...colors, ...painted, ...chosen } : colors;
  // The letters no effect moves over: chosen or painted by the person.
  const still = new Map([[colors, new Set(Object.keys(chosen))], [plain, new Set(Object.keys({ ...painted, ...chosen }))]]);
  // (A player skin has its main color once more on its legs.)
  const names = design.plan === 'player' ? namesOf(design, pal.colors) : null, onLegs = names?.get(main)?.replace('top', 'legs');
  const isMain = k => k === main || (!!onLegs && names.get(k) === onLegs);
  // What a person wants to stay is as in its original look, also where a skin has a light or a dark side.
  const skinOf = k => (pal.held?.has(k) ? SKINS.original : skin);
  // Rainbow and aurora keep each color's place in light and dark too, as an offset from its middle lightness.
  const kind = own?.fx || skin.fx || null;
  const rainbowAt = kind === 'rainbow' || kind === 'aurora' ? place(design, pal, 0.6) : null;
  const features = BUSY.has(kind) ? featuresOf(pal) : null;
  // (A pupil keeps the design's eye color in every skin of ours. In one of their own it's the person's choice.)
  const bodyEye = design.body.eyes?.style === 'pupil' && !key.startsWith('my-') ? pal.eye : (own?.eye || skin.eye || pal.eye);
  // An eye that is shut: a shade of what it lies on.
  const shut = color => mixHex(color, skinOf(main).closed ?? 0.6);
  let shares = null;
  const look = {
    key, id: hex ? key + hex : key, label: own?.label || skin.label, fx: kind,
    main: plain[main],
    // A shared color skin's own color (for its swatch); null for the design's own colors and its own skins.
    skinColor: hex || skin.color || null,
    get shares() { return shares ??= sharesOf(drawn || design, plain, main); },
    eye: bodyEye,
    closed: shut(plain[main]),
    wear: own?.wear || null,
    eyes: own?.eyes || null,                              // eye colors of this skin
    extra: own?.extra ? (own.ink ? besidePaint(own.extra, own.ink) : own.extra) : null,   // little drawings it adds
    design: drawn,                                        // an outfit: drawings of its own, or paint (see outfitOf)
    // The letters that stay as they are: not those that its design has another color for in this skin.
    keep: new Set([...pal.keep].filter(k => pal.held?.has(k) || !its?.[k])),
    // Its parachute matches the skin a person picked, also when its main color doesn't take it: then it's this look's.
    whole: pal.held?.has(main) ? lookFor(design, key) : null,
  };

  const statics = new Map([[colors, new Map()], [plain, new Map()]]);
  const staticColor = (k, role, from) => {
    const id = role + k, kept = statics.get(from);
    if (kept.has(id)) return kept.get(id);
    const base = from[k] ?? '#FF00FF', its = isMain(k), skin = skinOf(k);    // magenta: a letter missing from the palette
    let c = base;
    if (role === '^' && its && skin.hi) c = skin.hi;
    else if (role === '_' && its && skin.shade) c = skin.shade;
    else if (role === '~') c = its && skin.darkColor ? skin.darkColor : mixHex(its && skin.shade ? skin.shade : base, skin.dark ?? 0.78);
    else if (role === '+') c = lightness(base) > 0.8 ? mixHex(base, 0.82) : mixHex(base, 1.55);
    kept.set(id, c);
    return c;
  };

  // What a moving skin doesn't paint over: what the person chose or painted, what every skin keeps, and a busy one's features.
  const isStill = (k, from) => still.get(from).has(k) || pal.keep.has(k) || !!features?.has(k);
  // What a tag says, and the color it always has (`still`, or `stillPlain` where no square is painted; null when the skin
  // moves on it).
  const tags = new Map(), nameOf = k => (k === 'main' ? main : !Object.hasOwn(colors, k) && pal.like[k] ? nameOf(pal.like[k]) : k);
  const parse = tag => {
    let p = tags.get(tag);
    if (!p) {
      const role = '^_~+'.includes(tag[1]) ? tag[1] : '';
      // (A picture's letter goes by the one it is like, and a right arm only its skin has by both arms' color.)
      const name = nameOf(tag.slice(1 + role.length));
      const key = RIGHT_COLORS[name] && !Object.hasOwn(colors, name) ? RIGHT_COLORS[name] : name;
      const always = from => (!kind || isStill(key, from) ? staticColor(key, role, from) : null);
      p = { role, name, key, still: always(colors), stillPlain: always(plain) };
      tags.set(tag, p);
    }
    return p;
  };

  // Whether it has a color for what's tagged so: another skin's drawings can have letters only that one colors.
  look.has = tag => tag[0] !== '@' || kind === 'rainbow' || kind === 'aurora' || Object.hasOwn(colors, parse(tag).key);

  // ink: the square's fourth value (ink.js). Painted it has that color, whatever its letter's would be; a letter in a
  // drawing without a grid, and anything that is no square of a drawing, has its plain color.
  const solid = (tag, c, r, now, ink) => {
    if (tag === 'C') return ink === undefined ? look.closed : shut(inks?.[ink] ?? colors[main]);
    if (inks?.[ink]) return inks[ink];
    if (follows?.[ink]) tag = '@' + parse(tag).role + follows[ink];
    if (heldAt !== null) now = heldAt;
    if (tag === 'E') return look.eye;
    const its = parse(tag), always = ink === undefined ? its.stillPlain : its.still;
    if (always) return always;
    const { role, key: k } = its, from = ink === undefined ? plain : colors;
    if (kind === 'rainbow') {
      const hue = (((c * 22 + r * 8 - now * 0.12) % 360) + 360) % 360;
      const base = isMain(k) ? 60 : Math.round((rainbowAt.get(k) ?? 0.6) * 100);
      const l = role === '~' ? base - 15 : role === '+' ? base + 22 : base;
      return hslToHex(hue, 82, Math.max(6, Math.min(98, l)));
    }
    if (kind === 'aurora') {                                     // bands of green, teal and violet drifting across
      const t = now / 1000;
      const hue = 175 + 50 * Math.sin(c * 0.18 - t * 0.6) + 45 * Math.sin(r * 0.32 + c * 0.05 + t * 0.9);
      const base = isMain(k) ? 58 : Math.round((rainbowAt.get(k) ?? 0.6) * 100);
      const l = role === '~' ? base - 14 : role === '+' ? base + 20 : base;
      return hslToHex(Math.round(hue), 78, Math.max(6, Math.min(96, l)));
    }
    if (kind === 'lava') {
      const t = now / 1000;
      const v = Math.sin(c * 0.55 + Math.sin(r * 0.4 + t * 0.9) * 1.6 + t * 0.7) + Math.sin(r * 0.6 - c * 0.2 - t * 1.3) - (role === '~' ? 0.4 : 0);
      const vein = LAVA.find(([at]) => v > at);
      if (vein) return vein[1];
    }
    if (kind === 'galaxy') {
      const t = now / 1000;
      if (role !== '~') {                                        // stars, each twinkling at its own pace
        const h = hash(c + 90, r + 90, 5);
        if (h < 0.08 && Math.sin(t * (2 + h * 40) + h * 100) > 0.1) return h < 0.03 ? '#FFFFFF' : '#CFD6FF';
      }
      const v = Math.sin(c * 0.3 + r * 0.22 + t * 0.5) + Math.sin(r * 0.42 - c * 0.17 - t * 0.35);   // nebula clouds
      if (v > 1.1) return role === '~' ? '#6A3696' : '#D46ADF';
      if (v > 0.5) return role === '~' ? '#4A3488' : '#8F5FE0';
    }
    if (role !== '~' && kind === 'diamond') {
      const band = ((now % 3200) / 3200) * 44 - 16;              // a shine sweeping the other way than gold's
      if (Math.abs(c - r * 1.2 - band) < 1) return '#F4FBFF';
      if (hash(c + 70, r + 70, Math.floor(now / 230)) < 0.035) return '#FFFFFF';   // little glints
    }
    if (role !== '~' && kind === 'gold') {
      const band = ((now % 2600) / 2600) * 40 - 14;            // a shine that sweeps across
      if (Math.abs(c + r * 1.4 - band) < 1.1) return '#FFF5CC';
    }
    if (role !== '~' && kind === 'sparkle') {
      const g = hash(c + 40, r + 40, Math.floor(now / 170));    // glitter that changes all the time
      if (g < 0.07) return '#FFFFFF';
      if (g < 0.22) return '#E6DCFF';
    }
    if (role !== '~' && kind === 'charged') {                    // a blue crackle drifting over it, like static
      const t = now / 1000, v = Math.sin((c + r) * 0.75 - t * 4) + Math.sin(c * 0.5 - r * 0.35 + t * 1.7);
      if (v > 0.9) return v > 1.55 ? '#D2F0FF' : '#5FB2FF';
    }
    if (role !== '~' && kind === 'matrix' && k !== 'arms' && k !== 'armsR' && k !== 'legs') {   // the code runs on the body, not the limbs
      const rain = matrixRain(c, r, now);
      if (rain) return rain;
    }
    return staticColor(k, role, from);
  };
  // See-through parts ("opacity": { "X": 0.63 } in its body) are drawn
  // that opaque, in whatever color the skin gives them. Its own skin can say otherwise
  // ("opacity": {} in the skin: all solid), but not for what a person wants to stay. A painted square is
  // as see-through as its letter.
  const usual = forBoth(design.body.opacity), opacity = forBoth(own?.opacity) || usual;
  const through = (tag, color) => {
    const { key, name } = tag[0] === '@' ? parse(tag) : {}, a = (pal.held?.has(key) ? usual : opacity)?.[name];
    return a === undefined ? color : seeThrough(color, a);
  };
  look.color = opacity ? (tag, c, r, now, ink) => through(tag, solid(tag, c, r, now, ink)) : solid;
  // The same function again if how opaque a square is never changes: in a skin that doesn't move, or moves over solid colors
  // only. (In a look that something lies over `color` is another one, so there it says nothing: clickable.js.)
  const solidOnly = () => !opacity && [colors, plain, inks || {}].every(list => Object.values(list).every(color => opaque(color) === 255));
  look.steady = !kind || solidOnly() ? look.color : null;
  // How opaque what's tagged so is drawn (of 255) where and when it is at its faintest. What a moving skin paints over
  // a color is solid, but only rainbow and aurora are everywhere and always. (So is all that a person chooses or paints.)
  look.faintest = tag => {
    const { role, key: k } = parse(tag), all = tag[0] !== '@' || ((kind === 'rainbow' || kind === 'aurora') && !isStill(k, colors));
    const color = all ? solid(tag, 0, 0, 0, '.') : staticColor(k, role, colors);
    return opaque(opacity ? through(tag, color) : color);
  };
  if (paint || hex) clearEyes(design, look, pal, colors, hex ? null : colorsIn(design, skin, paletteOf(design), own));
  return look;
}

// ---------- effects around the body ----------
// Sparkle throws little stars around, gold and diamond glint once per shine, lava gives off
// embers, and stars now and then float off a galaxy.
const EMBERS = ['#FFE680', '#FFA024', '#E04A14'];
function rising(me, now, key, every, colors, from = 0.5) {
  if (now < (me[key] || 0)) return;
  me[key] = now + rand(every * 0.6, every * 1.4);
  const b = me.bbox, s = me.s;
  fx.emit({ kind: 'square', x: rand(b.l, b.r), y: rand(b.t, b.t + (b.b - b.t) * from), vx: rand(-1, 1) * s, vy: -rand(5, 9) * s,
    life: rand(500, 900), size: rand(0.5, 0.9), color: colors[Math.floor(Math.random() * colors.length)], shrink: true, fade: 0.8 });
}
export function skinEffects(me, now) {
  const b = me.bbox, s = me.s, kind = me.look.fx;
  if (!b || me.alpha <= 0 || heldAt !== null || me.frozenPose) return;
  if (kind === 'lava') rising(me, now, 'nextEmber', 380, EMBERS);
  if (kind === 'galaxy' && now > (me.nextStar || 0)) {
    me.nextStar = now + rand(700, 1400);
    fx.star(rand(b.l - 2 * s, b.r + s), rand(b.t - 2 * s, b.b), rand(500, 800));
  }
  if (kind === 'diamond') {
    const cycle = Math.floor(now / 3200);
    if (cycle !== me.diamondCycle) { me.diamondCycle = cycle; fx.star(b.l + 2 * s, b.t, 520); }
  }
  if (kind === 'sparkle' && now > (me.nextStar || 0)) {
    me.nextStar = now + rand(160, 360);
    fx.star(rand(b.l - 2 * s, b.r + s), rand(b.t - 2 * s, b.b), rand(450, 750));
  }
  if (kind === 'gold') {
    const cycle = Math.floor(now / 2600);
    if (cycle !== me.goldCycle) { me.goldCycle = cycle; fx.star(b.r - 2 * s, b.t, 520); }
  }
  designAura(me, now);
  if (me.evil) rising(me, now, 'nextEvil', 420, ['#FF2A2A', '#FF7A7A', '#8E1B2C'], 0.45);   // evil (fights.js): red sparks off it
}

// A design's own effect, all the time ("aura" in its body: Hades's smoke): little
// squares rising from part of it, each kind at its own rate. An emitter is
// { "area": [left, top, right, bottom] as fractions of its drawn size, "every": ms, "colors" (a
// color, or "@X" for palette letter X in its skin), "size": [min, max], "life": ms, "rise" and
// "drift" (its pixels per second), "fade", "awake": true (not while it sleeps) }.
function designAura(me, now) {
  const aura = (me.look.design || me.design).body.aura, b = me.bbox, s = me.s;   // (an outfit's own, if it has one)
  if (!aura) return;
  me.auraNext ||= [];
  aura.forEach((a, i) => {
    if ((a.awake && me.sleeping) || now < (me.auraNext[i] || 0)) return;
    me.auraNext[i] = now + a.every * rand(0.6, 1.4);
    const [l, t, r, btm] = a.area || [0, 0, 1, 1], [lo, hi] = a.size || [0.6, 1.2];
    const tag = a.colors[Math.floor(Math.random() * a.colors.length)];
    fx.emit({ kind: 'square', x: b.l + rand(l, r) * (b.r - b.l), y: b.t + rand(t, btm) * (b.b - b.t),
      vx: rand(-1, 1) * (a.drift ?? 1) * s, vy: -(a.rise ?? 6) * rand(0.6, 1.2) * s, life: (a.life ?? 800) * rand(0.8, 1.2),
      size: rand(lo, hi), color: tag[0] === '@' ? me.look.color(tag, 0, 0, now) : tag, shrink: true, fade: a.fade ?? 0.85, redraw: Math.abs(a.rise ?? 6) > 9 ? 'active' : 'drift' });   // (rain needs more frames than embers)
  });
}
