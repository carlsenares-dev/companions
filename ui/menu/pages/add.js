// Add companions: everybody there is, in small pictures of one scale. A click on one leads to its page, its switch puts it on the screen.
import { companionName } from '../../content.js';
import { t } from '../../strings.js';
import { kindsAmong, kindsRow, partsOf, pickOf, shownAmong } from '../everybody.js';
import { foundBy } from '../find.js';
import { page } from '../page.js';
import { hinted, nobody, search, sw } from '../parts.js';
import { EVEN } from '../pics.js';
import { h } from '../tree.js';

// The ids of those that are new. The side bar says how many.
export const fresh = (place, does) => Object.keys(does.runtime.inspect.all).filter(does.known.isNew);

// The kinds there are, and who is to be seen (everybody.js).
// Who is new, who was never on the screen, and who was before and isn't now: that is as it was when the page was opened, so that nobody's
// picture goes away under the hand that switches it on.
export function kindsOf(place, does) {
  const { all } = does.runtime.inspect, ids = Object.keys(all), { isUsed } = does.known;
  const then = place.still('kinds', () => { const on = does.onScreen(); return { isNew: fresh(place, does), never: ids.filter(id => !isUsed(id)), before: ids.filter(id => isUsed(id) && !on.includes(id)) }; });
  return kindsAmong(all, [['new', t('frame.newOnes'), then.isNew], ['never', t('add.never'), then.never], ['before', t('add.before'), then.before]]);
}
export const shownOf = (place, does) => shownAmong(does.runtime.inspect.all, kindsOf(place, does), place);

export function add(place, does) {
  const { all } = does.runtime.inspect, { kinds, chosen, parts } = shownOf(place, does);
  const count = parts.reduce((n, { ids }) => n + ids.length, 0);
  // (One that was found by a hat has its hats open then. The switch of a part's first one is the Tab key's second stop there.)
  const tile = (id, i, why) => {
    const me = all[id], name = companionName(me.design), { on } = does.around.onScreen(me), says = t(on ? 'takeOff' : 'putOn', { name }), open = () => does.companion(id, parts[0].looks?.get(id)), tabindex = i ? '-1' : null;
    return hinted({ class: 'tile', key: id },
      pickOf(me, EVEN.tile, { key: 'pick', 'data-focus': `add:${id}`, tabindex, onclick: open }),
      h('div', { class: 'tile-foot', key: 'foot' }, h('span', { class: 'name', onclick: open }, name, foundBy(why, id)), sw({ focus: `put:${id}`, on, label: `${t('onScreen')}: ${name}`, title: says, tabindex, toggle: next => does.put(id, next) })));
  };
  return page(place, does, { title: t('frame.add'), kind: 'pictures', right: search(does, { value: place.query, count, find: query => does.turn({ query }) }), above: kindsRow(does, kinds, chosen) },
    count ? partsOf(does, parts, chosen?.key === 'all', tile) : nobody(does, { kind: 'all', query: '' }));
}
