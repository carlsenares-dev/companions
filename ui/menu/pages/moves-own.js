// Somebody's own animations on the tab Moves (../own-moves.js knows of them, and only some hosts have it): each stands in the group of its
// moment as a row like the companion's own moves (moves-list.js), with a small menu of what else can be done with it; and every group that
// can have some has the way to a new one. moves.js draws all of that, as tiles or as rows.
import { readyTravel } from '../../../engine/catalog.js';
import { t } from '../../strings.js';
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
export function withOwn({ does, me }, groups) {
  const its = does.around.ownMoves?.about(me) ?? null;
  if (!its) return { groups: groups.filter(({ rows }) => rows.length), lines: [] };
  return { lines: its.unreadable, groups: groups.map(group => (group.moments.length ? joined(group, its, me) : group)).filter(({ rows, make, lines }) => rows.length || make || lines?.length) };
}
function joined(group, its, { design }) {
  const usual = group.rows.find(({ id }) => USUAL.includes(id));
  const own = its.of(group.moments, usual?.label ?? group.title), { lines, make, full, available } = own;
  const usualMoment = usual?.id === 'walk' && available.includes('fly') ? 'fly' : usual?.id;
  const theirs = own.rows.map(row => {
    if (row.gone) return row;
    const one = row.as === usualMoment;
    return { ...row, focus: `own:${row.id}`, own: row, when: group.moments.length > 1 ? row.when : null, one, isSwitch: !!row.does.turn,
      toggle: row.does.turn ?? (on => own.pick(row.as, on ? row : null)) };
  });
  const attacks = theirs.filter(row => row.as === 'attack');
  const plain = { how: { own: null }, show: own.show, isDone: false };
  const trips = own.tripsFull ? readyTravel(design) : [];      // (the ways everybody has aren't among the twelve)
  const rows = group.rows.map(row => {
    if (trips.includes(row.id) && !row.on && !row.locked) return { ...row, locked: t('editor.twelve') };
    if (row.id === 'pointer' && own.isPicked('pointer')) return { ...row, ...plain };
    if (row === usual && own.isChoice(usualMoment)) {
      const picked = own.isPicked(usualMoment);
      return { ...row, on: !picked, one: true, toggle: () => own.pick(usualMoment, null), ...(picked && plain) };
    }
    return !usual && row.isSwitch && attacks.some(one => one.isDone) && row.id !== 'fight.duel' ? { ...row, words: row.words ?? t('moves.own.onlyFights') } : row;
  });
  const extra = !usual && attacks.length
    ? [{ id: 'yours', heading: t('moves.own.yours') }, ...attacks, ...theirs.filter(row => row.as !== 'attack')] : theirs;
  return { ...group, rows: [...rows, ...extra], lines, make, available, full };
}

// ---------- what stands on one of theirs ----------
export const isNamed = ({ place }, row) => !!row.own?.does.rename && isNamedNow(place, row.id);
export const nameField = (ctx, row) => fieldFor(ctx, { id: row.id, focus: `own:name:${row.id}`, back: row.focus, name: row.label, label: t('moves.own.renameOne', { name: row.label }), rename: row.own.does.rename });
// Its small menu, and on one that isn't finished the way back into the editor, where the others have their mark.
export function menuOf({ place, does }, row) {
  const { does: can, isNew, locked, id } = row.own, key = `own:more:${id}`;
  return more(does, { focus: key, label: t('moves.own.more', { name: row.label }), items: [
    [t(isNew ? 'made.continue' : 'editor.own.change'), () => can.change(key), locked],
    ...(can.discard ? [[t(isNew ? 'made.discard' : 'moves.own.dropChanges'), can.discard]] : []),
    ...(can.rename ? [[t('moves.own.rename'), () => beginName({ place, does }, id, `own:name:${id}`)]] : []),
    ...(can.save ? [saveItem(does, row.own)] : []),
    ...(can.remove ? [null, [t('made.delete'), can.remove]] : []),
  ] });
}
export function goesOn(row) {
  const { does: can, locked, id } = row.own, key = `own:open:${id}`, label = t('made.continueWith', { name: row.label });
  return h('button', { type: 'button', key: 'check', 'data-focus': key, class: 'goes-on', 'aria-label': label, title: locked ?? label, 'aria-disabled': locked ? 'true' : null, onclick: () => { if (!locked) can.change(key); } }, icon('change'));
}
// What stands in the place of one that was deleted. isShort: there is no room for the word.
export const undoOf = ({ gone: { undo } }, isShort = false) => (undo ? btn([icon('undo'), isShort ? null : t('undo')], undo.does, { focus: undo.focus, kind: 'undo', ...(isShort && { 'aria-label': t('undo'), title: t('undo') }) }) : null);
// The way to a new one. kind: 'tile' or 'row'.
export function newOne({ key, title, make, available, full }, kind, does) {
  if (!make) return null;
  const focus = `moves:new:${key}`, label = t('moves.own.newIn', { group: title }), words = [icon('plus'), h('span', {}, t('frame.newOnes'))];
  function button(props) {
    if (kind === 'row') return btn(words, props.onclick, { focus, kind: 'small new', locked: full, 'aria-label': label, ...(!full && { title: label }), ...props });
    return h('button', { type: 'button', key: focus, 'data-focus': focus, class: full ? 'movetile add locked' : 'movetile add', 'aria-label': label, title: full ?? label, 'aria-disabled': full ? 'true' : null, ...props }, words);
  }
  if (full || available.length === 1) return button({ onclick: full ? null : () => make(focus, available[0]) });
  return more(does, { focus, label, button, items: available.map(as => [t(`editor.when.${as}`), () => make(focus, as)]) });
}
export const linesOver = (lines = []) => lines.map(line => note(line));
