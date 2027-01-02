// The tab Moves of a companion's page: everything it does, in groups (moves-list.js). A click on a move plays it, its check mark says
// whether it does it by itself. Two ways to show them, as somebody likes it better (`moves` in ui/theme.js): each move a tile with a
// still picture, or a row for each group that opens. And its Activity, which stands beside the tabs while this one is open.
// Where a person can change the modes its marks are the switches of a mode (`byMode`: moves-modes.js).
import { isSwitched } from '../../../engine/play-moments.js';
import { keepsStill } from '../../../engine/activity.js';
import { asChosen, wornOf } from '../../../engine/settings.js';
import { LEVELS, levelForAll, levelName, skinName } from '../../content.js';
import { radioKeys } from '../../dom.js';
import { t } from '../../strings.js';
import { changeable } from '../mode-ticks.js';
import { modeName, modeOption, notInMode, screenChoice, stillInMode } from '../modes.js';
import { btn, check, fold, hinted, icon, note, value } from '../parts.js';
import { stillsOf } from '../stills.js';
import { h, kept } from '../tree.js';
import { movesOf, pressed } from './moves-list.js';
import { listed, movesByMode } from './moves-modes.js';
import { goesOn, isNamed, linesOver, menuOf, nameField, newOne, showMore, undoOf, withOwn } from './moves-own.js';

export function moves(place, does) {
  const { id } = place, { runtime } = does, me = runtime.inspect.all[id];
  if (!runtime.isReady(id)) return loading(place, does);
  const isByMode = changeable(does), { groups: all, lines } = withOwn({ place, does, me, byMode: isByMode }, movesOf(runtime, me, does.host.rows(me), { byMode: isByMode }));
  const byMode = isByMode ? movesByMode({ place, does, me }, all) : null, at = { place, does, me, byMode }, groups = byMode?.groups ?? all, them = does.look.moves === 'groups' ? asGroups(at, groups) : asTiles(at, groups);
  if (byMode) return [byMode.heading, linesOver(lines), them];
  const still = does.modes ? stillInMode(does, id) : keepsStill(asChosen(me));
  return [still ? note({ key: 'still', text: t(does.modes ? 'moves.still' : 'one.still') }) : null, linesOver(lines), them];
}

// A host can bring what a companion does only when it's asked for: that is now.
function loading(place, does) {
  const { id } = place, now = place.still('moves:asked', () => ({ isAsked: false, hasFailed: false }));
  if (!now.isAsked) {
    Object.assign(now, { isAsked: true, hasFailed: false });
    does.runtime.ready([id]).catch(error => { console.error(error); now.hasFailed = true; does.redraw(); });     // (that it's here the runtime says itself)
  }
  // The alert is there before the answer, and empty again for another try.
  return h('div', { key: 'loading', class: now.hasFailed ? 'note' : 'loading' },
    h('p', { key: 'error', role: 'alert' }, now.hasFailed ? t('moves.failed') : null),
    now.hasFailed ? btn(t('tryAgain'), () => { now.isAsked = false; does.redraw(); }, { focus: 'moves:again' }) : h('p', { role: 'status' }, t('loading')));
}

// ---------- one move ----------
// What stays on the tile of one that couldn't be played, by the move, until the page is left or it's played again.
const whys = place => place.still('moves:whys', () => new Map()), moveOf = ({ id, key }) => `${id} ${key}`;
const isNow = ({ place, does }, { key, how }) => !!key && does.isPlaying(place.id, key, how);
export function wordsOf({ place, does, byMode }, row) {
  const refusal = whys(place).get(moveOf(row));
  if (refusal) return refusal;
  if (row.key && does.cannotShow(place.id, row.key)) return t('moves.noPreview');
  if (byMode || row.run || row.own?.isNew || row.own?.isChanged || (row.words && !row.special)) return row.words ?? null;
  let what = row.id;
  if (row.own) what = isSwitched(row.as) ? row.key : row.as;
  if (row.ready) what = ['idle', 'travel'].includes(row.as) ? row.ready.id : row.key === 'bed' ? 'bed' : row.as;
  return notInMode(does, place.id, what) ?? row.words ?? null;
}

