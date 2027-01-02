// How well engine/carry.js carries paint over to a companion's other drawings, measured on all of them:
//   node tools/carry-check.mjs <folder> [id ...]
// It takes some seconds, prints the numbers and writes a picture, front.png, into the folder (new, or one it
// made): the companions named (else ten that go from the best to the worst), painted in front, and what
// their other front drawings get. Look at it: a number doesn't say whether a torn stripe looks torn.
// Exit code 1: the rule does over two percentage points worse than when it was chosen, or likeness() takes a
// companion that came back as another for the same one, or most other poses for another one.
//
// 1. Skins drawn by hand. Many skins of a companion have drawings of their own. Where such a skin only colors
//    the companion's outline, its main drawings are the paint and its other drawings the truth. Its plain
//    colors are the color most squares of a letter have in it; only the squares that need another one count.
// 2. Paint as somebody might put it on: a stripe, a face and spots, on every companion. There is no truth, only
//    the sign: at least 80 % of the paint landed and at least 80 % of the drawing was found.
// 3. likeness() of a companion's front and its other front drawings, and of front drawings that were changed
//    since: that needs the history of companions/ (a clone that isn't shallow).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { carry, likeness, matchOf } from '../engine/carry.js';
import { hexToRgb } from '../engine/color.js';
import { drawText } from '../engine/pixelfont.js';
import { apart } from '../maker/shades.js';
import { encodePng } from '../maker/skin/png.js';
import { freshFolder } from './lib/out-folder.mjs';
import { allStandard } from './lib/standard-paints.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEN = ['lisp-alien', 'cow', 'axolotl', 'spotify', 'chicken', 'sloth', 'neko', 'skeleton', 'bat', 'hedgehog'];
const CHOSEN = { right: 88, wrong: 2.6, plain: 9 };       // what the rule did when it was chosen, in percent
const SIGN = 0.8, ANOTHER = 0.1;

const [folder, ...named] = process.argv.slice(2);
if (!folder) { console.error('Usage: node tools/carry-check.mjs <folder> [id ...]'); process.exit(2); }

const ids = JSON.parse(fs.readFileSync(path.join(ROOT, 'companions/index.json'), 'utf8'));
const designs = new Map(ids.map(id => [id, JSON.parse(fs.readFileSync(path.join(ROOT, 'companions', id, 'design.json'), 'utf8'))]));
for (const id of named) if (!designs.has(id)) { console.error(`There is no companion "${id}".`); process.exit(2); }

const empty = letter => letter === undefined || letter === '.' || letter === ' ';
const squaresOf = rows => rows.flatMap((row, r) => [...row].flatMap((letter, c) => (empty(letter) ? [] : [{ c, r, letter }])));
const sum = (list, of) => list.reduce((n, item, i) => n + of(item, i), 0);
const percent = (n, all) => `${(100 * n / all).toFixed(1)} %`;
const share = (list, test) => percent(list.filter(test).length, list.length);
const at = (list, part) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(part * list.length))];
const spread = list => (list.length ? `${[0, 0.1, 0.5, 0.9, 1].map(part => at(list, part).toFixed(2)).join('  ')}   (${list.length})` : 'none');
const fits = ({ painted, landed, squares, placed }) => landed >= SIGN * painted && placed >= SIGN * squares;

// A body's drawings: { key, view, kind (main, look or sized), rows }.
function drawingsOf(body) {
  const all = [];
  for (const [view, part] of [['front', body], ['side', body.side ?? {}]]) {
    if (part.art) all.push({ key: view, view, kind: 'main', rows: part.art });
    for (const [name, look] of Object.entries(part.variants ?? {})) if (look.art) all.push({ key: `${view}:${name}`, view, kind: 'look', rows: look.art });
    for (const [size, look] of Object.entries(part.sized ?? {})) all.push({ key: `${view}@${size}`, view, kind: 'sized', rows: look.art });
  }
  return all;
}

// ---------- 1. skins drawn by hand ----------
const alike = (a, b) => a === b || apart(a.slice(0, 7), b.slice(0, 7)) < 0.04;      // (less can hardly be seen in one square)
const sameSize = (a, b) => a.length === b.length && a.every((row, r) => row.length === b[r].length);
const outline = ({ rows, own }) => sum(rows, (row, r) => [...row].filter((letter, c) => empty(letter) !== empty(own[r][c])).length) / squaresOf(rows).length;

