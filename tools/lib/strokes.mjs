// What somebody might color on a companion of their own, for tests of maker/carry-plays.js.
//   everybody()                    [[a name, () => its source or null]]: the ready shapes, the drawings kept in tools/maker and a copy of every companion there is
//   winners(list, word, many)      of such a list those whose names win with that word, one or as many as that, in the order of the list. Each name has a number that only
//                                  the word and itself make, and the highest win: whoever is new in the list takes the places it wins, and everywhere else all stays as it was
//   strokesOn(source, view)        { a word for it: the source with that stroke }, those there is a place for: a nose, an eye by hand in two colors, cheeks,
//                                  one on either side of each eye (blush), glasses, a stripe, a horn, a tail, two more columns beside its body, the end of an arm or a leg, a bald spot ("gone") and a hole
//   anyStroke(source, view, seed)  the source with one by chance: some squares side by side in one color, a new one or one it has, or erased, now and then
//                                  over the edge of its drawing. The same number always gives the same.
// STROKE and SECOND are the colors nobody else has.
import { readFileSync } from 'node:fs';
import { copyOf } from '../../maker/copy.js';
import { foundAgain } from '../../maker/guess.js';
import { cleanSource, paint, resize, viewOf } from '../../maker/source.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

export const STROKE = '#fe0102', SECOND = '#fe01c2';
const read = path => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));

export function everybody() {
  const copied = id => { let got; try { got = copyOf(read(`companions/${id}/design.json`)); } catch { return null; } return got && cleanSource(got.source); };
  return [
    ...Object.entries(read('maker/shapes.json')).map(([id, one]) => [`the shape ${id}`, () => cleanSource(one)]),
    ...['bit', 'clawd', 'dachshund', 'jellyfish', 'lamp'].map(id => [`the drawing ${id}`, () => cleanSource(read(`tools/maker/${id}.json`))]),
    ...[1, 2].map(n => [`the saved one ${n}`, () => cleanSource(read(`tools/maker/saved-free-${n}.json`).source)]),
    ...read('companions/index.json').map(id => [`a copy of ${id}`, () => copied(id)]),
  ];
}

const numberFor = (word, name) => randomFrom(seedOf(`${word}, ${name}`))();
export function winners(list, word, many = 1) {
  const numbers = new Map(list.map(one => [one, numberFor(word, one[0])])), won = new Set(list.toSorted((a, b) => numbers.get(b) - numbers.get(a)).slice(0, many));
  return list.filter(one => won.has(one));
}

const drawnIn = art => art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]])));
const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
// The source with squares in one color (null: erased) and as much more room at the edges as that needs, its parts found again as the editor does.
function colored(source, view, squares, color) {
  const { art } = viewOf(source, view), cs = squares.map(q => q[0]), rs = squares.map(q => q[1]);
  const more = { left: Math.max(0, -Math.min(...cs)), top: Math.max(0, -Math.min(...rs)), right: Math.max(0, Math.max(...cs) - art[0].length + 1), bottom: Math.max(0, Math.max(...rs) - art.length + 1) };
  const roomy = Object.values(more).some(Boolean) ? resize(source, view, more) : source;
  if (roomy === source && Object.values(more).some(Boolean)) return source;
  return foundAgain(paint(roomy, view, squares.map(([c, r]) => [c + more.left, r + more.top]), color), view, roomy);
}

