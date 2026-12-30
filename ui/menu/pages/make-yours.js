// What somebody made, and what of it was deleted lately: each a page of its own in Make your own (make.js). Companions, skins, animations, hats and colors stand in one
// list, what isn't finished first. Five modules know of them, and give the same kind of rows (`theirs` in ../../skins-menu.js says which): ../../made.js with
// ../../drawing.js, ../../skins-menu.js, ../own-moves.js, ../../hats-menu.js and ../../colors-menu.js, where `home` says besides on whose page it can be seen (null: on none).
import { lookFor } from '../../../engine/skins.js';
import { wordsFor } from '../../made-words.js';
import { t } from '../../strings.js';
import { beginName, isNamed, nameField } from '../naming.js';
import { page } from '../page.js';
import { btn, hinted, icon, more, offersFile, saveItem } from '../parts.js';
import { EVEN, pic } from '../pics.js';
import { h, kept } from '../tree.js';

const BARE = { head: 'none', body: 'none' };
const keyOf = ({ kind, id, for: whose }) => (kind === 'companion' ? `${kind} ${id}` : `${kind} ${whose} ${id}`);

// { rows, lines }: lines, what there is to say over them. Each row keeps its place for as long as the page is open, whatever becomes of it: the next click may be
// meant for its neighbor.
export function theirsOf(place, { around: { mine, maker, ownSkins, ownMoves, ownHats, ownBlocks, ownColors } }) {
  const all = [mine.theirs(maker), ...ownSkins?.theirs() ?? [], ...ownMoves?.theirs() ?? [], ...ownHats?.theirs() ?? [], ...ownBlocks?.theirs() ?? [], ...ownColors?.theirs() ?? []], rows = all.flatMap(one => one.rows), order = place.still('order', () => new Map());
  for (const isFirst of [true, false]) for (const row of rows) if (!order.has(keyOf(row)) && !!row.isUnfinished === isFirst) order.set(keyOf(row), order.size);
  return { rows: rows.sort((a, b) => order.get(keyOf(a)) - order.get(keyOf(b))), lines: all.flatMap(one => one.lines) };
}

// The way to what was deleted lately, while there is something: on the first page, and under "Yours", where whoever misses one looks first.
export function toBin(does) {
  const { mine, maker } = does.around, n = mine.deleted(maker, EVEN.made)?.count ?? 0;
  return n ? btn([t('make.bin'), h('small', {}, String(n))], () => does.into('make', { step: { name: 'bin' } }), { focus: 'made:bin' }) : null;
}

