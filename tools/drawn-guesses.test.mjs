// What is made of a drawing from its colored squares, tried on many drawings: how a face turns on a side made from the
// front, which arms were painted going up, and where ready arms begin. In doubt nothing is guessed: the arm hangs, and
// ready arms begin where they do on any body.
//   node --test tools/drawn-guesses.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawing, marked, NONE } from './lib/drawn-sources.mjs';
import { over } from './lib/lollipop-cat.mjs';
import { added, readyOn } from '../maker/editor/marks.js';
import { copyOf } from '../maker/copy.js';
import { build } from '../maker/plans/free.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const COLORS = { B: '#8b5a2b', W: '#ffffff', K: '#1b2a40', P: '#ff8fb0', D: '#5a3a1b', G: '#9aa3ad', R: '#e5484d', O: '#f79240', S: '#3db4f5', L: '#f6d9b0' };
const made = source => { const got = build(source, { name: 'Pebble' }); assert.ok(got.design, got.problem); return got.design; };
const rows = (n, text) => Array(n).fill(text);

// ---------- a face from the side ----------
// A side that is made from the front shows the front's columns in their order (sideFromFront in maker/plans/free.js), so
// whatever is painted in a face turns with its eyes and stays in its place beside the rest.
const head = ch => ['...BBBBBBBBBB...', '..BBBBBBBBBBBB..', '.BBBBBBBBBBBBBB.', ...rows(9, 'B'.repeat(16)), '.BBBBBBBBBBBBBB.', '..BBBBBBBBBBBB..'].map(row => row.replaceAll('B', ch));
const ROUND = [6, 10, 12, 14, 14, 16, 16, 16, 16, 14, 14, 12, 10, 6].map(n => `${'.'.repeat((16 - n) / 2)}${'B'.repeat(n)}${'.'.repeat((16 - n) / 2)}`);
const HEAD = head('B'), EYES = marked([3, 4, 4, 5], [11, 4, 12, 5]), box = (c0, r0, c1, r1, ch) => rows(r1 - r0 + 1, 0).map((_, i) => [c0, r0 + i, ch.repeat(c1 - c0 + 1)]);
const looking = ch => [[3, 4, ch + ch], [3, 5, ch + ch], [11, 4, ch + ch], [11, 5, ch + ch]], NOSE = [7, 7, 'DD'], MOUTH = [7, 9, 'RR'], MUZZLE = box(5, 7, 10, 10, 'W'), CHEEKS = [[2, 8, 'PP'], [12, 8, 'PP']];
const squares = (art, ch) => art.flatMap((row, r) => [...row].flatMap((is, c) => (is === ch ? [[c, r]] : [])));
// The spots of a drawing: squares of one color that touch, at a corner too.
function spots(art) {
  const seen = new Set(), found = [];
  art.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.' || seen.has(`${c},${r}`)) return;
    const spot = [[c, r]];
    seen.add(`${c},${r}`);
    for (const [x, y] of spot) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (art[y + j]?.[x + i] === ch && !seen.has(`${x + i},${y + j}`)) { seen.add(`${x + i},${y + j}`); spot.push([x + i, y + j]); }
    found.push({ ch, squares: spot });
  }));
  return found;
}
const middleOf = list => (Math.min(...list.map(q => q[0])) + Math.max(...list.map(q => q[0]))) / 2;
// A face from the side: { art, at(letter), small(letter, row): its spot of at most two squares on that row, eyes: the middle
// between them, wide: how wide each is, under(c, r): what is painted there }.
function aside(front, { mouth = [7, 9, 8, 9], eyes = EYES, ...more } = {}) {
  const { side } = made(drawing(front, { colors: COLORS, eyes, ...(mouth && { mouth }), ...more })).body, { art } = side, wide = eyes.boxes ? eyes.boxes[0][2] - eyes.boxes[0][0] + 1 : 0;
  return { art, side, wide, at: ch => squares(art, ch), small: (ch, row) => spots(art).find(spot => spot.ch === ch && spot.squares.length <= 2 && spot.squares.some(q => q[1] === row))?.squares ?? [],
    eyes: side.eyes?.length ? middleOf(side.eyes) + (wide - 1) / 2 : null, under: (c, r) => art[r]?.[c] };
}
// Whether one is right over the other: as far to either side as in front, half a column for where a column went.
const over2 = (a, b, was = 0) => Math.abs(middleOf(a) - middleOf(b) - was) <= 0.5;
const pieces = (art, ch) => spots(art).filter(spot => spot.ch === ch).length;

