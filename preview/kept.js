// Where the preview keeps the companions a person made, and the drawings they still work on (drafts): in the browser's
// storage, one entry each, so they are still there when the page is loaded again and in every tab that has it open.
// The host's side of runtime/made.js and maker/drafts.js, which answers like the desktop app does (the codes in
// runtime/README.md). Both are kept in the same way (createStore), each with its own entries, numbers and limits, and one lock for both.
// setOnScreen(id, on): puts one on the screen or takes it off, and keeps that.
// storage: a localStorage; without one (a browser that allows none) they are here until the page is loaded again. One that says
// of every write whether it worked, wrote(worked, key, error), says last that this one didn't when there was no room for it.
// page: where the storage events of other tabs come in (window).
// locks: navigator.locks, so only one tab at a time reads what is kept and changes it. Without them (a page that
// isn't served securely) that holds only within this tab.
//
// An entry is the number of its last change and its file's text, "7 { ... }", or only the number once it's deleted:
// such an entry stays, so a tab that was behind can't bring the companion back. The next number is one more than the
// highest there is. A tab that changed something tells its own page; the others read again when the storage says
// that it changed. What somebody wrote or cleared there in another way gets a number of its own then, also when the
// storage has no room to write that down: so nothing goes over what this page hasn't seen.
// The limits are the app's (LIMITS and MAX_FILE in engine/made-file.js), though a browser's storage is usually full
// long before. Ordinary deletion refuses longer files ("newer"). Only the confirmation
// on an individual problem can remove one.
//
// What was deleted stays in its entry, for an undo and the list: "-8 1700000000000 { ... }", the number of the deletion, when
// that was and the text. A delete needs room for the time, an undo gives it back. The newest ones
// of each kind keep their text (MOST_LISTED), as long as there is room.
// A draft that was used, or in which nothing was left, stays in the same way with 0 for the time, "-8 0 { ... }": no list has it, but whoever
// knows its number can bring it back. That is only the page it was used in, which has its text itself: from the storage that goes
// when a page is opened the next time, where there are locks.
//
// When the storage is full, room is made only from what is over: first the texts of drafts that were used, then those of what was deleted
// longest ago. (Of both kinds, so both have one lock.) A companion (or a skin, an animation) and what was unfinished for it went together, and
// they count as one: all of their texts go, or none. Nothing goes that belongs to the companion, the skin, the animation or the draft that is
// written, however long ago it was deleted: a deletion or an undo takes several writes, and what one of them gave up the next could need.
// Where that isn't enough the write is refused, and all is as it was. One that was used takes nobody's place.
//
// A write counts once the very entry can be read there again. Some browsers drop one without an error (in private windows, for example): that is
// answered like one that was refused ("write-failed"), before any number goes up and before a page hears of it.
//
// A draft is looked at before it's kept, and when it's found: one that a newer version wrote stays exactly as it is
// ("newer"), and a damaged one goes aside, to an entry whose key ends with ".damaged", and is named in the list.
import { LIMITS, bytesIn, goesWith, isMadeId, isTooDeep, isTooLong, listOfWork, markLockedDraft, MAX_FILE, MOST_MADE, problemLabel, readDraft, readKept, readTaken } from '../engine/made-file.js';

