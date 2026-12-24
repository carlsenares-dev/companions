// Coloring a companion, without a screen (maker/coloring.js): its rules on a small companion and on ours, and random runs
// of everything a person can do.
//   node --test tools/coloring.test.mjs          RUNS=5000 for more random runs, SEED=7 for others
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asDrawing } from '../engine/block.js';
import { lightness } from '../engine/color.js';
import { PAINT_LETTERS, cleanDesign } from '../engine/design-check.js';
import { drawingOf, squareColor } from '../engine/drawings.js';
import { cleanOwnSkin, skinParts, writeSkin } from '../engine/own-file.js';
import { fitSkin } from '../engine/own-skin.js';
import { SKINS, lookFor, skinsFor } from '../engine/skins.js';
import { openColoring } from '../maker/coloring.js';

const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8'));
// (Frozen: whoever writes to a design fails here.)
const DESIGNS = new Map(read('index.json').map(name => [name, frozen(read(`${name}/design.json`))]));
const ID = 'my-000000000001', PINK = '#ff5fa2', GOLD = '#ffe08a', INKY = '#101418', TEAL = '#1fa3a0';

// ---------- a small companion ----------
const FRONT = ['..HHHHHH..', '..HEHHEH..', '..HHMMHH..', '..BBBBBB..', '.ABBWWBBA.', '.ABBWWBBA.', '..BBBBBB..', '..F....F..'];
// (So much like the front that its paint finds its place there. Most of ours differ more: see SIDEWAYS.)
const SIDE = ['..HHHHHH..', '..HHHHEH..', '..HHMMHH..', '..BBBBBB..', '.ABBWWBB..', '.ABBWWBB..', '..BBBBBB..', '..F....F..'];
const SIDEWAYS = ['..HHHHH.', '..HHHEH.', '..HHHHM.', '..BBBBB.', '..BABBB.', '..BABBB.', '..BBBBB.', '...F.F..'];
const swap = (rows, r, row) => rows.map((old, i) => (i === r ? row : old));
const SHUT = swap(FRONT, 1, '..HMHHMH..'), WIDE = swap(FRONT, 2, '..HMMMMH..'), SIDE_SHUT = swap(SIDE, 1, '..HHHHMH..');
// The same letters, but nothing is where it was.
const other = rows => rows.map((row, r) => [...row].map((ch, c) => (ch === '.' ? '.' : 'HEMBAWF'[(3 * c + 5 * r + c * r) % 7])).join(''));
const PALETTE = { H: '#a03020', E: '#101010', M: '#701818', B: '#3060a0', A: '#204070', W: '#f0f0f0', F: '#303030', Z: '#445566' };
const looksOf = looks => Object.fromEntries(Object.entries(looks).map(([look, art]) => [look, { art }]));
const small = ({ front = FRONT, side = SIDE, looks = { shut: SHUT, wide: WIDE, bat: other(FRONT) }, sideLooks = { shut: SIDE_SHUT }, body = {}, ...more } = {}) => frozen({ id: 'somebody', name: 'Somebody', colors: {},
  body: { kind: 'art', palette: PALETTE, main: 'B', eyes: { style: 'none', at: [] }, legs: { style: 'block', color: '#223344' }, art: front, ...body,
    variants: looksOf(looks), side: { art: side, eyes: [], variants: looksOf(sideLooks) } }, ...more });

const open = (design, more) => openColoring(design, { id: ID, name: 'Sunset', ...more });
const at = (coloring, name) => coloring.drawings().find(one => one.key === name);
const states = coloring => Object.fromEntries(coloring.drawings().map(one => [one.key, one.state]));
// The places of those letters in a drawing.
const placesOf = (on, letters) => on.flatMap((row, r) => [...row].flatMap((ch, c) => (letters.includes(ch) ? [[c, r]] : [])));
// A drawing's colors by what is painted on it: "." where nothing is.
const paintOn = (coloring, name) => { const { ink } = at(coloring, name), { colors } = coloring.worn().ink; return ink && ink.map(row => [...row].map(ch => colors[ch] ?? ch)); };
const all = coloring => JSON.stringify([coloring.drawings(), coloring.worn(), coloring.result()]);
// What is seen on a drawing: every square's color, as a move or the preview shows it.
function seen(design, coloring, name) {
  const worn = { ...design, skins: { ...design.skins, [ID]: coloring.worn() } }, look = lookFor(worn, ID), on = at(coloring, name).on;
  return on.map((row, r) => [...row].map((ch, c) => (ch === '.' ? null : squareColor({ design: worn, look }, name, c, r, 0)?.toLowerCase())));
}
// It can be kept, comes out of the file as it went in, and the engine takes what is worn.
function keeps(coloring, design, what) {
  const skin = coloring.result();
  assert.ok(!skin.problem, `${what}: ${skin.problem}`);
  assert.deepEqual(cleanOwnSkin(structuredClone(skin)), { skin, left: false }, what);
  const { body: { edged, ...body }, ...rest } = asDrawing(design);           // (of a block: with the drawing there is of it)
  const { design: out, notes } = cleanDesign({ ...rest, body, skins: { [ID]: coloring.worn() } }, { made: false });
  assert.deepEqual([notes.filter(({ path }) => path.startsWith('skins')), out.skins[ID]], [[], coloring.worn()], what);
  return skin;
}

// ---------- the rules, on the small one ----------
test('as it is: everything follows, nothing is kept plain, and there is nothing to keep', () => {
  const coloring = open(small());
  assert.deepEqual(states(coloring), { front: 'painted', 'front.shut': 'follows', 'front.wide': 'follows', 'front.bat': 'follows', side: 'follows', 'side.shut': 'follows' });
  assert.ok(coloring.drawings().every(({ on, ink }) => ink.join('') === '.'.repeat(on.join('').length)));
  assert.deepEqual([coloring.result(), coloring.can(), coloring.moving, coloring.lost, coloring.another], [{ problem: 'unchanged' }, { undo: false, redo: false }, false, [], false]);
  // Only what the person wants plain is kept so.
  assert.equal(coloring.setPlain('front.wide', true), true);
  const { drawings } = keeps(coloring, small(), 'one plain');
  assert.deepEqual(Object.keys(drawings).filter(name => drawings[name].plain), ['front.wide']);
  // Painted and taken back is as if nothing had been.
  coloring.undo();
  coloring.paint('front', [[4, 4]], PINK); coloring.paint('front', [[4, 4]], null);
  coloring.paint('side.shut', [[3, 3]], PINK); coloring.paint('side.shut', [[3, 3]], null);
  assert.deepEqual([states(coloring)['side.shut'], coloring.result()], ['painted', { problem: 'unchanged' }]);
});

