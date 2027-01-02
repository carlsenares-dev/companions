// A skin, an animation and a hat somebody made themselves: what may be in them, and the text of the files they are kept in.
//
//   { "format": "companion-skin", "version": 1, "for": id, "skin": SKIN }
//   { "format": "companion-animation", "version": 1, "for": id, "colors", "follows", "on", "play": PLAY }
//   { "format": "companion-hat", "version": 1, "for": "everyone" or id, "hat": HAT }
//
//   SKIN = { "id", "name", "from": key or missing,        from: the companion's own skin it was started from
//            "palette": { letter or part: color },        the companion's colors when it was colored
//            "of": { letter: name } or missing,           only in the source of a companion somebody made: which thing a letter of
//                  "palette" was on it then ("names" in made-source.js). One without a name there has none here
//            "colors": { letter or part: "#rrggbb" },     what the person chose
//            "inks": { letter: "#rrggbb" },               the colors of single squares
//            "drawings": { key: { "on": rows, "ink": rows } or { "on": rows, "plain": true } } }
//                  key: a view ("front", "side", "left"), with a look ("front.shy") or a size ("side@10x6"), or what is
//                  drawn beside the body: "arm", "leg.0", "tail.sit", "behind.flap.0", ... (ink.js names them all)
//                  on: the drawing it was colored on, in the companion's letters.  ink: a grid over it, letters of "inks"
//   PLAY = { "id", "name", "as": one of MOMENTS (play-moments.js), "view": "front" | "side",
//            "back": true or missing,                     true: 1 2 3 2, and that is one round
//            "stride" (walk: squares a round), "times" (idle: rounds), "hit" (attack, fight: a picture's number, from 0). The others have none
//            "pictures": [{ "art": rows, "ms", "head": { "cols": [c, c], "top": r } or missing }] }
//   colors, on (animation) = { letter: "#rrggbb" }, the letters of the pictures, and { "view", "palette", "art" }, the
//            companion's main drawing as it was, with the colors of its limbs by their names ("arms", "legs", …: LIMBS);
//            follows = { letter of colors: letter or limb of on.palette }
//   HAT = { "id", "name": it can be missing, "colors": { letter: "#rrggbb" }, "rows": rows }
//            rows: from the lowest one up. The first one is right on the head (it can be empty: then the hat floats), and the middle of
//            them, empty columns and all, is over the middle of the head. for: also a companion somebody made
//
// Anybody can hand on such a file, so nothing in it is believed: what comes out is new, built field by field. And it's
// somebody's work, so what can't be used is left out alone, where the rest is good without it, and `left` says so:
// something came out another way than it went in, or is unknown. Nothing may write over the file then. null: refused as
// a whole. Reading never throws, whatever the data holds.
//
// A hat comes whole or not at all: too large, with a letter that has no color or a color that is none, it's refused, never cut.
//
// An animation in a file of its own has to fit the drawing it brings along ("on"), too: its pictures as wide in odd or
// even as that one, so its middle column stays the middle of the feet, and for "fly" exactly as large. Else it's refused.
//
// What can't be known here, whoever asks has to check:
//   the text       how long it is, its format and version, and that no key is in it twice: readKept (made-file.js).
//                  (Neither format nor version is looked at here, and they don't count for `left`.)
//   the ids        that it's the one the file is kept under, and that no other of the same companion has it; how many
//                  skins and animations there may be; whether the companion in "for" is there, and its skin in "from"
//   a skin         which of its drawings the companion has today, in which size, and whether it is still the same one.
//                  "front" can be missing, a drawing can be empty, and a letter in "on" can have no color in "palette"
//   an animation   cleanPlay: that `letters` is clean itself (letter -> color), and that it fits its companion's main
//                  drawing (`fits` below). In a file of its own: whether that drawing is still what the companion looks like.
//                  "walk" is only for a companion that doesn't float, "fly" only for one that does; each picture has
//                  something to see, also without its eyes and in every skin; how many looks, how many squares and how
//                  much room the companion has with them
//
// Pure: nothing from Node or the browser. (Modules import each other in a circle here: nothing imported is used
// before all of them are there.)

