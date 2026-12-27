// The visitor's choices stay in this browser: localStorage under a prefix ("companions." by
// default), and the Pause choice in sessionStorage, for this visit only. Blocked storage (private
// windows, blocked site data) and a full quota fall back to memory.
import { createStorage } from '../runtime/storage.js';
import { isMadeId } from '../engine/made-name.js';

const memory = new Map();   // only writes the browser refused, across starts on this page

// Reading window.localStorage itself throws where site data is blocked.
function area(name) {
  try { return globalThis[name] || null; } catch { return null; }
}

export const prefixOf = name => String(name ?? 'companions').replace(/\.?$/, '.');

export function namespaced(name, prefix) {
  const s = area(name), id = name + prefix;
  if (!memory.has(id)) memory.set(id, new Map());
  return createStorage({ get: key => s.getItem(prefix + key), set: (key, value) => s.setItem(prefix + key, value) }, memory.get(id));
}

// A site may use the same prefix for other things. Include old settings read by loadSettings.
function ours(key, ids) {
  if (/^(onScreen|size|activity|language|events|gatherings|panel\.(theme|color|density|moves|dots|known|used|colors|list|filter|columns|tab))$/.test(key)) return true;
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