export function yours(place, does) {
  const { rows, lines } = theirsOf(place, does), seen = place.still('seen', () => new Map()), deleted = toBin(does);
  return page(place, does, { title: t('looks.yours'), kind: 'making', notes: lines }, rows.length ? h('div', { class: 'tiles five', key: 'yours' }, rows.map(row => (row.gone ? away(row, seen) : thing(row, seen, { place, does })))) : h('p', { key: 'nothing' }, t('editor.shape.empty')),
    deleted && h('div', { class: 'small-ones', key: 'small' }, deleted));
}
// (One that was deleted is still seen, pale, as it was.)
function pictureOf(row, { all }) {
  if (row.noPage) return () => icon('file');
  const its = row.picture?.(EVEN.made), me = all[row.for];
  if (its) return () => kept('picture', its);
  if (!me) return () => null;
  const { design } = me, look = row.look ? lookFor(design, row.look) : me.look;
  return () => pic({ design, look }, { key: 'picture', ...EVEN.made, outfit: BARE });
}
function away({ gone: { text, undo }, ...row }, seen) {
  const key = keyOf(row);
  return h('div', { class: 'tile gone', key }, h('span', { class: 'sign', key: 'sign' }, seen.get(key)?.() ?? null), h('span', { class: 'name', key: 'name' }, text), undo ? btn([icon('undo'), t('undo')], undo.does, { focus: undo.focus, kind: 'undo' }) : null);
}
function thing(row, seen, ctx) {
  const { place, does } = ctx, { kind, id, for: whose, home = whose, name, isNew, isUnfinished, focus, locked, says = null, does: can } = row, key = keyOf(row), what = t(wordsFor(kind).called), words = isUnfinished ? t('make.unfinished', { what }) : what, field = `name:${key}`, dots = `more:${key}`;
  const picture = pictureOf(row, does.runtime.inspect);
  seen.set(key, picture);
  // (One that can't be colored, or not with this version of the app, leads to its page: a player skin to what can be changed of it.)
  const toPage = home && !row.noPage ? () => does.into('one', { id: home, ...(kind === 'animation' ? { tab: 'moves' } : { looks: kind === 'block' ? 'blocks' : kind === 'hat' ? 'hat' : kind === 'companion' && !can.open ? 'made' : 'skin' }) }) : null, isOpen = !!can.open && !locked;
  return hinted({ class: 'tile whole', key },
    h('button', { type: 'button', key: 'pick', class: 'tile-pick', 'data-focus': focus, 'aria-label': `${name}, ${words}`, title: locked, 'aria-disabled': isOpen || toPage ? null : 'true', onclick: () => { if (isOpen) can.open(focus); else toPage?.(); } }, h('span', { class: 'sign' }, picture())),
    can.rename && isNamed(place, key) ? nameField(ctx, { id: key, focus: field, back: focus, name, label: t('moves.own.renameOne', { name }), rename: can.rename })
      : h('span', { class: 'name', key: 'name' }, h('span', { dir: 'auto', title: name }, name), h('small', {}, words), says ? h('small', { key: 'says' }, says) : null),
    !toPage && !Object.keys(can).length ? null : h('div', { class: 'more', key: 'more' }, more(does, { focus: dots, label: t('moves.own.more', { name }), items: [
      ...(can.open ? [[t(isUnfinished ? 'made.continue' : 'editor.own.change'), () => can.open(dots), locked]] : []),
      ...(toPage ? [[t('made.openPage'), toPage]] : []),
      ...(can.rename ? [[t('moves.own.rename'), () => beginName(ctx, key, field)]] : []),
      ...(can.copy ? [[t('editor.copy'), can.copy]] : []),
      ...(offersFile(can) ? [saveItem(does, row)] : []),
      ...((can.discard || can.remove) && (can.open || toPage || offersFile(can)) ? [null] : []),
      ...(can.discard ? [[t(isNew ? 'made.discard' : 'moves.own.dropChanges'), can.discard]] : []),
      ...(can.remove ? [[t('made.delete'), can.remove]] : []),
    ] })));
}

// What was deleted lately (`about` in ../../made-deleted.js).
export function deletedTile({ key, focus, name, label, about, waits, failed, isOver, isBusy, picture, bringBack }) {
  const drawn = isOver ? null : picture();
  return hinted({ class: 'tile gone', key, 'aria-busy': isBusy ? 'true' : null }, h('span', { class: 'sign', key: 'sign' }, drawn ? kept('picture', drawn) : waits && !isOver ? icon('file') : null),
    h('span', { class: 'name', key: 'name' }, h('span', { dir: 'auto', title: name }, name), isOver ? null : h('small', {}, about.join(' · ')), failed ? h('small', { key: 'failed' }, failed) : null),
    isOver ? null : waits ? h('p', { class: 'waits', key: 'waits' }, waits) : btn(t('made.bin.back'), bringBack, { focus, kind: 'small', 'aria-label': label, 'aria-disabled': isBusy ? 'true' : null }));
}
export function bin(place, does) {
  const { mine, maker } = does.around, its = mine.deleted(maker, EVEN.made);
  return page(place, does, { title: t('make.bin'), kind: 'making bin' }, its ? [h('div', { class: 'tiles five', key: 'bin' }, its.rows.map(deletedTile)), its.days || its.older ? h('p', { class: 'small-print', key: 'days' }, [its.days, its.older].filter(Boolean).join(' ')) : null] : h('p', { key: 'empty' }, t('editor.shape.empty')));
}
