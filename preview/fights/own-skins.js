// Player skins from a person's own files. They stay in this browser: nothing is sent anywhere, and no address says anything of them but their id.
import { applyPlan } from '../../engine/plans.js';
import { openSkin, reopenSkin } from '../../maker/skin/index.js';
import { MAX_BYTES } from '../../maker/skin/file.js';
import { bytesOf } from '../../ui/files.js';

const KEY = 'fights.skins', MOST = 12;   // (the newest ones)
const kept = () => { try { const list = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(list) ? list : []; } catch { return []; } };
const asCompanion = ({ id, name }, design) => ({ id, name, ...applyPlan(design) });

// Those from before: { id: design }.
export async function ownSkins() {
  const found = {};
  for (const one of kept()) try {
    const { design } = await reopenSkin(one.source);
    if (design) found[one.id] = asCompanion(one, design);
  } catch (e) { console.error(e); }
  return found;
}

// A file as a companion, kept from now on. An Error says in a few words what is wrong with it.
export async function addSkin(file) {
  const bytes = await bytesOf(file, MAX_BYTES + 1);
  if (!bytes) throw new Error('This file can’t be read.');
  const { design, source, refused } = await openSkin(bytes, { confirmed: true });
  if (!design) throw new Error(refused?.text ?? 'This isn’t a player skin.');
  const id = `my-${[...new Uint8Array(await digest(bytes))].slice(0, 6).map(n => n.toString(16).padStart(2, '0')).join('')}`;
  const one = { id, name: file.name.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' ').slice(0, 24).trim() || 'Skin', source };
  try { localStorage.setItem(KEY, JSON.stringify([one, ...kept().filter(k => k.id !== id)].slice(0, MOST))); } catch { /* (then it is here only until the page is closed) */ }
  return asCompanion(one, design);
}
// (A page that isn't from a server has no crypto.subtle in some browsers.)
async function digest(bytes) {
  if (globalThis.crypto?.subtle) return crypto.subtle.digest('SHA-256', bytes);
  const out = new Uint32Array([0x811C9DC5, 0x01000193]);
  for (const b of bytes) { out[0] = Math.imul(out[0] ^ b, 0x01000193); out[1] = Math.imul(out[1] + b, 0x9E3779B1) ^ (out[1] >>> 13); }
  return out.buffer;
}