import { checkedBlock } from './building.js';
import { NUMBERED, OF_A_LOOK } from './drawings.js';
import { LIMITS, isColor, isKey, isLetter, isSize } from './design-check.js';
import { cleanName, EVERYONE, inOrder, isColorName, isMadeId } from './made-name.js';
import { LARGEST, PAINT_LETTERS, headOf, isObject, isWhole, same } from './made-source.js';
import { LONGEST, MOMENTS } from './play-moments.js';

// What has a color without a letter: limbs, eyes, and a body that is no drawing.
export const LIMBS = ['arms', 'hands', 'armsR', 'handsR', 'legs', 'feet'];
const PARTS = [...LIMBS, 'eye', 'white', 'iris', 'lid', 'body'];
const VIEWS = ['front', 'side'];
const MOST = { drawings: 160, colors: 32, pictures: 24 };
// How large a hat may be, in squares, and how many colors it may have.
export const HAT = { wide: 24, high: 12, colors: MOST.colors };

// ---------- one skin, one animation ----------

// inFile: it's in a file of its own. Only such a one can have "from", and only one in its companion's source "of". Returns
// { skin, left } or null.
export function cleanOwnSkin(json, { inFile = true } = {}) {
  try {
    const skin = skinOf(json, inFile);
    return skin && { skin, left: !same(skin, json) };
  } catch { return null; }
}

// letters: the colors its pictures can have, by their letters. Returns { play, left } or null.
export function cleanPlay(json, letters) {
  try {
    const play = playOf(json, letters);
    return play && { play, left: !same(play, json) };
  } catch { return null; }
}

// ---------- their files ----------
// file: the object in the file's text.

// Returns { for, skin, left } or null.
export function skinParts(file) {
  try {
    const { format, version, ...parts } = file, skin = isOurs(parts.for) && skinOf(parts.skin, true), out = { for: parts.for, skin };
    return skin ? { ...out, left: !same(out, parts) } : null;
  } catch { return null; }
}

// Returns { for, colors, follows, on, play, left } or null.
export function cleanAnimation(file) {
  try {
    const { format, version, ...parts } = file, colors = solidsOf(parts.colors, isPaint, MOST.colors), on = mainOf(parts.on), play = playOf(parts.play, colors);
    if (!isOurs(parts.for) || !on || !play || on.view !== play.view || !fits(play, on.art)) return null;
    const out = { for: parts.for, colors, follows: followsOf(parts.follows, colors, on.palette), on, play };
    return { ...out, left: !same(out, parts) };
  } catch { return null; }
}

// A shared color. A richer recipe can be worn in its first color, but only its original file can be handed on.
export function colorParts(file) {
  if (!isObject(file)) return null;
  const { format, version, ...parts } = file, given = parts.color;
  if (parts.for !== EVERYONE || !isObject(given) || !isMadeId(given.id)) return null;
  const { colors, moves, sparkle } = given;
  if (!Array.isArray(colors) || !colors.length || colors.length > 3 || !colors.every(isSolid)
    || (moves !== undefined && !(typeof moves === 'string' && /^[a-z]{1,16}$/.test(moves)))
    || (sparkle !== undefined && sparkle !== true)) return null;
  const name = cleanName(given.name) || colors[0].toUpperCase();
  const out = { for: EVERYONE, color: { id: given.id, name, colors: [colors[0]] } };
  return { ...out, left: !same(out, { ...parts, color: { name, ...given } }) };
}

export const writeColor = ({ color }) => JSON.stringify({ format: 'companion-color', version: 1, for: EVERYONE, color: inOrder(color) });

// A building block. Rows go from the top down, with the last one against the ground.
export function blockParts(file) {
  try {
    const { format, version, ...parts } = file, block = parts.for === EVERYONE && blockOf(parts.block);
    if (!block) return null;
    const out = { for: EVERYONE, block };
    return { ...out, left: !same(out, { ...parts, block: { name: UNNAMED, ...parts.block } }) };
  } catch { return null; }
}

