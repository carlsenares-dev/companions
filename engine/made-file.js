// The file of a made companion: one a person made, not one of the repo's; and at the end that of a draft, a
// drawing somebody still works on. The only place that knows their text, their id and their name, and that
// decides what may be in them. Pure: nothing from Node or the browser.
//
//   { "format": "companion", "version": 1, "design": { ... }, "source": { ... } }
//
// There are two kinds. One made from a player skin has "plan": "player" in its design; one that was drawn
// has no plan.
//
// `design` is what runs, without what its plan adds: applyPlan (plans.js) comes after the check here,
// never before. `source` is what it was made from, to change it later: a skin (maker/skin/index.js) or a
// drawing (made-source.js), its "plan" says which. A design runs without one.
//
// The file lies where anything on the computer can change it, so nothing in it is believed: what comes
// out is new, built field by field, for a skin from what its import can write (maker/plans/player.js), for
// a drawing from what the engine can draw (design-check.js).

import { cleanDesign } from './design-check.js';
import { cleanSource, same } from './made-source.js';
import { PLANS } from './plans.js';

// The kinds of files a person can make: what they say they are (`format`), the newest version of it known here, and
// whether one can be on screen. The desktop app has the same table (KINDS in src-tauri/src/made.rs;
// desktop/tests/kinds.test.mjs compares them) and leaves files of any other kind alone. This module reads companions.
export const KINDS = {
  companion: { version: 1, onScreen: true },
  'companion-skin': { version: 1, onScreen: false },
  'companion-animation': { version: 1, onScreen: false },
};
// How long a file may be, how many there may be, and how long all of them together: in bytes of UTF-8 (bytesIn).
export const LIMITS = { file: 256 * 1024, count: 200, together: 16 * 1024 * 1024 };
// How many companions of their own a person can add, and how many drafts there may be.
export const MOST_MADE = 50;
export const bytesIn = text => new TextEncoder().encode(text).length;

const FORMAT = 'companion', VERSION = KINDS[FORMAT].version;
const GROUP = 'Yours';                  // where the menu lists every made companion
// The newest import this version knows ("by" in a source): SKIN_BY in maker/skin/index.js.
const SOURCE_BY = 1;

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
// It has all of the needed fields and none but these and the optional ones.
const hasOnly = (value, needed, optional = []) => isObject(value) && needed.every(key => Object.hasOwn(value, key))
  && Object.keys(value).every(key => needed.includes(key) || optional.includes(key));

// ---------- writing ----------

// The same thing with the keys of every object in one order, so that the same companion always
// gives the same text, however its objects were put together.
const inOrder = value => (Array.isArray(value) ? value.map(inOrder)
  : isObject(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, inOrder(value[key])])) : value);

// The file's text. The design's part of it depends on the design alone. Without a source there is none
// in the file. Nothing is checked here: read the text back (readMade) before it's kept.
export function writeMade({ design, source = null }) {
  return JSON.stringify({ format: FORMAT, version: VERSION, design: inOrder({ ...design, group: GROUP }), ...(source && { source: inOrder(source) }) });
}

// ---------- reading ----------

// Whether this is a version: a whole number from 1 on. One too high to count with (1e400) is one too.
const wholeFromOne = version => typeof version === 'number' && version >= 1 && (Number.isInteger(version) || version === Infinity);

// The kind of file a text says it is, known here or not, or null when it's none (as `examine` in made.rs).
export function kindOf(text) {
  let file;
  try { file = JSON.parse(text); } catch { return null; }
  return isObject(file) && typeof file.format === 'string' && /^[a-z-]{1,32}$/.test(file.format) && wholeFromOne(file.version) ? file.format : null;
}
// (One that says nothing of the kind counts as a companion that is damaged.)
export const isOtherKind = text => (kindOf(text) ?? FORMAT) !== FORMAT;