test('a nose in the color of the patches round its eyes is still there and over the mouth, and each patch round its eye (a panda)', () => {
  const got = aside(over(head('W'), [...box(2, 3, 5, 7, 'K'), ...box(10, 3, 13, 7, 'K'), ...looking('S'), [7, 7, 'KK'], MOUTH])), nose = got.small('K', 7);
  assert.equal(nose.length, 2, `a nose of its own:\n${got.art.join('\n')}`);
  assert.ok(over2(nose, got.at('R')) && over2(nose, [[got.eyes, 0]]), 'over the mouth, under the middle between the eyes');
  for (const [c, r] of got.side.eyes) for (const row of [r - 1, r + 2]) for (const col of [c, c + 1]) assert.equal(got.under(col, row), 'K', `the patch over and under the eye at ${c}`);
  assert.equal(pieces(got.art, 'K'), 3, 'two patches and a nose');
});
test('a dog with a patch round one eye keeps its nose, in the patch\'s color or another', () => {
  for (const [patch, nose] of ['KK', 'OO', 'KD']) {
    const got = aside(over(head('W'), [...box(10, 2, 14, 8, patch), ...looking('S'), [7, 7, nose + nose], MOUTH])), is = got.small(nose, 7);
    assert.equal(is.length, 2, `a ${nose} nose beside a ${patch} patch:\n${got.art.join('\n')}`);
    assert.ok(over2(is, got.at('R')), 'over the mouth');
    for (const [c, r] of got.side.eyes.slice(1)) for (const row of [r - 1, r + 2]) assert.equal(got.under(c, row), patch, 'the patch is round its eye');
  }
});
test('a badger\'s nose stays between its two stripes', () => {
  const got = aside(over(head('W'), [...box(2, 1, 5, 12, 'K'), ...box(10, 1, 13, 12, 'K'), ...looking('S'), [7, 7, 'KK'], MOUTH])), nose = got.small('K', 7);
  assert.equal(nose.length, 2, got.art.join('\n'));
  assert.ok(over2(nose, got.at('R')));
  assert.equal(pieces(got.art, 'K'), 3, 'two stripes and a nose');
  for (const [c, r] of got.side.eyes) assert.equal(got.under(c, r - 2), 'K', 'each eye on its stripe');
  // (In the first and the last row too, which begin further in than the face.)
  assert.deepEqual([...new Set(got.art.slice(1, 13).map(row => row.indexOf('K')))].length, 1, `the stripe behind is upright:\n${got.art.join('\n')}`);
});
test('a white muzzle that goes on as the chest keeps its nose and its mouth on it (a tuxedo cat, a fox)', () => {
  const body = ch => [...head(ch).slice(0, 12), ...rows(7, ch.repeat(16)), `.${ch.repeat(14)}.`];
  for (const [fur, nose] of ['KP', 'KK', 'OK', 'BB']) {
    const got = aside(over(body(fur), [...box(5, 7, 10, 18, 'W'), ...looking('S'), [7, 7, nose + nose], MOUTH])), mouth = got.at('R'), white = got.at('W');
    const onWhite = (list, what) => { const [c0, c1] = [Math.min(...list.map(q => q[0])), Math.max(...list.map(q => q[0]))], r = list[0][1]; assert.deepEqual([got.under(c0 - 1, r), got.under(c1 + 1, r)], ['W', 'W'], `${fur} fur, ${what}: white on both sides\n${got.art.join('\n')}`); };
    assert.equal(mouth.length, 2);
    onWhite(mouth, 'the mouth');
    // (A nose in the fur's color is a notch in the top of the muzzle: the squares over the mouth's that aren't white.)
    const top = mouth.map(([c]) => [c, 7]);
    assert.ok(top.every(([c, r]) => got.under(c, r) === nose), 'the nose is right over the mouth');
    onWhite(top, 'the nose');
    assert.equal(pieces(got.art, 'W'), 1, 'muzzle and chest are one');
    assert.ok(over2(white.filter(q => q[1] === 9), white.filter(q => q[1] === 15)), 'the chest is under the muzzle');
  }
});
test('a blaze down the face keeps the nose and the mouth on it', () => {
  for (const [fur, nose] of ['KK', 'BK', 'BB']) {
    const got = aside(over(head(fur), [...box(6, 0, 9, 13, 'W'), ...looking('S'), [7, 7, nose + nose], MOUTH])), mouth = got.at('R'), top = mouth.map(([c]) => [c, 7]);
    assert.equal(mouth.length, 2);
    assert.ok(top.every(([c, r]) => got.under(c, r) === nose), `${fur}: the nose is right over the mouth\n${got.art.join('\n')}`);
    for (const list of [mouth, top]) assert.deepEqual([got.under(list[0][0] - 1, list[0][1]), got.under(list[1][0] + 1, list[1][1])], ['W', 'W'], `${fur}: white on both sides`);
    assert.equal(pieces(got.art, 'W'), 1, 'the blaze is one');
  }
});
test('a body\'s own shading holds neither its mouth nor its nose back, also a nose in the shading\'s color', () => {
  const plain = aside(over(HEAD, [...looking('K'), NOSE, MOUTH])), shaded = (from, ch) => HEAD.map(row => [...row].map((is, c) => (is === 'B' && c >= from ? ch : is)).join(''));
  const crescent = HEAD.map((row, r) => [...row].map((is, c) => (is === 'B' && (c + r > 17 || c > 13) ? 'O' : is)).join('')), belly = HEAD.map((row, r) => (r > 7 ? row.replaceAll('B', 'W') : row));
  assert.ok(over2(plain.at('D'), plain.at('R')) && over2(plain.at('R'), [[plain.eyes, 0]]) && plain.at('R')[0][0] > 7, 'toward the front, under the eyes');
  for (const [what, base] of Object.entries({ ...Object.fromEntries([9, 10, 11, 12].flatMap(from => ['O', 'S'].map(ch => [`${ch} from column ${from}`, shaded(from, ch)]))), crescent, belly })) {
    const got = aside(over(base, [...looking('K'), NOSE, MOUTH]));
    assert.deepEqual([got.at('R').length, got.at('D').length], [2, 2], what);
    assert.ok(over2(got.at('D'), got.at('R')) && over2(got.at('R'), [[got.eyes, 0]]) && got.at('R')[0][0] >= 7, `${what}: under the eyes, toward the front\n${got.art.join('\n')}`);
  }
  for (const from of [10, 11, 12]) {
    const got = aside(over(shaded(from, 'O'), [...looking('K'), [7, 7, 'OO'], MOUTH])), nose = got.small('O', 7);
    assert.equal(nose.length, 2, `shaded from column ${from}, a nose of its own:\n${got.art.join('\n')}`);
    assert.ok(over2(got.at('R'), [[got.eyes, 0]]) && got.at('R')[0][0] >= 7);
    assert.ok(over2(nose, got.at('R')));
  }
});
test('eyes in the opening of a hood stay in it, and nothing of the hood is left behind', () => {
  for (const [what, opening] of Object.entries({ 'from the eyes down': box(2, 4, 13, 10, 'L'), 'a row above them': box(2, 3, 13, 10, 'L'), 'small': [...box(2, 3, 13, 6, 'L'), ...box(4, 7, 11, 10, 'L')] })) {
    const got = aside(over(head('S'), [...opening, ...looking('K'), MOUTH]));
    for (const [c, r] of got.side.eyes) for (const [x, y] of [[c - 1, r], [c - 1, r + 1], [c + 2, r], [c + 2, r + 1], [c, r + 2], [c + 1, r + 2]]) assert.equal(got.under(x, y), 'L', `${what}: the face is round the eye at ${c}\n${got.art.join('\n')}`);
    assert.deepEqual([pieces(got.art, 'L'), pieces(got.art, 'S')], [1, 1], `${what}: one opening in one hood`);
    assert.ok(over2(got.at('R'), [[got.eyes, 0]]));
  }
});
test('a nose on a muzzle stays on it wherever it is, with what else is on it, and beside cheeks too', () => {
  const noses = { 'on the top edge': [NOSE], 'in the middle': [[7, 8, 'DD']], 'right above it': [[7, 6, 'DD']], 'half on it': [[7, 6, 'DD'], NOSE], 'on its lower edge': [[7, 10, 'DD']] };
  for (const [what, nose] of Object.entries(noses)) for (const cheeks of [[], CHEEKS]) for (const shade of ['B', 'O']) {
    const more = [...MUZZLE, ...nose, MOUTH, ...cheeks], front = over(HEAD.map(row => row.slice(0, 11) + row.slice(11).replaceAll('B', shade)), [...looking('K'), ...more]), got = aside(front), white = got.at('W');
    assert.deepEqual([got.at('D').length, got.at('R').length, pieces(got.art, 'D'), pieces(got.art, 'W')], [squares(front, 'D').length, 2, 1, 1], `${what}: whole and in one piece\n${got.art.join('\n')}`);
    assert.ok(over2(got.at('D'), got.at('R')) && over2(got.at('R'), white) && over2(white, [[got.eyes, 0]]), `${what}: nose over mouth, in the middle of the muzzle, under the eyes`);
    if (cheeks.length) assert.ok(got.at('P').some(q => q[0] < Math.min(...white.map(w => w[0]))) && got.at('P').some(q => q[0] > Math.max(...white.map(w => w[0]))), 'a cheek on either side of it');
  }
  // A nose in a corner of it stays in that corner, one all along its top stays all along it.
  const corner = aside(over(HEAD, [...looking('K'), ...MUZZLE, [5, 7, 'DD'], MOUTH])), along = aside(over(HEAD, [...looking('K'), ...MUZZLE, [5, 7, 'DDDDDD'], MOUTH]));
  assert.equal(Math.min(...corner.at('D').map(q => q[0])), Math.min(...corner.at('W').map(q => q[0])));
  assert.deepEqual([along.at('D').length, along.at('D')[0][0]], [squares(along.art, 'W').filter(q => q[1] === 8).length, Math.min(...along.at('W').map(q => q[0]))]);
});
test('where nobody knows the mouth, a nose stays in the middle of its muzzle, and under the eyes without one', () => {
  for (const more of [[...MUZZLE, NOSE], [...MUZZLE, NOSE, [7, 9, 'RR']], [NOSE]]) {
    const got = aside(over(HEAD, [...looking('K'), ...more]), { mouth: null }), nose = got.at('D'), white = got.at('W').filter(q => q[1] === 7).map(q => q[0]);
    assert.equal(nose.length, 2, got.art.join('\n'));
    assert.equal(white.filter(c => c < nose[0][0]).length, white.filter(c => c > nose[1][0]).length, 'in the middle of it');
    assert.ok(over2(nose, [[got.eyes, 0]]));
  }
});
test('a line from the nose to the mouth and whiskers that begin at the nose aren\'t torn apart', () => {
  // (In the mouth's color: one spot.)
  const line = aside(over(HEAD, [...looking('K'), ...MUZZLE, [7, 7, 'RR'], [7, 8, 'R'], [6, 9, 'RRRR']]), { mouth: [6, 9, 9, 9] });
  assert.deepEqual([pieces(line.art, 'R'), line.at('R').filter(q => q[1] === 7).length, line.at('R').filter(q => q[1] === 8).length], [1, 2, 1], line.art.join('\n'));
  const { at } = aside(over(HEAD, [...looking('K'), NOSE, MOUTH, [0, 7, 'WWWWWWW'], [9, 7, 'WWWWWWW']])), row = at('W').concat(at('D')).map(q => q[0]).sort((a, b) => a - b);
  assert.equal(at('D').length, 2);
  assert.deepEqual(row, row.map((_, i) => row[0] + i), 'whisker, nose, whisker without a gap');
});
test('an outline stays one square thick all round, and a shaded edge at the edge', () => {
  const outlined = rows => rows.map((row, r) => [...row].map((ch, c) => (ch !== '.' && [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]].some(([x, y]) => (rows[y]?.[x] ?? '.') === '.') ? 'K' : ch)).join(''));
  for (const shape of [HEAD, ROUND]) {
    const { art } = aside(over(outlined(shape), [...looking('D'), NOSE, MOUTH]));
    assert.deepEqual(art.map(row => row.replaceAll(/[DR]/g, 'B')), outlined(art.map(row => row.replaceAll(/[^.]/g, 'B'))), art.join('\n'));
  }
  const band = aside(over(HEAD.map(row => row.replace(/B(?=\.*$)/, 'O')), [...looking('K'), NOSE, MOUTH])).art;
  for (const row of band) assert.match(row, /^\.*[^O.]+O\.*$/, band.join('\n'));
});
// Heads by chance, the same for a number every time: any size, with a band at the side, a slant, patches round the eyes or
// round one, stripes through them, a blaze, a muzzle that goes on as the belly, or hair; the nose in that color or in its own.
function anyFace(i) {
  const kinds = ['band', 'slanted', 'patches', 'one patch', 'stripes', 'blaze', 'muzzle and belly', 'hair', 'plain', 'muzzle'];
  const random = randomFrom(seedOf(`face ${i}`)), k = (a, b) => a + Math.floor(random() * (b - a + 1)), W = k(5, 12) * 2, H = k(9, 22), mid = W / 2, kind = kinds[i % kinds.length], t = k(1, Math.max(1, Math.round(W / 4)));
  const cells = Array.from({ length: H }, (_, r) => { const half = mid - (r === 0 || r === H - 1 ? 1 : 0); return Array.from({ length: W }, (_, c) => (c >= mid - half && c < mid + half ? 'O' : '.')); });
  const paint = (c0, r0, c1, r1, ch) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (cells[r]?.[c] && cells[r][c] !== '.') cells[r][c] = ch; };
  const er = Math.max(1, Math.round(H * 0.25)), gap = k(1, Math.max(1, Math.floor(mid / 2))), ew = W > 14 ? 2 : 1, top = er + ew + k(0, 1), my = Math.min(H - 2, top + Math.max(2, Math.round(H * 0.25)) - k(0, 1));
  if (kind === 'band') paint(W - t - 1, 0, W, H, 'B');
  if (kind === 'slanted') for (let r = 0; r < H; r++) paint(Math.max(0, Math.round(W * 0.5 + H * 0.5 + t) - r), r, W, r, 'B');
  if (kind === 'hair') { paint(0, 0, t - 1, H, 'B'); paint(W - t, 0, W, H, 'B'); paint(0, 0, W, er - 1, 'B'); }
  if (kind === 'patches' || kind === 'one patch') { const up = k(0, 2), lo = k(1, 3); if (kind === 'patches') paint(mid - gap - ew - 1, er - up, mid - gap, er + ew - 1 + lo, 'B'); paint(mid + gap - 1, er - up, mid + gap + ew, er + ew - 1 + lo, 'B'); }
  if (kind === 'stripes') { paint(mid - gap - ew, 0, mid - gap - 1, H, 'B'); paint(mid + gap, 0, mid + gap + ew - 1, H, 'B'); }
  if (kind === 'blaze') { paint(0, 0, W, H, 'B'); const w = k(1, Math.max(1, mid >> 1)); paint(mid - w, 0, mid + w - 1, H, 'W'); }
  if (kind === 'muzzle and belly') { paint(0, 0, W, H, 'B'); const w = k(2, Math.max(2, mid - 2)); paint(mid - w, top, mid + w - 1, H - 2, 'W'); }
  if (kind === 'muzzle') paint(mid - gap, top, mid + gap - 1, H - 2, 'W');      // as wide as the room between the eyes
  const row = k(top, Math.max(top, my - 2)), nose = kind === 'plain' || k(0, 2) === 0 ? 'D' : 'B', boxes = [[mid - gap - ew, er, mid - gap - 1, er + ew - 1], [mid + gap, er, mid + gap + ew - 1, er + ew - 1]];
  paint(mid - 1, row, mid, row, nose);
  paint(mid - 1, my, mid, my, 'R');
  for (const eye of boxes) paint(...eye, 'K');
  const art = cells.map(line => line.join(''));
  // (Only where the nose is a spot of its own in front.)
  return row < my && spots(art).some(spot => spot.ch === nose && spot.squares.length === 2 && spot.squares[0][1] === row) ? { kind, art, eyes: marked(...boxes), mouth: [mid - 1, my, mid, my], nose, row } : null;
}
const mostOf = art => { const all = [...art.join('').replaceAll('.', '')]; return [...new Set(all)].reduce((a, b) => (all.filter(ch => ch === b).length > all.filter(ch => ch === a).length ? b : a)); };
test('on faces made by chance no nose and no mouth is gone or torn, a nose is smaller only where there is no room for it, and both stay under the middle between the eyes', () => {
  const wrong = [], faces = Number(process.env.FACES ?? 600);
  let noses = 0, smaller = 0;
  for (let i = 0; i < faces; i++) {
    const face = anyFace(i);
    if (!face) continue;
    noses++;
    const got = aside(face.art, { eyes: face.eyes, mouth: face.mouth }), mouth = got.at('R'), off = list => Math.abs(middleOf(list) - got.eyes);
    // (Its nose: two squares of its color in its row, something else on either side.)
    const whole = [...got.art[face.row].matchAll(new RegExp(`${face.nose}+`, 'g'))].filter(run => run[0].length === 2).map(run => [[run.index, face.row], [run.index + 1, face.row]]).find(run => mouth.length && off(run) < 1.5);
    // (With fewer than four columns between the eyes it can't be two squares with something on either side: one is left of it.)
    const [[a], [b]] = got.side.eyes, left = b - a - got.wide < 4 ? got.at(face.nose).filter(([c, r]) => r === face.row && c >= a + got.wide && c < b) : [], nose = whole ?? left;
    // (With two, one in the head's own color can only be a notch in its muzzle: the muzzle stays whole there and the nose doesn't show.)
    if (!whole && b - a - got.wide < 3 && face.nose === mostOf(face.art) && !left.length) { smaller++; continue; }
    if (!whole && left.length) smaller++;
    const what = !nose.length ? 'the nose is gone, smaller, one with what is beside it, or not under the eyes' : mouth.length !== 2 || pieces(got.art, 'R') !== 1 ? 'the mouth is gone, smaller or torn' : off(nose) >= 1.5 || off(mouth) >= 1.5 ? 'not under the eyes' : !over2(nose, mouth, 0) && Math.abs(middleOf(nose) - middleOf(mouth)) >= 1.5 ? 'the nose is not over the mouth' : null;
    if (what) wrong.push(`${what}, face ${i} (${face.kind}):\n${face.art.map((line, r) => `${line}   ${got.art[r]}`).join('\n')}`);
  }
  assert.ok(noses > faces / 2, `${noses} faces with a nose`);
  assert.deepEqual(wrong.slice(0, 3), [], `${wrong.length} of ${noses}`);
  assert.ok(smaller < noses / 15, `${smaller} of ${noses} noses smaller`);
});
test('our own companions look to the side when their side is made from their front: the front eye about as near the front as drawn by hand, and Bit exactly', () => {
  // How far the front eye, and the middle between the eyes, is from the middle of the body, as a share of its width.
  const nearest = (art, eyes, wide) => off(art, [eyes.reduce((a, b) => (b[0] > a[0] ? b : a))], wide);
  const ends = art => { const cols = squares(art.map(row => row.replaceAll(/[^. ]/g, 'B').replaceAll(' ', '.')), 'B').map(q => q[0]); return [Math.min(...cols), Math.max(...cols)]; };
  const off = (art, eyes, wide) => { const [a, b] = ends(art); return (middleOf(eyes) + (wide - 1) / 2 - (a + b) / 2) / (b - a + 1); };
  const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1], found = [];
  for (const id of JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url), 'utf8'))) {
    const design = { id, ...JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8')) }, { body } = design;
    if (!body.art || !body.side?.art || body.side.eyes?.length !== 2 || body.eyes?.at?.length !== 2) continue;
    const source = copyOf(design)?.source, side = source && build({ ...source, side: { from: 'front' } }, { name: 'Pebble' }).design?.body.side;
    if (side?.eyes?.length !== 2) continue;
    const wide = body.eyes.w ?? (body.eyes.style === 'notch' ? 1 : 2);
    found.push({ id, eyes: side.eyes, drawn: body.side.eyes, hand: nearest(body.side.art, body.side.eyes, wide), made: nearest(side.art, side.eyes, wide), middle: off(side.art, side.eyes, wide), width: ends(side.art)[1] - ends(side.art)[0] + 1 });
  }
  const [hand, now] = ['hand', 'made'].map(key => middle(found.map(q => q[key]))), bit = found.find(q => q.id === 'bit'), share = v => `${(100 * v).toFixed(1)} %`;
  assert.ok(found.length >= 20, `${found.length} to compare`);
  assert.ok(now >= 0.25 && now > hand - 0.05, `the front eye at ${share(now)} of the width, by hand ${share(hand)}`);
  // (The eyes behind it make room for what is between them, so the middle is less far to the side: in most by 7.5 % of the width, or by the half squares nearest to that, since each eye is in a whole one.)
  const aside = found.filter(q => q.middle * q.width >= Math.round(2 * 0.075 * q.width) / 2 - 1e-9);
  assert.ok(aside.length > found.length / 2, `${aside.length} of ${found.length}: ${found.map(q => `${q.id} ${share(q.middle)} of ${q.width}`).join(', ')}`);
  assert.ok(found.filter(q => q.middle >= 0.03).length >= 18, found.map(q => `${q.id} ${share(q.middle)}`).join(', '));
  assert.deepEqual(bit.eyes, bit.drawn);
});
test('with one eye, with four, and with none there is a side, with all that was painted', () => {
  const one = aside(over(HEAD, [[7, 4, 'KK'], [7, 5, 'KK'], NOSE, MOUTH]), { eyes: marked([7, 4, 8, 5]) }), four = aside(over(HEAD, [[1, 4, 'K'], [5, 4, 'K'], [10, 4, 'K'], [14, 4, 'K'], NOSE, MOUTH]), { eyes: marked([1, 4, 1, 4], [5, 4, 5, 4], [10, 4, 10, 4], [14, 4, 14, 4]) });
  for (const got of [one, four]) assert.ok(got.at('D').length === 2 && got.at('R').length === 2 && over2(got.at('D'), got.at('R')) && over2(got.at('R'), [[got.eyes, 0]]), got.art.join('\n'));
  // Eyes so close together that nothing has room between them: the mouth is whole all the same.
  const close = aside(over(HEAD, [[1, 4, 'KK'], [5, 4, 'KK'], [9, 4, 'KK'], [13, 4, 'KK'], MOUTH]), { eyes: marked([1, 4, 2, 4], [5, 4, 6, 4], [9, 4, 10, 4], [13, 4, 14, 4]) });
  const tiny = aside(['.BBBB.', 'BKBBKB', 'BBBBBB', 'BBRRBB', 'BBBBBB', '.BBBB.'], { eyes: marked([1, 1, 1, 1], [4, 1, 4, 1]), mouth: [2, 3, 3, 3] });
  const scarred = aside(['GGGGGG', 'GDGGWW', 'WKDWKW', 'WWWDWW', 'OORRDO', '.OOOO.'], { eyes: marked([1, 2, 1, 2], [4, 2, 4, 2]), mouth: [2, 4, 3, 4] });
  for (const got of [close, tiny, scarred]) assert.deepEqual([got.at('R').length, pieces(got.art, 'R')], [2, 1], got.art.join('\n'));
  const none = aside(over(HEAD, [NOSE, MOUTH]), { eyes: NONE });
  assert.deepEqual([none.at('D').length, none.at('R').length, none.art[0].length], [2, 2, 14]);
});