// What a skin is as paint: { looks, mains, colors, plain }, or null when it isn't a fair test.
function handDrawn(design, skin) {
  const ours = design.body, its = skin.body ?? {}, colors = { ...ours.palette, ...skin.colors };
  const own = new Map(drawingsOf({ ...ours, ...its, side: its.side && ours.side ? { ...ours.side, ...its.side } : its.side ?? ours.side }).map(d => [d.key, d.rows]));
  const pairs = drawingsOf(ours).map(d => ({ ...d, own: own.get(d.key) })).filter(d => d.own && sameSize(d.rows, d.own));
  const mains = Object.fromEntries(pairs.filter(d => d.kind === 'main').map(d => [d.view, d]));
  if (!mains.front || Object.values(mains).some(d => outline(d) > 0.05)) return null;

  const plain = {};
  for (const wanted of [d => d.kind === 'main', d => d.kind !== 'main']) {
    const counts = {};
    for (const { rows, own: skins } of pairs.filter(wanted)) for (const { c, r, letter } of squaresOf(rows)) {
      const color = colors[skins[r][c]];
      if (color && !empty(skins[r][c])) (counts[letter] ??= new Map()).set(color, (counts[letter].get(color) ?? 0) + 1);
    }
    for (const [letter, count] of Object.entries(counts)) plain[letter] ??= [...count].sort((a, b) => b[1] - a[1])[0][0];
  }
  const seen = Object.values(mains).flatMap(d => squaresOf(d.rows).filter(({ c, r }) => !empty(d.own[r][c])).map(({ c, r, letter }) => alike(colors[d.own[r][c]], plain[letter])));
  if (seen.filter(same => !same).length < 0.01 * seen.length) return null;
  const looks = pairs.filter(d => d.kind !== 'main' && d.own !== d.rows && mains[d.view] && outline(d) <= 0.08);
  return looks.length ? { looks, mains, colors, plain } : null;
}

// A letter for each color, so that paint can be written as rows.
const paints = [], letterOf = color => String.fromCharCode(0x100 + (paints.includes(color) ? paints.indexOf(color) : paints.push(color) - 1)), colorOf = letter => paints[letter.charCodeAt(0) - 0x100];

const drawn = [];
for (const design of designs.values()) for (const skin of Object.values(design.skins ?? {})) {
  const test = (skin.body?.art || skin.body?.side?.art || skin.body?.variants) && handDrawn(design, skin);
  if (!test) continue;
  const { looks, mains, colors, plain } = test;
  for (const look of looks) {
    const main = mains[look.view], ink = main.rows.map((row, r) => [...row].map((letter, c) => {
      const color = colors[main.own[r][c]];
      return empty(letter) || empty(main.own[r][c]) || alike(color, plain[letter]) ? '.' : letterOf(color);
    }).join(''));
    const seen = carry(main.rows, ink, look.rows), score = { squares: 0, need: 0, right: 0, wrong: 0, off: 0, stray: 0, fits: fits(seen) };
    for (const { c, r, letter } of squaresOf(look.rows)) {
      if (empty(look.own[r][c])) continue;
      const truth = colors[look.own[r][c]], paint = seen.ink[r][c] === '.' ? null : colorOf(seen.ink[r][c]);
      const needs = !alike(truth, plain[letter]), good = alike(paint ?? plain[letter], truth), painted = paint && !alike(paint, plain[letter]);
      score.squares++;
      if (needs) score.need++;
      if (!good) score.off++;
      if (needs && good) score.right++;
      if (needs && !good && painted) score.wrong++;
      if (!needs && !good) score.stray++;
    }
    drawn.push({ ...score, off: score.off / score.squares, skin });
  }
}
const need = sum(drawn, d => d.need), right = sum(drawn, d => d.right), wrong = sum(drawn, d => d.wrong), cleared = drawn.filter(d => d.fits);
console.log(`1. ${drawn.length} drawings of ${new Set(drawn.map(d => d.skin)).size} skins drawn by hand (when the rule was chosen: right ${CHOSEN.right} %, wrong ${CHOSEN.wrong} %, left plain ${CHOSEN.plain} %)`);
console.log(`   right ${percent(right, need)}, wrong ${percent(wrong, need)}, left plain ${percent(need - right - wrong, need)}; painted where it shouldn't be: ${percent(sum(drawn, d => d.stray), sum(drawn, d => d.squares))} of all squares`);
console.log(`   at most 2 % of the drawing off: ${share(drawn, d => d.off <= 0.02)}, over 5 %: ${share(drawn, d => d.off > 0.05)}`);
console.log(`   the sign clears ${percent(cleared.length, drawn.length)}; of these at most 2 % off: ${share(cleared, d => d.off <= 0.02)}, over 5 %: ${share(cleared, d => d.off > 0.05)}`);

