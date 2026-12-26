// Everybody there is, as small pictures to choose from: the kinds they stand in, who is to be seen, the row with the kinds, and a picture
// that hops. For the page Add companions (pages/add.js) and for the grid that stands alone (picker.js). all: the companions by their ids,
// as the runtime has them (runtime.inspect.all).
import { companionName, groupName, kindName } from '../content.js';
import { GROUP_ORDER, groupOf } from '../groups.js';
import { isIn, search as find } from '../search.js';
import { t } from '../strings.js';
import { beside } from './parts.js';
import { moves, pic, stop } from './pics.js';
import { h } from './tree.js';

// The kinds there are, [{ key, title, ids }], each with who belongs to it: All, those in `more` ([key, title, ids]), and the groups, one's own
// first. One that nobody belongs to isn't there, but for All.
export function kindsAmong(all, more = []) {
  const ids = Object.keys(all), kind = ([key, title, which]) => ({ key, title, ids: which.filter(id => Object.hasOwn(all, id)) });
  return [['all', t('all'), ids], ...more, ...[...new Set([...GROUP_ORDER, ...ids.map(id => groupOf(all[id].design))])].map(group => [`group:${group}`, groupName(group), ids.filter(id => groupOf(all[id].design) === group)])]
    .map(kind).filter(({ key, ids: its }) => key === 'all' || its.length);
}
// What is to be seen, in the same form: what the search finds, those with it in their name first; one kind; or everybody, the new ones
// first and then the others in their groups. chosen: which kind that is (null: none, it's a search).
export function shownAmong(all, kinds, { kind, query: typed }) {
  const query = typed.trim();
  if (query) {
    const { named, described } = find(Object.values(all), query), isCalled = ({ design }) => isIn(companionName(design), query) || isIn(design.name, query);
    return { kinds, chosen: null, parts: [{ key: 'found', title: t('frame.search'), ids: [...named.filter(isCalled), ...named.filter(me => !isCalled(me)), ...described].map(me => me.design.id) }] };
  }
  const chosen = kinds.find(({ key }) => key === kind) ?? kinds[0];
  if (chosen.key !== 'all') return { kinds, chosen, parts: [chosen] };
  const first = kinds.find(({ key }) => key === 'new'), others = kinds.filter(({ key }) => key.startsWith('group:')).map(part => ({ ...part, ids: part.ids.filter(id => !first?.ids.includes(id)) }));
  return { kinds, chosen, parts: [first, ...others].filter(part => part?.ids.length) };
}

// The kinds beside each other. A click on one ends a search.
export const kindsRow = (does, kinds, chosen, more = {}) => beside(does, { class: 'kinds', key: 'kinds', role: 'group', 'aria-label': t('add.kinds'), ...more }, kinds.map(({ key, title }) => h('button', { type: 'button', key, 'data-focus': `kind:${key}`, class: key === chosen?.key ? 'on' : null,
  'aria-pressed': String(key === chosen?.key), onclick: () => does.turn({ kind: key, query: '' }) }, title)), kinds.indexOf(chosen));

// The parts one under the other: tile(id, i) draws one, title says whether each has its heading. Each part is one stop for the Tab key, on
// its first picture; the arrow keys go on from there.
export const partsOf = (does, parts, isMixed, tile) => parts.map(({ key, title, ids }) => h('section', { key, 'aria-label': title }, isMixed ? h('h2', {}, title) : null, h('div', { class: 'tiles', onkeydown: does.along }, ids.map(tile))));

// It hops about while the pointer rests on it, not when the pointer only passes.
const REST = 250;
let soon = null;
export function hop(event, me) {
  const canvas = event.currentTarget.querySelector('canvas');
  if (soon) clearTimeout(soon.timer);
  soon = { canvas, timer: setTimeout(() => { soon = null; if (canvas.isConnected) moves(canvas, me); }, REST) };
}
export function calm(root) {
  if (soon && root.contains(soon.canvas)) { clearTimeout(soon.timer); soon = null; }
  stop(root);
}

// Its picture, to be pressed. size: one of EVEN (pics.js). more: what else the button has, and inside: what stands in it beside the picture.
export function pickOf(me, size, more, ...inside) {
  const name = companionName(me.design), what = kindName(me.design);
  return h('button', { type: 'button', class: 'tile-pick', 'aria-label': what ? `${name}, ${what}` : name, title: what || null, onpointerenter: event => hop(event, me), onpointerleave: event => calm(event.currentTarget), ...more }, pic(me, size), inside);
}