export function blockOf(json) {
  const { id, colors: given, rows: drawn } = isObject(json) ? json : {};
  if (!isMadeId(id) || !isObject(given) || !Array.isArray(drawn) || drawn.length !== 7) return null;
  const colors = solidsOf(given, isPaint, 32);
  if (Object.keys(colors).length !== Object.keys(given).length) return null;
  const rows = rowsOf(drawn, ch => Object.hasOwn(colors, ch));
  if (!rows || rows[0].length !== 10 || !/[^.]/.test(rows[6]) || rows.join('').replaceAll('.', '').length < 35) return null;
  return checkedBlock(Object.freeze({ id, name: nameOf(json), colors: Object.freeze(colors), rows: Object.freeze(rows) }));
}

export const writeBlock = ({ block }) => JSON.stringify({ format: 'companion-block', version: 1, for: EVERYONE, block: inOrder(block) });

// Returns { for, hat, left } or null.
export function hatParts(file) {
  try {
    const { format, version, ...parts } = file, hat = isForSome(parts.for) && hatOf(parts.hat), out = { for: parts.for, hat };
    return hat ? { ...out, left: !same(out, { ...parts, hat: { name: UNNAMED, ...parts.hat } }) } : null;
  } catch { return null; }
}
// One hat as it's in a file, without anything that isn't known here, or null. isBegun: only begun (a draft's), so there needn't be anything on it.
export function hatOf(json, { isBegun = false } = {}) {
  const { id, colors: given, rows: drawn } = isObject(json) ? json : {};
  if (!isMadeId(id) || !isObject(given) || !Array.isArray(drawn)) return null;
  const letters = Object.keys(given), colors = solidsOf(given, isPaint, HAT.colors), rows = isBegun && !drawn.length ? [] : rowsOf(drawn, ch => Object.hasOwn(colors, ch));
  if (letters.length !== Object.keys(colors).length || !rows || rows.length > HAT.high || rows[0]?.length > HAT.wide || !(isBegun || /[^.]/.test(rows.join('')))) return null;
  return { id, name: nameOf(json), colors, rows };
}

// The files' texts: the same thing always gives the same one. Nothing is checked here.
export const writeSkin = ({ for: id, skin }) => JSON.stringify({ format: 'companion-skin', version: 1, for: id, skin: inOrder(skin) });
export const writeAnimation = ({ for: id, colors, follows, on, play }) => JSON.stringify({ format: 'companion-animation', version: 1,
  for: id, colors: inOrder(colors), follows: inOrder(follows), on: inOrder(on), play: inOrder(play) });
export const writeHat = ({ for: id, hat }) => JSON.stringify({ format: 'companion-hat', version: 1, for: id, hat: inOrder(hat) });

// ---------- names and colors ----------

// The id of one of our companions. (By isKey: "constructor", which every object has, is none.)
const isOurs = id => isKey(id) && !/[A-Z]/.test(id) && !isMadeId(id) && id !== EVERYONE;
export const isForSome = id => id === EVERYONE || isMadeId(id) || isOurs(id);
const UNNAMED = 'Unnamed', nameOf = json => cleanName(json.name) || UNNAMED;
export const isSolid = value => isColor(value) && value.length === 7;
export const isPaint = key => key.length === 1 && PAINT_LETTERS.includes(key);
// A letter in a drawing of our own companions, which can have more of them than a made one.
const OURS = { made: false }, isDrawn = ch => isLetter(ch, OURS);

// Solid colors by their keys: the first `most` that are right. (A key is always tested before it's written: writing
// "__proto__" would change the new object.)
export function solidsOf(json, isName, most = Infinity) {
  const out = {};
  let count = 0;
  if (isObject(json)) for (const key of Object.keys(json)) if (count < most && isName(key) && isSolid(json[key])) { out[key] = json[key]; count++; }
  return out;
}

// The names of colors by their letters (made-name.js): of those letters. Null when there is none, so that it's no empty field.
export function namesOf(json, isIts) {
  const named = isObject(json) ? Object.keys(json).filter(ch => isIts(ch) && isColorName(json[ch])) : [];
  return named.length ? Object.fromEntries(named.map(ch => [ch, json[ch]])) : null;
}

