// Makes a companion's design safe to use. The engine believes everything a design says: a leg a billion
// pixels long uses up all memory, a drawing without rows stops every companion on the screen, and a move's
// name becomes the path of a file to run. So a design from outside goes through here first.
//
//   cleanDesign(input, { made: true })   a companion somebody made: { design, notes }
//   cleanDesign(input, { made: false })  one of companions/: comes out as it went in, with no notes
//
// The input is data that came from JSON, as a design file is: nothing in it can run, and no part of it is in it twice.
// What comes out is new, built from the fields below, each through its rule; nothing of the input is
// changed or passed on. A field with a wrong value is left out whole, and so is an object that lacks a part
// it needs; what is left is looked at again until it fits together (an idle animation doesn't stay
// without its looks). A note { code, path } says what was left out, never what the file had there:
//   unknown  no field of a design       wrong  not a value it can have, or it lacks a part
//   dropped  only for our own designs   limit  more than there may be to draw
//   more     there are more than fifty
// `path` has "*" for a name or a place in a list ("skins.*.body.side.tail"). Without a drawing to show it
// throws a DesignError; its code is damaged, plan, drawing, color or big.
//
// Pure: no browser, no files, and nothing here loads a move. A new field of a design is one new line in
// its table below. tools/design-check.test.mjs runs all of companions/ through it, so a design with a
// field that isn't here fails there.

import { MADE_MOVES, MADE_DEFAULTS } from './made-moves.js';
import { cleanName, isMadeId } from './made-name.js';
import { LONGEST, MOMENTS, isSwitched } from './play-moments.js';
import { isPicture, roundMs } from './play-pictures.js';
import { armOf, armsKind, eachArm, fitsArm } from './arms.js';
import { drawingOf } from './drawings.js';
import { SEEN } from './clickable.js';
import { lookFor } from './skins.js';

export class DesignError extends Error {
  constructor(code, message) { super(message); this.name = 'DesignError'; this.code = code; }
}

// ---------- how much there may be ----------
export const LIMITS = {
  notes: 50,
  drawings: 128, cells: 100000,   // in the whole design, its skins' too (ours can have more)
  side: 48,                       // a drawing's width and height
  looks: 48, skins: 24, letters: 256, items: 8,
  plays: 16, pictures: 24,        // animations of its own, and the pictures of one; those are looks too, and count as such
  // What is drawn of it in one frame, in any look, side and skin: its body, what hangs behind it, what a skin
  // adds, limbs, eyes and what it holds. Bit has 200.
  squares: 6000,
  // The first time a skin is worn, every step of its idle animation is drawn twice to see how far it
  // reaches (drawnReach in companion.js). This many squares for all steps of all its skins, the shared ones
  // too, counted once. The most it allows takes about 110 ms in Node (tools/design-use.test.mjs).
  // Not counted: with "fit": "careful" which rows and columns go is worked out once for each size it gets, from all
  // steps together. Forty steps of 48 x 48 take up to 54 ms for each new size, so the first time it changes shape
  // it can miss a few frames.
  turns: 500000,
};
// (Nothing here says how far from its feet it may be drawn: it takes clicks only where it can be seen, clickable.js,
// and the canvases it's turned on, whole or only its head, have an end of their own, FARTHEST in rig.js.)
const OUTSIDE = 16;               // how far outside its drawing a place may be

// ---------- names the engine has ----------
// Written down here because their own files need a page to load in; the test compares them.
export const NAMES = {
  shared: ['original', 'red', 'blue', 'green', 'white', 'black', 'yellow', 'magenta', 'rainbow', 'sparkle', 'gold', 'diamond', 'lava', 'galaxy', 'aurora'],   // skins.js
  effects: ['rainbow', 'gold', 'diamond', 'sparkle', 'lava', 'galaxy', 'aurora', 'matrix', 'charged'],
  hats: ['none', 'tophat', 'crown', 'party', 'nightcap', 'fedora'],                        // outfits.js
  items: ['drink', 'file', 'swordUp', 'swordDiag', 'swordForward', 'berries', 'disc'],     // props.js
  arms: ['side', 'down', 'hold', 'reach', 'up', 'head', 'crossed', 'forward'],             // rig.js
  actions: ['jetpack', 'hook', 'wormhole', 'skywindows', 'parachute', 'wander', 'lounge', 'lean', 'text', 'sunglasses', 'chair', 'think', 'pests', 'babies', 'pointer', 'weather',   // catalog.js
    'nap', 'bed', 'party.host', 'party.join', 'fight.duel', 'fight.evil',
    'dance.bounce', 'dance.wave', 'dance.sway', 'dance.step', 'dance.turn', 'dance.jumpy', 'dance.spin', 'dance.chomp', 'dance.pulse',
    'basketball.throw', 'basketball.catch'],                                               // (no switches any more: in "does" they pass and mean nothing)
};
const LIMBS = ['arms', 'hands', 'legs', 'feet', 'armsR', 'handsR'];   // the colors of limbs, beside the letters (arms.js: the right arm's own)

// ---------- letters, keys, colors ----------
// By their code: 1 for a letter a color can have, 2 for one only our own designs may use (Greek, some signs).
const LETTERS = new Uint8Array(0x3CA);
for (const [from, to, kind] of [[0x30, 0x39, 1], [0x41, 0x5A, 1], [0x61, 0x7A, 1], [0xC0, 0x24F, 1], [0x391, 0x3C9, 2]]) LETTERS.fill(kind, from, to + 1);
for (const sign of '×÷[]{}') LETTERS[sign.charCodeAt(0)] = 2;
// For whoever gives a drawing's colors their letters. All that a made companion can have: 0-9, A-Z, a-z and
// U+00C0 to U+024F. The last 16 are kept for moves and plans, so leave them out, and any a move reads.
export const COLOR_LETTERS = Array.from(LETTERS, (kind, code) => (kind === 1 ? String.fromCharCode(code) : '')).join('');
export const KEPT_LETTERS = Array.from({ length: 16 }, (_, i) => String.fromCharCode(0x240 + i)).join('');
// The letters a person's colors get, in this order: those of a drawing they make, and what they paint with (ink.js).
export const PAINT_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789\u00C0\u00C1';
export const MOVE_LETTERS = new Set(Object.values(MADE_MOVES).flatMap(({ letters = [] }) => (Array.isArray(letters) ? letters : Object.keys(letters))));
const letterAt = (text, i, c) => { const kind = LETTERS[text.charCodeAt(i)]; return kind === 1 || (kind === 2 && !c.made); };
const isLetter = (value, c) => typeof value === 'string' && value.length === 1 && letterAt(value, 0, c);

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
// A name the design gives something (a look, a skin, an item). Tested before it's written anywhere:
// "__proto__" isn't one, nor is a name every object has.
const isKey = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9-]{0,23}$/.test(value) && !(value in Object.prototype);
const isLook = value => isKey(value) && !isPicture(value);                    // (a picture comes only with its play: cleanPlays)
const isSkinKey = value => isKey(value) && value !== 'match';                 // ("match": the parachute's word for the skin worn)
const isSize = value => /^[1-9]\d?x[1-9]\d?$/.test(value);
const isColor = value => typeof value === 'string' && /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value);
export { isColor, isKey, isLetter, isSize };

// ---------- the kinds of rule ----------
// A rule gives the clean value, or WRONG: (value, c) => ... `c` is what is known so far (see begin).
const WRONG = Symbol('wrong');

const only = wanted => value => (value === wanted ? value : WRONG);
const flag = value => (typeof value === 'boolean' ? value : WRONG);
const oneOf = names => value => (typeof value === 'string' && names.includes(value) ? value : WRONG);
// A number from lo to hi. ours: how far our own designs go, where that's further.
const number = (lo, hi, { ours = [lo, hi] } = {}) => (value, c) => {
  const [least, most] = c.made ? [lo, hi] : ours;
  return typeof value === 'number' && value >= least && value <= most ? value + 0 : WRONG;    // (1e999 is Infinity: over it)
};
const whole = (lo, hi, more) => { const rule = number(lo, hi, more); return (value, c) => (Number.isInteger(value) ? rule(value, c) : WRONG); };
const either = (...rules) => (value, c) => { for (const rule of rules) { const got = rule(value, c); if (got !== WRONG) return got; } return WRONG; };

// A place in the drawing it belongs to, at most `out` columns or rows outside it.
const column = (out, exact = true) => (value, c) => (typeof value === 'number' && value >= -out && value <= c.w - 1 + out && (!exact || Number.isInteger(value)) ? value + 0 : WRONG);
const line = (out, exact = true) => (value, c) => (typeof value === 'number' && value >= -out && value <= c.h - 1 + out && (!exact || Number.isInteger(value)) ? value + 0 : WRONG);

