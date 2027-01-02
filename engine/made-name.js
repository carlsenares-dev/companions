// The id and the name of whatever a person made (a companion, a skin, an animation, a drawing they still work on), its mark, and
// the order of keys in its file. In a module of its own, so that what reads one kind of file (own-file.js, made-source.js,
// design-check.js) needn't ask made-file.js, which reads them all. Pure: nothing from Node or the browser.

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);

// Count objects and lists including the file itself, as in kept.rs.
export const MAX_DEPTH = 64;

// The same thing with the keys of every object in one order, or undefined if too deep.
export function inOrder(value) {
  function ordered(part, depth) {
    if (!Array.isArray(part) && !isObject(part)) return part;
    if (depth >= MAX_DEPTH) throw new RangeError();
    const next = one => ordered(one, depth + 1);
    return Array.isArray(part) ? part.map(next) : Object.fromEntries(Object.keys(part).sort().map(key => [key, next(part[key])]));
  }
  try { return ordered(value, 0); } catch { return undefined; }
}

// The word of its own that a kind of file has: "skin" for "companion-skin". (Drafts and the names of files have just that word.)
export const wordOf = kind => kind.replace(/^companion-/, '');

// Whom something is for that isn't for one companion alone ("for" in a file), and whose list it is in then. No companion has this id.
export const EVERYONE = 'everyone';

// ---------- its id ----------
// (A draft has the id of its companion, or the one its companion is going to have.)

const CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
export const isMadeId = id => typeof id === 'string' && /^my-[a-z0-9]{12}$/.test(id);

// So many of a-z and 0-9, by chance.
function byChance(length) {
  let text = '';
  while (text.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) if (byte < 252 && text.length < length) text += CHARS[byte % 36];   // (252 = 7 x 36: each letter as likely)
  }
  return text;
}
// A new id: "my-" and 12 of them.
export const newMadeId = () => `my-${byChance(12)}`;

// A block of somebody's own is chosen by its id with a word before it: our kinds of blocks are chosen by their names.
export const blockChoice = id => 'block:' + id;
export const blockId = choice => (typeof choice === 'string' && choice.startsWith('block:') && isMadeId(choice.slice(6)) ? choice.slice(6) : null);

// ---------- the name of a color ----------
// What a color of a drawing is called beside its letter ("names" in made-source.js). A letter is given again once nothing has it any
// more, a name never is: 6 of them, so that the same letter gets the same one twice in two thousand million times.
export const isColorName = name => typeof name === 'string' && /^[a-z0-9]{6}$/.test(name);
export const newColorName = () => byChance(6);

// ---------- its mark ----------
// Whether this can be the short mark of something, by which it is seen whether that is still the same (markOf in made-file.js).
export const isMark = text => typeof text === 'string' && /^[a-z0-9]{1,16}$/.test(text);

// ---------- its name ----------

const NAME = 24;            // characters, as a person counts them
const NAME_UNITS = 384;     // and no more than this in all: one "character" can be a chain of any length
// A name that takes as much room in a file as any can: three bytes for each unit.
export const LONGEST_NAME = `\u0e01${'\u0e38'.repeat(NAME_UNITS / NAME - 1)}`.repeat(NAME);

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

// The same name with a number behind it: "Pebble 2". One that would be too long with it is cut before the number, by whole
// characters. "" when there is no room for any of it.
export function numbered(text, n) {
  const all = characters(cleanName(text));
  for (let most = all.length; most > 0; most--) {
    const name = `${all.slice(0, most).join('').trimEnd()} ${n}`;
    if (cleanName(name) === name) return name;
  }
  return '';
}