// text: the file's. Never throws, whatever it holds. Returns { design, source } or { problem }:
//   "damaged"  it isn't the file of a made companion
//   "newer"    a later version of the app wrote it
//   "refused"  its design isn't one that can be made, or not the one it should be
// Options:
//   id      the id the file is kept under: the design has to have it
//   source  true: also give the source. It's null when there is none, or none this version can use
// `locked: true` beside a design: the file has something that would be lost by writing it again, from a
// newer version or not readable. The companion runs, but nothing may write over its file. (A skin's design
// with something unknown is refused, a drawn one runs without it.)
export function readMade(text, options) {
  // (Refused, not damaged: nothing may write over a file that this version doesn't understand.)
  try { return read(text, options); } catch { return { problem: 'refused' }; }
}
function read(text, { id, source: wanted = false } = {}) {
  if (typeof text !== 'string' || text.length > LIMITS.file || bytesIn(text) > LIMITS.file) return { problem: 'damaged' };
  let file;
  try { file = JSON.parse(text); } catch { return { problem: 'damaged' }; }
  if (!isObject(file) || file.format !== FORMAT) return { problem: 'damaged' };
  if (file.version !== VERSION) return { problem: wholeFromOne(file.version) && file.version > VERSION ? 'newer' : 'damaged' };
  if (!isObject(file.design)) return { problem: 'damaged' };
  const got = Object.hasOwn(file.design, 'plan') ? readSkin(file) : readDrawn(file);
  if (!got || (id !== undefined && got.design.id !== id)) return { problem: 'refused' };
  const whole = got.whole && hasOnly(file, ['format', 'version', 'design'], ['source']);
  return { design: got.design, source: wanted ? got.source : null, ...(!whole && { locked: true }) };
}

// Each gives { design, source, whole }, or null when the design is refused. whole: nothing of the two is lost.
function readSkin(file) {
  const design = checkPlayer(file.design), source = checkSource(file.source);
  return design && { design, source, whole: file.source == null || (!!source && source.by <= SOURCE_BY && hasOnly(file.source, SOURCE)) };
}
// A source from a later version ("by") is null here: nothing can be changed then, and the file stays as it is.
function readDrawn(file) {
  const drawn = checkDrawn(file.design), source = cleanSource(file.source);
  return drawn && { design: drawn.design, source, whole: !drawn.left && (file.source == null || same(source, file.source)) };
}

// What a player skin's companion was made from, as openSkin gave it: a new object with the fields known
// here, or null if one of them isn't there or can't be right.
const SOURCE = ['plan', 'by', 'skin', 'eyes', 'arms'];
const MAX_SKIN = 32 * 1024;             // letters: a picture of 64 x 64 that can't be packed at all has 22,000
const isPng = text => typeof text === 'string' && text.length <= MAX_SKIN && text.length % 4 === 0 && /^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(text);
function checkSource(source) {
  if (!isObject(source) || !SOURCE.every(key => Object.hasOwn(source, key))) return null;
  const { plan, by, skin, arms } = source, eyes = checkEyes(source.eyes);
  if (plan !== 'player' || !Number.isSafeInteger(by) || by < 1 || !isPng(skin) || !eyes || !['auto', 'wide', 'slim'].includes(arms)) return null;
  return { plan, by, skin, eyes, arms };
}
// Where its eyes are, as readSkin (maker/skin/read.js) takes it.
function checkEyes(eyes) {
  if (eyes === 'auto' || eyes === 'none') return eyes;
  if (!hasOnly(eyes, ['c', 'r', 'w', 'h'])) return null;
  const { c, r, w, h } = eyes;
  return [c, r, w, h].every(Number.isInteger) && c >= 0 && r >= 0 && w >= 1 && w <= 3 && h >= 1 && h <= 4 && c + w <= 4 && r + h <= 8 ? { c, r, w, h } : null;
}

// ---------- what may be in a design ----------

// What the import gives a palette: at most 48 colors, and letters in the order of the alphabet from
// "\u00C0" on, a new one for each part of it, kind of pixel and color. Its parts are the head, the top (body
// and arms) and the legs, and no letter is on two of them: a person can color each on its own (paint.js). So a
// color can have one on the head, and on the top and the legs one for bare skin and one for clothes; each pixel
// of an eye has its own (two eyes of at most 3 x 4 in front, two columns of 4 on each side), and two are for
// shut eyes.
const MOST_COLORS = 48, MOST_EYES = 2 * 3 * 4 + 2 * 2 * 4, MOST_LETTERS = 5 * MOST_COLORS + MOST_EYES + 2;
const LETTERS = new Set(Array.from({ length: MOST_LETTERS + 2 }, (_, i) => String.fromCharCode(0xC0 + i)).filter(ch => ch !== '\u00D7' && ch !== '\u00F7'));   // (not the signs for times and divided by)