export function strokesOn(source, view) {
  const drawn = viewOf(source, view);
  if (!drawn) return {};
  const { art } = drawn, all = drawnIn(art), isOn = ([c, r]) => (art[r]?.[c] ?? '.') !== '.', boxes = part => (['painted', 'auto'].includes(drawn[part].how) ? drawn[part].boxes ?? [] : []);
  const least = (list, i) => Math.min(...list.map(q => q[i])), most = (list, i) => Math.max(...list.map(q => q[i])), [left, right, top, low] = [least(all, 0), most(all, 0), least(all, 1), most(all, 1)];
  // (Ready eyes: about where they are.)
  const eyes = boxes('eyes').length ? boxes('eyes') : (drawn.eyes.at ?? []).map(([c, r]) => [c, r, c + 1, r + 2]), [first, last] = eyes.length ? [Math.min(...eyes.map(b => b[0])), Math.max(...eyes.map(b => b[2]))] : [left, right];
  const under = eyes.length ? Math.max(...eyes.map(b => b[3])) : Math.floor((top + low) / 2), middle = Math.floor((first + last) / 2), highest = range(top, low).find(r => isOn([middle, r])) ?? top, row = Math.max(top, low - 3), edge = most(all.filter(q => q[1] === row), 0);
  const end = part => { const box = boxes(part).at(-1); return box ? all.filter(([c, r]) => c >= box[0] && c <= box[2] && r >= box[1] && r <= box[3]).slice(-2) : []; };
  const eye = [[middle, under + 2], [middle + 1, under + 2], [middle, under + 3], [middle + 1, under + 3]], out = {};
  const put = (name, squares, color = STROKE) => { if (!squares.length || !squares.every(([c, r]) => Number.isFinite(c) && Number.isFinite(r))) return; const next = colored(source, view, squares, color); if (next !== source) out[name] = next; };
  put('nose', [[middle, under + 1], [middle + 1, under + 1]].filter(isOn));
  if (eye.every(isOn)) { const half = paint(source, view, eye.slice(0, 1), STROKE), whole = foundAgain(paint(half, view, eye.slice(1), SECOND), view, source); if (whole !== source) out.eye = whole; }
  put('cheeks', eyes.length ? [[first - 1, under + 1], [last + 1, under + 1]].filter(isOn) : []);
  const around = more => eyes.flatMap(([c0, r0, c1, r1]) => range(r0 - more, r1 + more).flatMap(r => range(c0 - 1, c1 + 1).map(c => [c, r]))).filter(q => isOn(q) && !eyes.some(([c0, r0, c1, r1]) => q[0] >= c0 && q[0] <= c1 && q[1] >= r0 && q[1] <= r1));
  put('blush', around(0));
  put('glasses', around(1));
  put('stripe', all.filter(q => q[1] === Math.min(low, under + 3)));
  put('horn', [1, 2, 3].map(i => [middle, highest - i]));
  put('tail', [1, 2, 3].map(i => [edge + i, row]));
  put('wider', range(Math.floor((3 * top + low) / 4), Math.floor((top + 3 * low) / 4)).flatMap(r => { const last = most(all.filter(q => q[1] === r), 0); return Number.isFinite(last) ? [[last + 1, r], [last + 2, r]] : []; }));
  put('arm', end('arms'));
  put('leg', end('legs'));
  put('gone', all.filter(q => q[1] === top).slice(0, 2), null);
  const hole = [[middle, under + 2], [middle + 1, under + 2]];
  if (hole.every(isOn)) put('hole', hole, null);
  return out;
}

export function anyStroke(source, view, seed) {
  const random = randomFrom(seedOf(`stroke ${seed}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)], drawn = viewOf(source, view);
  if (!drawn) return source;
  const all = drawnIn(drawn.art), [w, h] = [drawn.art[0].length, drawn.art.length], at = one(all), squares = [at], size = one([1, 2, 2, 3, 4, 6, 12]), isFree = random() < 0.3, color = random() < 0.15 ? null : random() < 0.2 ? one(Object.values(source.colors)) : STROKE;
  for (let tries = 0; squares.length < size && tries < 60; tries++) {
    const [c, r] = one(squares), [dc, dr] = one([[1, 0], [-1, 0], [0, 1], [0, -1]]), next = [c + dc, r + dr], isIn = next[0] >= 0 && next[1] >= 0 && next[0] < w && next[1] < h;
    if (squares.some(([x, y]) => x === next[0] && y === next[1]) || (!isFree && !(isIn && drawn.art[next[1]][next[0]] !== '.'))) continue;
    squares.push(next);
  }
  return colored(source, view, squares, color);
}