// The colors of one of ours, see-through ones too: by letter, and by these names.
function paletteOf(json, names = []) {
  const out = {};
  let letters = 0;
  if (!isObject(json)) return out;
  for (const key of Object.keys(json)) {
    const named = names.includes(key);
    if (!isColor(json[key]) || !(named || (isDrawn(key) && letters < LIMITS.letters))) continue;
    out[key] = json[key];
    if (!named) letters++;
  }
  return out;
}

// ---------- drawings ----------

// A copy of a drawing's rows, up to 48 x 48 and all of one length, or null. may(ch): whether that sign can be in it;
// "." always can.
export function rowsOf(json, may) {
  if (!Array.isArray(json) || !isWhole(json.length, 1, LARGEST)) return null;
  const rows = Array.from(json), w = rows[0]?.length;
  if (!isWhole(w, 1, LARGEST) || !rows.every(row => typeof row === 'string' && row.length === w)) return null;
  for (const ch of new Set(rows.join(''))) if (ch !== '.' && !may(ch)) return null;                   // (each sign once: a large file has 200,000)
  return rows;
}

// Which drawing it is: "front", "front.shy", "front@12x20", or one beside the body: a word alone, with a look, with a
// number, written plainly ("leg.0", never "leg.00"), or with both ("behind.flap.0").
const BODIES = ['front', 'side', 'left'], ALONE = ['arm', 'armR', 'armSide', 'leftArm', 'leg', 'legSide', 'leftLeg', 'tail', 'tailTip'], OF_LOOKS = ['tail', 'tailTip', 'leftTail', 'leftTailTip'];
function isDrawing(key) {
  if (ALONE.includes(key)) return true;
  const [, word, name, number, size] = /^([A-Za-z]+)(?:\.([^.@]+)(?:\.([^.@]+))?|@([^.@]+))?$/.exec(key) || [];
  if (number !== undefined) return OF_A_LOOK.has(word) && isKey(name) && isNumber(number, word);
  if (BODIES.includes(word)) return (name === undefined || isKey(name)) && (size === undefined || isSize(size));
  if (name === undefined) return false;
  return NUMBERED.has(word) ? isNumber(name, word) : OF_LOOKS.includes(word) && isKey(name);
}
const isNumber = (text, word) => String(Number(text)) === text && isWhole(Number(text), 0, NUMBERED.get(word) - 1);

// Those that are right, as many as there may be.
function drawingsOf(json, inks) {
  const out = {};
  let count = 0, squares = 0;
  if (isObject(json)) for (const key of Object.keys(json)) {
    if (count === MOST.drawings) break;
    const got = isDrawing(key) ? drawingOf(json[key], inks) : null, size = got ? got.on.length * got.on[0].length : 0;
    if (!got || squares + size > LIMITS.cells) continue;
    out[key] = got;
    count++; squares += size;
  }
  return out;
}

function drawingOf(json, inks) {
  if (!isObject(json) || Object.hasOwn(json, 'ink') === Object.hasOwn(json, 'plain')) return null;      // (one of the two)
  const on = rowsOf(json.on, isDrawn);
  if (!on) return null;
  if (Object.hasOwn(json, 'plain')) return json.plain === true ? { on, plain: true } : null;
  const ink = inkOf(json.ink, on, inks);
  return ink && { on, ink };
}

// The paint over a drawing, or null when it's no grid of that size or is where nothing is drawn. A square whose ink
// there isn't has none.
function inkOf(json, on, inks) {
  const rows = rowsOf(json, () => true);
  if (rows?.length !== on.length || rows[0].length !== on[0].length) return null;
  const ink = rows.map(row => row.replace(/[^.]/g, ch => (Object.hasOwn(inks, ch) ? ch : '.')));
  for (let r = 0; r < on.length; r++) for (let c = 0; c < on[r].length; c++) if (on[r][c] === '.' && ink[r][c] !== '.') return null;
  return ink;
}

