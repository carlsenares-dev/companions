// Add companions: everybody there is, in small pictures of one scale. A click on one leads to its page, its switch puts it on the screen.
import { companionName, groupName, kindName } from '../../content.js';
import { GROUP_ORDER, groupOf } from '../../groups.js';
import { isIn, search as find } from '../../search.js';
import { t } from '../../strings.js';
import { page } from '../page.js';
import { beside, btn, search, sw } from '../parts.js';
import { EVEN, moves, pic, stop } from '../pics.js';
import { h } from '../tree.js';

// The ids of those that are new. The side bar says how many.
export const fresh = (place, does) => Object.keys(does.runtime.inspect.all).filter(does.known.isNew);

// The kinds there are, [{ key, title, ids }], each with who belongs to it. One that nobody belongs to isn't there, but for All.
// Who is new, who was never on the screen, and who was before and isn't now: that is as it was when the page was opened, so that nobody's
// picture goes away under the hand that switches it on.
export function kindsOf(place, does) {
  const { all } = does.runtime.inspect, ids = Object.keys(all), { isUsed } = does.known;
  const then = place.still('kinds', () => { const on = does.onScreen(); return { isNew: fresh(place, does), never: ids.filter(id => !isUsed(id)), before: ids.filter(id => isUsed(id) && !on.includes(id)) }; });
  const kind = (key, title, which) => ({ key, title, ids: which.filter(id => Object.hasOwn(all, id)) });
  return [kind('all', t('all'), ids), kind('new', t('frame.newOnes'), then.isNew), kind('never', t('add.never'), then.never), kind('before', t('add.before'), then.before),
    ...[...new Set([...GROUP_ORDER, ...ids.map(id => groupOf(all[id].design))])].map(group => kind(`group:${group}`, groupName(group), ids.filter(id => groupOf(all[id].design) === group)))]
    .filter(({ key, ids: its }) => key === 'all' || its.length);
}
// What is to be seen, in the same form: what the search finds, those with it in their name first; one kind; or everybody, the new ones
// first and then the others in their groups. chosen: which kind that is (null: none, it's a search).
export function shownOf(place, does) {
  const { all } = does.runtime.inspect, kinds = kindsOf(place, does), query = place.query.trim();
  if (query) {
    const { named, described } = find(Object.values(all), query), isCalled = ({ design }) => isIn(companionName(design), query) || isIn(design.name, query);
    return { kinds, chosen: null, parts: [{ key: 'found', title: t('frame.search'), ids: [...named.filter(isCalled), ...named.filter(me => !isCalled(me)), ...described].map(me => me.design.id) }] };
  }
  const chosen = kinds.find(({ key }) => key === place.kind) ?? kinds[0];
  if (chosen.key !== 'all') return { kinds, chosen, parts: [chosen] };
  const first = kinds.find(({ key }) => key === 'new'), others = kinds.filter(({ key }) => key.startsWith('group:')).map(part => ({ ...part, ids: part.ids.filter(id => !first?.ids.includes(id)) }));
  return { kinds, chosen, parts: [first, ...others].filter(part => part?.ids.length) };
}

// It hops about while the pointer rests on it, not when the pointer only passes.
const REST = 250;
let soon = 0;
const hop = (canvas, me) => { clearTimeout(soon); soon = setTimeout(() => moves(canvas, me), REST); };
const calm = () => { clearTimeout(soon); stop(); };

export function add(place, does) {
  const { all } = does.runtime.inspect, { kinds, chosen, parts } = shownOf(place, does), isMixed = chosen?.key === 'all';
  // Each part is one stop for the Tab key, on its first picture and then that one's switch. The arrow keys go on from there.
  const tile = (id, i) => {
    const me = all[id], name = companionName(me.design), what = kindName(me.design), { on } = does.around.onScreen(me), says = t(on ? 'takeOff' : 'putOn', { name }), open = () => does.companion(id), tabindex = i ? '-1' : null;
    return h('div', { class: 'tile', key: id },
      h('button', { type: 'button', key: 'pick', class: 'tile-pick', 'data-focus': `add:${id}`, 'aria-label': what ? `${name}, ${what}` : name, title: what || null, tabindex, onclick: open,
        onpointerenter: event => hop(event.currentTarget.querySelector('canvas'), me), onpointerleave: calm }, pic(me, EVEN.tile)),
      h('div', { class: 'tile-foot', key: 'foot' }, h('span', { class: 'name', onclick: open }, name), sw({ focus: `put:${id}`, on, label: says, title: says, tabindex, toggle: next => does.put(id, next) })));
  };
  const part = ({ key, title, ids }) => h('section', { key, 'aria-label': title }, isMixed ? h('h2', {}, title) : null, h('div', { class: 'tiles', onkeydown: does.along }, ids.map(tile)));
  return page(place, does, { title: t('frame.add'), kind: 'pictures', right: search(does, { value: place.query, find: query => does.turn({ query }) }),
    above: beside(does, { class: 'kinds', key: 'kinds', role: 'group', 'aria-label': t('add.kinds') }, kinds.map(({ key, title }) => h('button', { type: 'button', key, 'data-focus': `kind:${key}`, class: key === chosen?.key ? 'on' : null,
      'aria-pressed': String(key === chosen?.key), onclick: () => does.turn({ kind: key, query: '' }) }, title)), kinds.indexOf(chosen)) },
  parts.some(({ ids }) => ids.length) ? parts.map(part)
    : h('div', { class: 'nobody', key: 'nobody' }, h('p', { role: 'status' }, t('add.none')), btn(t('showAll'), () => { does.goTo('find'); does.turn({ kind: 'all', query: '' }); }, { focus: 'showAll' })));
}
