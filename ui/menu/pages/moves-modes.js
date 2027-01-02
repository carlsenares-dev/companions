// The tab Moves of a companion, where a person can change the modes: the switches of one mode, under its name, of the one that counts for this companion or
// of another one somebody was led to (off-words.js). moves.js draws its rows, as tiles or as groups; here is what each of them shows in that mode, as
// mode-ticks.js says it, which of them stand in the one row a group has at first, and what stands over them.
//
// Where something that is ticked can't come, no switch says that it does: what is off stands there, and leads to where that is switched. What is the same
// for a whole group is said once, beside its name.
// Which animation is there in the place of how it walks, sleeps or attacks is no switch: that is the same in every mode.
import { companionName } from '../../content.js';
import { t } from '../../strings.js';
import { modeOf, offWithout, press, rowIn, tickOfRow } from '../mode-ticks.js';
import { modeName, stillInMode } from '../modes.js';
import { eventName, isSaid, offLink, offWords, sharedOff } from '../off-words.js';
import { btn, icon } from '../parts.js';
import { pic } from '../pics.js';
import { hovers, pressed } from '../tile-plays.js';
import { h } from '../tree.js';
import { COLUMNS } from '../css/moves-modes.js';
import { linesOver } from './moves-own.js';

const cls = (...names) => names.filter(Boolean).join(' ');
const foldOf = ({ key }) => `moves:${key}`;
const idOf = row => row.own?.id ?? row.id;             // (the same while it is there and in its place once it was deleted)

// What moves.js needs for it: { mode, groups, heading, pressed(), hovers(row), stands(), section(group, tiles) }.
export function movesByMode(at, groups) {
  const { place, does, me } = at, mode = place.mode ?? modeOf(does, place.id);
  return {
    mode, groups: groups.map(group => shown(at, mode, group)), heading: heading(at, mode),
    pressed: () => pressed(place),
    hovers: row => (row.key && !row.run && !row.own?.isNew ? hovers(place, does, { id: place.id, key: row.key, how: row.how, row }) : null),
    stands: () => h('span', { class: 'stands', key: 'stands' }, pic(me, { w: 104, h: 40, most: 3.5 })),
    section: (group, tiles) => section(at, mode, group, tiles),
  };
}

// Whose switches these are. Where that isn't what it does now, or not what the others do, that stands beside it.
function heading({ place: { id }, does, me }, mode) {
  const own = modeOf(does, id), screen = does.modes.now().mode, name = companionName(me.design);
  const says = stillInMode(does, id) ? t('moves.now', { name, mode: modeName('still') }) : mode !== own ? t('moves.now', { name, mode: modeName(own) }) : mode !== screen ? t('everyone.now', { mode: modeName(screen) }) : null;
  return h('div', { class: 'mode-head', key: 'mode' }, h('h2', { class: 'mode-name', key: 'name' }, modeName(mode)), says ? h('small', { key: 'now' }, says) : null);
}

// ---------- what a row shows ----------
// (Each group keeps what it has, and its rows get what the mode says: on, and a switch, or what is off in its place.)
function shown(at, mode, group) {
  const { does } = at, rows = group.rows.map(row => inMode(at, mode, row)), offs = rows.filter(row => row.off || row.isTicked).map(({ off }) => off ?? null);
  // (Also what only one says, where the animation chosen for them would look as if it came.)
  const shared = sharedOff(does, offs, rows.some(row => row.one && row.on));
  for (const row of rows) if (row.off) row.instead = isSaid(does, row.off, shared) ? null : offLink(does, row.off, `does:${row.id}`, wordsFor(does, row));
  return { ...group, rows, off: shared && { words: offWords(does, shared), link: offLink(does, shared, `off:${group.key}`) } };
}
// (One that is called as its event is doesn't say that name twice.)
const wordsFor = (does, { label, off }) => (off.what === 'event' && eventName(off.event) === label ? t('moves.offForAll') : offWords(does, off));

