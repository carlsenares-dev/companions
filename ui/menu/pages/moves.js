// The tab Moves of a companion's page: everything it does, in groups (moves-list.js). A click on a move plays it, its check mark says
// whether it does it by itself. Two ways to show them, as somebody likes it better (`moves` in ui/theme.js): each move a tile with a
// still picture, or a row for each group that opens. And its Activity, which stands beside the tabs while this one is open.
import { keepsStill } from '../../../engine/activity.js';
import { asChosen } from '../../../engine/settings.js';
import { LEVELS, levelName } from '../../content.js';
import { t } from '../../strings.js';
import { check, fold, icon, note, value } from '../parts.js';
import { stillsOf } from '../stills.js';
import { h } from '../tree.js';
import { movesOf, pressed } from './moves-list.js';

export function moves(place, does) {
  const { id } = place, { runtime } = does, me = runtime.inspect.all[id];
  if (!runtime.isReady(id)) return loading(place, does);
  const groups = movesOf(runtime, me, does.host.rows(me)).filter(({ rows }) => rows.length), at = { place, does, me };
  return [keepsStill(asChosen(me)) ? note({ key: 'still', text: t('stillActions') }) : null, does.look.moves === 'groups' ? asGroups(at, groups) : asTiles(at, groups)];
}

// A host can bring what a companion does only when it's asked for: that is now.
function loading(place, does) {
  const { id } = place, now = place.still('moves:asked', () => ({ isAsked: false, hasFailed: false }));
  if (!now.isAsked) {
    Object.assign(now, { isAsked: true, hasFailed: false });
    does.runtime.ready([id]).catch(error => { console.error(error); now.hasFailed = true; does.redraw(); });     // (that it's here the runtime says itself)
  }
  if (!now.hasFailed) return h('p', { key: 'loading', class: 'loading', role: 'status' }, t('loadingMoves'));
  return note({ key: 'failed', text: t('moves.failed'), buttons: [{ focus: 'moves:again', text: t('tryAgain'), does: () => { now.isAsked = false; does.redraw(); } }] });
}

// ---------- one move ----------
// What stays on the tile of one that couldn't be played, by its key, until the page is left or it's played again.
const whys = place => place.still('moves:whys', () => new Map());
const isNow = ({ place, does }, { key }) => !!key && does.isPlaying(place.id, key);
const wordsOf = ({ place, does }, { key, words = null }) => whys(place).get(key) ?? (key && does.cannotShow(place.id, key) ? t('moves.noPreview') : words);

async function play({ place, does }, { key, run }) {
  if (run) { run(); return; }
  const { id } = place, why = whys(place);
  // (It plays on the screen then, which the menu may cover: so it's said.)
  if (does.cannotShow(id, key) && !does.isPlaying(id, key)) does.say(t('moves.onScreen'));
  why.delete(key);
  const answer = await does.play(id, key);
  if (answer.played || answer.reason === 'replaced') return;
  const [says, stays] = whyNot(answer);
  if (stays) why.set(key, stays);
  does.say(says);
}
// Why not: what is said, and the few words there is room for on its tile. (In the picture it's the picture that has no room for it.)
function whyNot({ reason, inPicture }) {
  if (reason === 'partner') return [t('moves.needsOther'), t('moves.needsOther')];
  if (inPicture && ['room', 'nothing'].includes(reason)) return [t('moves.onScreen'), t('moves.noPreview')];
  return [t(!inPicture && ['room', 'paused'].includes(reason) ? `reason.${reason}` : 'showFailed')];
}
const player = (at, row, words) => ({ type: 'button', key: 'play', 'data-focus': row.key ? `show:${row.id}:${row.key}` : row.id, 'aria-pressed': String(isNow(at, row)), 'aria-label': [`${t('showMe')}: ${row.label}`, words].filter(Boolean).join('. '), onclick: () => play(at, row) });
const named = row => (row.special ? [icon('special'), row.label] : row.label);
const checkOf = ({ place, does, me }, row) => (row.isSwitch ? check({ focus: `does:${row.id}`, key: 'check', on: row.on, label: row.label, locked: row.locked, toggle: on => does.set(place.id, { does: pressed(me, row, on) }, row.label) }) : null);
const cls = (...names) => names.filter(Boolean).join(' ');

