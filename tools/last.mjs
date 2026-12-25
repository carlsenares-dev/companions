// node tools/last.mjs <part> <most seconds>
//   untouched   pictures nobody touched, after a first stroke and a yes: where hasFeet says "somebody colored this" and without it nobody did, and what a second stroke then does
//   shoes       shoes somebody colored like the trousers in a picture, then a stroke on the trousers: which are painted over, now, without hasFeet, with the first fix alone
//   flat        the same for figures whose shoes belong to the body
import './lib/pretend-runtime.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const text = readFileSync('maker/carry-plays.js', 'utf8'), swap = (from, to) => { if (!text.includes(from)) throw new Error(`not there: ${from}`); return text.replace(from, to); }, inside = '\nexport { companion, pictureOf, colorsNow, coloredIn };\n';
writeFileSync('maker/carry-plays-xnow.js', text + inside);
writeFileSync('maker/carry-plays-xfree.js', swap('of.size === shows.size && hasFeet &&', 'of.size === shows.size &&') + inside);
writeFileSync('maker/carry-plays-xfirst.js', swap('if (ways.some(isAsBegun)) return new Set();', '') + inside);
const { createPlayWork } = await import('../maker/editor/play-work.js'), { foundAgain } = await import('../maker/guess.js'), { build } = await import('../maker/plans/free.js');
const { cleanSource, keepPlay, paint, playToOpen, viewOf } = await import('../maker/source.js'), { drawing, marked } = await import('./lib/drawn-sources.mjs'), { playId } = await import('./lib/made-plays.mjs');
const { everybody, strokesOn, STROKE } = await import('./lib/strokes.mjs'), { PEOPLE, person } = await import('./lib/carry-outside.mjs');
const mods = Object.fromEntries(await Promise.all(['now', 'free', 'first'].map(async v => [v, await import(`../maker/carry-plays-x${v}.js`)])));
const [part, most = 55] = process.argv.slice(2), t0 = performance.now(), isLate = () => performance.now() - t0 > most * 1000;
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const RED = STROKE, THEN = '#8010f0', SHOE = '#33272b', WIDE = 1024, MIDDLE = 512, colOf = n => n % WIDE - MIDDLE, rowOf = n => Math.floor(n / WIDE) - MIDDLE, low = color => color?.slice(0, 7).toLowerCase();
const carried = (v, before, after) => mods[v].openCarry(before, { build }).look(after);
function begun(source, way, view) {
  const { design } = build(source, { name: 'P' });
  if (!design) return null;
  const work = createPlayWork({ ...playToOpen(source, design), id: playId(1), as: way === 'step' ? 'walk' : 'idle', name: 'one' });
  work.look(view);
  if (!work.ways().some(({ id }) => id === way)) return null;
  work.begin(way);
  const { out } = work.result();
  return out ? frozen(keepPlay(source, out).source) : null;
}
const laid = (v, source, view) => { const its = mods[v].companion(source, build), shown = mods[v].colorsNow(its, its), play = source.plays[0]; return { figure: its.figure(view), all: play.pictures.map(({ art }) => mods[v].pictureOf(its, play, art, shown).its) }; };
const touched = (source, i, squares) => frozen(cleanSource({ ...source, plays: source.plays.map(play => ({ ...play, pictures: play.pictures.map((one, k) => (k !== i ? one : { ...one, art: one.art.map((row, r) => [...row].map((ch, c) => squares.get(`${c},${r}`) ?? ch).join('')) })) })) }));
const tryIt = make => { try { return make(); } catch { return null; } };
// Spread over all of them, so a run that ends early has seen some of each kind.
const everyone = [...PEOPLE.map(p => [`person ${JSON.stringify(p).slice(0, 60)}`, () => person(p)]), ...everybody()], spread = everyone.map((one, i) => [(i * 37) % everyone.length, one]).sort((a, b) => a[0] - b[0]).map(([, one]) => one);
const WAYS = [['breathe', 'front'], ['step', 'side'], ['hop', 'front'], ['breathe', 'side'], ['wave', 'front']], sum = {}, add = (name, n = 1) => { sum[name] = (sum[name] ?? 0) + n; }, shown = [];
let seen = 0;

