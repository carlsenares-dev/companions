// Everyone, where a person can change the modes: the animations by their size, calm, playful, big and epic. Each size has a switch and one
// row of tiles, and "All" opens the rest of it there, by companion. A tile's check mark is its tick in the mode the page shows, and its
// picture plays in the big one while the pointer or the keyboard's focus is on it. mode-ticks.js says what each of them shows and changes.
import { possible } from '../../../engine/catalog.js';
import { MODE_SIZES } from '../../../engine/mode-names.js';
import { companionName } from '../../content.js';
import { t } from '../../strings.js';
import { EVERYONE, listOf, press, pressSize, switchIn, tickOfRow } from '../mode-ticks.js';
import { exceptLink, isSaid, offLink, sharedOff, sizeName } from '../off-words.js';
import { btn, check, group, hinted, icon, sw } from '../parts.js';
import { pic } from '../pics.js';
import { stillsOf } from '../stills.js';
import { designOf, hovers, playAlone, pressed } from '../tile-plays.js';
import { attempt, h, kept } from '../tree.js';
import { movesOf } from './moves-list.js';
import { withOwn } from './moves-own.js';

const FIRST = 4;                             // so many stand in the one row (in a narrow window one less: css/everyone.js)
const keyOf = ({ target, name }) => (target === EVERYONE ? name : `${target} ${name}`);      // (what a link to one for everybody says: mode-ticks.js)
const whose = (does, target) => (target === EVERYONE ? t('everyone') : companionName(does.runtime.inspect.all[target].design));

export function sizes(place, does, mode) {
  const at = { place, does, mode, moves: new Map() };
  return group(t('editor.tab.moves'), MODE_SIZES.map(size => sizeOf(at, size)));
}

function sizeOf(at, size) {
  const { place, does, mode } = at, name = sizeName(size), { kind, on, off } = switchIn(does, mode, size), isNobodys = off?.what === 'nobody';
  const parts = isNobodys ? [] : listOf(does, mode, size), all = parts.flatMap(({ things }) => things), fold = `everyone:${size}`, isMore = all.length >= FIRST, isOpen = isMore && place.isOpen(fold);
  const first = isOpen ? [] : firstOf(at, size, parts);
  const waiting = parts.filter(({ isLoading }) => isLoading).map(({ target }) => target);
  // What is off for all of them is said once, beside the name. (Its own switch says what the size is.)
  const theirs = off ? null : sharedOff(does, all.map(({ state }) => state.off ?? null)), shared = theirs?.what === 'size' ? null : theirs;
  const open = isMore && btn([t('editor.itself.all', { n: all.length }), icon('open', isOpen ? 'up' : 'down')], ({ currentTarget }) => { does.fold(fold); does.reveal(currentTarget); },
    { focus: `all:${size}`, kind: `small all${all.length > FIRST || isOpen ? '' : ' narrow'}`, 'aria-expanded': String(isOpen), 'aria-label': `${name}: ${t('editor.itself.all', { n: all.length })}` });
  const head = hinted({ class: 'size-head', key: 'head' },
    h('h3', { class: 'name', key: 'name' }, name, size === 'epic' && !isNobodys && !shared ? h('small', {}, t('everyone.inFights')) : null, shared ? offLink(does, shared, `off:${size}`) : null),
    open,
    kind === 'switch' ? sw({ focus: `size:${size}`, on, label: name, toggle: to => pressSize(does, mode, { name: size, label: name }, to) }) : offLink(does, off, `size:${size}`));
  return h('section', { key: size, class: `size${isNobodys ? ' nobodys' : on ? '' : ' off'}`, 'data-part': name }, head,
    first.length ? h('div', { class: 'movetiles first', key: 'first' }, first.map(thing => tile(at, thing, { off: off ?? shared, isNamed: true }))) : null,
    !isOpen && waiting.length ? loading(at, waiting) : null,
    isOpen ? parts.map(({ target, things, isLoading }) => h('div', { class: 'theirs', key: `of ${target}`, role: 'group', 'aria-label': whose(does, target) }, h('h4', {}, whose(does, target)),
      isLoading ? loading(at, [target]) : h('div', { class: 'movetiles' }, things.map(thing => tile(at, thing, { off: off ?? shared }))))) : null);
}
// Which stand in the one row: what is for everybody, what was ticked by hand, then one of each companion in turn. The order stays until the
// page is left, so nothing moves away from under the pointer: who comes meanwhile stands at the end, who goes is missing.
function firstOf({ place, mode }, size, parts) {
  const order = place.still(`everyone:${mode} ${size}`, () => []), inTurn = turns(parts.map(({ things }) => things));
  const isFirst = ({ target, state }) => (target === EVERYONE ? 2 : state.mark && state.on ? 1 : 0);
  const fresh = inTurn.filter(thing => !order.includes(keyOf(thing))).sort((a, b) => isFirst(b) - isFirst(a));
  order.push(...fresh.map(keyOf));
  const here = new Map(inTurn.map(thing => [keyOf(thing), thing]));
  return order.filter(key => here.has(key)).slice(0, FIRST).map(key => here.get(key));
}
// (Each companion brings something that isn't there yet, as long as it has any: many do the same first.)
function turns(lists) {
  const left = lists.map(things => [...things]), all = [], seen = new Set();
  while (left.some(things => things.length)) for (const things of left) if (things.length) {
    const [one] = things.splice(Math.max(0, things.findIndex(({ label }) => !seen.has(label))), 1);
    seen.add(one.label);
    all.push(one);
  }
  return all;
}
// (A host can bring what a companion does only when it's asked for.)
function loading({ place, does }, ids) {
  const asked = place.still('everyone:asked', () => new Set()), fresh = ids.filter(id => !asked.has(id));
  for (const id of fresh) asked.add(id);
  if (fresh.length) does.runtime.ready(fresh).catch(error => console.error(error));
  return h('p', { class: 'loading', key: 'loading', role: 'status' }, t('loading'));
}

