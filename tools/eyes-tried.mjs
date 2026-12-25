// Tries other rules for the eyes that maker/guess.js finds, and counts what each finds.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as now from '../maker/guess.js';
import { appIconCharacters } from '../maker/app-icon/index.js';
import { build } from '../maker/plans/free.js';
import { ICONS } from './eyes-tried-icons.mjs';
import { OLD_MOUTHS } from './eyes-tried-mouths.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { drawing } from './lib/drawn-sources.mjs';
import * as S from '../maker/source.js';
import { paintedCompanions, paintedFrom } from './lib/painted-companions.mjs';
import { testDesign } from './skin/test-design.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const { spotsOf } = now, read = file => JSON.parse(readFileSync(new URL(file, import.meta.url))), byColumn = (a, b) => a[0] - b[0];
const boxAround = all => [Math.min(...all.map(q => q[0])), Math.min(...all.map(q => q[1])), Math.max(...all.map(q => q[0])), Math.max(...all.map(q => q[1]))];
// Eyes that are letters of the drawing.
const lettered = (id, body) => { const letters = new Set(Object.keys(body.eyes?.closed ?? {})), art = body.art.map(r => r.replaceAll(' ', '.')); return { id, art, eyes: spotsOf(art.map(r => [...r].map(ch => (letters.has(ch) ? 'X' : '.')).join(''))).map(boxAround).sort(byColumn) }; };
const fromBody = (id, body) => (body.eyes?.style === 'none' ? lettered(id, body) : paintedFrom([[id, body]])[0]);

const small = paintedCompanions(), old = paintedFrom(Object.entries(read('eyes-tried-old.json')), OLD_MOUTHS);
const shapes = Object.entries(read('../maker/shapes.json')).filter(([, s]) => ['painted', 'auto'].includes(s.front.eyes.how)).map(([id, s]) => ({ id: `shape ${id}`, art: s.front.art, eyes: s.front.eyes.boxes }));
const drawings = readdirSync(new URL('maker', import.meta.url)).flatMap(file => { const j = read(`maker/${file}`), source = j.front ? j : j.source; if (source?.front) return ['front', 'side'].filter(view => source[view]?.art && ['painted', 'auto'].includes(source[view].eyes?.how) && source[view].eyes.boxes.length).map(view => ({ id: `${file} ${view}`, art: source[view].art, eyes: source[view].eyes.boxes })); return j.design?.body ? [fromBody(file, j.design.body)] : []; });
const skins = Object.keys(TEST_SKINS).map(key => fromBody(`skin ${key}`, testDesign(key).body));
const icons = Object.entries(ICONS).flatMap(([label, picture]) => (appIconCharacters(picture, { name: label, category: 'public.app-category.utilities' }).characters ?? []).flatMap((c, k) => { const { design } = build(c.source, { name: 'Made up' }); return design?.body.kind === 'art' ? [fromBody(`icon ${label} ${k + 1}`, design.body)] : []; }));
const letters = all => all.filter(([, body]) => body.kind === 'art' && body.eyes?.style === 'none' && body.eyes.closed).map(([id, body]) => lettered(id, body));
const lettersNow = letters(read('../companions/index.json').map(id => [id, read(`../companions/${id}/design.json`).body])), lettersOld = letters(Object.entries(read('eyes-tried-old.json')));
const sorted = [...small].sort((a, b) => (a.id < b.id ? -1 : 1)), A = sorted.filter((_, i) => i % 2 === 0), B = sorted.filter((_, i) => i % 2 === 1);
const others = [...shapes, ...drawings, ...skins, ...icons].filter(Boolean);
const FINAL = process.argv.includes('final');