test('a stroke on the front reaches what follows, as fitSkin says; undo takes it back everywhere', () => {
  const design = small(), coloring = open(design), before = all(coloring);
  assert.equal(coloring.paint('front', [[2, 3], [3, 3], [4, 3], [0, 0], [99, 2], [3, -1]], PINK), true);
  assert.deepEqual(states(coloring), { front: 'painted', 'front.shut': 'follows', 'front.wide': 'follows', 'front.bat': 'unsure', side: 'follows', 'side.shut': 'follows' });
  const { ink } = at(coloring, 'front'), fitted = fitSkin({ id: ID, name: '', palette: {}, colors: {}, inks: { A: PINK }, drawings: { front: { on: FRONT, ink } } }, design).skin.ink.drawings;
  for (const { key: name, ink: got } of coloring.drawings()) assert.deepEqual(got, fitted[name] ?? null, name);
  assert.deepEqual([ink[3], at(coloring, 'front.shut').ink[3], ink[0]], ['..AAA.....', '..AAA.....', '..........'], 'empty squares and those outside are passed over');
  const skin = keeps(coloring, design, 'one stroke');
  assert.deepEqual([skin.drawings['front.bat'], skin.inks], [{ on: other(FRONT), plain: true }, { A: PINK }]);
  assert.deepEqual([coloring.can(), coloring.undo(), all(coloring) === before, coloring.redo(), coloring.can()], [{ undo: true, redo: false }, true, true, true, { undo: true, redo: false }]);
});

test('what changes nothing is no step', () => {
  const coloring = open(small());
  coloring.paint('front', [[3, 3]], PINK);
  for (const nothing of [() => coloring.paint('front', [[3, 3]], PINK.toUpperCase()), () => coloring.paint('front', [[0, 0]], GOLD), () => coloring.paint('front', [], GOLD), () => coloring.paint('front', [[3, 3]], 'red'),
    () => coloring.paint('front', [[3, 3]], '#ff5fa280'), () => coloring.paint('front.gone', [[3, 3]], GOLD), () => coloring.paint('front', [[4, 3]], null), () => coloring.paint('side', [[3, 0]], null),
    () => coloring.choose(['Q', 'eye', 'arms', 'constructor'], PINK), () => coloring.choose(['H'], null), () => coloring.choose([], PINK), () => coloring.choose(['H'], 'red'), () => coloring.setPlain('front.shut', false), () => coloring.setPlain('__proto__', true),
    () => coloring.colorToo('front.shut'), () => coloring.colorToo('front'), () => coloring.colorToo('gone'), () => coloring.rename('Sunset '), () => coloring.rename(' \u200b '), () => coloring.redo()]) {
    const before = all(coloring);
    assert.deepEqual([nothing(), all(coloring) === before], [false, true], `${nothing}`);
  }
  assert.deepEqual([coloring.undo(), coloring.undo()], [true, false]);
});

test('a stroke goes on into painted drawings, only where the paint was the same: a correction stays', () => {
  const coloring = open(small()), body = placesOf(FRONT, 'B');
  coloring.paint('front', body, PINK);
  coloring.paint('front.shut', [[2, 3]], INKY);                           // a correction on a look: it's painted now
  coloring.setPlain('front.wide', true);
  coloring.paint('front', [[2, 3], [3, 3]], GOLD);
  assert.deepEqual([at(coloring, 'front').ink[3], at(coloring, 'front.shut').ink[3]].map(row => [...row].map(ch => coloring.worn().ink.colors[ch] ?? ch).slice(2, 5)),
    [[GOLD, GOLD, PINK], [INKY, GOLD, PINK]]);
  assert.deepEqual([states(coloring)['front.wide'], at(coloring, 'front.wide').ink], ['plain', null]);
  // One undo takes the whole stroke back.
  coloring.undo();
  assert.deepEqual(paintOn(coloring, 'front.shut')[3].slice(2, 5), [INKY, PINK, PINK]);
  // An eraser is a stroke, too.
  coloring.paint('front', body, null);
  assert.deepEqual([paintOn(coloring, 'front.shut')[3].slice(2, 5), at(coloring, 'front').ink.join('').replaceAll('.', '')], [[INKY, '.', '.'], '']);
});

test('one square that is several in another drawing: each is compared by itself', () => {
  // Twice as wide: each of its squares is there twice.
  const wide = FRONT.map(row => [...row].map(ch => ch + ch).join('')), coloring = open(small({ looks: { broad: wide }, body: { variants: {} } }));
  coloring.paint('front', placesOf(FRONT, 'BAWHEMF'), PINK);
  if (states(coloring)['front.broad'] === 'unsure') coloring.colorToo('front.broad');
  coloring.paint('front.broad', [[8, 4]], INKY);
  const before = paintOn(coloring, 'front.broad');
  coloring.paint('front', [[4, 4]], GOLD);
  const after = paintOn(coloring, 'front.broad'), changed = after.flatMap((row, r) => row.flatMap((color, c) => (color === before[r][c] ? [] : [[c, r, color]])));
  assert.ok(changed.every(([, , color]) => color === GOLD));
  assert.equal(after[4][8], INKY);
});

test('from the side into the drawings of the side, from a look into its group, never into a main drawing', () => {
  const design = small({ body: { cycle: { variants: ['', 'shut', 'wide'], ms: 200 } } }), coloring = open(design), looks = ['front.shut', 'front.wide', 'side.shut'];
  assert.deepEqual(at(coloring, 'front.shut').group, ['front', 'front.shut', 'front.wide']);
  coloring.paint('front', placesOf(FRONT, 'B'), PINK);
  for (const name of [...looks, 'side']) coloring.paint(name, [[4, 0]], INKY);                    // (all painted now)
  const row = name => paintOn(coloring, name)[3].slice(2, 7);
  const [front, shut, wide, side, sideShut] = ['front', ...looks.slice(0, 2), 'side', 'side.shut'].map(row);
  coloring.paint('side', [[3, 3]], GOLD);
  assert.deepEqual([row('front'), row('front.shut'), row('front.wide')], [front, shut, wide], 'nothing in front');
  assert.deepEqual([row('side'), row('side.shut')], [side, sideShut].map(colors => colors.with(1, GOLD)));
  coloring.undo();
  coloring.paint('front.shut', [[3, 3]], TEAL);
  assert.deepEqual([row('front'), row('front.shut'), row('front.wide'), row('side')], [front, shut.with(1, TEAL), wide.with(1, TEAL), side]);
});

test('the first stroke on the side keeps what was seen there and ends its following; undo makes it follow again', () => {
  const design = small(), coloring = open(design);
  coloring.paint('front', placesOf(FRONT, 'B'), PINK);
  const before = seen(design, coloring, 'side'), proposal = at(coloring, 'side');
  assert.equal(proposal.state, 'follows');
  coloring.paint('side', [[2, 0]], GOLD);
  assert.deepEqual([at(coloring, 'side').state, seen(design, coloring, 'side')], ['painted', before.map((row, r) => (r ? row : row.with(2, GOLD)))]);
  coloring.choose(['W'], INKY);                                             // (something else in between)
  coloring.paint('front', [[3, 6]], TEAL);
  coloring.undo(); coloring.undo(); coloring.undo();
  assert.deepEqual(at(coloring, 'side'), proposal);
  coloring.paint('front', placesOf(FRONT, 'H'), GOLD);
  assert.ok(at(coloring, 'side').ink.join('').length > 0 && paintOn(coloring, 'side')[0].includes(GOLD), 'it follows again');
});

