// Where the preview keeps the companions a person made, and the drawings they still work on (drafts): in the browser's
// storage, one entry each, so they are still there when the page is loaded again and in every tab that has it open.
// The host's side of runtime/made.js and maker/drafts.js, which answers like the desktop app does (the codes in
// runtime/README.md). Both are kept in the same way (createStore), each with its own entries, numbers and lock.
// setOnScreen(id, on): puts one on the screen or takes it off, and keeps that.
// storage: a localStorage; without one (a browser that allows none) they are here until the page is loaded again.
// page: where the storage events of other tabs come in (window).
// locks: navigator.locks, so only one tab at a time reads what is kept and changes it. Without them (a page that
// isn't served securely) that holds only within this tab.
//
// An entry is the number of its last change and its file's text, "7 { ... }", or only the number once it's deleted:
// such an entry stays, so a tab that was behind can't bring the companion back. The next number is one more than the
// highest there is. A tab that changed something tells its own page; the others read again when the storage says
// that it changed. What somebody wrote or cleared there in another way gets a number of its own then.
//
// A draft is looked at before it's kept, and when it's found: one that a newer version wrote stays exactly as it is
// ("newer"), and a damaged one goes aside, to an entry whose key ends with ".damaged", and is named in the list.
import { isMadeId, isTooLong, MAX_FILE, readDraft } from '../engine/made-file.js';
import { MOST_MADE } from '../runtime/made.js';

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
    ...createStore({ key: 'made.', lock: 'companions.made', storage, page, locks }),
    setOnScreen: async (id, on) => { await setOnScreen(id, on); },
    drafts: createStore({ key: 'draft.', lock: 'companions.drafts', storage, page, locks, wrongIn: inDraft }),
  };
}

// key: what its entries' keys start with, before the id. wrongIn(text): "newer", "damaged" or null, for a store that
// looks at its texts.
function createStore({ key: KEY, lock, storage, page, locks, wrongIn = null }) {
  const idIn = key => (key?.startsWith(KEY) && isMadeId(key.slice(KEY.length)) ? key.slice(KEY.length) : null);
  const files = new Map();                                     // id -> { rev, text }: as this page was told; text null: deleted
  const deleted = new Map();                                   // id -> { rev, text }: deleted in this tab, for an undo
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
    return tell(id, file);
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
      if (id) entries.set(id, read(storage.getItem(storage.key(i))));
    }
    for (const { rev } of entries.values()) last = Math.max(last, rev);
    for (const id of storage ? new Set([...entries.keys(), ...files.keys()]) : []) {
      const entry = entries.get(id) ?? nothing, had = files.get(id);
      if (entry.text !== null && entry.text !== had?.text && wrongIn?.(entry.text) === 'damaged') setAside(id, entry.text);
      else if (entry.rev > (had?.rev ?? 0)) tell(id, entry);
      else if (entry.rev !== had?.rev || entry.text !== had.text) {
        try { keep(id, entry.text); } catch (error) { console.error(error); }   // (no room for its number: the others go on)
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
      if (!isMadeId(id)) throw no('bad-id', `${id} isn't the id of one.`);
      if (isTooLong(text)) throw no('too-big', `Its text has more than ${MAX_FILE} bytes.`, id);
      const wrong = wrongIn?.(text);
      if (wrong) throw no(wrong === 'newer' ? 'newer' : 'not-a-draft', 'This text isn\'t one that this version writes.');
      mayChange(id);
      if (now(id).rev !== on) throw no('changed', `This builds on change ${on}, and the newest is ${now(id).rev}.`, id);
      if (now(id).text === null && there().length >= MOST_MADE) throw no('too-many', `There are ${MOST_MADE} already.`, id);
      return keep(id, text);
    }),
    // on: only if that is still its newest number; without it, whatever there is.
    remove: (id, on) => inTurn(() => {
      mayChange(id);
      if (on !== undefined && now(id).rev !== on) throw no('changed', `The newest change is ${now(id).rev}, not ${on}.`, id);
      const { text } = now(id);
      if (text === null) throw no('not-found', `There is no ${id}.`, id);
      const gone = keep(id, null);
      deleted.set(id, { rev: gone.rev, text });
      return gone;
    }),
    restore: id => inTurn(() => {
      const was = deleted.get(id);
      mayChange(id);
      if (!was || was.rev !== now(id).rev) throw no('not-found', `Nothing was deleted here as ${id}.`, id);
      if (there().length >= MOST_MADE) throw no('too-many', `There are ${MOST_MADE} already.`, id);
      return keep(id, was.text);
    }),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
