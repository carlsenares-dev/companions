// Somebody's own animations on the tab Moves (../own-moves.js knows of them, and only some hosts have it): each stands in the group of its
// moment as a row like the companion's own moves (moves-list.js), with a small menu of what else can be done with it; and every group that
// can have some has the way to a new one. moves.js draws all of that, as tiles or as rows.
import { ability } from '../../../engine/abilities.js';
import { tr } from '../../../engine/i18n.js';
import { ATTACKS, SLEEPS, WALKS } from '../../content.js';
import { readyTravel } from '../../../engine/catalog.js';
import { sentences, t } from '../../strings.js';
import { beginName, isNamed as isNamedNow, nameField as fieldFor } from '../naming.js';
import { btn, icon, more, note, saveItem } from '../parts.js';
import { h } from '../tree.js';

// What the companion does by itself where there is one for each moment. (Of several attacks each has a switch of its own.)
const USUAL = ['walk', 'sleep', 'attack'];

// The groups of moves-list.js with theirs in them, without those that have nothing. What a row can have besides what is said there:
//   focus       the key of its Show me's button
//   how, show() for does.play: which one plays, and the design in which it can be seen, { design, text }
//   isDone      whether it can be seen on the screen, too: false when its companion doesn't do it now
//   toggle(on)  what its mark does. one: a round one, one of these counts
//   own         what can be done with it: rowOf in ../own-moves.js
//   gone        { text, undo }: it was deleted, and this stands in its place
//   heading     no move, only words over the ones that come after it
// and a group: lines, what there is to say over it; make(key), the way to a new one; full, why there can't be one more.
// Gives { groups, lines }, lines: what there is to say over all of them.
// byMode: for a page that shows the switches of a mode (moves-modes.js), which gets all there is at once, in `rows`. Where somebody's own animations give
// a choice of how it sleeps, whether it does has a row of its own there.
export function withOwn({ does, me, place, byMode = false }, groups) {
  const its = does.around.ownMoves?.about(me, { byMode }) ?? null;
  if (!its) return { groups: groups.filter(({ rows }) => rows.length), lines: [] };
  const join = group => {
    if (its.moments && group.key === 'basics' && !byMode) {
      const travel = groups.find(one => one.key === 'travel').rows.filter(row => row.general);
      return { ...group, rows: [...group.rows.filter(row => row.id !== 'bed'), ...travel] };
    }
    return group.moments.length ? joined(group, its, me, place, does, byMode) : group;
  };
  return { lines: its.unreadable, groups: groups.map(join).filter(({ rows, below, make, lines }) => rows.length || below?.length || make || lines?.length) };
}
function joined(group, its, { design }, place, does, byMode) {
  const usual = group.rows.find(({ id }) => USUAL.includes(id));
  const own = its.of(group.moments, usual?.label ?? group.title), { lines, make, full, available } = own;
  const usualMoment = usual?.id === 'walk' && available.includes('fly') ? 'fly' : usual?.id;
  const theirs = own.rows.map(row => {
    if (row.gone) return row;
    const one = its.moments ? !!its.moments.find(moment => moment.as === row.as && !moment.several && moment.tiles.length) : row.as === usualMoment;
    return { ...row, id: row.local, full, focus: `own:${row.local}`, own: row, when: group.moments.length > 1 ? row.when : null, one, isSwitch: !!row.does.turn,
      toggle: row.does.turn ?? (on => own.pick(row.as, on ? row : null)) };
  });
  if (its.moments) return drawn({ ...group, lines, make, available, full }, its, theirs, design, place, does, byMode);
  const attacks = theirs.filter(row => row.as === 'attack');
  const plain = { how: { own: null }, show: own.show, isDone: false };
  const trips = own.tripsFull && !byMode ? readyTravel(design) : [];      // (the general ways aren't among the twelve)
  const rows = group.rows.flatMap(row => {
    if (trips.includes(row.id) && !row.on && !row.locked) return { ...row, locked: t('editor.twelve') };
    if (row.id === 'pointer' && own.isPicked('pointer')) return { ...row, ...plain };
    if (row === usual && own.isChoice(usualMoment)) {
      const picked = own.isPicked(usualMoment);
      const its = { ...row, on: !picked, one: true, toggle: () => own.pick(usualMoment, null), ...(picked && plain) };
      return byMode && row.id === 'sleep' ? [naps(row), its] : its;
    }
    return !usual && row.id.startsWith('attack.') && attacks.some(one => one.isDone) ? { ...row, words: row.words ?? t('moves.own.onlyFights') } : row;
  });
  const extra = !usual && attacks.length
    ? [...theirs.filter(row => row.as === 'fight'), { id: 'yours', heading: t('moves.own.yours') }, ...attacks, ...theirs.filter(row => row.as !== 'attack' && row.as !== 'fight')] : theirs;
  return { ...group, rows: [...rows, ...extra], lines, make, available, full };
}