test('between the eyes what is wide gets narrower about alike, and nothing goes down to one square while something wider can give a column', () => {
  // A smile six squares wide under wide open eyes: they are wider than it, and get narrower too.
  const smile = aside(over(rows(26, 'O'.repeat(28)), [...box(3, 5, 10, 12, 'W'), ...box(17, 5, 24, 12, 'W'), ...box(5, 6, 8, 10, 'K'), ...box(19, 6, 22, 10, 'K'), ...box(11, 18, 16, 20, 'R')]), { eyes: marked([5, 6, 8, 10], [19, 6, 22, 10]), mouth: [11, 18, 16, 20] });
  assert.ok(smile.at('R').length >= 9, smile.art.join('\n'));
  // A nose of three squares lies in both halves of the face: what one of them gave the other knows.
  const nose = aside(['.OOOOOOBBBBB', 'OWWWOOOBWWWB', 'OWKWOOOBWKWB', 'OWKWOOOBWKWB', 'OWWWDDDBWWWB', 'OOOODDDBBBBB', 'OOOORRRROOOO', '.OOOOOOOOOO.'], { eyes: marked([2, 2, 2, 3], [9, 2, 9, 3]), mouth: [4, 6, 7, 6] });
  assert.equal(nose.at('D').length, 4, nose.art.join('\n'));
});
test('a muzzle beside its nose, and a parting in the hair, leave the eyes as near the front as they are without', () => {
  const plain = aside(over(HEAD, [...looking('K'), NOSE, MOUTH])), hair = [[3, 0, 'W'.repeat(10)], [2, 1, 'W'.repeat(12)], [1, 2, 'WWWWW.WWWWWWWW'], [0, 3, 'WWW....WWWWWWWWW'], [0, 4, 'W'], [15, 4, 'W']];
  for (const more of [MUZZLE, hair]) {
    const got = aside(over(HEAD, [...looking('K'), ...more, NOSE, MOUTH]));
    assert.deepEqual([got.eyes, got.at('D'), got.at('R')], [plain.eyes, plain.at('D'), plain.at('R')], got.art.join('\n'));
  }
});
test('the eyes look to the side as far as without it, whatever is painted behind them or in front of them; behind them all of it is still there', () => {
  const lines = (...columns) => columns.flatMap(c => box(c, 3, c, 9, 'W')), sizes = got => spots(got.art).filter(spot => spot.ch === 'W').map(spot => spot.squares.length);
  const far = marked([8, 4, 9, 5], [13, 4, 14, 5]), near = marked([2, 4, 3, 5], [8, 4, 9, 5]), of = ({ boxes }) => boxes.flatMap(([c, r]) => [[c, r, 'KK'], [c, r + 1, 'KK']]);
  const plain = eyes => aside(over(HEAD, of(eyes)), { eyes, mouth: null }).side.eyes;
  const behind = aside(over(HEAD, [...of(far), [10, 8, 'PRP'], ...lines(0, 2, 4, 6)]), { eyes: far, mouth: null }), ahead = aside(over(HEAD, [...of(near), ...lines(11, 13)]), { eyes: near, mouth: null });
  assert.deepEqual([behind.side.eyes, sizes(behind)], [plain(far), [7, 7, 7, 7]], behind.art.join('\n'));
  assert.match(behind.art[8], /PRP/, 'three things side by side between two eyes, where two columns are');
  // (There is room for one of two lines that have a column between them.)
  assert.deepEqual([ahead.side.eyes, sizes(ahead)], [plain(near), [7]], ahead.art.join('\n'));
});
// A head 14 wide, two eyes four columns apart: nothing but what they stand closer for is between them.
const HEAD14 = ['.BBBBBBBBBBBB.', ...rows(12, 'B'.repeat(14)), '.BBBBBBBBBBBB.'], EYES14 = marked([3, 5, 4, 6], [9, 5, 10, 6]), looking14 = [[3, 5, 'KK'], [3, 6, 'KK'], [9, 5, 'KK'], [9, 6, 'KK']];
const near14 = got => Math.max(...got.side.eyes.map(q => q[0]));
test('a muzzle as wide as the room between the eyes keeps its nose and its mouth on it, whole and under the eyes (a bear)', () => {
  for (const mouth of [[6, 10, 7, 10], null]) {
    const got = aside(over(HEAD14, [...looking14, ...box(5, 8, 8, 11, 'W'), [6, 8, 'DD'], [6, 10, 'RR']]), { eyes: EYES14, mouth }), rim = ([c, r]) => [got.under(c - 1, r), got.under(c + 1, r)];
    assert.deepEqual(['D', 'R'].map(ch => got.at(ch).length), [2, 2], got.art.join('\n'));
    for (const ch of ['D', 'R']) assert.ok(over2(got.at(ch), [[got.eyes, 0]]) && got.at(ch).flatMap(rim).every(is => is === ch || is === 'W'), got.art.join('\n'));
  }
});
test('a snout keeps both nostrils and a belly its spots, whatever is painted over the eyes: stripes, a horn (a zebra, a unicorn, an owl)', () => {
  const snout = [...box(3, 9, 10, 12, 'P'), [5, 10, 'D'], [8, 10, 'D']], belly = [...box(4, 9, 9, 13, 'L'), [5, 10, 'D'], [8, 10, 'D'], [5, 12, 'D'], [8, 12, 'D']];
  const stripes = [[6, 0, 'SS'], [6, 2, 'SS'], [0, 1, 'SSSS'], [10, 1, 'SSSS']], horn = [[5, 0, 'OOOO'], [6, 1, 'OO'], [4, 2, 'RRSS']], beak = [...box(1, 3, 12, 7, 'W'), [6, 7, 'OO'], [6, 8, 'OO']];
  for (const [what, count] of [[[...stripes, ...snout], 2], [[...horn, ...snout], 2], [[...beak, ...belly], 4]]) {
    const got = aside(over(over(HEAD14, what), looking14), { eyes: EYES14, mouth: null });
    assert.deepEqual([got.at('D').length, pieces(got.art, 'D')], [count, count], got.art.join('\n'));
  }
});
test('only the eyes behind the foremost give way: it stands where it does without anything between them, and none is further from it than in front', () => {
  const plain = near14(aside(over(HEAD14, looking14), { eyes: EYES14, mouth: null })), full = [...box(3, 9, 10, 12, 'P'), [5, 10, 'D'], [8, 10, 'D'], [6, 0, 'SS'], ...box(5, 5, 8, 7, 'W')];
  for (const more of [full, box(5, 8, 8, 11, 'W'), [[5, 9, 'DSRO']]]) {
    const got = aside(over(over(HEAD14, more), looking14), { eyes: EYES14, mouth: null }), [a, b] = got.side.eyes.map(q => q[0]).sort((p, q) => p - q);
    assert.ok(b === plain && b - a <= 6, `${a}, ${b}, without: ${plain}\n${got.art.join('\n')}`);
  }
});
test('beside an outline in its color, or as dark, the front eye stays an eye: a square is between them, for painted eyes and for ready ones', () => {
  const colors = { ...COLORS, E: '#000000', B: '#ffd34e' }, outlined = ch => HEAD14.map((row, r) => [...row].map((is, c) => (is === '.' ? is : r === 0 || r === 13 || c === 0 || c === 13 || (c < 2 || c > 11) && (r < 1 || r > 12) ? ch : is)).join(''));
  const ready = { how: 'added', style: 'bead', at: [[3, 5], [10, 5]], w: 2, h: 2, color: '#1A1A1A' }, painted = marked([3, 5, 4, 6], [10, 5, 11, 6]), eyes = [[3, 5, 'KK'], [3, 6, 'KK'], [10, 5, 'KK'], [10, 6, 'KK']];
  const room = (ink, how) => {
    const { side } = made(drawing(how === 'ready' ? outlined(ink) : over(outlined(ink), eyes), { colors, eyes: how === 'ready' ? ready : painted })).body, [, r] = side.eyes[0], c = Math.max(...side.eyes.map(q => q[0]));
    return side.art[r].lastIndexOf(ink) - (c + 2);
  };
  // (In another color nothing changes: it stands right beside it, as far to the side as without an outline.)
  assert.deepEqual(['painted', 'ready'].flatMap(how => ['K', 'E', 'R'].map(ink => Math.min(1, room(ink, how)))), [1, 1, 0, 1, 1, 0]);
});
test('dark hair and an outline two squares thick have a square between them and the front eye too, and what is thicker changes nothing', () => {
  const colors = { ...COLORS, E: '#111111' }, room = thick => {
    const { side } = made(drawing(over(HEAD14, [...looking14, ...box(0, 0, 13, 2, 'E'), ...box(0, 3, thick - 1, 13, 'E'), ...box(14 - thick, 3, 13, 13, 'E')]), { colors, eyes: EYES14 })).body, row = side.art[5];
    return row.indexOf('E', Math.max(...side.eyes.map(q => q[0]))) - Math.max(...side.eyes.map(q => q[0])) - 2;
  };
  assert.deepEqual([1, 2].map(room), [1, 1]);
  // (A wide dark area is no rim: the front eye stands in front of it as in front of any other color.)
  const wide = ch => made(drawing(over(HEAD14, [...looking14, ...box(11, 0, 13, 13, ch)]), { colors, eyes: EYES14 })).body.side.eyes;
  assert.deepEqual(wide('E'), wide('R'));
});
test('however much is between the eyes, they never look the other way: the middle between them stays in front of the middle of the head', () => {
  const full = [...box(5, 7, 8, 11, 'W'), [5, 8, 'D'], [8, 8, 'D'], [6, 10, 'RR'], [5, 3, 'SRSR'], [5, 5, 'WDPW']], thick = [...box(3, 7, 10, 12, 'P'), [3, 9, 'DWDWDWDW'], [4, 3, 'SRSRSR'], [5, 5, 'WDPW']];
  for (const rows of [HEAD14, HEAD14.map((row, r) => (r === 0 || r === 13 ? row.replaceAll('B', 'K') : `K${row.slice(1, -1)}K`))]) for (const more of [full, thick]) {
    const got = aside(over(over(rows, more), looking14), { eyes: EYES14, mouth: null }), cols = squares(got.art.map(row => row.replaceAll(/[^.]/g, 'B')), 'B');
    assert.ok(got.eyes >= middleOf(cols) + 0.5, `${got.eyes} of ${middleOf(cols)}\n${got.art.join('\n')}`);
  }
});
test('a mouth stays whole and under the eyes whatever lies at the end of its row', () => {
  for (const more of [[[13, 12, 'W']], [[14, 12, 'W']], [[13, 12, 'WW'], [1, 12, 'PP']], [[2, 12, 'P'], [13, 12, 'W']]]) {
    const { art, at, eyes } = aside(over(HEAD, [...looking('K'), [6, 12, 'RRRR'], ...more]), { mouth: [6, 12, 9, 12] });
    assert.ok(at('R').length === 4 && over2(at('R'), [[eyes, 0]]) && at('W').length > 0, art.join('\n'));
  }
});
test('a smile keeps both its ends and a mouth its tooth where the eyes leave them no room', () => {
  const E = marked([3, 4, 4, 6], [9, 4, 10, 6]), face = [...box(3, 4, 4, 6, 'K'), ...box(9, 4, 10, 6, 'K')], shape = rows(13, 'B'.repeat(14));
  for (const [mouth, more] of [[[5, 8, 8, 9], [[5, 8, 'R'], [8, 8, 'R'], [6, 9, 'RR']]], [[5, 9, 8, 9], [[5, 9, 'RWRR']]]]) {
    const front = over(shape, [...face, ...more]), { art, at, eyes } = aside(front, { eyes: E, mouth });
    for (const ch of ['R', 'W']) assert.deepEqual(shapeOf(art, ch), shapeOf(front, ch), art.join('\n'));
    assert.ok(over2(at('R'), [[eyes, 0]]), art.join('\n'));
  }
});
test('a mouth is there whole, once and between the eyes where a hat over it needs its columns', () => {
  const hat = [[0, 1, 'PPPPWPWWWPWPWPPP'], [0, 2, 'PPPPWPWPWPWPWPPP'], [0, 3, 'PPPPWPWWWPWPWPPP']], front = over(rows(13, 'B'.repeat(16)), [...hat, [4, 6, 'KK'], [4, 7, 'KK'], [10, 6, 'KK'], [10, 7, 'KK'], [7, 9, 'RR']]);
  const { art, at, eyes } = aside(front, { eyes: marked([4, 6, 5, 7], [10, 6, 11, 7]), mouth: [7, 9, 8, 9] });
  assert.ok(at('R').length === 2 && pieces(art, 'R') === 1 && middleOf(at('R')) === eyes, art.join('\n'));
});
test('ears that hang down on both sides of a head keep their straight edges, and the nose and the mouth between them stay under the eyes', () => {
  for (const wide of [1, 2, 3]) {
    const { art, at, eyes, side } = aside(over(HEAD, [...box(0, 3, wide - 1, 10, 'O'), ...box(16 - wide, 3, 15, 10, 'O'), ...looking('K'), NOSE, MOUTH])), ears = over(art, side.eyes.flatMap(([c, r]) => [[c, r, 'KK'], [c, r + 1, 'KK']])).slice(3, 11);
    for (const [side, edge] of [['behind', /^O+/], ['in front', /O+$/]]) assert.equal(new Set(ears.map(row => row.match(edge)?.[0].length)).size, 1, `${wide} wide, ${side}:\n${art.join('\n')}`);
    assert.ok(over2(at('D'), at('R')) && over2(at('R'), [[eyes, 0]]), art.join('\n'));
  }
});
// What lies under the face, and at the ends of its rows, keeps the outline's columns.
const flipped = (list, w = 16) => list.map(([c, r, text]) => [w - c - text.length, r, [...text].reverse().join('')]);
// A head with a body under it, `wide` columns wide, and what is worn on that (its rows from the body's first).
const dressed = (wide, worn = [], face = [...looking('K'), NOSE, MOUTH]) => over([...head('L'), ...rows(9, `${'.'.repeat((16 - wide) / 2)}${'S'.repeat(wide)}${'.'.repeat((16 - wide) / 2)}`)], [...face, ...worn.map(([c, r, text]) => [c, r + 14, text])]);
// A letter's squares from their own first column and row, to compare the shape.
const shapeOf = (art, ch) => { const all = squares(art, ch), [c0, r0] = [0, 1].map(i => Math.min(...all.map(q => q[i]))); return all.map(([c, r]) => [c - c0, r - r0]); };