test('a stroke where plain colors show: they become its paint, and nothing else changes for the eye', () => {
  const design = small(), coloring = open(design);
  coloring.paint('front', placesOf(FRONT, 'BWH'), PINK);
  coloring.paint('front', placesOf(FRONT, 'W'), GOLD);
  coloring.choose(['H'], TEAL);
  for (const name of ['front.bat', 'front.wide']) {
    if (name === 'front.wide') coloring.setPlain(name, true);
    assert.deepEqual([states(coloring)[name], at(coloring, name).ink], [name === 'front.wide' ? 'plain' : 'unsure', null]);
    const before = seen(design, coloring, name);
    assert.ok(before.flat().includes(PINK) && before.flat().includes(TEAL), 'the colors of its letters');
    coloring.paint(name, [[3, 0]], INKY);
    assert.deepEqual([states(coloring)[name], seen(design, coloring, name)], ['painted', before.map((row, r) => (r ? row : row.with(3, INKY)))], name);
  }
  keeps(coloring, design, 'painted over plain colors');
});

test('plain colors: only there, and what was hidden comes back; it gives others nothing meanwhile', () => {
  const coloring = open(small());
  coloring.paint('front', placesOf(FRONT, 'B'), PINK);
  coloring.paint('front.shut', [[4, 4]], GOLD);
  const painted = at(coloring, 'front.shut');
  coloring.setPlain('front.shut', true);
  assert.deepEqual([at(coloring, 'front.shut').state, at(coloring, 'front.wide').state], ['plain', 'follows']);
  coloring.paint('front', [[3, 3]], INKY);                                  // (it's left alone)
  assert.equal(coloring.setPlain('front.shut', false), true);
  assert.deepEqual(at(coloring, 'front.shut'), painted);
  // The front: the others lose what came from there, and get it back.
  const before = JSON.stringify(coloring.drawings());
  coloring.setPlain('front', true);
  assert.equal(at(coloring, 'front').state, 'plain');
  coloring.undo();
  assert.equal(JSON.stringify(coloring.drawings()), before);
});

test('only the side is painted: its looks follow it, also with a front that is kept plain', () => {
  const design = small({ side: SIDEWAYS, sideLooks: { shut: swap(SIDEWAYS, 1, '..HHHMH.') } }), coloring = open(design);
  coloring.paint('side', placesOf(SIDEWAYS, 'B'), PINK);
  for (const front of ['painted', 'plain']) {
    if (front === 'plain') coloring.setPlain('front', true);
    assert.deepEqual([states(coloring).front, states(coloring)['side.shut'], states(coloring)['front.shut']], [front, 'follows', 'unsure']);
    assert.deepEqual(at(coloring, 'side.shut').ink, at(coloring, 'side').ink);
    const again = openColoring(design, { skin: keeps(coloring, design, front) });
    assert.deepEqual(shows(again), shows(coloring));
  }
});

test('an unsure one gets whatever finds a place there, and is painted then', () => {
  // The upper half is the front's, the lower half is something else.
  const half = FRONT.map((row, r) => (r < 5 ? row : other([row])[0])), coloring = open(small({ looks: { half } }));
  coloring.paint('front', placesOf(FRONT, 'BHWF'), PINK);
  assert.equal(states(coloring)['front.half'], 'unsure');
  assert.equal(coloring.colorToo('front.half'), true);
  const { state, ink } = at(coloring, 'front.half');
  assert.deepEqual([state, ink[0]], ['painted', '..AAAAAA..']);
  assert.equal(coloring.undo() && states(coloring)['front.half'], 'unsure');
  // Nothing at all finds a place: it goes on with what is seen there.
  const design = small({ looks: { bat: other(FRONT) } }), bat = open(design);
  bat.paint('front', placesOf(FRONT, 'B'), PINK);
  const before = seen(design, bat, 'front.bat');
  assert.ok(before.flat().includes(PINK) && bat.colorToo('front.bat'));
  assert.deepEqual([states(bat)['front.bat'], seen(design, bat, 'front.bat')], ['painted', before]);
});

// ---------- the idle animation ----------
const idle = (variants, more = {}) => small({ ...more, body: { cycle: { variants, every: 200 }, ...more.body } });
const STEPS = ['front', 'front.shut', 'front.wide'];

test('plain colors on a step of the idle animation are for all steps of that view, as one step to undo', () => {
  for (const variants of [['', 'shut', 'wide'], ['shut', 'wide']]) for (const name of ['front.shut', 'front.wide']) {
    const design = idle(variants), coloring = open(design), steps = variants.map(look => (look ? `front.${look}` : 'front'));
    coloring.paint('front', placesOf(FRONT, 'B'), PINK); coloring.paint('side', placesOf(SIDE, 'B'), PINK); coloring.paint('front.shut', [[4, 4]], GOLD);
    const before = all(coloring);
    assert.equal(coloring.setPlain(name, true), true);
    assert.deepEqual(coloring.drawings().filter(({ state }) => state === 'plain').map(one => one.key), steps, `${variants}`);
    assert.ok(steps.every(key => !coloring.worn().ink.drawings[key]), 'none of them is worn with paint');
    assert.equal(coloring.setPlain(steps.at(-1), true), false, 'all of them are plain already');
    keeps(coloring, design, 'plain steps');
    coloring.undo();
    assert.equal(all(coloring), before, 'one step back');
    coloring.redo(); coloring.setPlain(name, false);
    assert.equal(all(coloring), before, 'and all have their paint again');
  }
});

test('a step that nothing finds a place in: all steps get paint of their own, as one step to undo', () => {
  // A step unlike the front, with which the other one would lose its paint, too. So that the front's stroke is seen, both have
  // their plain colors as a grid: they look as before, and nothing goes on and off.
  const strange = rows => ['.'.repeat(10), ...other(rows).slice(1)], design = idle(['', 'shut', 'wide'], { looks: { shut: SHUT, wide: strange(WIDE) } }), coloring = open(design);
  coloring.paint('front', placesOf(FRONT, 'BA'), PINK); coloring.choose(['H'], TEAL);
  assert.deepEqual(STEPS.map(key => [states(coloring)[key], !!at(coloring, key).ink, !!coloring.worn().ink.drawings[key]]), [['painted', true, true], ['unsure', false, true], ['unsure', false, true]]);
  const plain = { ...design, skins: { [ID]: { ...coloring.worn(), ink: { ...coloring.worn().ink, drawings: {} } } } }, look = lookFor(plain, ID);
  assert.deepEqual(seen(design, coloring, 'front.wide'), at(coloring, 'front.wide').on.map((row, r) => [...row].map((ch, c) => (ch === '.' ? null : squareColor({ design: plain, look }, 'front.wide', c, r, 0).toLowerCase()))));
  const before = all(coloring), looked = seen(design, coloring, 'front.wide');
  assert.equal(coloring.colorToo('front.shut'), true);
  assert.ok(STEPS.every(key => coloring.worn().ink.drawings[key]), 'all of them are worn with paint');
  assert.deepEqual(paintOn(coloring, 'front.shut'), paintOn(coloring, 'front'));
  assert.deepEqual(seen(design, coloring, 'front.wide'), looked, 'where nothing finds a place, what was seen stays');
  keeps(coloring, design, 'steps');
  coloring.undo();
  assert.equal(all(coloring), before, 'one step back');
});

