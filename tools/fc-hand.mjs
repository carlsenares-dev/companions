// Pictures somebody colored by hand that the correction (isAsBegun) takes for one as it was begun. For every companion, "breathe" in the front: in each picture
// (1) one pixel in the color above or below it, or in the color of the companion's row that is missing at that column; (2) a run of one color in the color above or below it;
// (3) a whole row made to look like the missing one, where that takes no more than HALF of its pixels. First by the insides, then with a real stroke.
// node tools/fc-hand.mjs <from> <to>
import { begun, frozen, make, person, PEOPLE, picturesOf, rest, lowest, asText } from './lib/carry-outside.mjs';
import * as fresh from '../maker/carry-plays-xnew.js';
import * as first from '../maker/carry-plays-xfirst.js';
import { build } from '../maker/plans/free.js';
import { foundAgain } from '../maker/guess.js';
import { paint } from '../maker/source.js';
import { everybody } from './lib/strokes.mjs';
import { PAINT_LETTERS } from '../engine/made-source.js';
const [FROM, TO, SHOW = 6] = process.argv.slice(2).map(Number), who = [...PEOPLE.map(p => [p, () => person(p)]), ...everybody()].slice(FROM, TO), t0 = performance.now();
const xy = s => s.split(',').map(Number), sum = {}, lists = [], examples = [];
const tally = kind => sum[kind] ??= { colorings: 0, 'first fix keeps it': 0, 'taken as begun now': 0, companions: new Set() };
let people = 0;
for (const [name, get] of who) {
  const plain = get(); if (!plain || !build(plain, { name: 'P' }).design) continue;
  const source = frozen(plain); let got; try { got = begun(source, { way: 'breathe', as: 'idle', view: 'front', n: 1 }); } catch { continue; }
  if (!got) continue; people++;
  const { book } = got, stood = rest(make(source), 'front'), ground = lowest(stood), { pictures: arts } = got.source.plays.find(one => one.id === book.id), pics = picturesOf(got.source, book.id), its = [fresh, first].map(m => m.companion(source, build));
  for (const i of [0, 1]) {
    const pic = pics[i], from = book.pictures[i].squares, w = arts[i].art[0].length, h = arts[i].art.length, seenRows = new Set([...from.values()].flatMap(v => (v.from?.length ? [xy(v.from[0])[1]] : []))), gone = [...new Set([...stood.keys()].map(k => xy(k)[1]))].filter(r => !seenRows.has(r));
    const tries = new Map(), add = (kind, spots, color) => { const own = spots.filter(s => pic.has(s) && pic.get(s) !== color); if (own.length && color) tries.set(`${own.join(' ')} ${color}`, { kind, own, color }); };
    const mixed = [];
    for (const [s, color] of pic) {
      const [c, r] = xy(s); for (const by of [-1, 1]) add('one pixel', [s], pic.get(`${c},${r + by}`)); for (const g of gone) if (Math.abs(g - ground - r) <= 3) add('one pixel', [s], stood.get(`${c},${g}`));
      if (pic.get(`${c - 1},${r}`) !== color) { const run = [s]; while (pic.get(`${xy(run.at(-1))[0] + 1},${r}`) === color) run.push(`${xy(run.at(-1))[0] + 1},${r}`); for (const by of [-1, 1]) for (const q of run) add('a run', run, pic.get(`${xy(q)[0]},${r + by}`)); }
    }
    const rows = [...new Set([...pic.keys()].map(k => xy(k)[1]))];
    for (const g of gone) for (const r of rows) if (Math.abs(r - (g - ground)) <= 2) { const cols = [...pic.keys()].filter(k => xy(k)[1] === r).map(k => xy(k)[0]), want = [...stood.keys()].filter(k => xy(k)[1] === g).map(k => xy(k)[0]); if (cols.length === want.length && cols.every(c => want.includes(c))) { const diff = cols.filter(c => stood.get(`${c},${g}`) !== pic.get(`${c},${r}`)); if (diff.length && diff.length <= cols.length / 2) mixed.push({ kind: 'the missing row put back', own: diff.map(c => `${c},${r}`), hand: new Map(diff.map(c => [`${c},${r}`, stood.get(`${c},${g}`)])) }); } }
    const all = [...[...tries.values()].map(t => ({ ...t, hand: new Map(t.own.map(s => [s, t.color])) })), ...mixed];
    for (const { kind, own, hand } of all) {
      // Laid in by the insides: the picture in letters of its own.
      const letters = new Map(), letterOf = c => { if (!letters.has(c)) letters.set(c, PAINT_LETTERS[letters.size]); return letters.get(c); };
      const colorAt = (c, r) => { const s = `${c - Math.floor(w / 2)},${r - h + 1}`; return hand.get(s) ?? pic.get(s); };
      const seen = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => { const v = colorAt(c, r); return v ? letterOf(v) : '.'; }).join('')), colors = Object.fromEntries([...letters].map(([v, ch]) => [ch, v]));
      const k = tally(kind); k.colorings++;
      const laid = [fresh, first].map((m, j) => m.laidIn(its[j], false, 'front', seen, colors)); if (!laid[0] || !laid[1]) continue;
      if (laid[1].theirs.size) k['first fix keeps it']++;
      if (laid[1].theirs.size && !laid[0].theirs.size) { k['taken as begun now']++; k.companions.add(name); lists.push({ name, source, get, i, kind, own, hand, gone, laid }); }
    }
  }
}
// With a real stroke: the squares of the companion those are taken for now get another color, alone, then with all in their row that have the same color.
const placed = new Map(), figures = new Map(), some = lists.length > 260 ? lists.filter((_, i) => i % Math.ceil(lists.length / 260) === 0) : lists;
const real = { cases: 0, 'painted over now': 0, 'painted over with the first fix': 0, pixels: 0, 'nothing said of it': 0 }, by = {};
for (const one of some) {
  const { name, source, i, kind, own, hand, gone, laid } = one; let got;
  try { got = begun(source, { way: 'breathe', as: 'idle', view: 'front', n: 1, does: hands => { for (const [s, color] of hand) hands.color(i, [s], color); } }); } catch (e) { continue; } if (!got) continue;
  const start = frozen(got.source), { art } = start.front, stood = rest(make(start), 'front'), on = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]]))), low = Math.max(...on.map(q => q[1])), left = Math.min(...on.map(q => q[0])), wide = Math.max(...on.map(q => q[0])) - left + 1;
  // (Numbers as in the module: which squares of the companion the hand's are taken for.)
  const WIDE = 1024, MIDDLE = 512, num = ([c, r]) => (r + MIDDLE) * WIDE + c + MIDDLE, back = n => [n % WIDE - MIDDLE, Math.floor(n / WIDE) - MIDDLE], shows = laid[0].shows, lowN = Math.max(...[...shows.keys()].map(n => back(n)[1])), pic = picturesOf(start, got.book.id)[i], lowP = Math.max(...[...pic.keys()].map(k => xy(k)[1]));
  const lefts = [...shows.keys()].map(n => back(n)[0]), leftP = Math.min(...[...pic.keys()].map(k => xy(k)[0])), dx = Math.min(...lefts) - leftP;
  const taken = own.map(s => { const [c, r] = xy(s); return laid[0].ways.map(way => way.of.get(num([c + dx, r - lowP + lowN]))).find(m => m !== undefined); }).filter(m => m !== undefined).map(back), figLow = Math.max(...[...its(source).squares.keys()].map(n => back(n)[1])), figLeft = Math.min(...[...its(source).squares.keys()].map(n => back(n)[0])), stoodLeft = Math.min(...[...stood.keys()].map(k => xy(k)[0])), stoodLow = lowest(stood);
  // Where on its drawing: by color and place, the drawing laid on it at rest.
  const colorIn = ([c, r]) => start.colors[art[r][c]].toLowerCase(); const best = placed.get(source) ?? (() => {
    let best = null; const tints = on.map(q => [...q, colorIn(q).slice(0, 7)]);
    for (let a = -45; a <= 6; a++) for (let b = -45; b <= 12; b++) { let n = 0; for (const [c, r, tint] of tints) if (stood.get(`${c + a},${r + b}`) === tint) n++; if (!best || n > best.n) best = { n, a, b }; }
    placed.set(source, best); return best;
  })();
  const spots = taken.map(([c, r]) => [c - figLeft + stoodLeft - best.a, r - figLow + stoodLow - best.b]).filter(([c, r]) => (art[r]?.[c] ?? '.') !== '.');
  if (!spots.length) { real['not painted by its drawing'] = (real['not painted by its drawing'] ?? 0) + 1; continue; }
  real.cases++; let worst = [0, 0], shown = null, said = false;
  const rowsOf = new Set(spots.map(q => q[1])), ch = new Set(spots.map(([c, r]) => art[r][c]));
  for (const stroke of [spots, on.filter(([c, r]) => rowsOf.has(r) && ch.has(art[r][c]))]) {
    const next = frozen(foundAgain(paint(start, 'front', stroke, '#fe0102'), 'front', start)); if (next === start || !build(next, { name: 'P' }).design) continue;
    const ends = [fresh, first].map(m => m.openCarry(start, { build }).look(next)), over = ends.map(e => { if (!e.source) return 0; const p = picturesOf(e.source, got.book.id)[i], q = picturesOf(next, got.book.id)[i], moved = lowest(p) - lowest(q); return own.filter(s => { const [c, r] = xy(s); return p.get(`${c},${r + moved}`) === '#fe0102'; }).length; });
    if (over[0] > worst[0]) { shown = () => asText([rest(make(next), 'front'), pics(got.source, got.book.id, i), ...ends.map(e => picturesOf(e.source ?? next, got.book.id)[i])], ['companion now', 'hand had', 'now', 'first fix']); said = (ends[0].plays ?? []).some(p => p.left.some(l => l.i === i)); }
    worst = worst.map((v, j) => Math.max(v, over[j]));
  }
  const b = by[`${kind}, ${gone.length ? 'a row missing' : 'at rest'}`] ??= { cases: 0, 'over now': 0, 'over first': 0, who: new Map() }; b.cases++;
  if (worst[0]) { real['painted over now']++; real.pixels += worst[0]; b['over now']++; b.who.set(name, (b.who.get(name) ?? 0) + 1); if (!said) real['nothing said of it']++; examples.push([`${name}, picture ${i}, ${kind}: ${own.length} pixels ${[...hand].map(q => q.join(' ')).join('; ').slice(0, 160)}`, shown]); }
  if (worst[1]) { real['painted over with the first fix']++; b['over first']++; }
}
function pics(source, id, i) { return picturesOf(source, id)[i]; }
function its(source) { if (!figures.has(source)) figures.set(source, fresh.companion(source, build).figure('front')); return figures.get(source); }
console.log(`${people} companions (${FROM} to ${TO}), ${Math.round((performance.now() - t0) / 1000)} s`);
for (const [kind, k] of Object.entries(sum)) console.log(kind, JSON.stringify({ ...k, companions: k.companions.size }), [...k.companions].slice(0, 40).join(', '));
console.log(`with a real stroke (${some.length} of ${lists.length}):`, JSON.stringify(real));
for (const [k, b] of Object.entries(by)) console.log(`  ${k}: ${JSON.stringify({ ...b, who: undefined })} ${[...b.who].map(q => q.join(' ')).join(', ')}`);
for (const [title, show] of examples.slice(0, SHOW)) console.log(`\n${title}\n${show()}`);