// ---------- 2. a stripe, a face and spots ----------
const FREE = { p: '#FF2FA0', k: '#101418', b: '#00B7FF' };
const free = [];
for (const [id, { body }] of designs) {
  const drawings = drawingsOf(body);
  for (const look of drawings) {
    const main = drawings.find(d => d.key === look.view);
    if (look.kind === 'look' && main && squaresOf(look.rows).length) free.push({ id, look, main, ...carry(main.rows, allStandard(main.rows), look.rows) });
  }
}
const open = [...Map.groupBy(free, d => d.id).values()].map(looks => looks.filter(d => !fits(d)).length);
console.log(`2. ${free.length} looks of ${open.length} companions, painted freely: the sign clears ${share(free, fits)} (54 % when the rule was chosen)`);
console.log(`   looks to check on a companion: ${at(open, 0.5)} on the middle one, over ${at(open, 0.75)} on a quarter, over ${at(open, 0.9)} on a tenth, none on ${open.filter(n => !n).length}`);

// ---------- 3. likeness ----------
// Every front drawing along the first-parent line of the history that differs from the one before it:
// [{ id, was, now, away }]; away: the companion was taken out in between.
function changesInHistory() {
  const git = (args, input) => execFileSync('git', ['-C', ROOT, ...args], { input, maxBuffer: 1 << 29, stdio: ['pipe', 'pipe', 'ignore'] });
  let states;
  try {
    const commits = git(['log', '--first-parent', '--reverse', '-m', '--format=%H', '--', 'companions']).toString().split('\n').filter(Boolean);
    states = commits.map(commit => new Map(git(['ls-tree', '-r', commit, 'companions/']).toString().split('\n')
      .map(line => /blob (\w+)\tcompanions\/([^/]+)\/design\.json$/.exec(line)).filter(Boolean).map(([, blob, id]) => [id, blob])));
  } catch { return []; }
  const blobs = [...new Set(states.flatMap(state => [...state.values()]))], fronts = new Map();
  const bytes = blobs.length ? git(['cat-file', '--batch'], `${blobs.join('\n')}\n`) : Buffer.alloc(0);
  let start = 0;
  for (const blob of blobs) {
    const line = bytes.indexOf(10, start), size = Number(bytes.toString('latin1', start, line).split(' ')[2]);
    fronts.set(blob, JSON.parse(bytes.toString('utf8', line + 1, line + 1 + size)).body.art);
    start = line + size + 2;
  }
  const changes = [], last = new Map();
  for (const state of states) {
    for (const [id, { rows, away }] of last) {
      const now = fronts.get(state.get(id));
      if (now && now.join() !== rows.join()) changes.push({ id, was: rows, now, away });
      last.set(id, { rows: now ?? rows, away: !state.has(id) });
    }
    for (const [id, blob] of state) if (!last.has(id) && fronts.get(blob)) last.set(id, { rows: fronts.get(blob), away: false });
  }
  return changes;
}
const looks = free.filter(d => d.look.view === 'front').map(d => ({ name: `${d.id} ${d.look.key.slice(6)}`, value: likeness(d.main.rows, d.look.rows) }));
const changes = changesInHistory().map(({ id, was, now, away }) => ({ name: id, away, value: likeness(was, now), seen: carry(was, allStandard(was), now) }));
console.log('3. likeness: least, a tenth below, middle, a tenth above, most');
for (const [what, list] of [['of a front and its other drawings', looks], ['of a front drawing changed in place', changes.filter(d => !d.away)], ['of a companion that came back as another', changes.filter(d => d.away)]]) {
  console.log(`   ${what.padEnd(42)}${spread(list.map(d => d.value))}`);
  if (list !== looks) for (const { name, value, seen } of list.sort((a, b) => b.value - a.value)) console.log(`      ${name.padEnd(18)}${value.toFixed(2)}   landed ${percent(seen.landed, seen.painted)}, found ${percent(seen.placed, seen.squares)}`);
}

