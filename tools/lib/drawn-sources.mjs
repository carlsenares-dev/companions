// Drawings as somebody might paint them in the pixel editor, for tests of maker/source.js and maker/plans/free.js:
// drawing(rows, more) is a source from a few rows, anySource(seed) one by chance, always the same for a seed: blobs,
// lines and single squares, with marks anywhere, also where nothing is painted.
import { ACTIONS } from '../../engine/catalog.js';
import { cleanSource, KINDS, MOST, PAINT_LETTERS, PARTS } from '../../engine/made-source.js';
import { MADE_MOVES } from '../../engine/made-moves.js';
import { buildCompanion } from '../../engine/rig.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const COLORS = { B: '#3db4f5', D: '#1f78c2', K: '#1b2a40', W: '#ffffff', P: '#ff8fb0', G: '#4caf50', L: '#8b5a2b' };
export const marked = (...boxes) => ({ how: 'painted', boxes });
export const NONE = { how: 'none' };

// more: { kind, colors, eyes, legs, arms, hanging, mouth, head, side, ... }: the front's parts and the source's fields.
export function drawing(rows, { colors, eyes = NONE, legs = NONE, arms = NONE, hanging = NONE, mouth, head, ...more } = {}) {
  const used = new Set([...rows.join(''), ...(more.side?.art || []).join('')].filter(ch => ch !== '.'));
  const json = { plan: 'free', by: 1, kind: 'noLegs', colors: colors || Object.fromEntries([...used].map(ch => [ch, COLORS[ch] || '#808080'])),
    front: { art: rows, eyes, legs, arms, hanging, ...(mouth && { mouth }), ...(head && { head }) }, picks: {}, ...more };
  if (!json.faces) json.side = more.side?.art ? { from: 'drawn', eyes: NONE, legs: NONE, arms: NONE, hanging: NONE, ...more.side } : more.side || { from: 'front' };
  const source = cleanSource(json);
  if (!source) throw new Error('That isn\'t a source');
  return source;
}

