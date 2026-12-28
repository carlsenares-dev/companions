// The list's search. Many companions have invented names, so a person may only know what one is:
// what it is, its group, its description and the names of its own skins are searched too, in the menu's language and in English.
import { about, companionName, groupInEnglish, groupName, groupOf, kindName, ownSkinNames } from './content.js';
import { t } from './strings.js';

// Only a change of what was typed starts the wait. Read the latest count when it ends.
export function afterTyping(say, last = '') {
  let timer = 0, words;
  const end = () => clearTimeout(timer);
  return {
    show(query, read) {
      words = read;
      if (query === last) return;
      last = query;
      end();
      timer = setTimeout(() => { const text = words(); if (text) say(text); }, 600);
    },
    end,
  };
}
export const foundWords = (n, none = t('add.none')) => n ? t('editor.ours.found', { n }) : none;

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

export { hasWord, plain, UNSPACED };

// Whether a name has a query in it.
export const isIn = (name, query) => plain(name).includes(plain(query.trim()));

// What a query finds: `named`, those with it in their name or id, or at the start of a word of what they
// are or of their group; `described`, the others who have every word of it in all that is said about them.
// One letter alone says too little to look through descriptions.
export function search(companions, query) {
  const q = plain(query.trim()), named = [], described = [];
  if (!q) return { named: companions, described };
  const starts = q.split(/\s+/), inAbout = q.length > 1 || UNSPACED.test(q);
  for (const me of companions) {
    const { design } = me, group = groupOf(design);
    const names = [companionName(design), design.name], kinds = [kindName(design), design.kind ?? ''], groups = [groupName(group), groupInEnglish(group)], abouts = [about(design), design.about ?? ''], skins = ownSkinNames(design);
    if ([...names, design.id].some(name => plain(name).includes(q)) || [...kinds, ...groups].some(what => hasWord(plain(what), q))) named.push(me);
    else if (inAbout && names.some((name, i) => { const all = plain([name, kinds[i], groups[i], abouts[i], ...skins.map(names => names[i])].join(' ')); return starts.every(start => hasWord(all, start)); })) described.push(me);
  }
  return { named, described };
}