// (Whether it sleeps at all, beside how it does.)
const naps = row => ({ ...row, id: 'nap', label: t('moves.naps'), tick: 'does:nap' });

const styles = { walk: WALKS, sleep: SLEEPS, attack: ATTACKS };
function nameOf(key) {
  const [kind, as, id] = key.split('.');
  if (kind === 'editor') return t(key);
  return tr(key, kind === 'style' ? styles[as][id] : ability(as)?.label ?? as);
}

// All the person's animations first. The usual rows and switches for
// these same moves give way to the choices in the file.
function drawn(group, its, own, design, place, does, byMode) {
  const moments = its.moments.filter(row => group.moments.includes(row.as));
  const sleeps = byMode && group.rows.find(({ id }) => id === 'sleep');
  const below = group.rows.filter(row => (byMode || (!row.general && row.id !== 'pointer')) && !USUAL.includes(row.id)
    && !design.moves?.idle?.includes(row.id) && !design.moves?.travel?.includes(row.id) && !row.id.startsWith('attack.'));
  const focus = `more:${design.id}:${group.key}`;
  const view = place.here(focus, () => ({ open: false, kept: new Set(), end() {} }));
  const rows = [...own];
  let first = null;
  // A walk can still be in the file after the companion began to float.
  const gone = own.filter(row => row.on && !row.isDone && !moments.some(moment => moment.as === row.as));
  for (const { as, tiles, fallback, several } of moments) {
    const here = own.filter(row => row.as === as && row.on), resting = here.some(row => row.own?.on && !row.isDone);
    const instead = [...here.filter(row => row.isDone).map(row => row.label), ...fallback.map(nameOf)];
    const until = t('editor.untilThen', { move: instead.join(', ') || t(several && as === 'idle' ? 'editor.noMoves' : 'editor.fliesItself') });
    if (resting || (gone.length && ['walk', 'fly'].includes(as))) group.lines.push({ key: 'instead ' + as, text: until });
    for (const tile of tiles) {
      // (Each of the general ways has its own switch there.)
      if (byMode && tile.id === 'general') continue;
      const id = `ready:${design.id}:${as}:${tile.id ?? 'plain'}`;
      if (!byMode && !view.open && !tile.on && !view.kept.has(id)) { first ??= id; continue; }
      const label = nameOf(tile.nameKey), action = its.ready(tile, label);
      // A switch turned off here stays under the person's finger.
      if (!byMode && !view.open && several && tile.on) {
        const { toggle } = action;
        action.toggle = on => { if (!on) view.kept.add(id); return toggle(on); };
      }
      const waits = tile.needs && t('editor.waits.' + tile.needs, { move: label });
      const needs = ['arms', 'wideArms', 'legs'].includes(tile.needs) ? t('editor.lacks.' + tile.needs) : waits;
      const locked = needs || (byMode && several ? null : tile.stays && t('editor.stays')) || (tile.id === 'general' && tile.plays && t('editor.fliesItself')) || null;
      if (tile.on && needs) group.lines.push({ key: id, text: sentences(waits, until) });
      rows.push({ id, label, as, focus: 'show:' + id, key: tile.key, how: { ready: id }, ready: tile, one: !several,
        on: tile.on, isDone: tile.plays, locked,
        words: needs || (tile.stays && locked) || action.blocked || null, ...action, ...(needs && { run: () => does.say(needs) }) });
    }
  }
  for (const row of rows) if (row.as === 'pointer' && !row.gone && !row.isNew) {
    row.picked = row.on;
    if (byMode) continue;
    row.on = row.picked && its.pointerOn && !its.pointerOff;
    if (its.pointerOff) {
      row.words = its.pointerOff;
      row.shut = row.locked = its.pointerOff;
    }
  }
  const reveal = first && { focus, open() { view.open = true; does.goTo('show:' + first); } };
  const hasReady = moments.some(moment => moment.tiles.length);
  if (byMode) return { ...group, drawn: true, hasReady, rows: [...(sleeps ? [hasReady || own.length ? naps(sleeps) : sleeps] : []), ...below, ...byMoment(group.moments, rows, false)] };
  return { ...group, drawn: true, hasReady,
    rows: byMoment(group.moments, rows, view.open), reveal, below };
}