// The head is the first rows of a drawing. Around it something can stand out behind the drawing, at these
// places: [column, row, width, height].
const HEAD = 8, AROUND = [[0, -1, 8, 1], [-1, 0, 1, 8], [8, 0, 1, 8]];

// A design as it may run, or null. The given one is a player skin's: its id, its name and its body, with
// nothing its plan adds. Every field is compared with what the import can write; one that's missing, one
// that's too much and one with another value all refuse it. What comes back is a new object.
export function checkPlayer(design) {
  if (!hasOnly(design, ['id', 'name', 'plan', 'body'], ['group'])) return null;
  const { id, name, group = GROUP, plan } = design;   // (the import gives no group: all of them are in this one)
  if (!isMadeId(id) || !name || cleanName(name) !== name || group !== GROUP || plan !== 'player') return null;
  try { return { id, name, group, plan, body: checkBody(design.body, PLANS.player.body) }; } catch { return null; }
}

// The same for one that was drawn: { design, left }, or null. The check of designs (cleanDesign) leaves out
// what it doesn't know or can't be right, and puts some in order (a name that's too long, a description with
// line breaks, a list of moves); left says that anything came out of it another way than it's in the file.
function checkDrawn({ id, group = GROUP, ...design }) {
  if (!isMadeId(id) || group !== GROUP) return null;
  try {
    const { design: { name, ...checked }, notes } = cleanDesign(design, { made: true });
    return { design: { id, name, group, ...checked }, left: notes.length > 0 || !same({ name, ...checked }, design) };
  } catch { return null; }
}