export function anySource(seed) {
  const random = randomFrom(seedOf(`drawing ${seed}`)), chance = p => random() < p, whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)];
  const letters = [...PAINT_LETTERS].slice(0, chance(0.1) ? 64 : whole(1, 6)), hex = () => `#${Array.from({ length: 6 }, () => one([...'0123456789abcdef'])).join('')}`;
  const colors = Object.fromEntries(letters.map(ch => [ch, chance(0.1) ? '#000000' : hex()]));
  const view = () => {
    const w = chance(0.1) ? 48 : whole(4, 26), h = chance(0.1) ? 48 : whole(4, 26), cells = Array.from({ length: h }, () => Array(w).fill('.'));
    const box = (most = 1) => { const c = whole(0, w - 1), r = whole(0, h - 1); return [c, r, Math.min(w - 1, c + whole(0, Math.ceil(w * most) - 1)), Math.min(h - 1, r + whole(0, Math.ceil(h * most) - 1))]; };
    const paint = ([c0, r0, c1, r1], ch, round) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (!round || ((2 * c - c0 - c1) / (c1 - c0 + 1)) ** 2 + ((2 * r - r0 - r1) / (r1 - r0 + 1)) ** 2 <= 1) cells[r][c] = ch; };
    if (chance(0.8)) paint([Math.floor(w * 0.1), Math.floor(h * 0.1), Math.ceil(w * 0.85) - 1, Math.ceil(h * 0.7) - 1], one(letters), chance(0.5));   // something like a body
    for (let i = whole(0, 5); i > 0; i--) paint(box(0.5), chance(0.2) ? '.' : one(letters), chance(0.5));
    for (let i = whole(0, 12); i > 0; i--) cells[whole(0, h - 1)][whole(0, w - 1)] = one(letters);
    const part = name => {
      if (chance(0.35)) return NONE;
      if (chance(0.12)) return added(name);
      const size = { eyes: 0.15, legs: 0.3, arms: 0.35, hanging: 0.4 }[name], boxes = Array.from({ length: name === 'arms' ? whole(1, 2) : whole(1, chance(0.1) ? MOST[name] : 4) }, () => box(chance(0.1) ? 1 : size));
      return { how: one(['auto', 'painted']), boxes, ...(name === 'eyes' && chance(0.2) && { keep: true }), ...(name === 'arms' && chance(0.3) && { turn: boxes.map(() => (chance(0.7) ? [whole(0, 2 * w), whole(0, 2 * h)] : null)) }) };
    };
    const added = name => ({ how: 'added', ...{
      eyes: () => ({ style: one(['pupil', 'block', 'bead', 'notch']), at: Array.from({ length: whole(1, 3) }, () => [whole(0, w - 1), whole(0, h - 1)]), color: hex(), ...(chance(0.3) && { w: whole(1, 6), h: whole(1, 6) }) }),
      legs: () => (chance(0.5) ? { cols: [whole(0, w - 1), whole(0, w - 1)], color: hex() } : { style: 'block', cols: [0, 1, 2].map(() => whole(0, w - 1)), width: whole(1, 8), length: whole(1, 16), color: hex() }),
      arms: () => (chance(0.5) ? { row: whole(0, h - 1), color: hex() } : { style: 'block', row: whole(0, h - 1), width: whole(1, 6), length: whole(1, 16), color: hex(), hand: hex() }),
      hanging: () => ({ parts: Array.from({ length: whole(1, 3) }, () => { const wide = whole(1, Math.min(4, w)); return { at: [whole(0, w - wide), whole(0, h - 1)], art: Array(whole(1, 9)).fill(one(letters).repeat(wide)) }; }) }),
    }[name]() });
    const cols = [whole(0, w - 1), whole(0, w - 1)].sort((a, b) => a - b);
    return { art: cells.map(row => row.join('')), ...Object.fromEntries(PARTS.map(name => [name, part(name)])), ...(chance(0.4) && { mouth: box(0.3) }), ...(chance(0.2) && { head: { cols, top: whole(0, h - 1) } }) };
  };
  const names = as => Object.keys(MADE_MOVES).filter(id => MADE_MOVES[id].as.includes(as)), picks = {};
  for (const as of ['walk', 'hop', 'sleep', 'attack']) if (chance(0.3)) picks[as] = one(names(as));
  for (const as of ['travel', 'idle']) if (chance(0.3)) picks[as] = [...new Set(Array.from({ length: whole(0, 5) }, () => one(names(as))))];
  if (chance(0.2)) picks.no = [one(ACTIONS).id];
  const kind = one(KINDS), faces = chance(0.12);
  return cleanSource({ plan: 'free', by: 1, kind, ...(kind === 'floats' && { height: whole(1, 12) }), ...(chance(0.15) && { firm: true }), ...(faces && { faces: 'right' }), colors, front: view(),
    ...(!faces && { side: one([{ from: 'front' }, { from: 'front' }, { from: 'plain' }, { from: 'drawn', ...view() }]) }), picks });
}

// How a design looks when it stands still, as the engine draws it: { x: { y: color } } flattened to a Map
// "column,row" -> "#rrggbb", from its own left and top edge on.
export function atRest(design, view = 'front') {
  const { body, shapes } = design, art = view === 'side' ? body.side.art : body.art, shape = shapes?.[view === 'side' ? 'side' : 'normal'];
  const drawn = buildCompanion(design, { view, face: 1, bw: art[0].length, bh: art.length, leg: shape?.[2] ?? body.legs.length ?? 1, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', pace: 0, outfit: { head: 'none', body: 'none' } }, 0);
  const named = { E: body.eyes.color, '@arms': body.arms?.color, '@legs': body.legs.color, '@hands': body.arms?.hand };
  const color = tag => (tag[0] === '#' ? tag : named[tag] ?? body.palette[tag.slice(1)] ?? `no color for ${tag}`).toLowerCase();
  return fromEdge(new Map(drawn.px.map(([c, r, tag]) => [`${c},${r}`, color(tag)])));
}
// The same for a painted drawing.
export const asPainted = (art, colors) => fromEdge(new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[`${c},${r}`, colors[ch].toLowerCase()]])))));
function fromEdge(cells) {
  const at = [...cells].map(([key, color]) => [...key.split(',').map(Number), color]), left = Math.min(...at.map(q => q[0])), top = Math.min(...at.map(q => q[1]));
  return new Map(at.map(([c, r, color]) => [`${c - left},${r - top}`, color]).sort(([a], [b]) => (a < b ? -1 : 1)));
}