const tapOf = eyes => [Math.floor((eyes[0][0] + eyes[0][2]) / 2), eyes[0][3]];
const judge = (g, art, eyes, at) => { const got = g.eyeAt(art, at), boxes = got ? [got.box, ...(got.twin ? [got.twin] : [])].sort(byColumn) : []; return { got, boxes, off: boxes.length === eyes.length ? Math.max(0, ...boxes.flatMap((b, i) => b.map((v, k) => Math.abs(v - eyes[i][k])))) : 99 }; };
function evaluate(g, cases, full) {
  const t = { of: 0, exact: 0, near: 0, wrong: [], sure: 0, sureRight: 0, every: [0, 0, 0], spots: 0, could: 0, besideSure: [], squares: 0, squaresCould: 0, squaresSure: 0 };
  for (const { id, art, eyes } of cases) {
    if (eyes.length) {
      const { got, off } = judge(g, art, eyes, tapOf(eyes));
      t.of++; if (off === 0) t.exact++; else if (off === 1) t.near++; else t.wrong.push(id + (got?.sure ? '!' : ''));
      if (got?.sure) { t.sure++; if (off <= 1) t.sureRight++; }
      if (full) for (const [a, b, c, d] of eyes) for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) if (art[y]?.[x] && art[y][x] !== '.') { const j = judge(g, art, eyes, [x, y]); t.every[1]++; if (j.off <= 1) t.every[0]++; else if (j.got?.sure) t.every[2]++; }
    }
    const blank = art.map((row, y) => [...row].map((ch, x) => (eyes.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d) ? '.' : ch)).join(''));
    for (const spot of spotsOf(blank)) (full ? spot : spot.slice(0, 1)).forEach((at, i) => {
      const could = g.couldBeEye(art, at), got = could ? g.eyeAt(art, at) : null;
      t.squares++; if (could) t.squaresCould++; if (got?.sure) t.squaresSure++;
      if (i) return;
      t.spots++; if (could) t.could++; if (got?.sure) t.besideSure.push(`${id} ${at}`);
    });
  }
  return t;
}
const line = (name, t, full) => `${name.padEnd(8)} of ${t.of}: ${t.exact} exact, ${t.near} near, ${t.wrong.length} wrong; sure ${t.sure}, right ${t.sureRight}; beside: ${t.spots} spots, could ${t.could}, sure ${t.besideSure.length}${full ? `; every eye square ${t.every[0]} of ${t.every[1]}, sure and wrong ${t.every[2]}; squares beside ${t.squares}, could ${t.squaresCould}, sure ${t.squaresSure}` : ''}`;
const plain = text => text.replaceAll('\u0101', '#').replaceAll('\u0102', 'o');

// ---------- as it is ----------
console.log('##### as it is');
const sets = { A, ...(FINAL && { B }), old, shapes, drawings, skins, icons, lettersNow, lettersOld };
for (const [name, cases] of Object.entries(sets)) console.log(line(name, evaluate(now, cases.filter(Boolean), true), true));

// ---------- drawings as somebody might paint them ----------
// Eyes of many kinds on bodies of any size, alike or mirrored, with what else is on a face and a body.
const KINDS = { dot: ['K'], 'two high': ['K', 'K'], 'two wide': ['KK'], '2x2': ['KK', 'KK'], '2x2 with a light': ['WK', 'KK'], '2x3': ['KK', 'KK', 'KK'], '2x3 with a light': ['WK', 'KK', 'KK'], '3x3': ['KKK', 'KKK', 'KKK'], '3x3 with a light': ['WKK', 'KKK', 'KKK'], 'plus': ['.K.', 'KKK', '.K.'],
  'white beside': ['WK'], 'white and corner': ['WW', 'WK'], 'white 2x3': ['WW', 'WK', 'WK'], 'pupil in the middle': ['WWW', 'WKW', 'WWW'], 'pupil at the edge': ['WWW', 'WKK', 'WKK'], 'round white': ['.WW.', 'WKKW', 'WKKW', '.WW.'], 'round, pupil low': ['.WW.', 'WWWW', 'WKKW', '.KK.'], 'round, pupil aside': ['.WW.', 'WWKK', 'WWKK', '.WW.'], 'round dark': ['.KK.', 'KKKK', 'KKKK', '.KK.'],
  'outlined': ['KKKK', 'KWIK', 'KIIK', 'KKKK'], 'outlined, round': ['.KK.', 'KWIK', 'KIIK', '.KK.'], 'iris': ['WIW', 'WKW', 'WIW'], 'iris and pupil': ['WII', 'WIK', 'WII'], 'lash': ['KKK', 'WIK', 'WIK'], 'lash over it': ['KKKK', '.WI.', '.II.'], 'two colors': ['II', 'KK'], 'three rows': ['KK', 'II', 'WW'], 'large white': ['WWWW', 'WWKK', 'WWKK', 'WWWW'] };