// ---------- how long it takes ----------
const timed = run => { const start = performance.now(); run(); return performance.now() - start; };
const [id, most] = [...designs].map(([key, { body }]) => [key, drawingsOf(body)]).sort((a, b) => b[1].length - a[1].length)[0];
const times = [1, 2, 3].map(() => timed(() => { for (const { view, rows } of most) { const main = most.find(d => d.key === view)?.rows; if (main) carry(main, allStandard(main), rows, matchOf(main, rows)); } }));
console.log(`4. all ${most.length} drawings of ${id}, three times: ${times.map(ms => ms.toFixed(0)).join(', ')} ms`);

// ---------- the picture ----------
class Picture {
  constructor(width, height, color) { Object.assign(this, { width, height, data: new Uint8Array(4 * width * height), fillStyle: color }); this.fillRect(0, 0, width, height); }
  fillRect(x, y, w, h) {
    const color = [...hexToRgb(this.fillStyle.slice(0, 7)), 255];
    for (let r = Math.max(0, y); r < Math.min(this.height, y + h); r++) for (let c = Math.max(0, x); c < Math.min(this.width, x + w); c++) this.data.set(color, 4 * (r * this.width + c));
  }
}
const DOT = 5, WIDE = 142, LOOKS = 5;
const shown = (named.length ? named : TEN.filter(name => designs.has(name))).map(name => {
  const { palette, art } = designs.get(name).body, others = free.filter(d => d.id === name && d.look.view === 'front');
  return { name, palette, art, others: others.length <= LOOKS ? others : Array.from({ length: LOOKS }, (_, i) => others[Math.round(i * (others.length - 1) / (LOOKS - 1))]) };
}).filter(d => d.art && d.palette);
const heights = shown.map(({ art, others }) => 44 + DOT * Math.max(art.length, ...others.map(d => d.look.rows.length)));
const picture = new Picture(24 + WIDE * (2 + LOOKS), 34 + sum(heights, h => h), '#D5DDE4');
const write = (text, x, y) => drawText(picture, text, x, y, 2, '#22262B');
const paint = (rows, ink, palette, x, y) => { for (const { c, r, letter } of squaresOf(rows)) { picture.fillStyle = FREE[ink?.[r][c]] ?? palette[letter]; if (picture.fillStyle) picture.fillRect(x + DOT * c, y + DOT * r, DOT, DOT); } };
['Original', 'Painted', 'Its other drawings: landed / found. Green: 80 / 80 or more'].forEach((text, i) => write(text, 12 + WIDE * i, 10));
let y = 34;
shown.forEach(({ name, palette, art, others }, i) => {
  write(name, 12, y);
  paint(art, null, palette, 12, y + 26);
  paint(art, allStandard(art), palette, 12 + WIDE, y + 26);
  others.forEach((seen, k) => {
    const x = 12 + WIDE * (2 + k);
    write(`${seen.look.key.slice(6, 14)} ${Math.round(100 * seen.landed / seen.painted)}/${Math.round(100 * seen.placed / seen.squares)}`, x, y + 5);
    picture.fillStyle = fits(seen) ? '#1E9E4A' : '#D03030';
    picture.fillRect(x, y + 18, WIDE - 14, 3);
    paint(seen.look.rows, seen.ink, palette, x, y + 26);
  });
  y += heights[i];
});
const file = path.join(freshFolder(folder), 'front.png');
fs.writeFileSync(file, await encodePng(picture));
console.log(`5. ${file}`);

if (100 * right / need < CHOSEN.right - 2 || 100 * wrong / need > CHOSEN.wrong + 2) { console.error('The rule does worse than when it was chosen.'); process.exitCode = 1; }
// likeness() has to tell a companion that came back as another (ANOTHER at most) from one in another pose.
const likely = looks.map(d => d.value).sort((a, b) => a - b), middle = likely[likely.length >> 1];
if (changes.some(d => d.away && d.value >= ANOTHER) || middle < SIGN) { console.error('likeness() no longer tells another companion from another pose.'); process.exitCode = 1; }