// Only distinguish moments that actually have something to show.
function byMoment(moments, rows, open) {
  const present = moments.filter(as => rows.some(row => (row.as ?? 'idle') === as));
  const title = as => t('editor.when.' + as);
  for (const row of rows) {
    row.spokenWhen = moments.length > 1 && row.as ? title(row.as) : null;
    row.when = !open && present.length > 1 ? row.spokenWhen : null;
  }
  if (!open || present.length < 2) return rows;
  return present.flatMap(as => [{ id: 'when:' + as, heading: title(as) }, ...rows.filter(row => (row.as ?? 'idle') === as)]);
}

// ---------- what stands on one of theirs ----------
export const isNamed = ({ place }, row) => !!row.own?.does.rename && isNamedNow(place, row.id);
export const nameField = (ctx, row) => fieldFor(ctx, { id: row.id, focus: `own:name:${row.id}`, back: row.focus, name: row.label, label: t('moves.own.renameOne', { name: row.label }), rename: row.own.does.rename });
// Its small menu, and on one that isn't finished the way back into the editor, where the others have their mark.
export function menuOf({ place, does }, row) {
  const { does: can, isNew, locked, local: id } = row.own, key = `own:more:${id}`;
  return more(does, { focus: key, label: t('moves.own.more', { name: row.label }), items: [
    [t(isNew ? 'made.continue' : 'editor.own.change'), () => can.change(key), locked],
    ...(can.discard ? [[t(isNew ? 'made.discard' : 'moves.own.dropChanges'), can.discard]] : []),
    ...(can.rename ? [[t('moves.own.rename'), () => beginName({ place, does }, id, `own:name:${id}`, can.rename)]] : []),
    ...(can.copy ? [[t('editor.copy'), can.copy, row.full]] : []),
    ...(can.save ? [saveItem(does, row.own)] : []),
    ...(can.remove ? [null, [t('made.delete'), can.remove]] : []),
  ] });
}
export function goesOn(row) {
  const { does: can, locked, local: id } = row.own, key = `own:open:${id}`, label = t('made.continueWith', { name: row.label });
  return h('button', { type: 'button', key: 'check', 'data-focus': key, class: 'goes-on', 'aria-label': label, title: locked ?? label, 'aria-disabled': locked ? 'true' : null, onclick: () => { if (!locked) can.change(key); } }, icon('change'));
}
// What stands in the place of one that was deleted.
export const undoOf = ({ gone: { undo } }) => (undo ? btn([icon('undo'), t('undo')], undo.does, { focus: undo.focus, kind: 'undo' }) : null);
export function showMore({ title, reveal }, kind) {
  if (!reveal) return null;
  const { focus, open } = reveal, label = t('moves.own.more', { name: title }), words = t('editor.moreMoves');
  if (kind === 'row') return btn(words, open, { focus, kind: 'small new', 'aria-label': label });
  return h('button', { type: 'button', key: focus, 'data-focus': focus, class: 'movetile add', 'aria-label': label, onclick: open }, icon('more'), h('span', {}, words));
}
// The way to a new one. kind: 'tile' or 'row'.
export function newOne({ key, title, make, available, full }, kind, does) {
  if (!make) return null;
  const focus = `moves:new:${key}`, label = t('moves.own.newIn', { group: title }), words = [icon('plus'), h('span', {}, t('moves.own.new'))];
  function button(props) {
    if (kind === 'row') return btn(words, props.onclick, { focus, kind: 'small new', locked: full, 'aria-label': label, ...(!full && { title: label }), ...props });
    return h('button', { type: 'button', key: focus, 'data-focus': focus, class: full ? 'movetile add locked' : 'movetile add', 'aria-label': label, title: full ?? label, 'aria-disabled': full ? 'true' : null, ...props }, words);
  }
  if (full || available.length === 1) return button({ onclick: full ? null : () => make(focus, available[0]) });
  return more(does, { focus, label, button, items: available.map(as => [t(`editor.when.${as}`), () => make(focus, as)]) });
}
export const linesOver = (lines = []) => lines.map(line => note(line));
