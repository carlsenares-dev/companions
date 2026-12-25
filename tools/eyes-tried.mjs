// Tries other rules for the eyes that maker/guess.js finds, and counts what each finds.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as now from '../maker/guess.js';
import { appIconCharacters } from '../maker/app-icon/index.js';
import { build } from '../maker/plans/free.js';
import { ICONS } from './eyes-tried-icons.mjs';
import { OLD_MOUTHS } from './eyes-tried-mouths.mjs';
import { make } from './eyes-tried-rules.mjs';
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
{ const same = make(); let differ = 0; for (const { art } of [...A, ...old, ...others]) for (let y = 0; y < art.length; y++) for (let x = 0; x < art[0].length; x++) { const a = same.eyeAt(art, [x, y]) ?? {}, b = now.eyeAt(art, [x, y]) ?? {}; if (JSON.stringify([a.box, a.twin, a.sure]) !== JSON.stringify([b.box, b.twin, b.sure])) differ++; } console.log('the copy differs at', differ); }

// ---------- the wrong ones, step by step ----------
for (const [name, p] of Object.entries({ now: {}, 'floor 12': { FLOOR: 12 }, 'floor 12 full': { FLOOR: 12, FUL: 1 } })) for (const [set, cases] of Object.entries({ A, old, others })) {
  const g = make(p); console.log(`##### ${name}, ${set}: wrong`);
  for (const { id, art, eyes } of cases) {
    if (!eyes.length) continue;
    const at = tapOf(eyes), { got, boxes, off } = judge(g, art, eyes, at); if (off <= 1) continue;
    const all = [...art.join('')].filter(x => x !== '.'), n = all.filter(x => x === art[at[1]][at[0]]).length, [c0, r0, c1, r1] = eyes[0];
    console.log(`${id}: ${eyes.length} of ${c1 - c0 + 1}x${r1 - r0 + 1} at ${eyes[0]}, color ${n} of ${all.length} (${(100 * n / all.length).toFixed(1)} %), got ${JSON.stringify(boxes)}${got?.sure ? ' sure' : ''}`);
    if (got?.steps?.length) console.log(plain(`    ${got.steps.map(s => `${s.colors} ${s.box} n${s.size} twins ${s.twins}`).join(' | ')}`));
    if (name === 'floor 12' || set === 'others') console.log(art.slice(Math.max(0, r0 - 4), r1 + 4).map(row => `      ${plain(row)}`).join('\n'));
  }
}

// ---------- mouths ----------
console.log('##### mouths');
const text = readFileSync(new URL('../maker/guess.js', import.meta.url), 'utf8'), floors = {};
for (const f of [0, 10, 12, 14, 16]) { const file = new URL(`../maker/guess-${f}.js`, import.meta.url); writeFileSync(file, text.replace('n < SMALL * all', `n < Math.max(SMALL * all, ${f} + 1)`)); floors[f] = await import(file.href); }
for (const [f, { mouthIn }] of Object.entries(floors)) for (const [set, cases] of Object.entries({ A, old })) {
  const t = { right: 0, wrong: [], none: 0, extra: [] };
  for (const { id, art, eyes, mouth } of cases) { if (eyes.length !== 2) continue; const got = mouthIn(art, eyes); if (!mouth) { if (got) t.extra.push(id); } else if (!got) t.none++; else if (got.join() === mouth.join()) t.right++; else t.wrong.push(id); }
  console.log(f, set, JSON.stringify(t));
}

// ---------- others to try ----------
const tries = { now: {} };
for (const FLOOR of [8, 10, 11, 12, 13, 14, 16, 18, 20]) tries[`floor ${FLOOR}`] = { FLOOR };
Object.assign(tries, {
  'floor 12, at most 12 %': { FLOOR: 12, CAP: 0.12 }, 'floor 12, at most 15 %': { FLOOR: 12, CAP: 0.15 }, 'small .1': { SMALL: 0.1 }, 'small .12': { SMALL: 0.12 },
  'floor 12 start only': { FLOOR: 12, GROWS: 'old' }, 'floor 16 start only': { FLOOR: 16, GROWS: 'old' },
  'like': { LIKE: 1 }, 'like in shape': { LIKE: 2 }, 'floor 12 like': { FLOOR: 12, LIKE: 1 }, 'floor 12 like in shape': { FLOOR: 12, LIKE: 2 }, 'floor 16 like': { FLOOR: 16, LIKE: 1 },
  'own .5': { OWN: 0.5 }, 'floor 12 own .5': { FLOOR: 12, OWN: 0.5 }, 'floor 12 own .3': { FLOOR: 12, OWN: 0.3 },
  'fill .67': { FILL: 0.67 }, 'fill .75': { FILL: 0.75 }, 'floor 12 fill .67': { FLOOR: 12, FILL: 0.67 }, 'floor 12 fill .75': { FLOOR: 12, FILL: 0.75 }, 'floor 12 fill .8': { FLOOR: 12, FILL: 0.8 },
  'full': { FUL: 1 }, 'floor 12 full': { FLOOR: 12, FUL: 1 }, 'floor 12 full stop': { FLOOR: 12, FUL: 1, STOP: 1 }, 'floor 12 full, pair only': { FLOOR: 12, FUL: 1, BOTH: 0 }, 'floor 12 full, not around': { FLOOR: 12, FUL: 1, AROUND: 0 }, 'floor 12 full .9': { FLOOR: 12, FUL: 0.9 }, 'floor 12 full .8': { FLOOR: 12, FUL: 0.8 }, 'floor 12 full like': { FLOOR: 12, FUL: 1, LIKE: 1 }, 'floor 16 full like': { FLOOR: 16, FUL: 1, LIKE: 1 },
  'spot 6 of .2': { SPOT: 6, SPOTS: 0.2 }, 'spot 6 of .3': { SPOT: 6, SPOTS: 0.3 }, 'spot 6 of .15': { SPOT: 6, SPOTS: 0.15 }, 'spot 5 of .15': { SPOT: 5, SPOTS: 0.15 }, 'spot 6 of .15 full like': { SPOT: 6, SPOTS: 0.15, FUL: 1, LIKE: 1 },
  'painted size': { PAINTED: 1 }, 'floor 12, painted size': { FLOOR: 12, PAINTED: 1 },
});
const before = {};
for (const [name, p] of Object.entries(tries)) {
  console.log(`##### ${name}`);
  for (const [s, cases] of Object.entries({ A, old, others, letters: lettersNow })) {
    const t = evaluate(make(p), cases); before[s] ??= t; console.log(line(s, t));
    const wrong = t.wrong.map(x => x.replace('!', '')), was = before[s].wrong.map(x => x.replace('!', '')), more = wrong.filter(x => !was.includes(x)), besides = t.besideSure.filter(x => !before[s].besideSure.includes(x));
    console.log(`    wrong: ${s === 'A' ? t.wrong.join(' ') : ''}; new wrong: ${more.join(', ')}; new beside: ${besides.length} ${besides.slice(0, 12).join(', ')}; gone beside: ${before[s].besideSure.filter(x => !t.besideSure.includes(x)).length}`);
  }
}
