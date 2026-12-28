// Where the preview keeps the companions a person made, and the drawings they still work on (drafts): in the browser's
// storage, one entry each, so they are still there when the page is loaded again and in every tab that has it open.
// The host's side of runtime/made.js and maker/drafts.js, which answers like the desktop app does (the codes in
// runtime/README.md). Both are kept in the same way (createStore), each with its own entries, numbers and limits, and one lock for both.
// setOnScreen(id, on): puts one on the screen or takes it off, and keeps that.
// storage: a localStorage; without one (a browser that allows none) they are here until the page is loaded again.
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
// long before. An entry that is longer than that wasn't written here and can't be read, so nobody knows what a delete
// would take away: it isn't deleted ("newer"), as in the app.
//
// What was deleted stays in its entry, for an undo and the list: "-8 1700000000000 { ... }", the number of the deletion, when
// that was and the text. So a delete and an undo are one write each, and neither needs room of its own. The newest ones
// of each kind keep their text (MOST_LISTED), as long as there is room: a save that finds none takes the texts of those
// that were deleted longest ago. (Of both kinds, so both have one lock.) A companion (or a skin, an animation) and what was
// unfinished for it go together, and they count as one: all of their texts go, or none.
// A draft that was used, or in which nothing was left, stays in the same way with 0 for the time, "-8 0 { ... }": no list has it, but whoever
// knows its number can bring it back. Those texts go first when there is no room, and never take the place of another one.
//
// A draft is looked at before it's kept, and when it's found: one that a newer version wrote stays exactly as it is
// ("newer"), and a damaged one goes aside, to an entry whose key ends with ".damaged", and is named in the list.
import { LIMITS, bytesIn, isMadeId, MAX_FILE, MOST_MADE, readDraft, readKept } from '../engine/made-file.js';

const MOST_LISTED = { count: 50, bytes: 4 * 1024 * 1024 };     // of the deleted ones in one answer
const KEYS = { made: 'made.', drafts: 'draft.' };
const LOCK = 'companions.made';
const TOGETHER = 60 * 1000;                                    // ms
const MOST_ASIDE = 20;                                         // damaged entries kept for one id. One more stays where it is
// A number that can't be a count of changes: from here on the next one may not be exact any more (a whole number is up
// to about 9.007e15). An entry with one is damaged, and the others go on counting from their own.
const TOO_HIGH = 9e15;
// { rev, text, was }: text null for a deleted one, was: { text, at } of it, or null.
const GONE = /^-(\d+) (\d+) ([\s\S]*)$/;
const write = ({ rev, text, was = null }) => (text !== null ? `${rev} ${text}` : was ? `-${rev} ${was.at} ${was.text}` : String(rev));
function read(entry) {
  const [, gone, at, before] = entry.match(GONE) ?? [], [, rev = gone, text = null] = entry.match(/^(\d+)(?: ([\s\S]*))?$/) ?? [];
  if (!(Number(rev) < TOO_HIGH)) return { rev: 0, text: entry, was: null };   // (no number: not written here)
  return { rev: Number(rev), text, was: gone ? { text: before, at: Number(at) } : null };
}

// What was deleted and still has its text, [key, entry], the longest ago first.
function textsIn(storage) {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(key => Object.values(KEYS).some(kind => key?.startsWith(kind) && isMadeId(key.slice(kind.length))));
  return keys.map(key => [key, read(storage.getItem(key) ?? '')]).filter(([, { was }]) => was).sort(([, a], [, b]) => a.was.at - b.was.at || a.rev - b.rev);
}
// The same as [key, keys]: what went together is one, under the key of the companion. Not among them is a draft that is marked as gone with
// a companion that is there (maker/drafts-with-companion.js): it's on its way out or back, and nothing else has it.
function goneIn(storage) {
  const together = new Map();
  for (const [key, { was }] of textsIn(storage)) {
    const { its, isOnItsWay } = wentWith(storage, key, was);
    if (!isOnItsWay) together.set(its, [...together.get(its) ?? [], key]);
  }
  return [...together];
}
// (A draft that isn't marked went with its companion, its skin or its animation when that went at about the same time, as in maker/drafts.js.)
function wentWith(storage, key, { text, at }) {
  if (!key.startsWith(KEYS.drafts)) return { its: key };
  const id = key.slice(KEYS.drafts.length), { withCompanion, source } = readDraft(text), its = KEYS.made + ((withCompanion ? source.for : source?.id) ?? id);
  const owner = read(storage.getItem(its) ?? '0');
  if (withCompanion) return { its, isOnItsWay: owner.text !== null };
  return { its: at && owner.was && Math.abs(owner.was.at - at) <= TOGETHER ? its : key };
}
const withoutText = (storage, key) => storage.setItem(key, write({ ...read(storage.getItem(key)), was: null }));
// Writes an entry, where the storage is full in the place of what was deleted longest ago. When that isn't enough either,
// that stays.
function put(storage, key, entry) {
  const out = [];
  let left = null;
  for (;;) {
    try { return storage.setItem(key, entry); } catch (error) {
      try {
        if (!/quota/i.test(error?.name)) throw error;
        left ??= goneIn(storage).map(([, keys]) => keys).filter(keys => !keys.includes(key));
        if (!left.length) throw error;
        for (const one of left.shift()) {
          const was = storage.getItem(one);
          withoutText(storage, one);
          out.push([one, was]);
        }
      } catch {
        for (const [its, was] of out) try { storage.setItem(its, was); } catch (e) { console.error(e); }
        throw error;
      }
    }
  }
}