const MOST_LISTED = { count: 50, bytes: 4 * 1024 * 1024 };     // of the deleted ones in one answer
const KEYS = { made: 'made.', drafts: 'draft.' };
const LOCK = 'companions.made';
const TOGETHER = 60 * 1000;                                    // ms
const MOST_ASIDE = 20;                                         // damaged entries kept for one id. One more stays where it is
// Leave at least a million changes before the old reader's limit. Only the number is suspect:
// a deletion is still a deletion, and its time and text still belong to Undo.
const TOO_HIGH = 9e15 - 1000000;
// { rev, text, was }: text null for a deleted one, was: { text, at } of it, or null.
const GONE = /^-(\d+) (\d+) ([\s\S]*)$/;
const write = ({ rev, text, was = null }) => (text !== null ? `${rev} ${text}` : was ? `-${rev} ${was.at} ${was.text}` : String(rev));
function read(entry) {
  const [, gone, at, before] = entry.match(GONE) ?? [], [, rev = gone, text = null] = entry.match(/^(\d+)(?: ([\s\S]*))?$/) ?? [];
  if (rev === undefined) return { rev: 0, text: entry, was: null };   // (no number: not written here)
  return { rev: Number(rev) < TOO_HIGH ? Number(rev) : 0, text, was: gone ? { text: before, at: Number.isSafeInteger(Number(at)) ? Number(at) : 1 } : null };
}

// What was deleted and still has its text, [key, entry], the longest ago first.
function textsIn(storage) {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(key => Object.values(KEYS).some(kind => key?.startsWith(kind) && isMadeId(key.slice(kind.length))));
  return keys.map(key => [key, read(storage.getItem(key) ?? '')]).filter(([, { was }]) => was).sort(([, a], [, b]) => a.was.at - b.was.at || a.rev - b.rev);
}
// Whose a text is. its: the key of the companion, skin, animation or hat. The draft of one of the last three has an id of its own and says whose it
// is, and so does a file with a skin that was taken out of a drawing. isMarked: a draft that went with the companion itself
// (maker/drafts-with-companion.js). names: the ids of all it belongs to. (Ours aren't among them, nor everybody: they have as many skins and hats as somebody likes.)
function whoseIs(key, text) {
  const isDraft = key.startsWith(KEYS.drafts), id = key.slice((isDraft ? KEYS.drafts : KEYS.made).length);
  const { withCompanion: isMarked = false, source: read, owner } = isDraft ? readDraft(text) : {}, taken = isDraft ? null : readTaken(text);
  const source = owner ?? read;
  const whose = listOfWork(source) ?? taken?.for, thing = source?.id ?? taken?.skin.id;
  return { its: KEYS.made + ((isMarked ? whose : thing) ?? id), isMarked, names: [id, thing, whose].filter(isMadeId) };
}
// The same as [{ its, at, keys, names }]: what went together, and comes back together, is one. That is what was marked, and what went at about
// the same time (as in maker/drafts.js). One that was used goes alone, and has no names: all of it is somewhere else. Not among them is a draft
// that is marked and whose companion is there: it's on its way out or back, and nothing else has it.
function goneIn(storage) {
  const all = [];
  for (const [key, { was: { text, at } }] of textsIn(storage)) {
    // A deeply nested deletion from a later version cannot give up its text.
    if (at && deepProblem(text, key.startsWith(KEYS.drafts) ? inDraft : inKept) === 'newer') continue;
    const { its, isMarked, names } = at ? whoseIs(key, text) : { its: key, isMarked: false, names: [] };
    if (isMarked && read(storage.getItem(its) ?? '0').text !== null) continue;
    const one = at ? all.findLast(other => other.at && other.its === its && (isMarked || other.isMarked || at - other.at <= TOGETHER)) : null;
    if (one) Object.assign(one, { at, isMarked: isMarked || one.isMarked, keys: [...one.keys, key], names: [...one.names, ...names] });
    else all.push({ its, at, isMarked, keys: [key], names });
  }
  return all;
}
// Of those, what can give its text for this file.
function overFor(storage, key, { text, was }) {
  const { names } = whoseIs(key, was?.text ?? text);
  return goneIn(storage).filter(one => !one.keys.includes(key) && !one.names.some(name => names.includes(name)));
}
// Writes an entry and looks whether it's there. When it isn't, what was there before is again, as after a write that was refused. Where nothing
// was before, only a beginning of this very entry is taken away: anything else another tab can have put there (where there are no locks).
function writeTo(storage, key, entry) {
  const before = storage.getItem(key);
  storage.setItem(key, entry);
  const now = storage.getItem(key);
  if (now === entry) return;
  const error = new Error(`What was written to ${key} isn't there.`);
  if (now !== before) try {
    if (before !== null) storage.setItem(key, before); else if (entry.startsWith(now)) storage.removeItem(key);
  } catch (e) { console.error(e); }
  storage.wrote?.(false, key, error);
  throw error;
}
const withoutText = (storage, key) => storage.setItem(key, write({ ...read(storage.getItem(key)), was: null }));
const quota = error => /quota/i.test(error?.name);
// Writes an entry, where the storage is full in the place of what is over. When that isn't enough either, that stays.
function put(storage, key, file) {
  const entry = write(file), out = [];
  let left = null;
  for (;;) {
    try { return writeTo(storage, key, entry); } catch (error) {
      try {
        if (!quota(error)) throw error;
        left ??= overFor(storage, key, file);
        if (!left.length) throw error;
        for (const one of left.shift().keys) {
          const was = storage.getItem(one);
          withoutText(storage, one);
          out.push([one, was]);
        }
      } catch {
        for (const [its, was] of out) try { writeTo(storage, its, was); } catch (e) { console.error(e); }
        if (out.length) storage.wrote?.(false, key, error);    // (putting them back worked, and this didn't)
        throw error;
      }
    }
  }
}

