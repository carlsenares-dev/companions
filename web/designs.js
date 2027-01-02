// Where the companions come from: `catalog()` lists every one (for menus), `load(ids, { moves })`
// brings their designs, and with `moves` the abilities they use (the runtime's load option,
// runtime/README.md). Unbundled (from a static server) everything is fetched from companions/ and
// engine/abilities/. The release build replaces this module with one that loads files from next to
// the script, only when they're needed: each companion's own, or the few with the designs of those
// asked for (build.mjs).
import { loadEveryone } from '../engine/designs.js';
import { loadAbilities } from '../engine/abilities.js';

let everyone = null;                     // all designs, fetched once
const designs = () => (everyone ??= loadEveryone({ abilities: false }));

// Like the build's list: no descriptions (they come with the designs).
export async function catalog() {
  return Object.values(await designs()).map(({ id, name, group }) => ({ id, name, group }));
}

export async function load(ids, { moves = false } = {}) {
  const all = await designs(), found = Object.fromEntries(ids.filter(id => all[id]).map(id => [id, all[id]]));
  if (moves) await loadAbilities(found);
  return found;
}
