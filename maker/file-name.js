// What the file is called that somebody saves of what they made. Pure: nothing from Node or the browser.
//
//   fileNameFor('companion', 'Nova')      // "Nova.companion.json"
//
// The name is somebody's own words, or a stranger's, so whatever a file's name can't have on Windows, macOS or Linux
// goes. The desktop app names its files by the same rules in its own code: tools/file-names.json has the cases for both.
const KINDS = { companion: 'companion', 'companion-skin': 'skin', 'companion-animation': 'animation' };   // a kind's own word: it's in the file's name too

const MOST = 80, MOST_BYTES = 200;       // of the name, without the ending: characters (code points), and bytes of UTF-8
// Control characters, what turns the direction of writing, halves of characters, and what Windows doesn't allow.
const NEVER = /[\p{Cc}\p{Cs}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069<>:"/\\|?*]/gu;
// Windows keeps these for devices, whatever comes after the first dot, and doesn't see the spaces before it.
const DEVICE = /^(?:con|prn|aux|nul|(?:com|lpt)[1-9\u00B9\u00B2\u00B3]) *(?:\.|$)/i;

// The parts a name can be cut between: what a person sees as one character stays whole, also an emoji made of several.
const segmenter = globalThis.Intl?.Segmenter ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null;
const characters = text => (segmenter ? Array.from(segmenter.segment(text), one => one.segment) : [...text]);
const bytesIn = text => new TextEncoder().encode(text).length;

// kind: as in the file ("companion", "companion-skin", "companion-animation"), or its own word.
export function fileNameFor(kind, name) {
  const word = KINDS[kind] ?? kind, clean = String(name ?? '').replace(NEVER, '').replace(/\p{Z}+/gu, ' ').replace(/^[. ]+|[. ]+$/g, '');
  let short = cut(clean);
  if (DEVICE.test(short)) short = cut(`_${clean}`);            // (what is left can be one that the whole name wasn't)
  return `${short || word}.${word}.json`;
}
function cut(text) {
  let short = '', count = 0, bytes = 0;
  for (const one of characters(text)) {
    count += [...one].length;
    bytes += bytesIn(one);
    if (count > MOST || bytes > MOST_BYTES) break;
    short += one;
  }
  return short.replace(/[. ]+$/, '');
}