// ---------- one of them ----------
// off: what is said for all of them already.
function tile(at, thing, { off, isNamed = false }) {
  const { place, does, mode } = at, { target, name, label, state } = thing, key = keyOf(thing), shown = playOf(at, thing), who = whose(does, target), called = `${label}, ${who}`;
  const isNow = !!shown && does.isPlaying(shown.id, shown.key, shown.how), isSwitch = state.kind === 'switch';
  const says = state.kind === 'off' && state.off.what !== 'size' && !isSaid(does, state.off, off) ? offLink(does, state.off, `tick:${key}`) : null, but = exceptLink(does, state, `except:${key}`);
  return hinted({ key, class: `movetile${isSwitch && state.on && !state.exceptAll ? '' : ' off'}${isNow ? ' now' : ''}`, ...(shown && hovers(place, does, shown)) },
    h('button', { type: 'button', key: 'play', 'data-focus': `show:${key}`, class: 'play-tile', 'aria-pressed': String(isNow), 'aria-label': `${t('showMe')}: ${called}`, 'aria-disabled': shown ? null : 'true', onclick: () => shown && clicked(place, does, shown) },
      h('span', { class: 'still', key: 'still' }, film(at, shown, target), icon(isNow ? 'stop' : 'play')),
      h('span', { class: 'name', key: 'name' }, h('span', {}, label)),
      isNamed && !but ? h('small', { key: 'who' }, who) : null),
    isSwitch ? check({ focus: key, key: 'check', on: state.on, label: called, toggle: to => press(does, target, mode, { name, label }, to) }) : says, but);
}
// How one of them is shown, { id, key, how, row, design() }, or null where there is no Show me for it. What is for everybody is shown by
// the first who has a picture of it, else by the first who can.
function playOf(at, { target, name }) {
  const { does } = at, { runtime } = does;
  if (target !== EVERYONE) { const row = movesIn(at, target).get(name); return row?.key ? { id: target, key: row.key, how: row.how, row } : null; }
  let can = null;
  for (const id of does.onScreen()) {
    const me = runtime.inspect.all[id];
    if (!me) continue;
    const key = name === 'does:basketball' ? ['basketball.throw', 'basketball.catch'].find(part => possible(me.design, part)) : movesIn(at, id).get(name)?.key;
    if (!key) continue;
    const one = { id, key };
    if ((stillsOf(id, does.redraw)?.at(key) ?? null) !== null) return one;
    can ??= one;
  }
  return can;
}
// Its rows of the tab Moves by what they are called in a mode. Once for each drawing.
function movesIn({ place, does, moves }, id) {
  if (!moves.has(id)) {
    const me = does.runtime.inspect.all[id], named = new Map();
    for (const { rows } of attempt(() => withOwn({ place, does, me, byMode: true }, movesOf(does.runtime, me, [], { byMode: true })).groups, () => [])) for (const row of rows) {
      const name = tickOfRow(me.design, row);
      if (name && !named.has(name)) named.set(name, row);
    }
    moves.set(id, named);
  }
  return moves.get(id);
}
// Its still picture. Without one the companion stands there.
function film({ does }, shown, target) {
  const { all } = does.runtime.inspect, me = all[shown?.id ?? target];
  const own = shown?.row?.own ? shown.row.still() : shown?.row?.ready ? does.around.ownMoves.pictures(me, [shown.row]).get(shown.row.id) : null;
  if (own) return kept('film', own);
  const stills = shown && stillsOf(shown.id, does.redraw), at = stills?.at(shown.key) ?? null;
  if (at !== null) return h('i', { class: 'film', key: 'film', style: { 'background-image': `url("${stills.src}")`, '--at': at } });
  return me ? h('span', { class: 'stands', key: 'stands' }, pic(me, { w: 84, h: 44, even: 2.5 })) : null;
}

// ---------- shown in the big picture ----------
// By the pointer or the keyboard's focus as ../tile-plays.js says. By a click it plays to its end, or until the next click.
async function clicked(place, does, shown) {
  const { id, key, how } = shown;
  pressed(place);
  const isAgain = does.isPlaying(id, key, how), design = isAgain ? null : designOf(shown);
  if (design === undefined) { does.say(shown.row.show().text ?? t('showFailed')); return; }
  if (!isAgain && does.cannotShow(id, key)) does.say(t('moves.onScreen'));
  const { played, reason, inPicture } = await playAlone(does, { ...shown, design });
  if (played || reason === 'replaced') return;
  does.say(t(reason === 'partner' ? 'moves.needsOther' : inPicture && ['room', 'nothing'].includes(reason) ? 'moves.onScreen' : ['room', 'paused'].includes(reason) ? `reason.${reason}` : 'showFailed'));
}