// What a draft's text is: null when it's a good one.
const inDraft = text => { const { problem, locked } = readDraft(text); return problem ? 'damaged' : locked ? 'newer' : null; };
// The same of the other files, for the list of the deleted ones. (One that is only refused is in it: its name can be read.)
const inKept = text => { const { problem = null } = readKept(text); return problem === 'refused' ? null : problem; };

export function createKept({ setOnScreen, storage = null, page = null, locks = null }) {
  const { isStill, ...made } = createStore({ key: KEYS.made, storage, page, locks, limits: LIMITS });
  const { isStill: _, ...drafts } = createStore({ key: KEYS.drafts, storage, page, locks, wrongIn: inDraft, anyChange: true,
    limits: { file: MAX_FILE, count: MOST_MADE, together: Infinity }, isKept: isStill });
  return { ...made, setOnScreen: async (id, on) => { await setOnScreen(id, on); }, drafts };
}

// key: what its entries' keys start with, before the id. limits: how long a text may be, how many there may be, and how
// long all of them together. wrongIn(text): "newer", "damaged" or null, for a store that looks at its texts.
// anyChange: a delete and an undo needn't name the change they build on; without it they are for the newest one.
// isKept(id, rev): whether the other store still has that one with this number, asked under the lock of both.
function createStore({ key: KEY, storage, page, locks, limits, wrongIn = null, anyChange = false, isKept }) {
  const idIn = key => (key?.startsWith(KEY) && isMadeId(key.slice(KEY.length)) ? key.slice(KEY.length) : null);
  const files = new Map();                                     // id -> { rev, text, was }, as `read` has them: as this page was told
  const unwritten = new Map();                                 // id -> its entry there, whose number isn't the one in `files`: that couldn't be written
  const listeners = new Set();
  const damaged = new Map();                                   // the key of a damaged one, where it is now -> its id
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
  // was: { text, at } of one that is deleted, at 0 when no list has it. Without room for that it's only here until the page is loaded again.
  function keep(id, text, was = null, together = false) {
    const file = { rev: last + 1, text, was }, isListed = !was || was.at > 0;
    if (storage) try {
      // A group must keep every text, including those just deleted by the same step.
      if (together) storage.setItem(KEY + id, write(file));
      else try { if (isListed) put(storage, KEY + id, write(file)); else storage.setItem(KEY + id, write(file)); } catch (error) { if (!was) throw error; storage.setItem(KEY + id, write({ ...file, was: null })); }
    } catch (error) { throw no('write-failed', String(error), id); }   // (it's full)
    last = file.rev;                                           // (only now: a number that was never kept isn't one)
    unwritten.delete(id);
    return tell(id, file);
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
      storage.setItem(at, text);
      try { keep(id, null); } catch (error) { storage.removeItem(at); throw error; }
      damaged.delete(KEY + id);
      damaged.set(at, id);
    } catch (error) {
      if (!damaged.has(KEY + id)) console.error(error);
      damaged.set(KEY + id, id);
    }
  }
  // Reads what other tabs changed since.
  function catchUp() {
    const entries = new Map();
    for (let i = 0; i < (storage?.length ?? 0); i++) {
      const id = idIn(storage.key(i));
      if (id) entries.set(id, storage.getItem(storage.key(i)));
    }
    for (const entry of entries.values()) last = Math.max(last, read(entry).rev);
    for (const id of storage ? new Set([...entries.keys(), ...files.keys()]) : []) {
      const written = entries.get(id) ?? null, entry = written === null ? nothing : read(written), had = files.get(id);
      if (unwritten.has(id) && unwritten.get(id) === written) continue;   // (this page has heard of it)
      unwritten.delete(id);
      if (entry.text !== null && entry.text !== had?.text && wrongIn?.(entry.text) === 'damaged') setAside(id, entry.text);
      else if (entry.rev > (had?.rev ?? 0)) tell(id, entry);
      else if (entry.rev !== had?.rev || entry.text !== had.text) {
        try { keep(id, entry.text, entry.was); } catch (error) {   // (no room for its number)
          console.error(error);
          unwritten.set(id, written);
          tell(id, { ...entry, rev: ++last });
        }
      } else had.was = entry.was ?? had.was;                   // (its text went for want of room: this page still has it)
    }
  }
  // One thing at a time, over all tabs.
  let before = Promise.resolve();
  const oneByOne = job => { const answer = before.then(job); before = answer.catch(() => {}); return answer; };
  const inTurn = job => oneByOne(() => (locks ? locks.request(LOCK, () => { catchUp(); return job(); }) : (catchUp(), job())));

  // What a newer version wrote is neither written over nor deleted, nor is a damaged one that is still in its place.
  function mayChange(id) {
    const { text } = now(id);
    if (text !== null && wrongIn?.(text) === 'newer') throw no('newer', `A newer version wrote ${id}.`);
    if (damaged.has(KEY + id)) throw no('write-failed', `The damaged entry of ${id} can't be set aside.`, id);
  }

  if (storage) {
    page?.addEventListener('storage', ({ key, storageArea }) => {
      if (storageArea === storage && (key === null || idIn(key))) inTurn(() => {}).catch(error => console.error(error));
    });
  }
  return {
    list: () => inTurn(() => ({ rev: last, files: there(), ...(wrongIn && { problems: [...damaged].map(([file, id]) => ({ id, problem: 'damaged', file })) }) })),
    save: (id, text, on, together) => inTurn(() => {
      if (bytesIn(text) > limits.file) throw no('too-big', `It is longer than ${limits.file} bytes.`);
      const wrong = wrongIn?.(text);
      if (wrong) throw no(wrong === 'newer' ? 'newer' : 'not-a-draft', 'This text isn\'t one that this version writes.');
      mayChange(id);
      buildsOn(id, on);
      roomFor(id, text);
      return keep(id, text, null, together);
    }),
    // used: { into, rev }, the file in which all of it is kept by now, as whoever says so has seen it. It goes only while that one has this
    // number still. true: nothing was left in it. In both cases no list has it.
    remove: (id, on, used = false, together) => inTurn(() => {
      mayChange(id);
      buildsOnAny(id, on);
      // Check under the lock, too: a tab that just opened can have put a draft back.
      if (together && storage && KEY === KEYS.made) for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key?.startsWith(KEYS.drafts) || !isMadeId(key.slice(KEYS.drafts.length))) continue;
        const draft = readDraft(read(storage.getItem(key) ?? '0').text);
        if (draft.source?.for === id || (key === KEYS.drafts + id && draft.withCompanion)) throw no('changed', 'A draft is back.', id);
      }
      const { text } = now(id);
      if (text === null) throw no('not-found', `There is no ${id}.`, id);
      if (bytesIn(text) > limits.file) throw no('newer', `What is kept as ${id} is too long to be read.`);
      if (used?.into !== undefined && !isKept(used.into, used.rev)) throw no('changed', `What ${id} was used in, ${used.into}, has changed since ${used.rev}.`, id);
      const gone = keep(id, null, { text, at: used ? 0 : Date.now() }, together);
      if (storage && textsIn(storage).filter(([key]) => key.startsWith(KEY)).length > MOST_LISTED.count) {
        for (const [, keys] of goneIn(storage).filter(([key]) => key.startsWith(KEY)).slice(0, -MOST_LISTED.count)) for (const key of keys) withoutText(storage, key);
      }
      return gone;
    }),
    // on: the number of the deletion.
    restore: (id, on, which, owner) => inTurn(() => {
      mayChange(id);
      buildsOnAny(id, on);
      // Another tab may have finished deleting the group while this one was opening.
      if (owner && storage && read(storage.getItem(KEYS.made + owner) ?? '0').text === null) throw no('changed', 'Its companion is gone.', id);
      const { was } = files.get(id) ?? {};
      if (!was) throw no('not-found', `Nothing that was deleted as ${id} is here any more.`, id);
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
    // (For the other store, under the lock both have: what is there now, also when this page hasn't heard of it yet.)
    isStill(id, rev) { catchUp(); const is = now(id); return is.text !== null && is.rev === rev; },
  };
}
