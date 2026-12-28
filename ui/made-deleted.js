// "Recently deleted" at the end of "Make your own": the companions and the unfinished ones that went lately, each with a
// button that brings it back. Skins and animations somebody made for a companion can come back as files even without its page.
// The list is the host's (made.deleted, maker/drafts.js), asked for when that page opens and
// after whatever changes it: nothing says by itself that it changed. A host without one has no such part of the page.
//
// Known limits: a skin of a companion somebody made that was deleted, brought back and then deleted for good still has the row of the
// first time. In the menu of ui/panel.js the list counts as seen while it's folded up as well: one that is back only then opens its page all the same.
import { makeCompanion } from '../engine/companion.js';
import { t } from './strings.js';
import { companionName } from './content.js';
import { h, icon } from './dom.js';
import { lazyPicture } from './portrait.js';

const PICTURE = { w: 48, h: 44 };
const midnight = time => new Date(time).setHours(0, 0, 0, 0);

// ctx: { made, runtime, skins() gives skins-menu.js or null, moves() own-moves.js or null, redraw(), during(job) counts what is under way, focus(key, …), say(text) for screen readers,
//   tell(text) says it above the menu, sees(page) as in made.js,
//   isBack(row, answer, isHere): one is back; true when that led to its page, or was said. isHere: whether somebody still sees the
//   page where they asked. If not, no page is opened and the keyboard stays where it is }.
export function createDeleted(ctx) {
  const { made, runtime, redraw, during } = ctx;
  // What there is besides companions: its part of the menu, how one without a name is called, and what is said of it.
  const KINDS = { 'companion-skin': { part: () => ctx.skins?.() ?? null, unnamed: 'made.mySkin', whose: 'editor.skin.title' }, 'companion-animation': { part: () => ctx.moves?.() ?? null, unnamed: 'made.myAnimation', whose: 'editor.play.title' } };
  const partOf = ({ kind }) => KINDS[kind]?.part() ?? null;
  // rows: as made.deleted gives them. In one that something was said of: failed (that), and over (it isn't in the list
  // any more: only the words are left in its place, until the list is asked for again).
  let list = null, asked = 0, isShown = false;
  // (There can be more of one id: a companion, and drawings of it that were discarded before.)
  // (A skin is named by its companion, too: a copied one has skins with the same ids.)
  const keyOf = ({ kind, for: whose, id, rev, which, draft }) => [kind, whose, id, rev, which, draft?.rev, draft?.which].join(' ');
  function focusOf({ for: whose, id, rev, which, draft }) {
    const its = rev === null ? draft?.which : which;
    return `back:${whose ? `${whose}:` : ''}${id}${rev === null ? ':drawing' : ''}${its == null ? '' : `:${its}`}`;
  }
  const nameOf = row => row.name ?? t(KINDS[row.kind]?.unnamed ?? 'made.myDrawing');
  const hasPage = row => !!partOf(row)?.canShow(row);
  const isSeen = row => !row.kind || hasPage(row) || (row.rev !== null && row.source && !row.isInDrawing);

  // The answer to the newest question counts. A row that is still the same one stays the same object, with its picture.
  // One that can't be asked for leaves the list as it was.
  async function load(told = null) {
    if (!made.deleted) return;
    const now = ++asked, found = await Promise.resolve().then(made.deleted).catch(error => { console.error(error); return null; });
    if (now !== asked) return;
    const had = new Map((list?.rows ?? []).map(row => [keyOf(row), row]));
    if (found) list = { ...found, rows: found.rows.map(row => had.get(keyOf(row)) ?? row) };
    if (told && list) {
      const { row, at } = told, still = list.rows.find(one => focusOf(one) === focusOf(row));
      if (still) still.failed = row.failed; else list.rows.splice(at, 0, { ...row, over: true });
    }
    redraw();
  }

  const bringBack = during(async row => {
    if (row.isBusy) return;                    // pressed twice
    const here = ctx.stillHere();
    Object.assign(row, { isBusy: true, failed: null });
    redraw();
    const back = await made.restoreDeleted(row), at = list.rows.indexOf(row), isHere = ctx.sees('bin') && here();
    row.isBusy = false;
    if (back.refused) {
      const { code, text } = back.refused;
      row.failed = text;
      (isHere ? ctx.say : ctx.tell)(`${nameOf(row)}: ${text}`);
      if (code === 'changed' || code === 'gone' || code === 'not-shown') await load({ row, at: Math.max(at, 0) }); else redraw();
      if (isHere && here()) ctx.focus(focusOf(row), 'made:bin');
      return;
    }
    list.rows = list.rows.filter(one => one !== row);
    load();
    if (ctx.isBack(row, back, isHere)) return;
    (isHere ? ctx.say : ctx.tell)(back.became === 'as-new' ? `${nameOf(row)}: ${back.text}` : t('made.isBack', { name: nameOf(row) }));
    redraw();
    if (isHere) ctx.focus(`continue:${back.id}`, 'made:bin');
  });

  function when(at) {
    if (at === null) return null;
    const days = Math.round((midnight(Date.now()) - midnight(at)) / 864e5);   // (a day can have 23 or 25 hours)
    return days <= 0 ? t('made.bin.today') : days === 1 ? t('made.bin.yesterday') : t('made.bin.daysAgo', { n: days });
  }
  // coloring: drawing.js, which draws the ones that are only a drawing; null without it. (As long as it's the same row its picture is the same element.)
  function pictureOf(row, coloring, size) {
    if (row.kind) return hasPage(row) ? partOf(row).pictureOf(row, size) : null;
    const key = `${size.w}x${size.h}`;
    if (row.design) return ((row.pictures ??= {})[key] ??= lazyPicture(() => [row.design, makeCompanion(row.design, 1).look], size));
    return row.source ? coloring?.pictureOf(row, size) ?? null : null;
  }
  // The rows as plain data:
  //   key, focus, name, label   label: what the button says to a screen reader
  //   about         what it is and since when, a list of a few words each
  //   failed        why it isn't back, or null. isOver: only those words are left of it
  //   isBusy, picture(), bringBack()
  const whose = row => hasPage(row) ? t(KINDS[row.kind].whose, { name: companionName(runtime.inspect.all[row.for].design) }) : t(row.kind === 'companion-skin' ? 'skin' : 'make.animation');
  const rowOf = (row, coloring, size) => ({ key: keyOf(row), focus: focusOf(row), name: nameOf(row), label: t('made.bin.backOne', { name: nameOf(row) }), failed: row.failed ?? null, isOver: !!row.over, isBusy: !!row.isBusy,
    about: [row.kind ? whose(row) : null, row.rev === null ? t('made.unfinished') : null, when(row.at)].filter(Boolean),
    picture: () => pictureOf(row, coloring, size), bringBack: () => bringBack(row) });
  function drawn({ focus, name, label, about, failed, isOver, isBusy, picture, bringBack: press }) {
    if (isOver) return h('div', { class: 'draft' }, h('p', { class: 'draft-name' }, h('b', { dir: 'auto' }, name), h('small', {}, failed)));
    return h('div', { class: 'draft', 'aria-busy': isBusy ? 'true' : null },
      h('span', { class: 'draft-pic' }, picture()),
      h('div', { class: 'draft-name' }, h('b', { dir: 'auto' }, name), h('small', {}, about.join(' · ')), failed ? h('small', {}, failed) : null),
      h('button', { type: 'button', class: 'btn', 'data-focus': focus, 'aria-label': label, 'aria-disabled': isBusy ? 'true' : null, onclick: press }, icon('undo'), t('made.bin.back')));
  }
  // All of it, or null while there is nothing: { rows, count, days, older }, days and older in words or null. size: of the pictures.
  function about(coloring, size) {
    const rows = list?.rows.filter(isSeen) ?? [];
    if (!rows.length) return null;
    return { rows: rows.map(row => rowOf(row, coloring, size)), count: rows.filter(row => !row.over).length, days: list.days ? t('made.bin.days', { n: list.days }) : null, older: list.more ? t('made.bin.older') : null };
  }

  return {
    load: () => load(),
    has: (id, rev) => !!list?.rows.some(row => !row.kind && row.id === id && row.rev === rev && !row.over),   // whether this deletion can be brought back from here
    about,
    // The part of the page, or null while there is nothing in it.
    section(coloring) {
      const its = about(coloring, PICTURE);
      if (!its) return null;
      return h('details', { class: 'card where', open: isShown, ontoggle: e => { isShown = e.currentTarget.open; } },
        h('summary', { 'data-focus': 'made:bin' }, icon('down'), h('span', {}, t('made.bin', { n: its.count }))),
        its.days ? h('p', {}, its.days) : null,
        h('div', { class: 'bin' }, its.rows.map(drawn)),
        its.older ? h('p', {}, its.older) : null);
    },
  };
}