test('the first stroke on a step that shows plain colors stays there: all steps of that view show paint then', () => {
  const design = idle(['', 'shut', 'wide']), coloring = open(design);
  coloring.paint('front', placesOf(FRONT, 'B'), PINK); coloring.setPlain('front', true);
  const before = all(coloring), looked = seen(design, coloring, 'front.wide');
  coloring.paint('front.shut', [[3, 4]], GOLD);
  assert.equal(coloring.worn().ink.colors[coloring.worn().ink.drawings['front.shut'][4][3]], GOLD);
  assert.ok(STEPS.every(key => coloring.worn().ink.drawings[key]), 'or it would go on and off');
  assert.deepEqual(seen(design, coloring, 'front.wide').map((row, r) => (r === 4 ? row.with(3, looked[4][3]) : row)), looked, 'and nothing else changes for the eye');
  coloring.undo();
  assert.equal(all(coloring), before);
});

test('a stroke goes on into a painted step where its square has its place there', () => {
  // Qubit's steps are the same drawing in other colors, the jellyfish's are squeezed.
  for (const [name, step] of [['qubit', 'front.q5'], ['lull', 'front.w9'], ['jellyfish', null], ['nessie', null]]) {
    const design = DESIGNS.get(name), coloring = open(design), look = step ?? `front.${design.body.cycle.variants.findLast(Boolean)}`, { on } = at(coloring, 'front'), there = at(coloring, look).on, squares = placesOf(on, Object.keys(design.body.palette));
    coloring.paint(look, [placesOf(there, Object.keys(design.body.palette))[0]], GOLD);
    assert.equal(at(coloring, look).state, 'painted');
    for (const [c, r] of squares) {
      coloring.paint('front', [[c, r]], INKY);
      const got = paintOn(coloring, look), at = got.flatMap((row, y) => row.flatMap((color, x) => (color === INKY ? [[x, y]] : [])));
      if (step) assert.deepEqual(at, got[r][c] === GOLD ? [] : [[c, r]], `${name} ${c},${r}`);
      else if ((there[r]?.[c] ?? '.') !== '.' && got[r][c] !== GOLD) assert.ok(at.length, `${name} ${c},${r}`);
      coloring.undo();
    }
  }
});

test('one thing in another color: its shades stay as far apart, closer where there is no room, and ours come back', () => {
  const coloring = open(small()), far = (a, b) => lightness(a) - lightness(b);
  coloring.choose(['A', 'B', 'legs'], '#30a050');                          // (B has most squares)
  const { colors, palette } = keeps(coloring, small(), 'shades');
  assert.equal(colors.B, '#30a050');
  assert.ok(Math.abs(far(colors.A, colors.B) - far(PALETTE.A, PALETTE.B)) < 0.01 && Math.abs(far(colors.legs, colors.B) - far('#223344', PALETTE.B)) < 0.01);
  assert.deepEqual([palette.legs, palette.Z, Object.keys(palette).sort().join('')], ['#223344', undefined, 'ABEFHMWlegs']);
  assert.equal(coloring.worn().colors.B, '#30a050');
  coloring.choose(['A', 'B'], '#000000');
  assert.deepEqual([coloring.result().colors.B, coloring.result().colors.A], ['#000000', '#000000']);
  coloring.choose(['A', 'B', 'W'], '#fafafa');                             // (W is lighter than B: hardly any room)
  const light = coloring.result().colors;
  assert.ok(far(light.W, light.B) > 0 && far(light.A, light.B) < 0);
  coloring.choose(['A', 'B', 'W', 'legs'], null);
  assert.deepEqual(coloring.result(), { problem: 'unchanged' });
  // A letter no drawing has: its color goes into the file as well, or the choice would get lost.
  coloring.choose('Z', PINK);
  assert.deepEqual([keeps(coloring, small(), 'an undrawn letter').palette.Z, coloring.result().colors], ['#445566', { Z: PINK }]);
});

test('letters: a color keeps its own, a new one gets the first free one, unused ones are left out', () => {
  const coloring = open(small()), [one, two, three] = [[2, 3], [3, 3], [4, 3]].map(square => [square]);
  coloring.paint('front', one, PINK); coloring.paint('front', two, GOLD); coloring.paint('front', one, null);
  assert.deepEqual(coloring.result().inks, { B: GOLD });
  coloring.paint('front', three, INKY);
  assert.deepEqual(coloring.result().inks, { A: INKY, B: GOLD });
  coloring.paint('front', one, GOLD.toUpperCase());
  assert.deepEqual([coloring.result().inks, coloring.result().drawings.front.ink[3]], [{ A: INKY, B: GOLD }, '..BBA.....']);
});

test('more than 64 colors: shown, but not kept until there are fewer', () => {
  const design = DESIGNS.get('medusa'), coloring = open(design), places = placesOf(at(coloring, 'front').on, Object.keys(design.body.palette)).slice(0, 65);
  const color = i => `#${(0x202020 + i * 0x010305).toString(16)}`;
  places.forEach((place, i) => coloring.paint('front', [place], color(i)));
  assert.deepEqual(coloring.result(), { problem: 'colors' });
  assert.ok(paintOn(coloring, 'front').flat().includes(color(64)));
  coloring.paint('front', [places[10]], null);
  const { inks, drawings } = keeps(coloring, design, '64 colors');
  assert.deepEqual([Object.keys(inks).sort(), inks[PAINT_LETTERS[10]]], [[...PAINT_LETTERS].sort(), color(64)]);
  assert.equal(drawings.front.ink[places[64][1]][places[64][0]], PAINT_LETTERS[10]);
  assert.deepEqual(at(coloring, 'front').ink, drawings.front.ink);
  coloring.undo();
  assert.deepEqual(coloring.result(), { problem: 'colors' });
});

test('a name', () => {
  const coloring = open(small(), { name: '  Red\n\u202e ' });
  coloring.choose(['H'], PINK);
  assert.deepEqual([coloring.result().name, coloring.rename(' Blue  sky '), coloring.result().name, coloring.worn().label, coloring.undo(), coloring.result().name], ['Red', true, 'Blue sky', 'Blue sky', true, 'Red']);
  assert.equal(open(small(), { name: '' }).worn().label, 'Unnamed');
});

