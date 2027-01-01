// "Recently deleted" at the end of "Make your own": the companions and the unfinished ones that went lately, each with a
// button that brings it back. Skins and animations somebody made for a companion can come back as files even without its page.
// Those that were in a companion somebody made can't while that is deleted, too: their row says so in the place of the button, and has
// it again as soon as the companion is back.
// The list is the host's (made.deleted, maker/drafts.js), asked for when that page opens and
// after whatever changes it: nothing says by itself that it changed. A host without one has no such part of the page.
//
// Known limits: a skin of a companion somebody made that was deleted, brought back and then deleted for good still has the row of the
// first time. And what a companion was called that is gone for good is known only as long as the menu is there.
import { makeCompanion } from '../engine/companion.js';
import { t } from './strings.js';
import { wordsFor } from './made-words.js';
import { companionName } from './content.js';
import { lazyPicture } from './portrait.js';

const midnight = time => new Date(time).setHours(0, 0, 0, 0);

// ctx: { made, runtime, partFor(kind) gives the part of the menu for things of that kind (skins-menu.js, own-moves.js) or null, redraw(), during(job) counts what is under way, focus(key, …), say(text) for screen readers,
//   tell(text) says it above the menu, sees(page) as in made.js,
//   isBack(row, answer, isHere): one is back; true when that led to its page, or was said. isHere: whether somebody still sees the
//   page where they asked. If not, no page is opened and the keyboard stays where it is }.
export function createDeleted(ctx) {
  const { made, runtime, redraw, during } = ctx;
  const partOf = ({ kind }) => ctx.partFor?.(kind) ?? null;
  // rows: as made.deleted gives them. In one that something was said of: failed (that), and over (it isn't in the list
  // any more: only the words are left in its place, until the list is asked for again).
  let list = null, asked = 0;
  // (There can be more of one id: a companion, and drawings of it that were discarded before.)
  // (A skin is named by its companion, too: a copied one has skins with the same ids.)
  const keyOf = ({ kind, for: whose, id, rev, which, draft }) => [kind, whose, id, rev, which, draft?.rev, draft?.which].join(' ');
  function focusOf({ for: whose, id, rev, which, draft }) {
    const its = rev === null ? draft?.which : which;
    return `back:${whose ? `${whose}:` : ''}${id}${rev === null ? ':drawing' : ''}${its == null ? '' : `:${its}`}`;
  }
  const nameOf = row => row.name ?? t(wordsFor(row.kind).unnamed);
  const hasPage = row => !!partOf(row)?.canShow(row);
  const isWaiting = row => !!row.waits && !!partOf(row) && !hasPage(row);
  const isSeen = row => !row.kind || hasPage(row) || (row.rev !== null && row.source && !row.isInDrawing) || isWaiting(row);

  // The companion a row waits for: its own rows (the newest one first), and what it's called, or null when nobody knows that any more.
  const companions = new Map();              // a companion's id -> its name, also when it's gone for good
  const rowsOfIts = row => list.rows.filter(one => !one.kind && one.id === row.for);
  function itsName(row) {
    const [its] = rowsOfIts(row);
    return its ? nameOf(its) : companions.get(row.for) ?? null;
  }
  function learnNames() {
    for (const { for: whose } of list.rows) {
      const { design } = runtime.inspect.all[whose] ?? {}, its = design ? companionName(design) : itsName({ for: whose });
      if (whose && its) companions.set(whose, its);
    }
  }

  // The answer to the newest question counts. A row that is still the same one stays the same object, with its picture.
  // One that can't be asked for leaves the list as it was.
  async function load(told = null) {
    if (!made.deleted) return;
    const now = ++asked, found = await Promise.resolve().then(made.deleted).catch(error => { console.error(error); return null; });
    if (now !== asked) return;
    const had = new Map((list?.rows ?? []).map(row => [keyOf(row), row]));
    if (found) {
      list = { ...found, rows: found.rows.map(row => {
        const was = had.get(keyOf(row));
        // (Whether it waits for its companion can change, and what it's called may be known only once that is back.)
        return was ? Object.assign(was, was.waits && { name: row.name }, { waits: row.waits }) : row;
      }) };
      learnNames();
    }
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
    if (isWaiting(row)) return partOf(row).pictureOf(row, size, rowsOfIts(row).find(one => one.design));
    if (row.kind) return hasPage(row) ? partOf(row).pictureOf(row, size) : null;
    const key = `${size.w}x${size.h}`;
    if (row.design) return ((row.pictures ??= {})[key] ??= lazyPicture(() => [row.design, makeCompanion(row.design, 1).look], size));
    return row.source ? coloring?.pictureOf(row, size) ?? null : null;
  }
  // The rows as plain data:
  //   key, focus, name, label   label: what the button says to a screen reader
  //   about         what it is and since when, a list of a few words each
  //   waits         why it can't be brought back now, in the place of the button, or null
  //   failed        why it isn't back, or null. isOver: only those words are left of it
  //   isBusy, picture(), bringBack()
  function whose(row) {
    const words = wordsFor(row.kind);
    if (!words.whose) return t(words.called);                  // (a hat, blocks and colors are everybody's)
    const its = hasPage(row) ? companionName(runtime.inspect.all[row.for].design) : isWaiting(row) ? itsName(row) : null;
    return its ? t(words.whose, { name: its }) : t(words.called);
  }
  function waitsFor(row) {
    if (!isWaiting(row)) return null;
    const its = itsName(row);
    return its ? t(row.waits === 'gone' ? 'made.bin.itsGone' : 'made.bin.first', { name: its }) : t('made.no.companion');
  }
  const rowOf = (row, coloring, size) => ({ key: keyOf(row), focus: focusOf(row), name: nameOf(row), label: t('made.bin.backOne', { name: nameOf(row) }), waits: waitsFor(row), failed: row.failed ?? null, isOver: !!row.over, isBusy: !!row.isBusy,
    // (An animation that lay in its companion was finished, though its row has no number either.)
    about: [row.kind ? whose(row) : null, row.rev === null && !row.source?.deleted ? t('made.unfinished') : null, when(row.at)].filter(Boolean),
    picture: () => pictureOf(row, coloring, size), bringBack: () => bringBack(row) });
  // All of it, or null while there is nothing: { rows, count, days, older }, days and older in words or null. size: of the pictures.
  function about(coloring, size) {
    const rows = list?.rows.filter(isSeen) ?? [];
    if (!rows.length) return null;
    return { rows: rows.map(row => rowOf(row, coloring, size)), count: rows.filter(row => !row.over).length, days: list.days ? t('made.bin.days', { n: list.days }) : null, older: list.more ? t('made.bin.older') : null };
  }

  return {
    load: () => load(),
    // This companion has come or gone, here or in another window: the rows that go by whether it's here are asked for again. (Not while it's
    // brought back from here: that ends with asking.)
    heard(id) { if (list?.rows.some(row => row.for === id) && !list.rows.some(row => row.isBusy && !row.kind && row.id === id)) load(); },
    has: (id, rev) => !!list?.rows.some(row => !row.kind && row.id === id && row.rev === rev && !row.over),   // whether this deletion can be brought back from here
    about,
  };
}
