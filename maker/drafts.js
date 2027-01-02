// What somebody still works on, for the menu and the pixel editor: kept while it is colored, turned into a
// companion with "Use it", discarded and brought back. No page in here. The host keeps their files (host.drafts,
// runtime/README.md), maker/companions.js the companions.
//
//   const drafts = createDrafts({ host, made });               // made: createMade's
//   const { source, name, from } = await drafts.open(id);   // from: 'draft' or 'companion'; or { refused: { code, text } }
//   const answer = await drafts.keep(id, source, name);        // after every change, right away: it waits a moment itself
//   const answer = await drafts.use(id, { design, source, name });
//
// What open gives, keep takes in a fourth argument and use takes can also have enablePointer: true, the wish that "Use it" turns on the
// companion's switch for playing with the pointer (changeDrawn in maker/companions.js). The draft keeps it. One that says nothing
// new besides is still an unfinished one, until that switch is on.
// For a new drawing, keep and use can also say fromPicture. The draft remembers that beginning until first use.
//
// A new one gets its id from newMadeId() (engine/made-file.js) and needs no open. Nothing is kept of it before its
// first square is colored. Every answer says what became of the drawing:
//   { id, became: 'kept' }                    the host has it (use: it's this companion now)
//   { id, became: 'as-new', from, text }      it goes on under another id, with why in words: from here on, use that id
//   { id, became: 'refused', refused: { code, text } }      it isn't kept yet. This page still has it and tries again
//   { id, became: 'empty' }                   a new one with nothing in it: there is nothing to keep
//   { id, became: 'discarded' }               it was discarded, or deleted with its companion, before it was sent
//
// The skins somebody made for a drawing are its companion's, and are changed only in the companion's file (maker/skins-in-drawing.js), also
// while the drawing is open in the editor. A drawing that never was used has none to change yet. What a draft says of skins is a copy, for
// a drawing that becomes a companion of its own with it: whenever a draft is written it gets the skins its companion has at that moment, and
// one without a companion keeps those it has. "Use it" makes a new companion with that copy, and brings no skins to one that is there. The
// other way round, a drawing whose skins alone have changed is no other drawing (mark). The drawing itself is written just as the editor has
// it: a letter that is something else by then is for whoever shows a skin (counted in maker/source.js).
//
// Two things hold whatever happens. What was kept is never lost: a companion is saved and confirmed before its draft
// goes, and nobody's work is written over. When somebody else has changed or deleted the same one meanwhile, this
// drawing goes on as one of its own. And a companion changes by use() only.
// So it does when the companion has something that isn't in its drawing (somebody changed its file, or an older version made it that
// didn't say yet what it built): building it anew would lose that. The answer says so, and names a skin or an animation
// (made.draft.only in ui/strings.js).
//
// Known limit: what wasn't kept yet when its draft is discarded, or is colored while that goes on, comes back only with Undo on that page.
// (A discard doesn't wait for it: a drawing that can't be kept, since there are too many, has to be one that can be thrown away.)
// Known limit: one that went along with its companion and came back while nothing could be written (a full disk) still says that it went along.
// Discarded while that can't be written either, it goes all the same. Its companion, deleted within the next minute, then brings it back along
// after a restart. (wentAlong in take)
//
// A drawing has the id of its companion. Its record holds the mark of the body and that of the animations and choices
// it began with. Undo can change the pictures, never that record. Keep the whole drawing mark (was) separate
// from those two. A null mark means that its skins can still be the only copies.
//
// The files of drafts are of several kinds (WORKS in engine/made-file.js), and by these rules all are kept: drawings, and things for
// companions that are there already, skins and animations. What createDrafts gives is about the drawings: a skin's draft is none of the
// unfinished companions and can't be used or discarded as one. (A drawing's own skins, for a companion somebody made, are in the
// drawing and go with it.) The same for another kind comes with forKind(kind, kept), once for each on a page, for maker/kept-things.js. Only what a
// page that closes needs is for all of them: unsent, flush and stop, and so are the deleted ones and `unfinished`. In place of `made` stands
// what keeps the things of that kind, with the same functions, which know a thing by the id of its draft. These come besides, all about that:
//   learn(id, source)   the draft with this id was read, and it's this thing's
//   about(id)           { for, id }: the companion and the thing this draft is about, null for each that isn't known
//   under(id, source)   that source, for the thing it is now
//   another(id)         a new draft's id, for what goes on from the one with this id as one of its own
//   again(id)           a new draft's id for the same thing
//   ownerOf(id)         a key for the thing this draft is about: several drafts can be about one
//   standIn(row)        an id that stands for the thing of a row of the deleted ones, and is none of its drafts
//   apart(id, owner)    this draft is back. When another one of that owner (as from ownerOf) is there too, it's one of its own
//                       from here on: the id of the thing it was about. Else null
//   named(answer)       an answer about a draft, with the thing's id in it
//   noWayBack(id)       why the thing couldn't be brought back now, { code, text }, or null: its drafts stay among the deleted ones then, too
//   asUsed(id, source)  that source as "Use it" would keep it now: a kind can make something else of it then. (Everything else is kept just as
//                       it is given.)
//   asNow(id, file)     what that file says of the thing the draft is about now, or null: as it's written
//   unnamed()           what one is called that has no name
import { bareWork, cleanName, goesWith, isMadeId, isTooLong, KINDS, listOfWork, markLockedDraft, markOf, MOST_MADE, newMadeId, problemLabel, readDraft, skinWork, WORKS, writeDraft } from '../engine/made-file.js';
import { same } from '../engine/made-source.js';
import { follow } from '../runtime/follow.js';
import { lastSave } from '../runtime/made.js';
import { t } from '../ui/strings.js';
import { refuse as refuseIn } from './companions.js';
import { changedActs, drawingMarks } from './drawing-marks.js';
import { withCompanion } from './drafts-with-companion.js';
import { missingIn, withSkins } from './source.js';

const WAIT = 800;                                              // ms: a change is sent this long after it at the latest
const AGAIN = 5000;                                            // ms: and what was refused is tried again after this
const TOGETHER = 60000;                                        // ms between a companion's deletion and its drawing's, at most, when Delete took both

const marks = new WeakMap();                                   // (a source never changes: maker/source.js gives a new one)
// A drawing's is that of the drawing without its skins. A thing's is that of the thing without its id and its name: another name isn't
// another skin.
function mark(source) {
  if (!marks.has(source)) {
    const { skins, ...drawn } = source;
    marks.set(source, markOf(bareWork(source) ?? drawn));
  }
  return marks.get(source);
}
// A draft's text without the word that it went along when what it's a draft of was deleted (take): it's the same draft, with it or without.
function withoutWord(text) {
  const file = readDraft(text);
  return file.wentAlong ? writeDraft({ ...file, wentAlong: false }) : text;
}
// Whether all skins of the one are in the other, too.
const hasAll = (source, { skins }) => !missingIn(source.skins, skins).length;
// Whether nothing is on a drawing, and nothing somebody made goes with it.
const isEmpty = source => !source.skins?.length && !source.plays?.length && ![source.front, source.side].some(view => view?.art?.some(row => /[^.]/.test(row)));

// What didn't work, in words for a drawing: made.draft.no.… or made.draft.use.… (else those for any companion).
const refuse = (code, otherwise = 'failed', words = 'made.draft.no.') => refuseIn(code, otherwise, words);