// body: the design's; plan: the measures it has to have. Throws at the first thing that isn't right.
function checkBody(body, plan) {
  const need = ok => { if (!ok) throw new Error('Not a body the import makes'); };
  const { size: [W, H], arms: ARMS, legs: LEGS, side: SIDE, sized: SIZES } = plan, ARM = [ARMS.width, ARMS.length], LEG = [LEGS.width, LEGS.length];
  need(hasOnly(body, ['kind', 'art', 'palette', 'main', 'eyes', 'arms', 'legs', 'side', 'gap', 'sized'], ['behind', 'paint', 'keep']));
  need(body.kind === 'art' && body.gap === 0.01);

  // Its colors, and which letters its drawings use, each on which part: in the end that has to be all of them.
  need(isObject(body.palette));
  const letters = Object.keys(body.palette), palette = {}, partOf = new Map();
  for (const ch of letters) {
    const hex = body.palette[ch];
    need(LETTERS.has(ch) && typeof hex === 'string' && /^#[0-9A-F]{6}$/.test(hex));   // (the key first: writing "__proto__" would change the new object)
    palette[ch] = hex;
  }
  const colors = new Set(Object.values(palette));
  need(colors.size <= MOST_COLORS);
  const color = hex => { need(colors.has(hex)); return hex; };
  const known = ch => { need(typeof ch === 'string' && Object.hasOwn(palette, ch)); return ch; };
  const drawn = (ch, part) => { if (!partOf.has(known(ch))) partOf.set(ch, part); need(partOf.get(ch) === part); return ch; };
  const ofHead = ch => drawn(ch, 'head');
  const each = list => { need(Array.isArray(list) && new Set(list).size === list.length); return Array.from(list, known); };
  const swaps = (map, letter) => { need(isObject(map)); return Object.fromEntries(Object.keys(map).map(ch => [letter(ch), letter(map[ch])])); };
  const measures = (part, of) => { need(Object.keys(of).every(key => same(part[key], of[key]))); return structuredClone(of); };

  // A drawing: h rows of w letters. part(r): which part a row of it is, 'head', 'top' or 'legs'. empty(c, r): there
  // it has to have nothing ("."), everywhere else a letter.
  const drawing = (rows, [w, h], part, empty = () => false) => {
    need(Array.isArray(rows) && rows.length === h);
    return Array.from(rows, (row, r) => {
      need(typeof row === 'string' && row.length === w);
      for (let c = 0; c < w; c++) { if (empty(c, r)) need(row[c] === '.'); else drawn(row[c], part(r)); }
      return row;
    });
  };
  const ofTop = () => 'top', ofLegs = () => 'legs', whole = r => (r < HEAD ? 'head' : 'top');
  // Side-on: the head is full, the body under it 4 wide, in the middle.
  const sideOn = rows => drawing(rows, [W, H], whole, (c, r) => r >= HEAD && (c < 2 || c >= W - 2));
  // What stands out around the head: each place at most once, in their order, with something drawn there.
  const around = list => {
    let last = -1;
    need(Array.isArray(list) && list.length > 0);
    return Array.from(list, entry => {
      need(Array.isArray(entry) && entry.length === 3);
      const at = AROUND.findIndex(([c, r]) => c === entry[0] && r === entry[1]);
      need(at > last);
      last = at;
      const [c, r, w, h] = AROUND[at], rows = drawing(entry[2], [w, h], () => 'head', (x, y) => entry[2][y][x] === '.');
      need(rows.some(row => /[^.]/.test(row)));
      return [c, r, rows];
    });
  };
  const behind = part => (Object.hasOwn(part, 'behind') ? { behind: around(part.behind) } : {});

  const armsOf = arms => {
    need(hasOnly(arms, [...Object.keys(ARMS), 'sleeve', 'color', 'hand', 'art', 'artR', 'sideArt']));
    need(Number.isInteger(arms.sleeve) && arms.sleeve >= 1 && arms.sleeve < ARMS.length);
    return { ...measures(arms, ARMS), sleeve: arms.sleeve, color: color(arms.color), hand: color(arms.hand),
      art: drawing(arms.art, ARM, ofTop), artR: drawing(arms.artR, ARM, ofTop), sideArt: drawing(arms.sideArt, ARM, ofTop) };
  };
  const legsOf = legs => {
    need(hasOnly(legs, [...Object.keys(LEGS), 'color', 'foot', 'art', 'sideArt']));
    need(Array.isArray(legs.art) && legs.art.length === LEGS.cols.length);
    return { ...measures(legs, LEGS), color: color(legs.color), foot: color(legs.foot),
      art: Array.from(legs.art, rows => drawing(rows, LEG, ofLegs)), sideArt: drawing(legs.sideArt, LEG, ofLegs) };
  };
  const leftOf = left => {
    need(hasOnly(left, ['art', 'arm', 'leg'], ['behind']));
    return { art: sideOn(left.art), ...behind(left), arm: drawing(left.arm, ARM, ofTop), leg: drawing(left.leg, LEG, ofLegs) };
  };
  const sideOf = side => {
    need(hasOnly(side, [...Object.keys(SIDE), 'art', 'eyes'], ['behind', 'left']));
    // (Where sunglasses go side-on: always a column in from the front of the face, as high as from the front.)
    const at = [[6, eyes.at[0][1]]];
    need(same(side.eyes, at));
    return { art: sideOn(side.art), eyes: at, ...measures(side, SIDE), ...behind(side), ...(Object.hasOwn(side, 'left') && { left: leftOf(side.left) }) };
  };
  // Its painted eyes: where sunglasses go (the right one mirrors the left one), and what their letters
  // become while they're shut or look to a side. One without eyes to find has neither.
  const eyesOf = eyes => {
    need(hasOnly(eyes, ['style', 'at'], ['closed', 'gaze']) && eyes.style === 'none' && Array.isArray(eyes.at) && Array.isArray(eyes.at[0]));
    const [c, r] = eyes.at[0], at = [[c, r], [W - 1 - c, r]];
    need(Number.isInteger(c) && c >= 0 && c < W / 2 && Number.isInteger(r) && r >= 0 && r < HEAD && same(eyes.at, at));
    if (!Object.hasOwn(eyes, 'closed')) { need(!Object.hasOwn(eyes, 'gaze')); return { style: 'none', at }; }
    const closed = swaps(eyes.closed, ofHead), eye = ch => { need(typeof ch === 'string' && Object.hasOwn(closed, ch)); return ch; };
    need(Object.keys(closed).length >= 2 && Object.keys(closed).length <= MOST_EYES);
    if (!Object.hasOwn(eyes, 'gaze')) return { style: 'none', at, closed };
    need(hasOnly(eyes.gaze, ['left', 'right']));
    return { style: 'none', at, closed, gaze: { left: swaps(eyes.gaze.left, eye), right: swaps(eyes.gaze.right, eye) } };
  };
  // What the shared skins paint (clothes, arms and legs), or leave on one that is one color all over.
  const painted = () => {
    const paint = Object.hasOwn(body, 'paint'), keep = Object.hasOwn(body, 'keep');
    need(!(paint && keep));
    if (keep) return { keep: each(body.keep) };
    if (!paint) return {};
    need(Array.isArray(body.paint) && same(body.paint.slice(-2), ['arms', 'legs']));
    return { paint: [...each(body.paint.slice(0, -2)), 'arms', 'legs'] };
  };
  // The front in other sizes: landing and lying always, stretched only for eyes the engine would spoil. Each is the
  // front's own rows in their order: smaller, one row of the head is left out and up to one of the body, larger, one of
  // the head is doubled (so the body never reaches into the face). And one and the same column is left out or doubled.
  const sizes = sized => {
    const isFrom = (rows, own) => (rows.length === own.length ? same(rows, own)
      : own.some((_, r) => same(rows, own.flatMap((row, i) => (i !== r ? [row] : rows.length > own.length ? [row, row] : [])))));
    const isResized = (rows, w) => {
      const head = ARMS.row + (w > W ? -1 : 1);
      return Array.from({ length: W }, (_, c) => body.art.map(row => row.slice(0, c) + (w > W ? row[c] + row[c] : '') + row.slice(c + 1)))
        .some(front => isFrom(rows.slice(0, head), front.slice(0, ARMS.row)) && isFrom(rows.slice(head), front.slice(ARMS.row)));
    };
    need(hasOnly(sized, SIZES.slice(0, 2), SIZES.slice(2)));
    return Object.fromEntries(Object.keys(sized).map(size => {
      const [w, h] = size.split('x').map(Number), { art } = sized[size];
      need(hasOnly(sized[size], ['art']) && Array.isArray(art) && art.length === h && isResized(Array.from(art), w));
      return [size, { art: Array.from(art) }];
    }));
  };

  const eyes = eyesOf(body.eyes);
  const checked = { kind: 'art', art: drawing(body.art, [W, H], whole), palette, main: known(body.main), eyes, arms: armsOf(body.arms), legs: legsOf(body.legs),
    side: sideOf(body.side), ...behind(body), gap: body.gap, ...painted(), sized: sizes(body.sized) };
  need(partOf.size === letters.length);
  return checked;
}

// ---------- its id ----------
// (A draft has the id of its companion, or the one its companion is going to have.)

const CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
export const isMadeId = id => typeof id === 'string' && /^my-[a-z0-9]{12}$/.test(id);

// A new id: "my-" and 12 of a-z and 0-9, by chance.
export function newMadeId() {
  let id = 'my-';
  while (id.length < 15) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) if (byte < 252 && id.length < 15) id += CHARS[byte % 36];   // (252 = 7 x 36: each letter as likely)
  }
  return id;
}

