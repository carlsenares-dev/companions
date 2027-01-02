// The still pictures of a companion's moves, for its tab Moves: companions/<id>/stills.png has all of them beside each other, each 236 by
// 116 pixels (css/moves.js goes by that), and stills.json says which stands where, by the key of its Show me: { "near": { "at": 0 }, … }.
// One that somebody made has none, and neither has every move of ours: a tile without a picture stands with its name.
import { isMadeId } from '../../engine/made-name.js';

const FOLDER = new URL('../../companions/', import.meta.url), asked = new Map(), waits = new Map();   // id -> what there is, or null; and who hears it when it comes

// { src, at(key) }: the file, and how many stand before that move's, or null.
// heard(): it has come. Everybody who asks meanwhile hears it, once for each function.
// A failed request can try again on a later drawing, at most once a second.
const retry = new Map();
export function stillsOf(id, heard) {
  if (isMadeId(id) || retry.get(id) > Date.now()) return null;
  if (!asked.has(id)) {
    asked.set(id, null); waits.set(id, new Set());
    load(id).catch(() => null).then(found => {
      const all = waits.get(id);
      waits.delete(id);
      if (!found) { asked.delete(id); retry.set(id, Date.now() + 1000); return; }
      retry.delete(id);
      asked.set(id, found);
      for (const one of all) one();
    });
  }
  waits.get(id)?.add(heard);
  return asked.get(id);
}
async function load(id) {
  const answer = await fetch(new URL(`${id}/stills.json`, FOLDER), retry.has(id) ? { cache: 'reload' } : undefined);
  if (!answer.ok) return null;
  const all = await answer.json();
  if (!all || typeof all !== 'object' || Array.isArray(all)) return null;
  return { src: new URL(`${id}/stills.png`, FOLDER).href, at: key => (Object.hasOwn(all, key) && Number.isInteger(all[key]?.at) ? all[key].at : null) };
}