const color = value => (isColor(value) ? value : WRONG);
// An eye's: six digits, none of it see-through.
const solid = value => (isColor(value) && value.length === 7 ? value : WRONG);
// A color, or "@" and a letter that follows the skins: "@K", "@~K" a shade darker, "@main".
const tag = (value, c) => {
  if (typeof value !== 'string' || value[0] !== '@') return WRONG;
  const name = value.slice('^_~+'.includes(value[1] || '@') ? 2 : 1);
  return name === 'main' || c.colors.has(name) ? value : WRONG;
};
const tint = either(color, tag), eyeTint = either(solid, tag);
// A letter; in a made companion one with a color.
const letter = (value, c) => (isLetter(value, c) && (!c.made || c.colors.has(value)) ? value : WRONG);
const letters = (value, c) => (typeof value === 'string' && value.length >= 1 && value.length <= 64 && [...value].every(ch => letter(ch, c) !== WRONG) ? value : WRONG);
const name = value => cleanName(value) || WRONG;
// A longer text, cut at `most`: without control characters and those that turn the direction of writing.
const text = most => value => {
  if (typeof value !== 'string') return WRONG;
  return value.slice(0, 4 * most).replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cs}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, '').trim().slice(0, most).replace(/[\uD800-\uDBFF]$/, '').trim() || WRONG;
};

// Exactly these, one after the other.
const row = (...rules) => (value, c) => {
  if (!Array.isArray(value) || value.length !== rules.length) return WRONG;
  const out = [];
  for (let i = 0; i < rules.length; i++) { const got = rules[i](value[i], c); if (got === WRONG) return WRONG; out.push(got); }
  return out;
};
// From `least` to `most` of a kind: one wrong one and all of it is wrong.
const list = (rule, most, least = 0) => (value, c) => {
  if (!Array.isArray(value) || value.length < least || value.length > most) return WRONG;
  const out = [];
  for (let i = 0; i < value.length; i++) { const got = c.within('*', rule, value[i]); if (got === WRONG) return WRONG; out.push(got); }
  return out;
};
// Up to `most` that have nothing to do with each other: a wrong one is left out by itself, and a name that
// was there before (once). With none left, all of it is wrong.
const some = (rule, most, { once = false } = {}) => (value, c) => {
  if (!Array.isArray(value) || value.length > most) return WRONG;
  const out = [], mark = c.notes.length;
  for (let i = 0; i < value.length; i++) {
    const got = c.within('*', rule, value[i]);
    if (got === WRONG || (once && out.includes(got))) c.note('wrong', '*'); else out.push(got);
  }
  if (value.length && !out.length) { c.notes.length = mark; return WRONG; }
  return out;
};
// One of a kind, or a list of up to `most` different ones.
const oneOrMore = (rule, most) => (value, c) => {
  if (!Array.isArray(value)) return rule(value, c);
  const got = list(rule, most, 1)(value, c);
  return got === WRONG || new Set(got).size < got.length ? WRONG : got;
};
const names = (rule, most) => some(rule, most, { once: true });
// Up to `most` things by a name (or a letter) of the design's own, each by itself like in `some`.
const map = (isName, rule, most) => (value, c) => {
  if (!isObject(value)) return WRONG;
  if (c.isClean(value)) return value;
  const keys = Object.keys(value), out = {}, mark = c.notes.length;
  if (keys.length > most) return WRONG;
  for (const key of keys) {
    const got = isName(key, c) ? c.within('*', rule, value[key]) : WRONG;
    if (got === WRONG) c.note('wrong', '*'); else out[key] = got;
  }
  if (keys.length && !Object.keys(out).length) { c.notes.length = mark; return WRONG; }
  return c.keep(out);
};

// An object with the fields of a table: { name: rule }. Around a rule:
const mark = as => rule => (typeof rule === 'function' ? { rule, [as]: true } : { ...rule, [as]: true });
const need = mark('need');        // without it, or with a wrong one, the whole object is left out
const needMade = mark('needMade');   // the same in a made companion
const core = mark('core');        // it may be missing, but a wrong one takes the whole object along
const ours = mark('ours');        // only in our own designs
const part = mark('part');        // a skin's own body can take it away: null (see mergeBody)
// drawn: it has a drawing of its own ("art", first in its table), which its places are in.
// then(out, c): what its fields have to do with each other; may drop some, or say WRONG.
const object = (table, { drawn = false, then } = {}) => {
  const fields = Object.entries(table).map(([key, field]) => ({ key, ...(typeof field === 'function' ? { rule: field } : field) }));
  const known = new Map(fields.map(field => [field.key, field]));
  const rule = (value, c) => {
    if (!isObject(value)) return WRONG;
    if (c.isClean(value)) return value;
    const { w, h } = c, start = c.notes.length, out = {};
    for (const key of Object.keys(value)) if (!known.has(key)) c.note('unknown', '*');
    let good = true;
    for (const field of fields) {
      const { key } = field, there = Object.hasOwn(value, key);
      if (there && field.ours && c.made) { c.note('dropped', key); continue; }
      const got = there ? c.within(key, field.rule, value[key]) : WRONG;
      if (got !== WRONG) {
        out[key] = got;
        if (drawn && key === 'art') ({ w: c.w, h: c.h } = c.drawing(got));
      } else if (field.need || (field.needMade && c.made) || (field.core && there)) { good = false; break; }
      else if (there) c.note('wrong', key);
    }
    if (good && then) good = then(out, c) !== WRONG;
    Object.assign(c, { w, h });
    if (good) return c.keep(out);
    c.notes.length = start;                                                  // (one note for all of it, by whoever asked)
    return WRONG;
  };
  return Object.assign(rule, { known });
};

// ---------- drawings ----------
// Rows of letters, "." for nothing: what a list has of that, read once: { rows (a copy), w, h, squares (how many
// aren't empty), count (letter -> how often) }, or null if it isn't a drawing.
const tally = new Uint16Array(LETTERS.length);
export function spend(cells, c) {
  if (c.free || !c.made) return;                                                 // (free: see cleanPlays)
  if (++c.drawings > LIMITS.drawings || (c.cells += cells) > LIMITS.cells) throw new DesignError('big', 'Too many drawings, or too much in them');
}
function readDrawing(rows, c) {
  if (!Array.isArray(rows) || !rows.length || rows.length > LIMITS.side || typeof rows[0] !== 'string') return null;
  const h = rows.length, w = rows[0].length, copy = [], used = [];
  if (!w || w > LIMITS.side) return null;
  spend(w * h, c);
  let squares = 0, good = true;
  for (let r = 0; r < h && good; r++) {
    const line = rows[r];
    good = typeof line === 'string' && line.length === w;
    for (let i = 0; i < w && good; i++) {
      const code = line.charCodeAt(i);
      if (code === 46) continue;                                             // "."
      good = letterAt(line, i, c);
      if (good) { squares++; if (!tally[code]++) used.push(code); }
    }
    copy.push(line);
  }
  const count = new Map(used.map(code => [String.fromCharCode(code), tally[code]]));
  for (const code of used) tally[code] = 0;
  return good ? { rows: copy, w, h, squares, count } : null;
}
// A drawing of at most w x h whose letters all have a color. shows: it has to have something in it (a body
// or an item of nothing has no size, which the engine can't draw; a small one beside it would be for nothing).
const drawing = (w, h, { shows = false, ours = [w, h] } = {}) => (value, c) => {
  const d = Array.isArray(value) ? c.drawing(value) : null, [wide, high] = c.made ? [w, h] : ours;
  if (!d || d.w > wide || d.h > high || (shows && c.made && !d.squares)) return WRONG;
  for (const ch of d.count.keys()) if (!c.colors.has(ch)) return WRONG;
  return d.rows;
};

// ---------- the fields of a body ----------
const ART = drawing(LIMITS.side, LIMITS.side, { shows: true });
const COL = column(OUTSIDE), ROW = line(OUTSIDE);
const POINT = row(column(OUTSIDE, false), line(OUTSIDE, false));                // between two pixels too
// (A side view of ours without a drawing has looks with places in the front look's drawing, which is wider.)
const EYE_PLACES = list((value, c) => row(column(c.made ? 0 : 8), line(0))(value, c), 8);
const LEG_PLACES = list(COL, 12);
const DEGREES = number(-180, 180, { ours: [-180, 190] }), RADIANS = number(-3.2, 3.2);
const PATCH = row(COL, ROW, ART), PATCHES = most => some(PATCH, most);              // small drawings behind it or on it
// What hangs from it, wholly inside the drawing of its view. (In a look of another size, and the front's parts on
// a side view without its own, the rig moves them inside and cuts off what still sticks out: partsOn in careful.js.)
const HANGING = need(some(object({ at: need(row(whole(0, 47), whole(0, 47))), art: need(HANGING_ART) }, { then: ({ at, art }, c) => (at[0] + art[0].length <= c.w && at[1] + art.length <= c.h ? undefined : WRONG) }), 8));
function HANGING_ART(value, c) { const got = drawing(16, 32)(value, c); return got !== WRONG && c.drawing(got).squares ? got : WRONG; }
const SWAP = map(isLetterKey, letter, 64);                                      // letters drawn as others for a while
function isLetterKey(key, c) { return letter(key, c) !== WRONG; }

// (A made companion's head always says how high its top is, since moves compute with it: the drawing's, where a hat sits
// without it.)
const headWith = top => object({ cols: need((value, c) => { const got = row(COL, COL)(value, c); return got !== WRONG && got[0] <= got[1] ? got : WRONG; }), top },
  { then: (head, c) => { if (c.made) head.top ??= 0; } });
