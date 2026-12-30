// The files of what a person made: a companion of their own, a skin or an animation for one of the repo's, a hat, and at the
// end that of a draft, a drawing somebody still works on. The only place that knows what their texts have in common
// (readKept) and what may be in a companion's. Pure: nothing from Node or the browser. Beside it: own-file.js, what may
// be in a skin, an animation and a hat; scene-file.js, what may be in an object and in an animation with things in it; made-name.js,
// their ids and names.
//
//   { "format": "companion", "version": 1, "design": { ... }, "built": "…", "source": { ... } }
//
// There are two kinds. One made from a player skin has "plan": "player" in its design; one that was drawn
// has no plan.
//
// `design` is what runs, without what its plan adds: applyPlan (plans.js) comes after the check here,
// never before. `source` is what it was made from, to change it later: a skin (maker/skin/index.js) or a
// drawing (made-source.js), its "plan" says which. A design runs without one.
//
// `built` is a short mark of the design as the build step gave it (markBuilt). As long as the design still has it, nobody
// changed that by hand, and it may be built anew from its source, whatever version built it. It's optional: files from
// before don't have it.
//
// The file lies where anything on the computer can change it, so nothing in it is believed: what comes
// out is new, built field by field, for a skin from what its import can write (maker/plans/player.js) and
// the paint somebody put over it (ink.js), for a drawing from what the engine can draw (design-check.js).

import { PAINT_LETTERS, cleanDesign, cleanInk } from './design-check.js';
import { cleanName, EVERYONE, inOrder, isMadeId, isMark, MAX_DEPTH, wordOf } from './made-name.js';
import { cleanSource, MOST, picksOf as drawingPicks, same } from './made-source.js';
import { LIMBS, followsOf as linksOf, namesOf, cleanAnimation, cleanOwnSkin, cleanPlay, blockParts, colorParts, hatOf, hatParts, isForSome, isPaint, isSolid, skinParts, solidsOf } from './own-file.js';
import { PLANS } from './plans.js';
import { objectParts, sceneParts, withNames } from './scene-file.js';
import { PICKED, SWITCHED } from './play-moments.js';

export { cleanName, EVERYONE, inOrder, isMadeId, newMadeId, numbered, wordOf } from './made-name.js';

// How many companions of their own a person can add, and how many drafts there may be.
export const MOST_MADE = 50;
// The one table of the kinds of files a person can make, by what they say they are (`format`). Whatever does something with every kind goes
// by it; what the menu says of each is beside it, in ui/made-words.js.
//   version    the newest version of it known here
//   onScreen   whether one can be on screen. The desktop app knows these two as well (KINDS in src-tauri/src/made.rs;
//              desktop/tests/kinds.test.mjs compares them) and leaves files of any other kind alone
//   thing      the key of what it is about: its id and its name stand in there, and nowhere else (THING)
//   most       how many of them a person can have
//   list       the name of the list they are in (`of` in runtime/made.js): that of the companion they are for. A companion itself is in none
//   immutable  only made or deleted, with no draft. Optional sameAs gives the identity of a plain one across files.
//   isShared   there is one list, everybody's, whomever each of them is for (listOf)
//   read(file, source)      its parts and `left`, or null when it can't be used (readKept)
//   work(parts), workIn(source), bare(source)      for its drafts: what one has for a source, that source read again (null: it can't be used),
//              and what it says without the id and the name. A drawing's are no thing's: made-source.js. Without `work` a kind has no drafts
//   draftVersion  the version of its drafts' files, where that isn't 1: a version of the app that doesn't know the kind takes them for newer ones
//   isApart    each is a file of its own, also for a companion somebody made: when that one is deleted it stays, and so does what is unfinished of it
export const KINDS = {
  companion: { version: 1, onScreen: true, thing: 'design', most: MOST_MADE, read: companionIn },
  'companion-skin': { version: 1, onScreen: false, thing: 'skin', most: 100, list: 'skins', read: skinParts,
    work: skinWork, workIn: skinSource, bare: ({ skin: { id, name, ...its } }) => its },
  'companion-animation': { version: 1, onScreen: false, thing: 'play', most: 50, list: 'animations', read: cleanAnimation,
    work: animationWork, workIn: animationSource, bare: ({ colors, follows, on, play: { id, name, ...its } }) => ({ colors, follows, on, play: its }) },
  // (Whom it's for is something of the hat itself: another one is another hat. Over whose head it was drawn is none of it.)
  'companion-hat': { version: 1, onScreen: false, thing: 'hat', most: 100, list: 'hats', isShared: true, read: hatParts,
    work: hatWork, workIn: hatSource, bare: ({ for: whose, hat: { colors, rows } }) => ({ for: whose, colors, rows }) },
  'companion-color': { version: 1, onScreen: false, thing: 'color', most: 50, list: 'colors', isShared: true, read: colorParts,
    immutable: true, sameAs: file => !file.locked && file.color.colors[0].toUpperCase() },
  'companion-block': { version: 1, onScreen: false, thing: 'block', most: 50, list: 'blocks', isShared: true, read: blockParts, immutable: true },
  // (Read whole or not at all, so one of them is never locked: scene-file.js. What the app does with them so far: scene-gate.js.)
  'companion-object': { version: 1, onScreen: false, thing: 'object', most: 100, list: 'objects', isShared: true, isApart: true, read: file => objectParts(file),
    draftVersion: 3, work: objectWork, workIn: objectSource, bare: ({ object: { id, name, ...its } }) => its },
  // (Whether it's switched off is no part of what somebody made: `off` is none of this, either.)
  'companion-scene': { version: 1, onScreen: false, thing: 'scene', most: 50, list: 'scenes', isApart: true, read: file => sceneParts(file),
    draftVersion: 3, work: sceneWork, workIn: sceneSource, bare: ({ scene: { id, name, off, ...its } }) => its },
};
// Whose list something of this kind is in: the companion's it's for, or everybody's. null when it says none.
export const listOf = (kind, whose) => (KINDS[kind]?.isShared ? EVERYONE : whose ?? null);
export const THING = Object.fromEntries(Object.entries(KINDS).map(([kind, { thing }]) => [kind, thing]));
// How long a file may be, how many there may be, and how long all of them together: in bytes of UTF-8 (bytesIn). (The number is far
// above what all kinds can have together, `most`: a version from before a new kind counts its files, too, and must not leave out others.)
export const LIMITS = { file: 256 * 1024, count: 2000, together: 16 * 1024 * 1024 };
export const bytesIn = text => new TextEncoder().encode(text).length;
const isLonger = text => text.length > LIMITS.file || bytesIn(text) > LIMITS.file;