if (part === 'untouched') for (const [name, get] of spread) {
  if (isLate()) break;
  const plain = tryIt(get), source = plain && frozen(plain);
  if (source?.kind !== 'legs' || !build(source, { name: 'P' }).design) continue;
  seen++;
  for (const [way, view] of WAYS) {
    const start = tryIt(() => begun(source, way, view));
    if (!start || isLate()) continue;
    const { figure, all } = laid('now', start, view);
    if (!figure?.parts.legs.length) break;
    add(`${way} ${view}: animations`);
    // (Before any stroke nothing is anybody's, whatever hasFeet says.)
    for (const one of all) if (one?.theirs.size) { add(`${way} ${view}: "theirs" with no stroke at all`); shown.push(`${name}, ${way} ${view}: theirs without a stroke`); }
    for (const [stroke, one] of Object.entries(strokesOn(start, 'front'))) {
      if (isLate()) break;
      const next = frozen(one), yes = tryIt(() => frozen(carried('now', start, next).source ?? next));
      if (!yes?.plays?.length || !build(yes, { name: 'P' }).design) continue;
      const a = laid('now', yes, view), b = a.all.some(its => its?.theirs.size) ? laid('free', yes, view) : a;
      if (b !== a) add(`${way} ${view}: animations with something "theirs" after a stroke`);
      a.all.forEach((its, i) => {
        if (!its) return;
        add(`${way} ${view}: pictures after a stroke`);
        const extra = [...its.theirs].filter(n => !b.all[i].theirs.has(n));
        if (!extra.length) return;
        add(`${way} ${view}: only hasFeet says somebody colored it`);
        // A second stroke on the companion's own squares those are.
        const { art } = yes.front, on = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]]))), rows = new Set(extra.flatMap(n => its.ways.flatMap(({ of }) => (of.has(n) ? [rowOf(of.get(n))] : [])))), lowest = Math.max(...on.map(q => q[1]));
        const spots = on.filter(([, r]) => rows.has(r - lowest)), then = spots.length ? tryIt(() => frozen(foundAgain(paint(yes, 'front', spots, THEN), 'front', yes))) : null;
        const count = v => { const got = tryIt(() => carried(v, yes, then)), p = got?.source; return { got: p ? p.plays[0].pictures[i].art.join('').split('').filter(ch => low(p.colors[ch]) === THEN).length : 0, left: got?.plays?.[0]?.left?.filter(l => l.i === i).map(l => `${l.why} ${l.squares}`).join() ?? '' }; };
        const [now, free] = then ? ['now', 'free'].map(count) : [{}, {}];
        if (now.got !== free.got) add(`${way} ${view}: and a second stroke goes in differently`);
        shown.push(`${name}, ${way} ${view}, picture ${i}, after "${stroke}": ${extra.length} squares; second stroke now ${JSON.stringify(now)}, without hasFeet ${JSON.stringify(free)}`);
      });
    }
  }
}

if (part === 'shoes') for (const [name, get] of inTurns(own(), spread)) {
  if (isLate()) break;
  const plain = tryIt(get);
  if (!plain?.front) continue;
  const boxes = (['painted', 'auto'].includes(plain.front.legs.how) && plain.front.legs.boxes) || [], { art } = plain.front, isOn = ([c, r]) => (art[r]?.[c] ?? '.') !== '.';
  const squaresOf = ([c0, r0, c1, r1]) => { const all = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (isOn([c, r])) all.push([c, r]); return all; };
  const legs = boxes.map(squaresOf).filter(all => all.length).map(all => { const foot = Math.max(...all.map(q => q[1])); return { feet: all.filter(q => q[1] === foot), over: all.filter(q => q[1] < foot), foot }; });
  if (!legs.length || legs.some(({ over }) => !over.length)) continue;
  const source = tryIt(() => frozen(foundAgain(paint(plain, 'front', legs.flatMap(({ feet }) => feet), SHOE), 'front', plain)));
  if (!source || !build(source, { name: 'P' }).design) continue;
  seen++;
  for (const [way, view] of WAYS.slice(0, 3)) {
    const start = isLate() ? null : tryIt(() => begun(source, way, view));
    if (!start) continue;
    const { figure, all } = laid('now', start, view);
    if (!figure?.parts.legs.length) continue;
    all.forEach((its, i) => {
      if (!its || isLate() || start.plays[0].pictures.findIndex(({ art }) => art.join() === start.plays[0].pictures[i].art.join()) !== i) return;
      const pic = start.plays[0].pictures[i].art, cells = n => [colOf(n) - its.left, rowOf(n) - its.top], shoes = new Map();
      for (const [n, m] of its.ways[0].of) if (its.shows.get(n) === SHOE) { const { which } = figure.squares.get(m); shoes.set(which, [...(shoes.get(which) ?? []), n]); }
      const letterOf = color => Object.keys(start.colors).find(ch => low(start.colors[ch]) === color), overOf = n => { for (const m = its.ways[0].of.get(n), up = [1, 2, 3]; up.length;) { const color = figure.squares.get(m - WIDE * up.shift())?.color; if (color && color !== SHOE) return color; } return null; };
      const tries = [...[...shoes].map(([which, all]) => [`shoe ${which}`, all]), ...(shoes.size > 1 ? [['every shoe', [...shoes.values()].flat()]] : [])];
      for (const [about, those] of tries) {
        const hand = new Map(those.flatMap(n => { const color = overOf(n), ch = color && letterOf(color); return ch ? [[cells(n).join(), ch]] : []; }));
        if (hand.size !== those.length || isLate()) continue;
        const before = tryIt(() => touched(start, i, hand));
        if (!before) continue;
        const strokes = { 'every leg': legs.flatMap(({ over }) => over), 'the lowest row over every shoe': legs.flatMap(({ over, foot }) => over.filter(q => q[1] === foot - 1)) };
        for (const [stroke, squares] of Object.entries(strokes)) {
          const after = squares.length ? tryIt(() => frozen(foundAgain(paint(before, 'front', squares, RED), 'front', before))) : null;
          if (!after) continue;
          add(`${way}: cases`);
          const over = Object.keys(mods).map((v, k) => { const got = k && !name.startsWith('mine') ? null : tryIt(() => carried(v, before, after)); if (!got?.source) return [0, '']; const p = got.source, rows = p.plays[0].pictures[i].art, dr = rows.length - pic.length; return [[...hand.keys()].filter(at => { const [c, r] = at.split(',').map(Number); return low(p.colors[rows[r + dr]?.[c]]) === RED; }).length, got.plays[0].left.filter(l => l.i === i).map(l => `${l.why} ${l.squares}`).join()]; });
          Object.keys(mods).forEach((v, k) => { if (over[k][0]) add(`${way}: painted over, ${v}`); });
          if (over[0][0]) shown.push(`${name}, ${way} ${view}, picture ${i}, ${about} (${hand.size} of ${its.shows.size} squares), stroke on ${stroke}: ${over[0][0]} painted over, left "${over[0][1]}"; without hasFeet ${over[1][0]}, first fix ${over[2][0]}\n    ${pic.join('/')}`);
        }
      }
    });
  }
}
// Legs of every length, one, two and three, one shorter, and with a body that comes down in front of them.
function inTurns(a, b) { return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter(Boolean); }
function own() {
  const colors = { B: '#3db4f5', K: '#1b2a40', G: '#4caf50', T: '#3d5a80' }, eyes = marked([2, 2, 2, 2], [7, 2, 7, 2]), body = ['..BBBBBB..', '.BBBBBBBB.', '.BKBBBBKB.', '.BBBBBBBB.', '.GGGGGGGG.', '.BBBBBBBB.', '.GGGGGGGG.'], one = (rows, legs) => () => drawing([...body, ...rows], { kind: 'legs', colors, eyes, legs: marked(...legs) }), out = [];
  for (const n of [4, 2, 3]) {
    const its = row => Array(n).fill(row);
    out.push([`mine, two legs of ${n}`, one(its('..TT..TT..'), [[2, 7, 3, 6 + n], [6, 7, 7, 6 + n]])], [`mine, one leg of ${n}`, one(its('...TTTT...'), [[3, 7, 6, 6 + n]])], [`mine, three legs of ${n}`, one(its('.TT.TT.TT.'), [[1, 7, 2, 6 + n], [4, 7, 5, 6 + n], [7, 7, 8, 6 + n]])], [`mine, thin legs of ${n}`, one(its('..T....T..'), [[2, 7, 2, 6 + n], [7, 7, 7, 6 + n]])]);
    if (n > 2) out.push([`mine, one of ${n} and one of ${n - 1}`, one([...Array(n - 1).fill('..TT..TT..'), '..TT......'], [[2, 7, 3, 6 + n], [6, 7, 7, 5 + n]])]);
  }
  return out;
}