const HEAD = headWith(ROW);
const NECK = object({ head: need(list(row(COL, COL, ROW), 4, 1)), pivot: need(POINT), turn: need(number(-90, 90)), drop: need(number(0, 16, { ours: [-4, 16] })) });
const SPLAY = object({ hip: need(ROW), reach: need(list((value, c) => (value === 0 ? WRONG : whole(-16, 16)(value, c)), 12, 1)) });

// Points only some moves read. A made companion keeps those that MADE_MOVES names.
const named = new Set(Object.values(MADE_MOVES).flatMap(({ needs, uses }) => [...(needs?.marks || []), ...(uses?.marks || [])]));
const POINTS = either(POINT, list(POINT, 16, 1));
const points = (...marks) => Object.fromEntries(marks.map(key => [key, named.has(key) ? POINTS : ours(POINTS)]));
// Where its mouth is: another companion's move goes there (the red panda's leaf, the Baku's smile). In a made one always a
// list, since those read the first of it.
const MOUTHS = (value, c) => (c.made ? list(POINT, 16, 1) : POINTS)(value, c);

// A look: another drawing of it, or only another place for something.
const LOOK = {
  art: core(ART), eyes: EYE_PLACES, arms: only(false), legs: LEG_PLACES, head: HEAD, hat: object({ head: need(HEAD) }), behind: PATCHES(4), neck: NECK,
  hanging: only(false), piece: ours(only(true)), ...points('beak', 'chimney', 'mouth', 'mouths', 'nose', 'paws', 'tip', 'tips'),
};
const looks = look => map(isLook, object(look, { drawn: true }), LIMITS.looks);
const SIZED = map(isSize, object({ art: need(ART), eyes: EYE_PLACES }, { drawn: true }), 16);
const TAIL_ART = drawing(16, 32);
const SIDE_LOOK = { ...LOOK,
  tail: either(only(false), object({ at: POINT, art: TAIL_ART, angle: DEGREES, tip: object({ art: TAIL_ART, angle: DEGREES }) })),
};

const LIMB_ART = drawing(8, 16, { ours: [10, 17] });                                               // (as wide as the limb: see fitLimbs)
const LEG_ART = either(LIMB_ART, list(LIMB_ART, 12, 1));                         // one for all legs, or one for each
const EYES = object({
  at: needMade(EYE_PLACES), style: oneOf(['pupil', 'block', 'bead', 'notch', 'none']), w: whole(1, 6), h: whole(1, 6),
  color: solid, white: eyeTint, iris: eyeTint, lid: eyeTint, glow: either(only('E'), eyeTint), closed: part(SWAP), wide: part(value => (isKey(value) ? value : WRONG)),
  gaze: part(object({ left: SWAP, right: SWAP })), lenses: part(row(row(COL, ROW), row(COL, ROW))), look: oneOf(['middle', 'in', 'out']),
});
// One arm, and one that differs from the other: "right", and "side" for the painted side view (arms.js).
const ARM = {
  at: whole(-8, 8, { ours: [-8, 12] }), width: whole(1, 6, { ours: [1, 10] }), length: whole(1, 16, { ours: [1, 17] }), sleeve: whole(0, 16, { ours: [0, 17] }), color, hand: color, lift: flag,
};
const REST = either(RADIANS, oneOf(NAMES.arms)), ONE_ARM = object({ row: ROW, ...ARM, rest: REST });
const ARM_LOOK = ours(value => isLook(value) ? value : WRONG);
const ARMS = object({
  row: need(ROW), style: oneOf(['block', 'none']), ...ARM, swing: number(0, 4), rest: REST, right: part(ONE_ARM), only: part(oneOf(['left', 'right'])), side: part(ONE_ARM),
  wave: ARM_LOOK, up: ARM_LOOK,
  art: part(LIMB_ART), artR: part(LIMB_ART), sideArt: part(LIMB_ART), grip: part(itemName), gripL: part(itemName), wrist: RADIANS, wristL: RADIANS, wristSide: RADIANS, upright: flag, layer: ours(oneOf(['front'])),
}, { then: fitArms });
const LEGS = object({
  style: oneOf(['block', 'none']), cols: LEG_PLACES, width: whole(1, 8), length: whole(0, 16), color, foot: color, footRows: whole(1, 4),
  art: part(LEG_ART), sideArt: part(LEG_ART), splay: part(SPLAY), give: whole(0, 15),
}, { then: fitLegs });
const SIDE = object({
  art: needMade(ART), eyes: part(EYE_PLACES), eye: part(object({ w: whole(1, 6), h: whole(1, 6), white: eyeTint, iris: eyeTint, look: oneOf(['middle', 'in', 'out']) })),
  legs: part(LEG_PLACES), armRow: ROW, armCol: COL, armColR: COL, clothesRow: ROW, head: part(HEAD), hat: part(object({ head: need(HEAD) })), neck: part(NECK), splay: part(SPLAY),
  back: part(object({ col: need(COL), rows: need(row(ROW, ROW)) })), behind: part(PATCHES(4)), sized: part(SIZED), variants: part(looks(SIDE_LOOK)),
  tail: part(object({ at: need(POINT), art: need(TAIL_ART), angle: DEGREES, tip: object({ art: need(TAIL_ART), angle: DEGREES }) })),
  hanging: part(object({ parts: HANGING })),
  left: part(object({ art: core(ART), eyes: ours(EYE_PLACES), behind: PATCHES(4), hanging: object({ parts: HANGING }), arm: LIMB_ART, leg: LIMB_ART, sized: SIZED, variants: looks(SIDE_LOOK) })),
  ...points('basket', 'bell', 'bells', 'chimney', 'horn', 'jets', 'lunge', 'mouth', 'nose', 'paws', 'sack', 'shield', 'snakes', 'stem', 'tips', 'tongue', 'wick'), mouths: MOUTHS, belt: ours(ROW),
}, { drawn: true, then: fitSide });
const AURA = some(object({
  colors: need(list(tint, 8, 1)), every: need(number(100, 10000, { ours: [60, 10000] })), area: row(...Array(4).fill(number(-1, 2))), size: row(number(0.3, 2), number(0.3, 2)),
  life: number(100, 3000), rise: number(-12, 12, { ours: [-40, 12] }), drift: number(-8, 8), fade: number(0, 1), awake: flag,
}), 4);

// Its colors: all skins have these, so a skin's own body has none of them (its "colors" has).
const COLORING = {
  kind: oneOf(['art', 'block']), palette: map(isLetter, color, LIMITS.letters), main: letter, keep: names(paintable, LIMITS.letters), paint: names(paintable, LIMITS.letters),
  tones: map(isPaintKey, number(-0.6, 0.6), LIMITS.letters), gap: number(0, 0.2), opacity: map(isPaintKey, number(0.1, 1), LIMITS.letters),
  bob: row(number(0, 4), number(500, 10000)), faces: only('right'),            // (and what the engine reads of the design alone)
};
const BODY = object({
  art: core(ART), ...COLORING, eyes: EYES, arms: ARMS, legs: LEGS, side: SIDE, head: part(HEAD), neck: part(NECK), clothesRow: ROW,
  variants: part(looks(LOOK)), sized: part(SIZED), behind: part(PATCHES(4)), fit: part(only('careful')),
  hanging: part(object({ parts: HANGING, turn: number(0, 30), every: number(400, 10000) })),
  cycle: part(object({ variants: need(list(value => (value === '' || isKey(value) ? value : WRONG), LIMITS.looks, 1)), every: need(number(40, 5000)), under: list(value => (isKey(value) ? value : WRONG), LIMITS.looks) })),
  hat: part(object({ letters: need(either(letters, names(letter, 64))), head: HEAD })), dress: part(names(letter, 64)), overHat: part(names(letter, 16)),
  reads: part(readable), hands: part(object({ at: need(row(COL, ROW)), letter: need(letter), hour: need(number(1, 24)), minute: need(number(1, 24)) })),
  flicker: part(object({ every: need(number(60, 2000)), frames: need(list(SWAP, 32, 1)) })),
  blink: part(object({ letter: need(letter), off: need(letter), period: need(number(200, 10000)) })), aura: part(AURA), hot: ours(flag),
  level: ours(object({ at: need(row(COL, ROW)), turns: need(list(letter, 16, 1)) })),
  mane: ours(letters), heads: ours(map(isKey, list(POINT, 8), 8)), edges: ours(EDGES()), glass: ours(row(ROW, ROW, ROW, ROW)),
  gold: ours(object({ as: letter, ...Object.fromEntries(['tl', 'tr', 'bl', 'br'].map(corner => [corner, list(letter, 8)])) })),
  ...points('basket', 'beak', 'bell', 'bells', 'blowhole', 'cargo', 'chimney', 'gill', 'horn', 'jets', 'mouth', 'nose', 'paws', 'sack', 'seal', 'snakes', 'stem', 'tips', 'wick'), mouths: MOUTHS, belt: ours(ROW),
}, { drawn: true, then: fitBody });
function EDGES() { return list(map(isLetterKey, letter, 64), 8); }

