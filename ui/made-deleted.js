// "Recently deleted" at the end of "Make your own": the companions and the unfinished ones that went lately, each with a
// button that brings it back. Skins somebody made for a companion are among them where the menu has a part for those (skins-menu.js).
// (Animations aren't shown here yet.) The list is the host's (made.deleted, maker/drafts.js), asked for when that page opens and
// after whatever changes it: nothing says by itself that it changed. A host without one has no such part of the page.
//
// Known limit: a skin of a companion somebody made that was deleted, brought back and then deleted for good still has the row of the
// first time.
import { makeCompanion } from '../engine/companion.js';
import { t } from './strings.js';
import { companionName } from './content.js';
import { h, icon } from './dom.js';
import { lazyPicture } from './portrait.js';

const PICTURE = { w: 48, h: 44 };
const midnight = time => new Date(time).setHours(0, 0, 0, 0);

// ctx: { made, runtime, skins() gives skins-menu.js or null, redraw(), during(job) counts what is under way, focus(key, …), say(text) for screen readers,
//   tell(text) says it above the menu, sees(page) as in made.js,
//   isBack(row, answer, isHere): one is back; true when that led to its page, or was said. isHere: whether somebody still sees the
//   page where they asked. If not, no page is opened and the keyboard stays where it is }.
export function createDeleted(ctx) {
  const { made, runtime, redraw, during } = ctx, SKIN = 'companion-skin';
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
  const nameOf = row => row.name ?? t(row.kind === SKIN ? 'made.mySkin' : 'made.myDrawing');
  // A skin is only of use where its companion is. (That one can be deleted itself: with it its skins are listed again.)
  const isSeen = row => !row.kind || !!ctx.skins()?.canShow(row);

  // The answer to the newest question counts. A row that is still the same one stays the same object, with its picture.
  // One that can't be asked for leaves the list as it was.
  async function load(told = null) {
    if (!made.deleted) return;
    const now = ++asked, found = await Promise.resolve().then(made.deleted).catch(error => { console.error(error); return null; });
    if (now !== asked) return;
    const had = new Map((list?.rows ?? []).map(row => [keyOf(row), row]));
    if (found) list = { ...found, rows: found.rows.filter(({ kind }) => !kind || kind === SKIN).map(row => had.get(keyOf(row)) ?? row) };
    if (told && list) {
      const { row, at } = told, still = list.rows.find(one => focusOf(one) === focusOf(row));
      if (still) still.failed = row.failed; else list.rows.splice(at, 0, { ...row, over: true });
    }
    redraw();
  }

  const bringBack = during(async row => {
    if (row.isBusy) return;                    // pressed twice
    Object.assign(row, { isBusy: true, failed: null });
    redraw();
    const back = await made.restoreDeleted(row), at = list.rows.indexOf(row), isHere = ctx.sees('make');
    row.isBusy = false;
    if (back.refused) {
      const { code, text } = back.refused;
      row.failed = text;
      ctx.say(`${nameOf(row)}: ${text}`);
      if (code === 'changed' || code === 'gone' || code === 'not-shown') await load({ row, at: Math.max(at, 0) }); else redraw();
      ctx.focus(focusOf(row), 'made:bin');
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
  // coloring: drawing.js, which draws the ones that are only a drawing; null without it.
  function pictureOf(row, coloring) {
    if (row.kind) return ctx.skins().pictureOf(row, PICTURE);
    if (row.design) return (row.picture ??= lazyPicture(() => [row.design, makeCompanion(row.design, 1).look], PICTURE));
    return row.source ? coloring?.pictureOf(row, PICTURE) ?? null : null;
  }
  function rowOf(row, coloring) {
    const name = nameOf(row), whose = row.kind ? t('editor.skin.title', { name: companionName(runtime.inspect.all[row.for].design) }) : null, about = [whose, row.rev === null ? t('made.unfinished') : null, when(row.at)].filter(Boolean).join(' · ');
    if (row.over) return h('div', { class: 'draft' }, h('p', { class: 'draft-name' }, h('b', { dir: 'auto' }, name), h('small', {}, row.failed)));
    return h('div', { class: 'draft', 'aria-busy': row.isBusy ? 'true' : null },
      h('span', { class: 'draft-pic' }, pictureOf(row, coloring)),
      h('div', { class: 'draft-name' }, h('b', { dir: 'auto' }, name), h('small', {}, about), row.failed ? h('small', {}, row.failed) : null),
      h('button', { type: 'button', class: 'btn', 'data-focus': focusOf(row), 'aria-label': t('made.bin.backOne', { name }), 'aria-disabled': row.isBusy ? 'true' : null,
        onclick: () => bringBack(row) }, icon('undo'), t('made.bin.back')));
  }

  return {
    load: () => load(),
    has: (id, rev) => !!list?.rows.some(row => !row.kind && row.id === id && row.rev === rev && !row.over),   // whether this deletion can be brought back from here
    // The part of the page, or null while there is nothing in it.
    section(coloring) {
      const rows = list?.rows.filter(isSeen) ?? [];
      if (!rows.length) return null;
      const { more, days } = list;
      return h('details', { class: 'card where', open: isShown, ontoggle: e => { isShown = e.currentTarget.open; } },
        h('summary', { 'data-focus': 'made:bin' }, icon('down'), h('span', {}, t('made.bin', { n: rows.filter(row => !row.over).length }))),
        days ? h('p', {}, t('made.bin.days', { n: days })) : null,
        h('div', { class: 'bin' }, rows.map(row => rowOf(row, coloring))),
        more ? h('p', {}, t('made.bin.older')) : null);
    },
  };
}