// ---------- opened again ----------
// What is seen on each drawing: the grid it's worn with, or plain colors. (Which one is unsure can be another after opening
// again: one that has its plain colors for its paint, because others beside it are painted, is painted then.)
const shows = coloring => { const { drawings } = coloring.worn().ink ?? {}; return coloring.drawings().map(({ key, on, group }) => ({ key, on, group, ink: drawings[key] ?? null })); };

test('opened again: what followed follows, a correction is painted, plain ones by what they would get', () => {
  const design = small(), coloring = open(design);
  coloring.paint('front', placesOf(FRONT, 'B'), PINK);
  coloring.paint('front.shut', [[4, 4]], GOLD);
  coloring.setPlain('side.shut', true); coloring.setPlain('front.bat', true);
  const skin = frozen(structuredClone(keeps(coloring, design, 'kept'))), again = openColoring(design, { skin });
  assert.equal(again.result(), skin, 'the very same');
  assert.deepEqual(states(again), { front: 'painted', 'front.shut': 'painted', 'front.wide': 'follows', 'front.bat': 'unsure', side: 'follows', 'side.shut': 'plain' });
  assert.deepEqual([again.lost, again.another, shows(again), again.worn()], [[], false, shows(coloring), coloring.worn()]);
  again.paint('front', [[3, 3]], INKY);
  assert.equal(at(again, 'front.wide').ink[3][3], at(again, 'front').ink[3][3]);
  assert.deepEqual([again.result().id, again.result().name, again.undo(), again.result() === skin], [ID, 'Sunset', true, true]);
});

test('opened again: one that was wanted plain is plain, and so is the painted one that is only seen together with it', () => {
  // (Pictures of one animation are such a group. They are like nothing else, so nothing says what they would get.)
  const third = FRONT.map((row, r) => [...row].map((ch, c) => (ch === '.' ? '.' : 'WFAHMEB'[(5 * c + 2 * r + c * c) % 7])).join(''));
  const [first, second] = [0, 1].map(i => `my-0123456789ab-${i}`), design = small({ looks: { [first]: other(FRONT), [second]: third } }), coloring = open(design), names = [`front.${first}`, `front.${second}`];
  coloring.paint('front', placesOf(FRONT, 'B'), PINK);
  coloring.colorToo(names[0]);
  assert.deepEqual(names.map(name => states(coloring)[name]), ['painted', 'painted']);
  const square = placesOf(at(coloring, names[1]).on, Object.keys(PALETTE))[0];
  coloring.paint(names[1], [square], GOLD);
  assert.equal(seen(design, coloring, names[1])[square[1]][square[0]], GOLD.toLowerCase());
  coloring.setPlain(names[0], true);
  const skin = frozen(structuredClone(keeps(coloring, design, 'kept'))), again = openColoring(design, { skin }), look = one => names.map(name => seen(design, one, name));
  assert.deepEqual(names.map(name => states(coloring)[name]), ['plain', 'plain']);
  assert.deepEqual([states(again), look(again), again.worn()], [states(coloring), look(coloring), coloring.worn()]);
  // Anything else that is done now leaves them so, and what was painted is still there.
  again.rename('Dusk');
  assert.deepEqual(look(openColoring(design, { skin: again.result() })), look(coloring));
  assert.ok(again.setPlain(names[0], false));
  assert.equal(seen(design, again, names[1])[square[1]][square[0]], GOLD.toLowerCase());
});

test('opened again: what was unsure beside a front with paint on it is unsure', () => {
  let beside = 0;
  for (const [name, design] of DESIGNS) {
    const coloring = open(design), { on } = at(coloring, 'front') ?? {};
    if (design.body.kind !== 'art' || !coloring.paint('front', placesOf(on, design.body.main ?? on.join('').replace(/\./g, '')[0]), PINK)) continue;
    const skin = coloring.result(), was = coloring.drawings();
    if (skin.problem) continue;
    const again = states(openColoring(design, { skin }));
    for (const { key, state, group } of was) if (state === 'unsure') {
      if (skin.drawings[key].plain && group.some(one => one !== key && skin.drawings[one].ink)) beside++;
      assert.equal(again[key], 'unsure', `${name}: ${key}`);
    }
  }
  assert.ok(beside > 10, `only ${beside} beside one with a grid: this has nothing to look at`);
});

test('opened after some of its looks became an idle animation: one of them that is plain takes nobody’s paint', () => {
  const second = FRONT.map((row, r) => [...row].map((ch, c) => (ch === '.' ? '.' : 'WFAHMEB'[(5 * c + 2 * r + c * c) % 7])).join('')), looks = { first: other(FRONT), second };
  const before = small({ looks }), coloring = open(before), square = placesOf(second, Object.keys(PALETTE))[0];
  coloring.paint('front', placesOf(FRONT, 'B'), PINK);
  coloring.paint('front.second', [square], GOLD);
  assert.deepEqual([states(coloring)['front.first'], states(coloring)['front.second']], ['unsure', 'painted']);
  const today = small({ looks, body: { cycle: { variants: ['first', 'second'], ms: 400 } } }), again = openColoring(today, { skin: coloring.result() });
  assert.deepEqual(at(again, 'front.first').group.includes('front.second'), true, 'they are seen together now');
  again.rename('Dusk');
  assert.ok(paintOn(openColoring(today, { skin: again.result() }), 'front.second')?.[square[1]][square[0]] === GOLD, 'it’s still there when it was kept once more');
});

test('opened again: one that followed another look keeps its paint', () => {
  // "sad" is like "shut" but for a square, and "shut" is painted: that's where its paint comes from.
  const design = small({ looks: { shut: SHUT, sad: swap(SHUT, 2, '..HHMEHH..') } }), coloring = open(design);
  coloring.paint('front', placesOf(FRONT, 'B'), PINK);
  coloring.paint('front.shut', placesOf(SHUT, 'W'), GOLD);
  assert.deepEqual([states(coloring)['front.sad'], paintOn(coloring, 'front.sad')[4].slice(4, 6)], ['follows', [GOLD, GOLD]]);
  const skin = coloring.result(), again = openColoring(design, { skin });
  assert.deepEqual([states(again)['front.sad'], shows(again), again.result() === skin], ['painted', shows(coloring), true]);
});