// A letter or the limbs' colors ("arms").
function paintable(value, c) { return LIMBS.includes(value) ? value : letter(value, c); }
function isPaintKey(key, c) { return paintable(key, c) !== WRONG; }
// Something it can hold: one of its own things or one the engine has.
function itemName(value, c) { return c.items.has(value) || NAMES.items.includes(value) ? value : WRONG; }
// Rows of letters that keep their order when it's drawn mirrored: each letter once, or it couldn't change
// places with one other.
function readable(value, c) {
  const rows = list(letters, 16, 1)(value, c);
  return rows !== WRONG && new Set(rows.join('')).size === rows.join('').length ? rows : WRONG;
}

// ---------- what fits together ----------
// Limb drawings are exactly as wide as the limb.
function fitLimbs(limb, keys, c) {
  const width = limb.width ?? 2, fits = rows => rows[0].length === width;
  for (const key of keys) if (limb[key] && !(Array.isArray(limb[key][0]) ? limb[key].every(fits) : fits(limb[key]))) c.drop(limb, key);
}
// Each arm by its own size (fitsArm), and each with a drawing or a color: the first one or none, the right one or it's like the first.
function fitArms(arms, c) {
  // (A right arm beside "only" isn't there, but its drawing is still one of its own size: a skin may show it.)
  const both = { ...arms, only: undefined };
  for (const [key, which] of [['art', 'L'], ['artR', 'R'], ['sideArt', 'side']]) if (arms[key] && !fitsArm(arms[key], armOf(both, which), arms)) c.drop(arms, key);
  const { style, art } = arms, block = style === 'block', colored = (arm, hand) => c.colors.has(arm) && (!block || c.colors.has(hand));
  if (style === 'none') return;
  if (!block) for (const at of [[], ['right'], ['side']]) if (at.reduce((arm, key) => arm?.[key], arms)?.lift !== undefined) c.drop(arms, ...at, 'lift');   // (thin ones only have drawn poses)
  if (!(block && art) && !colored('arms', 'hands')) return WRONG;                                    // without a color
  if (arms.right && !(block && armOf(arms, 'R').rows) && !colored('armsR', 'handsR') && !colored('arms', 'hands')) c.drop(arms, 'right');
}
function fitLegs(legs, c) {
  const { style } = legs;
  if (style === 'none') return;
  fitLimbs(legs, ['art', 'sideArt'], c);
  const art = style === 'block' && legs.art;
  if (!legs.cols || (!art && !(c.colors.has('legs') && (!legs.foot || c.colors.has('feet'))))) return WRONG;
  const rows = art && (Array.isArray(art[0]) ? Math.min(...art.map(one => one.length)) : art.length);
  if (legs.give !== undefined && !(legs.give < rows)) c.drop(legs, 'give');
}
// Its left side has the size of the right one.
function fitSide(side, c) {
  const { art, left } = side;
  if (left?.art && (!art || left.art.length !== art.length || left.art[0].length !== art[0].length)) c.drop(side, 'left');
}
function fitBody(body, c) {
  if (c.made) fitPlaces(body, c);
  const { cycle, eyes, side, arms, legs } = body, all = new Set([...Object.keys(body.variants || {}), ...Object.keys(side?.variants || {})]);
  if (cycle && !cycle.variants.every(look => !look || all.has(look))) c.drop(body, 'cycle');
  else if (cycle?.under && !cycle.under.every(look => all.has(look))) c.drop(body, 'cycle', 'under');
  if (eyes?.wide && !all.has(eyes.wide)) c.drop(body, 'eyes', 'wide');
  for (const pose of ['wave', 'up']) if (arms?.[pose] && !body.variants?.[arms[pose]]) c.drop(body, 'arms', pose);
  // What hangs from it doesn't swing too high: the corners of the widest part go up by two rows at most.
  const swing = Math.sin((body.hanging?.turn ?? 8) * Math.PI / 180), wild = view => view?.hanging?.parts.some(({ art }) => art[0].length * swing > 2);
  if (wild(body)) c.drop(body, 'hanging');
  if (wild(side)) c.drop(body, 'side', 'hanging');
  if (wild(side?.left)) c.drop(body, 'side', 'left', 'hanging');
  // A place for a right arm that isn't described by itself. (One the design has, under a skin that takes that arm away, means nothing.)
  if (side?.armColR !== undefined && !arms?.right && side.armColR !== c.body?.side?.armColR) c.drop(body, 'side', 'armColR');
  const { arm, leg } = side?.left || {};
  if (arm && !(arms ? fitsArm(arm, armOf(arms, 'side'), arms) : arm[0].length === 2)) c.drop(body, 'side', 'left', 'arm');
  if (leg && leg[0].length !== (legs?.width ?? 2)) c.drop(body, 'side', 'left', 'leg');
}

// Legs without a color go: a view or a look only says where the body's own legs are.
function fitPlaces(body, c) {
  if (body.legs) return;
  for (const at of [[], ['side'], ['side', 'left']]) {
    const view = at.reduce((view, key) => view?.[key], body);
    if (view?.legs) c.drop(body, ...at, 'legs');
    for (const [name, look] of Object.entries(view?.variants || {})) if (look.legs) c.drop(body, ...at, 'variants', name, 'legs');
  }
}

// ---------- the other fields of a design ----------
const ITEM = object({
  art: need(drawing(32, 32, { shows: true })), grip: row(column(4), line(4, false)), front: flag,   // (held upright by an arm two squares wide, half a row puts it on whole ones)
  // The part of it that is never mirrored: [column, row, columns, rows], all of it in the drawing.
  reads: (value, c) => { const got = row(whole(0, 31), whole(0, 31), whole(1, 32), whole(1, 32))(value, c); return got !== WRONG && got[0] + got[2] <= c.w && got[1] + got[3] <= c.h ? got : WRONG; },
  trail: ours(list(color, 8, 1)), gorgon: ours(POINTS),
}, { drawn: true });
const ITEMS = map(isKey, ITEM, LIMITS.items);

const SKIN_COLORS = map((key, c) => LIMBS.includes(key) || isLetter(key, c), color, LIMITS.letters + LIMBS.length);
const SEASON = object({ colors: SKIN_COLORS, aura: AURA });
const MORE = side => (value, c) => {
  const { w, h } = c;
  Object.assign(c, c.views[side]);
  const got = PATCHES(16)(value, c);
  Object.assign(c, { w, h });
  return got;
};
// (Its colors, items and body come first and by themselves: see cleanSkin.)
const SKIN = object({
  label: name, off: only(true), eye: solid, eyes: object({ white: eyeTint, iris: eyeTint, lid: eyeTint, glow: either(only('E'), eyeTint) }), fx: oneOf(NAMES.effects),
  wear: object({ head: oneOf(NAMES.hats), glasses: flag }), extra: object({ front: MORE('front'), side: MORE('side') }),
  opacity: map(isPaintKey, number(0.1, 1), LIMITS.letters), edges: ours(EDGES()), season: ours(oneOf(['spring', 'summer', 'autumn', 'winter'])), winter: ours(SEASON),
});

// A move: one of MADE_MOVES in that list which the drawing has all for. In our own designs any (that it's
// there is tested in tools/abilities.test.mjs).
const move = as => (value, c) => {
  if (typeof value !== 'string') return WRONG;
  if (!c.made) return /^[a-z][a-z0-9]{0,23}$/.test(value) ? value : WRONG;
  return Object.hasOwn(MADE_MOVES, value) && MADE_MOVES[value].as.includes(as) && hasNeeds(value, c.body) ? value : WRONG;
};
const MOVES = object({
  walk: move('walk'), hop: move('hop'), sleep: move('sleep'), attack: move('attack'), pointer: move('pointer'), always: ours(move()), travel: names(move('travel'), 12), idle: names(move('idle'), 12), weather: ours(names(move('weather'), 4)),
  no: names(oneOf(NAMES.actions), 64), weapon: itemName, goo: list(either(only('main'), letter), 8, 1), pace: number(0.25, 3), danceTempo: number(0.25, 2),
});
// Its size in each shape, [width, height, legs], for a drawing that mustn't squash: all the engine asks for or
// none. Standing it has the size of its drawings; the others are between half and one and a half of that.
const SHAPES = { front: ['squash', 'stretch', 'tall', 'lie'], side: ['sideSquash', 'lean'] };
const OUR_SHAPES = map(isKey, row(whole(1, 48), whole(1, 48), whole(0, 16)), 24);                       // (a move of its own can have more)
function shapes(value, c) {
  const { art, side, legs } = c.body, leg = whole(0, (legs?.length ?? 1) + 2);
  if (!c.made) {
    const got = OUR_SHAPES(value, c);
    return got !== WRONG && ['normal', 'side', ...SHAPES.front, ...SHAPES.side].every(key => got[key]) ? got : WRONG;
  }
  const same = rows => row(only(rows[0].length), only(rows.length), leg);
  const near = rows => { const w = rows[0].length, h = rows.length; return row(whole(w / 2, w * 1.5), whole(Math.max(h / 2, Math.min(3, h)), h * 1.5), leg); };
  const turned = side?.art || art, all = (keys, rows) => keys.map(key => [key, need(near(rows))]);
  return object({ normal: need(same(art)), side: need(side?.art ? same(turned) : near(art)),
    ...Object.fromEntries([...all(SHAPES.front, art), ...all(SHAPES.side, turned)]), sideLie: core(near(turned)) })(value, c);
}
// A piece of the shared clothes a design has: as everybody has it (true), or drawn for it alone (ownPiece in outfits.js).
const LINE = value => (typeof value === 'string' && /^[A-Za-z.]{1,64}$/.test(value) ? value : WRONG), LINES = list(LINE, 48, 1), PLACED = row(whole(-24, 24), whole(-24, 48), LINES);
const WORN = object({ on: need(LINES), over: PLACED, behind: PLACED });
const PIECE = either(only(true), object({ arms: LINE, legs: LINE, give: whole(0, 47), front: need(WORN), side: WORN }));
const TOP = object({
  id: ours(value => (isKey(value) ? value : WRONG)), group: ours(name), kind: ours(name), name: need(name), about: text(1200),
  outfits: names(oneOf(['head', 'body']), 2), does: map((key, c) => NAMES.actions.includes(key) || c.can.has(key), flag, 64), bed: flag,
  fight: object({ hits: (value, c) => { const got = row(whole(1, 9), whole(1, 9))(value, c); return got !== WRONG && got[0] <= got[1] ? got : WRONG; }, tempo: number(0.5, 1.5), ultra: ours(oneOrMore(move(), 4)), fall: ours(move()),
    god: ours(flag), godmode: ours(flag), daring: ours(number(0, 0.5)), with: ours(map(isKey, move(), 24)) }),
  wardrobe: ours(map(isKey, PIECE, 16)), clothes: ours(map(isKey, name, 8)), blocks: ours(map(isKey, name, 8)), babies: ours(flag), evil: ours(object({ colors: SKIN_COLORS, eyes: object({ white: eyeTint, iris: eyeTint }) })), winter: ours(SEASON),
  colors: ours(object({ body: need(color), eye: need(solid) })),
  shapes,
});