const FORMAT = 'companion', VERSION = KINDS[FORMAT].version;
const GROUP = 'Yours';                  // where the menu lists every made companion
// The newest import this version knows ("by" in a source): SKIN_BY in maker/skin/index.js.
const SOURCE_BY = 1;

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
// It has all of the needed fields and none but these and the optional ones.
const hasOnly = (value, needed, optional = []) => isObject(value) && needed.every(key => Object.hasOwn(value, key))
  && Object.keys(value).every(key => needed.includes(key) || optional.includes(key));

// ---------- writing ----------

// The file's text. The design's part of it depends on the design alone. Without a source there is none
// in the file. Nothing is checked here: read the text back (readMade) before it's kept.
// built: true when the design is what the build step gave of this source. For one that was kept, what readMade said of it.
export function writeMade({ design, source = null, built }) {
  const ordered = inOrder({ ...design, group: GROUP }), from = source && inOrder(source);
  if (!ordered || (source && !from)) return '';
  try {
    const mark = built === true ? markBuilt(ordered, from) : built;
    return JSON.stringify({ format: FORMAT, version: VERSION, design: ordered, ...(mark && { built: mark }), ...(from && { source: from }) });
  } catch { return ''; }
}
// The mark of a design as it's in the file, always as long (maker/room.js counts bytes). Its id, its name and the names of its skins
// say nothing about who made the rest, and a skin that its source doesn't have was never built.
function markBuilt({ id, name, group, skins, ...design }, source) {
  if (source?.skins != null && !Array.isArray(source.skins)) return null;
  const had = new Set((source?.skins ?? []).map(one => one?.id)), its = Object.entries(skins ?? {}).filter(([key]) => had.has(key));
  return markOf({ ...design, skins: Object.fromEntries(its.map(([key, skin]) => [key, isObject(skin) ? { ...skin, label: null } : skin])) })?.padStart(11, '0');
}

// ---------- reading ----------

// Whether this is a version: a whole number from 1 on. One too high to count with (1e400) is one too.
const wholeFromOne = version => typeof version === 'number' && version >= 1 && (Number.isInteger(version) || version === Infinity);

// Count the containers in the text, including fields hidden by a later key.
// Check the version first, as in kept.rs. Quoted brackets are ordinary letters.
export function isTooDeep(text) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      while (++i < text.length && text[i] !== '"') if (text[i] === '\\') i++;
    } else if (ch === '{' || ch === '[') {
      if (++depth > MAX_DEPTH) return true;
    } else if (ch === '}' || ch === ']') depth--;
  }
  return false;
}

// The object in a text, or null for damage to the format, version, nesting or top-level keys.
const laterSource = file => typeof file.source?.by === 'number' && file.source.by > SOURCE_BY;
const fileIn = text => checkedIn(text)?.file;
// Only the multi-kind store checks for repeated keys at the top level.
// The companion reader uses the last value, just like JSON.parse.
function checkedIn(text, distinct = true) {
  let file;
  try { file = JSON.parse(text); } catch { return null; }
  if (!isObject(file) || typeof file.format !== 'string' || !/^[a-z-]{1,32}$/.test(file.format) || !wholeFromOne(file.version)) return null;
  const known = Object.hasOwn(KINDS, file.format) && file.version <= KINDS[file.format].version;
  if (distinct) {
    const keys = membersOf(text).map(({ key }) => key);
    if (new Set(keys).size !== keys.length) return null;
  }
  if (known && isTooDeep(text)) return laterSource(file) ? { file, newer: true } : null;
  return { file, newer: !known };
}

// The members of an object in a text that JSON.parse has read, in their order: [{ key, from, to }], the value being
// text.slice(from, to) with the spaces around it. at: where in the text the object begins.
function membersOf(text, at = text.indexOf('{')) {
  const members = [];
  for (let i = at, depth = 0, key = null, from = 0; ; i++) {
    const ch = text[i];
    if (ch === '"') {
      const start = i++;
      while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
      if (depth === 1 && key === null) key = JSON.parse(text.slice(start, i + 1));
    } else if (ch === ':') {
      if (depth === 1) from = i + 1;
    } else if (ch === '{' || ch === '[') depth++;
    else if (ch === ',' || ch === '}' || ch === ']') {
      if (depth === 1 && key !== null) { members.push({ key, from, to: i }); key = null; }
      if (ch !== ',' && --depth === 0) return members;
    }
  }
}