// ---------- its name ----------

const NAME = 24;            // characters, as a person counts them
const NAME_UNITS = 384;     // and no more than this in all: one "character" can be a chain of any length

// What a name can't have: control and direction characters and others that don't show. Kept are the
// invisible ones that belong to what they stand in: the joiner in an emoji made of several, the joiners
// of Arabic and Indic scripts, and the letters in the flags of England, Scotland and Wales.
const UNSEEN = /(\u{1F3F4}[\u{E0030}-\u{E0039}\u{E0061}-\u{E007A}]{1,6}\u{E007F}|[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F]\u200D(?=\p{Extended_Pictographic})|[\p{M}\p{Script=Arabic}][\u200C\u200D](?=\p{L}))|[\p{Cc}\p{Cf}\p{Cs}]/gu;
const SHOWS = /[^\p{M}\p{Z}\u115F\u1160\u3164\uFFA0\u2800]/u;    // (without one of these it looks empty)

// The characters of a text as a person counts them: an emoji of several parts is one, a letter with
// its accents too.
const segmenter = globalThis.Intl?.Segmenter ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null;
const CHARACTER = /\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\p{M}\p{Emoji_Modifier}\u{E0020}-\u{E007F}]*(?:\u200D\p{Extended_Pictographic}[\p{M}\p{Emoji_Modifier}]*)*|\P{M}[\p{M}\u200C\u200D]*|\p{M}+/gu;
const characters = text => (segmenter ? Array.from(segmenter.segment(text), s => s.segment) : text.match(CHARACTER) || []);