// ---------- moves and bodies ----------
// What kind of body it is, as in MADE_DEFAULTS.
export const kindOf = ({ legs }) => (legs && legs.style !== 'none' && legs.cols?.length ? 'legs' : legs?.style === 'none' && legs.length > 0 ? 'floats' : 'noLegs');
const MARKS = { neck: body => body.side?.neck, tail: body => body.side?.tail };
// Every kind of need in MADE_MOVES: does this body have it?
export const NEEDS = {
  legs: (yes, body) => (kindOf(body) === 'legs') === yes,
  floats: (yes, body) => (kindOf(body) === 'floats') === yes,
  arms: (kind, body) => (kind === 'block' ? armsKind(body) === 'block' : armsKind(body) !== 'none'),
  side: (yes, body) => !!body.side?.art,
  sized: (yes, body) => !!body.sized,
  looks: (wanted, body) => wanted.every(look => body.variants && Object.hasOwn(body.variants, look)),
  sideLooks: (wanted, body) => wanted.every(look => body.side?.variants && Object.hasOwn(body.side.variants, look)),
  marks: (wanted, body) => wanted.every(key => (MARKS[key] ? MARKS[key](body) : body[key]) !== undefined),
};
const hasNeeds = (id, body) => Object.entries(MADE_MOVES[id].needs || {}).every(([kind, wanted]) => Object.hasOwn(NEEDS, kind) && NEEDS[kind](wanted, body));

// The moves it can't do without, in place of missing ones. One that floats goes even the shortest way with
// the first of its ways to travel, so that one can't be one that only goes down.
function fillMoves(moves, kind) {
  const start = MADE_DEFAULTS[kind];
  for (const key of ['walk', 'sleep', 'attack']) moves[key] ??= start[key];
  if (kind !== 'floats') return moves;
  const all = moves.travel || [], first = all.find(way => !MADE_MOVES[way].down) ?? start.travel[0];
  return { ...moves, travel: [first, ...all.filter(way => way !== first)] };
}

// ---------- how much is drawn ----------
const STEP = 100, STEP_FIT = 6;   // what a step takes besides its squares, in squares; resized with care also this for every step there is
// The largest its body gets, also in the middle of a move: as wide and as high as any drawing of it and of the design a
// skin goes over, or as its shapes, and two more for a bounce.
function largestOf(body, base, c) {
  const bodies = [base, body], looks = bodies.flatMap(({ variants, side }) => [variants, side?.variants, side?.left?.variants].flatMap(all => Object.values(all || {})));
  const arts = [...bodies, ...bodies.map(b => b.side), ...looks].flatMap(q => (q?.art ? [c.drawing(q.art)] : []));
  const w = Math.max(3, ...arts.map(d => d.w)), h = Math.max(...arts.map(d => d.h));
  return { w: Math.max(w, Math.min(c.shapes.w, 1.5 * w)) + 2, h: Math.max(h, Math.min(c.shapes.h, 1.5 * h)) + 2 };
}
// The most squares in one frame of it (in any look, from the front or a side) and those of one turn of its idle
// animation, all steps together (without one: of the one way it stands), from where they are most. Counted a
// little high, never low: limbs without their gaps, a look in another size as it's stretched over the body.
// `base`: the design's own body, whose sizes its skins have too.
export function countSquares(body, { base, shapes = {}, extra = {}, items = {}, weapon }, c) {
  const size = art => { const { w, h } = c.drawing(art); return w * h; }, big = largestOf(body, base, c);
  const stretched = (art, area) => { const { squares, w, h } = c.drawing(art); return Math.max(squares, Math.ceil(squares * area / (w * h))); };
  const patches = all => (all || []).reduce((sum, [, , art]) => sum + c.drawing(art).squares, 0);
  const hung = view => ((view?.hanging || body.hanging)?.parts || []).reduce((sum, { art }) => sum + c.drawing(art).squares, 0);
  const held = key => (key && Object.hasOwn(items, key) ? c.drawing(items[key].art).squares : 12);
  const { arms, legs, eyes, side, hands } = body, all = Object.values(body.variants || {}), profiles = [...Object.values(side?.variants || {}), ...Object.values(side?.left?.variants || {})];
  const places = Math.max(0, ...[legs?.cols, side?.legs, ...all.map(q => q.legs), ...profiles.map(q => q.legs)].map(cols => cols?.length || 0));
  const reach = [...(legs?.splay?.reach || []), ...(side?.splay?.reach || [])].map(Math.abs);
  const seen = Math.max(0, ...[eyes?.at, side?.eyes, ...all.map(q => q.eyes), ...profiles.map(q => q.eyes)].map(at => at?.length || 0));
  const wide = Math.max(eyes?.w ?? 2, side?.eye?.w ?? 0), high = Math.max(eyes?.h ?? 3, side?.eye?.h ?? 0);
  // (The arms from the front, or the one painted for the side; one held out toward you is as long as it's wide.)
  const inArms = all => all.reduce((sum, { width, length }) => sum + width * Math.max(width, length), 0);
  const open = seen * wide * (high + 1), limbs = (arms && arms.style !== 'none' ? Math.max(inArms(eachArm(arms)), inArms([armOf(arms, 'side')])) + (arms.style === 'block' ? Math.max(held(arms.grip), held(weapon)) + held(arms.gripL) : 0) : 0)
    + (legs && legs.style !== 'none' ? places * (legs.width ?? 2) * Math.max(2, legs.length ?? 2, ...reach) : 0) + open + (hands ? hands.hour + hands.minute + 3 : 0);
  const { tail } = side || {}, tails = Math.max(0, ...[tail, ...profiles.map(q => q.tail)].map(q => (q ? (q.art ? size(q.art) : tail?.art ? size(tail.art) : 0) + (q.tip?.art ? size(q.tip.art) : tail?.tip ? size(tail.tip.art) : 0) : 0)));
  const area = Math.max(size(base.art), base.side?.art ? size(base.side.art) : 0, ...Object.values(shapes).map(([w, h]) => w * h));
  const front = (look, drawn = stretched(look?.art || body.art, area)) => drawn + patches(look?.behind ?? body.behind) + patches(extra.front) + hung() + limbs;
  const turned = (view, look, drawn = stretched(look?.art || view.art, area)) => drawn + patches(look?.behind ?? view.behind) + patches(extra.side) + hung(view) + limbs + tails;
  // (A drawing for one size fills that size, whatever its own is. One for a size it never has isn't drawn.)
  const sizes = (view, draw) => Object.entries(view.sized || {}).map(([key, { art }]) => { const [w, h] = key.split('x'); return w <= big.w && h <= big.h ? draw(stretched(art, w * h)) : 0; });
  const views = side?.art ? [side, ...(side.left ? [{ art: side.art, ...side.left }] : [])] : [];
  const frames = [front(), ...all.map(look => front(look)), ...sizes(body, drawn => front(null, drawn)),
    ...views.flatMap(view => [turned(view), ...Object.values(view.variants || {}).map(look => turned(view, look)), ...sizes(view, drawn => turned(view, null, drawn))])];
  const steps = body.cycle?.variants || [''], more = STEP + (body.fit ? STEP_FIT * steps.length : 0);
  const turnOf = (view, draw) => steps.reduce((sum, name) => sum + more + draw(name && view.variants && Object.hasOwn(view.variants, name) ? view.variants[name] : null), 0);
  // One picture of a play: nothing of it but its eyes is drawn beside it. A way through the air resizes it like any look.
  const picture = (look, view) => stretched(look.art, area) + patches(extra[view]) + open;
  return { most: Math.max(...frames), turn: Math.max(turnOf(body, front), ...views.map(view => turnOf(view, look => turned(view, look)))), picture };
}

