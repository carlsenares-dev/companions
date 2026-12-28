// The side bar: the only way around, in which exactly one thing is lit. Everyone and the way to more of them stand on top, and right
// under that those on the screen: they alone scroll, but in a low window all of it does. One that is only looked at has a place of its own
// below them, which says so.
//
// It's one stop for the Tab key, on what is lit; the arrow keys, Home and End go along it, and the page goes with them (does.along). The
// switch is the next stop. Where the list stands alone the arrows move both stops without opening a page.
import { companionName } from '../content.js';
import { t } from '../strings.js';
import { fresh } from './pages/add.js';
import { icon, sw } from './parts.js';
import { signsOf, strip } from './page.js';
import { EVEN, pic } from './pics.js';
import { attempt, h, part } from './tree.js';

// From this many on the rows are lower, so that about sixteen can be seen at once. (They always are in a compact list.)
const MANY = 9;

export function side(place, does) {
  const { all } = does.runtime.inspect, { around } = does, isHidden = does.isHidden(), gone = new Map((around.mine?.deletedRows() ?? []).map(one => [one.id, one]));
  const listed = place.list(does.onScreen(), [...gone.keys()], id => !!around.mine?.removes(id)).filter(id => all[id] || gone.has(id)), news = attempt(() => fresh(place, does).length, () => 0), isMany = listed.length >= MANY || does.look.density === 'compact';
  // What is open: a page, or whose page. In a narrow window nothing is lit as long as the side bar is all there is to see.
  const isAlone = does.isNarrow() && place.isList, open = place.page === 'one' ? place.id : place.page === 'clicks' ? 'settings' : place.page, lit = isAlone ? null : open;
  const looked = place.page === 'one' && all[place.id] && !listed.includes(place.id) ? place.id : null;
  const at = isAlone ? place.still('side', () => ({ key: open })) : null;
  if (at && !['everyone', 'add', 'settings', 'make', looked].includes(at.key) && (!listed.includes(at.key) || gone.has(at.key))) at.key = open;
  const here = at?.key ?? open, stop = key => (key === here ? '0' : '-1');
  const reached = key => at && (() => { if (key !== at.key) { at.key = key; does.redraw(); } });

  const item = (key, focus, text, which, count = 0) => h('button', { type: 'button', key, class: `item${lit === key ? ' lit' : ''} ${key}`, 'data-item': key, 'data-focus': focus, 'aria-current': lit === key ? 'page' : null, tabindex: stop(key),
    onfocusin: reached(key), onclick: () => (key === 'make' ? does.openMake() : does.go(key)) }, icon(which), h('span', {}, text), count ? h('small', {}, t('frame.new', { n: count })) : null);
  function row(id) {
    if (gone.has(id)) return deleted(gone.get(id));
    const me = all[id], name = companionName(me.design), isLit = lit === id, { on } = around.onScreen(me), says = t(on ? 'takeOff' : 'putOn', { name });
    return h('div', { key: id, onfocusin: reached(id), class: `row${isLit ? ' lit' : ''}${on && !isHidden ? '' : ' off'}` },
      h('button', { type: 'button', class: 'pick', 'data-item': id, 'data-focus': `roster:${id}`, 'aria-current': isLit ? 'page' : null, tabindex: stop(id), onclick: () => does.go('one', { id }) },
        pic(me, isMany ? EVEN.low : EVEN.row), h('span', { class: 'name', title: name }, name), signsOf(does, me)),
      sw({ focus: `onscreen:${id}`, on, label: `${t('onScreen')}: ${name}`, title: says, tabindex: stop(id), toggle: next => does.put(id, next) }));
  }
  // In the place of one that was just deleted: that it was, and Undo; or that it couldn't be brought back.
  const deleted = one => h('div', { key: one.id, class: 'row gone' }, h('span', { class: 'name' }, one.failed ?? t('made.deleted', { name: one.name })), part({ key: 'undo', facts: [one.failed, one.over], build: () => one.button }));

  return h('nav', { class: `list${isMany ? ' many' : ''}`, key: 'list', 'aria-label': t('companions'), onkeydown: does.along },
    isAlone ? strip(does) : null,
    item('everyone', 'everyone', t('everyone'), 'everyone'),
    item('add', 'add', t('frame.add'), 'plus', news),
    h('h2', { key: 'title' }, t(isHidden ? 'motionHidden' : 'onScreen')),
    h('div', { class: 'them', key: 'them' }, listed.length ? listed.map(id => attempt(() => row(id))) : h('p', { key: 'nobody' }, t('frame.nobody'))),
    looked ? h('h2', { key: 'looked-title', class: 'looked' }, t('notOnScreen')) : null,
    looked ? h('div', { key: 'looked', class: 'looked' }, row(looked)) : null,
    h('hr', { key: 'line' }),
    does.has.make ? item('make', 'makeentry', t('made.entry'), 'make') : null,
    item('settings', 'appentry', t('frame.settings'), 'settings'),
    does.has.hide ? h('button', { type: 'button', key: 'hide', class: 'item hide', 'data-focus': 'hide', onclick: does.hide }, icon(isHidden ? 'seen' : 'hide'), h('span', {}, t(isHidden ? 'frame.show' : 'frame.hide'))) : null);
}
