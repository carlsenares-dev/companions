// A companion as it stands at rest, as a grid of letters (engine/standing.js).
//   node --test tools/standing.test.mjs                200 made ones by chance
//   DRAWINGS=5000 node --test tools/standing.test.mjs  more of them
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { limbColors } from '../engine/arms.js';
import { asDrawing } from '../engine/block.js';
import { figureOf, standingFigure } from '../engine/standing.js';
import { PAINT_LETTERS } from '../engine/design-check.js';
import { build } from '../maker/plans/free.js';
import { anySource, anyWalker, atRest } from './lib/drawn-sources.mjs';

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const ours = read('companions/index.json').map(id => read(`companions/${id}/design.json`)), VIEWS = ['front', 'side'];
const made = Array.from({ length: Number(process.env.DRAWINGS) || 200 }, (_, seed) => (seed % 2 ? anySource : anyWalker)(seed)).flatMap(source => { const { design } = build(source); return design ? [{ design, source }] : []; });
const hexes = ({ art, colors }) => art.map(row => [...row].map(ch => (ch === '.' ? null : colors[ch])));
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };

// One with a bit of everything: eyes the engine draws, arms with a drawing, a stick in one hand, legs, a cape, something
// that hangs behind its body where nobody sees it, and from the side a tail.
const palette = { K: '#208040', g: '#ff9ac0', t: '#a06020', h: '#30c0c0', s: '#806040', c: '#c02020' };
const whole = (more = {}) => ({ name: 'Test', items: { stick: { art: ['s', 's', 's', 's', 's'], grip: [0, 3] } }, body: {
  kind: 'art', palette, art: ['.KKKK.', 'KKKKKK', 'KKKKKK', 'KgKKgK', '.KKKK.'], eyes: { style: 'pupil', at: [[1, 1], [3, 1]], color: '#1a1a1a' }, behind: [[-1, 1, ['cc', 'cc', 'cc']]],
  arms: { style: 'block', row: 3, width: 1, length: 2, color: '#10602c', grip: 'stick', art: ['t', 'g'] }, legs: { cols: [1, 4], length: 2, color: '#0a3018' }, hanging: { parts: [{ at: [2, 3], art: ['hh', 'hh'] }] },
  side: { art: ['.KKK.', 'KKKKK', 'KKKKK', 'KKKgK', '.KKK.'], eyes: [[3, 1]], legs: [1, 3], armCol: 2, tail: { art: ['t', 't'], at: [0, 2], angle: 90 } }, ...more } });
// One with nothing but a drawing.
const plain = (art, colors, more = {}) => ({ name: 'Test', body: { kind: 'art', art, palette: colors, eyes: { style: 'none', at: [] }, legs: { style: 'none', length: 0 }, ...more } });

test('its whole figure, square by square, with what each part of it shows', () => {
  assert.deepEqual(standingFigure(whole(), 'front'), {
    art: ['.....AAAA.....', '...BACCCCA....', '...BACDDCA....', '...EAFAAFAE...', '...F.AAAAGFGGG', '.....H..H.....', '.....H..H.....'],
    colors: { A: '#208040', B: '#c02020', C: '#ffffff', D: '#1a1a1a', E: '#a06020', F: '#ff9ac0', G: '#806040', H: '#0a3018' },
    follows: { A: 'K', B: 'c', E: 't', F: 'g', G: 's', H: 'legs' },
    parts: { eyes: [[[5, 1], [6, 1], [5, 2], [6, 2]], [[7, 1], [8, 1], [7, 2], [8, 2]]], arms: [[[3, 3], [3, 4]], [[10, 3], [9, 4], [10, 4], [11, 4], [12, 4], [13, 4]]],
      legs: [[[5, 5], [5, 6]], [[8, 5], [8, 6]]], tail: [], hanging: [] },
    under: 2,
  });
  const side = standingFigure(whole(), 'side');
  assert.deepEqual(side.art, ['..AAA..', '.AAABB.', 'CAAABD.', '.AACEA.', '..FEFFF', '..G.G..', '..G.G..']);
  assert.deepEqual(side.parts.tail, [[[0, 2]]]);                             // (its other square is behind the body)
  assert.equal(side.parts.eyes.length, 1);
});