// ---------- a skin ----------

function skinOf(json, inFile) {
  if (!isObject(json) || !isMadeId(json.id)) return null;
  const palette = paletteOf(json.palette, PARTS), inks = solidsOf(json.inks, isPaint);                  // (as many as there are letters: 64)
  const colors = solidsOf(json.colors, key => PARTS.includes(key) || Object.hasOwn(palette, key));
  const of = inFile ? null : namesOf(json.of, key => isPaint(key) && Object.hasOwn(palette, key));
  return { id: json.id, name: nameOf(json), ...(inFile && isKey(json.from) && { from: json.from }), palette, ...(of && { of }), colors, inks, drawings: drawingsOf(json.drawings, inks) };
}

// ---------- an animation ----------

// The main drawing its pictures were made for. All of its letters have a color.
export function mainOf(json) {
  if (!isObject(json) || !VIEWS.includes(json.view)) return null;
  const palette = paletteOf(json.palette, LIMBS), art = rowsOf(json.art, ch => Object.hasOwn(palette, ch));
  return art && { view: json.view, palette, art };
}

// What the letters of the pictures follow. palette: what there is to follow, by its letters and names.
export function followsOf(json, colors, palette) {
  const out = {};
  if (isObject(json)) for (const key of Object.keys(json)) if (Object.hasOwn(colors, key) && typeof json[key] === 'string' && Object.hasOwn(palette, json[key])) out[key] = json[key];
  return out;
}

// It comes whole or not at all: without one of its pictures it would be another animation. Only what may be missing is
// left out alone.
function playOf(json, letters) {
  if (!isObject(json) || !isMadeId(json.id) || !MOMENTS.includes(json.as) || !VIEWS.includes(json.view)) return null;
  const { id, as, view } = json, pictures = picturesOf(json.pictures, letters);
  if (!pictures || (pictures.length < 2 && (as === 'walk' || as === 'fly'))) return null;
  const back = json.back === true, number = numberOf(json, pictures.length, roundMs(pictures, back));
  return number && { id, name: nameOf(json), as, view, ...(back && { back }), ...number, pictures };
}

// Whether its pictures go with this main drawing of its view (they are all of one size).
function fits({ as, pictures: [{ art }] }, main) {
  const w = art[0].length, wide = main[0].length;
  return as === 'fly' ? w === wide && art.length === main.length : w % 2 === wide % 2;
}

const msOf = pictures => pictures.reduce((sum, { ms }) => sum + ms, 0);
const roundMs = (pictures, back) => msOf(pictures) + (back ? msOf(pictures.slice(1, -1)) : 0);

// The number a moment has besides ({}: it has none), or null when it's missing or can't be right, or when that lasts too long. round:
// how long one takes, in ms.
function numberOf({ as, stride, times, hit }, pictures, round) {
  if (as === 'walk') return typeof stride === 'number' && stride >= 2 && stride <= 96 ? { stride } : null;                 // (in parts of a square too)
  if (as === 'idle') return isWhole(times, 1, 20) && times * round <= LONGEST.idle ? { times } : null;
  if (as === 'attack' || as === 'fight') return isWhole(hit, 0, pictures - 1) && round <= LONGEST[as] ? { hit: hit + 0 } : null;   // (+ 0: -0 is 0)
  return round <= (LONGEST[as] ?? Infinity) ? {} : null;
}

function picturesOf(json, letters) {
  if (!Array.isArray(json) || !isWhole(json.length, 1, MOST.pictures)) return null;
  const pictures = Array.from(json, one => pictureOf(one, letters)), first = pictures[0]?.art;
  return pictures.every(one => one && one.art.length === first.length && one.art[0].length === first[0].length) ? pictures : null;
}
function pictureOf(json, letters) {
  const art = isObject(json) && isWhole(json.ms, 80, 5000) ? rowsOf(json.art, ch => Object.hasOwn(letters, ch)) : null;
  if (!art) return null;
  const head = headOf(json.head, art[0].length, art.length);
  return { art, ms: json.ms, ...(head && { head }) };
}