if (part === 'flat') {
  const colors = { B: '#3db4f5', K: '#1b2a40', G: '#4caf50', T: '#3d5a80', O: SHOE }, eyes = marked([2, 2, 2, 2], [7, 2, 7, 2]);
  for (const [about, rows] of Object.entries({ 'trousers of one row': ['.GGGGGGGG.', '..TTTTTT..'], 'of two': ['.GGGGGGGG.', '..TT..TT..', '..TT..TT..'], 'of three': ['.GGGGGGGG.', '..TT..TT..', '..TT..TT..', '..TT..TT..'] })) {
    const source = frozen(drawing(['..BBBBBB..', '.BBBBBBBB.', '.BKBBBBKB.', '.BBBBBBBB.', ...rows, '..OO..OO..'], { colors, eyes })), start = begun(source, 'breathe', 'front');
    seen++;
    for (const [which, cols] of Object.entries({ 'left shoe': [2, 3], 'both shoes': [2, 3, 6, 7] })) {
      const pic = start.plays[0].pictures[1].art, left = pic.at(-1).indexOf('O') - 2, before = touched(start, 1, new Map(cols.map(c => [`${c + left},${pic.length - 1}`, 'T']))), r = source.front.art.length - 2, after = frozen(foundAgain(paint(before, 'front', [2, 3, 6, 7].map(c => [c, r]), RED), 'front', before));
      const over = Object.keys(mods).map(v => { const got = carried(v, before, after); return `${v} ${got.source ? cols.filter(c => low(got.source.colors[got.source.plays[0].pictures[1].art.at(-1)[c + left]]) === RED).length : 0}`; });
      shown.push(`flat, ${about}, ${which} colored like them, then a stroke on their lowest row: painted over: ${over.join(', ')}\n    ${before.plays[0].pictures[1].art.join('/')}`);
    }
  }
}
console.log(`${part}: ${seen} companions of ${everyone.length}${isLate() ? ' (out of time)' : ''}, ${Math.round((performance.now() - t0) / 1000)} s`);
for (const [name, n] of Object.entries(sum)) console.log(`  ${name}: ${n}`);
console.log(`${shown.length} to see`);
for (const line of shown.slice(0, 40)) console.log(line);
