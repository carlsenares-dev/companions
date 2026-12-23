// Where the preview keeps the companions a person made, and the drawings they still work on (drafts): in the browser's
// storage, one entry each, so they are still there when the page is loaded again and in every tab that has it open.
// The host's side of runtime/made.js and maker/drafts.js, which answers like the desktop app does (the codes in
// runtime/README.md). Both are kept in the same way (createStore), each with its own entries, numbers, limits and lock.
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
// A draft is looked at before it's kept, and when it's found: one that a newer version wrote stays exactly as it is
// ("newer"), and a damaged one goes aside, to an entry whose key ends with ".damaged", and is named in the list.
import { LIMITS, bytesIn, isMadeId, MAX_FILE, MOST_MADE, readDraft } from '../engine/made-file.js';

const MOST_ASIDE = 20;                                         // damaged entries kept for one id. One more stays where it is
const write = ({ rev, text }) => (text === null ? String(rev) : `${rev} ${text}`);
// A number that can't be a count of changes: from here on the next one may not be exact any more (a whole number is up
// to about 9.007e15). An entry with one is damaged, and the others go on counting from their own.
const TOO_HIGH = 9e15;
function read(entry) {
  const [, rev, text = null] = entry.match(/^(\d+)(?: ([\s\S]*))?$/) ?? [];
  return Number(rev) < TOO_HIGH ? { rev: Number(rev), text } : { rev: 0, text: entry };   // (no number: not written here)
}

// What a draft's text is: null when it's a good one.
const inDraft = text => { const { problem, locked } = readDraft(text); return problem ? 'damaged' : locked ? 'newer' : null; };

export function createKept({ setOnScreen, storage = null, page = null, locks = null }) {
  return {
    ...createStore({ key: 'made.', lock: 'companions.made', storage, page, locks, limits: LIMITS }),
    setOnScreen: async (id, on) => { await setOnScreen(id, on); },
    drafts: createStore({ key: 'draft.', lock: 'companions.drafts', storage, page, locks, wrongIn: inDraft, anyChange: true,
      limits: { file: MAX_FILE, count: MOST_MADE, together: Infinity } }),
  };
}

// key: what its entries' keys start with, before the id. limits: how long a text may be, how many there may be, and how
// long all of them together. wrongIn(text): "newer", "damaged" or null, for a store that looks at its texts.
// anyChange: a delete and an undo needn't name the change they build on; without it they are for the newest one.
function createStore({ key: KEY, lock, storage, page, locks, limits, wrongIn = null, anyChange = false }) {
  const idIn = key => (key?.startsWith(KEY) && isMadeId(key.slice(KEY.length)) ? key.slice(KEY.length) : null);
  const files = new Map();                                     // id -> { rev, text }: as this page was told; text null: deleted
  const deleted = new Map();                                   // id -> { rev, text }: deleted in this tab, for an undo
  const unwritten = new Map();                                 // id -> its entry there, whose number isn't the one in `files`: that couldn't be written
  const listeners = new Set();
  const damaged = new Map();                                   // the key of a damaged one, where it is now -> its id
  let last = 0;                                                // the highest number so far

  const nothing = { rev: 0, text: null };
  const now = id => ({ id, ...(files.get(id) ?? nothing) });
  const no = (code, message, id = null) => Object.assign(new Error(message), { code, ...(id && { now: now(id) }) });
  const there = () => [...files].filter(([, { text }]) => text !== null).map(([id, file]) => ({ id, ...file }));
  function tell(id, file) {
    files.set(id, file);
    for (const fn of [...listeners]) fn({ id, ...file });
    return { id, ...file };
  }
  function keep(id, text) {
    const file = { rev: last + 1, text };
    try { storage?.setItem(KEY + id, write(file)); } catch (error) { throw no('write-failed', String(error), id); }   // (it's full)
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
        try { keep(id, entry.text); } catch (error) {          // (no room for its number)
          console.error(error);
          unwritten.set(id, written);
          tell(id, { rev: ++last, text: entry.text });
        }
      }
    }
  }
  // One thing at a time, over all tabs.
  let before = Promise.resolve();
  const oneByOne = job => { const answer = before.then(job); before = answer.catch(() => {}); return answer; };
  const inTurn = job => oneByOne(() => (locks ? locks.request(lock, () => { catchUp(); return job(); }) : (catchUp(), job())));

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
    save: (id, text, on) => inTurn(() => {
      if (bytesIn(text) > limits.file) throw no('too-big', `It is longer than ${limits.file} bytes.`);
      const wrong = wrongIn?.(text);
      if (wrong) throw no(wrong === 'newer' ? 'newer' : 'not-a-draft', 'This text isn\'t one that this version writes.');
      mayChange(id);
      buildsOn(id, on);
      roomFor(id, text);
      return keep(id, text);
    }),
    remove: (id, on) => inTurn(() => {
      mayChange(id);
      buildsOnAny(id, on);
      const { text } = now(id);
      if (text === null) throw no('not-found', `There is no ${id}.`, id);
      if (bytesIn(text) > limits.file) throw no('newer', `What is kept as ${id} is too long to be read.`);
      const gone = keep(id, null);
      deleted.set(id, { rev: gone.rev, text });
      return gone;
    }),
    // on: the number of the deletion.
    restore: (id, on) => inTurn(() => {
      mayChange(id);
      buildsOnAny(id, on);
      const was = deleted.get(id);
      if (was?.rev !== now(id).rev) throw no('not-found', `Nothing was deleted here as ${id}.`, id);
      roomFor(id, was.text);
      return keep(id, was.text);
    }),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
