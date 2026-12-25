// Three pictures somebody could color by hand, then a stroke on the companion: a shoe in the trousers' color, a button put back in the row it fell out of, a mouth put back.
import { begun, frozen, lowest, make, picturesOf, rest, asText } from './lib/carry-outside.mjs';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { openCarry as openNow } from '../maker/carry-plays.js';
import { openCarry as openFirst } from '../maker/carry-plays-proto.js';
import { openCarry as openTried } from '../maker/carry-plays-tried.js';
import { openCarry as openOld } from '../maker/carry-plays-old.js';
import { build } from '../maker/plans/free.js';
import { foundAgain } from '../maker/guess.js';
import { paint } from '../maker/source.js';
const colors = { B: '#3db4f5', K: '#1b2a40', Y: '#efbe51', G: '#4caf50', T: '#3d5a80', O: '#33272a' }, RED = '#fe0102';
const legs = n => ({ rows: ['..BBBBBB..', '.BBBBBBBB.', '.BKBBBBKB.', '.BBBBBBBB.', '.YYYYYYYY.', '.YYYYYYYY.', '.GGGGGGGG.', ...Array(n).fill('..TT..TT..'), '..OO..OO..'], more: { kind: 'legs', eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), legs: marked([2, 7, 3, 7 + n], [6, 7, 7, 7 + n]) } });
const cases = [];
for (const n of [2, 3, 4, 5]) for (const [side, from] of [['left', 2], ['right', 6]]) {
  const { rows, more } = legs(n), cols = [from, from + 1];
  cases.push({ name: `the ${side} shoe in the trousers' color, trousers ${n} high`, rows, more, hand: pic => [...pic].filter(([k, v]) => v === colors.O && (Number(k.split(',')[0]) < 0) === (side === 'left')).map(([k]) => [k, colors.T]),
    strokes: { 'its lowest trouser row': cols.map(c => [c, 6 + n]), 'that whole trouser leg': Array.from({ length: n }, (_, i) => cols.map(c => [c, 7 + i])).flat(), 'both trouser legs': Array.from({ length: n }, (_, i) => [2, 3, 6, 7].map(c => [c, 7 + i])).flat() } });
}
// A button in a row that is unlike those beside it: what is missing is put back by hand, where the companion has it.
for (const [name, rows] of [['a button', ['.BBBB.', 'BKBBKB', 'YYYYYY', 'GGYGGG', 'GGGGGG', 'TTTTTT', 'OOTTOO']], ['a mouth', ['.BBBB.', 'BKBBKB', 'BBOOBB', 'BBBBBB', 'YYYYYY', 'TTTTTT', 'OOTTOO']]]) cases.push({ name: `${name} put back`, rows, more: { eyes: marked([1, 1, 1, 1], [4, 1, 4, 1]) }, back: true });
for (const { name, rows, more, hand, strokes, back } of cases) {
  const source = frozen(drawing(rows, { colors, ...more })), plain = begun(source, { way: 'breathe', as: 'idle', view: 'front', n: 1 }); if (!plain) { console.log(name, 'no breathe'); continue; }
  const stood = rest(make(source), 'front'), pic = picturesOf(plain.source, plain.book.id)[1];
  let does = hand?.(pic), todo = strokes;
  if (back) {
    // The missing row put back into the row of the picture that is most like it: [its row on the companion, the picture's, the pixels that are different].
    const ground = lowest(stood), rowOf = (all, y) => new Map([...all].filter(([k]) => Number(k.split(',')[1]) === y).map(([k, v]) => [Number(k.split(',')[0]), v])), seenRows = new Set([...plain.book.pictures[1].squares.values()].flatMap(v => (v.from?.length ? [Number(v.from[0].split(',')[1])] : []))), gone = [...new Set([...stood.keys()].map(k => Number(k.split(',')[1])))].filter(y => !seenRows.has(y));
    const ways = gone.flatMap(g => [-1, 0, 1].map(by => { const want = rowOf(stood, g), has = rowOf(pic, g - ground + by); return has.size === want.size ? { g, y: g - ground + by, diff: [...want].filter(([c, v]) => has.get(c) !== v) } : null; })).filter(one => one?.diff.length).sort((a, b) => a.diff.length - b.diff.length), way = ways[0];
    if (!way || way.diff.length > 3) { console.log(`${name}: rows gone ${gone.map(g => g - ground)}, nothing small to put back`); console.log(asText([stood, pic], ['companion', 'picture'])); continue; }
    const low = rows.length - 1, inArt = way.g - ground + low; does = way.diff.map(([c, v]) => [`${c},${way.y}`, v]);
    todo = { 'the same pixels on the companion': way.diff.map(([c]) => [c + 3, inArt]), 'a pixel at the end of the row below': [[5, inArt + 1]], 'a pixel at the end of the row above': [[5, inArt - 1]] };
  }
  if (!does.length) { console.log(`${name}: nothing to put back (${asText([stood, pic], ['companion', 'picture'])})`); continue; }
  const got = begun(source, { way: 'breathe', as: 'idle', view: 'front', n: 1, does: h => { for (const [s, color] of does) h.color(1, [s], color); } }), start = frozen(got.source);
  for (const [what, squares] of Object.entries(todo)) {
    const next = frozen(foundAgain(paint(start, 'front', squares, RED), 'front', start)), ends = [openOld, openFirst, openNow, openTried].map(open => open(start, { build }).look(next)), pics = ends.map(e => picturesOf(e.source ?? next, got.book.id)[1]);
    console.log(`\n${name}; then ${what}: by hand ${does.map(q => q.join(' ')).join(', ')}; of those red now: before both ${does.filter(([k]) => pics[0].get(k) === RED).length}, first fix ${does.filter(([k]) => pics[1].get(k) === RED).length}, now ${does.filter(([k]) => pics[2].get(k) === RED).length}, tried ${does.filter(([k]) => pics[3].get(k) === RED).length}; red in that picture: ${pics.map(p => [...p.values()].filter(v => v === RED).length).join(', ')}; left now ${JSON.stringify(ends[2].plays?.[0]?.left ?? ends[2].none)}`);
    console.log(asText([rest(make(next), 'front'), picturesOf(start, got.book.id)[1], ...pics], ['companion now', 'by hand', 'before both', 'first fix', 'now', 'tried']));
  }
}