test('a body under a head isn\'t turned by its face: whatever is worn on it is as whole as in front, on either half', () => {
  const things = { buttons: [[7, 1, 'W'], [7, 3, 'W'], [7, 5, 'W'], [7, 7, 'W']], strap: box(11, 0, 11, 8, 'W'), 'the end of a sash': box(10, 0, 10, 3, 'W'), heart: [[9, 1, 'W.W'], [9, 2, 'WWW'], [10, 3, 'W']], badge: box(10, 2, 11, 3, 'W') };
  for (const wide of [8, 10, 12, 14]) for (const [what, right] of Object.entries(things)) for (const worn of [right, flipped(right)]) {
    if (worn.some(([c, , text]) => c < (16 - wide) / 2 || c + text.length > (16 + wide) / 2)) continue;
    const front = dressed(wide, worn), { art } = aside(front);
    assert.deepEqual(shapeOf(art, 'W'), shapeOf(front, 'W'), `${what} on a body of ${wide}:\n${art.join('\n')}`);
  }
  // One square of its own at every place of it.
  for (const wide of [8, 12, 14]) for (let c = (16 - wide) / 2; c < (16 + wide) / 2; c++) assert.equal(aside(dressed(wide, [[c, 2, 'W']])).at('W').length, 1, `a badge at column ${c} on a body of ${wide}`);
});
test('under a neck, and on a body as wide as its head, that is so too; one round thing with a face is one', () => {
  const belly = got => over2(got.at('W'), got.at('R'));
  const necked = aside(over([...head('L'), ...rows(2, '......LLLL......'), ...rows(8, 'S'.repeat(16))], [...looking('K'), MOUTH, ...box(5, 18, 10, 22, 'W')])), pear = aside(over([...head('S').slice(0, 12), ...rows(8, 'S'.repeat(16)), '.SSSSSSSSSSSSSS.'], [...looking('K'), MOUTH, ...box(5, 13, 10, 18, 'W')]));
  assert.deepEqual([belly(necked), belly(pear)], [false, true], `${necked.art.join('\n')}\n\n${pear.art.join('\n')}`);
  assert.equal(middleOf(necked.at('W')), 6.5, 'the middle of the body, not of the face');
  // A round chin is the head's, so a mouth nobody knows is over it stays under its nose.
  const chin = aside(over([...rows(12, 'L'.repeat(24)), ...[22, 22, 20, 20, 18, ...Array(20).fill(12)].map(n => `${'.'.repeat((24 - n) / 2)}${(n > 12 ? 'L' : 'S').repeat(n)}${'.'.repeat((24 - n) / 2)}`)], [...box(5, 4, 6, 6, 'K'), ...box(17, 4, 18, 6, 'K'), ...box(11, 9, 12, 10, 'D'), ...box(9, 12, 14, 15, 'R')]), { eyes: marked([5, 4, 6, 6], [17, 4, 18, 6]), mouth: null });
  assert.deepEqual([12, 13, 14, 15].map(r => over2(chin.at('R').filter(q => q[1] === r), chin.at('D'))), [true, true, true, true], chin.art.join('\n'));
});
test('a chin under wider ears, hair or a brim is still the face where nobody marked the mouth: nose and mouth stay under the eyes', () => {
  const chin = [...rows(4, '..LLLLLLLLLLLL..'), ...rows(8, '..LLLLLLLLLLLL..'), ...rows(7, '....SSSSSSSS....')], face = [[4, 5, 'KK'], [4, 6, 'KK'], [10, 5, 'KK'], [10, 6, 'KK'], [7, 8, 'DD'], [7, 10, 'RR']];
  const kinds = { ears: [...box(0, 4, 1, 6, 'L'), ...box(14, 4, 15, 6, 'L')], hair: [...box(0, 0, 15, 2, 'B'), ...box(0, 3, 2, 7, 'B'), ...box(13, 3, 15, 7, 'B')], 'a brim': [...box(3, 0, 12, 2, 'G'), [0, 3, 'G'.repeat(16)]] };
  for (const [what, more] of Object.entries(kinds)) for (const mouth of [null, [7, 10, 8, 10]]) {
    const { art, at, eyes } = aside(over(chin, [...more, ...face]), { eyes: marked([4, 5, 5, 6], [10, 5, 11, 6]), mouth });
    assert.deepEqual([at('D').length, at('R').length], [2, 2], what);
    assert.ok(over2(at('D'), at('R')) && over2(at('R'), [[eyes, 0]]), `${what}, ${mouth ? 'marked' : 'not marked'}:\n${art.join('\n')}`);
  }
});
test('brows over the eyes stay two, whatever one of them needs at the end of its row', () => {
  for (const row of [1, 2]) for (const wide of [3, 4]) {
    const { art } = aside(over(HEAD, [...looking('K'), [6 - wide, row, 'D'.repeat(wide)], [10, row, 'D'.repeat(wide)], MOUTH]));
    assert.equal(pieces(art, 'D'), 2, `${wide} wide in row ${row}:\n${art.join('\n')}`);
  }
});
test('what is painted at the round end of a head stays whole: a bow, a flower, a lock of hair, a mole', () => {
  const things = { bow: [[10, 0, 'W.W'], [10, 1, 'WWW'], [10, 2, 'W.W']], flower: [[12, 1, 'W'], [11, 2, 'WPW'], [12, 3, 'W']], 'a lock of hair': [[9, 0, 'WWW'], [10, 1, 'WWW'], [11, 2, 'WW'], [12, 3, 'W']], 'a mole': [[12, 1, 'W']], 'a mole by the chin': [[12, 13, 'W']], 'a drop': [[13, 2, 'W'], [13, 3, 'W']] };
  for (const [what, right] of Object.entries(things)) for (const more of what === 'a lock of hair' ? [right] : [right, flipped(right)]) {
    const front = over(HEAD, [...looking('K'), NOSE, MOUTH, ...more]), { art, eyes } = aside(front), plain = aside(over(HEAD, [...looking('K'), NOSE, MOUTH]));
    for (const ch of ['W', ...(what === 'flower' ? ['P'] : [])]) assert.deepEqual(shapeOf(art, ch), shapeOf(front, ch), `${what}:\n${art.join('\n')}`);
    // The face is the one it has without it.
    assert.deepEqual([eyes, squares(art, 'D'), squares(art, 'R')], [plain.eyes, plain.at('D'), plain.at('R')], what);
  }
});