// ---------- animations of its own ----------
// "plays" (play-pictures.js): each comes whole or not at all. Its pictures lie among the looks, named "<its id>-<number>".
const NOTHING = value => (Array.isArray(value) && !value.length ? [] : WRONG), MS = whole(80, 5000);
// The whole figure is in the picture: no limbs, tail or hanging parts beside it.
const PICTURE = { art: need(ART), arms: need(only(false)), legs: need(NOTHING), hanging: need(only(false)), eyes: core(EYE_PLACES), lids: core(SWAP), eyelids: core(list(either(only(''), eyeTint), 8)), moved: core(row(whole(-LIMITS.side, LIMITS.side), whole(-LIMITS.side, LIMITS.side))), head: core(headWith(core(ROW))) };
const PICTURES = { front: object(PICTURE, { drawn: true }), side: object({ ...PICTURE, tail: need(only(false)) }, { drawn: true }) };
const ONLY_IN = { stride: ['walk'], times: ['idle'], hit: ['attack', 'fight'] };
const PLAY = object({
  id: need(value => (isMadeId(value) ? value : WRONG)), label: name, as: need(oneOf(MOMENTS)), view: need(oneOf(['front', 'side'])),
  back: core(value => (typeof value === 'boolean' ? value : WRONG)), stride: core(number(2, 96)), times: core(whole(1, 20)), hit: core(whole(0, LIMITS.pictures - 1)),
  steps: need(list(row(value => (typeof value === 'string' && isPicture(value) ? value : WRONG), MS), LIMITS.pictures, 1)),
}, { then: fitPlay });
function fitPlay(play, c) {
  const { id, as, steps } = play, numbers = steps.map(([look]) => (look.startsWith(`${id}-`) ? look.slice(id.length + 1) : ''));
  play.label ??= 'Unnamed';
  if (!play.back) delete play.back;                                             // (false says what leaving it out says)
  if (!numbers.every(n => /^(0|[1-9]\d?)$/.test(n) && n < LIMITS.pictures)) return WRONG;
  for (const [key, those] of Object.entries(ONLY_IN)) if (those.includes(as) === (play[key] === undefined)) { if (those.includes(as)) return WRONG; c.note('dropped', key); delete play[key]; }
  if ((as === 'walk' || as === 'fly') && steps.length < 2) return WRONG;
  if (play.hit >= steps.length || (play.times ?? 1) * roundMs(play) > (LONGEST[as] ?? Infinity)) return WRONG;
}

// Its body without the pictures: [the body, { front, side } with the pictures by name]. They are read once it's known
// what body they are for, and only those that a play names.
export function takePictures(figure) {
  const pictures = { front: {}, side: {} };
  const without = (view, taken) => {
    if (!isObject(view) || !isObject(view.variants) || !Object.keys(view.variants).some(isPicture)) return view;
    const { variants, ...rest } = view, left = Object.entries(variants).filter(([key, look]) => { if (isPicture(key)) taken[key] = look; return !isPicture(key); });
    return left.length ? { ...rest, variants: Object.fromEntries(left) } : rest;
  };
  const front = without(figure, pictures.front), side = isObject(front) ? without(front.side, pictures.side) : undefined;
  return [side === undefined || side === front.side ? front : { ...front, side }, pictures];
}

// Those that fit the body, each with its pictures: [{ play, looks }]. Reading them is free (sixteen of them are never
// much to read): only the pictures that stay in the end count as drawings of the design (cleanDesign).
export function cleanPlays(input, pictures, body, c, moves) {
  if (!Array.isArray(input)) { c.note('wrong', 'plays'); return []; }
  const out = [], had = new Set(), gone = new Set(), floats = kindOf(body) === 'floats', count = { front: Object.keys(body.variants || {}).length, side: Object.keys(body.side?.variants || {}).length };
  // Of too many the first ones stay.
  if (input.length > LIMITS.plays) { c.note('limit', 'plays'); for (const value of input.slice(LIMITS.plays)) if (isObject(value)) gone.add(value.id); }
  const read = value => {
    const play = PLAY(value, c);
    if (play === WRONG || had.has(play.id) || (play.as === 'fly' ? !floats : floats && ['walk', 'hop', 'travel'].includes(play.as))) return WRONG;
    if ((play.as === 'hop' && ['fly', 'none'].includes(moves?.walk)) || (play.as === 'pointer' && moves?.no?.includes('pointer'))
      || (['win', 'lose', 'fight'].includes(play.as) && moves?.no?.includes('fight.duel'))) return WRONG;
    const main = (play.view === 'side' ? body.side : body)?.art, looks = {};
    if (!main) return WRONG;
    for (const [look] of play.steps) {
      if (Object.hasOwn(looks, look)) continue;
      const got = Object.hasOwn(pictures[play.view], look) ? PICTURES[play.view](pictures[play.view][look], c) : WRONG;
      if (got === WRONG) return WRONG;
      looks[look] = got;
    }
    // All of one size, with its middle where the main drawing has it. In the air it has that one's size.
    const [first, ...others] = Object.values(looks).map(look => look.art), w = first[0].length, h = first.length;
    if (others.some(art => art[0].length !== w || art.length !== h) || w % 2 !== main[0].length % 2 || (play.as === 'fly' && (w !== main[0].length || h !== main.length))) return WRONG;
    return { play, looks };
  };
  c.free = true;
  c.within('plays', () => {
    for (const value of input.slice(0, LIMITS.plays)) {
      const start = c.notes.length, got = c.within('*', read, value), leave = code => { c.notes.length = start; c.note(code, '*'); if (isObject(value)) gone.add(value.id); };
      if (got === WRONG) { leave('wrong'); continue; }
      const { play: { id, as, view }, looks } = got, more = Object.keys(looks).length;
      if (out.filter(({ play }) => play.as === as).length >= (isSwitched(as) ? 12 : 1) || count[view] + more > LIMITS.looks) { leave('limit'); continue; }
      had.add(id); count[view] += more; out.push(got);
    }
  });
  c.free = false;
  // Pictures that no play shows. (Those of one that's gone went with it.)
  const all = Object.assign({}, ...out.map(({ looks }) => looks));
  for (const view of ['front', 'side']) for (const key of Object.keys(pictures[view])) if (!Object.hasOwn(all, key) && !gone.has(key.slice(0, 15))) c.within('body', () => c.note('wrong', view === 'side' ? 'side.variants.*' : 'variants.*'));
  return out;
}

// ---------- one design ----------
// What is known while a design is read.
export function begin(made) {
  const drawings = new Map(), clean = new WeakMap(), path = [];
  const c = {
    made, notes: [], changed: 0,       // changed: how often something was left out
    round: 0,                          // (what was clean in an earlier one may not be any more: see settle)
    w: 0, h: 0,                        // the size of the drawing that places are in
    colors: new Map(),                 // letter, or a limb's name -> its color, where one has a color
    items: new Map(), can: new Set(),  // its things by their names, and the names of its own moves
    shapes: { w: 0, h: 0 },            // the largest it asks to be in its "shapes"
    body: null, views: null, drawings: 0, cells: 0, free: false,
    note(code, key) {
      c.changed++;
      if (c.notes.length < LIMITS.notes) c.notes.push({ code, path: [...path, key].join('.') });
      else if (c.notes.length === LIMITS.notes) c.notes.push({ code: 'more', path: '' });
    },
    within(key, rule, value) { path.push(key); const got = rule(value, c); path.pop(); return got; },
    // Takes a field away again: c.drop(body, 'side', 'tail'). What it's in is copied first: it may belong to another skin too.
    drop(from, ...keys) {
      c.note('wrong', keys.map((key, i) => (keys[i - 1] === 'variants' ? '*' : key)).join('.'));
      const last = keys.pop();
      for (const key of keys) from = from[key] = { ...from[key] };
      delete from[last];
    },
    // What a list has of a drawing. Read once; what it gives (rows) counts as read too.
    drawing(rows) {
      if (!drawings.has(rows)) { const d = readDrawing(rows, c); drawings.set(rows, d); if (d) drawings.set(d.rows, d); }
      return drawings.get(rows);
    },
    // An object that came out of a rule is clean where places mean the same: the design's own parts aren't read
    // again for each skin.
    keep(out) { clean.set(out, c.round * 10000 + c.w * 100 + c.h); return out; },
    isClean: value => clean.get(value) === c.round * 10000 + c.w * 100 + c.h,
  };
  return c;
}

