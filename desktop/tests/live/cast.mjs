// Who takes part in the live test, taken from the companions and the catalog of what they do as
// they are now, so nothing here names a companion or a way to travel that may not be there.
import fs from 'node:fs';
import path from 'node:path';
import { ACTIONS, airborne, ownTravel, possible } from '../../../engine/catalog.js';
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
// Everybody whom the apps built from all of these checkouts know, in the order of the first.
export function knownIn(checkouts) {
  const [first, ...others] = checkouts.map(folder => JSON.parse(fs.readFileSync(path.join(folder, 'companions/index.json'), 'utf8')));
  return first.filter(id => others.every(ids => ids.includes(id)));
}

// The ways to travel one has: its own, and the general ones, where it goes by those.
const general = ACTIONS.filter(a => a.general).map(a => a.id), generalOf = d => general.filter(key => possible(d, key)), waysOf = d => [...ownTravel(d), ...generalOf(d)];

// `players`: Bit (the companion of a first start) or whoever comes first, and as few others as show
// every general way to travel that somebody has, at least two in all. `ways`: which ways to travel
// each of them shows ([{ id, key }], every way of every player). `four`: them and more, up to four.
export function castOf(designs) {
  // On the ground: one that floats has no place to stand.
  const walkers = designs.filter(d => !airborne(d));
  const players = [walkers.find(d => d.id === 'bit') ?? walkers[0]];
  const shown = () => new Set(players.flatMap(generalOf));
  for (;;) {
    const seen = shown(), adds = d => generalOf(d).filter(key => !seen.has(key)).length;
    const next = walkers.filter(d => !players.includes(d)).reduce((best, d) => (adds(d) > (best ? adds(best) : 0) ? d : best), null);
    if (!next) break;
    players.push(next);
  }
  const others = walkers.filter(d => !players.includes(d));
  if (players.length < 2 && others.length) players.push(others.splice(Math.max(0, others.findIndex(d => ownTravel(d).length)), 1)[0]);
  return { players: players.map(d => d.id), four: [...players, ...others].slice(0, 4).map(d => d.id),
    ways: players.flatMap(d => waysOf(d).map(key => ({ id: d.id, key }))) };
}

// Who spends a long day on the screen (day.mjs), picked by `random`: `regulars`, Bit and five others, who are there all
// the time, and `visitors`, two who take the place of two of them for a while. `walkers`: those of the regulars that
// stand on things and can be sent somewhere; `ways`: which ways to travel they show ([{ id, key }]).
export function dayCast(designs, random, { regulars = 6, visitors = 2 } = {}) {
  const rest = designs.filter(d => d.id !== 'bit'), picked = [];
  while (picked.length < regulars - 1 + visitors) picked.push(...rest.splice(Math.floor(random() * rest.length), 1));
  const all = [designs.find(d => d.id === 'bit'), ...picked.splice(0, regulars - 1)], walkers = all.filter(d => !airborne(d));
  return { regulars: all.map(d => d.id), visitors: picked.map(d => d.id), walkers: walkers.map(d => d.id),
    ways: walkers.flatMap(d => waysOf(d).map(key => ({ id: d.id, key }))) };
}

// `n` of them, for runs with more and more (many.mjs): spread over the whole list of companions/index.json, so a few are
// of many kinds already. tools/soak/crowd.mjs, which measures only the page, takes the same ones for the same number.
export const mix = (ids, n) => Array.from({ length: Math.min(n, ids.length) }, (_, i) => ids[Math.floor(i * ids.length / Math.min(n, ids.length))]);

// The companion with the least on its page in the settings, apart from Bit, whose page is open there at the start:
// the fewest skins of its own, hats and clothes, which are pictures there, and switches for what it does.
export function smallOf(designs) {
  const wears = (d, slot) => (d.outfits?.includes(slot) ? Object.keys(slot === 'body' ? wardrobe(d, slot) : OUTFITS[slot]).length : 0);
  const size = d => skinsFor(d).filter(key => !SKINS[key]).length + wears(d, 'head') + wears(d, 'body') + ACTIONS.filter(a => possible(d, a.id)).length;
  return designs.filter(d => d.id !== 'bit').reduce((least, d) => (size(d) < size(least) ? d : least));
}

// ---------- one a person makes ----------
// How a companion is drawn once its plan has added its part, as the app's log says it.
export const looks = design => looksOf(applyPlan(design), writeMade);

// Writes a player skin (tools/skin draws it, it is nobody's) into `folder`: `file`, and the name and the looks its
// companion has to have.
export async function writeSkin(folder) {
  const file = path.join(folder, 'Nova.png'), png = await encodePng(TEST_SKINS.gardener.draw());
  fs.writeFileSync(file, png);
  return { file, name: 'Nova', looks: looks((await openSkin(png)).design) };
}

// Another one, for what two of them do together.
export async function writeOther(folder) {
  const file = path.join(folder, 'Zuzu.png'), png = await encodePng(TEST_SKINS.soot.draw());
  fs.writeFileSync(file, png);
  return { file, name: 'Zuzu', looks: looks((await openSkin(png)).design) };
}

export const STRIPE = path.resolve(import.meta.dirname, '../../../tools/blocks/stripe.json');

// A small figure on plain ground, sized so the picture editor takes it as a drawing.
export async function writePicture(folder) {
  const width = 48, height = 40, data = new Uint8Array(width * height * 4);
  const ground = [250, 245, 220, 255], blue = [49, 99, 189, 255], dark = [20, 33, 56, 255], red = [218, 65, 87, 255];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const head = x >= 12 && x < 36 && y >= 4 && y < 24;
    const eyes = y >= 12 && y < 16 && ((x >= 16 && x < 20) || (x >= 28 && x < 32));
    const body = x >= 16 && x < 32 && y >= 24 && y < 32;
    const feet = y >= 32 && y < 36 && ((x >= 16 && x < 20) || (x >= 28 && x < 32));
    data.set(eyes || feet ? dark : head ? blue : body ? red : ground, (y * width + x) * 4);
  }
  const file = path.join(folder, 'Fig.png');
  fs.writeFileSync(file, await encodePng({ width, height, data }));
  return file;
}

// A file in `folder` that is called like the one that stands for an app every computer has, with nothing in it: `file`, and the
// app's name. (A page hears of a dropped app only what it is called.)
const APPS = { macOS: 'Safari.app', Windows: 'Microsoft Edge.lnk' };
export const appOf = (folder, system) => ({ file: path.join(folder, APPS[system]), name: path.parse(APPS[system]).name });
export function writeApp(folder, system) {
  const app = appOf(folder, system);
  fs.writeFileSync(app.file, '');
  return app;
}

// Two that somebody made and whose files lie here, for where clicks go, with the places on them the test clicks at: in
// squares right of their middle and below their feet (tools/clickable.test.mjs checks what is at each).
//   CORNERS   four small squares far apart: `seen` is on each of them, the one at the top right first, and `bare` where
//             nothing of it is: in the gaps between them, and beside each on its outer side
//   RIBBONS   ribbons that swing all the while it stands still: `edge` is where the edge of one comes and goes, `beside`
//             is next to that, where nothing of it ever is
const made = (name, places) => ({ id: `my-${name}00001`, file: path.join(import.meta.dirname, `${name}.json`), ...places });
export const CORNERS = made('corners', { seen: [[22, -46], [-22, -46], [-22, -2], [22, -2]],
  bare: [[0, -24], [0, -46], [-22, -24], [22, -24], [0, -6], [-32, -46], [32, -46], [-32, -6], [32, -6]] });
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