// The kind of file a text says it is, known here or not, or null when it says none: a damaged one, or one too long to be read.
export const kindOf = text => (typeof text === 'string' && !isLonger(text) ? fileIn(text)?.format ?? null : null);
// Only a label for a problem row. No part of this file becomes a design.
export const problemName = text => problemLabel(text)?.name ?? null;
export function problemLabel(text) {
  if (typeof text !== 'string' || isTooLong(text)) return null;
  try {
    const file = JSON.parse(text), field = typeof file?.format === 'string' && Object.hasOwn(THING, file.format) ? THING[file.format] : null;
    const animation = file?.format === DRAFT && file.source?.plan === 'animation' && file.source;
    const scene = file?.format === DRAFT && file.source?.plan === 'scene' && file.source, whose = isMadeId(animation?.for) ? animation.for : isForSome(scene?.for) && scene.for !== EVERYONE ? scene.for : null;
    const name = (field && cleanName(file[field]?.name)) || cleanName(file?.name) || cleanName(animation?.play?.name) || cleanName(animation?.named) || null;
    return { name, ...(whose && { companion: whose }) };
  } catch { return null; }
}
// Whom a skin, an animation or a hat is for, and what it's called, as far as a file says so that can't be read: { for, name }, each null when it doesn't.
export function saidIn(text) {
  const file = typeof text === 'string' && !isLonger(text) ? fileIn(text) : null, name = file?.[THING[file.format]]?.name;
  return { for: typeof file?.for === 'string' ? file.for : null, name: (typeof name === 'string' && cleanName(name)) || null };
}
// (One that says nothing of the kind counts as a companion that is damaged.)
export const isOtherKind = text => (kindOf(text) ?? FORMAT) !== FORMAT;

// A file of any kind, from the host or from somebody else. text: the file's. Never throws, whatever it holds. Returns
// what it holds, with its kind, or { problem }:
//   { kind: "companion", design, source, locked }
//   { kind: "companion-skin", for, skin, locked }
//   { kind: "companion-animation", for, colors, follows, on, play, locked }
//   { kind: "companion-color", for, color, locked }
//   { kind: "companion-block", for, block, locked }
//   { kind: "companion-hat", for, hat, locked }
//   { kind: "companion-object", for, object, locked }
//   { kind: "companion-scene", for, scene, locked }
//   "too-big"  it's longer than a file may be, and wasn't read
//   "damaged"  it isn't such a file at all (fileIn)
//   "newer"    a later version of the app wrote it, or it's of a kind that isn't known here
//   "refused"  it's whole, but what it's about is missing or can't be used, or isn't the one it should be
// Options:
//   id      the id the file is kept under: what it's about has to have it. Without one, the id in the text counts
//   source  true: also give a companion's source, else it's null, and what the file says of its build (readMade)
// locked: true when it has something that would be lost by writing it again: from a newer version, unknown, or not
// usable. It can be used, but nothing may write over its file.
export function readKept(text, options) {
  try { return readAny(text, options); } catch { return { problem: 'refused' }; }
}
function readAny(text, { id, source = false } = {}) {
  if (typeof text !== 'string') return { problem: 'damaged' };
  if (isLonger(text)) return { problem: 'too-big' };
  const { file, newer } = checkedIn(text) ?? {};
  if (!file) return { problem: 'damaged' };
  if (newer) return { problem: 'newer' };
  const { format: kind } = file;
  const read = KINDS[kind].read(file, source);
  if (!read || (id !== undefined && read[THING[kind]].id !== id)) return { problem: 'refused' };
  const { left, ...parts } = read;
  return { kind, ...parts, locked: left };
}

// The same file under another id, for a text readKept has read: only the id in its one place is another, and all else
// stays to the letter, also what isn't known here.
export function withId(text, id) {
  const thing = membersOf(text).find(({ key }) => key === THING[fileIn(text).format]);
  const { from, to } = membersOf(text, text.indexOf('{', thing.from)).findLast(({ key }) => key === 'id');   // (of one that is there twice the last counts)
  return text.slice(0, from) + text.slice(from, to).replace(/".*"/, () => JSON.stringify(id)) + text.slice(to);
}

// ---------- a deleted skin of a companion somebody made ----------
//
//   { "format": "companion-skin", "version": 1, "for": id of that companion, "skin": SKIN, "after": [ids], "colors": { letter: "#rrggbb" } }
//
// Its skins have no files, they lie in its source. One that is deleted gets this one, which is deleted at once, so that it's among
// what can be brought back (maker/skins-in-drawing.js). It has an id of its own, not the skin's. after: the skins that stood before it.
// colors: {}. Older versions wrote the companion's there, and read no such file without it. Nobody wears such a file, and readKept refuses it: "for" is none of ours.
export const writeTaken = ({ for: whose, skin, after, colors }) => JSON.stringify({ format: 'companion-skin', version: 1, for: whose, skin: inOrder(skin), after, colors: inOrder(colors) });
// Whether a text says that it's one, whatever else is in it.
function takenIn(text) {
  const file = typeof text === 'string' && !isLonger(text) ? fileIn(text) : null;
  return file?.format === 'companion-skin' && isMadeId(file.for) && Array.isArray(file.after) ? file : null;
}
export const isTaken = text => !!takenIn(text);
// { for, skin, after, colors }, or null when it isn't one that can come back whole.
export function readTaken(text) {
  const file = takenIn(text);
  if (!hasOnly(file, ['format', 'version', 'for', 'skin', 'after', 'colors']) || file.version !== 1) return null;
  const { for: whose, skin, after, colors } = file, read = cleanOwnSkin(skin, { inFile: false });
  if (!read || read.left || after.length >= MOST.skins || !after.every(isMadeId) || new Set(after).size !== after.length || after.includes(skin.id)) return null;
  if (!isObject(colors) || !Object.entries(colors).every(([ch, color]) => isPaint(ch) && isSolid(color))) return null;
  return { for: whose, skin: read.skin, after, colors };
}

