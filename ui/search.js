// The list's search. Many companions have invented names, so a person may only know what one is:
// its description is searched too.
import { about, companionName, groupName, groupOf } from './content.js';

const plain = text => text.replace(/\u00AD/g, '').toLowerCase();   // (names have soft hyphens)
const LETTER = /[\p{L}\p{N}]/u, UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

// Whether a word of the text starts with `start`; anywhere in it for Chinese and Japanese, which
// write no spaces between words.
function hasWord(text, start) {
  for (let at = text.indexOf(start); at >= 0; at = text.indexOf(start, at + 1)) {
    if (at === 0 || UNSPACED.test(start) || !LETTER.test(text[at - 1])) return true;
  }
  return false;
}

// Whether a name has a query in it.
export const isIn = (name, query) => plain(name).includes(plain(query.trim()));

// What a query finds: `named`, those with it in their name (in the menu's language or English), id
// or group; `described`, the others whose description has every word of it. One letter alone says
// too little to look through descriptions.
export function search(companions, query) {
  const q = plain(query.trim()), named = [], described = [];
  if (!q) return { named: companions, described };
  const starts = q.split(/\s+/), inAbout = q.length > 1 || UNSPACED.test(q);
  for (const me of companions) {
    const { design } = me;
    if ([companionName(design), design.name, design.id, groupName(groupOf(design))].some(name => plain(name).includes(q))) named.push(me);
    else if (inAbout && starts.every(start => hasWord(plain(about(design)), start))) described.push(me);
  }
  return { named, described };
}