let seed = 7; const chance = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; }, whole = (a, b) => a + Math.floor(chance() * (b - a + 1));
const made = [], atEdge = [];
for (const [into, first] of [[made, 1], [atEdge, 0]]) for (const [kind, rows] of Object.entries(KINDS)) for (let n = 0; n < 60; n++) {
  const size = [9, 10, 12, 14, 16, 20, 26, 34][n % 8], w = size + whole(-1, 2), h = size + whole(-2, 3), ew = rows[0].length, eh = rows.length, cells = Array.from({ length: h + 4 }, () => Array(w + 4).fill('.'));
  if (2 * ew + 3 > w || eh + 4 > h) continue;
  const put = (c, r, ch) => { if (cells[r + 1]?.[c + 2] !== undefined) cells[r + 1][c + 2] = ch; }, round = n % 3, shade = chance() < 0.6, x0 = first ? whole(1, Math.floor((w - 2 * ew - 1) / 2)) : 0, r0 = whole(1, Math.max(1, Math.floor(h / 2) - eh)), both = [[x0, r0], [w - x0 - ew, r0]], mirrored = chance() < 0.5;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const corner = Math.min(c, w - 1 - c) + Math.min(r, h - 1 - r); if (corner >= round) put(c, r, shade && (c === w - 1 || r === h - 1) ? 'D' : 'B'); }
  if (chance() < 0.4) for (let c = 0; c < w; c++) for (let r = 0; r <= (c % 3 === 1 ? 1 : 0); r++) if (Math.min(c, w - 1 - c) + r >= round) put(c, r, 'H');                          // hair
  if (chance() < 0.4) for (let r = h - Math.ceil(h / 4) - 1; r < h - 1; r++) for (let c = Math.floor(w / 3); c < w - Math.floor(w / 3); c++) put(c, r, 'L');                                  // a belly
  if (chance() < 0.5) { const y = r0 + eh + (chance() < 0.5 ? 0 : 1); put(x0 - 1 + whole(0, 1), y, 'P'); put(w - x0 + 0 - whole(0, 1), y, 'P'); }                                          // cheeks
  if (chance() < 0.7) { const y = r0 + eh + 1, wide = (w % 2) + 2 * whole(1, 1), c = (w - wide) / 2; for (let k = 0; k < wide; k++) put(c + k, y, chance() < 0.0 ? 'M' : n % 2 ? 'K' : 'M'); }       // a mouth
  if (chance() < 0.5) for (const c of [1, w - 3]) for (const r of [h, h + 1]) for (const k of [0, 1]) put(c + k, r, 'F');                                                                         // feet
  both.forEach(([c, r], i) => rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') put(c + (i && mirrored ? ew - 1 - x : x), r + y, ch); })));
  into.push({ id: `${kind} ${n}`, kind, large: size > 16, art: cells.map(row => row.join('')), eyes: both.map(([c, r]) => [c + 2, r + 1, c + 1 + ew, r + eh]) });
}
// Of every colored square of both eyes: how many give both of them, each within one square, and exactly.
function drawn(g, made) {
  const all = { small: [0, 0, 0, 0], large: [0, 0, 0, 0] }, kinds = {};
  for (const { kind, large, art, eyes } of made) for (const [a, b, c, d] of eyes) for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) {
    const { got, off } = judge(g, art, eyes, [x, y]), inside = KINDS[kind][y - b]?.[x - a]; if (inside === undefined || !SOLIDS.has(art[y][x])) continue;
    for (const t of [all[large ? 'large' : 'small'], kinds[kind] ??= [0, 0, 0, 0]]) { t[0]++; if (off === 0) t[1]++; if (off <= 1) t[2]++; else if (got?.sure) t[3]++; }
  }
  return { all, kinds };
}
// The same with one eye: the other painted over. How many of its squares find it, and how many could be one.
function oneEyed(g) {
  const all = { small: [0, 0, 0], large: [0, 0, 0] };
  for (const { kind, large, art, eyes: [[a, b, c, d], [a2, b2, c2, d2]] } of made) {
    const one = art.map((row, y) => [...row].map((ch, x) => (y >= b2 && y <= d2 && x >= a2 && x <= c2 ? 'B' : ch)).join(''));
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) { if (KINDS[kind][y - b]?.[x - a] === undefined || !SOLIDS.has(one[y][x])) continue; const t = all[large ? 'large' : 'small']; t[0]++; if (g.couldBeEye(one, [x, y])) t[1]++; if (judge(g, one, [[a, b, c, d]], [x, y]).off <= 1) t[2]++; }
  }
  return all;
}
const SOLIDS = new Set('KWI'), share = ([n, exact, near, bad]) => `${n}: ${(100 * exact / n).toFixed(0)} % exact, ${(100 * near / n).toFixed(0)} % within one, ${(100 * bad / n).toFixed(1)} % sure and wrong`;
const BESIDE = made.filter((_, i) => i % 5 === 0);

