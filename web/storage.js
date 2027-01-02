// The visitor's choices stay in this browser: localStorage under a prefix ("companions." by
// default), and the Pause choice in sessionStorage, for this visit only. Blocked storage (private
// windows, blocked site data) and a full quota fall back to memory.
import { createStorage, isRecord, readRecord } from '../runtime/storage.js';
import { isMadeId } from '../engine/made-name.js';

const memory = new Map();   // only writes the browser refused, across starts on this page

// Reading window.localStorage itself throws where site data is blocked.
function area(name) {
  try { return globalThis[name] || null; } catch { return null; }
}

export const prefixOf = name => String(name ?? 'companions').replace(/\.?$/, '.');

// Apply only the fields changed here, down to individual outfit slots and switches.
const fields = value => (isRecord(value) ? value : {});
function edited(saved, next, before) {
  const result = { ...saved };
  for (const key of new Set([...Object.keys(before), ...Object.keys(next)])) {
    const value = next[key];
    if (value === before[key]) continue;
    if (isRecord(value)) result[key] = edited(fields(saved[key]), value, fields(before[key]));
    else if (value === undefined) delete result[key];
    else result[key] = value;
  }
  return result;
}

export function namespaced(name, prefix) {
  const s = area(name), id = name + prefix;
  if (!memory.has(id)) memory.set(id, new Map());
  const had = new Set(), store = createStorage({
    get(key) {
      const value = s.getItem(prefix + key);
      if (value !== null) had.add(key);
      return value;
    },
    set(key, value) { s.setItem(prefix + key, value); had.add(key); },
  }, memory.get(id));
  // Keep the fallback for a failed read current even if access is lost
  // between the other tab's edit and the next one here.
  store.watch = (page, signal) => {
    const refresh = () => had.forEach(key => store.get(key));
    page.addEventListener('storage', ({ key }) => {
      if (key === null) refresh();
      else if (key.startsWith(prefix) && had.has(key.slice(prefix.length))) store.get(key.slice(prefix.length));
    }, { signal });
    page.addEventListener('pageshow', e => { if (e.persisted) refresh(); }, { signal });
  };
  // Read at the edit itself, even before a storage event arrives or after Back
  // restores a frozen page. A missing record that used to exist means reset.
  store.mergeChoices = (key, next, before) => {
    const text = store.get(key);
    if (text === null && !had.has(key)) return next;
    if (key !== 'onScreen') {
      const saved = text === null ? {} : readRecord(text);
      return saved ? edited(saved, next, before) : next;
    }
    let saved;
    try { saved = JSON.parse(text); } catch { return next; }
    const list = store.roster(saved), id = before;
    if (!next.includes(id)) return list.filter(one => one !== id);
    if (!list.includes(id)) {
      const at = list.findIndex(one => next.indexOf(one) > next.indexOf(id));
      list.splice(at < 0 ? list.length : at, 0, id);
    }
    return list;
  };
  return store;
}

// A site may use the same prefix for other things. Include old settings read by loadSettings.
function ours(key, ids) {
  if (/^(onScreen|size|activity|language|events|gatherings|gods\.(wins|big)|panel\.(theme|color|density|moves|dots|known|used|colors|list|filter|columns|tab))$/.test(key)) return true;
  const id = /^companion\.([^.]+)$/.exec(key)?.[1] ?? /^([^.]+)\.(color|outfit\.(head|body)|chute\.(color|pattern))$/.exec(key)?.[1];
  return ids.has(id) || isMadeId(id);
}

export function forget(prefix, ids) {
  for (const name of ['localStorage', 'sessionStorage']) {
    memory.delete(name + prefix);
    try {
      const s = area(name);
      if (!s) continue;
      if (name === 'sessionStorage') s.removeItem(prefix + 'motion');
      else for (const key of Object.keys(s)) if (key.startsWith(prefix) && ours(key.slice(prefix.length), ids)) s.removeItem(key);
    } catch { /* nothing kept there */ }
  }
}