async function play({ place, does, byMode }, row) {
  const { key, run, how, show, isDone } = row;
  byMode?.pressed();
  if (run) { run(); return; }
  const { id } = place, why = whys(place), isAgain = does.isPlaying(id, key, how), its = show && !isAgain ? show() : null;
  // (The picture shows it whatever is chosen. The screen only what the companion does by now.)
  if (its && (!its.design || its.text || !(does.lives || isDone))) { does.say(its.text ?? t('showFailed')); return; }
  // (It plays on the screen then, which the menu may cover: so it's said.)
  if (does.cannotShow(id, key) && !isAgain) does.say(t('moves.onScreen'));
  why.delete(moveOf(row));
  const answer = await does.play(id, key, how, its?.design);
  if (answer.played || answer.reason === 'replaced') return;
  if (answer.reason === 'skin') {
    const me = does.runtime.inspect.all[id];
    if (me) { does.say(does.around.ownMoves?.isLeftOut(me, how?.own) ? t('moves.own.leftOut') : t('moves.own.notIn', { skin: skinName(me.design, wornOf(me).skin) })); return; }
  }
  const [says, stays] = whyNot(answer);
  if (stays) why.set(moveOf(row), stays);
  does.say(says);
}
// Why not: what is said, and the few words there is room for on its tile. (In the picture it's the picture that has no room for it.)
function whyNot({ reason, inPicture }) {
  if (reason === 'partner') return [t('moves.needsOther'), t('moves.needsOther')];
  if (inPicture && ['room', 'nothing'].includes(reason)) return [t('moves.onScreen'), t('moves.noPreview')];
  return [t(!inPicture && ['room', 'paused'].includes(reason) ? `reason.${reason}` : 'showFailed')];
}
const player = (at, row, words) => ({ type: 'button', key: 'play', 'data-focus': row.focus ?? (row.key ? `show:${row.id}:${row.key}` : row.id), 'aria-pressed': String(isNow(at, row)), 'aria-label': [`${t('showMe')}: ${row.label}`, row.spokenWhen ?? row.own?.when ?? row.when, words].filter(Boolean).join('. '), onclick: () => play(at, row) });
const moment = row => row.when ? h('small', { class: 'when', key: 'when' }, row.when) : null;
const named = row => (row.special ? [icon('special'), row.label] : row.label);
// (own, one, toggle: moves-own.js)
const hasMark = row => !row.own?.isNew && (row.isSwitch || row.toggle);
function checkOf({ place, does, me, byMode }, row, tabindex) {
  if (row.own?.isNew) return goesOn(row);
  if (row.instead !== undefined) return row.instead;         // (what is off, in the place of a switch that can't say it's on)
  if (!hasMark(row)) return null;
  const label = row.spokenWhen ? `${row.label}, ${row.spokenWhen}` : row.label;
  // (How it plays with the pointer is a choice like how it sleeps, where whether it does has a switch of its own beside it.)
  const mark = check({ focus: `does:${row.id}`, key: 'check', on: row.on, one: row.one && (!!byMode || row.radio !== 'pointer'), tabindex, label, locked: row.own ? row.shut : row.locked, toggle: row.toggle ?? (on => does.set(place.id, { does: pressed(me, row, on) }, row.label)) });
  if (row.radio) mark.props['data-choice'] = row.radio;
  return mark;
}
// One stop for each moment, even when walking and hopping share a group.
function choices(group, kind, draw, does) {
  const stops = new Map(), slot = row => group.drawn ? row.as : group.key;
  for (const row of group.rows) if (row.one && hasMark(row) && (row.on || row.picked || !stops.has(slot(row)))) stops.set(slot(row), row);
  const props = stops.size ? { role: stops.size === 1 && !stops.has('pointer') ? 'radiogroup' : 'group', 'aria-label': group.title, onkeydown: radioKeys } : {};
  function item(row) {
    if (!row.one) return draw(row, null);
    return draw(group.drawn ? { ...row, radio: slot(row) } : row, stops.get(slot(row)) === row ? '0' : '-1');
  }
  const more = showMore(group, kind), add = newOne(group, kind, does);
  const buttons = more && add ? h('div', { class: 'new-pair', key: 'pair' }, more, add) : more ?? add;
  const below = group.below?.length ? group.below.map(item) : null;
  if (kind === 'row') return h('div', { class: 'inside', key: kind, ...props }, group.rows.map(item), buttons, below);
  return [h('div', { class: 'movetiles', key: kind, ...props }, group.rows.map(item), buttons),
    below && h('div', { class: 'movetiles plain below', key: 'below' }, below)];
}
const cls = (...names) => names.filter(Boolean).join(' ');

