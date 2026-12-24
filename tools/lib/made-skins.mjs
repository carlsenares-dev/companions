// Skins somebody made for a companion of their own, for tests: skinId(n) is an id, coloredFor(source, n) a skin colored by
// chance on what is built from that source, as a person would with maker/coloring.js, and anySkin(seed) one that only the check
// (cleanOwnSkin in engine/own-file.js) lets in, of a companion that nobody has. filler(size) is a skin so many bytes long, and
// crowded(w, h) a drawing with every square colored, arms, legs and a side of its own. hopeless(n, each) has as many limbs as there
// can be, and n skins with paint for `each` drawings, of which nothing is found on it. The same numbers always give the same.
import { cleanOwnSkin } from '../../engine/own-file.js';
import { openColoring } from '../../maker/coloring.js';
import { build } from '../../maker/plans/free.js';
import { cleanSource, PAINT_LETTERS } from '../../maker/source.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

export const skinId = n => `my-${String(n).padStart(12, '0')}`;
// A design with the names of its source's colors, as a skin of a made companion is colored on it (`bare` in maker/skins-in-drawing.js).
export const withNames = (design, { names }) => (names ? { ...design, names } : design);
const COLORS = { B: '#3db4f5', D: '#1f78c2', K: '#1b2a40', W: '#ffffff', P: '#ff8fb0', G: '#4caf50', L: '#8b5a2b', A: '#aa3355' };
const byChance = seed => {
  const random = randomFrom(seedOf(seed)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)];
  return { whole, one, chance: p => random() < p, color: () => `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}` };
};

// share: about how much of each drawing is painted. Null when nothing can be built from the source.
export function coloredFor(source, n, { id = skinId(n), name = `Skin ${n}`, share = 0.5 } = {}) {
  const { design } = build(source, { name: 'Pebble' }), { whole, one, chance, color } = byChance(`skin ${n}`);
  if (!design) return null;
  const { skins, ...bare } = design, coloring = openColoring(withNames(bare, source), { id, name });
  for (const { key, on } of coloring.drawings()) {
    if (key !== 'front' && chance(0.4)) continue;
    const [w, h] = [on[0].length, on.length], size = Math.max(1, Math.round(Math.max(w, h) * share));
    for (let i = whole(1, 3); i > 0; i--) {
      const c = whole(0, w - 1), r = whole(0, h - 1);
      coloring.paint(key, Array.from({ length: size * size }, (_, at) => [c + at % size, r + Math.floor(at / size)]), color());
    }
  }
  for (let i = whole(0, 2); i > 0; i--) coloring.choose(one(Object.keys(design.body.palette)), color());
  if (coloring.result().problem) coloring.choose(Object.keys(design.body.palette)[0], '#123456');
  return coloring.result();
}

export function anySkin(seed, id = skinId(seed)) {
  const { whole, one, chance, color } = byChance(`any skin ${seed}`), letters = [...PAINT_LETTERS].slice(0, whole(1, 64)), parts = ['arms', 'hands', 'armsR', 'handsR', 'legs', 'feet', 'eye', 'white', 'iris', 'lid', 'body'];
  const inks = Object.fromEntries([...PAINT_LETTERS].slice(0, chance(0.1) ? 64 : whole(0, 8)).map(ch => [ch, color()])), some = Object.keys(inks);
  const drawing = () => {
    const w = whole(1, chance(0.1) ? 48 : 20), h = whole(1, chance(0.1) ? 48 : 20), on = Array.from({ length: h }, () => Array.from({ length: w }, () => (chance(0.85) ? one(letters) : '.')).join(''));
    return chance(0.1) ? { on, plain: true } : { on, ink: on.map(row => [...row].map(ch => (ch !== '.' && some.length && chance(0.4) ? one(some) : '.')).join('')) };
  };
  const keys = ['front', 'side', 'left', 'arm', 'armR', 'armSide', 'leg', 'legSide', 'leg.0', 'leg.1', 'hanging.0', 'sideHanging.0', 'tail', 'behind.0', 'front.shy', 'side@10x6'].filter(() => chance(0.4));
  const palette = Object.fromEntries([...letters, ...parts].filter(() => chance(0.8)).map(name => [name, color()]));
  return cleanOwnSkin({ id, name: `Any ${seed}`, palette, colors: Object.fromEntries([...Object.keys(palette), ...parts].filter(() => chance(0.3)).map(name => [name, color()])), inks,
    drawings: Object.fromEntries(keys.map(key => [key, drawing()])) }, { inFile: false }).skin;
}

