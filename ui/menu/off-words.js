// What stands in the place of a switch whose tick can't come now: what is off, in two or three words, and a click leads to where that is
// switched. mode-ticks.js says what it is (`off` of a row); every page says it with these.
//   offWords(does, off)         'Fights: off'
//   offLink(does, off, focus, words)   the same to press, or other words for it; only the words where there is nothing that would help
//   sharedOff(does, offs, isEnough)    what is said once for several that stand together (the `off` of each, null for one that isn't): what most of them
//                               say, where none of them can come and all that say it lead to the same place. isEnough: also where only one of them says it.
//                               null: nothing, and each says its own. isSaid(does, off, shared): whether one of them says nothing more than that
//   exceptLink(does, row, focus)       beside what holds for everyone: who has it otherwise, 'All but Bit', 'Only 3', or that all who are there have it
//                               off themselves. A click leads to the page of the first one. row: as rowIn or switchIn gives it. null: nobody
//   follow(does, leadsTo)       goes there. No mode is changed by that: the page shows that mode's switches (place.mode), and on a companion's Moves the
//                               group where it stands is open
import { ACTIONS } from '../../engine/catalog.js';
import { actionName, companionName } from '../content.js';
import { t } from '../strings.js';
import { isSame } from './history.js';
import { modeOf, switchIn, tickOfRow } from './mode-ticks.js';
import { modeName } from './modes.js';
import { movesOf } from './pages/moves-list.js';
import { link } from './parts.js';
import { h } from './tree.js';

const catalog = id => actionName(ACTIONS.find(one => one.id === id));
const EVENTS = {
  parties: () => t('everyone.parties'), fights: () => t('everyone.fights'), bugs: () => catalog('pests'), evil: () => t('everyone.evil'),
  snow: () => t('everyone.snow'), pointer: () => catalog('pointer'), naps: () => t('everyone.naps'),
};
export const eventName = event => EVENTS[event]();
export const sizeName = size => t(size === 'calm' ? 'editor.mood.calm' : `everyone.size.${size}`);

export function offWords(does, { what, mode, event, name, size }) {
  const isOff = name => t('everyone.isOff', { name });
  if (what === 'nobody') return t('everyone.nobodyCan');
  if (what === 'flashing') return t('everyone.lessFlashing');
  if (what === 'screenMode') return t('everyone.offIn', { mode: modeName(mode) });
  if (what === 'row') return isOff(catalog(name.slice(name.indexOf(':') + 1)));
  return isOff(what === 'size' ? sizeName(size) : eventName(event));
}

export function offLink(does, off, focus, words = offWords(does, off)) {
  // (A size has no switch while nobody on the screen has it: a companion's page is there without that one being on the screen.)
  const isThere = off.leadsTo && !(off.what === 'size' && switchIn(does, off.mode, off.size).off?.what === 'nobody');
  return isThere ? link(words, () => follow(does, off.leadsTo), { focus, kind: 'is-off' }) : h('span', { class: 'is-off', key: focus }, words);
}

// (The same words can lead to several places: each companion has a page of its own.)
export const isSaid = (does, off, shared) => !!shared && offWords(does, off) === offWords(does, shared) && isSame(off.leadsTo, shared.leadsTo);
export function sharedOff(does, offs, isEnough = false) {
  if (!offs.length || !offs.every(Boolean)) return null;
  const words = offs.map(off => offWords(does, off)), having = one => offs.filter((_, i) => words[i] === one);
  const most = words.map(having).reduce((best, those) => (those.length > best.length ? those : best), []);
  return (most.length > 1 || offs.length === 1 || isEnough) && most.every(off => isSaid(does, off, most[0])) ? most[0] : null;
}

export function exceptLink(does, { on, except, exceptAll, exceptTo }, focus) {
  const n = except?.length;
  if (!n) return null;
  const names = companionName(does.runtime.inspect.all[except[0]].design);
  const words = on && exceptAll ? t('everyone.ownOff') : n > 1 ? t(on ? 'everyone.allButSome' : 'everyone.onlyThese', { n }) : t(on ? 'clicks.but' : 'everyone.only', { names });
  return link(words, () => follow(does, exceptTo), { focus, kind: 'is-off' });
}

export function follow(does, { page, mode, focus, id }) {
  const { place } = does, shown = mode === (page === 'one' ? modeOf(does, id) : does.modes?.now().mode) ? null : mode;
  if (page === 'settings') does.into('settings');
  else if (page === 'one') {
    const me = does.runtime.inspect.all[id];
    for (const { key, rows } of me ? movesOf(does.runtime, me, [], { byMode: true }) : []) if (rows.some(row => tickOfRow(me.design, row) === focus)) place.fold(`moves:${key}`, true);
    if (place.page !== 'one' || place.id !== id || place.tab !== 'moves') does.into('one', { id, tab: 'moves', mode: shown });
    else if (place.mode !== shown) does.turn({ mode: shown });
  } else if (place.page !== 'everyone') does.into('everyone', { mode: shown });
  else if (place.mode !== shown) does.turn({ mode: shown });
  does.goTo(focus);
}