// What a draft's text is: null when it's a good one.
function draftProblem(text, moving = false) {
  const { problem, locked, owner } = readDraft(text);
  return problem ? 'damaged' : locked && !(moving && owner) ? 'newer' : null;
}
const inDraft = text => draftProblem(text, true);
// The same of the other files, for the list of the deleted ones. (One that is only refused is in it: its name can be read.)
const inKept = text => { const { problem = null } = readKept(text); return problem === 'refused' ? null : problem; };

function deepProblem(text, check) {
  return !isTooLong(text) && isTooDeep(text) ? check(text) : null;
}

export function createKept({ setOnScreen, storage = null, page = null, locks = null }) {
  const made = createStore({ key: KEYS.made, storage, page, locks, limits: LIMITS, children: () => drafts.live() });
  const drafts = createStore({ key: KEYS.drafts, storage, page, locks, wrongIn: inDraft, anyChange: true,
    limits: { file: MAX_FILE, count: MOST_MADE, together: Infinity }, isKept: made.isStill, hasOwner: made.has });
  // Only after a second press. Check all the numbers under one lock before taking anything away. The companion goes first: when that is
  // refused nothing has gone, and when the page ends after it, its drafts are still there, as unfinished ones.
  const removeForGood = (files, owner, unchanged = () => true) => made.inTurn(() => {
    drafts.catchUp();
    if (owner) made.checkRemoval(owner.id, owner.rev);
    for (const { id, rev } of files) drafts.checkRemoval(id, rev);
    if (!unchanged()) throw Object.assign(new Error('The drafts have changed.'), { code: 'changed' });
    if (owner) made.erase(owner.id);
    for (const { id } of files) try { drafts.erase(id); } catch (error) { if (!owner) throw error; console.error(error); }
  });
  return {
    ...made.store, removeForGood,
    setOnScreen: async (id, on) => { await setOnScreen(id, on); },
    drafts: drafts.store,
  };
}