// ---------- as tiles ----------
function asTiles(at, groups) {
  const { place, does } = at, stills = stillsOf(place.id, does.redraw);
  const ready = groups.some(group => group.drawn) && does.around.ownMoves.pictures(at.me, groups.flatMap(group => group.rows.filter(row => row.ready)));
  const headed = row => h('p', { key: row.id, class: 'yours' }, row.heading);
  const goneTile = row => h('div', { key: row.id, class: 'movetile was' }, h('p', { key: 'text', title: row.gone.text }, row.gone.text), undoOf(row));
  function film(row) {
    const other = at.byMode?.stands() ?? null;
    if (row.ready) return kept('film', ready.get(row.id));
    if (row.own) {
      const canvas = row.still();
      return canvas ? kept('film', canvas) : other;
    }
    if (!stills) return other;
    const place = stills.at(row.key);
    return place === null ? other : h('i', { class: 'film', key: 'film', style: { 'background-image': `url("${stills.src}")`, '--at': place } });
  }
  function tile(row, tabindex) {
    if (row.heading) return headed(row);
    if (row.gone) return goneTile(row);
    const pictured = at.byMode || stills || (ready && (row.ready || row.own));
    const isTyped = isNamed(at, row), words = wordsOf(at, row), now = isNow(at, row), mark = icon(now ? 'stop' : 'play'), small = words ? h('small', {}, words) : null;
    return hinted({ key: row.id, class: cls('movetile', ready && !pictured && 'plain', !row.on && !row.own?.isNew && 'off', now && 'now', row.special && 'special', row.own && 'own', isTyped && 'typed', row.cls), ...at.byMode?.hovers(row) },
      isTyped && !pictured ? null : h('button', { ...player(at, row, words), class: 'play-tile' },
        pictured ? h('span', { class: 'still', key: 'still' }, film(row), mark) : null,
        isTyped ? null : h('span', { class: 'name', key: 'name' }, pictured ? null : mark, h('span', {}, named(row), pictured ? null : [moment(row), small])),
        pictured && !isTyped ? [moment(row), small] : null),
      isTyped ? nameField(at, row) : null, checkOf(at, row, tabindex), row.own ? menuOf(at, row) : null);
  }
  const tiles = group => choices(group, 'tile', tile, does);
  if (at.byMode) return h('div', { key: 'tiles', class: 'moves-tiles in-modes' }, groups.map(group => at.byMode.section(group, tiles)));
  return h('div', { key: 'tiles', class: cls('moves-tiles', !stills && !ready && 'plain') }, groups.map(group => (group.key === 'basics'
    ? h('section', { key: group.key, class: 'moves-of all', 'data-part': group.title }, head(at, group, { kind: 'fold' }), place.isOpen(keyOf(group)) ? tiles(group) : null)
    : h('section', { key: group.key, class: cls('moves-of', group.lines?.length && 'says'), 'data-part': group.title }, h('h2', { key: 'title' }, group.title), linesOver(group.lines), tiles(group)))));
}

