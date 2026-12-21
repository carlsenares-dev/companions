// Who takes part in the live test, taken from the companions and the catalog of what they do as
// they are now, so nothing here names a companion or a way to travel that may not be there.
import fs from 'node:fs';
import path from 'node:path';
import { ACTIONS, airborne, possible } from '../../../engine/catalog.js';

const COMPANIONS = path.resolve(import.meta.dirname, '../../../companions');
const read = file => JSON.parse(fs.readFileSync(path.join(COMPANIONS, file), 'utf8'));
export const designOf = id => read(`${id}/design.json`);
export const allDesigns = () => read('index.json').map(designOf);

// `players`: Bit (the companion of a first start) or whoever comes first, and as few others as show
// every general way to travel that somebody has, at least two in all. `ways`: which of those ways
// each of them shows ([{ id, key }], every way of every player). `four`: them and more, up to four.
export function castOf(designs) {
  const general = ACTIONS.filter(a => a.general).map(a => a.id);
  const waysOf = d => general.filter(key => possible(d, key));
  // On the ground: one that floats has no place to stand.
  const walkers = designs.filter(d => !airborne(d));
  const players = [walkers.find(d => d.id === 'bit') ?? walkers[0]];
  const shown = () => new Set(players.flatMap(waysOf));
  for (;;) {
    const seen = shown(), adds = d => waysOf(d).filter(key => !seen.has(key)).length;
    const next = walkers.filter(d => !players.includes(d)).reduce((best, d) => (adds(d) > (best ? adds(best) : 0) ? d : best), null);
    if (!next) break;
    players.push(next);
  }
  const others = walkers.filter(d => !players.includes(d));
  if (players.length < 2 && others.length) players.push(others.shift());
  return { players: players.map(d => d.id), four: [...players, ...others].slice(0, 4).map(d => d.id),
    ways: players.flatMap(d => waysOf(d).map(key => ({ id: d.id, key }))) };
}