// (Drawings of looks the companion doesn't have: the check lets them in, and nothing of them is worn. One skin can have about
// 100,000 of them, in bytes.)
export function filler(size, id = skinId(999)) {
  const skin = { id, name: 'Filler', palette: {}, colors: {}, inks: {}, drawings: {} }, left = () => size - JSON.stringify(skin).length;
  const add = (key, w, h) => { skin.drawings[key] = { on: Array(h).fill('B'.repeat(w)), plain: true }; };
  for (let n = 0; left() > 2700; n++) add(`front.x${n}`, 48, 48);
  for (let n = 0; left() > 200; n++) add(`side.x${n}`, 1, Math.min(48, Math.floor((left() - 100) / 4)));
  // (The last one ends it to the byte: 4 for each row, and the rest by the length of its look's name.)
  const more = Math.floor((left() - 36) / 4);
  if (more >= 0) add(`left.${'x'.repeat(left() - 35 - 4 * more)}`, 1, more + 1);
  return cleanOwnSkin(skin, { inFile: false }).skin;
}

export function crowded(w = 48, h = 48, letters = 'BDKWPGLA') {
  const arm = Math.max(1, Math.round(w / 12)), leg = Math.max(1, Math.round(h / 8));
  const at = (c, r, salt) => letters[((c >> 2) * 7 + (r >> 2) * 5 + ((c >> 2) * (r >> 2) + salt) % 5) % letters.length], low = h - leg;
  const legs = [[2 * arm, low, 3 * arm - 1, h - 1], [w - 3 * arm, low, w - 2 * arm - 1, h - 1]], arms = [[0, 4, arm - 1, 4 + 2 * leg], [w - arm, 4, w - 1, 4 + 2 * leg]], near = [[Math.floor(w / 2), 4, Math.floor(w / 2) + arm - 1, 4 + 2 * leg]];
  const inside = (boxes, c, r) => boxes.some(([c0, r0, c1, r1]) => c >= c0 && c <= c1 && r >= r0 && r <= r1);
  const view = (salt, limbs) => ({ art: Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => (inside(limbs, c, r) ? 'A' : inside(legs, c, r) ? 'D' : r < low && c >= arm && c < w - arm ? at(c, r, salt) : '.')).join('')),
    eyes: { how: 'none' }, legs: { how: 'painted', boxes: legs }, arms: { how: 'painted', boxes: limbs }, hanging: { how: 'none' } });
  return cleanSource({ plan: 'free', by: 1, kind: 'legs', colors: COLORS, front: view(0, arms), side: { from: 'drawn', ...view(2, near) }, picks: {} });
}

export function hopeless(n, each) {
  const { whole } = byChance('hopeless'), noise = (w, h) => Array.from({ length: h }, () => Array.from({ length: w }, () => 'BDKWPGLA'[whole(0, 7)]).join(''));
  const legs = Array.from({ length: 12 }, (_, i) => [4 * i, 32, 4 * i + 3, 47]), parts = () => Array.from({ length: 8 }, (_, i) => ({ at: [5 * i, 10], art: noise(4, 16) }));
  const view = () => ({ art: noise(48, 48), eyes: { how: 'none' }, arms: { how: 'none' }, legs: { how: 'painted', boxes: legs }, hanging: { how: 'added', parts: parts() } });
  const source = cleanSource({ plan: 'free', by: 1, kind: 'legs', colors: COLORS, front: view(), side: { from: 'drawn', ...view() }, picks: {} }), { body } = build(source, { name: 'Pebble' }).design;
  const painted = on => ({ on, ink: on.map(row => row.replace(/[^.]/g, 'A')) });
  const skin = i => cleanOwnSkin({ id: skinId(i + 1), name: `Skin ${i}`, palette: {}, colors: {}, inks: { A: '#ff5fa2' },
    drawings: { front: painted(body.art), side: painted(body.side.art), ...Object.fromEntries(Array.from({ length: each - 2 }, (_, j) => [`behind.x${j}.0`, painted(noise(4 + j % 2, 15 + j % 3))])) } }, { inFile: false }).skin;
  return cleanSource({ ...source, skins: Array.from({ length: n }, (_, i) => skin(i)) });
}
