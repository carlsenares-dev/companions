// String keys and values, like localStorage. A failed read/write keeps working in memory.
// unsaved(): a promise for the keys whose last change isn't kept. A storage that writes later has the same function, which
// answers once everything that was set by then is kept or refused.
export function createStorage(storage, failed = new Map()) {
  const memory = new Map();
  return {
    get(key, fallback = null) {
      if (failed.has(key)) return failed.get(key) ?? fallback;      // (what was there before can still be read, and isn't what was chosen)
      try {
        const value = storage?.get ? storage.get(key, null) : storage?.getItem(key);
        if (value != null) { memory.set(key, value); return value; }
        if (storage) memory.delete(key);                       // a successful read can report a deletion in another tab
      } catch { /* unavailable storage */ }
      return memory.get(key) ?? fallback;
    },
    set(key, value) {
      if (value === null) { failed.set(key, memory.get(key) ?? null); return; }   // even the choices alone didn't fit: what was saved last stays
      memory.set(key, value);
      failed.delete(key);
      try { if (storage?.set) storage.set(key, value); else storage?.setItem(key, value); }
      catch { failed.set(key, value); }
    },
    unsaved: async () => [...failed.keys(), ...(typeof storage?.unsaved === 'function' ? await storage.unsaved() : [])],
  };
}

export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export function readRecord(text) {
  try {
    const saved = JSON.parse(text);
    if (isRecord(saved)) return saved;
  } catch { /* unreadable */ }
  return null;
}

// A change starts with what was chosen. A whole record always starts with the page's looks.
export function changedSettings(before, change) {
  return { ...before, ...change,
    outfit: { ...before.outfit, ...change.outfit },
    parachute: { ...before.parachute, ...change.parachute },
    does: change.does ?? before.does };
}

export function loadSettings(store, id, defaults = {}, text = store.get(`companion.${id}`)) {
  const saved = readRecord(text);
  return changedSettings(defaults, saved ?? { skin: store.get(`${id}.color`, defaults.skin ?? 'original'),
    outfit: { head: store.get(`${id}.outfit.head`, defaults.outfit?.head ?? 'none'), body: store.get(`${id}.outfit.body`, defaults.outfit?.body ?? 'none') },
    parachute: { color: store.get(`${id}.chute.color`, defaults.parachute?.color ?? 'match'), pattern: store.get(`${id}.chute.pattern`, defaults.parachute?.pattern ?? 'plain') } });
}

// Keep what another version wrote beside this choice. At most 16 KiB together (the app's
// limit per value). For a larger record or one too deep to write, the choices we know win.
const MOST = 16 * 1024;
function fitting(record) {
  try {
    const text = JSON.stringify(record);
    if (text.length <= MOST && new TextEncoder().encode(text).length <= MOST) return text;
  } catch { /* too deep */ }
  return null;
}
export function recordText(text, chosen, together) {
  const saved = text?.length <= MOST && readRecord(text);
  return fitting(together(saved || {})) ?? fitting(chosen);
}
