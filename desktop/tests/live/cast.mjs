// Who takes part in the live test, taken from the companions and the catalog of what they do as
// they are now, so nothing here names a companion or a way to travel that may not be there.
import fs from 'node:fs';
import path from 'node:path';
import { ACTIONS, airborne, possible } from '../../../engine/catalog.js';
import { readMade, writeMade } from '../../../engine/made-file.js';
import { OUTFITS, wardrobe } from '../../../engine/outfits.js';
import { applyPlan } from '../../../engine/plans.js';
import { SKINS, skinsFor } from '../../../engine/skins.js';
import { encodePng, openSkin } from '../../../maker/skin/index.js';
import { TEST_SKINS } from '../../../tools/skin/test-skins.mjs';
import { looksOf } from '../../app/whereabouts.js';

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

// The companion with the least on its page in the settings, apart from Bit, whose page is open there at the start:
// the fewest skins of its own, hats and clothes, which are pictures there, and switches for what it does.
export function smallOf(designs) {
  const wears = (d, slot) => (d.outfits?.includes(slot) ? Object.keys(slot === 'body' ? wardrobe(d, slot) : OUTFITS[slot]).length : 0);
  const size = d => skinsFor(d).filter(key => !SKINS[key]).length + wears(d, 'head') + wears(d, 'body') + ACTIONS.filter(a => possible(d, a.id)).length;
  return designs.filter(d => d.id !== 'bit').reduce((least, d) => (size(d) < size(least) ? d : least));
}

// ---------- one a person makes ----------
// How a companion is drawn once its plan has added its part, as the app's log says it.
const looks = design => looksOf(applyPlan(design), writeMade);

// Writes a player skin (tools/skin draws it, it is nobody's) into `folder`: `file`, and the name and the looks its
// companion has to have.
export async function writeSkin(folder) {
  const file = path.join(folder, 'Nova.png'), png = await encodePng(TEST_SKINS.gardener.draw());
  fs.writeFileSync(file, png);
  return { file, name: 'Nova', looks: looks((await openSkin(png)).design) };
}

// Two that somebody made and whose files lie here, for where clicks go, with the places on them the test clicks at: in
// squares right of their middle and below their feet (tools/clickable.test.mjs checks what is at each).
//   CORNERS   four small squares far apart: `gap` is between them, `seen` is on the one at the top right
//   RIBBONS   ribbons that swing all the while it stands still: `edge` is where the edge of one comes and goes, `beside`
//             is next to that, where nothing of it ever is
const made = (name, places) => ({ id: `my-${name}00001`, file: path.join(import.meta.dirname, `${name}.json`), ...places });
export const CORNERS = made('corners', { gap: [0, -24], seen: [22, -46] });
export const RIBBONS = made('ribbons', { edge: [-16, -8], beside: [-30, -8] });

// The companions somebody made whose files are in the app's `folder`: [{ id, name, looks, moves, picks }], or { id, problem }
// for a file that can't be read. `moves`: what it does, as its design says; `picks`: what somebody picked of that in the
// editor, which it shows when the companion is changed again (null for a skin's).
export function madeIn(folder) {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter(name => name.startsWith('my-') && name.endsWith('.json')).map(name => {
    const id = name.slice(0, -'.json'.length), { design, source, problem } = readMade(fs.readFileSync(path.join(folder, name), 'utf8'), { id, source: true });
    return design ? { id, name: design.name, looks: looks(design), moves: design.moves ?? null, picks: source?.picks ?? null } : { id, problem };
  });
}