// ---------- arms that were painted going up ----------
const BLOCK = rows(14, '....GGGGGGGGGG....'), CHIBI = [...rows(8, '...OOOOOOOOOOOO...'), ...rows(6, '.....OOOOOOOO.....')], ROBOT = [...rows(5, '.....GGGGGGGG.....'), '.......GGGG.......', ...rows(8, '....GGGGGGGGGG....')];
const eyesAt = (r, a = 6, b = 10) => ({ how: 'added', style: 'pupil', at: [[a, r], [b, r]], color: COLORS.K }), column = (c, r, text, wide = 1) => [...text].map((ch, i) => [c, r + i, ch.repeat(wide)]);
const twoArms = (body, r, text, eyes) => drawing(over(body, [...column(2, r, text, 2), ...column(14, r, text, 2)]), { colors: COLORS, eyes, arms: marked([2, r, 3, r + text.length - 1], [14, r, 15, r + text.length - 1]) });
const oneArm = (body, more, box, eyes = eyesAt(3, 5, 11)) => drawing(over(body, more), { colors: COLORS, eyes, arms: marked(box) });
const lifts = source => { const { arms } = made(source).body; return [!!arms.lift, !!(arms.right?.lift ?? arms.lift)]; };
const CANDY = [[0, 2, 'RRR'], [0, 3, 'RRR'], [0, 4, 'RRR'], ...column(1, 5, 'KKKK'), [1, 9, 'OOOO']];

