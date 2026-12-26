// The still pictures of a companion's moves, for its tab Moves: companions/<id>/stills.png has all of them beside each other, each 236 by
// 116 pixels (css/moves.js goes by that), and stills.json says which stands where, by the key of its Show me: { "near": { "at": 0 }, … }.
// One that somebody made has none, and neither has every move of ours: a tile without a picture stands with its name.
import { isMadeId } from '../../engine/made-name.js';

const FOLDER = new URL('../../companions/', import.meta.url), asked = new Map();         // id -> what there is, or null

// { src, at(key) }: the file, and how many stand before that move's, or null. It's asked for once, and until it is here there is
// nothing (null); heard() says that it came.
export function stillsOf(id, heard) {
  if (isMadeId(id)) return null;
  if (!asked.has(id)) {
    asked.set(id, null);
    load(id).then(found => { if (found) { asked.set(id, found); heard(); } }, () => {});
  }
  return asked.get(id);
}
async function load(id) {
  const answer = await fetch(new URL(`${id}/stills.json`, FOLDER));
  if (!answer.ok) return null;
  const all = await answer.json();
  return { src: new URL(`${id}/stills.png`, FOLDER).href, at: key => (Object.hasOwn(all, key) && Number.isInteger(all[key]?.at) ? all[key].at : null) };
}