test('opened again after we drew it anew: what has a place is there, the rest is named, and today\'s drawings can be kept', () => {
  const design = small(), coloring = open(design);
  coloring.paint('front', placesOf(FRONT, 'BH'), PINK);
  coloring.paint('front.shut', [[4, 4]], GOLD); coloring.paint('side', placesOf(SIDE, 'A'), TEAL);
  const skin = frozen(structuredClone(coloring.result()));
  // A look gone and one new.
  const looks = openColoring(small({ looks: { shut: SHUT, both: swap(SHUT, 2, WIDE[2]) } }), { skin });
  assert.deepEqual([looks.lost, states(looks)['front.both'], states(looks)['front.shut']], [['front.wide'], 'painted', 'painted']);
  assert.equal(paintOn(looks, 'front.both')[4][4], GOLD, 'what comes from the corrected look is there to stay');
  assert.equal(looks.result(), skin, 'nobody changed it: as it came');
  assert.ok(looks.rename('Dusk'));
  assert.deepEqual(Object.keys(looks.result().drawings), ['front', 'front.shut', 'front.both', 'side', 'side.shut'], 'changed: today\'s drawings');
  // The front is another drawing for the most part. Its paint has no place, all other paint stays.
  const changed = small({ front: FRONT.map((row, r) => (r < 5 ? other([row])[0] : row)) }), front = openColoring(changed, { skin });
  assert.deepEqual([front.lost, front.another, at(front, 'front').ink.join('').replaceAll('.', '')], [['front'], false, '']);
  for (const name of ['front.shut', 'side']) assert.deepEqual(at(front, name).ink, skin.drawings[name].ink, name);
  front.rename('Dusk');
  assert.deepEqual(fitSkin(keeps(front, changed, 'a new front'), changed).again, []);
  // Another character: nothing is painted.
  const signs = small({ front: other(FRONT).map(row => row.replace(/[^.]/g, 'Z')) }), another = openColoring(signs, { skin });
  assert.deepEqual([another.another, another.can().undo], [true, false]);
  assert.ok(another.drawings().every(({ ink }) => !/[^.]/.test(ink.join(''))) && another.lost.includes('front'));
  another.paint('front', [[3, 3]], PINK);
  assert.deepEqual([another.result().id, another.result().inks, another.result().drawings.front.on], [ID, { A: PINK }, signs.body.art]);
});

test('opened again after we gave a look another name: its paint is there, and still there when it\'s kept again', () => {
  const coloring = open(small());
  coloring.paint('front', placesOf(FRONT, 'B'), PINK); coloring.paint('front.shut', [[4, 4]], GOLD);
  const skin = frozen(structuredClone(coloring.result())), mine = paintOn(coloring, 'front.shut'), renamed = small({ looks: { winked: SHUT, wide: WIDE, bat: other(FRONT) } });
  const again = openColoring(renamed, { skin });
  assert.deepEqual([states(again)['front.winked'], paintOn(again, 'front.winked'), again.lost], ['painted', mine, []]);
  again.paint('side', [[3, 3]], TEAL);
  const kept = keeps(again, renamed, 'another name');
  assert.deepEqual([kept.drawings['front.winked'].on, paintOn(openColoring(renamed, { skin: kept }), 'front.winked')], [SHUT, mine]);
  // What only has what the main drawing gives goes on following it.
  assert.equal(states(again)['front.wide'], 'follows');
});

test('a choice for a letter that is gone is left out, one for a part stays', () => {
  const coloring = open(small());
  coloring.choose(['W'], PINK); coloring.choose(['legs'], GOLD);
  const { W, ...palette } = PALETTE, [front, side] = [FRONT, SIDE].map(rows => rows.map(row => row.replaceAll('W', 'B'))), without = small({ front, side, looks: {}, sideLooks: {}, body: { palette } });
  const again = openColoring(without, { skin: coloring.result() });
  again.rename('Dusk');
  assert.deepEqual(keeps(again, without, 'a letter gone').colors, { legs: GOLD });
});

// ---------- what it starts from ----------
test('from a skin of ours: the colors of all that have only those, for every companion', () => {
  let colored = 0, moving = 0, named = 0;
  for (const [name, design] of DESIGNS) for (const which of skinsFor(design)) {
    const coloring = open(design, { from: which }), own = design.skins?.[which], what = `${name} ${which}`;
    assert.deepEqual(coloring.result(), { problem: 'unchanged' }, what);
    assert.ok(coloring.rename('Mine'));
    const skin = keeps(coloring, design, what), worn = coloring.worn();
    if (skin.from) {
      named++;
      assert.ok(own?.label && Object.keys(own).some(field => !['label', 'colors', 'eye', 'eyes', 'fx'].includes(field)), what);
      const { body } = lookFor(design, which).design ?? design;
      for (const { key: place, on } of coloring.drawings()) assert.deepEqual(on, drawingOf(body, place).map(row => row.replaceAll(' ', '.')), `${what} ${place}`);
      assert.deepEqual([coloring.moving, worn.colors], [false, { ...own.colors }], what);
      continue;
    }
    // Every letter of its drawings has the color of that skin where nothing moves.
    const look = lookFor({ ...design, skins: { ...design.skins, [which]: { ...own, fx: 'none' }, [ID]: worn } }, which), mine = lookFor({ ...design, skins: { [ID]: worn } }, ID);
    const letters = new Set(asDrawing(design).body.art.join('').replace(/[. ]/g, ''));
    for (const letter of letters) assert.equal(mine.color(`@${letter}`, 0, 0, 0).slice(0, 7).toLowerCase(), look.color(`@${letter}`, 0, 0, 0).slice(0, 7).toLowerCase(), `${what} ${letter}`);
    assert.deepEqual([worn.fx, coloring.moving], [undefined, !!(own?.fx || SKINS[which]?.fx)], what);
    colored++; moving += coloring.moving;
  }
  assert.ok(colored > 1000 && moving > 100 && named > 100, `${colored} ${moving} ${named}`);
  assert.deepEqual(open(DESIGNS.get('byte'), { from: 'gone' }).result(), { problem: 'unchanged' });
});

test('one with drawings of its own is colored on those, over its colors', () => {
  const design = DESIGNS.get('persephone'), coloring = open(design, { from: 'kore' }), front = at(coloring, 'front').on;
  coloring.paint('front', placesOf(front, 'T'), PINK); coloring.choose(['H'], TEAL);
  const skin = keeps(coloring, design, 'kore'), worn = coloring.worn();
  assert.deepEqual([skin.from, skin.palette.S, worn.colors.H, worn.colors.S, worn.season], ['kore', design.skins.kore.colors.S, TEAL, design.skins.kore.colors.S, design.skins.kore.season]);
  assert.deepEqual(shows(openColoring(design, { skin })), shows(coloring));
  coloring.choose(['H'], null);
  assert.equal(coloring.worn().colors.H, design.skins.kore.colors.H);
  // That skin is gone: it goes on, on ours.
  const { skins, ...alone } = design, gone = openColoring(alone, { skin });
  assert.equal(gone.result(), skin);
  gone.rename('Dusk');
  assert.equal(keeps(gone, alone, 'without kore').from, undefined);
});