test('an arm that lies along the body from its top down hangs, whatever its colors', () => {
  const coat = BLOCK.map(row => row.replaceAll('G', 'S')), belt = BLOCK.map((row, r) => (r === 9 ? row.replaceAll('G', 'R') : row)), shirt = [...rows(6, '....OOOOOOOOOO....'), ...rows(4, '....SSSSSSSSSS....'), ...rows(4, '....OOOOOOOOOO....')], waist = ROBOT.map((row, r) => (r === 8 || r === 9 ? '......GGGGGG......' : row));
  const hanging = {
    'a gray robot with dark arms and gray hands': twoArms(BLOCK, 5, 'DDDDG', eyesAt(2)), 'without eyes': twoArms(BLOCK, 5, 'DDDDG', NONE), 'beside its eyes': twoArms(BLOCK, 3, 'DDDDG', eyesAt(3)),
    'white sleeves, gloves like the coat': twoArms(coat, 5, 'WWWWS', eyesAt(2)), 'three colors': twoArms(BLOCK, 5, 'WDDPG', eyesAt(2)), 'one color': twoArms(BLOCK, 5, 'GGGGG', eyesAt(2)),
    'gloves like the belt': twoArms(belt, 5, 'DDDDR', eyesAt(2)), 'the same without eyes': twoArms(belt, 5, 'DDDDR', NONE), 'bare arms beside a shirt': twoArms(shirt, 6, 'OOOOO', eyesAt(2)), 'a waist between shoulder and hip': twoArms(waist, 6, 'DDDDGG', eyesAt(1)),
    'hands on its hips': drawing(over(ROBOT, [[3, 6, 'D'], [2, 7, 'D'], [1, 8, 'D'], [2, 9, 'D'], [3, 10, 'G'], [14, 6, 'D'], [15, 7, 'D'], [16, 8, 'D'], [15, 9, 'D'], [14, 10, 'G']]), { colors: COLORS, eyes: eyesAt(1), arms: marked([1, 6, 3, 10], [14, 6, 16, 10]) }),
    'beside a ball, from its eyes down': drawing(over(['......GGGGGG......', ...rows(2, '....GGGGGGGGGG....'), ...rows(6, '...GGGGGGGGGGGG...'), '....GGGGGGGGGG....', '......GGGGGG......'], [...column(1, 4, 'DDDDD', 2), [1, 9, 'GGG'], ...column(15, 4, 'DDDDD', 2), [14, 9, 'GGG']]), { colors: COLORS, eyes: eyesAt(4), arms: marked([1, 4, 3, 9], [14, 4, 16, 9]) }),
    'a hand on its belly': drawing(over(BLOCK, [...column(2, 6, 'DDDDP', 2), [4, 10, 'PP'], ...column(14, 6, 'DDDDP', 2), [12, 10, 'PP']]), { colors: COLORS, eyes: eyesAt(2), arms: marked([2, 6, 3, 10], [14, 6, 15, 10]) }),
  };
  for (const [what, source] of Object.entries(hanging)) assert.deepEqual(lifts(source), [false, false], what);
});
test('one that goes up from the body and only touches the head with what it holds is raised', () => {
  const raised = {
    'a lollipop': oneArm(CHIBI, CANDY, [0, 2, 2, 9]), 'without eyes': oneArm(CHIBI, CANDY, [0, 2, 2, 9], NONE), 'a wand right along the head': oneArm(CHIBI, [...column(2, 1, 'RRKKKKKK'), [2, 9, 'OOO']], [2, 1, 2, 9]),
    'beside a body without a neck': oneArm(rows(14, '...OOOOOOOOOOOO...'), [...CANDY.slice(0, 3), ...column(1, 5, 'KKK'), [1, 8, 'OO']], [0, 2, 2, 8]), 'an arm straight up, beside nothing further up': oneArm(CHIBI, [...column(1, 3, 'OOOOO'), [1, 8, 'OOOO']], [1, 3, 2, 8]),
    'a stick straight up past the neck': oneArm(ROBOT, [[2, 0, 'RRR'], [2, 1, 'RRR'], [2, 2, 'RRR'], ...column(3, 3, 'KKKK'), [3, 7, 'G']], [2, 0, 4, 7], eyesAt(2, 6, 11)), 'a small lollipop beside the mouth': oneArm(CHIBI, [[1, 5, 'RR'], [1, 6, 'RR'], ...column(1, 7, 'KK'), [1, 9, 'OOOO']], [1, 5, 2, 9]),
  };
  for (const [what, source] of Object.entries(raised)) assert.equal(lifts(source)[0], true, what);
});
test('told to raise its arms, a robot turns them, hands up', () => {
  const design = made(twoArms(BLOCK, 5, 'DDDDG', eyesAt(2))), look = lookFor(design);
  const hands = arm => { const { px, top } = buildCompanion(design, { armL: arm, armR: arm, legs: 'stand', eyes: 'center', view: 'front', face: 1, outfit: { head: 'none', body: 'none' }, pace: 0, ...shapesOf(design).normal }, 0), rows = tint => px.filter(([c, , tag]) => (c < -5 || c > 4) && look.color(tag, 0, 0, 0).toLowerCase() === tint).map(q => q[1] - top); return [Math.max(...rows(COLORS.G)), Math.max(...rows(COLORS.D))]; };
  const [[hand, arm], [raisedHand, raisedArm]] = ['side', 'up'].map(hands);
  assert.ok(hand > arm && raisedHand < raisedArm && raisedHand < hand, `${hand}, ${arm}, then ${raisedHand}, ${raisedArm}`);
});