// ---------- as tiles ----------
function asTiles(at, groups) {
  const { place, does } = at, stills = stillsOf(place.id, does.redraw);
  function tile(row) {
    const words = wordsOf(at, row), now = isNow(at, row), mark = icon(now ? 'stop' : 'play'), small = words ? h('small', {}, words) : null, film = stills?.at(row.key) ?? null;
    return h('div', { key: row.id, class: cls('movetile', !row.on && 'off', now && 'now', row.special && 'special') },
      h('button', { ...player(at, row, words), class: 'play-tile' },
        stills ? h('span', { class: 'still', key: 'still' }, film === null ? null : h('i', { class: 'film', key: 'film', style: { 'background-image': `url("${stills.src}")`, '--at': film } }), mark, small) : null,
        h('span', { class: 'name', key: 'name' }, stills ? null : mark, h('span', {}, named(row), stills ? null : small))),
      checkOf(at, row));
  }
  const wide = rows => rows.reduce((n, row) => n + (row.special ? 2 : 1), 0);
  const tiles = rows => h('div', { class: 'movetiles', key: 'tiles' }, rows.map(tile));
  return h('div', { key: 'tiles', class: cls('moves-tiles', !stills && 'plain') }, groups.map(group => (group.key === 'basics'
    ? h('section', { key: group.key, class: 'moves-of all', 'data-part': group.title }, head(at, group, { kind: 'fold' }), place.isOpen(keyOf(group)) ? tiles(group.rows) : null)
    : h('section', { key: group.key, class: 'moves-of', 'data-part': group.title, style: { '--n': wide(group.rows), '--more': 0 } }, h('h2', {}, group.title), tiles(group.rows)))));
}

// ---------- as groups ----------
const keyOf = ({ key }) => `moves:${key}`;
// What opens and closes a group, and says what is on in it while it's closed. alone: the others are closed when it opens.
function head({ place, does }, group, { kind, alone = [] }) {
  const focus = keyOf(group), row = fold(does, { focus, title: group.title, says: group.rows.filter(({ on }) => on).map(({ label }) => label).join(', '), kind });
  const onclick = event => { const section = event.currentTarget.closest('section'); for (const other of alone) if (other !== group) place.fold(keyOf(other), false); does.fold(focus); does.reveal(section); };
  return { ...row, props: { ...row.props, onclick } };
}
function asGroups(at, groups) {
  const { place } = at;
  function inside(row) {
    const words = wordsOf(at, row), now = isNow(at, row);
    return h('div', { key: row.id, class: cls('move', row.special && 'special') }, h('button', { ...player(at, row, words), class: cls('play', now && 'now', !row.on && 'off') }, icon(now ? 'stop' : 'play'), h('span', { class: 'name' }, named(row), words ? h('small', {}, words) : null)), checkOf(at, row));
  }
  return h('div', { key: 'groups', class: 'box groups' }, groups.map(group => {
    const row = head(at, group, { kind: 'grouprow', alone: groups }), switches = group.rows.filter(({ isSwitch }) => isSwitch), isOpen = place.isOpen(keyOf(group));
    if (switches.length) row.children = [...row.children, h('span', { class: 'count' }, t('moves.count', { n: switches.filter(({ on }) => on).length, m: switches.length }))];
    return h('section', { key: group.key, 'data-part': group.title, class: isOpen ? 'open' : null }, row, isOpen ? h('div', { class: 'inside', key: 'inside' }, group.rows.map(inside)) : null);
  }));
}

// ---------- beside the tabs ----------
export function activity(place, does) {
  if (place.tab !== 'moves') return null;
  const { id } = place, { runtime } = does, says = level => [level, levelName(level), t(`moves.level.${level}`)];
  return h('div', { class: 'aside', key: 'activity' }, t('moves.activity'), value(does, { focus: 'level', label: t('moves.activity'), now: runtime.getCompanion(id).activity ?? null,
    options: [[null, t('moves.sameAsEveryone', { level: levelName(runtime.getOptions().activity) })], null, ...LEVELS.map(says)],
    pick: level => does.set(id, { activity: level }, t('moves.activity')) }));
}
