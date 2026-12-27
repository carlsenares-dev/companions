// Which companions open this menu when they're clicked on the screen: all of them, none, or one by one. Settings leads here, and says
// how it stands (clicksSay). Who does is the host's to know (`opens` in README.md): one rule for everybody, also for those who come later,
// and whoever is set otherwise.
import { language } from '../../../engine/i18n.js';
import { companionName } from '../../content.js';
import { t } from '../../strings.js';
import { foundBy } from '../find.js';
import { page } from '../page.js';
import { btn, hinted, nobody, search, sw } from '../parts.js';
import { EVEN, pic } from '../pics.js';
import { h } from '../tree.js';
import { kindsOf, shownOf } from './add.js';

export function clicks(place, does) {
  const { all } = does.runtime.inspect, { opens } = does.host, parts = listOf(place, does);
  const keyOf = id => `click ${id}`;
  const every = (on, says) => btn(says, () => does.change(says, { keys: ['clicks', ...Object.keys(all).map(keyOf)], read: opens.saved, write: opens.restore }, () => opens.all(on)), { focus: on ? 'allOn' : 'allOff' });
  // Each part is one stop for the Tab key, on its first switch. The arrow keys go on from there.
  const who = (id, i, why) => {
    const me = all[id], name = companionName(me.design);
    // No choice of its own is different from an explicit yes or no.
    const read = () => {
      const { rule, own } = opens.saved();
      return { rule, choice: Object.hasOwn(own, id) ? own[id] : null };
    };
    const write = ({ choice }) => {
      const { rule, own } = opens.saved(), { [id]: _, ...others } = own;
      return opens.restore({ rule, own: choice === null ? others : { ...own, [id]: choice } }, id);
    };
    const toggle = on => does.change(t('frame.of', { name, what: t('clicks.title') }), { keys: [keyOf(id)], read, write, canBe: () => Object.hasOwn(all, id) }, () => opens.set(id, on));
    return hinted({ class: 'who', key: id }, pic(me, EVEN.who), h('span', { class: 'name', key: 'name' }, name, foundBy(why, id)), sw({ focus: `clicks:${id}`, key: 'switch', on: opens.of(id), label: name, tabindex: i ? '-1' : null, toggle }));
  };
  return page(place, does, { title: t('clicks.title'), kind: 'pictures',
    // (The two hold for everybody. While only a few are shown, whom somebody searched for, that would be easy to get wrong.)
    above: h('div', { class: 'above', key: 'above' }, place.query.trim() ? null : [every(true, t('allOn')), every(false, t('allOff'))], search(does, { value: place.query, count: parts.reduce((n, { ids }) => n + ids.length, 0), find: query => does.turn({ query }) })) },
  parts.map(({ key, title, ids, why }) => h('section', { key, 'aria-label': title }, key === 'found' ? null : h('h2', {}, title), h('div', { class: 'whos', onkeydown: does.along }, ids.map((id, i) => who(id, i, why))))),
  parts.length ? null : nobody(does));
}

// Those on the screen first, then the others in the kinds of Add companions; or whom the search finds. [{ key, title, ids }], none empty.
// (Who was on the screen when the page was opened stays on top, so that nobody moves away under the pointer.)
function listOf(place, does) {
  const { all } = does.runtime.inspect;
  if (place.query.trim()) return shownOf(place, does).parts.filter(({ ids }) => ids.length);
  const here = place.still('clicks', () => does.onScreen()).filter(id => Object.hasOwn(all, id)), groups = kindsOf(place, does).filter(({ key }) => key.startsWith('group:'));
  return [{ key: 'here', title: t('onScreen'), ids: here }, ...groups.map(part => ({ ...part, ids: part.ids.filter(id => !here.includes(id)) }))].filter(({ ids }) => ids.length);
}

// In a few words how it stands: "All", "Bit and Chromie", "All but Termi", "None"; "12 of 148" where that would be more than three names.
const NAMES = 3;
const names = (all, ids) => new Intl.ListFormat(language(), { type: 'conjunction' }).format(ids.map(id => companionName(all[id].design)));
export const allBut = (all, off, total) => off.length <= NAMES ? t('clicks.but', { names: names(all, off) }) : t('moves.count', { n: total - off.length, m: total });
export function clicksSay(does) {
  const { all } = does.runtime.inspect, { opens } = does.host, here = does.onScreen(), ids = [...here, ...Object.keys(all).filter(id => !here.includes(id))];
  const on = ids.filter(id => opens.of(id)), off = ids.filter(id => !on.includes(id));
  if (!on.length) return t('editor.noneOf');
  if (!off.length) return t('all');
  return on.length <= NAMES ? names(all, on) : allBut(all, off, ids.length);
}