const KEEPS = { fights: 'moves.keepFights', bugs: 'moves.keepBugs' };
function inMode({ place: { id }, does, me }, mode, row) {
  if (row.heading || row.gone || row.run || row.own?.isNew) return row;
  const name = row.one ? null : tickOfRow(me.design, row);
  // (Whether it sleeps is called by its tick, also where the row says how: a link finds it by that.)
  if (name === 'does:nap') row = { ...row, id: 'nap' };
  if (!name) {
    const off = row.one ? null : offWithout(does, mode, { id, row });
    return off ? { ...row, on: false, off, words: null } : row;
  }
  const { kind, on, off, mark, keeps, why } = rowIn(does, mode, { id, name }), its = { ...row, on, mark, isTicked: kind === 'switch', isSwitch: kind === 'switch', toggle: null, locked: null, shut: null };
  if (kind === 'switch') {
    // (What has no arms for it stays as it is, whatever is switched.)
    const locked = on && keeps.length ? t(keeps.length > 1 ? 'moves.keepOne' : KEEPS[keeps[0]]) : row.ready ? row.locked : null;
    return { ...its, locked, shut: locked, toggle: to => press(does, id, mode, { name, label: row.label }, to) };
  }
  if (kind === 'off') return { ...its, off, words: null };
  // (None of its own there: an attack for bugs alone gives way to the one somebody drew for those.)
  return { ...its, instead: null, words: why === 'cannot' && name.startsWith('attack:') ? t('moves.own.instead') : row.words };
}

// ---------- which of them stand there ----------
// How many places of a row each takes.
const placesOf = row => (row.special ? 2 : 1);
// What is chosen stands first: whether it sleeps and how, their own, what was ticked by hand, then whatever else is on. That order stays until the page is left, so nothing moves away from under the
// pointer: what somebody makes meanwhile comes first, and what was deleted keeps its place.
const rankOf = row => (row.tick ? 0 : row.on && (row.own || (row.one && row.as !== 'pointer')) ? 1 : row.gone || row.own ? 2 : row.on && row.mark ? 3 : row.on ? 4 : 5);
function inOrder({ place }, mode, group) {
  const order = place.still(`moves:${mode} ${group.key}`, () => []), isFirst = !order.length, rows = group.rows.filter(row => !row.heading);
  const fresh = rows.filter(row => !order.includes(idOf(row))).sort((a, b) => rankOf(a) - rankOf(b)), theirs = row => !isFirst && (row.own || row.gone);
  order.unshift(...fresh.filter(theirs).map(idOf));
  order.push(...fresh.filter(row => !theirs(row)).map(idOf));
  return rows.sort((a, b) => order.indexOf(idOf(a)) - order.indexOf(idOf(b)));
}
// All of them: where there are words over some of them, or some are for other moments than others, in that order.
function allOf(at, mode, group) {
  if (group.rows.some(row => row.heading)) return group.rows;
  const rows = inOrder(at, mode, group), moments = [...new Set(group.rows.map(row => row.when).filter(Boolean))];
  if (!group.drawn || moments.length < 2) return rows;
  return [...rows.filter(row => !row.when), ...moments.flatMap(when => [{ id: `when:${when}`, heading: when }, ...rows.filter(row => row.when === when).map(row => ({ ...row, when: null }))])];
}

// One group: its name, and one row of tiles. "All" opens the rest of it there. How many a row has is the window's (COLUMNS in ../css/moves-modes.js), so each
// tile says in which it has no more room.
function section(at, mode, group, tiles) {
  const { place, does } = at, fold = foldOf(group), all = group.rows.filter(row => !row.heading), room = group.make ? 1 : 0, places = all.reduce((sum, row) => sum + placesOf(row), room);
  const isMore = places > COLUMNS[0], isOpen = isMore && place.isOpen(fold), n = all.filter(row => !row.gone).length, label = t('editor.itself.all', { n });
  let rows = allOf(at, mode, group);
  if (!isOpen) {
    let used = room;
    rows = inOrder(at, mode, group).map(row => { used += placesOf(row); return { ...row, past: COLUMNS.filter(columns => used > columns) }; }).filter(({ past }) => past.length < COLUMNS.length);
    rows = rows.map(({ past, ...row }) => ({ ...row, cls: past.map(columns => `past-${columns}`).join(' ') }));
  }
  const open = isMore && btn([label, icon('open', isOpen ? 'up' : 'down')], ({ currentTarget }) => { does.fold(fold); does.reveal(currentTarget.closest('section')); },
    { focus: fold, kind: cls('small all', ...COLUMNS.filter(columns => places > columns).map(columns => `more-${columns}`)), 'aria-expanded': String(isOpen), 'aria-label': `${group.title}: ${label}` });
  return h('section', { key: group.key, class: cls('moves-of', `takes-${Math.min(places, COLUMNS.at(-1))}`, group.lines?.length && 'says'), 'data-part': group.title },
    h('div', { class: 'moves-head', key: 'head' }, h('h2', { key: 'title' }, group.title), group.off?.link, open), linesOver(group.lines), tiles({ ...group, rows }));
}
// The same as a list that opens: there is room for all of them.
export const listed = (at, mode, group) => ({ ...group, rows: allOf(at, mode, group) });