// ---------- a block (Clawd): the drawing there is of it is what is colored (engine/block.js) ----------
const CLAWD = DESIGNS.get('clawd'), OURS = CLAWD.colors.body, BODY = ['B', 'arms', 'legs'];
const older = (colors, more = {}) => ({ id: ID, name: 'Sunset', palette: { eye: CLAWD.colors.eye, body: OURS }, colors, inks: {}, drawings: {}, ...more });
const rowsOf = (coloring, name) => paintOn(coloring, name).map(row => row.map(color => ({ [PINK]: 'p', [GOLD]: 'g', [INKY]: 'i' })[color] ?? color).join(''));

test('a block is colored like any other, and its body is called "body" in the file', () => {
  const coloring = open(CLAWD);
  assert.deepEqual(states(coloring), { front: 'painted', side: 'follows' });
  assert.ok(coloring.paint('front', [[0, 0], [11, 3], [5, 2]], PINK) && coloring.choose(BODY, TEAL) && coloring.choose(['eye'], TEAL));
  const skin = keeps(coloring, CLAWD, 'clawd');
  assert.deepEqual([skin.colors, skin.palette], [{ arms: TEAL, legs: TEAL, eye: TEAL, body: TEAL }, { B: OURS, arms: OURS, legs: OURS, eye: CLAWD.colors.eye }]);
  assert.deepEqual([coloring.worn().colors, coloring.worn().eye], [{ B: TEAL, arms: TEAL, legs: TEAL }, TEAL]);
  assert.equal(openColoring(CLAWD, { skin }).result(), skin);
  // On the drawing it's the same.
  const same = open(asDrawing(CLAWD)); same.paint('front', [[0, 0], [11, 3], [5, 2]], PINK); same.choose(BODY, TEAL); same.choose(['eye'], TEAL);
  assert.deepEqual([same.result(), same.worn()], [skin, coloring.worn()]);
});

test('a block’s side goes with the front by its columns, also once somebody painted it, and what is taken off the front goes there, too', () => {
  const coloring = open(CLAWD), mouth = [[4, 2], [5, 2], [6, 2], [7, 2]], edge = [[9, 0], [10, 0], [11, 0]];
  coloring.paint('front', [...mouth, ...edge], PINK);
  assert.deepEqual([states(coloring).side, rowsOf(coloring, 'side')], ['follows', ['.......pp', '.........', '....pp...', '.........']]);
  coloring.undo();
  const start = all(coloring);
  coloring.paint('side', [[0, 3]], GOLD);
  const before = rowsOf(coloring, 'side');
  coloring.paint('front', mouth, PINK); coloring.paint('front', edge, INKY);
  assert.deepEqual([states(coloring).side, rowsOf(coloring, 'side')], ['painted', ['.......ii', '.........', '....pp...', 'g........']]);
  keeps(coloring, CLAWD, 'a painted side');
  coloring.paint('front', [...mouth, ...edge], null);
  assert.deepEqual(rowsOf(coloring, 'side'), before, 'nothing is there that wasn’t');
  while (coloring.undo());
  assert.equal(all(coloring), start);
});

test('a block’s skin from before there was a drawing goes on as it was, whatever is changed in it', () => {
  const its = coloring => { const { colors } = coloring.worn(); return BODY.map(name => colors[name] ?? OURS); };
  const body = openColoring(CLAWD, { skin: older({ body: TEAL }) });
  assert.deepEqual([its(body), body.can(), body.lost, body.another], [[TEAL, TEAL, TEAL], { undo: false, redo: false }, [], false]);
  body.choose(['eye'], GOLD);
  const saved = keeps(body, CLAWD, 'its body, then its eyes');
  assert.deepEqual([its(body), its(openColoring(CLAWD, { skin: saved })), saved.colors], [[TEAL, TEAL, TEAL], [TEAL, TEAL, TEAL], { arms: TEAL, legs: TEAL, eye: GOLD, body: TEAL }]);
  const eyes = openColoring(CLAWD, { skin: older({ eye: GOLD }) });
  eyes.paint('front', [[4, 2]], PINK);
  assert.deepEqual([its(eyes), eyes.worn().eye], [[OURS, OURS, OURS], GOLD]);
  // One from today that was colored anew in an app from before: that color all over.
  assert.deepEqual(its(openColoring(CLAWD, { skin: older({ body: PINK, arms: TEAL, legs: TEAL }) })), [PINK, PINK, PINK]);
});

// ---------- ours ----------
test('Medusa, Byte and Persephone: stroke, correction, undo, kept and opened again', () => {
  for (const name of ['medusa', 'byte', 'persephone']) {
    const design = DESIGNS.get(name), coloring = open(design), { on } = at(coloring, 'front'), squares = placesOf(on, Object.keys(design.body.palette)), start = all(coloring);
    coloring.paint('front', squares.filter(([, r]) => r > on.length * 0.6), PINK);
    if (name === 'persephone') assert.ok(coloring.colorToo('side'));        // (her only other one, and it's too unlike the front)
    const looks = coloring.drawings().filter(one => /^(front.|side)/.test(one.key) && one.ink);
    assert.ok(looks.length, name);
    for (const { ink } of looks) assert.ok(/[^.]/.test(ink.join('')), name);
    const { key: look, on: there } = looks[0], [square] = placesOf(there, Object.keys(design.body.palette));
    coloring.paint(look, [square], GOLD);
    coloring.paint('front', squares, INKY);
    assert.equal(paintOn(coloring, look)[square[1]][square[0]], GOLD, `${name}: the correction stays`);
    assert.ok(paintOn(coloring, look).flat().filter(color => color === INKY).length > 20, `${name}: the stroke is there, too`);
    const skin = keeps(coloring, design, name), again = openColoring(design, { skin });
    assert.deepEqual([shows(again), again.result() === skin], [shows(coloring), true], name);
    assert.deepEqual(skinParts(JSON.parse(writeSkin({ for: name, skin }))), { for: name, skin, left: false });
    while (coloring.undo());
    assert.equal(all(coloring), start, name);
  }
});

test('a stroke on Medusa answers at once, also with every drawing painted', () => {
  const design = DESIGNS.get('medusa'), strokes = coloring => {
    const squares = placesOf(at(coloring, 'front').on, Object.keys(design.body.palette)), times = [];
    for (let i = 0; i < 40; i++) { const some = squares.filter((_, n) => (n * 7 + i * 13) % 31 < 2), t = performance.now(); coloring.paint('front', some, i % 2 ? PINK : GOLD); times.push(performance.now() - t); }
    return times.sort((a, b) => a - b)[20];
  };
  const coloring = open(design), first = strokes(coloring), skin = structuredClone(coloring.result());
  // Each drawing with one square in a color no other one has.
  skin.inks = Object.fromEntries([...PAINT_LETTERS].map((letter, i) => [letter, `#${100000 + i}`]));
  Object.keys(skin.drawings).forEach((name, i) => {
    const { on } = skin.drawings[name], [[c, r]] = placesOf(on, Object.keys(design.body.palette)), row = '.'.repeat(on[0].length);
    skin.drawings[name] = { on, ink: on.map((_, j) => (j === r ? row.slice(0, c) + PAINT_LETTERS[i % 64] + row.slice(c + 1) : row)) };
  });
  const painted = openColoring(design, { skin });
  assert.ok(painted.drawings().filter(({ state }) => state === 'painted').length > 60);
  const all = strokes(painted);
  assert.ok(first < 5 && all < 5, `${first} ms, ${all} ms`);
});