// Only a companion's file, for whoever has nothing to do with the other kinds, or knows that it is one.
// text: the file's. Never throws, whatever it holds. Returns { design, source } or { problem }:
//   "damaged"  it isn't the file of a made companion
//   "newer"    a later version of the app wrote it
//   "refused"  its design isn't one that can be made, or not the one it should be
// Options:
//   id      the id the file is kept under: the design has to have it
//   source  true: also give the source. It's null when there is none, or none this version can use. And `built`, if the file has
//           it: true when the design is as it was built, else the mark that it doesn't have any more (somebody changed it)
// `locked: true` beside a design: the file has something that would be lost by writing it again, from a
// newer version or not readable. The companion runs, but nothing may write over its file. (A skin's design
// with something unknown is refused, a drawn one runs without it.)
export function readMade(text, options) {
  // (Refused, not damaged: nothing may write over a file that this version doesn't understand.)
  try { return read(text, options); } catch { return { problem: 'refused' }; }
}
function read(text, { id, source: wanted = false } = {}) {
  if (typeof text !== 'string' || isLonger(text)) return { problem: 'damaged' };
  const { file, newer } = checkedIn(text, false) ?? {};
  if (!file || file.format !== FORMAT) return { problem: 'damaged' };
  if (newer) return { problem: 'newer' };
  if (!isObject(file.design)) return { problem: 'damaged' };
  const got = companionIn(file, wanted);
  if (!got || (id !== undefined && got.design.id !== id)) return { problem: 'refused' };
  const { left, ...parts } = got;
  return { ...parts, ...(left && { locked: true }) };
}
// The parts of a companion's file, or null when its design is refused. left: writing it again would lose something.
function companionIn(file, wanted) {
  if (!isObject(file.design)) return null;
  const got = Object.hasOwn(file.design, 'plan') ? readSkin(file) : readDrawn(file);
  return got && { design: got.design, source: wanted ? got.source : null, ...(wanted && builtIn(file, got.source)), left: !got.whole || !hasOnly(file, ['format', 'version', 'design'], ['built', 'source']) };
}
// (Compared with the design as it's in the file: another version's check can add something to it. A mark that can't be one
// counts as none.)
function builtIn({ design, built }, source) {
  if (!isMark(built)) return null;
  try { return { built: built === markBuilt(design, source) || built }; }
  catch { return { built }; }
}

// Each gives { design, source, whole }, or null when the design is refused. whole: nothing of the two is lost.
function readSkin(file) {
  const design = checkPlayer(file.design), source = checkSource(file.source);
  return design && { design, source, whole: file.source == null || (!!source && source.by <= SOURCE_BY && same(source, file.source)) };
}
// A source from a later version ("by") is null here: nothing can be changed then, and the file stays as it is.
function readDrawn(file) {
  const drawn = checkDrawn(file.design), source = cleanSource(file.source);
  return drawn && { design: drawn.design, source, whole: !drawn.left && (file.source == null || same(source, file.source)) };
}

// What a player skin's companion was made from, as openSkin gave it: a new object with the fields known
// here, or null if one of them isn't there or can't be right. What a person added to it comes along as far as it's
// right (addedTo).
const SOURCE = ['plan', 'by', 'skin', 'eyes', 'arms'];
const MAX_SKIN = 32 * 1024;             // letters: a picture of 64 x 64 that can't be packed at all has 22,000
const isPng = text => typeof text === 'string' && text.length <= MAX_SKIN && text.length % 4 === 0 && /^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(text);
function checkSource(source) {
  if (!isObject(source) || !SOURCE.every(key => Object.hasOwn(source, key))) return null;
  const { plan, by, skin, arms } = source, eyes = checkEyes(source.eyes);
  if (plan !== 'player' || !Number.isSafeInteger(by) || by < 1 || !isPng(skin) || !eyes || !['auto', 'wide', 'slim'].includes(arms)) return null;
  return { plan, by, skin, eyes, arms, ...addedTo(source) };
}
// Where its eyes are, as readSkin (maker/skin/read.js) takes it.
function checkEyes(eyes) {
  if (eyes === 'auto' || eyes === 'none') return eyes;
  if (!hasOnly(eyes, ['c', 'r', 'w', 'h'], ['other'])) return null;
  const { other, ...left } = eyes, one = checkEye(left);
  if (!one || !Object.hasOwn(eyes, 'other')) return one;
  const right = hasOnly(other, ['c', 'r', 'w', 'h']) && checkEye({ ...other, c: 8 - other.c - other.w });
  return right ? { ...one, other: { c: other.c, r: right.r, w: right.w, h: right.h } } : null;
}
// (In the left half of the face.)
const checkEye = ({ c, r, w, h }) => ([c, r, w, h].every(Number.isInteger) && c >= 0 && r >= 0 && w >= 1 && w <= 3 && h >= 1 && h <= 4 && c + w <= 4 && r + h <= 8 ? { c, r, w, h } : null);