test('the drawing\'s middle is its middle, and it is no larger than it has to be', () => {
  for (const { design } of [...ours.map(design => ({ design: asDrawing(design) })), ...made]) for (const view of VIEWS) {
    const figure = standingFigure(design, view), main = view === 'side' ? design.body.side?.art : design.body.art;
    if (!figure) continue;
    const { art } = figure, w = art[0].length, full = c => art.some(row => row[c] !== '.');
    assert.ok(art.every(row => row.length === w) && w <= 48 && art.length <= 48);
    assert.equal(w % 2, main[0].length % 2, `${design.id} ${view}`);
    assert.ok((/[^.]/.test(art[0]) || art.length === 2) && /[^.]/.test(art.at(-1)) && (full(0) || full(w - 1) || w <= 5), `${design.id} ${view}`);
    assert.ok(w >= 4 && art.length >= 2, 'nothing the engine would stretch');
  }
});

test('made ones by chance: what the engine draws, in both views, with their colors or without', () => {
  let seen = 0;
  for (const { design, source } of made) for (const view of VIEWS) for (const colors of [undefined, source.colors]) {
    const figure = standingFigure(design, view, { colors });
    if (!figure) continue;
    const rows = hexes(figure), left = Math.min(...rows.flatMap(row => row.flatMap((hex, c) => (hex ? [c] : [])))), got = new Map();
    rows.forEach((row, r) => row.forEach((hex, c) => { if (hex) got.set(`${c - left},${r}`, hex.toLowerCase()); }));
    const wanted = atRest(design, view), few = Object.keys({ ...colors, ...figure.colors }).length < (colors ? 64 : 32);   // (all have a letter)
    assert.deepEqual([...got.keys()].sort(), [...wanted.keys()].sort());
    // (Of the arm behind its body the other function only says that it's a darker one.)
    if (few) { seen++; for (const [at, hex] of wanted) if (hex[0] === '#') assert.equal(got.get(at), hex); }
  }
  assert.ok(seen > made.length, `${seen} compared`);
});