test('two hundred strokes one after the other are not looked at again for each picture, and undo still goes back one by one', () => {
  const design = DESIGNS.get('medusa'), coloring = open(design), squares = placesOf(at(coloring, 'front').on, Object.keys(design.body.palette)), looks = coloring.drawings();
  // (Each has a color of its own, so none follows: what is left is the strokes going on.)
  looks.forEach(({ key, on }, i) => coloring.paint(key, [placesOf(on, Object.keys(design.body.palette))[0]], `#${100000 + i}`));
  assert.ok(coloring.drawings().every(({ state }) => state === 'painted'));
  const draw = i => { coloring.paint('front', squares.filter((_, n) => (n * 7 + i * 13) % 31 < 2), i % 2 ? PINK : INKY); const t = performance.now(); coloring.drawings(); return performance.now() - t; };
  const kept = new Map(), best = (from, n) => Math.min(...Array.from({ length: n }, (_, i) => { const time = draw(from + i); if ((from + i) % 15 === 0) kept.set(from + i, all(coloring)); return time; }));
  const first = best(0, 8);
  best(8, 187);
  const last = best(195, 8);
  assert.ok(last < 3 * first + 1, `${first} ms, then ${last} ms`);
  for (let i = 202; i > 15; i--) { if (kept.has(i)) assert.equal(all(coloring), kept.get(i), `${i}`); coloring.undo(); }
});

// ---------- anything, in any order ----------
const RUNS = Number(process.env.RUNS) || 200, SEED = Number(process.env.SEED) || 1;
function dice(seed) {
  let a = seed * 0x9E3779B1 >>> 0;
  const roll = n => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) % n; };
  return { roll, one: list => list[roll(list.length)] };
}
// One thing a person can do, as a function that does it to a coloring. now: one that has got as far, to look at.
function anything({ roll, one }, now, design) {
  const drawings = now.drawings(), colors = [PINK, GOLD, INKY, TEAL, null, `#${roll(0x1000000).toString(16).padStart(6, '0')}`];
  const what = roll(20), { key: name, on } = roll(3) || !drawings.length ? drawings[0] ?? { key: 'front', on: ['.'] } : one(drawings);
  if (what < 11) {
    const h = on.length, w = on[0].length, [c, r, wide, high] = [roll(w) - 1, roll(h) - 1, 1 + roll(w), 1 + roll(h)], color = one(colors);
    const squares = Array.from({ length: wide * high }, (_, i) => [c + i % wide, r + Math.floor(i / wide)]);
    return Object.assign(coloring => coloring.paint(name, squares, color), { drawing: name, squares, color });
  }
  if (what < 13) {
    const names = [...Object.keys(design.body.palette ?? {}), 'arms', 'hands', 'legs', 'feet', 'eye', 'white', 'iris', 'lid', 'body'], letters = [one(names), one(names), one(names)].slice(roll(3)), color = one(colors);
    return coloring => coloring.choose(letters, color);
  }
  if (what < 15) { const on = !!roll(2); return coloring => coloring.setPlain(name, on); }
  if (what < 16) { const unsure = drawings.filter(({ state }) => state === 'unsure'), it = unsure.length ? one(unsure).key : name; return coloring => coloring.colorToo(it); }
  if (what < 17) { const text = one(['Red', '', 'Blue ', 'x'.repeat(200)]); return coloring => coloring.rename(text); }
  return what < 19 ? coloring => coloring.undo() : coloring => coloring.redo();
}

test(`${RUNS} random runs`, () => {
  const names = [...DESIGNS.keys()];
  for (let run = 0; run < RUNS; run++) {
    const chance = dice(SEED * 100003 + run), name = ['medusa', 'byte', 'persephone'][run % 20] ?? chance.one(names), design = DESIGNS.get(name), what = `run ${run}, ${name}`;
    const from = chance.roll(2) ? chance.one(skinsFor(design)) : undefined, asked = open(design, { from }), quiet = run % 4 ? null : open(design, { from }), start = all(asked);
    // One is asked after every step, the other never: both have to end up the same.
    const steps = [start];
    let step = 0;
    for (let i = 0; i < 14; i++) {
      const act = anything(chance, asked, design), before = asked.can(), looked = run % 4 === 1 && act.squares && asked.drawings().length ? seen(design, asked, act.drawing) : null, did = act(asked);
      // A stroke changes its own squares on that drawing and no other, whatever showed there before.
      if (looked) seen(design, asked, act.drawing).forEach((row, r) => row.forEach((color, c) => {
        const isStroke = act.squares.some(([x, y]) => x === c && y === r);
        if (!isStroke) assert.equal(color, looked[r][c], `${what}: ${act.drawing} ${c} ${r}`);
        else if (did && act.color && color) assert.equal(color.slice(0, 7), act.color, `${what}: the stroke on ${act.drawing} is seen`);   // (a ghost's is see-through)
      }));
      if (quiet) assert.equal(act(quiet), did, what);
      const now = all(asked), can = asked.can(), worn = asked.worn().ink?.drawings;
      // What is said to be painted is worn so. (Unpainted ones can go without their grid beside one that has to be plain.)
      for (const { key, ink, state } of asked.drawings()) if (ink && (/[^.]/.test(ink.join('')) || worn[key])) assert.deepEqual(worn[key], ink, `${what}: ${key} ${state}`);
      if (!did) { assert.deepEqual([now === steps[step], can], [true, before], `${what}: nothing was done`); continue; }
      if (can.undo === before.undo && steps[step - 1] === now && can.redo) step--;
      else if (before.redo && steps[step + 1] === now) step++;
      else if (can.redo && steps.includes(now)) step = steps.indexOf(now);
      else { steps.splice(++step, Infinity, now); assert.equal(can.redo, false, what); }
    }
    if (quiet) assert.equal(all(quiet), all(asked), `${what}: the strokes that went on later`);

    if (asked.result().problem !== 'unchanged') {
      const skin = keeps(asked, design, what), again = openColoring(design, { skin: frozen(structuredClone(skin)) });
      assert.deepEqual([shows(again), again.result(), again.lost, again.another], [shows(asked), skin, [], false], what);
      // Something done and taken back by hand: written anew, it's the same.
      again.rename('Something else'); again.rename(skin.name);
      assert.deepEqual(again.result(), skin, what);
      const third = openColoring(design, { skin: again.result() });
      assert.deepEqual(third.drawings(), again.drawings(), `${what}: and again`);
    }
    while (asked.undo());
    assert.equal(all(asked), start, `${what}: undone`);
    while (asked.redo());
    assert.equal(asked.can().redo, false);
  }
});

// ---------- the same in two places ----------