const text = readFileSync(new URL('../maker/guess-new.js', import.meta.url), 'utf8');
async function variant(n, changes) { let own = text; for (const [a, b] of changes) { if (!own.includes(a)) throw new Error(a); own = own.replaceAll(a, b); } const file = new URL(`../maker/guess-new-${n}.js`, import.meta.url); writeFileSync(file, own); return import(file.href); }
const spot = (n, grows) => [['const SPOT = 12;', `const SPOT = ${n};`], ...(grows ? [['small }, from)', 'small }, from, most = SPOT)'], ['2 * SPOT', '2 * most'], ['spot.size > SPOT', 'spot.size > most'], ['canBe(drawing, next)', `canBe(drawing, next, ${grows})`]] : [])];
const again = ["SPOT) return false;\n  }\n  return true;", "SPOT) return false;\n  }\n  return count.get(ch) > spot.size;"], bare = ['if (!SOLID(squares[next]) || spot.size', 'if (spot.size'];
const few = v => ['SMALL = 0.06', `SMALL = ${v}`], edgeOver = v => [['return { W: art', 'return { all, W: art'], ['canBe({ W, squares', 'canBe({ all, W, squares'], ['if (!SOLID(squares[next]) ||', `if ((!SOLID(squares[next]) && count.get(ch) >= ${v} * all) ||`]];
const tries = { now: null, 'few 6 %': [], 'few 7 %': [few(0.07)], 'few 8 %': [few(0.08)], 'few 6 %, edge from 8 %': edgeOver(0.08), 'few 5 %, edge from 8 %': [few(0.05), ...edgeOver(0.08)], 'few 4 %, edge from 8 %': [few(0.04), ...edgeOver(0.08)], 'few 5 %, edge from 7 %': [few(0.05), ...edgeOver(0.07)], 'few 3 %, edge from 8 %': [few(0.03), ...edgeOver(0.08)] };
const before = {}, MADE = made.filter((_, i) => i % 2 === 0), DETAILS = [];
let n = 0;
for (const [name, changes] of Object.entries(tries)) {
  console.log(`##### ${name}`); const g = changes ? await variant(n++, changes) : now;
  for (const [s, cases] of Object.entries({ A, ...(FINAL && { B }), old, shapes, drawings, skins, icons, letters: lettersNow, 'letters, old sizes': lettersOld, made: MADE })) {
    const t = evaluate(g, cases, true); before[s] ??= t; console.log(line(s, t, true));
    const bare = list => list.map(x => x.replace('!', '')), more = bare(t.wrong).filter(x => !bare(before[s].wrong).includes(x)), besides = t.besideSure.filter(x => !before[s].besideSure.includes(x));
    if (s !== 'made') console.log(`    wrong: ${t.wrong.join(' ')}; new wrong: ${more.join(', ')}; new beside: ${besides.length} ${besides.slice(0, 6).join(', ')}; gone beside: ${before[s].besideSure.filter(x => !t.besideSure.includes(x)).length}`);
  }
  { const { small, large } = drawn(g, atEdge).all; console.log(`painted at the edge, up to 16 wide ${share(small)}; larger ${share(large)}`); }
  const { all, kinds } = drawn(g, made); console.log(`painted, up to 16 wide ${share(all.small)}`); { const { small, large } = oneEyed(g); console.log(`one eye, up to 16 wide ${small[0]}: could ${small[1]}, within one ${small[2]}; larger ${large[0]}: could ${large[1]}, within one ${large[2]}`); }
  console.log(`painted, larger ${share(all.large)}`); if (DETAILS.includes(name)) console.log(Object.entries(kinds).map(([k, t]) => `    ${k} ${share(t)}`).join('\n'));
}
console.log('##### what stays wrong');
{ const g = await variant('w', []); for (const { id, art, eyes } of [...A, ...(FINAL ? B : []), ...icons, ...drawings]) { if (!eyes.length) continue; const { boxes, off, got } = judge(g, art, eyes, tapOf(eyes)); if (off <= 1) continue; const [, r0, , r1] = eyes[0]; console.log(`${id}: ${JSON.stringify(boxes)}${got?.sure ? ' sure' : ''}, not ${JSON.stringify(eyes)}`); console.log(art.slice(Math.max(0, r0 - 4), r1 + 4).map(row => `      ${plain(row)}`).join('\n')); } }
// ---------- the time ----------
const fresh = await import('../maker/guess-new.js'), random = randomFrom(seedOf('noise')), noise = Array.from({ length: 48 }, () => Array.from({ length: 48 }, () => S.PAINT_LETTERS[Math.floor(random() * 64)]).join(''));
const noisy = drawing(noise, { colors: Object.fromEntries([...S.PAINT_LETTERS].map((ch, i) => [ch, `#${(i * 4).toString(16).padStart(2, '0')}8040`])), eyes: { how: 'auto', boxes: Array.from({ length: 8 }, () => [0, 0, 47, 47]) } });
const big = Array.from({ length: 48 }, (_, r) => Array.from({ length: 48 }, (_, c) => { const x = c < 24 ? c : 47 - c; return r >= 14 && r < 22 && x >= 10 && x < 17 ? (r < 17 && x < 13 ? 'W' : 'K') : r === 0 || r === 47 || x === 0 ? 'D' : r > 34 && x > 12 ? 'L' : r === 26 && x > 18 ? 'K' : 'B'; }).join(''));
const plainOne = drawing(big, { eyes: { how: 'auto', boxes: [[10, 14, 16, 21], [31, 14, 37, 21]] } });
const jobs = {
  'noise, found again': (g, i) => { const next = S.paint(noisy, 'front', [[i % 48, i % 48]], i % 2 ? '#008040' : '#048040'); return () => g.foundAgain(next, 'front', noisy); },
  'large eyes, found again': (g, i) => { const next = S.paint(plainOne, 'front', [[12, 15 + (i % 4)]], '#ffffff'); return () => g.foundAgain(next, 'front', plainOne); },
  'large eyes, a click': g => () => g.eyeAt(big, [14, 20]), 'could be one': g => () => g.couldBeEye(big, [14, 20]), 'could be one, the body': g => () => g.couldBeEye(big, [22, 30]), 'could have some': g => () => g.couldHaveEyes(big), 'noise, a click': (g, i) => () => g.eyeAt(noise, [i % 48, (i * 7) % 48]),
};
const groups = {}; for (const { id, art, eyes } of [...A, ...(FINAL ? B : []), ...icons, ...drawings]) { if (!eyes.length || judge(now, art, eyes, tapOf(eyes)).off <= 1) continue; const at = tapOf(eyes), one = now.eyeAt(art, at), why = !now.couldBeEye(art, at) ? 'its color covers too much' : one.sure ? 'more than the eye, on both sides' : 'no second one, or several'; (groups[why] ??= []).push(id); }
console.log('##### why, of the wrong ones as it is'); for (const [why, ids] of Object.entries(groups)) console.log(`${why}: ${ids.length} (${ids.join(', ')})`);
console.log('##### the time, 48 x 48, taking turns');
for (const [name, job] of Object.entries(jobs)) { const times = [[], []]; for (let i = 0; i < 400; i++) for (const k of i % 2 ? [0, 1] : [1, 0]) { const run = job([now, fresh][k], i), start = performance.now(); run(); times[k].push(performance.now() - start); } const [a, b] = times.map(list => list.slice(100).sort((x, y) => x - y)[150]); console.log(`${name}: ${a.toFixed(4)} ms before, ${b.toFixed(4)} ms after, ${((b / a - 1) * 100).toFixed(1)} %`); }