test('ours: every letter has its color, every part its squares, and none is in two', () => {
  const without = [];
  for (const design of ours) for (const view of VIEWS) {
    const figure = standingFigure(design, view), name = `${design.id} ${view}`;
    if (!figure) { without.push(name); continue; }
    const { art, colors, follows, parts, under } = figure, letters = new Set(art.join('').replaceAll('.', ''));
    assert.deepEqual([...letters], Object.keys(colors), name);
    assert.deepEqual([...letters], [...PAINT_LETTERS].slice(0, letters.size), name);
    assert.ok(letters.size <= 32 && Object.values(colors).every(color => /^#[0-9a-f]{6}$/.test(color)), name);
    const { body } = asDrawing(design);
    for (const [ch, letter] of Object.entries(follows)) assert.equal({ ...body.palette, ...limbColors(body) }[letter].slice(0, 7).toLowerCase(), colors[ch], `${name} ${ch}`);
    const all = Object.values(parts).flat(2).map(String);
    assert.equal(new Set(all).size, all.length, name);
    assert.ok(Object.values(parts).flat(2).every(([c, r]) => art[r][c] !== '.') && Object.values(parts).flat().every(part => part.length), name);
    if (design.body.legs?.style !== 'none') assert.ok(under >= 0 && under <= 5, name);
    if (design.body.eyes.style !== 'none') assert.ok(parts.eyes.length, name);
  }
  assert.deepEqual(without, [...['glyph'].map(id => `${id} side`), ...['chrome', 'terminal', 'explorer', 'recycle-bin', 'paint', 'spotify', 'discord', 'clock', 'firefox', 'dino'].map(id => `${id} side`)]);
});

test('nothing of a moment: no blink, no flicker, no step of its idle animation, no clock\'s hands, no other size', () => {
  const art = ['KaaK', 'KbbK', 'KKKK'], colors = { K: '#208040', a: '#ff0000', b: '#0000ff', x: '#ffffff' }, still = standingFigure(plain(art, colors), 'front');
  const moving = { blink: { letter: 'a', off: 'x', period: 1 }, flicker: { every: 1, frames: [{ b: 'x' }] }, hands: { at: [1, 1], letter: 'x', hour: 1, minute: 2 }, cycle: { variants: ['up', ''], every: 100 }, variants: { up: { art: ['xxxx', 'xxxx', 'xxxx'] } }, sized: { '4x3': { art: ['xxxx', 'xxxx', 'xxxx'] } } };
  assert.deepEqual(standingFigure(plain(art, colors, moving), 'front'), still);
});

test('a limb the engine turns takes the squares it covers by more than half', () => {
  // (Hanging from its shoulder, two squares wide and four long, and turned: by a quarter it lies on its side.)
  const at = angle => figureOf(whole({ arms: { style: 'block', row: 1, width: 2, length: 4, color: '#10602c', angle } }), 'front').parts.arms.map(part => part.length);
  for (const angle of [0, Math.PI / 2, Math.PI]) for (const n of at(angle)) assert.ok(n >= 4 && n <= 8, `${angle}: ${n}`);
  for (const angle of [0.3, 0.6, 1, 1.3]) for (const n of at(angle)) assert.ok(n >= 5 && n <= 9, `${angle}: ${n}`);
});

test('two letters of the design with one color stay two, a see-through color is the solid one', () => {
  const { art, colors, follows } = standingFigure(plain(['Kabc', 'Kabc'], { K: '#208040', a: '#FF0000', b: '#ff0000', c: '#0000ff80', x: '#123456' }), 'front');
  assert.deepEqual({ art, colors, follows }, { art: ['ABCD', 'ABCD'], colors: { A: '#208040', B: '#ff0000', C: '#ff0000', D: '#0000ff' }, follows: { A: 'K', B: 'a', C: 'b', D: 'c' } });
  assert.deepEqual(standingFigure(plain(['KzzK', 'KKKK'], { K: '#208040', z: '#ff000000' }), 'front').art, ['A..A', 'AAAA']);
});

test('a limb has a letter of its own beside one of the drawing with its color, for each color that has a name', () => {
  const arm = { style: 'block', row: 0, width: 1, length: 2, color: '#208040' }, legs = { style: 'block', cols: [1, 4], width: 1, length: 2, color: '#208040', foot: '#a06020' }, body = Array(3).fill('KKKKKK');
  const got = (more, given) => { const { art, follows } = standingFigure(plain(body, { K: '#208040' }, { legs, ...more }), 'front', given); return [art.at(-1), art.at(-2), follows]; };
  assert.deepEqual(got({}), ['.C..C.', '.B..B.', { A: 'K', B: 'legs', C: 'feet' }]);
  assert.deepEqual(got({ arms: { ...arm, sleeve: 1, hand: '#a06020', right: { hand: '#c02020' } } })[2], { A: 'arms', B: 'K', C: 'armsR', D: 'hands', E: 'handsR', F: 'legs', G: 'feet' });
  // With colors given it is one letter, and it follows what has the most squares.
  assert.deepEqual(got({}, { colors: { Z: '#208040' } }), ['.A..A.', '.Z..Z.', { Z: 'K', A: 'feet' }]);
  // With too few letters those go first whose color is there twice: none is lost.
  const colors = Object.fromEntries([...PAINT_LETTERS].slice(0, 31).map((ch, i) => [ch, `#${(i * 70001 + 9000).toString(16).padStart(6, '0')}`])), { art, colors: all, follows } = standingFigure(plain([Object.keys(colors).join('') + 'A', ...Array(3).fill('A'.repeat(32))], colors, { legs: { style: 'block', cols: [1, 4], width: 1, length: 3, color: colors.A, foot: '#ffffff' } }), 'front');
  assert.deepEqual([Object.keys(all).length, new Set(Object.values(all)).size, Object.values(follows).includes('legs'), all[art.at(-1)[1]]], [32, 32, false, '#ffffff']);
});

test('with colors given: the first letter that has it, a new color the first free letter', () => {
  const design = plain(['Kabb', 'Kacc'], { K: '#208040', a: '#FF0000', b: '#ff0000', c: '#0000ff' });
  assert.deepEqual(standingFigure(design, 'front', { colors: { A: '#111111', z: '#FF0000', m: '#ff0000', C: '#208040' } }), {
    art: ['Cmmm', 'CmBB'], colors: { C: '#208040', m: '#ff0000', B: '#0000ff' }, follows: { C: 'K', m: 'a', B: 'c' }, parts: { eyes: [], arms: [], legs: [], tail: [], hanging: [] }, under: 0,
  });
  // (The letter a square follows is one that stays what it is, if there is such a one: not one of an eye that shuts.)
  assert.deepEqual(standingFigure({ ...design, body: { ...design.body, eyes: { style: 'none', at: [], closed: { b: 'K' } } } }, 'front', { colors: { m: '#ff0000' } }).follows.m, 'a');
  // One of `later` only when no other is free.
  const given = { A: '#111111', m: '#ff0000', C: '#208040' }, blue = later => { const { colors } = standingFigure(design, 'front', { colors: given, later }); return Object.keys(colors).find(ch => colors[ch] === '#0000ff'); };
  assert.deepEqual([blue(['B', 'D']), blue(['A', 'Z']), blue([...PAINT_LETTERS])], ['E', 'B', 'B']);
});

test('more colors than there are letters: those with the fewest squares take the nearest of the others', () => {
  const gray = n => `#${(n * 3 + 16).toString(16).padStart(2, '0').repeat(3)}`, letters = [...PAINT_LETTERS], many = Object.fromEntries(letters.slice(0, 40).map((ch, i) => [ch, gray(i)]));
  // (Each has two squares, the eight in the middle one.)
  const art = [letters.slice(0, 40).join(''), letters.slice(0, 40).map((ch, i) => (i >= 16 && i < 24 ? 'A' : ch)).join('')];
  const figure = standingFigure(plain(art, many), 'front'), [first] = hexes(figure);
  assert.equal(Object.keys(figure.colors).length, 32);
  assert.deepEqual(first.slice(0, 16), Object.values(many).slice(0, 16));
  assert.deepEqual(first.slice(16, 24), [...Array(4).fill(gray(15)), ...Array(4).fill(gray(24))]);
  // With colors given there are 64: here none is free any more.
  const full = Object.fromEntries(letters.map((ch, i) => [ch, gray(i)])), taken = standingFigure(plain(['KKKK', 'KKKK'], { K: '#ff0000' }), 'front', { colors: full });
  assert.equal(Object.keys(taken.colors).length, 1);
  assert.ok(Object.values(full).includes(Object.values(taken.colors)[0]));
});

test('painted eyes are the squares that change, one eye for each spot', () => {
  const eyes = { style: 'none', at: [], closed: { e: 'K' }, gaze: { left: { f: 'K' }, right: {} } }, colors = { K: '#208040', e: '#111111', f: '#eeeeee', m: '#111111' };
  const { parts } = standingFigure(plain(['KKKKKKK', 'KefKefK', 'KKKKKKK', 'KKmmmKK'], colors, { eyes }), 'front');
  assert.deepEqual(parts.eyes, [[[1, 1], [2, 1]], [[4, 1], [5, 1]]]);
  // What changes around an eye of the engine's belongs to it.
  const both = standingFigure(plain(['KKKKKKKK', 'KeKKKKKK', 'KKKKKKKK', 'KKKKKKKK'], colors, { eyes: { ...eyes, style: 'pupil', at: [[2, 1], [5, 1]] } }), 'front');
  assert.deepEqual(both.parts.eyes, [[[1, 1], [2, 1], [3, 1], [2, 2], [3, 2]], [[5, 1], [6, 1], [5, 2], [6, 2]]]);
});

test('how far below its drawing it reaches: with legs, with arms, not with what hangs from it', () => {
  const under = body => VIEWS.map(view => standingFigure(plain(['KKKK', 'KKKK', 'KKKK'], { K: '#208040', h: '#30c0c0' }, { side: { art: ['KKKK', 'KKKK', 'KKKK'], eyes: [], legs: [1, 2] }, ...body }), view).under);
  assert.deepEqual(under({}), [0, 0]);
  assert.deepEqual(under({ legs: { cols: [0, 3], length: 4, color: '#0a3018' } }), [4, 4]);
  const floats = { style: 'none', length: 2 };
  assert.deepEqual(under({ legs: floats }), [0, 0]);
  for (const long of [1, 2, 3, 9]) assert.deepEqual(under({ legs: floats, art: ['KKKK', 'KKKK', '....'], side: { art: ['KKKK', 'KKKK', '....'], eyes: [], legs: [] }, hanging: { parts: [{ at: [1, 1], art: Array(long).fill('h') }] } }), long > 1 ? [0, 0] : [-1, -1], `${long}`);
});

test('none for a block that doesn’t say how large it stands, for a view without a drawing, with nothing to see, or too large', () => {
  assert.equal(standingFigure({ body: { kind: 'block' } }, 'front'), null);
  assert.equal(standingFigure(plain(['KK'], { K: '#208040' }), 'side'), null);
  assert.equal(standingFigure(plain(['KK'], { K: '#20804000' }), 'front'), null);
  const large = plain(Array(48).fill('K'.repeat(48)), { K: '#208040' });
  assert.equal(standingFigure(large, 'front').art.length, 48);
  assert.equal(standingFigure({ ...large, body: { ...large.body, legs: { cols: [3], length: 1, color: '#0a3018' } } }, 'front'), null);
});

test('the design isn\'t changed', () => {
  for (const design of [whole(), ...ours, ...made.slice(0, 40).map(one => one.design)]) { frozen(design); for (const view of VIEWS) standingFigure(design, view); }
});
