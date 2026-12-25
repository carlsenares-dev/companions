// Nothing by hand. For every companion: one pixel in each row of its front in turn, press, then wider or a tail or a second pixel, press. Where does the
// fix give another picture than there was before it, and which of the two is a beginning's? node tools/rv-rows.mjs <from> <to> [show]
import { asText, begun, frozen, lowest, make, person, PEOPLE, picturesOf, rest } from './lib/carry-outside.mjs';
import { readyPictures } from '../engine/beginnings.js';
import { withoutPlays } from '../engine/lay-plays.js';
import { openCarry as openNew } from '../maker/carry-plays.js';
import { openCarry as openOld } from '../maker/carry-plays-old.js';
import { openCarry as openProto } from '../maker/carry-plays-proto.js';
import { build } from '../maker/plans/free.js';
import { foundAgain } from '../maker/guess.js';
import { paint } from '../maker/source.js';
import { everybody, strokesOn } from './lib/strokes.mjs';
const [FROM, TO, SHOW = 0] = process.argv.slice(2).map(Number), MODE = process.argv[5] ?? 'pixel', who = [...PEOPLE.map(p => [p, () => person(p)]), ...everybody()].slice(FROM, TO).filter(([n]) => !process.env.NAMES || new RegExp(process.env.NAMES).test(n)), began = performance.now();
const onOf = art => art.flatMap((row, r) => [...row].flatMap((x, c) => (x === '.' ? [] : [[c, r]])));
function off(source, view, picture) {
  const design = withoutPlays(make(source)), low = lowest(rest(design, view)); let best = Infinity, which;
  for (const one of readyPictures(design, view, { colors: source.colors })) for (const sq of [one.squares, ...one.others()]) { const m = new Map([...sq.values()].map(q => [`${q.c},${q.r - low}`, one.colors[q.ch]])); let n = 0; for (const [k, v] of m) if (picture.get(k) !== v) n++; for (const k of picture.keys()) if (!m.has(k)) n++; if (n < best) { best = n; which = m; } }
  return { n: best, which };
}
const seconds = { wider: s => strokesOn(s, 'front').wider, tail: s => strokesOn(s, 'front').tail, 'the pixel in another color': (s, at) => { const { art } = s.front, ch = Object.keys(s.colors).find(c => s.colors[c] === '#10d010'), its = onOf(art).filter(([c, r]) => art[r][c] === ch); return its.length ? foundAgain(paint(s, 'front', its, '#8010f0'), 'front', s) : null; } };
const t = {}, per = {}, shows = [], list = []; let people = 0;
for (const [name, get] of who) {
  const plain = get(); if (!plain || !build(plain, { name: 'P' }).design) continue;
  let start = frozen(plain); const books = [];
  for (const [n, way] of ['breathe', 'hop'].entries()) { const got = begun(start, { way, as: 'idle', view: 'front', n: n + 1 }); if (got) { start = frozen(got.source); books.push(got.book); } }
  if (!books.length) continue; people++;
  const on = onOf(start.front.art), carries = [openOld, openNew, openProto].map(open => open(start, { build }));
  for (const r of [...new Set(on.map(q => q[1]))]) {
    const row = on.filter(q => q[1] === r), at = row[Math.floor(row.length / 2)], one = frozen(foundAgain(paint(start, 'front', MODE === 'stripe' ? row : [at], '#10d010'), 'front', start));
    if (one === start || !build(one, { name: 'P' }).design) continue;
    const firsts = carries.map(c => { const a = c.look(one); return a.source ? frozen(a.source) : one; }), opened = [openOld, openNew, openProto].map((open, i) => open(firsts[i], { build }));
    for (const [what, f] of Object.entries(seconds)) {
      let ends; try { ends = opened.map((c, i) => { const next = f(firsts[i], at); if (!next || next === firsts[i] || !build(next, { name: 'P' }).design) return null; const a = c.look(frozen(next)); return { s: a.source ?? next, a }; }); } catch (e) { continue; } if (!ends[0] || !ends[1]) continue;
      const k = t[what] ??= { tried: 0, other: 0, worse: 0, better: 0, 'squares worse': 0, 'and nothing said': 0, 'new: gaps': 0, 'proto: other': 0, 'proto: worse': 0 }; k.tried++; let isOther = false, worse = 0, better = 0;
      { const [O, , P] = ends, d = books.map(({ id }) => { const [x, y] = [O, P].map(e => picturesOf(e.s, id)); return x.map((p, i) => [...new Set([...p.keys(), ...y[i].keys()])].some(q => p.get(q) !== y[i].get(q)) ? off(P.s, 'front', y[i]).n - off(O.s, 'front', p).n : null); }).flat().filter(v => v !== null); if (d.length) k['proto: other']++; if (d.some(v => v > 0)) k['proto: worse']++; }
      for (const { id, way } of books) { const [O, N] = ends.map(e => picturesOf(e.s, id)); O.forEach((p, i) => { if ([...new Set([...p.keys(), ...N[i].keys()])].every(q => p.get(q) === N[i].get(q))) return; isOther = true; const [x, y] = [off(ends[0].s, 'front', p), off(ends[1].s, 'front', N[i])];
        const gapsOf = m => [...m.keys()].flatMap(q => { const [c, r2] = q.split(',').map(Number); return !m.has(`${c + 1},${r2}`) && m.has(`${c + 2},${r2}`) ? [`${c + 1},${r2}`] : []; }), had = new Set(gapsOf(p)), gaps = gapsOf(N[i]).filter(g => !had.has(g)).length; if (gaps) k['new: gaps']++;
        const diff = [...new Set([...p.keys(), ...N[i].keys()])].filter(q => p.get(q) !== N[i].get(q)); list.push(`${name} | ${MODE} in row ${r} | ${what} | ${way} ${i} | off ${x.n} -> ${y.n} | ${diff.length} squares differ, ${diff.filter(q => !N[i].has(q)).length} empty now, gaps +${gaps}`); if (y.n > x.n) { worse += y.n - x.n; shows.push(() => `\n${name}, a pixel at ${at}, ${what}, ${way} picture ${i}: ${x.n} squares off a beginning before the fix, ${y.n} with it; left ${JSON.stringify(ends[1].a.plays?.find(q => q.id === id)?.left)}\n` + asText([rest(make(ends[1].s), 'front'), y.which, p, N[i]], ['companion', 'a beginning', 'before the fix', 'with it'])); } else if (y.n < x.n) better += x.n - y.n; }); }
      if (isOther) k.other++; if (worse) { k.worse++; k['squares worse'] += worse; const its = per[name] ??= { worse: 0, tried: 0 }; its.worse++; if (!(ends[1].a.plays ?? []).some(p => p.left.some(l => ['unsure', 'colors', 'size'].includes(l.why)))) k['and nothing said']++; } if (better) k.better++;
    }
  }
}
console.log(`${people} companions (${FROM} to ${TO}), ${Math.round((performance.now() - began) / 1000)} s`); console.table(t); if (!process.env.QUIET) console.log(list.join('\n')); console.log('worse, of which companions:', Object.entries(per).map(([n, p]) => `${n} ${p.worse}`).join(', '));
for (const show of shows.slice(0, SHOW)) console.log(show());