// The colors a body's drawings can use: its palette's and its limbs'.
export function colorsOf(body) {
  const { arms, legs } = body, right = isObject(arms?.right) ? arms.right : null, own = key => right && (isColor(right[key]) ? right[key] : arms[key]);
  const out = new Map(), limbs = { arms: arms?.color, hands: arms?.hand, legs: legs?.color, feet: legs?.foot, armsR: own('color'), handsR: own('hand') };
  if (isObject(body.palette)) { const keys = Object.keys(body.palette); if (keys.length <= LIMITS.letters) for (const key of keys) if (key.length === 1 && isColor(body.palette[key])) out.set(key, body.palette[key]); }
  for (const key of LIMBS) if (isColor(limbs[key])) out.set(key, limbs[key]);
  return out;
}
const keysOf = value => (isObject(value) && Object.keys(value).length <= LIMITS.items ? Object.keys(value).filter(isKey) : []);

// Works something out once for each key it's asked for. (A file can have a hundred pictures with the same letters in them.)
function once(work) {
  const known = new Map();
  return key => { if (!known.has(key)) known.set(key, work(key)); return known.get(key); };
}
// What a body makes of the letters of its drawings, by itself. Whatever swaps letters in artBody (rig.js) has its line
// here, in the order it does it there: of the swaps in one line one counts at a time, or none.
const swapsOf = ({ reads, blink, eyes, flicker }) => ({
  reads: (reads || []).map(row => Object.fromEntries([...row].map((ch, i) => [ch, row[row.length - 1 - i]]))),
  blink: blink ? [{ [blink.letter]: blink.off }] : [],
  eyes: [eyes?.closed, eyes?.gaze?.left, eyes?.gaze?.right].filter(Boolean),
  flicker: flicker?.frames || [],
});
// Letter -> all it can be drawn as, itself too. The letters of a hat that comes off ("hat") can be drawn as nothing at all.
export function drawnAs(body) {
  const swaps = Object.values(swapsOf(body));
  return once(letter => {
    if (body.hat?.letters.includes(letter)) return [];
    const all = new Set([letter]);
    for (const line of swaps) for (const ch of [...all]) for (const swap of line) if (Object.hasOwn(swap, ch)) all.add(swap[ch]);
    return [...all];
  });
}
// Whether a letter of this body can be seen all the while in a look of it (lookFor in skins.js: nothing here works out a
// color by itself): opaque enough to be clicked, too (clickable.js), in all it can be drawn as. (Its hat isn't asked about:
// see drawn.) lids: those of a picture whose eyes shut in other colors, which is asked about with these.
export function staysSeen(body, look) {
  const { reads, blink, eyes, flicker } = swapsOf(body), through = (lines, seen) => lines.reduceRight((next, line) => once(ch => next(ch) && line.every(swap => !Object.hasOwn(swap, ch) || next(swap[ch]))), seen);
  const after = through([flicker], once(ch => look.faintest('@' + ch) >= SEEN)), usual = through([reads, blink, eyes], after);
  const shutIn = lids => eyes.map(swap => Object.fromEntries(Object.entries(swap).map(([ch, to]) => [ch, lids[to] ?? to])));
  return lids => (lids ? through([reads, blink, shutIn(lids)], after) : usual);
}
// Whether there is anything to see of a drawing all the while: four squares of it whose letters stay seen.
function shows(art, stays, c) {
  let seen = 0;
  for (const [ch, n] of c.drawing(art).count) if (stays(ch)) seen += n;
  return seen >= 4;
}

// Cleans a body until nothing more has to go: what was left out can have been part of something else (an arm
// takes its color along).
const ROUNDS = 6;
function settle(body, c) {
  for (let i = 0; i < ROUNDS; i++) {
    const before = c.changed;
    c.round++;
    c.colors = colorsOf(body);
    body = BODY(body, c);
    if (body === WRONG || c.changed === before) return body;
  }
  return WRONG;
}

function cleanBody(input, c) {
  const { made } = c;
  if (!isObject(input)) throw new DesignError('drawing', 'It has no drawing');
  const block = !made && input.kind === 'block';                               // (Clawd: no drawing, its sizes are its shapes)
  let start = input;
  if (!block) {
    const art = Array.isArray(input.art) ? c.drawing(input.art) : null;
    if (!art || !art.squares) throw new DesignError('drawing', 'Its drawing can\'t be read');
    c.colors = colorsOf(input);
    for (const ch of art.count.keys()) if (!c.colors.has(ch)) throw new DesignError('color', 'A letter of its drawing has no color');
    Object.assign(c, { w: art.w, h: art.h });
    if (made && input.kind !== 'art') { if (Object.hasOwn(input, 'kind')) c.note('wrong', 'kind'); start = { ...input, kind: 'art' }; }
  } else Object.assign(c, { w: 12, h: 8 });
  const body = settle(start, c);
  if (body === WRONG) throw new DesignError('drawing', 'Its body can\'t be read');
  if (!made) return body;
  body.eyes ??= { style: 'none', at: [] };
  if (!shows(body.art, staysSeen(body, lookFor({ body }))(), c)) throw new DesignError('drawing', 'There is nothing to see of it');
  return body;
}

// ---------- skins ----------
// A skin's own body: only what it changes. The engine lays it over the design's (outfitOf in skins.js): these
// four field by field, everything else whole.
const LAID_OVER = { side: SIDE, arms: ARMS, legs: LEGS, eyes: EYES };
const fieldOf = (rule, key) => (rule === BODY && Object.hasOwn(COLORING, key) ? undefined : rule.known.get(key));

// The body it makes, as the engine puts it together, from a skin's part as it is in the file. A null takes a
// part away that can be missing; for one of the four themselves it means nothing. Notes what it can't use.
function mergeBody(base, own, c, rule = BODY) {
  const out = { ...base };
  for (const key of Object.keys(own)) {
    const field = fieldOf(rule, key), value = own[key];
    if (!field) c.note(rule.known.has(key) ? 'dropped' : 'unknown', rule.known.has(key) ? key : '*');
    else if (field.ours && c.made) c.note('dropped', key);
    else if (rule === BODY && Object.hasOwn(LAID_OVER, key)) {
      if (isObject(value)) out[key] = c.within(key, () => mergeBody(base[key] || {}, value, c, LAID_OVER[key])); else c.note('wrong', key);
    } else if (value !== null) out[key] = value;
    else if (field.part) delete out[key];
    else c.note('wrong', key);
  }
  return out;
}
// The skin's part of a body that was cleaned as a whole.
function ownPart(own, body, rule = BODY) {
  const out = {};
  for (const key of Object.keys(own)) {
    const field = fieldOf(rule, key);
    if (!field) continue;
    if (own[key] === null) { if (field.part) out[key] = null; }
    else if (body[key] === undefined) continue;
    else if (rule === BODY && Object.hasOwn(LAID_OVER, key)) {
      if (!isObject(own[key])) continue;
      const inner = ownPart(own[key], body[key], LAID_OVER[key]);
      if (Object.keys(inner).length || !Object.keys(own[key]).length) out[key] = inner;
    } else out[key] = body[key];
  }
  return out;
}

// What a person painted on single squares ("ink": ink.js), for the body it's laid on: a copy, or null if anything in
// it is wrong. Each grid is over a drawing the body has, or one of its arms, legs and the like, exactly as large, with no
// paint where nothing is drawn (so all of them together have no more squares than its drawings). `known` says whether a
// letter, or a limb's name, has a color there; `most`: how many colors there may be.
export function cleanInk(value, body, known, most = PAINT_LETTERS.length) {
  if (!isObject(value) || !Object.keys(value).every(key => ['colors', 'plain', 'drawings'].includes(key))) return null;
  const { colors, plain = {}, drawings } = value, ink = { colors: {}, plain: {}, drawings: {} };
  if (![colors, plain, drawings].every(isObject) || Object.keys(colors).length > most) return null;
  for (const [key, color] of Object.entries(colors)) {
    if (key.length !== 1 || !PAINT_LETTERS.includes(key) || solid(color) === WRONG) return null;
    ink.colors[key] = color;
  }
  for (const [key, color] of Object.entries(plain)) {
    if (!known(key) || solid(color) === WRONG) return null;
    ink.plain[key] = color;
  }
  for (const [key, rows] of Object.entries(drawings)) {
    const art = drawingOf(body, key);
    const fits = (row, r) => typeof row === 'string' && row.length === art[r].length
      && [...row].every((ch, c) => ch === '.' || (Object.hasOwn(ink.colors, ch) && art[r][c] !== '.' && art[r][c] !== ' '));
    if (!Array.isArray(art) || !Array.isArray(rows) || rows.length !== art.length || !Array.from(rows).every(fits)) return null;
    ink.drawings[key] = [...rows];
  }
  return ink;
}