// key: what its entries' keys start with, before the id. limits: how long a text may be, how many there may be, and how
// long all of them together. wrongIn(text): "newer", "damaged" or null, for a store that looks at its texts.
// anyChange: a delete and an undo needn't name the change they build on; without it they are for the newest one.
// isKept(id, rev): whether the other store still has that one with this number, asked under the lock of both.
function createStore({ key: KEY, storage, page, locks, limits, wrongIn = null, anyChange = false, isKept, hasOwner, children }) {
  const idIn = key => (key?.startsWith(KEY) && isMadeId(key.slice(KEY.length)) ? key.slice(KEY.length) : null);
  const files = new Map();                                     // id -> { rev, text, was }, as `read` has them: as this page was told
  const unwritten = new Map();                                 // id -> its entry there, when the number here differs
  const listeners = new Set();
  const issues = new Set();
  const snapshots = new Map();                                 // the exact strings listed, including entries without a number
  const damaged = new Map();                                   // the key of a damaged one, where it is now -> its id
  let small = 0;                                               // storage count after reaching the boundary
  let last = 0;                                                // the highest number so far

  const nothing = { rev: 0, text: null, was: null };
  const now = id => { const { rev, text } = files.get(id) ?? nothing; return { id, rev, text }; };
  const no = (code, message, id = null) => Object.assign(new Error(message), { code, ...(id && { now: now(id) }) });
  const there = () => [...files].filter(([, { text }]) => text !== null).map(([id]) => now(id));
  function tell(id, file) {
    files.set(id, file);
    for (const fn of [...listeners]) fn(now(id));
    return now(id);
  }
  // was: { text, at } of one that is deleted, at 0 when no list has it.
  function keep(id, text, was = null, replacing = null) {
    // When the highest accepted number and the first rejected one are both
    // present, even the page's temporary number must differ from the rejected one.
    const rev = last + (last + 1 === replacing ? 2 : 1);
    // At the boundary the page still needs increasing numbers. Give storage a free small
    // number and remember the correspondence just as when there was no room for a number.
    let written = rev;
    if (storage && rev >= TOO_HIGH) {
      const used = new Set();
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (idIn(key)) used.add(read(storage.getItem(key) ?? '0').rev);
      }
      do { written = ++small; } while (used.has(written));
    }
    const file = { rev: written, text, was };
    if (storage) try {
      if (text === null && !was) writeTo(storage, KEY + id, write(file));
      else if (was?.at !== 0) put(storage, KEY + id, file);
      // (One that was used takes nobody's place. Without room it's only here until the page is loaded again.)
      else try { writeTo(storage, KEY + id, write(file)); } catch { file.was = null; writeTo(storage, KEY + id, write(file)); }
    } catch (error) { throw Object.assign(no('write-failed', String(error), id), { noRoom: quota(error) }); }
    last = rev;
    const raw = write(file);
    snapshots.set(KEY + id, raw);
    if (written === rev) unwritten.delete(id);
    else unwritten.set(id, raw);
    return tell(id, { rev, text, was });
  }
  // A save, a delete and an undo name the change they build on: this page's newest.
  function buildsOn(id, on) {
    if (!isMadeId(id)) throw no('bad-id', `${id} isn't the id of one.`);
    if (now(id).rev !== on) throw no('changed', `This builds on change ${on}, and the newest is ${now(id).rev}.`, id);
  }
  const buildsOnAny = (id, on) => buildsOn(id, anyChange && on === undefined ? now(id).rev : on);
  // Every kind counts, as in the app's folder. A text no longer than the one before always has room.
  function roomFor(id, text) {
    const had = now(id).text, others = there().filter(file => file.id !== id), bytes = bytesIn(text);
    if (had === null && others.length >= limits.count) throw no('too-many', `There are ${others.length} already.`, id);
    if (had !== null && bytes <= bytesIn(had)) return;
    if (others.reduce((sum, file) => sum + bytesIn(file.text), bytes) > limits.together) throw no('too-much', `Together they would be longer than ${limits.together} bytes.`, id);
  }
  // A damaged entry goes aside, and its place is empty then. Without room for that it stays where it is, and nothing
  // is written over it.
  function setAside(id, text) {
    const at = Array.from({ length: MOST_ASIDE }, (_, n) => `${KEY}${id}.damaged${n ? `-${n + 1}` : ''}`).find(key => storage.getItem(key) === null);
    try {
      if (!at) throw new Error(`There are ${MOST_ASIDE} damaged ones of ${id} already.`);
      writeTo(storage, at, text);
      try { keep(id, null); } catch (error) { storage.removeItem(at); throw error; }
      damaged.delete(KEY + id);
      damaged.set(at, id);
      snapshots.set(at, text);
    } catch (error) {
      if (!damaged.has(KEY + id)) console.error(error);
      damaged.set(KEY + id, id);
    }
  }
  function asideId(key) {
    const match = key?.match(/^(.*)\.damaged(?:-([2-9]|1[0-9]|20))?$/);
    return match && idIn(match[1]);
  }
  const problems = () => [...damaged].map(([file, id]) => ({ id, problem: 'damaged', file }));
  const notify = id => { for (const fn of issues) fn(id); };
  // Reads what other tabs changed since.
  function catchUp() {
    const entries = new Map(), before = new Map([...damaged].map(([file]) => [file, snapshots.get(file)]));
    damaged.clear();
    // (How many there are is asked once: for a part of a storage, as Try it has, that is a look at all of its keys.)
    for (const key of Array.from({ length: storage?.length ?? 0 }, (_, i) => storage.key(i))) {
      const id = idIn(key);
      const aside = !id && asideId(key);
      if (!id && !aside) continue;
      const raw = storage.getItem(key);
      if (raw === null) continue;
      snapshots.set(key, raw);
      if (id) entries.set(id, raw); else damaged.set(key, aside);
    }
    for (const entry of entries.values()) last = Math.max(last, read(entry).rev);
    for (const id of storage ? new Set([...entries.keys(), ...files.keys()]) : []) {
      const written = entries.get(id) ?? null, entry = written === null ? nothing : read(written), had = files.get(id);
      if (unwritten.has(id) && unwritten.get(id) === written) continue;   // (this page has heard of it)
      unwritten.delete(id);
      if (written === null) {
        snapshots.delete(KEY + id);
        unwritten.set(id, null);
        tell(id, { ...nothing, rev: ++last });
      } else if (entry.text !== null && entry.text !== had?.text && wrongIn?.(entry.text) === 'damaged') setAside(id, entry.text);
      else if (entry.rev > (had?.rev ?? 0)) tell(id, entry);
      else if (had?.rev >= TOO_HIGH && entry.rev) {
        unwritten.set(id, written);
        tell(id, { ...entry, rev: ++last });
      } else if (entry.rev !== had?.rev || entry.text !== had.text) {
        const replacing = Number(written?.match(/^-?(\d+)/)?.[1]);
        try { keep(id, entry.text, entry.was, replacing); } catch (error) {   // (no room for its number)
          console.error(error);
          unwritten.set(id, written);
          if (last + 1 === replacing) last++;
          tell(id, { ...entry, rev: ++last });
        }
      } else had.was = entry.was ?? had.was;                   // (its text went for want of room: this page still has it)
    }
    for (const [file, raw] of before) if (!damaged.has(file)) {
      if (asideId(file)) snapshots.delete(file);
      notify(asideId(file) || idIn(file));
    } else if (raw !== snapshots.get(file)) notify(damaged.get(file));
    for (const [file, id] of damaged) if (!before.has(file)) notify(id);
  }
  // One thing at a time, over all tabs.
  let before = Promise.resolve();
  const oneByOne = job => { const answer = before.then(job); before = answer.catch(() => {}); return answer; };
  const locked = job => oneByOne(() => locks ? locks.request(LOCK, job) : job());
  const inTurn = job => locked(() => { catchUp(); return job(); });

  // One particular entry, even when several share an id. No move to the bin, no write
  // to make room. Comparing the complete entry also catches a reused change number.
  function problemEntry({ id, rev, problem, file = KEY + id }) {
    const raw = snapshots.get(file), active = file === KEY + id;
    if (raw == null || !isMadeId(id) || !(damaged.get(file) === id || (active && rev === now(id).rev && now(id).text !== null))) return null;
    if (active) {
      const { text } = read(raw);
      if (text === null || (rev != null && text !== now(id).text)) return null;
      // A draft beyond the size limit also appears as locked ("newer") on the page.
      if (problem === 'too-big') {
        if (!isTooLong(text)) return null;
      } else {
        // An animation with a known owner can still travel with it, even
        // when this page cannot edit it. Its own locked row can be removed too.
        const seen = wrongIn ? draftProblem(text) : readKept(text, { id, source: true }).problem;
        if (!seen || seen !== problem) return null;
      }
    }
    const label = problemLabel(active ? read(raw).text : raw);
    return { file, ...label, stamp: raw, remove: () => locked(() => {
      // Refresh only this row. Even assigning a number or moving a broken draft
      // aside would be a write to somebody else's replacement.
      const changed = () => {
        const latest = storage ? storage.getItem(file) : snapshots.get(file);
        if (latest !== (snapshots.get(file) ?? null)) {
          if (latest == null) snapshots.delete(file); else snapshots.set(file, latest);
          if (latest == null || active) damaged.delete(file);
          if (active) {
            const found = latest == null ? nothing : read(latest);
            unwritten.set(id, latest);
            last = Math.max(last + 1, found.rev);
            tell(id, { ...found, rev: last });
          }
          notify(id);
        }
        throw no('changed', 'The entry has changed.');
      };
      if (snapshots.get(file) !== raw || (rev != null && now(id).rev !== rev)) return changed();
      if (storage) {
        if (storage.getItem(file) !== raw) return changed();
        if (!locks && storage.getItem(file) !== raw) return changed();
        storage.removeItem(file);
        if (storage.getItem(file) !== null) return changed();
      }
      snapshots.delete(file);
      damaged.delete(file);
      if (active) {
        if (storage) unwritten.set(id, null);
        tell(id, { ...nothing, rev: ++last });
      }
      notify(id);
      return true;
    }) };
  }

  // Only the draft store guards the contents here. For made files the maker
  // decides what to save. A numbered deletion can be undone even for a newer file.
  function mayChange(id) {
    const { text } = now(id);
    if (text !== null && wrongIn?.(text) === 'newer') throw no('newer', `A newer version wrote ${id}.`);
    if (damaged.has(KEY + id) || (text !== null && wrongIn?.(text) === 'damaged')) throw no('write-failed', `The damaged entry of ${id} can't be set aside.`, id);
  }

  if (storage) {
    page?.addEventListener('storage', ({ key, storageArea }) => {
      if (storageArea === storage && (key === null || idIn(key) || asideId(key))) inTurn(() => {}).catch(error => console.error(error));
    });
    // (Without locks another tab could write one of them between the look at it and this.)
    if (locks) inTurn(() => {
      for (const [key, { was }] of textsIn(storage)) if (was.at === 0 && idIn(key)) withoutText(storage, key);
    }).catch(error => console.error(error));
  }
  function checkRemoval(id, on) {
    mayChange(id);
    buildsOn(id, on);
    const { text } = now(id);
    if (text === null) throw no('not-found', `There is no ${id}.`, id);
    if (bytesIn(text) > limits.file) throw no('newer', `What is kept as ${id} is too long to be read.`);
    return text;
  }
  const store = {
    problems, problemEntry,
    onProblems(fn) { issues.add(fn); return () => issues.delete(fn); },
    list: () => inTurn(() => ({ rev: last, files: there(), ...((wrongIn || damaged.size) && { problems: problems() }) })),
    save: (id, text, on) => inTurn(() => {
      if (bytesIn(text) > limits.file) throw no('too-big', `It is longer than ${limits.file} bytes.`);
      const wrong = wrongIn?.(text);
      if (wrong) throw no(wrong === 'newer' ? 'newer' : 'not-a-draft', 'This text isn\'t one that this version writes.');
      mayChange(id);
      buildsOn(id, on);
      const { source, owner } = hasOwner ? readDraft(text) : {};
      const before = hasOwner && now(id).text, previous = before && before !== text && readDraft(before);
      if (previous?.owner && text !== markLockedDraft(before, !previous.withCompanion)) {
        throw no('newer', 'Only the mark can change on a locked animation.');
      }
      if ((owner || (source?.plan === 'animation' && source.by === 2)) && !hasOwner((owner ?? source).for)) throw no('not-found', 'Its companion is gone.', id);
      roomFor(id, text);
      return keep(id, text);
    }),
    // used: { into, rev }, the file in which all of it is kept by now, as whoever says so has seen it. It goes only while that one has this
    // number still. true: nothing was left in it. In both cases no list has it.
    remove: (id, on, used = false, together) => inTurn(() => {
      const text = checkRemoval(id, anyChange && on === undefined ? now(id).rev : on);
      // Check under the lock, too: a tab that just opened can have put a draft back.
      if (children) for (const child of children()) {
        const draft = readDraft(child.text);
        if ((goesWith(draft.owner ?? draft.source) === id && (together || draft.kind === 'animation')) ||
            (together && child.id === id && draft.withCompanion)) throw no('changed', 'A draft is back.', id);
      }
      if (used?.into !== undefined && !isKept(used.into, used.rev)) throw no('changed', `What ${id} was used in, ${used.into}, has changed since ${used.rev}.`, id);
      const gone = keep(id, null, { text, at: used ? 0 : Date.now() });
      if (storage && textsIn(storage).filter(([key]) => key.startsWith(KEY)).length > MOST_LISTED.count) {
        const ofKind = goneIn(storage).filter(({ keys }) => (keys.some(key => key.startsWith(KEYS.made)) ? KEYS.made : KEYS.drafts) === KEY);
        for (const { keys } of ofKind.slice(0, -MOST_LISTED.count)) for (const key of keys) withoutText(storage, key);
      }
      return gone;
    }),
    // on: the number of the deletion.
    restore: (id, on, which, owner) => inTurn(() => {
      mayChange(id);
      buildsOnAny(id, on);
      // Another tab may have finished deleting the group while this one was opening.
      if (owner && hasOwner && !hasOwner(owner)) throw no('changed', 'Its companion is gone.', id);
      const { was } = files.get(id) ?? {};
      if (!was) throw no('not-found', `Nothing that was deleted as ${id} is here any more.`, id);
      const problem = deepProblem(was.text, wrongIn ?? inKept);
      if (problem) throw no(problem, 'This file cannot be brought back.');
      roomFor(id, was.text);
      return keep(id, was.text);
    }),
    // What was deleted and isn't there again: { all: [{ id, rev, text, at }], more }, newest first. (rev: the
    // number of the deletion; more: some didn't fit.)
    deleted: () => inTurn(() => {
      const found = [...files].filter(([, { was }]) => was?.at && !(wrongIn ?? inKept)(was.text)).map(([id, { rev, was }]) => ({ id, rev, ...was }))
        .sort((a, b) => b.at - a.at || b.rev - a.rev), all = [];
      let bytes = 0;
      for (const one of found.slice(0, MOST_LISTED.count)) if ((bytes += bytesIn(one.text)) <= MOST_LISTED.bytes) all.push(one); else break;
      return { all, more: all.length < found.length };
    }),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  // (For the other store, under the lock both have: what is there now, also when this page hasn't heard of it yet.)
  const isStill = (id, rev) => { catchUp(); const is = now(id); return is.text !== null && is.rev === rev; };
  const has = id => { catchUp(); return now(id).text !== null; };
  const live = () => { catchUp(); return there(); };
  return { store, inTurn, catchUp, checkRemoval, isStill, has, live, erase: id => keep(id, null) };
}
