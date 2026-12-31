// The desktop app's side of what a person made and of the drawings they still work on, for tests of what outlives a
// restart: its files and what was deleted stay, and everything a page knew is gone. Played by the rules of
// desktop/src-tauri/src/kept.rs: numbers begin anew at each start, and what was deleted before that has the number 0.
//
//   const app = keptApp();
//   const window = await app.open();          // { runtime, host, made, drafts, asked }, through desktop/app/made-host.js
//   app.restart();                             // every window is closed; the next open() is the next start
//   app.made.files, app.made.deleted           // what is on the disk: Map id -> text, and id -> { text, at, wasOn }, the newest of each id
//   app.made.older                             // those that were deleted before, under the same id: [{ id, text, at, wasOn, … }]
//   app.drafts.used                            // id -> the last drawing of it that was used, as in `deleted`: kept beside those, never listed
//   app.savedAs                                // the texts it put into files where a person said ("Save as a file"), one after the other
//   app.now                                    // what the clock says, for the next delete
import { newRuntime } from './two-pages.mjs';                 // (first: it brings what the engine needs of a page while it loads)
import { createMadeHost, followScreen } from '../../desktop/app/made-host.js';
import { bytesIn, isTooDeep, readDraft, readKept } from '../../engine/made-file.js';
import { createDrafts } from '../../maker/drafts.js';
import { createMade } from '../../maker/companions.js';

const MOST = { count: 50, bytes: 4 * 1024 * 1024, ofOne: 20 };   // (the first two: in one answer)
function envelope(text) {
  try { return JSON.parse(text) ?? {}; } catch { return {}; }
}
const isGood = { made: text => !['damaged', 'newer', 'too-big'].includes(readKept(text).problem), drafts(text) {
  const file = envelope(text);
  if (file.version === 2 && file.source?.plan === 'animation' && file.source.by === 2) {
    return file.format === 'companion-draft' && Object.keys(file).every(k => ['format', 'version', 'source', 'name', 'was'].includes(k))
      && [file.name, file.was].every(value => value == null || typeof value === 'string');
  }
  // (Of an animation with things in it and of an object the app looks at the envelope only, too.)
  const { source } = file;
  if (file.version === 3 && ['scene', 'object'].includes(source?.plan) && source.by === 1) {
    return file.format === 'companion-draft' && !isTooDeep(text) && Object.keys(file).every(k => ['format', 'version', 'source', 'name', 'was'].includes(k))
      && [file.name, file.was].every(value => value == null || typeof value === 'string') && typeof source.id === 'string' && source[source.plan]?.id === source.id;
  }
  const { problem, locked } = readDraft(text);
  return !problem && !locked;
} };