// kind: what these are drafts of, "skin" or "animation", or none for drawings (forKind).
export function createDrafts({ host, made, wait = WAIT, again = AGAIN, kind }) {
  // id -> { rev, text, name, was, source, locked, problem }: the newest change of each, and its file, read (readDraft).
  // text null: it's gone.
  const files = new Map();
  const left = new Set();                                      // the ids of files the host has left alone: locked, and never read
  const listeners = new Set();
  // What was taken away here and can come back, by the Undo it's for: under a draft's id its last discard, and under
  // "owner number" the list of what went with that deletion of its owner (ownerOf; remember). One of them is
  // { id, w, on, which, had }: the draft's id, this page's part of it (null once that is back), the number of the host's
  // deletion and the host's word for it, and whether the host had one to delete.
  const taken = new Map();
  const returning = new Map();                                 // w -> the id that was asked for: what an undo is bringing back right now (bringBack)
  const deletions = new Map();                                 // owner -> the number of the deletion that `restore` without one means
  const others = new Map();                                    // id -> the change, for the drafts of the other kinds: nothing here is about them
  const kinds = new Map();                                     // a kind -> its drafts, once somebody keeps those here (forKind)
  const format = kind && `companion-${kind}`;                  // (what the files of these things are called: KINDS in engine/made-file.js)
  let problems = [], stopped = false;
  // (What goes wrong in one who listens stops neither the others nor what is kept.)
  function tell(id, answer) {
    for (const fn of [...listeners]) try { fn(id, answer); } catch (error) { console.error(error); }
  }

  const store = follow(host.drafts, ({ id, rev, text }) => {
    const read = text === null ? {} : readDraft(text), isOther = text !== null && !read.problem && read.kind !== kind, had = files.has(id);
    const w = work.get(id);
    // What is open here stays with its draft while that goes and comes back with its companion. It keeps what it began from, and takes up only
    // the very same draft again: what somebody else has made of it since is another one's work, as at any other time.
    if (files.get(id)?.withCompanion && w && !w.unsent && text !== null && w.base?.text === text) w.base = { rev, text };
    left.delete(id);
    // (Its number isn't known here, so nothing can be saved in its place.)
    if (isOther) {
      const shown = file => file?.locked || file?.kind === 'scene' || (file?.kind === 'animation' && file.source?.by === 2);   // (animationsAlone)
      const changed = had || (!kind && (shown(read) || shown(others.get(id))));
      others.set(id, { id, rev, text, ...read });
      files.delete(id);
      if (changed) tell(id);
      return;
    }
    others.delete(id);
    files.set(id, { rev, text, ...read, locked: !!(read.locked || read.problem) });
    if (!work.has(id) && !read.source?.deleted) {
      if (read.owner) made.learn?.(id, { ...read.owner, id: read.owner.id ?? id });
      else if (read.source) made.learn?.(id, read.source);
    }
    tell(id);
  });
  const there = id => { const file = files.get(id); return file && file.text !== null && !file.problem && !file.source?.deleted ? made.asNow?.(id, file) ?? file : null; };
  const isLocked = id => left.has(id) || !!files.get(id)?.locked;
  const isKept = id => !!there(id) || !!work.get(id)?.unsent;  // whether there is a draft with this id, or will be in a moment
  // Where everything a draft says is said already: by its companion, or by another one that it became (into). Nothing is lost with it then.
  // That's `kept` of made.drawing: { into, rev }, the file it's in and the number that one has. Else null. (Of a locked companion not
  // everything is known, so a draft that looks the same can be without something it has.)
  function keptIn(id, { source, name, was, enablePointer }, into = id) {
    if (source?.plan === 'animation' && source.by === 2) return name && name !== source.play.name ? null : made.proof(source);
    const now = made.drawing(into);
    if (!now?.source || !source || now.locked || !isCalled(name, now.name) || (enablePointer && !made.isPointerOn(into))) return null;
    return (mark(now.source) === mark(source) || mark(now.source) === mark(asUsed(into, source))) && hasSkinsOf(into, { id, source, was }) ? now.kept : null;
  }
  // Whether what has this name now is called as a draft says. (One without a name of its own is called what its companion or its thing is
  // called. So is a thing with the name that any of them has at first: "Use it" gives it one of its own then. Not one that is a file of its
  // own: whatever name somebody has given that, it's called so.)
  const isCalled = (name, now) => name === null || name === now || (!KINDS[format]?.isApart && name === made.unnamed?.());
  // Whether the companion `into` has all skins of the draft with this id, or they are only a copy of those its own companion has. (Of one that
  // never was a companion's, or whose companion is gone, they can be the only ones.)
  const hasSkinsOf = (into, { id, source, was }) => !!kind || (was !== null && !!made.drawing(id)?.source) || hasAll(made.drawing(into).source, source);
  const asUsed = (id, source) => (kind && made.asUsed?.(id, source)) || source;
  // Whether a drawing that never was used has skins of its own that nothing else has, beside a companion with its id. (Its draft couldn't be
  // taken away when it was used first, or an earlier version has left it like this.) That companion can't bring them, so it's none of its
  // drawings. What was deleted from the companion since comes back from there. A skin that both have doesn't count, whatever its colors.
  async function hasSkinsAlone(id, { skins }) {
    const now = !kind && made.drawing(id)?.source, extra = now ? missingIn(now.skins, skins).filter(({ id: its }) => !now.skins?.some(one => one.id === its)) : [];
    if (!extra.length) return false;
    const { rows } = await Promise.resolve().then(() => made.deleted?.()).catch(error => { console.error(error); return null; }) ?? { rows: [] };
    return extra.some(skin => !rows.some(row => row.isInDrawing && row.for === id && row.id === skin.id));
  }
  // Takes one away that isn't needed any more, if it's still this one. Only here one can go for good, and only when it's sure that all of it is
  // kept in the companion `into`. What this page knows of that can be old, so the host is told the number of the file it was seen in, and takes
  // the draft away only while the file still has that one. When it hasn't, the draft stays, and is looked at again at the next start and when
  // somebody opens it.
  // Whatever isn't sure stays where it is, unfinished, until somebody uses or discards it. rev: the number this page has read or written itself.
  // usedIn: { into, rev } from whoever has just written it there, for a draft that doesn't say itself what was used (retiring in useNow).
  // by: the number that the "Use it" it goes with has got for that file (pressedAt). With another one there by now, it stays.
  // isEmptied: its editor says that nothing is left of it. The undo of a discard before it is over then, but not that of a deletion.
  // isNewer: it was never used, and goes on as the draft of `into`, where it is by now. So this one goes as with any deletion, and is among the
  // deleted ones. Null: it stays, or it's another one by now.
  const outdated = new Map();                                  // a draft's id -> the `kept` the host has said no to. That number never comes back
  const isOutdated = (id, { into, rev }) => outdated.get(id)?.into === into && outdated.get(id).rev === rev;
  // A joined body still carries the editor's older copy. Check the whole
  // result of the join, including its palette, before retiring that copy.
  async function joinedIn(id, file, written) {
    const now = made.drawing(id);
    if (!now?.source || now.locked || !isCalled(file.name, now.name) || (file.enablePointer && !made.isPointerOn(id))) return null;
    if (!hasSkinsOf(id, { id, source: file.source, was: file.was })) return null;
    if (written) return mark(now.source) === mark(written) ? now.kept : null;
    const { body, acts } = drawingMarks(now.source);
    if (file.touched || acts === file.acts || body === file.body || body !== drawingMarks(file.source).body) return null;
    const { joinPlays } = await import('./join-plays.js');
    const joined = joinPlays(withSkins(file.source, now.source.skins ?? []), now.source, now.name);
    return joined.source && mark(joined.source) === mark(now.source) ? now.kept : null;
  }
  async function clear(id, rev, { into = id, written, by, isEmptied = false, usedIn, isNewer = false } = {}) {
    const file = there(id);
    if (file?.rev !== rev || isLocked(id)) return null;
    let used = isEmptied || (usedIn ?? keptIn(id, file, into));
    if (!used && file.body && id === into) used = await joinedIn(id, file, written);
    if (by !== undefined && used?.into && used.rev !== by) used = null;
    if (used ? used.into && isOutdated(id, used) : !isNewer) return null;   // (outdated: nothing newer is known)
    try {
      const gone = await store.ask(host.drafts.remove(id, rev, used ?? false));
      taken.delete(id);
      outdated.delete(id);
      return gone;
    } catch (error) {
      if (used?.into && error?.code === 'changed' && error.now?.rev === rev) outdated.set(id, used);
      return null;
    }
  }
  // Before a "Use it" writes to this one: a function that gives the number it has got for the file then. (Without a write of its own, since
  // all of that was there already, the one that was known before.) into: that file, where it's known from the beginning.
  function pressedAt(id, into) {
    const kept = () => made.drawing(id)?.kept, before = kept()?.rev ?? 0;
    return () => Math.max(before, lastSave(host.files ?? host, into ?? kept()?.into));
  }

  const live = () => [...others.values(), ...[...files].filter(([, file]) => file.text !== null).map(([id, file]) => ({ id, ...file }))];
  const group = !kind && host.drafts.deleted && made.isMade && withCompanion({ host, made, ask: store.ask, live });
  const ready = (async () => {
    await made.ready;
    try {
      const { problems: found = [] } = await store.ready;
      for (const { id, problem } of found) if (id && problem !== 'damaged' && !files.has(id)) left.add(id);
      problems = found;
    } catch (error) { problems = [{ id: null, problem: 'unreadable', error }]; }
    // The animation editor may never be loaded. Recover these here, before
    // bringing back a companion's unfinished work, even if its owner is gone.
    if (!kind && host.drafts.deleted) for (const file of others.values()) {
      if (file.source?.deleted && !file.locked) await finishDeleted(file);
    }
    if (group && made.hasDrawings?.()) await group.recover();
    for (const id of files.keys()) if (there(id)) clear(id, there(id).rev);   // (when it can't be done, at the next start)
    for (const id of new Set([...left, ...problems.map(one => one.id)])) tell(id);   // (no change ever comes of these)
  })();

  const reported = () => problems.some(one => !one.id) ? problems : host.drafts.problems?.() ?? problems;
  const offProblems = !kind && host.drafts.onProblems?.(id => {
    left.clear();
    for (const one of host.drafts.problems()) if (one.id && one.problem !== 'damaged') left.add(one.id);
    tell(id);
  });

  // ---------- what this page works on ----------
  // id -> { id, state, unsent, ... }. state: what the editor asks the host to keep, and its base once the host confirms it.
  // It can be a drawing { source, name, enablePointer, fromPicture } or a snapshot { source, name, id, text }.
  // A snapshot with no text asks for this page's draft to go: nothing is left in it, or it was used (usedIn, as for clear). Unsent: the host hasn't confirmed the state yet.
  //   base { rev, text }: the draft it was painted on (text null: there was none), and the number the next save builds
  //   on. Both are what this page has read or written itself, never only heard of
  //   isEarlier: that draft was there already when it was opened here, so somebody has begun it before
  //   was, called, named: for its file; the name whoever has it open knows its companion by; the name its file has
  //   when none is given
  //   from: the id it had, until it's said that it goes on as a new one (beside)
  //   sending: the save under way, one at a time, of the state `sent`; soon: another one right after it; timer: when the
  //   next one is due; first: the state "Use it" was pressed with, which goes before anything newer
  //   old: { id, rev, into, by, isNewer } the draft it still has under the id it had, which goes once it's kept under its new one (clearOld). into: the
  //   companion it was used as
  //   retry: that is only because the last one was refused; waiting: who waits for an answer
  //   tried: the texts that were sent and never answered, so the host can have them. (Not those it refused, with a code: when it has the same
  //   later, somebody else wrote it.) paused: nothing is sent while it's being taken away
  const work = new Map();
  const moved = new Map();                                     // id -> the one this page's drawing goes on under
  const turns = new Map();                                     // id -> the last thing asked for it (inTurn)
  const blank = id => ({ id, from: null, state: null, unsent: false, base: null, isEarlier: false, sending: null, sent: null, first: null, soon: false, timer: null, retry: false, old: null, waiting: [], tried: new Set(), refused: null, noRoom: false, paused: false });
  function at(id) {
    while (moved.has(id)) id = moved.get(id);
    if (!work.has(id)) work.set(id, blank(id));
    return work.get(id);
  }
  // file: the draft this page has read. Without one it goes on from the companion, or it's new; a draft that is there
  // all the same is somebody else's then (its number isn't 0, so the host refuses).
  function begin(w, file = null) {
    if (file) made.learn?.(w.id, file.source);
    w.pending = file?.source?.pending;
    const now = made.drawing(w.id);
    w.was = file ? (file.was && now?.source && file.was === markOf(now.source) ? mark(now.source) : file.was) : now?.source ? mark(now.source) : null;
    w.record = !kind && (file ? file.body && { body: file.body, acts: file.acts, touched: file.touched }
      : now?.source && { ...drawingMarks(now.source), touched: false });
    w.initial = now?.source;
    w.touches ??= 0;
    w.called = now?.name ?? null;
    w.named = file?.name ?? null;
    w.base = file ? { rev: file.rev, text: file.text } : { rev: there(w.id) ? 0 : files.get(w.id)?.rev ?? 0, text: null };
    w.isEarlier = !!file;
    if (file) w.state = { source: file.source, name: file.name, enablePointer: file.enablePointer, fromPicture: file.fromPicture };
    return w;
  }
  // A new one without a colored square: there is nothing to keep. (One that was more before can be empty, and is kept. A thing's draft is
  // something, always: it's only begun once there is one.)
  const isNothing = (w, source) => !kind && !w.was && !w.from && !w.base?.text && isEmpty(source);
  // This page's work in `from` is about to go on under another id. Everybody hears of that one before the host's answer is here, so whoever
  // opens it then waits until the work has gone there, and gets that. Else there were two for one id. job: what is under way besides.
  function follows(id, from, job) {
    const before = [turns.get(from), turns.get(id), job].filter(Boolean);
    if (before.length) turns.set(id, before.length > 1 ? Promise.all(before) : before[0]);
  }
  function move(w, id) {
    if (!kind) moved.set(w.id, id);
    work.delete(w.id);
    follows(id, w.id);
    w.id = id;
    work.set(id, w);
  }
  const nameIn = (w, name) => (name === null ? w.named : name === w.called ? null : name || null);

  // The drawing with the skins that go with it: those its companion has now. Without one it's the copy in its draft, as this page has written
  // or read that last, and before there is a draft what the drawing came with.
  function asItGoes({ id, was, base }, source) {
    if (kind) return source;
    const from = (was !== null && made.drawing(id)?.source) || (base?.text && readDraft(base.text).source);
    return from ? withSkins(source, from.skins ?? []) : source;
  }

  const newId = from => made.another?.(from) ?? newMadeId();   // for what goes on as one of its own
  const textOf = (id, { name, was, body, acts, touched, source, enablePointer, fromPicture }) => writeDraft({ name, was, body, acts, touched, source: made.under?.(id, source) ?? source, enablePointer, fromPicture: !was && fromPicture });
  // Asks the host to keep this text: { rev } when it does, else { code, now, noRoom }.
  async function put(id, text, on, expected = kind) {
    if (isTooLong(text)) return { code: 'too-big' };
    const read = readDraft(text);
    if (!read.source || read.locked || read.kind !== expected || read.withCompanion) return { code: 'not-saved' };
    try { return { rev: (await store.ask(host.drafts.save(id, text, on))).rev }; } catch (error) {
      if (!error?.code) console.error(error);
      return error?.now?.text === text ? { rev: error.now.rev } : { code: error?.code, now: error?.now, noRoom: error?.noRoom };   // (it's there: only the answer was lost)
    }
  }
  // A new name on a scene or object draft is a change to the work. For a drawing, changes to its skins can be carried forward.
  function isSameWork(text, last) {
    if (!text || !last) return false;
    const now = readDraft(text), was = readDraft(last);
    if (kind === 'animation' && was.source?.by === 2) return !now.locked && markOf(now.source) === markOf(was.source) && now.name === was.name;
    const sameName = kind && kind !== 'scene' && kind !== 'object' || now.name === was.name;
    return now.kind === kind && !now.problem && !now.locked && now.was === was.was
      && now.body === was.body && now.acts === was.acts && now.touched === was.touched && mark(now.source) === mark(was.source)
      && (kind || was.was !== null || same(now.source.skins, was.source.skins))
      && now.enablePointer === was.enablePointer && now.fromPicture === was.fromPicture && sameName;
  }
  // noRoom: whether that was because the browser has no more room.
  function refused(w, code, noRoom = false) {
    w.noRoom = noRoom;
    return { id: w.id, became: 'refused', ...refuse(code, 'not-saved') };
  }
  const asNewIn = (w, from, words = 'made.draft.keptAsNew') => ({ id: w.id, became: 'as-new', from, text: t(words) });
  // The host has this text as its draft now.
  function kept(w, rev, text) {
    const { id, from } = w;
    Object.assign(w, { base: { rev, text }, from: null });
    return from ? { ...asNewIn(w, from, 'made.draft.backAsNew'), rev } : { id, became: 'kept', rev };
  }

  // The next stroke can come before the companion is back. Bring back only the very draft it took along.
  async function resume(w, rev) {
    const list = await host.drafts.deleted?.(), gone = list?.all.find(one => one.id === w.id && one.rev === rev);
    if (files.get(w.id)?.rev > rev) return true;               // (back already: try the save again)
    if (!gone || !readDraft(gone.text).withCompanion || !isSameWork(gone.text, w.base.text)) return false;
    const { source } = readDraft(gone.text);
    const owner = source.plan === 'animation' && source.by === 2 ? source.for : undefined;
    const back = await store.ask(host.drafts.restore(w.id, rev, gone.which, owner));
    w.base = { rev: back.rev, text: back.text };
    return true;
  }
  async function save(w, state) {
    const { source, name } = state;
    await ready;
    if (!w.base) begin(w);
    if ('text' in state) return saveSnapshot(w, state);
    if (isNothing(w, source)) return { id: w.id, became: 'empty' };
    if (isLocked(w.id)) return asNew(w, state);
    for (;;) {
      // (Something was here under this id and is gone. A skin's draft can have any id, so what begins now gets one of its own.)
      if (made.again && w.base.text === null && w.base.rev > 0) { move(w, made.again(w.id)); w.base = { rev: 0, text: null }; }
      const drawing = w.pending ? { ...source, pending: w.pending } : asItGoes(w, source);
      const named = kind === 'animation' && drawing.by === 2 ? drawing.play.name : nameIn(w, name);
      const text = textOf(w.id, { ...state, ...w.record, name: named, was: w.was, source: drawing });
      if (there(w.id)?.text === text && files.get(w.id).rev === w.base.rev) return kept(w, w.base.rev, text);
      const { rev, code, now, noRoom } = await put(w.id, text, w.base.rev);
      if (rev) { w.tried.clear(); return kept(w, rev, text); }
      if (kind && code === 'changed' && now?.text === null && w.base.text) {
        try { if (await resume(w, now.rev)) continue; } catch (error) { return refused(w, error?.code); }
      }
      // What is there now is what this drawing was painted on, or this page's own (an answer to it never came), or
      // there is nothing, and what went had nothing to lose: it goes on from there. Anything else is somebody's work.
      const own = now?.rev > w.base.rev && (now.text === w.base.text || w.tried.has(now.text) || isSameWork(now.text, w.base.text) || (now.text === null && !!keptIn(w.id, readDraft(w.base.text))));
      if (!code) w.tried.add(text);
      if (own) w.base = { rev: now.rev, text: now.text };
      if (own && code === 'changed') continue;
      return code === 'changed' || code === 'newer' ? asNew(w, state) : refused(w, code, noRoom);
    }
  }
  // Undo asks for the original bytes, or for this page's draft to go. A file changed elsewhere is left alone.
  async function saveSnapshot(w, state) {
    const file = there(w.id);
    let text = state.id === w.id ? state.text : null;
    if (text && w.pending) {
      const opening = readDraft(text);
      text = writeDraft({ ...opening, source: { ...opening.source, pending: w.pending } });
    }
    const empty = { id: w.id, became: 'empty' };
    if (isLocked(w.id) || (file && file.rev !== w.base.rev)) return empty;
    if (text !== null && file?.text !== text) {
      const { rev, code, noRoom } = await put(w.id, text, w.base.rev);
      if (rev) kept(w, rev, text);
      else if (code !== 'changed' && code !== 'newer') return refused(w, code, noRoom);
    } else if (text === null && file) {
      const { usedIn } = state, gone = await clear(w.id, file.rev, usedIn ? { usedIn } : { isEmptied: true });
      if (gone) Object.assign(w, { base: { rev: gone.rev, text: null }, isEarlier: false });
      // (What it was used in has changed since or is gone, so it stays. Asking again would change nothing.)
      else if (there(w.id)?.rev === file.rev && !(usedIn && isOutdated(w.id, usedIn))) return refused(w, 'not-saved');
    }
    return empty;
  }
  // The new id counts once the host has it. Until then everything is as before, and the next try begins again.
  function asNew(w, state) {
    const id = newId(w.id), going = goesOn(w, id, state);
    follows(id, w.id, going.catch(() => {}));
    return going;
  }
  async function goesOn(w, id, state) {
    const from = w.id, named = (state.name ?? w.named ?? w.called) || null, text = textOf(id, { ...state, name: named, was: null, source: asItGoes(w, state.source) });
    const { rev, code, noRoom } = await put(id, text, 0);
    if (!rev) return refused(w, code, noRoom);
    move(w, id);
    Object.assign(w, { was: null, record: null, called: null, named, base: { rev, text } });
    w.tried.clear();
    return { ...asNewIn(w, from), rev };
  }

  // Sends what is newest now, and once more when that has changed by then and it was asked for again.
  function send(w) {
    clearTimeout(w.timer);
    w.timer = null;
    if (w.sending) { w.soon ||= w.state !== w.sent; return w.sending; }
    if (!w.unsent || w.paused || stopped) return Promise.resolve();
    w.sending = (async () => {
      do {
        const state = w.sent = w.first ?? w.state, asked = state === w.state ? w.waiting.splice(0) : [];
        w.first = null;
        w.soon = false;
        const answer = await save(w, state).catch(error => { console.error(error); return refused(w, 'failed'); });
        w.refused = answer.refused ?? null;
        if (!w.refused) state.base = w.base;
        if (!w.refused && w.old) await clearOld(w);
        if (!w.refused && w.state === state) w.unsent = false;
        for (const resolve of asked) resolve(answer);
        tell(w.id, answer);
      } while (w.soon && w.unsent && !w.paused);
      w.sending = null;
      if (w.unsent && !w.timer && !w.paused) later(w, w.refused ? again : wait);
    })();
    return w.sending;
  }
  // As long as nobody has changed it since and it isn't open here again. When that can't be done, after the next save.
  async function clearOld(w) {
    const { id, rev, ...how } = w.old;
    if (work.has(id) || there(id)?.rev !== rev || await clear(id, rev, how)) w.old = null;
  }
  function later(w, ms) {
    clearTimeout(w.timer);
    w.retry = ms === again;
    w.timer = stopped ? null : setTimeout(send, ms, w);
  }
  function keep(id, source, name = null, { enablePointer, fromPicture, touched } = {}) {
    const w = at(id);
    // This belongs to the drawing even if the queue coalesces a step and
    // its Undo. A later change during Use belongs to the next draft too.
    if (!kind && (touched || (enablePointer && !w.state?.enablePointer) || changedActs(w.state?.source ?? w.initial, source))) {
      w.touches = (w.touches ?? 0) + 1;
      if (w.record) w.record.touched = true;
    }
    return request(w, { source, name: name === null ? null : cleanName(name), enablePointer, fromPicture: !w.was && (fromPicture ?? w.state?.fromPicture) });
  }
  function request(w, state) {
    w.state = state;
    w.unsent = true;
    if (!w.timer || w.retry) later(w, wait);
    return new Promise(resolve => w.waiting.push(resolve));
  }
  const emptyDraft = usedIn => ({ source: null, name: null, text: null, usedIn });
  function pause(w) {
    w.paused = true;
    clearTimeout(w.timer);
    w.timer = null;
    return w.sending;
  }
  function goOn(w) {
    w.paused = false;
    if (w.unsent) later(w, wait);
  }

  // What a draft is deleted and comes back with: a drawing's companion has its id.
  const ownerOf = id => made.ownerOf?.(id) ?? id;
  // Everything else asked for one id happens one after the other, in the order it was asked for. So does what is asked for one
  // skin, by whichever of its drafts.
  function inTurn(id, job) {
    const keys = [...new Set([id, ownerOf(id)])], before = keys.flatMap(key => turns.get(key) ?? []);
    const turn = (before.length > 1 ? Promise.all(before) : before[0] ?? ready).then(job).catch(error => { console.error(error); return { id, became: 'refused', ...refuse('failed') }; });
    for (const key of keys) {
      turns.set(key, turn);
      turn.then(() => { if (turns.get(key) === turn) turns.delete(key); });
    }
    return turn;
  }

  const wishOf = ({ enablePointer }) => enablePointer && { enablePointer };
  // A rename reads the current draft in turn, without starting an editor
  // or changing what Undo will restore in the one already open.
  const read = id => inTurn(id, () => {
    const held = work.get(id), file = there(id), now = made.drawing(id);
    if (held?.unsent && held.state.source) return { ...held.state, from: 'draft' };
    if (isLocked(id) || (!file && now?.locked)) return refuse('locked');
    if (!file) return now ? { source: now.source, name: now.name, from: 'companion' } : refuse('gone');
    return { source: file.source, name: file.name ?? now?.name ?? null, from: 'draft', file };
  });
  function rename(id, found, name) {
    const held = work.get(id);
    if (!held?.unsent && found.file && held?.base?.rev !== found.file.rev) work.set(id, begin(blank(id), found.file));
    // (An animation of a companion somebody made has its name in its picture, not beside it. It always has one.)
    const { source } = found, isIn = kind === 'animation' && source.by === 2 && cleanName(name);
    return keep(id, isIn ? { ...source, play: { ...source.play, name: isIn } } : source, name);
  }
  const open = id => inTurn(id, async () => {
    moved.delete(id);
    const removing = work.get(id);
    if (removing?.state?.text === null) {
      await removing.sending;
      if (removing.state.text === null) { clearTimeout(removing.timer); removing.unsent = false; }
    }
    if (there(id) && !work.get(id)?.unsent) await clear(id, there(id).rev);
    const held = work.get(id), file = there(id), now = made.drawing(id);
    if (held?.unsent && held.state.source) {
      const { state } = held, source = asItGoes(held, state.source);
      held.isEarlier = true;
      if (source !== state.source) held.state = { ...state, source };   // (whoever opens it goes on with these)
      if (kind) held.opening = { ...held.state, base: undefined };
      return { source, name: state.name ?? held.named ?? held.called ?? null, from: 'draft', ...wishOf(state) };
    }
    if (isLocked(id)) return refuse('locked');
    if (!file) {
      if (!now) return refuse('gone');
      if (now.locked) return refuse('locked');
      if (!now.source) return refuse('no-drawing');
    }
    // Reopening takes over this work only at the revision it was painted on.
    if (!kind || !file || held?.base?.rev !== file.rev) work.delete(id);
    const w = begin(at(id), file), source = asItGoes(w, w.state?.source ?? now.source);
    if (file) w.state.source = source;
    if (kind) w.opening = { source, name: file?.name ?? now?.name ?? null, id, text: file?.text ?? null };
    return file ? { source, name: file.name ?? now?.name ?? null, from: 'draft', ...wishOf(file) } : { source: now.source, name: now.name, from: 'companion' };
  });

  // Everything colored in this visit was undone. Restore the opening draft's bytes if it had one, or clear this visit's draft.
  // A newer revision from another window stays. A step that arrives while this is under way can be kept as before.
  function undone(id, restoreOpening = false) {
    const w = at(id), state = (restoreOpening || w.separate) && w.opening ? { ...w.opening } : emptyDraft();
    const answer = request(w, state);
    send(w);
    return answer.then(result => result.refused ? result : { id: result.id, became: 'empty' });
  }

  // ---------- Use it ----------
  // Save the requested draft, then apply what is on screen. A template can supply a separate draft that was already requested by keep or Undo.
  // Capture what is replaced before the caller can send a newer step. Callers must reach use without awaiting first.
  // Any later request takes precedence for the draft. Once use succeeds, the draft goes if it's still the one from the beginning, and the host
  // still has what it was used in: as this page knows it with all that the draft says, or for a separate draft with the number that this very
  // use has got for it (usedIn in the answer of addDrawn and changeDrawn). Where that isn't known, it stays.
  // A companion that is there keeps the skins it has (changeDrawn in maker/companions.js), and a new one gets the copy in the draft.
  function use(id, what, draft) {
    const w = at(id);
    if (draft === undefined) keep(id, what.source, what.name, what);
    const state = w.state;
    if (w.unsent) w.first = state;
    const pressed = { touches: w.touches ?? 0, touched: !!w.record?.touched };
    return inTurn(w.id, () => useNow(id, w, state, what, draft, pressed));
  }
  async function useNow(id, w, state, what, replacement, { touches, touched }) {
    await send(w);
    if (w.refused && !state?.base) return refused(w, w.refused.code);   // (what became of a newer one is its own matter)
    if (!w.base) begin(w);
    const draft = w.id, { rev, text } = state?.base ?? w.base;
    if ((replacement === undefined && !text) || work.get(draft) !== w) return refused(w, 'failed');
    if (kind === 'animation' && what.source.by === 2) return publish(w, state, draft, rev, text, what.pressed);
    const drawn = kind ? what : await asDrawn(what, readDraft(text).source, !!state.base), { source } = drawn;
    const called = nameIn(w, replacement === undefined ? state.name : what.name), used = () => mark(done?.source ?? source);   // (done.source: what was kept, when that isn't just this)
    const isHere = one => {
      const now = made.drawing(one);
      if (!now?.source) return false;
      if (mark(now.source) === used()) return true;
      // A page press can follow this write before its answer. The body
      // landed. A newer choice must neither cause a copy nor be undone.
      return !!(w.record && done?.id === one && done.source && drawingMarks(now.source).body === drawingMarks(done.source).body);
    };
    const isAnother = w.was === null && await hasSkinsAlone(draft, source);
    // (The same drawing: a use that was stopped before its draft went. next: what would be kept now.)
    const fits = (now, next = source) => !isAnother && (mark(now) === w.was || mark(now) === mark(next));
    let into = draft, done, got = pressedAt(into);
    const record = w.record && { ...w.record, touched: w.touches === touches ? w.record.touched : touched };
    if (made.drawing(into)) done = await made.changeDrawn(into, { ...drawn, name: called }, fits, record);
    else done = w.was === null ? await made.addDrawn(into, { ...drawn, name: called, fromPicture: state?.fromPicture }) : refuse('gone');
    // Somebody has changed or deleted it meanwhile, or did so right after: then it's a companion of its own. It has something that isn't
    // in its drawing: the same, and it says what.
    const why = done.refused?.code === 'only-there' ? done.refused.text : t('made.draft.usedAsNew');
    if (['changed', 'gone', 'newer', 'only-there'].includes(done.refused?.code) || (done.id && !isHere(into))) {
      into = newId(draft);
      got = pressedAt(into);
      follows(into, draft);
      done = await made.addDrawn(into, { ...drawn, name: what.name === '' ? null : called ?? w.called, fromPicture: state?.fromPicture });
      if (done.id && !isHere(into)) done = refuse('gone');
    }
    // (It can look like this all the same, when its old look couldn't be saved again: the next try goes on from there.)
    const its = used();
    // (A skin can have other colors in the draft than in the companion, and those are in no other file. So as long as it's there, it keeps them.)
    const isCopy = isHere(draft) && !isAnother && hasSkinsOf(draft, { id: draft, source, was: w.was });
    function advance() {
      w.was = its;
      if (kind) return;
      const { body, acts } = drawingMarks(done.source ?? source);
      w.record = { body, acts: done.joined ? record.acts : acts, touched: w.touches !== touches };
    }
    // A failed display or switch may still have left the write on disk.
    if (isCopy && done.refused && (done.kept === 'new' || done.refused.code === 'not-picked')) advance();
    if (done.refused?.code === 'not-picked') return { id: draft, became: 'refused', refused: done.refused };
    if (done.refused) return { id: draft, became: 'refused', ...refuse(done.refused.code, 'failed', done.refused.code === 'too-big' ? 'made.draft.no.' : 'made.draft.use.') };

    const by = got();
    await w.sending;
    w.paused = true;                                           // (what is colored from here on is a draft of the companion as it is now)
    const last = there(draft), replaced = replacement !== undefined && w.state === state && last?.rev === rev && done.onScreen !== false;
    const gone = !replaced && last?.rev === rev && done.onScreen !== false && mark(last.source) === mark(source)
      ? await clear(draft, rev, { into, by, written: done.joined && done.source }) : null;
    let retiring;
    if (work.get(draft) === w) {
      const left = there(draft);                               // (a newer one, kept meanwhile, or it couldn't be taken away)
      if (!replaced && into !== draft && left && left.rev === w.base.rev) w.old = { id: draft, rev: left.rev, into, by, isNewer: left.rev !== rev };
      if (replaced && done.usedIn) retiring = into === draft ? w : Object.assign(blank(draft), { base: { rev, text } });
      if (into !== draft) move(w, into);
      if (into !== draft || gone) Object.assign(w, { base: { rev: gone && into === draft ? gone.rev : 0, text: null }, isEarlier: false });
      // (Given the same name again, the companion keeps the one it has by now.)
      if (into !== draft || gone || isCopy || replaced) advance();
      Object.assign(w, { called: what.name || made.drawing(into)?.name || null, named: null, unsent: w.state !== state });
      if (w.opening) {
        const { source, name } = w.opening;
        w.opening = { source, name };
        if (w.state !== state && w.state?.source === source && w.state.name === name) request(w, { source, name });
      }
      if (retiring) {
        work.set(draft, retiring);
        request(retiring, emptyDraft(done.usedIn));
      }
    }
    goOn(w);
    if (retiring) await send(retiring);
    const { onScreen, unsaved } = done;
    return { id: into, became: into === id ? 'kept' : 'as-new', ...(into !== id && { from: id, text: why }),
      ...(onScreen !== undefined && { onScreen }), ...(unsaved && { unsaved }) };
  }

  // The destination and letters can change on a retry. Record them on the
  // very revision this press saved. Never put a press over a later stroke.
  async function publish(w, state, id, rev, text, pressed) {
    const file = readDraft(text);
    let unsaved = null;                                        // why the plan couldn't be written to the draft
    async function record(pending) {
      await pause(w);
      try {
        if (w.base.rev !== rev || work.get(id) !== w) return refuse('changed');
        const source = { ...file.source, pending }, next = writeDraft({ ...file, source });
        const saved = await put(id, next, rev);
        if (!saved.rev) return unsaved = refuse(saved.code, 'not-saved');
        rev = saved.rev;
        kept(w, rev, next);
        state.base = w.base;
        state.source = source;
        w.pending = pending;
      } finally { goOn(w); }
    }
    const got = pressedAt(id, file.source.for), result = await made.publish(file.source, pressed, record);
    // (About the draft the words are there already. The companion is what this is about.)
    if (result.refused) return { id, became: 'refused', ...result, ...(result.refused.code === 'write-failed' && !unsaved && refuse('write-failed', 'failed', 'made.draft.use.')) };
    const by = got();
    await pause(w);
    try {
      const gone = await clear(id, rev, { by });
      if (gone && w.base.rev === rev) {
        Object.assign(w, { base: { rev: gone.rev, text: null }, isEarlier: false });
      }
      // A separate animation begins here, even when the editor still
      // gives its pictures under the old id. Undo belongs to this one.
      const start = made.published(w.id, pressed);
      const continued = ({ play, colors, names, follows, limbs }) => ({
        ...start, play: { ...play, id: start.id }, colors, names, follows, limbs,
      });
      if (w.state === state || start.id !== file.source.id) w.pending = null;
      if (start.id !== file.source.id) {
        w.separate = true;
        // This opening is already in use. Until another press replaces it,
        // Undo only has to clear the later strokes.
        w.opening = { source: start, name: start.play.name, text: null };
      } else if (w.opening?.source) {
        w.opening = { source: continued(w.opening.source), name: w.opening.name };
      }
      // A later stroke may already be on disk with the press that preceded
      // it. Keep it under the destination too, against its own revision.
      if (w.state !== state && w.state.source && start.id !== file.source.id) {
        request(w, { source: continued(w.state.source), name: w.state.name });
      }
      return { id, ...result };
    } finally { goOn(w); }
  }

  // What is used, with the skins its draft has. isIt: that draft was saved of just this, so it goes as it is there. (It's a later one's
  // when "Use it" was pressed again before this was sent.)
  async function asDrawn(what, source, isIt) {
    if (same(source, what.source) || (!isIt && !source.skins && !what.source.skins)) return what;
    if (!isIt) return (await import('./plans/with-skins.js')).drawnWith(what, source.skins);
    const { build } = await import('./plans/free.js');
    return { ...what, source, design: build(source, { name: what.name }).design ?? what.design };
  }

  // ---------- the skins of a drawing ----------
  // Where the skins are that somebody made for a drawing (maker/skins-in-drawing.js): { name, source, skins, locked } of its companion, or
  // null when there is none with this id. One that never was used has none yet, and one whose companion is deleted gets them back with that.
  function holding(id) {
    const now = made.drawing(id);
    return now?.source ? { ...now, skins: now.source.skins ?? [] } : null;
  }
  // Only these change: `make` gets the companion's source as it's kept and gives it with others, or an answer that says no. It's asked again
  // when somebody was faster. Resolves to { id } or { refused }. (An unfinished drawing of it has to have room for them, too.)
  const changeSkins = (id, make) => inTurn(id, () => made.changeSkins(id, async source => {
    const next = await make(source), file = isLocked(id) ? null : there(id), draft = !next.refused && file?.source && textOf(id, { ...file, source: withSkins(file.source, next.skins ?? []) });
    return draft && isTooLong(draft) ? refuse('too-big') : next;
  }));

  // ---------- discarding, deleting, and undo ----------
  // What was taken away and what this page holds beyond it are two things, and w has both: w.base is the draft the host
  // took, w.state how the drawing was on this page by then, w.unsent whether that is more than the host has. It waits in
  // `taken` for its own Undo, and nothing that becomes of another drawing with the same id reaches it there.

  // Takes the draft away, with what this page holds of it. "discard" takes the one that is open here, or with none open the
  // one the list shows; "remove" takes any of that owner. Resolves to what went, for `taken`, or to the code for why not.
  async function take(id, by, asked, owner) {
    let w = work.get(id);
    const isOthers = () => !!there(id) && there(id).rev !== w.base?.rev;   // this page has only heard of it, not read it
    function no(why) {
      if (w) goOn(w);
      if (w && !w.unsent && isOthers()) work.delete(id);       // (nothing is open here any more: the next try takes it)
      return why;
    }
    if (w?.unsent && isOthers()) await send(w);                // (then its work goes on as new, as with any save)
    if (w) await pause(w);
    if (asked && (version(id) !== asked.draft || (by === 'separate' && w?.unsent))) return no('changed');
    if (w && (w.id !== id || isOthers())) {
      no();
      if (by === 'discard' || work.has(id)) return 'changed';
      w = null;
    }
    let file = there(id), gone = null, isChanged = false, isElsewhere = false;
    // (Another program can have put a draft of something else here. That one stays: it isn't about what is being deleted.)
    if (file && !w) made.learn?.(id, file.source);
    if (by === 'remove' && ownerOf(id) !== owner) return no('others');
    // What goes with its owner says so in its file: after a restart nothing else does, and one that was discarded shortly before mustn't come back
    // with it. Where that can't be written it goes all the same, and has a row of its own then. (One that is here can still say so from
    // before. That is taken out first, where it can be: what somebody discards always goes. That it went with a companion as one of several has
    // to be out, or it came back by itself.)
    const wentAlong = by === 'remove', wasMarked = !!file?.withCompanion;
    if (file && (wasMarked || !!file.wentAlong !== wentAlong)) {
      const text = writeDraft({ ...file, withCompanion: false, wentAlong }), { rev, code } = await put(id, text, file.rev);
      if (rev) {
        file = { ...file, rev, text };
        if (w) w.base = { rev, text };
      } else if (code === 'changed') isChanged = true; else if (wasMarked || by === 'separate') return no('not-deleted');
    }
    if (!file && !w?.unsent) return no('gone');
    const its = w ?? begin(blank(id), file), state = its.state;
    if (file) {
      // (Only what was seen goes, also when nobody was asked about it. When somebody was faster, that's the same answer from the word and from this.)
      try {
        if (isChanged) throw Object.assign(new Error('The draft has changed.'), { code: 'changed' });
        gone = await store.ask(host.drafts.remove(id, file.rev));
      } catch (error) {
        if (asked && error?.code === 'changed') return no('changed');
        // (Another program wrote over the file this page's drawing was in, so the host has it no more: it isn't kept.)
        if (by === 'remove' && error?.code === 'changed' && w?.base?.text && there(id) && mark(there(id).source) !== mark(w.state.source)) w.unsent = true;
        if (there(id)) return no(error?.noRoom ? 'no-room' : error?.code === 'newer' ? 'locked' : error?.code ?? 'failed');
        // (Somebody else took it away. The last deletion there can be that of another drawing by now, so the Undo of this one writes what is here.)
        if (error?.code) its.unsent = isElsewhere = true;
      }
    }
    // (From here to the answer nothing can fail: what this page holds is either in `work` or in that answer.)
    const rev = file ? gone?.rev ?? files.get(id)?.rev ?? file.rev : undefined, on = isElsewhere ? undefined : rev;
    if (file) its.base = { rev, text: file.text };
    if (asked && its.state !== state) return no('changed');
    if (w) work.delete(id);
    for (const resolve of its.waiting.splice(0)) resolve({ id, became: 'discarded' });
    return { id, w: its, on, which: gone?.which, had: !!gone };
  }
  // The undo of that, for one of `taken`. The host brings the draft back, and this page goes on with it only if it's the
  // one its work was painted on. Anything else that is there by now stays as it is, also what was begun here since: then the
  // work goes on beside it as a new one. Resolves to where the drawing is, { id } or as from keep with "as-new" (in these
  // words), or to why not: then it's still in `taken`, and can be asked for again.
  // Until then its work counts as this page's again: a window that closes meanwhile waits for it. asked: the id this was asked
  // for, whose turn it is.
  async function bringBack(one, words = 'made.draft.backAsNew', asked = one.id) {
    const { w } = one;
    returning.set(w, asked);
    try { return await broughtBack(one, words); } finally { returning.delete(w); }
  }
  async function broughtBack(one, words) {
    const { id, w, on, which } = one, owner = ownerOf(id);
    if (w.state?.text === null && w.base?.text) Object.assign(w, { state: readDraft(w.base.text), unsent: false });
    if (work.has(id)) await send(work.get(id));                // (begun here since; or it's w, when an undo that failed gave it back)
    if (w.id === id) await pause(w);
    let why = null, isBack = false;
    // (Without a number the host had none to take: what is deleted there somebody else took away.)
    if (on !== undefined && w.id === id && w.base?.text && !there(id)) {
      const source = readDraft(w.base.text).source;
      const companion = source?.plan === 'animation' && source.by === 2 ? source.for : undefined;
      try { await store.ask(host.drafts.restore(id, on, which, companion)); isBack = true; await isHereAgain(w); } catch (error) {
        why = error?.code;
        w.unsent ||= why === 'not-found' || why === 'changed';   // (the host has it no more, or another one went since; but this page has it)
      }
    }
    w.paused = false;
    const file = there(id), isIt = !!file && !!w.base?.text && withoutWord(file.text) === withoutWord(w.base.text), isFree = !work.has(id) || work.get(id) === w;
    isBack ||= isIt;
    if (w.id === id && isFree && (isIt || !file)) {
      if (file) w.base = { rev: file.rev, text: file.text };
      if (file || w.unsent) { work.set(id, w); await send(w); }
      if (w.base?.text && w.id === id && !there(id)) return refuse(why, 'not-restored');
    } else if (w.id === id && (w.unsent || !isBack)) await beside(w);
    one.w = null;
    if (w.id !== id && !isBack) return w.refused ? { refused: w.refused } : asNewIn(w, id, words);
    // (It's back under its own id. Another draft of the same skin can be there by now, and that one stays with it.)
    const from = made.apart?.(id, owner);
    return from ? { id, became: 'as-new', from, text: t(words) } : { id };
  }
  // It's back, so its file doesn't say any more that it went along. (Where that can't be written it's still in there until the next save or
  // its discard, and means nothing for one that is here.)
  async function isHereAgain(w) {
    const file = there(w.id);
    if (!file?.wentAlong || file.text !== w.base.text) return;
    const text = withoutWord(file.text), { rev } = await put(w.id, text, file.rev);
    if (rev) w.base = { rev, text };
  }
  // Under an id of its own from here on, also when it can't be saved yet. The first answer after that says so.
  async function beside(w) {
    const source = asItGoes(w, w.state.source);
    if (source !== w.state.source) w.state = { ...w.state, source };
    Object.assign(w, { id: newId(w.id), from: w.id, was: null, record: null, named: (w.state.name ?? w.named ?? w.called) || null, called: null, base: { rev: 0, text: null }, unsent: true });
    work.set(w.id, w);
    return send(w);
  }

  // No room for Undo in the browser. Ask about just what is here now, after putting back any drafts.
  function offer(id, withOwner) {
    const failed = refuse('not-deleted'), owner = ownerOf(id), kept = withOwner ? made.forDeletion?.(id) : null;
    if (!host.removeForGood || (withOwner && !kept)) return failed;
    const ids = () => withOwner ? [...new Set([...files.keys(), ...work.keys()])].filter(at => isKept(at) && !isLocked(at) && ownerOf(at) === owner) : [id];
    const drafts = ids().map(at => ({ id: at, rev: there(at)?.rev, w: work.get(at), state: work.get(at)?.state }));
    const theirs = () => (withOwner && !kind ? unfinishedFor(id) : []), children = theirs();   // (what goes with a companion)
    if (children.some(file => file.locked)) return failed;
    const saved = [...drafts.filter(one => one.rev !== undefined), ...children].map(({ id, rev }) => ({ id, rev }));
    const goesAlong = files => files.map(({ id, rev }) => ({ id, rev }));
    const unchanged = () => ownerOf(id) === owner && ids().length === drafts.length && drafts.every(({ id: at, rev, w, state }) =>
      ownerOf(at) === owner && there(at)?.rev === rev && work.get(at) === w && w?.state === state && !w?.sending)
      && same(goesAlong(theirs()), goesAlong(children)) && !(withOwner && !kind && isWaitedFor(id));
    const forGood = () => inTurn(id, async () => {
      if (!unchanged()) return refuse('changed');
      for (const { w } of drafts) if (w) pause(w);
      let gone = false;
      try {
        // A skin in a drawing: the drawing is written without it first, since that can be refused. What is unfinished of the skin can't come
        // back, so it goes last. Should it have to stay after all, it's an unfinished skin of its own.
        if (kept?.without) {
          await host.removeForGood([], null, unchanged);       // (nothing goes. But this page hears of what another one has changed)
          await kept.without();
        }
        try {
          await host.removeForGood(saved, kept?.id ? kept : null, unchanged);
          gone = true;
        } catch (error) { if (!kept?.without) throw error; console.error(error); }
        await kept?.settled?.();
        const answer = { id, permanent: true };
        return made.named?.(answer) ?? answer;
      } catch (error) {
        return error?.code === 'changed' ? refuse('changed') : failed;
      } finally {
        for (const { id: at, w, state } of drafts) {
          if (!w) continue;
          if (!gone || w.state !== state) { goOn(w); continue; }
          work.delete(at);
          for (const resolve of w.waiting.splice(0)) resolve({ id: at, became: 'discarded' });
        }
      }
    });
    return { ...failed, forGood };
  }
  // A separate animation outlives a missing drawing, and so does one with things in it whose companion was deleted. They have no editor there,
  // but the list can still discard this exact draft and undo that discard.
  const isAlone = { animation: ({ by, for: whose }) => by === 2 && !made.drawing(whose)?.source, scene: ({ for: whose }) => isMadeId(whose) && !made.isMade(whose) };
  const alone = ({ locked, kind: its, source }) => !locked && !!source && !source.deleted && !!isAlone[its]?.(source);
  const animationsAlone = () => [...others.values()].filter(alone).map(({ id, name, rev, source }) =>
    ({ id, rev, name: name || source.play?.name || made.nameOf(source.id) || t('made.myAnimation'), animation: true, new: true }));
  const discardAlone = ({ id, rev }) => inTurn(id, async () => {
    const unchanged = () => others.get(id)?.rev === rev && alone(others.get(id));
    if (!unchanged()) return refuse('changed');
    try {
      const gone = await store.ask(host.drafts.remove(id, rev));
      taken.set(id, { alone: true, rev: gone.rev, which: gone.which });
      return { id };
    } catch (error) {
      if (!error?.noRoom || !host.removeForGood) return refuse(error?.code, 'not-deleted');
      return { ...refuse('not-deleted'), async forGood() {
        try {
          await host.removeForGood([{ id, rev }], null, unchanged);
          return { id, permanent: true };
        } catch (error) { return refuse(error?.code, 'not-deleted'); }
      } };
    }
  });
  const discard = id => inTurn(id, async () => {
    const file = there(id);
    if (file?.owner && !work.has(id)) {
      try {
        let on = file.rev;
        if (file.withCompanion) {
          const text = markLockedDraft(file.text, false);
          if (!text) return refuse('locked');
          on = (await store.ask(host.drafts.save(id, text, on))).rev;
        }
        const { rev, which } = await store.ask(host.drafts.remove(id, on));
        taken.set(id, { rev, which, owner: file.owner.for });
        return { id };
      } catch (error) { return refuse(error?.code, 'not-deleted'); }
    }
    const one = isLocked(id) ? 'locked' : await take(id, 'discard');
    if (one === 'no-room') return offer(id, false);
    // (What the host says about it is about deleting. The words for a save would be wrong here.)
    if (typeof one === 'string') return refuse(['locked', 'gone', 'changed'].includes(one) ? one : 'not-deleted');
    taken.set(id, one);
    return { id };
  });
  const undoDiscard = id => inTurn(id, async () => {
    const one = taken.get(id);
    if (!one?.owner && !one?.alone) return one?.w ? bringBack(one) : refuse('gone');
    try {
      await store.ask(host.drafts.restore(id, one.rev, one.which, one.owner));
      taken.delete(id);
      return { id };
    } catch (error) { return refuse(error?.code, 'not-restored'); }
  });

  // A companion and its draft, for the menu's Delete and its undo (made.remove and made.restore). A lone draft goes first
  // and comes first. Even a locked animation can go with its companion when its envelope still says whose it is.
  // rev: the number of the companion's deletion, as remove gave it; without it, that of the last one here.
  // In an answer of these and of restoreDeleted there can be
  //   draft { code, text }: why the draft couldn't come back, when the companion is there. restore tries it again
  //   beside { id, from, text }: the draft goes on as a new one, with why in words. When that's so of several, others
  //     [{ id, from }] has the rest of them, and the text names them all
  // (A draft can become another skin's while something is done for the one it had. So the owner is asked for once, at the start.)
  const wentWith = (owner, rev) => taken.get(`${owner} ${rev}`) ?? null;
  // The only one that writes these lists. Only that of the number 0, which is any deletion before the start, is ever written over:
  // what isn't back of the one before is in `work` then, or still has its row. rev undefined: the owner is still there, and this
  // should be back with it and isn't. It goes with the owner's next deletion here, or comes with whatever brings the owner back,
  // also after a deletion in another window.
  function remember(owner, rev, ones) {
    taken.set(`${owner} ${rev}`, ones);
    deletions.set(owner, rev);
  }
  // Brings these back one after the other, then their owner (back), with what became of them in its answer. id: as asked for. Where the owner
  // couldn't come back anyway (made.noWayBack), nothing does.
  async function withDrafts(id, owner, ones, back) {
    const no = made.noWayBack?.(id);
    if (no) return { refused: no };
    const late = (wentWith(owner, undefined) ?? []).filter(it => !ones.includes(it)), all = [...ones, ...late].filter(({ w }) => w);
    let why = null;
    const asNew = [];
    const works = all.map(({ w }) => w);
    for (const w of works) returning.set(w, id);               // (a window that closes meanwhile waits for all of them)
    try {
      for (const one of all) {
        const { id: at, became, from, text, refused } = await bringBack(one, 'made.draft.backBeside', id);
        if (refused) why = refused;
        if (became === 'as-new') asNew.push({ id: at, from, text });
      }
    } finally { for (const w of works) returning.delete(w); }
    const answer = await back(), [first, ...others] = asNew;
    if (group && answer.id) why = await group.recover(id) ?? why;
    return { ...answer, ...(why && answer.id && { draft: why }), ...(first && { beside: others.length ? { ...first, text: t('made.draft.backBesideAll', { names: asNew.map(({ id: at }) => nameOf(at)).join(', ') }), others: others.map(({ id: at, from }) => ({ id: at, from })) } : first }) };
  }
  const nameOf = id => all({ every: true }).find(one => one.id === id)?.name ?? made.unnamed?.() ?? t('made.myDrawing');

  // A step still waiting to be written counts as another version too.
  const version = id => work.get(id)?.unsent ? work.get(id).state : files.get(id)?.rev ?? 0;
  if (!kind) made.watchDrafts?.(version);

  // Keep the last stroke before taking the files. A refused save leaves the whole group here.
  // (What is a file of its own stays when its companion goes, and so does what is unfinished of it: goesWith.)
  const pending = id => [...work.values()].filter(w => w.unsent && (kind ? goesWith(w.state.source) === id : w.id === id));
  const unfinishedFor = id => [...others.values()].filter(file => !file.source?.deleted && goesWith(file.owner ?? file.source) === id);
  const isWaitedFor = id => [...kinds.values()].some(one => one.pendingFor(id));
  // on: what somebody was asked about. What waited of that drawing (held) then is kept by now, under the number that its own save got: another
  // window can have written over it since, and nobody was asked about that.
  const asKept = (on, id, held) => (on && held && held.state === on.draft && !held.unsent && work.get(id) === held ? { ...on, draft: held.base.rev } : on);
  async function removeTogether(id, on) {
    // Both attempts to discard a temporary copy may have failed. The
    // host still counts it as work even though no editor can open it.
    for (const file of others.values()) {
      if (file.source?.deleted && file.source.for === id && !file.locked) await finishDeleted(file);
    }
    const held = work.get(id), managers = [...kinds.values()], children = () => unfinishedFor(id), waiting = () => isWaitedFor(id);
    if (!children().length && !waiting()) return null;
    const rev = made.get(id)?.rev;
    if (!rev) return refuse('gone');
    await Promise.all([...pending(id).map(send), ...managers.map(one => one.sendFor(id))]);
    if (pending(id).length || waiting()) return refuse('not-deleted');
    const drawing = there(id), together = children();
    if (on && version(id) !== asKept(on, id, held).draft) return refuse('changed');
    if (drawing && !drawing.locked) together.push({ id, ...drawing });
    if (together.some(file => file.locked && !file.owner)) return refuse('locked');
    const answer = await group.remove(id, together, async () => {
      await host.drafts.list();
      if (children().length || waiting() || pending(id).length || (there(id) && !isLocked(id))) return refuse('changed');
      return made.remove(id, { rev: on?.rev ?? rev, draft: version(id), together: true });
    });
    if (answer.id) remember(id, answer.rev, []);
    return answer.noRoom && !answer.draft ? offer(id, true) : answer;
  }

  // All drafts of that owner go: a skin can have several, since each window can have begun one. The one that was asked for goes last
  // and comes back first. So it stays with the owner, also by a row of the list, where the newest is the one that went with it.
  const remove = (id, on) => inTurn(id, async () => {
    if (on || group) {
      await host.drafts.list();                              // (another tab may have begun one)
      if (on && (made.get(id)?.rev !== on.rev || version(id) !== on.draft)) return refuse('changed');
      const answer = group && await removeTogether(id, on);
      if (answer) return answer;
    }
    // What only this page has is kept first. So it's in the list, too, and comes back after a restart. While the host refuses it nothing goes.
    const owner = ownerOf(id), waits = () => [...work.values()].filter(w => w.unsent && ownerOf(w.id) === owner && !isNothing(w, w.state.source));
    const held = work.get(id);
    await Promise.all(waits().map(send));
    if (waits().length) return waits().some(w => w.noRoom) ? offer(id, true) : refuse('not-deleted');
    on = asKept(on, id, held);
    const asked = new Set(), gone = [];
    const next = () => [...work.keys(), ...files.keys()].find(one => one !== id && !asked.has(one) && isKept(one) && ownerOf(one) === owner) ?? (asked.has(id) ? null : id);
    let why = null;
    for (let at; !why && (at = next());) {
      asked.add(at);
      const away = () => (isLocked(at) ? 'gone' : take(at, 'remove', on, owner));
      let one = await away();
      // (The host has just found another one there. That one goes too, and what this page still had goes on beside it.)
      if (one === 'changed' && !on) one = await away();
      if (typeof one !== 'string') gone.unshift(one); else if (one !== 'gone') why = one;
    }
    // What should be back since an earlier try and isn't goes with this deletion. (Of these drafts themselves the host may have
    // had none to delete now, but then: that is what they're painted on.)
    const late = (wentWith(owner, undefined) ?? []).filter(it => it.w), again = one => late.find(it => it.w === one.w);
    const mine = gone.map(one => { const it = again(one); return it && it.on === one.w.base?.rev ? it : one; });
    const went = [...mine, ...late.filter(it => !gone.some(one => one.w === it.w))];
    const answer = why ? refuse(why === 'others' || (why === 'changed' && on) ? 'changed' : 'not-deleted')
      : await made.remove(id, on && { rev: on.rev, draft: gone.length ? gone[0].on ?? files.get(id)?.rev ?? 0 : on.draft });
    if (answer.id) {
      remember(owner, answer.rev, went);
      taken.delete(`${owner} undefined`);
      return answer;
    }
    let no = null;
    for (const one of mine) no = (await bringBack(one, undefined, id)).refused ?? no;
    if (!no) return why === 'no-room' || answer.noRoom ? offer(id, true) : answer;
    remember(owner, undefined, went.filter(({ w }) => w));
    return { ...answer, draft: no };
  });
  const restore = (id, rev) => inTurn(id, () => {
    const owner = ownerOf(id), its = rev ?? deletions.get(owner);
    return withDrafts(id, owner, wentWith(owner, its) ?? [], () => made.restore(id, its));
  });

  // ---------- the deleted ones ----------
  // Only for an animation in a drawing. The copy and every editor's
  // changes have separate ids and separate rows, even after a restart.
  async function setAside(source, id, permanent) {
    await ready;
    const waiting = () => pending(source.for).filter(w => w.state.source?.id === source.id);
    await Promise.all(waiting().map(send));
    if (waiting().length) return refuse('not-deleted');
    let gone;
    if (!permanent) {
      const noRoom = () => ({ refused: { code: 'no-undo', text: t('made.skin.no.no-undo', { name: source.play.name }) } });
      if (await atLimit()) return noRoom();
      const text = writeDraft({ name: source.play.name, source: { ...source, deleted: true } });
      const saved = await put(id, text, 0);
      if (!saved.rev) return saved.noRoom || ['too-big', 'too-many', 'too-much', 'write-failed', 'no-space'].includes(saved.code)
        ? noRoom() : refuse(saved.code, 'not-deleted');
      try { gone = await store.ask(host.drafts.remove(id, saved.rev)); }
      catch (error) {
        // The companion still has it. Don't leave a temporary copy taking a slot.
        await store.ask(host.drafts.remove(id, saved.rev, true)).catch(() => {});
        return error?.noRoom || error?.code === 'write-failed' ? noRoom() : refuse(error?.code, 'not-deleted');
      }
    }
    async function cancel() {
      if (!gone) return;
      try {
        const back = await store.ask(host.drafts.restore(id, gone.rev, gone.which, source.for));
        await store.ask(host.drafts.remove(id, back.rev, true));
      } catch { /* The host may have no space to take it back. */ }
    }
    // Only the revisions seen before the write go. If one can't go it
    // stays unfinished, even though its animation is gone.
    const edits = [...files].filter(([, { source: s }]) => !s?.deleted && s?.for === source.for && s.id === source.id);
    const changes = [];
    async function discardChanges() {
      for (const [draft, file] of edits) {
        if (file.locked || work.get(draft)?.unsent) continue;
        const result = await take(draft, 'separate', { draft: file.rev });
        if (typeof result !== 'string') changes.push({ id: draft, on: result.on, which: result.which });
      }
    }
    // Undo of this deletion brings its unfinished changes back too. Each
    // has its own row and may already have come back through that row.
    async function undo() {
      for (const { id, on, which } of changes) {
        if (files.get(id)?.rev !== on) continue;
        try { await store.ask(host.drafts.restore(id, on, which, source.for)); }
        catch (error) { return refuse(error?.code, 'not-restored').refused; }
      }
    }
    return { cancel, discardChanges, undo, ...(waiting().length && refuse('changed')) };
  }
  const atLimit = async () => (await (host.allDrafts ?? host.drafts.list)()).files.length >= MOST_MADE;

  async function finishDeleted({ id, rev, source }) {
    const { animationProof } = await import('./animations-in-drawing.js');
    const used = animationProof(made.drawing(source.for), source);
    try { await store.ask(host.drafts.remove(id, rev, used ?? false)); }
    catch (error) {
      // The companion changed after the check. Discard just this revision.
      if (used && error?.code === 'changed' && error.now?.rev === rev) {
        await store.ask(host.drafts.remove(id, rev)).catch(() => {});
      } else if (used && error?.code === 'changed' && error.now?.rev > rev) {
        // A second window may have discarded this press before it finished.
        try {
          const row = (await host.drafts.deleted()).all.find(one => one.id === id && one.rev === error.now.rev);
          if (!row || !same(readDraft(row.text).source, source)) return;
          const back = await store.ask(host.drafts.restore(id, row.rev, row.which, source.for));
          await store.ask(host.drafts.remove(id, back.rev, used));
        } catch { /* Leave the copy for the next start. */ }
      }
    }
  }

  // Never recreate a used draft from an old row. Only the exact deletion
  // can come back, and it goes straight through the same press as Use it.
  const cannotReturn = code => refuseIn(code, 'not-restored', 'made.play.no.');
  const returnDeleted = draft => inTurn(draft.id, async () => {
    const { id, which, text } = draft, file = readDraft(text), { source } = file;
    if (!source?.deleted || file.locked) return refuse('gone');
    const { alreadyBack, restoreAnimation } = await import('./animations-in-drawing.js');
    const back = () => alreadyBack(made.drawing(source.for)?.source, source, id);
    const now = made.drawing(source.for), present = back();
    if (!now?.source) return refuse('gone');
    if (present) return present;
    if (now.locked) return refuse('newer');
    let rev = draft.rev;
    if (draft.live) {
      if (others.get(id)?.rev !== rev || others.get(id).text !== text) return refuse('changed');
    } else {
      if (await atLimit()) return cannotReturn('too-many');
      try {
        const restored = await store.ask(host.drafts.restore(id, rev, which, source.for));
        if (restored.text !== text) return refuse('changed');
        rev = restored.rev;
      } catch (error) { return back() ?? cannotReturn(error?.code); }
    }
    let current = source;
    try {
      return await restoreAnimation(made, source, id, async pending => {
        const next = { ...source, pending };
        const saved = await put(id, writeDraft({ ...file, source: next }), rev, 'animation');
        if (!saved.rev) return saved.code === 'too-big' ? refuse('too-big') : cannotReturn(saved.code);
        rev = saved.rev;
        current = next;
      });
    } finally { await finishDeleted({ id, rev, source: current }); }
  });

  const standIn = row => made.standIn?.(row) ?? row.id;        // what the owner in a row is asked for by
  // The ones that were deleted and can be brought back, for the menu: { rows, more, days } as made.deleted gives them, or
  // null when the host has no such list. A companion's row has the drawing that went with it: draft { rev, which, text, name,
  // was, source, at }, or null. Any other unfinished one (its companion never was, is there, or went later) has a row of
  // its own: rev and design null, and source for its picture. A list that can't be read leaves the other one as it is.
  // A row that isn't a companion's or a drawing's says so: kind ("companion-skin", …) and `for`, whose list it's in (listOf in
  // engine/made-file.js); its draft has an id, too, its own. (Of the unfinished ones of a kind only when this page keeps those: forKind.)
  // What was in a companion somebody made (a skin, an animation, unfinished ones of these) can't come back while that is deleted itself. Its row
  // says so with `waits`, and has no such field once the companion is here again: "first", that has to come back first, or "gone", it can't any more:
  // the list has all there is, and the companion isn't in it. (A host leaves out what a newer version of the app wrote, without a word. So "gone"
  // is wrong for a companion that was deleted there, until the app is updated.)
  function addDeleted(rows, { id, rev, which, text, at: when }, file, grouped) {
    if (!isMadeId(id) || file.problem || file.locked || there(id) || isLocked(id) || work.get(id)?.unsent) return;
    const read = made.asNow?.(id, file) ?? file, { source } = read, whose = kind && { kind: format, for: listOfWork(source), id: source.id }, at = Number.isFinite(when) ? when : null;
    if (!work.has(id)) made.learn?.(id, source);
    // (Of one companion or thing there can be more: a draft that was discarded, then the next one. Which of them went with it is
    // known of a deletion here. Of any other it's the newest that says so and went at about the same time: the hosts give that first. The
    // number 0 is any deletion before the start. One that was discarded has a row of its own, however shortly before that was.)
    function isIts(one) {
      if (grouped?.has(one.id)) return false;
      const went = one.rev === 0 ? null : wentWith(ownerOf(standIn(one)), one.rev);
      return went ? went.some(it => it.had && it.id === id && it.on === rev && it.which === which) : !!file.wentAlong && Math.abs(one.at - at) <= TOGETHER;
    }
    const ofIt = rows.filter(one => one.rev !== null && (kind ? one.kind === whose.kind && one.for === whose.for && one.id === whose.id : !one.kind && one.id === id));
    const row = ofIt.find(one => !one.draft && isIts(one)), named = row ?? ofIt[0], its = named ?? made.drawing(id);
    // (Where everything it says is there already, or comes back with that row, nothing would come back with it.)
    const isThere = its?.source && mark(its.source) === mark(source) && isCalled(read.name, its.name) && (!read.enablePointer || made.isPointerOn(id));
    if (isThere && !(kind === 'animation' && source.by === 2) && (!!kind || read.was !== null || hasAll(its.source, source))) return;
    const draft = { ...(kind && { id }), rev, which, text, at, ...read };
    if (row) Object.assign(row, { draft, at: Math.max(row.at, at) || null });
    else rows.push({ id, rev: null, at, name: draft.name ?? named?.name ?? made.drawing(id)?.name ?? null, design: null, source, draft, ...whose });
  }
  // What a companion that is deleted would bring back with it: the source it was last deleted with, or null when none is among these rows.
  const lastOf = (rows, id) => rows.find(one => !one.kind && one.rev !== null && one.id === id)?.source ?? null;
  // Of the deleted skins of a drawing: when its companion hasn't got that skin again, or wouldn't bring it back. Of several that are just the
  // same it's the newest. (They're looked at each time, so they are right again when the companion itself comes back.)
  function isMissing(row, i, rows) {
    if (!row.isInDrawing) return true;
    const its = made.isMade(row.for) ? holding(row.for) : { skins: lastOf(rows, row.for)?.skins ?? [] };
    return !!its && !its.skins.some(({ id }) => id === row.id) && !rows.slice(0, i).some(one => one.isInDrawing && one.for === row.for && same(one.source, row.source));
  }
  // The skin or the animation of a row as the companion, deleted itself, would bring it back, or nothing.
  const insideOf = ({ kind: its, for: whose, id }, rows) => lastOf(rows, whose)?.[its === 'companion-skin' ? 'skins' : 'plays']?.find(one => one.id === id);
  async function deleted() {
    await Promise.all([ready, ...[...kinds.values()].map(one => one.ready)]);
    const listed = (list, whose) => Promise.resolve().then(list).catch(error => { console.error(`The deleted ${whose} can't be listed:`, error); return null; });
    const [ones, drafts] = await Promise.all([listed(() => made.deleted?.(), 'companions'), listed(() => host.drafts.deleted?.(), 'drafts')]);
    if (!ones && !drafts) return null;
    const rows = (ones?.rows ?? []).filter(isMissing).map(row => ({ ...row, draft: null }));
    const grouped = new Set(), separate = [], animations = [];
    for (const one of drafts?.all ?? []) {
      const read = readDraft(one?.text);
      if (read.problem) continue;
      const owner = read.kind ? listOfWork(read.owner ?? read.source) : one.id;
      if (read.source?.deleted) {
        if (!read.locked && !others.has(one.id)) animations.push({ ...one, ...read });
        continue;
      }
      if (read.kind === 'animation' && read.source?.by === 2 && !made.isMade(owner) && read.withCompanion) continue;
      if (read.withCompanion && !made.isMade(owner)) grouped.add(owner);
      else separate.push([one, read]);
    }
    // A full disk can refuse even the discard after a failed Bring back.
    // Keep that marked copy available here too, never among unfinished ones.
    for (const file of others.values()) if (file.source?.deleted && !file.locked) animations.push({ ...file, live: true });
    if (animations.length) {
      const { samePicture, alreadyBack, animationProof } = await import('./animations-in-drawing.js');
      for (const draft of animations) {
        const { source, at = null } = draft, isHere = made.isMade(source.for), now = isHere ? made.drawing(source.for) : { source: lastOf(rows, source.for), kept: true };
        if (now?.source ? alreadyBack(now.source, source, draft.id) || animationProof(now, source) : isHere) continue;
        if (rows.some(row => row.for === source.for && row.source?.deleted && samePicture(row.source, source))) continue;
        rows.push({ kind: 'companion-animation', for: source.for, id: source.id, name: source.play.name, rev: null, design: null, at, source, draft });
      }
    }
    for (const [one, read] of separate) try {
      if (read.kind === kind) addDeleted(rows, one, read, grouped); else kinds.get(read.kind)?.addDeleted(rows, one, read);
    } catch (error) { console.error(error); }
    const isWhole = !!ones && !!drafts && !ones.more && !drafts.more;
    function waiting(row) {
      const { for: whose } = row;
      if (!row.kind || KINDS[row.kind]?.isApart || !isMadeId(whose) || made.isMade(whose) || !(row.isInDrawing || row.rev === null)) return [row];
      const canCome = !isWhole || isKept(whose) || isLocked(whose) || rows.some(one => !one.kind && one.id === whose), its = insideOf(row, rows);
      // (Unfinished changes of a skin that say just what comes back with the companion, its name too: nothing would come back with them.)
      if (its && !row.isInDrawing && row.kind === 'companion-skin' && (row.name ?? its.name) === its.name && mark(skinWork({ for: whose, skin: its })) === mark(row.source)) return [];
      return [{ ...row, name: row.name ?? its?.name ?? null, waits: canCome ? 'first' : 'gone' }];
    }
    return { rows: rows.flatMap(waiting).sort((a, b) => b.at - a.at), more: !!(ones?.more || drafts?.more), days: ones?.days ?? null };
  }
  // Brings one of these rows back: a companion with its drawing, as `restore` does, or only a drawing. Answers like
  // `restore`, or for a drawing alone like `undoDiscard`. What this page still has of the drawing itself comes back.
  function restoreDeleted(row) {
    if (row.draft?.source?.deleted) return returnDeleted(row.draft);
    if (row.kind && !kind) return (kinds.get(WORKS.find(one => row.kind === `companion-${one}`)) ?? made).restoreDeleted(row);
    return rowBack(row, row.draft?.id ?? row.id, row.rev === null ? null : standIn(row)).then(answer => made.named?.(answer) ?? answer);
  }
  // A file that has no page, by its row (otherFiles in maker/companions.js). When what is unfinished of it is kept here, too, that goes with it
  // and comes back with it (restoreDeleted), as on a page.
  function removeFile(row) {
    if (kind) return remove(standIn(row)).then(answer => made.named?.(answer) ?? answer);
    const keeper = KINDS[row.kind]?.isApart && kinds.get(WORKS.find(one => row.kind === `companion-${one}`));
    const isAsShown = () => made.otherFiles().some(one => one.id === row.id && one.kind === row.kind && one.rev === row.rev);
    return (keeper && isAsShown() ? keeper : made).removeFile(row);
  }
  // id: the draft's. asked: what its owner is asked for by, null for a drawing alone.
  const rowBack = ({ rev, which, name, draft }, id, asked) => inTurn(asked ?? id, async () => {
    // (By its text too: a host counts anew at each start, and what was deleted before that has the number 0.)
    const isIts = one => !!draft && one.id === id && one.w.base?.rev === draft.rev && one.w.base.text === draft.text;
    function fromRow() {
      const w = begin(blank(id), draft);
      w.called ??= name;
      return { id, w, on: draft.rev, which: draft.which, had: true };
    }
    // (A drawing's row is there for another try. So nothing is remembered of it, and another discard keeps its undo.)
    if (rev === null) { const last = taken.get(id); return bringBack(last?.w && isIts(last) ? last : fromRow()); }
    // With a companion comes all that went with that deletion here, as with its Undo. (The number 0 can be any deletion.)
    const owner = ownerOf(asked);
    let ones = (wentWith(owner, rev) ?? []).filter(one => one.w && (rev !== 0 || isIts(one)));
    if (draft && !ones.length) remember(owner, rev, ones = [fromRow()]); else deletions.set(owner, rev);
    return withDrafts(asked, owner, ones, () => made.restore(asked, rev, which));
  });

  // ---------- for the list ----------
  // [{ id, name, new, locked, source }]. new: there is no companion yet. name null: it has none so far. source: for its
  // picture, also of a drawing nothing can be built of yet; null when a locked one can't be shown. every: also those that
  // say what their companion says already.
  function all({ every = false } = {}) {
    const list = new Map();
    const add = (id, name, source, locked = false) => {
      const now = made.drawing(id);
      list.set(id, { id, name: name || now?.name || null, new: !now, locked, source, ...(locked && files.get(id)?.owner && { canDiscard: true }) });
    };
    // A newer animation still locks its slot. Its problem row is enough:
    // don't also offer it as a drawing without a name.
    for (const id of left) {
      if (!reported().some(one => one.id === id && one.problem === 'newer' && one.companion)) add(id, null, null, true);
    }
    for (const id of files.keys()) {
      const file = there(id);
      if (!kind && file?.locked && problemLabel(file.text)?.companion) continue;
      if (file && (every || file.locked || !keptIn(id, file))) add(id, file.name, file.source, file.locked);
    }
    for (const [id, w] of work) if (w.unsent && w.state.source && !isLocked(id) && !isNothing(w, w.state.source)) add(id, w.state.name ?? w.named, w.state.source);
    return [...list.values()];
  }
  // What this page holds and the host hasn't confirmed: changed, waiting, under way or refused. text: why, when it was refused.
  // One that isn't a drawing's says so: kind "skin" or "animation".
  const unsent = () => [...[...new Set([...work.values(), ...returning.keys()])].filter(w => w.unsent).map(w => ({ id: w.id, text: w.refused?.text ?? null, ...(kind && { kind }) })), ...[...kinds.values()].flatMap(one => one.unsent())];
  // All unfinished ones, of every kind and for any companion: they share the room for 50, so whoever hears that there is none left has to
  // see them all. A companion: { kind: "companion", id, name, locked }, to be discarded here; anything else: { kind: "companion-skin", …, for (whose
  // list it's in), id, name, locked }, with the `discard` of those. What can't be read of one is null. (Of a kind that
  // nobody keeps on this page it's as the files say it.)
  const about = (its, { id, name, locked }) => ({ kind: its ? `companion-${its}` : 'companion', ...(its ? made.about?.(id) : { id }), name, locked });
  const unfinished = () => [...all().map(one => about(kind, one)), ...(kind ? [] : WORKS.flatMap(one => kinds.get(one)?.unfinished() ?? unheld(one)))];
  const unheld = one => [...others.values()].filter(read => read.kind === one && !read.source?.deleted)
    .map(({ name, locked = false, source, owner, id }) => ({ kind: `companion-${one}`, for: listOfWork(owner ?? source), id: owner ? owner.id ?? id : source?.id ?? null, name, locked }));

  // The same for the drafts of another kind; kept: what keeps those things (see above). It reads the host's list from here, because
  // a host's own is as old as the page (desktop/app/made-host.js), and this can come any time.
  function forKind(its, kept) {
    if (kinds.has(its)) throw new Error(`The drafts of this kind are kept already: ${its}.`);
    const list = async () => ({ ...await store.ready, files: [...others.values()], problems: [] });
    const one = createDrafts({ host: { files: host, removeForGood: host.removeForGood, allDrafts: host.drafts.list, drafts: { ...host.drafts, list } }, made: kept, wait, again, kind: its });
    kinds.set(its, one);
    if (stopped) one.stop();
    return one;
  }

  return {
    ready, open, keep, use, discard, undoDiscard, remove, restore, deleted, restoreDeleted, removeFile, all, unfinished, unsent, forKind, addDeleted, changeSkins,
    isKept, pendingFor: id => pending(id).length > 0, sendFor: id => Promise.all(pending(id).map(send)),
    isHere: id => !!there(id) || work.has(id),                 // the same, or this page has it open
    isEarlier: id => !!work.get(id)?.isEarlier,                // whether this page has it open, and it was there before that
    settled: id => inTurn(id, async () => ({ id })),           // resolves when everything is done that was asked for this one before, or for what it's about
    ...(kind ? {
      read, rename, undone, setAside,
      holding: id => work.get(id) ?? null,
      idOf: w => work.get(w.id) === w ? w.id : null,
    } : { holding, animationsAlone, discardAlone }),
    // From here on what this page has of it is a new one, whatever it began as.
    anew(id) {
      const w = work.get(id);
      if (!w) return;
      if (!w.base) begin(w);
      Object.assign(w, { was: null, record: null, named: w.named ?? w.called, called: null });
    },
    // Sends all of that now, for a page that is hidden or closed. Resolves to what is unsent then. refused: false asks no
    // more for what was refused before (that is tried again on its own).
    async flush({ refused: also = true } = {}) {
      const undone = [...returning].filter(([w]) => w.unsent).map(([, id]) => turns.get(id));
      // (What "Use it" was pressed with went first: then the newer one too.)
      const all = async w => { await send(w); if (w.unsent && !w.refused && w.sent !== w.state) await send(w); };
      await Promise.all([...[...kinds.values()].map(one => one.flush({ refused: also })), ...undone, ...[...work.values()].filter(w => w.unsent && (also || w.sending || !w.refused)).map(all)]);
      return unsent();
    },
    // Include ones the host never loaded and locked drafts of every kind.
    problemEntry: host.drafts.problemEntry,
    problems: () => [...reported(),
      ...live().filter(one => one.problem || one.locked).map(({ id, rev, text, name, problem = 'newer' }) => {
        const label = problemLabel(text);
        return { id, rev, problem, ...label, name: name || label?.name || work.get(id)?.state?.name };
      })],
    // fn(id, answer) hears of every change of a draft; answer as from keep, when it's about one this page has sent.
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // Nothing is sent or heard any more.
    stop() { if (offProblems) offProblems(); stopped = true; for (const one of kinds.values()) one.stop(); store.stop(); for (const w of work.values()) clearTimeout(w.timer); },
  };
}