// What a person added to the picture, each only where it's there (build in maker/plans/player.js says what comes of
// the first three):
//   colors    { letter: "#rrggbb" }, for the paint and the pictures of the animations
//   follows   { letter of colors: { part, color } }, a color of the figure on that part that it goes along with
//   painted   { view: { part: rows } }, letters of colors over the pixels of that part (partsOf), "." for none
//   plays     own animations (own-file.js), and picks: { picked moment: id, switched moment: [ids] } (play-moments.js).
//             A pick can be of one that isn't there (yet).
// What can't be right in them is left out alone. (Whether an animation fits the figure isn't looked at: nothing plays it
// from here.) The import asks this too (maker/skin/index.js), so what it makes and keeps is what is read here.
const MOST_ADDED = { colors: 32, plays: 16, on: 12 }, MOST_INKS = 16, ON_FIGURE = ['head', 'body', 'arm', 'leg'];
export function addedTo(source) {
  const has = (key, isRight) => Object.hasOwn(source, key) && isRight(source[key]);
  const colors = has('colors', isObject) ? solidsOf(source.colors, isPaint, MOST_ADDED.colors) : null, letters = colors ?? {};
  return {
    ...(colors && { colors }),
    ...(has('follows', isObject) && { follows: followsOf(source.follows, letters) }),
    ...(has('painted', isObject) && { painted: paintedOf(source.painted, letters) }),
    ...(has('plays', Array.isArray) && { plays: playsOf(source.plays, letters) }),
    ...(has('picks', isObject) && { picks: picksOf(source.picks) }),
  };
}
function followsOf(json, letters) {
  const out = {};
  for (const ch of Object.keys(json)) {
    const { part, color } = isObject(json[ch]) ? json[ch] : {};
    if (Object.hasOwn(letters, ch) && ON_FIGURE.includes(part) && isSolid(color)) out[ch] = { part, color };
  }
  return out;
}
// How large each part of a skin is in the figure, [width, height], as readSkin (maker/skin/read.js) gives them.
function partsOf({ size: [W, H], arms, legs }) {
  const head = [W, HEAD], arm = [arms.width, arms.length], leg = [legs.width, legs.length], turned = { head, body: [W / 2, H - HEAD], arm, leg };
  return { front: { head, body: [W, H - HEAD], armL: arm, armR: arm, legL: leg, legR: leg }, right: turned, left: turned };
}
function paintedOf(json, letters) {
  const out = {}, used = new Set();
  for (const [view, parts] of Object.entries(partsOf(PLANS.player.body))) {
    if (!Object.hasOwn(json, view) || !isObject(json[view])) continue;
    out[view] = {};
    for (const [part, [w, h]] of Object.entries(parts)) {
      const rows = Object.hasOwn(json[view], part) ? json[view][part] : null;
      if (!Array.isArray(rows) || rows.length !== h || !Array.from(rows).every(row => typeof row === 'string' && row.length === w && [...row].every(ch => ch === '.' || Object.hasOwn(letters, ch)))) continue;
      out[view][part] = [...rows];
      for (const ch of rows.join('')) used.add(ch);
    }
  }
  // (Of more colors than a design can have, the first stay.)
  const kept = [...PAINT_LETTERS].filter(ch => used.has(ch)).slice(0, MOST_INKS);
  for (const parts of Object.values(out)) for (const part of Object.keys(parts)) parts[part] = parts[part].map(row => row.replace(/[^.]/g, ch => (kept.includes(ch) ? ch : '.')));
  return out;
}
function playsOf(json, letters) {
  const plays = [];
  for (const one of json) {
    const play = plays.length < MOST_ADDED.plays ? cleanPlay(one, letters)?.play : null;
    if (play && !plays.some(({ id }) => id === play.id)) plays.push(play);
  }
  return plays;
}
function picksOf(json) {
  const picks = {};
  for (const as of PICKED) if (Object.hasOwn(json, as) && isMadeId(json[as])) picks[as] = json[as];
  for (const as of SWITCHED) if (Object.hasOwn(json, as) && Array.isArray(json[as])) picks[as] = [...new Set(json[as])].filter(isMadeId).slice(0, MOST_ADDED.on);
  return picks;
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
// that's too much and one with another value all refuse it. The paint over the body ("ink") isn't the import's: it's
// taken out first and checked by itself, and refuses it too when anything in it is wrong. What comes back is a new object.
export function checkPlayer(design) {
  if (!hasOnly(design, ['id', 'name', 'plan', 'body'], ['group'])) return null;
  const { id, name, group = GROUP, plan } = design;   // (the import gives no group: all of them are in this one)
  if (!isMadeId(id) || !name || cleanName(name) !== name || group !== GROUP || plan !== 'player') return null;
  try {
    const { ink, ...bare } = design.body, body = checkBody(bare, PLANS.player.body);
    if (Object.hasOwn(design.body, 'ink')) body.ink = checkInk(ink, body);
    return { id, name, group, plan, body };
  } catch { return null; }
}
// ink: { "colors", "drawings", "follows" }, for a body that is checked already. Its grids are over drawings that are
// there, each as large as that, and painted only where something is drawn (cleanInk). "follows" says for a letter of its
// colors which one of the body's it goes along with. (That is none of the plan's own, which come later, and it doesn't
// count as drawn because of this.) Throws at the first thing that isn't right.
function checkInk(ink, body) {
  const need = ok => { if (!ok) throw new Error('Not paint for this body'); };
  need(hasOnly(ink, ['colors', 'drawings', 'follows']));
  const { colors, drawings, follows } = ink, clean = cleanInk({ colors, drawings }, body, () => false, MOST_INKS);
  need(clean && isObject(follows));
  for (const ch of Object.keys(follows)) need(Object.hasOwn(clean.colors, ch) && typeof follows[ch] === 'string' && Object.hasOwn(body.palette, follows[ch]));
  return { colors: clean.colors, drawings: clean.drawings, follows: { ...follows } };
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

// ---------- a draft ----------
//
//   { "format": "companion-draft", "version": 1, "name": text or null, "was": text or null, "source": { ... } }
//
// Something somebody still works on. Its source says what:
//   a drawing (made-source.js), kept apart from its companion: it has no design, and it can be anything between an empty
//     grid and a finished one. The draft has its companion's id
//   a skin, { "plan": "skin", "by": 1, "for": id of the companion, "id": of the skin, "skin": SKIN } (own-file.js), in
//     which the skin has that id too. The draft has an id of its own, which no companion and no skin has
//   an animation for one of ours, { "plan": "animation", "by": 1, "for", "id", "colors", "follows", "on", "play" }, the last four as in
//     its file (own-file.js), with that id in "play". The draft has an id of its own here too
//   a hat, { "plan": "hat", "by": 1, "for", "id", "hat": HAT } as in its file, but there needn't be anything on it yet (rows: []). Besides, how
//     the work on it stood, each only where it's known: "over": the companion over whose head it's drawn, "start": the hat it was begun with,
//     "mirror": true or false, whether both halves are colored at once. The draft has an id of its own. It belongs to no companion
// An animation with things in it and an object have a draft of version 3, which older versions of the app leave alone:
//   { "plan": "scene", "by": 1, "for", "id", "scene": SCENE } and { "plan": "object", "by": 1, "for": "everyone", "id", "object": OBJECT }, both as
//     in their files (scene-file.js) and with the same id in there (else the draft is damaged). But they needn't have a name, and there can be
//     pictures with nothing on them yet. What it's called stands beside the source, as for the others, and `off` is nothing a draft says. The
//     draft has an id of its own
// In a drawing's source there can be, besides, "enablePointer": true: with "Use it" the companion's switch for playing with the pointer goes on.
// And in any source, "withCompanion": true or "wentAlong": true, for the way to the deleted ones: it went there with its companion and that
// one's unfinished skins as one (maker/drafts-with-companion.js), or alone with what it's a draft of (maker/drafts.js).
// name null: it's called what the kept one is called. was: the mark of the kept one when the work on it began (markOf: of
// the companion's source, or of the skin or the animation without its id and name), null for one that is still to come.
const DRAFT = 'companion-draft', DRAFT_VERSION = 1;

// How long a draft's text may be, in bytes as in the app (src-tauri/src/kept.rs), not in letters. (How many there may
// be: MOST_MADE. LIMITS above isn't about drafts.)
export const MAX_FILE = 256 * 1024;
export const isTooLong = text => text.length > MAX_FILE || (text.length > MAX_FILE / 3 && bytesIn(text) > MAX_FILE);

// Version two protects a drawing's two marks and a separate animation's
// record of a press. Version one keeps its original meaning and bytes.
// The same drafts always give the same text. Nothing is checked here: a source that cleanSource gave comes back whole.
export function writeDraft({ name = null, was = null, body, acts, touched = false, source, withCompanion = false, wentAlong = false, enablePointer = false, fromPicture = false }) {
  if (withCompanion) source = { ...source, withCompanion: true };
  if (wentAlong) source = { ...source, wentAlong: true };
  if (enablePointer) source = { ...source, enablePointer: true };
  if (fromPicture) source = { ...source, fromPicture: true };
  if (body) return JSON.stringify({ format: DRAFT, version: 2, name, ...(was && { was }), body, acts, touched, source: inOrder(source) });
  const version = source?.plan === 'animation' && source.by === 2 ? 2 : kindFor(source?.plan)?.draftVersion ?? DRAFT_VERSION;
  return JSON.stringify({ format: DRAFT, version, name, was, source: inOrder(source) });
}

// text: the file's. Never throws. Returns { problem: 'damaged' } for what isn't a draft's file at all, else
// { name, was, source }, for a skin with kind: 'skin' (an animation: 'animation', a hat: 'hat', an object: 'object', an animation with things in
// it: 'scene'). A drawing can also have
// enablePointer or fromPicture set to true. With locked: true it says more than this version knows (a newer
// version wrote it, or something in it would be lost by writing it again): source is then what can still be shown of it,
// or null. A separate animation in an envelope the host accepts still has
// an owner. Its whole text can travel with that companion or be discarded.
export function readDraft(text) {
  try { return draftIn(text); } catch { return { problem: 'damaged' }; }
}
function draftIn(text) {
  if (typeof text !== 'string') return { problem: 'damaged' };
  const closed = { name: null, was: null, source: null, locked: true };
  if (isTooLong(text)) return closed;
  let file;
  try { file = JSON.parse(text); } catch { return { problem: 'damaged' }; }
  if (!isObject(file)) return { problem: 'damaged' };
  const separate = file.version === 2 && file.source?.plan === 'animation' && file.source.by === 2;
  const marked = file.version === 2 && file.source?.plan === 'free' && isMark(file.body) && isMark(file.acts) && typeof file.touched === 'boolean';
  // (Of version 3 are the drafts of these kinds only, and only of version 3 are they.)
  const planned = kindFor(file.source?.plan), apart = file.version === 3 && planned?.draftVersion === 3 && file.source.by === 1;
  if (file.version !== DRAFT_VERSION && (file.format !== DRAFT || (!marked && !separate && !apart))) {
    return wholeFromOne(file.version) && file.version > DRAFT_VERSION ? closed : { problem: 'damaged' };
  }
  if (file.format !== DRAFT || !isObject(file.source)) return { problem: 'damaged' };
  // (However deep one of version 3 goes, it's no damage: more than this version knows can be in there. It's locked below.)
  const isDeep = isTooDeep(text);
  if (!apart && isDeep) return !separate && laterSource(file) ? closed : { problem: 'damaged' };
  // Only for the trip to Recently deleted. It isn't part of what somebody colored.
  const withCompanion = file.source.withCompanion === true;
  if (withCompanion) delete file.source.withCompanion;
  const wentAlong = file.source.wentAlong === true;
  if (wentAlong) delete file.source.wentAlong;
  const { plan } = file.source, its = apart || !planned?.draftVersion ? planned : null, kind = its && { kind: plan };
  const enablePointer = !kind && file.source.enablePointer === true;
  if (enablePointer) delete file.source.enablePointer;
  // Only the unfinished drawing needs to remember how it began.
  const fromPicture = !kind && file.source.fromPicture === true;
  if (fromPicture) delete file.source.fromPicture;
  // (As the app says it: `examine_apart` in src-tauri/src/drafts.rs.)
  if (apart && !isDeep && hasOnly(file, [], ['format', 'version', 'source', 'name', 'was']) && [file.name, file.was].every(v => v == null || typeof v === 'string')
      && hasOnly(file.source, [], apartFields(file.source.plan)) && !hasOneId(file.source)) return { problem: 'damaged' };
  const { name = null, was = marked ? file.body : null } = file, source = separate ? drawingAnimation(file.source) : (its ? its.workIn : cleanSource)(file.source);
  const record = marked && { body: file.body, acts: file.acts, touched: file.touched };
  // (Those of version 3 are read whole or not at all, but for a name in them that is mended.)
  const whole = hasOnly(file, ['format', 'version', 'source'], marked ? ['name', 'was', 'body', 'acts', 'touched'] : ['name', 'was']) && (apart ? !!source : same(source, file.source))
    && (name === null || (name !== '' && cleanName(name) === name)) && ((!marked && was === null) || isMark(was));
  if (!whole) {
    const locked = { ...closed, ...kind, name: cleanName(name) || null, source };
    if (separate && isMadeId(file.source.for) && hasOnly(file, ['format', 'version', 'source'], ['name', 'was'])
        && [name, was].every(v => v === null || typeof v === 'string')) {
      locked.owner = { plan, for: file.source.for, id: isMadeId(file.source.id) ? file.source.id : null };
      if (withCompanion) locked.withCompanion = true;
    }
    return locked;
  }
  return { ...kind, ...record, name, was, source, ...(withCompanion && { withCompanion }), ...(wentAlong && { wentAlong }), ...(enablePointer && { enablePointer }), ...(fromPicture && { fromPicture }) };
}
// In a locked animation's envelope only source can be an object. Put
// the word first so taking it out leaves unknown values byte for byte.
export function markLockedDraft(text, on) {
  const next = on ? text.replace(/"source"\s*:\s*\{/, '$&"withCompanion":true,')
    : text.replace(/("source"\s*:\s*\{)"withCompanion":true,/, '$1');
  const file = readDraft(next);
  return file.owner && !!file.withCompanion === on ? next : null;
}

// The source of a skin's draft with everything known here that is right, or null when it can't be used.
const SKIN_WORK_BY = 1;
function skinSource({ by, for: whose, id, skin }) {
  if (by !== SKIN_WORK_BY || !isMadeId(id)) return null;
  // (Only one of ours has skins it can be started from: the others' lie in their own source.)
  const got = isMadeId(whose) ? cleanOwnSkin(skin, { inFile: false }) : skinParts({ for: whose, skin });
  return got?.skin.id === id ? skinWork({ for: whose, skin: got.skin }) : null;
}
// What a draft of this skin has for a source.
export function skinWork({ for: whose, skin }) { return { plan: 'skin', by: SKIN_WORK_BY, for: whose, id: skin.id, skin }; }
// The same for an animation.
const ANIMATION_WORK_BY = 1;
function animationSource({ by, id, ...file }) {
  const got = by === ANIMATION_WORK_BY && isMadeId(id) ? cleanAnimation(file) : null;
  return got && got.play.id === id ? animationWork(got) : null;
}
export function animationWork({ for: whose, colors, follows, on, play }) { return { plan: 'animation', by: ANIMATION_WORK_BY, for: whose, id: play.id, colors, follows, on, play }; }
// In a separate animation draft for a drawn companion a press describes the
// actual letters and choices to check after the write, even after a restart.
export function validAnimationPicture({ play, colors, names, follows, limbs }) {
  const clean = solidsOf(colors, isPaint), checked = cleanPlay(play, clean);
  return checked && !checked.left && same(clean, colors) && same(names, namesOf(names, ch => Object.hasOwn(clean, ch)) ?? {})
    && same(follows, linksOf(follows, clean, { ...clean, ...Object.fromEntries(LIMBS.map(k => [k, true])) }))
    && isObject(limbs) && Object.entries(limbs).every(([k, v]) => LIMBS.includes(k) && hasOnly(v, ['mark', 'how', 'color'])
      && isMark(v.mark) && typeof v.how === 'string' && (v.color === null || isSolid(v.color)));
}
function drawingAnimation(source) {
  const picture = ['play', 'colors', 'names', 'follows', 'limbs'];
  const { id, start, choices, pointer, pending, body } = source;
  if (!hasOnly(source, ['plan', 'by', 'for', 'id', 'start', 'choices', 'pointer', ...picture], ['pending', 'deleted', 'body', 'named'])
      || (start === null ? source.named !== undefined : !source.named || cleanName(source.named) !== source.named)
      || (body !== undefined && !isMark(body))
      || (source.deleted !== undefined && (source.deleted !== true || start === null))
      || !isMadeId(source.for) || !validAnimationPicture(source) || source.play.id !== id || !(start === null || isMark(start))
      || !same(choices, drawingPicks(choices)) || typeof pointer !== 'boolean') return null;
  if (pending !== undefined) {
    if (!hasOnly(pending, ['press', 'input', 'result', 'slots', 'picks', 'pointer', 'enable'])
        || !isMark(pending.input) || !isMadeId(pending.press) || !hasOnly(pending.result, picture) || !validAnimationPicture(pending.result)
        || !Array.isArray(pending.slots) || !pending.slots.every(as => PICKED.includes(as) || SWITCHED.includes(as))
        || !same(pending.picks, drawingPicks(pending.picks)) || !pending.slots.includes(pending.result.play.as)
        || !(pending.pointer === null || typeof pending.pointer === 'boolean') || typeof pending.enable !== 'boolean') return null;
  }
  return source;
}
// And for a hat.
const HAT_WORK_BY = 1;
function hatSource({ by, for: whose, id, hat: json, over, start, mirror }) {
  const hat = by === HAT_WORK_BY && isForSome(whose) ? hatOf(json, { isBegun: true }) : null;
  return hat && hat.id === id ? hatWork({ for: whose, hat, ...(isForSome(over) && over !== EVERYONE && { over }), ...(typeof start === 'string' && /^[a-z]{1,20}$/.test(start) && { start }), ...(typeof mirror === 'boolean' && { mirror }) }) : null;
}
export function hatWork({ for: whose, hat, over, start, mirror }) { return { plan: 'hat', by: HAT_WORK_BY, for: whose, id: hat.id, hat, ...(over && { over }), ...(start && { start }), ...(mirror !== undefined && { mirror }) }; }
// And for an object and an animation with things in it.
const APART_WORK_BY = 1, apartFields = thing => ['plan', 'by', 'for', 'id', thing];
const hasOneId = ({ plan, id, [plan]: its }) => typeof id === 'string' && its?.id === id;
function apartSource(source, thing, read) {
  const { by, for: whose, id, [thing]: its } = source;
  const got = by === APART_WORK_BY && hasOnly(source, apartFields(thing)) && hasOneId(source) ? read({ for: whose, [thing]: its }, { isBegun: true }) : null;
  return got && { plan: thing, by, for: got.for, id, [thing]: got[thing] };
}
function objectSource(source) { return apartSource(source, 'object', objectParts); }
function sceneSource(source) { return apartSource(source, 'scene', sceneParts); }
export function objectWork({ object: { name, ...object } }) { return { plan: 'object', by: APART_WORK_BY, for: EVERYONE, id: object.id, object }; }
export function sceneWork({ for: whose, scene: { name, off, ...scene } }) { return { plan: 'scene', by: APART_WORK_BY, for: whose, id: scene.id, scene: withNames(scene) }; }

// What there are drafts of besides drawings, as `plan` in their source and `kind` in readDraft's answer say it: the word of that kind (wordOf).
export const WORKS = Object.keys(KINDS).filter(kind => KINDS[kind].work).map(wordOf);
const kindFor = plan => (WORKS.includes(plan) ? KINDS[`companion-${plan}`] : null);
// What such a source says of its thing, without the id and the name: another name isn't another one. Null for a drawing's.
export const bareWork = source => kindFor(source.plan)?.bare(source) ?? null;
// Whose list the thing of such a source is in (listOf).
export const listOfWork = source => (source && WORKS.includes(source.plan) ? listOf(`companion-${source.plan}`, source.for) : null);
// The companion with which such a draft goes when that is deleted, and comes back. None for what is a file of its own (isApart).
export const goesWith = source => (kindFor(source?.plan)?.isApart ? null : listOfWork(source));

// A short mark of a source: the same one for the same source, in whatever order its fields come, today and after a
// restart. (cyrb53: 53 bits. It tells changes apart, it isn't for anything secret.)
export function markOf(source) {
  const ordered = inOrder(source);
  if (ordered === undefined) return null;
  let bytes;
  try { bytes = new TextEncoder().encode(JSON.stringify(ordered)); } catch { return null; }
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const byte of bytes) {
    a = Math.imul(a ^ byte, 2654435761);
    b = Math.imul(b ^ byte, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