// ---------- where ready arms begin ----------
const bars = (...widths) => { const w = Math.max(...widths) + 2; return widths.map(n => `${'.'.repeat(Math.floor((w - n) / 2))}${'B'.repeat(n)}${'.'.repeat(w - n - Math.floor((w - n) / 2))}`); };
// A round body: an ellipse, in every row as wide as `part` says (0 at its top to 1 at its bottom).
const oval = (w, h, part = () => 1) => bars(...Array.from({ length: h }, (_, r) => { const y = (2 * r + 1 - h) / h, n = Math.round(Math.sqrt(1 - y * y) * part((y + 1) / 2) * w / 2) * 2; return Math.max(2, n); }));
const beginAt = (art, kind = 'block') => readyOn(added(drawing(art, { colors: COLORS }), 'front', 'arms', kind), 'front').boxes.arms[0][1];
const usual = high => Math.round(high * 0.45);

test('on a round body, and on one that goes on narrowing to its bottom, ready arms begin where they do on any body', () => {
  const round = {
    'a ball': oval(16, 16), 'a small ball': bars(4, 8, 8, 10, 10, 10, 10, 8, 8, 4), 'an egg': oval(14, 18, t => 0.7 + 0.3 * Math.min(1, t * 1.6)), 'an egg on its tip': oval(14, 18, t => 1 - 0.35 * t), 'an oval': oval(20, 12), 'a tall one': oval(12, 22), 'a drop': oval(14, 18, t => Math.min(1, 0.15 + 1.3 * t)),
    'a heart': bars(10, 14, 14, 14, 12, 12, 10, 8, 6, 4, 2), 'a cone': bars(12, 12, 10, 10, 8, 8, 6, 6, 4, 4, 2), 'a diamond': bars(2, 4, 6, 8, 10, 12, 14, 12, 10, 8, 6, 4, 2), 'a block': bars(...rows(12, 12)),
  };
  for (const [what, art] of Object.entries(round)) assert.equal(beginAt(art), usual(art.length), what);
  assert.equal(beginAt(oval(16, 16)), 7, 'the eighth row');
});
test('under a head they begin at the shoulders: a step, a chin, a neck, a body that is round at the bottom or like a V', () => {
  const head = [8, 12, 12, 12, 12, 12, 12];
  for (const [what, [row, art]] of Object.entries({
    'a step': [7, bars(...head, 8, 8, 8, 8, 8)], 'a step of one square': [7, bars(...head, 10, 10, 10, 10, 10)], 'round at the bottom': [7, bars(...head, 8, 8, 8, 8, 6, 4)], 'like a V': [6, bars(10, 14, 14, 14, 14, 14, 10, 10, 8, 8, 6, 6)],
    'a chin': [7, bars(8, 12, 12, 12, 12, 12, 10, 8, 8, 8, 8, 8)], 'a neck': [6, bars(10, 10, 10, 10, 10, 4, 8, 8, 8, 8, 8, 8)], 'a mushroom': [6, bars(6, 12, 16, 16, 16, 16, 6, 6, 6, 6, 6)],
  })) assert.equal(beginAt(art), row, what);
});
test('on a body that is split they begin over that, or beside all of it, never both on one piece', () => {
  const pieces = (...all) => all.map(([leg, gap]) => { const one = 'B'.repeat(leg), out = '.'.repeat((14 - 2 * leg - gap) / 2); return `${out}${one}${'.'.repeat(gap)}${one}${out}`; });
  const split = {
    'a tooth': [7, [...bars(10, 12, 12, 12, 12, 10, 10), ...pieces([4, 2], [3, 4], [2, 6])]], 'a jellyfish': [6, [...bars(6, 10, 12, 12, 12, 10), ...Array(6).fill('...B.B..B.B...')]],
    'legs nobody framed': [7, [...bars(12, 12, 12, 12, 12, 12, 12), ...Array(5).fill(pieces([4, 4])[0])]],
    // (These are split from higher up than arms begin: there they're beside all of it.)
    'a ring': [7, [...bars(8, 12, 12), ...Array(5).fill(pieces([3, 6])[0]), ...bars(12, 12, 8)]], 'a thin ring': [7, [...bars(8, 12), ...Array(8).fill(pieces([2, 8])[0]), ...bars(12, 8)]],
  };
  for (const [what, [at, art]] of Object.entries(split)) for (const kind of ['block', 'thin']) {
    const source = added(drawing(art, { colors: COLORS }), 'front', 'arms', kind), [left, right] = readyOn(source, 'front').boxes.arms, row = source.front.art[left[1]];
    assert.ok(left[1] < at && right[1] === left[1], `${what}, ${kind}: over row ${at}, not at ${left[1]}`);
    assert.ok(left[2] < row.indexOf('B') && right[0] > row.lastIndexOf('B'), `${what}, ${kind}: ${left} and ${right} beside ${row}`);
  }
  // A tail that goes up beside a body is no other half of it: both arms are on the body.
  const tail = [...Array(6).fill('BBBBB......BB.'), ...Array(2).fill('BBBBBBBBBBBBB.')];
  for (const kind of ['block', 'thin']) {
    const source = added(drawing(tail, { colors: COLORS }), 'front', 'arms', kind), [left, right] = readyOn(source, 'front').boxes.arms, first = source.front.art[0].indexOf('B');
    assert.deepEqual([left[2], right[0]], [first - 1, first + 5], `a tail, ${kind}`);
  }
  // Two ears at the top are no split, and nor is a chimney beside the top of a roof.
  const cat = bars(12, 12, 12, 12, 12, 12, 8, 8, 8, 8, 8), ears = ['.BB........BB.', '.BB........BB.'], chimney = ['.........BB...', '......BB.BB...'];
  assert.deepEqual([ears, chimney].map(over => beginAt([...over, ...cat])), [ears, chimney].map(over => beginAt(cat) + 2));
});
test('on a bowl, a bulb and a balloon, which get narrower bit by bit, they begin where they do on any body', () => {
  for (const [what, art] of Object.entries({ 'a bowl': bars(18, 18, 18, 16, 14, 10, 10), 'a bulb': bars(6, 10, 12, 14, 14, 14, 14, 12, 10, 8, 6, 6, 6, 4), 'a balloon': bars(6, 10, 12, 14, 14, 14, 14, 12, 10, 6, 2, 4) })) assert.equal(beginAt(art), usual(art.length), what);
});
