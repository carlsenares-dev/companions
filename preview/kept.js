// Where the preview keeps the companions a person made: in the browser's storage, one entry each, so they are
// still there when the page is loaded again and in every tab that has it open. The host's side of
// runtime/made.js, which answers like the desktop app does (the codes in runtime/README.md).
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
import { isMadeId } from '../engine/made-file.js';
import { MOST_MADE } from '../runtime/made.js';

const KEY = 'made.';                                           // + its id
const LOCK = 'companions.made';
const idIn = key => (key?.startsWith(KEY) && isMadeId(key.slice(KEY.length)) ? key.slice(KEY.length) : null);
const write = ({ rev, text }) => (text === null ? String(rev) : `${rev} ${text}`);
// A number that can't be a count of changes: from here on the next one may not be exact any more (a whole number is up
// to about 9.007e15). An entry with one is damaged, and the others go on counting from their own.
const TOO_HIGH = 9e15;
function read(entry) {
  const [, rev, text = null] = entry.match(/^(\d+)(?: ([\s\S]*))?$/) ?? [];
  return Number(rev) < TOO_HIGH ? { rev: Number(rev), text } : { rev: 0, text: entry };   // (no number: not written here)
}

export function createKept({ setOnScreen, storage = null, page = null, locks = null }) {
  const files = new Map();                                     // id -> { rev, text }: as this page was told; text null: deleted
  const deleted = new Map();                                   // id -> { rev, text }: deleted in this tab, for an undo
  const listeners = new Set();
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
    const file = { rev: ++last, text };
    try { storage?.setItem(KEY + id, write(file)); } catch (error) { throw no('write-failed', String(error), id); }   // (it's full)
    return tell(id, file);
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
      if (entry.rev > (had?.rev ?? 0)) tell(id, entry);
      else if (entry.rev !== had?.rev || entry.text !== had.text) {
        try { keep(id, entry.text); } catch (error) { console.error(error); }   // (no room for its number: the others go on)
      }
    }
  }
  // One thing at a time, over all tabs.
  let before = Promise.resolve();
  const oneByOne = job => { const answer = before.then(job); before = answer.catch(() => {}); return answer; };
  const inTurn = job => oneByOne(() => (locks ? locks.request(LOCK, () => { catchUp(); return job(); }) : (catchUp(), job())));

  if (storage) {
    page?.addEventListener('storage', ({ key, storageArea }) => {
      if (storageArea === storage && (key === null || idIn(key))) inTurn(() => {}).catch(error => console.error(error));
    });
  }
  return {
    list: () => inTurn(() => ({ rev: last, files: there() })),
    save: (id, text, on) => inTurn(() => {
      if (!isMadeId(id)) throw no('bad-id', `${id} isn't the id of one.`);
      if (now(id).rev !== on) throw no('changed', `This builds on change ${on}, and the newest is ${now(id).rev}.`, id);
      if (now(id).text === null && there().length >= MOST_MADE) throw no('too-many', `There are ${MOST_MADE} already.`, id);
      return keep(id, text);
    }),
    remove: id => inTurn(() => {
      const { text } = now(id);
      if (text === null) throw no('not-found', `There is no ${id}.`, id);
      const gone = keep(id, null);
      deleted.set(id, { rev: gone.rev, text });
      return gone;
    }),
    restore: id => inTurn(() => {
      const was = deleted.get(id);
      if (!was || was.rev !== now(id).rev) throw no('not-found', `Nothing was deleted here as ${id}.`, id);
      if (there().length >= MOST_MADE) throw no('too-many', `There are ${MOST_MADE} already.`, id);
      return keep(id, was.text);
    }),
    setOnScreen: async (id, on) => { await setOnScreen(id, on); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