export function keptApp() {
  const folder = () => ({ files: new Map(), deleted: new Map(), older: [], used: new Map() }), disk = { made: folder(), drafts: folder() };
  let names = 0;
  const app = { ...disk, now: Date.now(), refuses: null, answers: {}, savedAs: [], cast: new Set(), open, restart };
  let running = null;
  function restart() { running?.windows.forEach(one => one.drafts.stop()); running = null; }
  // One run of the app.
  function start() {
    const run = {}, windows = [], revs = { made: new Map(), drafts: new Map() }, last = { made: 0, drafts: 0 };
    const tell = event => { for (const { host } of windows) host.hear(event); };
    const now = (what, id) => ({ id, rev: revs[what].get(id) ?? 0, text: disk[what].files.get(id) ?? null });
    const no = (code, what, id) => ({ code, message: `the app says ${code}`, now: now(what, id) });
    for (const what of ['made', 'drafts']) for (const id of disk[what].files.keys()) revs[what].set(id, ++last[what]);
    function changed(what, id, text) {
      revs[what].set(id, ++last[what]);
      if (text === null) disk[what].files.delete(id); else disk[what].files.set(id, text);
      const is = what === 'made' ? 'made' : 'draft';
      tell({ type: is + (text === null ? 'Removed' : 'Saved'), ...now(what, id) });
      return now(what, id);
    }
    function onScreen(id, on) {
      if (on) app.cast.add(id); else app.cast.delete(id);
      const list = { rev: ++last.made, companions: [...app.cast] };
      tell({ type: 'cast', ...list });
      return list;
    }
    const revOf = was => (was.run === run ? was.rev : 0);         // (what was deleted before this start has none)
    const buildsOn = (what, id, on) => { if ((on ?? null) !== null && now(what, id).rev !== on) throw no('changed', what, id); };
    // (What Rust says to a page that leaves something out, or sends something else: a text, without a code, and nothing is done.)
    const isNumber = n => Number.isSafeInteger(n) && n >= 0, isNumberOrNone = n => (n ?? null) === null || isNumber(n);
    function takes(command, args, needs) {
      for (const [key, isRight] of Object.entries(needs)) if (!isRight(args[key])) throw `invalid args \`${key}\` for command \`${command}\``;
    }
    const isText = text => typeof text === 'string', isFlag = is => (is ?? null) === null || typeof is === 'boolean', isTextOrNone = text => (text ?? null) === null || isText(text);
    const commands = what => ({
      save({ id, text, on }) {
        buildsOn(what, id, on);
        const source = what === 'drafts' && envelope(text).source;
        if (source?.plan === 'animation' && source.by === 2 && !disk.made.files.has(source.for)) throw no('not-found', what, id);
        return changed(what, id, text);
      },
      // into, intoRev: what it was used in, which has to be there with that number still.
      delete({ id, on, used = false, into, intoRev, together }) {
        if (what === 'made') for (const [other, text] of disk.drafts.files) {
          const { source } = envelope(text);
          if ((source?.for === id && (source.plan === 'animation' || (together && source.plan === 'skin'))) ||
              (together && other === id && source?.withCompanion === true)) throw no('changed', what, id);
        }
        if (used && into !== undefined && (now('made', into).text === null || now('made', into).rev !== intoRev)) throw no('changed', what, id);
        buildsOn(what, id, on);
        const { text } = now(what, id);
        if (text === null) throw no('not-found', what, id);
        const { deleted, older } = disk[what], last = deleted.get(id), wasOn = app.cast.has(id), gone = changed(what, id, null);
        gone.which = String(++names).padStart(16, '0') + (used ? '-used' : '');
        const one = { text, at: app.now, wasOn, which: gone.which, nth: names, run, rev: gone.rev };
        if (used) disk[what].used.set(id, one); else {
          if (last) older.push({ id, ...last });
          deleted.set(id, one);
          const its = older.filter(other => other.id === id);
          if (its.length === MOST.ofOne) older.splice(older.indexOf(its[0]), 1);
        }
        if (what === 'made' && app.cast.has(id)) onScreen(id, false);
        return gone;
      },
      // which: one of the list, on is its own number then. Else the newest.
      restore({ id, on, which, owner }) {
        if (owner && !disk.made.files.has(owner)) throw no('changed', what, id);
        const { deleted, older, used } = disk[what], at = which === undefined ? -1 : older.findIndex(one => one.id === id && one.which === which);
        const last = deleted.get(id), its = used.get(id), isUsed = !!its && (which === undefined ? its.nth > (last?.nth ?? 0) : its.which === which);
        const was = isUsed ? its : at >= 0 ? older[at] : last, isIt = !!was && (which === undefined || was.which === which);
        if (which === undefined) buildsOn(what, id, on);
        if (!isIt || (which !== undefined && (on ?? null) !== null && on !== revOf(was))) throw no('not-found', what, id);
        if (now(what, id).text !== null) throw no(which === undefined ? 'not-found' : 'changed', what, id);
        if (isUsed) used.delete(id); else if (at >= 0) older.splice(at, 1); else {
          deleted.delete(id);
          const before = older.findLastIndex(one => one.id === id);
          if (before >= 0) deleted.set(id, older.splice(before, 1)[0]);
        }
        const back = changed(what, id, was.text);
        if (what === 'made' && was.wasOn && was.run === run) onScreen(id, true);   // (where it was is known only as long as the app runs)
        return back;
      },
      deleted() {
        const found = [...disk[what].deleted, ...disk[what].older.map(one => [one.id, one])].filter(([id, { text }]) => now(what, id).text === null && isGood[what](text))
          .sort(([, a], [, b]) => (b.nth ?? 0) - (a.nth ?? 0) || b.at - a.at)   // (what was deleted last, also when the clock went back)
          .map(([id, was]) => ({ id, rev: revOf(was), text: was.text, at: was.at, ...(was.which && { which: was.which }) })), all = [];
        let bytes = 0;
        for (const one of found.slice(0, MOST.count)) if ((bytes += bytesIn(one.text)) <= MOST.bytes) all.push(one); else break;
        return { all, more: all.length < found.length };
      },
    });
    // (The rules of save_as.rs: exactly what is kept, but nothing that a newer version wrote.)
    function save_as_file({ id }) {
      const { text } = now('made', id);
      if (text === null) throw no('not-found', 'made', id);
      if (!isGood.made(text)) throw no('newer', 'made', id);
      app.savedAs.push(text);
      return 'saved';
    }
    const made = commands('made'), drafts = commands('drafts');
    const all = { made_save: made.save, made_delete: made.delete, made_restore: made.restore, made_deleted: made.deleted,
      draft_save: drafts.save, draft_delete: drafts.delete, draft_restore: drafts.restore, draft_deleted: drafts.deleted,
      set_on_screen: ({ id, on }) => onScreen(id, on), save_as_file };
    const listed = what => ({ rev: last[what], files: [...disk[what].files.keys()].map(id => now(what, id)) });
    // (As the commands in lib.rs are written: which of these have to be there.)
    const needs = {
      made_save: { id: isText, text: isText, on: isNumber }, made_delete: { id: isText, on: isNumber }, made_restore: { id: isText, on: isNumber, which: isTextOrNone },
      draft_save: { id: isText, text: isText, on: isNumber }, draft_delete: { id: isText, on: isNumberOrNone, used: isFlag, into: isTextOrNone, intoRev: isNumberOrNone },
      draft_restore: { id: isText, on: isNumberOrNone, which: isTextOrNone } };
    return { windows, listed, async invoke(command, args) {
      takes(command, args, needs[command] ?? {});
      if (app.refuses?.(command, args)) throw { code: app.refuses(command, args), message: 'the app was told to refuse' };
      return app.answers[command] ? app.answers[command](args) : all[command](args);
    } };
  }
  async function open() {
    running ??= start();
    const { invoke, listed, windows } = running, runtime = newRuntime(), asked = [], follow = followScreen(runtime, [...app.cast]);
    const host = createMadeHost({ made: listed('made'), drafts: listed('drafts'), screen: follow, invoke: async (command, args) => { asked.push([command, args]); return invoke(command, args); } });
    const window = { runtime, host, asked, isOn: id => runtime.getOptions().companions.includes(id) };
    windows.push(window);
    window.making = createMade({ runtime, host });
    window.drafts = createDrafts({ host, made: window.making });
    const { remove, restore, deleted, restoreDeleted } = window.drafts;
    window.made = { ...window.making, remove, restore, deleted, restoreDeleted };
    await window.drafts.ready;
    follow();
    return window;
  }
  return app;
}
