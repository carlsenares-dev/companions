// The same order on Add, in Settings and when choosing whom to make something for.
import { wardrobe } from '../../engine/outfits.js';
import { about, clothesName, companionName, groupInEnglish, groupName, groupOf, hatName, kindName, ownSkinNames } from '../content.js';
import { hasWord, plain, UNSPACED } from '../search.js';
import { t } from '../strings.js';
import { h } from './tree.js';

// Each pair gives the words here and in English. All the words of a search have to fit in one language.
function looksOf(design) {
  const choices = ownSkinNames(design).map(pair => [...pair, 'skin']);
  for (const slot of design.outfits ?? []) for (const [key, name] of Object.entries(wardrobe(design, slot))) {
    if (key !== 'none') choices.push(slot === 'head' ? [hatName(key, design), name, 'hat'] : [clothesName(key, design), name, 'clothes']);
  }
  return choices;
}

// { ids, why, looks }: who it is, what else than the name it was found by, and which kind of its looks that was (pages/looks.js).
export function find(all, query) {
  const q = plain(query.trim()), words = q.split(/\s+/), called = [], named = [], described = [], why = new Map(), looks = new Map();
  for (const { design } of Object.values(all)) {
    const { id } = design, names = [companionName(design), design.name], group = groupOf(design);
    if (names.some(name => plain(name).includes(q))) {
      called.push(id);
      if (!plain(names[0]).includes(q)) why.set(id, names[1]);
      continue;
    }
    const kind = [kindName(design), design.kind ?? ''], of = [groupName(group), groupInEnglish(group)];
    const direct = [kind, of].find(pair => pair.some(text => hasWord(plain(text), q)));
    if (direct || plain(id).includes(q)) {
      named.push(id);
      why.set(id, direct?.[0] ?? id);
      continue;
    }
    if (q.length === 1 && !UNSPACED.test(q)) continue;
    const story = [about(design), design.about ?? ''], fields = [names, kind, of, story, ...looksOf(design)];
    for (const i of [0, 1]) {
      const hits = words.map(word => fields.find(field => hasWord(plain(field[i]), word)));
      if (hits.includes(undefined)) continue;
      const look = hits.find(field => field[2])?.[2], reason = field => field === story ? t('foundInAbout') : field[2] ? t('frame.of', { name: t(field[2]), what: field[0] }) : field[0];
      if (look) looks.set(id, look);
      why.set(id, [...new Set(hits.filter(field => field !== names).map(reason))].join(' · '));
      described.push(id);
      break;
    }
  }
  return { ids: [...called, ...named, ...described], why, looks };
}

export const foundBy = (why, id) => why?.get(id) ? h('small', { class: 'found-by' }, why.get(id)) : null;
