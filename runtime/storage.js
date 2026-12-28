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
      memory.set(key, value);
      failed.delete(key);
      try { if (storage?.set) storage.set(key, value); else storage?.setItem(key, value); }
      catch { failed.set(key, value); }
    },
    unsaved: async () => [...failed.keys(), ...(typeof storage?.unsaved === 'function' ? await storage.unsaved() : [])],
  };
}

export function loadSettings(store, id, defaults = {}) {
  const merge = saved => ({ ...defaults, ...saved,
    outfit: { ...defaults.outfit, ...saved.outfit },
    parachute: { ...defaults.parachute, ...saved.parachute } });
  try {
    const saved = JSON.parse(store.get(`companion.${id}`, 'null'));
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) return merge(saved);
  } catch { /* use the old choices or defaults */ }
  return merge({ skin: store.get(`${id}.color`, defaults.skin ?? 'original'),
    outfit: { head: store.get(`${id}.outfit.head`, defaults.outfit?.head ?? 'none'), body: store.get(`${id}.outfit.body`, defaults.outfit?.body ?? 'none') },
    parachute: { color: store.get(`${id}.chute.color`, defaults.parachute?.color ?? 'match'), pattern: store.get(`${id}.chute.pattern`, defaults.parachute?.pattern ?? 'plain') } });
}
