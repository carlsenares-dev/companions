// What the fix is for, aimed at: in the picture of "breathe" in which a row is missing, a pixel by hand in that row's color where the row was, then the row is colored.
import { begun, changesOf, frozen, person, PEOPLE, restShift } from './lib/carry-outside.mjs';
import { openCarry as openNew } from '../maker/carry-plays.js';
import { openCarry as openOld } from '../maker/carry-plays-old.js';
import { openCarry as openProto } from '../maker/carry-plays-proto.js';
import { build } from '../maker/plans/free.js';
import { foundAgain } from '../maker/guess.js';
import { paint, viewOf } from '../maker/source.js';
import { everybody } from './lib/strokes.mjs';
import { rest, make, lowest, asText, picturesOf } from './lib/carry-outside.mjs';
const xy = s => s.split(',').map(Number), sum = { companions: 0, cases: 0, old: 0, new: 0, proto: 0 };
for (const [name, get] of [...PEOPLE.map(p => [p, () => person(p)]), ...everybody()]) {
  const plain = get(); if (!plain || !build(plain, { name: 'P' }).design) continue; const source = frozen(plain); let plan = null, book0;
  try { book0 = begun(source, { way: 'breathe', as: 'idle', view: 'front', n: 1 })?.book; } catch { continue; } if (!book0 || book0.pictures.length < 2) continue;
  const stood = rest(make(source), 'front'), seen = new Set([...book0.pictures[1].squares.values()].flatMap(({ from }) => (from?.length ? [xy(from[0])[1]] : []))), gone = [...new Set([...stood.keys()].map(k => xy(k)[1]))].find(r => !seen.has(r)); if (gone === undefined) continue; sum.companions++;
  const pic = book0.pictures[1].squares, cand = [...pic].filter(([k, v]) => { const f = v.from?.[0]; if (!f) return false; const [c, r] = xy(f); return Math.abs(r - gone) === 1 && stood.has(`${c},${gone}`) && stood.get(`${c},${gone}`) !== v.color; });
  for (const [spot, v] of cand.slice(0, 3)) {
    const [c] = xy(v.from[0]), tint = stood.get(`${c},${gone}`), got = begun(source, { way: 'breathe', as: 'idle', view: 'front', n: 1, does: h => h.color(1, [spot], tint) }), start = frozen(got.source), { art } = start.front, painted = art.flatMap((row, r) => [...row].flatMap((x, col) => (x === '.' ? [] : [[col, r]]))), low = Math.max(...painted.map(q => q[1])), low2 = lowest(stood), rowIn = painted.filter(q => q[1] - low === gone - low2); void plan;
    if (!rowIn.length) continue; const next = frozen(foundAgain(paint(start, 'front', rowIn, '#fe0102'), 'front', start)); if (!build(next, { name: 'P' }).design) continue; sum.cases++;
    for (const [n, open] of [['old', openOld], ['new', openNew], ['proto', openProto]]) { const a = open(start, { build }).look(next); if (a.source && changesOf(got.book, start, next, a.source, restShift(start, next, 'front')).wrong.some(w => /somebody put/.test(w.why))) { sum[n]++; if (n === 'new') console.log(name, spot, tint, 'row gone', gone, asText([rest(make(next), 'front'), picturesOf(next, got.book.id)[1], picturesOf(a.source, got.book.id)[1]], ['companion now', 'picture had', 'with the fix'])); } }
  }
}
console.log('own pixels painted over, aimed at the missing row:', JSON.stringify(sum));