// ---------- as groups ----------
const allRows = group => group.below?.length ? [...group.rows, ...group.below] : group.rows;
const keyOf = ({ key }) => `moves:${key}`;
// The moves that a group's row is about: how many there are is counted among them, and named are those that are on. What it always does is
// one of them, one that can't come as long as something else is off, and of several of which only one can be on, that one.
const toldOf = group => allRows(group).filter(row => !row.heading && !row.gone && (row.on || row.off || (hasMark(row) && !row.one)));
// What opens and closes a group, and says what is on in it while it's closed (not the basics: that is nearly everything there is).
// alone: the others are closed when it opens.
function head({ place, does }, group, { kind, alone = [] }) {
  const focus = keyOf(group), row = fold(does, { focus, title: group.title, says: group.key === 'basics' ? '' : group.off ? group.off.words : toldOf(group).filter(({ on }) => on).map(({ label }) => label).join(', '), kind });
  const onclick = event => { const section = event.currentTarget.closest('section'); for (const other of alone) if (other !== group) place.fold(keyOf(other), false); does.fold(focus); does.reveal(section); };
  return { ...row, props: { ...row.props, onclick } };
}
function asGroups(at, groups) {
  const { place } = at;
  function inside(row, tabindex) {
    if (row.heading) return h('p', { key: row.id, class: 'yours' }, row.heading);
    if (row.gone) return h('div', { key: row.id, class: 'move was' }, h('p', { key: 'text' }, row.gone.text), undoOf(row));
    const words = wordsOf(at, row), now = isNow(at, row);
    return hinted({ key: row.id, class: cls('move', row.special && 'special'), ...at.byMode?.hovers(row) }, isNamed(at, row) ? nameField(at, row) : h('button', { ...player(at, row, words), class: cls('play', now && 'now', !row.on && !row.own?.isNew && 'off') }, icon(now ? 'stop' : 'play'), h('span', { class: 'name' }, named(row), moment(row), words ? h('small', {}, words) : null)),
      row.own ? h('span', { key: 'does', class: 'move-does' }, menuOf(at, row), checkOf(at, row, tabindex)) : checkOf(at, row, tabindex));
  }
  return h('div', { key: 'groups', class: 'box groups' }, groups.map(group => {
    const row = head(at, group, { kind: 'grouprow', alone: groups }), told = toldOf(group), hasSwitches = told.some(move => hasMark(move) && !move.one), isOpen = place.isOpen(keyOf(group));
    if (!group.hasReady && hasSwitches && !group.off) row.children = [...row.children, h('span', { class: 'count' }, t('moves.count', { n: told.filter(({ on }) => on).length, m: told.length }))];
    return h('section', { key: group.key, 'data-part': group.title, class: isOpen ? 'open' : null }, row, linesOver(group.lines), isOpen ? [group.off ? h('p', { key: 'off', class: 'what-off' }, group.off.link) : null, choices(at.byMode ? listed(at, at.byMode.mode, group) : group, 'row', inside, at.does)] : null);
  }));
}

// ---------- beside the tabs ----------
export function activity(place, does) {
  if (place.tab !== 'moves') return null;
  if (does.modes) {
    const { modes } = does, label = t('everyone.mode');
    const same = t('moves.sameAsEveryone', { level: modeName(screenChoice(does)) });
    return h('div', { class: 'aside', key: 'mode' }, label, value(does, {
      focus: 'mode', label, now: modes.of(place.id), repick: true,
      options: [[null, same], null, ...['ambient', 'relaxed', 'lively', 'still'].map(modeOption)],
      // (Then it's that one whose switches are to be seen.)
      pick: mode => { if (place.mode) place.turn({ mode: null }); modes.setOf(place.id, mode); },
    }));
  }
  const { id } = place, { runtime } = does, says = level => [level, levelName(level), t(`moves.level.${level}`)];
  return h('div', { class: 'aside', key: 'activity' }, t('moves.activity'), value(does, { focus: 'level', label: t('moves.activity'), now: runtime.getCompanion(id).activity ?? null,
    options: [[null, t('moves.sameAsEveryone', { level: levelName(levelForAll(runtime.getOptions())) })], null, ...LEVELS.map(says)],
    pick: level => does.set(id, { activity: level }, t('moves.activity')) }));
}