// One skin over the finished body and moves: { skin, turn, draws } or WRONG. `rest`: the squares left for idle animations.
// draws(play): whether that one can be played in it (see drawn), or never is, since the skin has looks of its own.
// (Two fields are known in a skin of a person's own only, by its key. "under": which of its colors came along from a skin
// of ours. Paint, "ink": its grids are no drawings, they count for none of the limits. With a wrong one the skin goes: it
// would show half of what was painted.)
function cleanSkin(input, key, { body: base, items, moves, shapes }, rest, c) {
  if (!isObject(input)) return WRONG;
  const { colors: own, items: things, body: outfit, ...others } = input, personal = key.startsWith('my-'), painted = personal && Object.hasOwn(others, 'ink'), { ink } = others, skin = {}, shared = NAMES.shared.includes(key);
  const field = (id, rule, value) => { if (!Object.hasOwn(input, id)) return; const got = c.within(id, rule, value); if (got === WRONG) c.note('wrong', id); else skin[id] = got; };
  const { w, h } = c.drawing(base.art) || c;
  Object.assign(c, { w, h });
  // Its colors come over the design's own (palette and limbs); those in its body the engine doesn't ask for.
  field('colors', SKIN_COLORS, own);
  if (personal) {
    field('under', names(letter => (typeof letter === 'string' && Object.hasOwn(skin.colors || {}, letter) ? letter : WRONG), LIMITS.letters + LIMBS.length), others.under);
    delete others.under;
  }
  c.colors = new Map([...colorsOf(base), ...Object.entries(skin.colors || {})]);
  field('items', ITEMS, things);
  c.items = new Map(Object.entries({ ...items, ...skin.items }));

  let body = base;
  if (Object.hasOwn(input, 'body')) {
    let mine = isObject(outfit) ? outfit : {}, fits = false;
    c.within('body', () => {
      for (let i = 0; i < ROUNDS && !fits; i++) {
        const before = c.changed, merged = mergeBody(base, mine, c);
        if (merged.art !== base.art && c.within('art', ART, merged.art) === WRONG) { c.note('wrong', 'art'); merged.art = base.art; mine = { ...mine }; delete mine.art; }
        body = BODY(merged, c);
        if (body === WRONG) return;
        mine = ownPart(mine, body);
        fits = c.changed === before;
      }
    });
    if (!fits) return WRONG;                                                    // (with it, not even the design's own parts fit)
    if (Object.keys(mine).length || (isObject(outfit) && !Object.keys(outfit).length)) skin.body = mine; else c.note('wrong', 'body');
  }
  if (painted) {
    delete others.ink;
    const whole = withPictures(body, c.plays);
    if (!(skin.ink = cleanInk(withoutGone(ink, whole), whole, name => c.colors.has(name)))) return WRONG;
  }
  const side = body.side?.art || body.art, sizeOf = art => { const d = art ? c.drawing(art) : c; return { w: d.w, h: d.h }; };
  c.views = { front: sizeOf(body.art), side: sizeOf(side) };
  Object.assign(c, sizeOf(body.art));
  const more = SKIN(others, c);
  if (more === WRONG) return WRONG;
  Object.assign(skin, more);
  if (!shared) {
    if (!skin.label) return WRONG;                                              // (the menu can't show it)
    if (skin.off) c.drop(skin, 'off');
  }
  if (!c.made) return { skin, turn: 0 };

  const stays = staysSeen(body, lookFor({ body: base, items, skins: { [key]: skin } }, key));
  if (!shows(body.art, stays(), c)) return WRONG;
  if ([moves.walk, moves.hop, moves.sleep, moves.attack, moves.pointer, ...(moves.travel || []), ...(moves.idle || [])].some(id => id && !hasNeeds(id, body))) return WRONG;
  const { most, turn, picture } = countSquares(body, { base, shapes, extra: skin.extra, items: { ...items, ...skin.items }, weapon: moves.weapon }, c);
  if (most > LIMITS.squares || turn > rest) return null;
  const has = drawn(picture, stays, body, c);
  return { skin, turn, draws: one => !!(one.play.view === 'side' ? skin.body?.side : skin.body)?.variants || has(one) };
}
// Whether there is something to see in each picture of a play all the while it shows (a nap has its eyes shut), and not
// too much to draw at once. The letters of a hat that comes off ("hat") can be drawn as nothing at all there. (Its main
// drawing loses them only for another hat, which is seen and clicked then.)
export function drawn(picture, stays, { hat }, c) {
  const always = seen => ch => !hat?.letters.includes(ch) && seen(ch);
  return ({ play, looks }) => Object.values(looks).every(one => shows(one.art, always(stays(one.lids)), c) && picture(one, play.view) <= LIMITS.squares);
}

// A body with the pictures of these plays among its looks (a new one, if there are any).
function withPictures(body, plays = []) {
  if (!plays.length) return body;
  const of = side => Object.assign({}, ...plays.filter(({ play }) => (play.view === 'side') === side).map(({ looks }) => looks)), front = of(false), side = of(true);
  return { ...body, ...(Object.keys(front).length && { variants: { ...body.variants, ...front } }), ...(Object.keys(side).length && { side: { ...body.side, variants: { ...body.side.variants, ...side } } }) };
}
// Paint without that on pictures the body doesn't have: when an animation goes, the skin stays.
function withoutGone(ink, body) {
  if (!isObject(ink?.drawings)) return ink;
  const isGone = key => isPicture(key.slice(key.indexOf('.') + 1)) && !drawingOf(body, key);
  return { ...ink, drawings: Object.fromEntries(Object.entries(ink.drawings).filter(([key]) => !isGone(key))) };
}

// ---------- all of it ----------
export function cleanDesign(input, { made = true } = {}) {
  if (!isObject(input)) throw new DesignError('damaged', 'That isn\'t a design');
  if (made && Object.hasOwn(input, 'plan')) throw new DesignError('plan', 'A body with a plan has a check of its own');   // (checkPlayer in made-file.js)
  const c = begin(made), out = {}, { body: whole, items: things, moves: wanted, skins: worn, plays: own, ...others } = input;
  const [figure, pictures] = made ? takePictures(whole) : [whole];
  if (!made && Object.hasOwn(input, 'plays')) c.note('dropped', 'plays');         // (none of ours has them in its file)
  const field = (id, rule) => { if (!Object.hasOwn(input, id)) return; const got = c.within(id, rule, input[id]); if (got === WRONG) c.note('wrong', id); else out[id] = got; };

  for (const key of made && isObject(input.shapes) ? ['normal', 'side', 'sideLie', ...SHAPES.front, ...SHAPES.side] : []) {
    const [w, h] = Array.isArray(input.shapes[key]) ? input.shapes[key] : [];
    if (w > c.shapes.w) c.shapes.w = w;
    if (h > c.shapes.h) c.shapes.h = h;
  }

  // Its body, and what it can hold. Both use the same letters, and the arms name an item: items first.
  if (isObject(figure)) c.colors = colorsOf(figure);
  field('items', ITEMS);
  c.items = new Map(Object.entries(out.items || {}));
  const body = out.body = c.body = c.within('body', value => cleanBody(value, c), figure);
  // (Letters that are gone with an arm or a leg can have been an item's.)
  c.colors = colorsOf(body);

  field('moves', MOVES);
  if (made) out.moves = fillMoves(out.moves || {}, kindOf(body));
  c.can = new Set([...(out.moves?.travel || []), ...(out.moves?.idle || [])]);

  if (made) { delete others.id; delete others.group; if (name(others.name) === WRONG) { if (Object.hasOwn(others, 'name')) c.note('wrong', 'name'); others.name = 'Unnamed'; } }
  const rest = TOP(others, c);
  if (rest === WRONG) throw new DesignError('damaged', 'It has no name');
  Object.assign(out, rest);

  // What is drawn of it, and what's left of that for its skins.
  let left = LIMITS.turns, plays = [];
  const seen = [];                                                             // (how a play is seen: in itself, and in each skin)
  if (made) {
    const { most, turn, picture } = countSquares(body, { base: body, shapes: out.shapes, items: out.items, weapon: out.moves.weapon }, c);
    if (most > LIMITS.squares) throw new DesignError('big', 'There is too much to draw at once');
    const shared = turn * NAMES.shared.length;
    if (shared > left) { c.within('body', () => c.note('limit', 'cycle')); delete body.cycle; } else left -= shared;
    plays = c.plays = cleanPlays(Object.hasOwn(input, 'plays') ? own : [], pictures, body, c, out.moves);
    seen.push(drawn(picture, staysSeen(body, lookFor({ body })), body, c));
  }

  if (Object.hasOwn(input, 'skins')) {
    const keys = isObject(worn) ? Object.keys(worn) : null, skins = {};
    if (!keys || keys.length > LIMITS.skins) c.note('wrong', 'skins');
    else c.within('skins', () => {
      for (const key of keys) {
        const start = c.notes.length, got = isSkinKey(key) ? c.within('*', value => cleanSkin(value, key, out, left, c), worn[key]) : WRONG;
        if (got === WRONG || !got) { c.notes.length = start; c.note(got ? 'wrong' : 'limit', '*'); continue; }
        skins[key] = got.skin; left -= got.turn;
        if (got.draws) seen.push(got.draws);
      }
    });
    if (Object.keys(skins).length || keys?.length === 0) out.skins = skins;
  }

  c.within('plays', () => { plays = plays.filter(one => seen.every(draws => draws(one)) || c.note('wrong', '*')); });
  for (const { looks } of plays) for (const { art } of Object.values(looks)) spend(art.length * art[0].length, c);
  if (plays.length || (made && Array.isArray(own) && !own.length)) out.plays = plays.map(({ play }) => play);
  out.body = withPictures(body, plays);
  for (const skin of Object.values(out.skins || {})) if (skin.ink) skin.ink = withoutGone(skin.ink, out.body);
  return { design: out, notes: c.notes };
}