// A name as it can be kept, or "" when nothing is left of it. Cleaning a clean name changes nothing.
export function cleanName(text) {
  let name = typeof text === 'string' ? text.slice(0, 4 * NAME_UNITS) : '', before;
  do {
    before = name;
    name = name.replace(/[\p{Z}\t-\r]+/gu, ' ').replace(UNSEEN, '$1').trim();
    let kept = '';
    for (const ch of characters(name).slice(0, NAME)) { if (kept.length + ch.length > NAME_UNITS) break; kept += ch; }
    name = kept.trim();
  } while (name !== before);   // (what is left can have come together anew; it only gets shorter)
  return SHOWS.test(name) ? name : '';
}

// ---------- a draft ----------
//
//   { "format": "companion-draft", "version": 1, "name": text or null, "was": text or null, "source": { ... } }
//
// A drawing somebody still works on (made-source.js), kept apart from its companion: it has no design, and it can be
// anything between an empty grid and a finished one. name null: it's called what its companion is called. was: the
// mark (markOf) of the companion's source when the work on it began, null for a companion that is still to come.
const DRAFT = 'companion-draft', DRAFT_VERSION = 1;

// How long a draft's text may be, in bytes as in the app (src-tauri/src/kept.rs), not in letters. (How many there may
// be: MOST_MADE. LIMITS above isn't about drafts.)
export const MAX_FILE = 256 * 1024;
export const isTooLong = text => text.length > MAX_FILE || (text.length > MAX_FILE / 3 && bytesIn(text) > MAX_FILE);

// The same drafts always give the same text. Nothing is checked here: a source that cleanSource gave comes back whole.
export function writeDraft({ name = null, was = null, source }) {
  return JSON.stringify({ format: DRAFT, version: DRAFT_VERSION, name, was, source: inOrder(source) });
}

// text: the file's. Never throws. Returns { problem: 'damaged' } for what isn't a draft's file at all, else
// { name, was, source }. With locked: true it says more than this version knows (a newer version wrote it, or
// something in it would be lost by writing it again): source is then what can still be shown of it, or null, and
// nothing may write over the file or take it away.
export function readDraft(text) {
  if (typeof text !== 'string') return { problem: 'damaged' };
  const closed = { name: null, was: null, source: null, locked: true };
  if (isTooLong(text)) return closed;
  let file;
  try { file = JSON.parse(text); } catch { return { problem: 'damaged' }; }
  if (!isObject(file) || file.format !== DRAFT) return { problem: 'damaged' };
  if (file.version !== DRAFT_VERSION) return Number.isInteger(file.version) && file.version > DRAFT_VERSION ? closed : { problem: 'damaged' };
  if (!isObject(file.source)) return { problem: 'damaged' };
  const { name = null, was = null } = file, source = cleanSource(file.source);
  const whole = hasOnly(file, ['format', 'version', 'source'], ['name', 'was']) && same(source, file.source)
    && (name === null || (name !== '' && cleanName(name) === name)) && (was === null || isMark(was));
  return whole ? { name, was, source } : { ...closed, name: cleanName(name) || null, source };
}

// A short mark of a source: the same one for the same source, in whatever order its fields come, today and after a
// restart. (cyrb53: 53 bits. It tells changes apart, it isn't for anything secret.)
export function markOf(source) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const byte of new TextEncoder().encode(JSON.stringify(inOrder(source)))) {
    a = Math.imul(a ^ byte, 2654435761);
    b = Math.imul(b ^ byte, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const isMark = text => typeof text === 'string' && /^[a-z0-9]{1,16}$/.test(text);
