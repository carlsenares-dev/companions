import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { openColoring } from '../maker/coloring.js';
import { cleanOwnSkin } from '../engine/own-file.js';
import { fitSkin } from '../engine/own-skin.js';
import { PAINT_LETTERS } from '../engine/made-source.js';

const id = 'my-000000000001';
const name = 'Sunset';
const red = '#d02030', blue = '#2050d0', green = '#20b050';
const palette = { A: '#808080', B: '#606060', C: '#a0a0a0', D: '#3a5368' };
const art = (...rows) => ({ art: rows });
const toy = (front, body = {}, skins = {}) => ({
  id: 'outside', name: 'Outside', skins,
  body: { kind: 'art', main: 'A', eyes: { style: 'none' }, palette: { ...palette }, ...(front && art(...front)), ...body },
});
const load = name => JSON.parse(readFileSync(new URL(`../companions/${name}/design.json`, import.meta.url), 'utf8'));
const open = (design, options) => openColoring(design, { id, name, ...options });
const dot = (on, ink) => ({ on: [on], ink: [ink] });
const states = coloring => Object.fromEntries(coloring.drawings().map(({ key, state }) => [key, state]));
const drawing = (coloring, drawingKey) => {
  const found = coloring.drawings().find(one => one.key === drawingKey);
  assert.ok(found, drawingKey);
  return found;
};

function pixels(coloring, drawingKey) {
  const { ink } = drawing(coloring, drawingKey), colors = coloring.worn().ink.colors;
  return ink?.map(row => [...row].map(letter => letter === '.' ? null : colors[letter])) ?? null;
}

function kept(input) {
  const cleaned = cleanOwnSkin(input);
  assert.ok(cleaned, 'the skin can be opened as a file');
  assert.equal(cleaned.left, false, 'the reader keeps every field');
  return cleaned.skin;
}

function roundTrip(coloring, design, options) {
  const skin = kept(coloring.result());
  if (options) assert.deepEqual(cleanOwnSkin(skin, options), { skin, left: false });
  const fitted = fitSkin(skin, design);
  assert.deepEqual(fitted.again, []);
  assert.ok(fitted.skin);
  assert.deepEqual(coloring.worn(), fitted.skin, 'the preview is what the saved file draws');
  const reopened = openColoring(design, { skin });
  assert.deepEqual(reopened.worn(), fitted.skin, 'opening the file shows the same paint');
  assert.deepEqual(reopened.result(), skin, 'opening alone does not edit the file');
  return skin;
}

function snapshot(coloring) {
  return structuredClone({ drawings: coloring.drawings(), worn: coloring.worn(), result: coloring.result() });
}

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

test('front paint follows a shifted drawing and undo removes it there too', () => {
  const design = toy(['A.B'], {
    side: art('.A.B'),
    variants: { near: art('.A.B'), far: art('CCC') },
    sized: { '4x1': art('.A.B') },
  });
  const coloring = open(design);
  const start = snapshot(coloring);
  assert.deepEqual(states(coloring), {
    front: 'painted', 'front.near': 'follows', 'front.far': 'follows', 'front@4x1': 'follows', side: 'follows',
  });
  assert.equal(coloring.paint('front', [[0, 0]], red), true);
  assert.deepEqual(pixels(coloring, 'front'), [[red, null, null]]);
  for (const drawingKey of ['side', 'front.near', 'front@4x1']) {
    assert.equal(drawing(coloring, drawingKey).state, 'follows');
    assert.deepEqual(pixels(coloring, drawingKey), [[null, red, null, null]], drawingKey);
  }
  assert.equal(drawing(coloring, 'front.far').state, 'unsure');
  assert.equal(pixels(coloring, 'front.far'), null);
  const { drawings } = roundTrip(coloring, design);
  assert.deepEqual(drawings['front.far'], { on: ['CCC'], plain: true });
  assert.equal(coloring.undo(), true);
  assert.deepEqual(snapshot(coloring), start);
});

test('a side stroke pins the proposal and a front stroke preserves its correction', () => {
  const design = toy(['AB'], { side: art('AB') });
  const coloring = open(design);
  coloring.paint('front', [[0, 0]], red);
  const proposal = snapshot(coloring);
  assert.deepEqual(pixels(coloring, 'side'), [[red, null]]);
  assert.equal(coloring.paint('side', [[1, 0]], blue), true);
  assert.equal(drawing(coloring, 'side').state, 'painted');
  assert.deepEqual(pixels(coloring, 'side'), [[red, blue]]);
  const pinned = snapshot(coloring);
  assert.equal(coloring.undo(), true);
  assert.deepEqual(snapshot(coloring), proposal);
  assert.equal(coloring.redo(), true);
  assert.deepEqual(snapshot(coloring), pinned);
  coloring.paint('front', [[0, 0], [1, 0]], green);
  assert.deepEqual(pixels(coloring, 'front'), [[green, green]]);
  assert.deepEqual(pixels(coloring, 'side'), [[green, blue]]);
  roundTrip(coloring, design);
  assert.equal(coloring.undo(), true);
  assert.deepEqual(snapshot(coloring), pinned);
});

test('where one square matches two, each of the two is compared separately', () => {
  const design = toy(['A'], { side: art('AA') });
  const coloring = open(design);
  coloring.paint('front', [[0, 0]], red);
  assert.deepEqual(pixels(coloring, 'side'), [[red, red]]);
  coloring.paint('side', [[1, 0]], blue);
  const before = snapshot(coloring);
  coloring.paint('front', [[0, 0]], green);
  assert.deepEqual(pixels(coloring, 'side'), [[green, blue]]);
  coloring.paint('front', [[0, 0]], null);
  assert.deepEqual(pixels(coloring, 'side'), [[null, blue]]);
  roundTrip(coloring, design);
  coloring.undo();
  coloring.undo();
  assert.deepEqual(snapshot(coloring), before);
});

test('side and left strokes update only painted drawings of their own view', () => {
  const design = toy(['AB'], {
    variants: { turn: art('AB') },
    side: { ...art('AB'), variants: { turn: art('AB') }, left: { ...art('AB'), variants: { turn: art('AB') } } },
  });
  const coloring = open(design);
  for (const drawingKey of ['front.turn', 'side.turn', 'left.turn']) coloring.paint(drawingKey, [[1, 0]], red);
  for (const [view, color] of [['side', blue], ['left', green]]) {
    coloring.paint(view, [[0, 0]], color);
    assert.deepEqual(pixels(coloring, `${view}.turn`), [[color, red]]);
  }
  assert.deepEqual(pixels(coloring, 'front'), [[null, null]]);
  assert.deepEqual(pixels(coloring, 'front.turn'), [[null, red]]);
  assert.deepEqual(pixels(coloring, 'side.turn'), [[blue, red]]);
  roundTrip(coloring, design);
});

test('a look stroke reaches its painted group members and leaves the main drawing alone', () => {
  const design = toy(['ABC'], {
    variants: { one: art('ABC'), two: art('ABC'), apart: art('ABC') },
    cycle: { variants: ['', 'one', 'two'], every: 700 },
  });
  const coloring = open(design);
  coloring.paint('front', [[0, 0]], red);
  for (const drawingKey of ['front.one', 'front.two', 'front.apart']) coloring.paint(drawingKey, [[2, 0]], blue);
  assert.deepEqual(new Set(drawing(coloring, 'front.one').group), new Set(['front', 'front.one', 'front.two']));
  const before = snapshot(coloring);
  coloring.paint('front.one', [[0, 0]], green);
  assert.deepEqual(pixels(coloring, 'front.one'), [[green, null, blue]]);
  assert.deepEqual(pixels(coloring, 'front.two'), [[green, null, blue]]);
  assert.deepEqual(pixels(coloring, 'front.apart'), [[red, null, blue]]);
  assert.deepEqual(pixels(coloring, 'front'), [[red, null, null]]);
  roundTrip(coloring, design);
  coloring.undo();
  assert.deepEqual(snapshot(coloring), before);
});

test('the engine drops a cycle together when one member loses the painted square', () => {
  const design = toy(['ABCD'], {
    variants: { near: art('ABCD'), far: art('ACCC') },
    cycle: { variants: ['near', 'far'], every: 700 },
  });
  const coloring = open(design);
  coloring.paint('front', [[1, 0]], red);
  const frontOnly = kept({
    id, name, palette, colors: {}, inks: { a: red }, drawings: { front: dot('ABCD', '.a..') },
  });
  const proposal = fitSkin(frontOnly, design).skin.ink.drawings;
  assert.deepEqual(proposal, { front: ['.a..'] });
  for (const drawingKey of ['front.near', 'front.far']) {
    const found = drawing(coloring, drawingKey);
    assert.equal(found.state, proposal[drawingKey] ? 'follows' : 'unsure', drawingKey);
    assert.deepEqual(found.ink, proposal[drawingKey] ?? null, drawingKey);
  }
  roundTrip(coloring, design);
});

test('a cycle can carry paint when its combined fit clears 80 percent', () => {
  const design = toy(['ABCDE'], {
    palette: { ...palette, E: '#513c32', F: '#534536', G: '#994425' },
    variants: { near: art('ABCDE'), far: art('ABCFG') },
    cycle: { variants: ['near', 'far'], every: 700 },
  });
  const coloring = open(design);
  coloring.paint('front', [[0, 0]], red);
  for (const drawingKey of ['front.near', 'front.far']) {
    assert.equal(drawing(coloring, drawingKey).state, 'follows');
    assert.deepEqual(pixels(coloring, drawingKey), [[red, null, null, null, null]]);
  }
  roundTrip(coloring, design);
});

test('plain hides and remembers a corrected grid until the file is kept', () => {
  const design = toy(['AB'], { side: art('AB') });
  const coloring = open(design);
  coloring.paint('side', [[0, 0]], blue);
  const before = snapshot(coloring);
  assert.equal(coloring.setPlain('side', true), true);
  const hidden = snapshot(coloring);
  assert.equal(drawing(coloring, 'side').state, 'plain');
  assert.equal(pixels(coloring, 'side'), null);
  coloring.undo();
  assert.deepEqual(snapshot(coloring), before);
  coloring.redo();
  assert.deepEqual(snapshot(coloring), hidden);
  coloring.paint('front', [[0, 0]], red);
  assert.equal(pixels(coloring, 'side'), null);
  const skin = roundTrip(coloring, design);
  assert.deepEqual(skin.drawings.side, { on: ['AB'], plain: true });
  assert.deepEqual(Object.values(skin.inks), [red]);
  const reopened = openColoring(design, { skin });
  reopened.setPlain('side', false);
  assert.deepEqual(pixels(reopened, 'side'), [[red, null]]);
  coloring.setPlain('side', false);
  assert.deepEqual(pixels(coloring, 'side'), [[blue, null]]);
});

test('a blank front keeps side-only paint in both preview and file', () => {
  const design = toy(['AB'], { side: art('AB'), variants: { near: art('AB') } });
  const coloring = open(design);
  assert.equal(coloring.paint('side', [[0, 0]], blue), true);
  const skin = roundTrip(coloring, design);
  assert.deepEqual(skin.drawings.front, dot('AB', '..'));
  assert.deepEqual(pixels(coloring, 'front'), [[null, null]]);
  assert.deepEqual(pixels(coloring, 'side'), [[blue, null]]);
});

test('a single painted square does not fill the other squares of its letter', () => {
  const design = toy(['AAA'], { side: art('AAA'), variants: { copy: art('AAA') } });
  const coloring = open(design);
  coloring.paint('front', [[1, 0]], blue);
  for (const drawingKey of ['front', 'side', 'front.copy']) {
    assert.deepEqual(pixels(coloring, drawingKey), [[null, blue, null]], drawingKey);
  }
  roundTrip(coloring, design);
  coloring.paint('front', [[1, 0]], null);
  assert.deepEqual(coloring.result(), { problem: 'unchanged' });
  assert.deepEqual(coloring.worn().ink.colors, {});
});

test('a look can follow another look’s paint and keep it when reopened', () => {
  const design = toy(['A'], { variants: { source: art('B'), copy: art('B') } });
  const coloring = open(design);
  coloring.paint('front.source', [[0, 0]], blue);
  assert.equal(drawing(coloring, 'front.copy').state, 'follows');
  assert.deepEqual(pixels(coloring, 'front.copy'), [[blue]]);
  const skin = roundTrip(coloring, design);
  const reopened = openColoring(design, { skin });
  assert.deepEqual(pixels(reopened, 'front.copy'), [[blue]]);
  assert.equal(drawing(reopened, 'front.copy').state, 'painted');
});

test('without square paint only an explicit Plain colors choice is marked plain', () => {
  const design = toy(['A'], { side: art('B'), variants: { far: art('C') } });
  const coloring = open(design);
  coloring.choose(['A'], blue);
  coloring.setPlain('side', true);
  const { drawings, inks } = roundTrip(coloring, design);
  assert.deepEqual(inks, {});
  assert.deepEqual(drawings, { front: dot('A', '.'), 'front.far': dot('C', '.'), side: { on: ['B'], plain: true } });
});

test('Color it too starts with even the paint that missed the fit threshold', () => {
  const design = toy(['ABC'], { variants: { far: art('ABD') } });
  const coloring = open(design);
  coloring.paint('front', [[0, 0], [2, 0]], red);
  assert.equal(drawing(coloring, 'front.far').state, 'unsure');
  const before = snapshot(coloring);
  assert.equal(coloring.colorToo('front.far'), true);
  assert.equal(drawing(coloring, 'front.far').state, 'painted');
  assert.deepEqual(pixels(coloring, 'front.far'), [[red, null, null]]);
  roundTrip(coloring, design);
  coloring.undo();
  assert.deepEqual(snapshot(coloring), before);
});

test('a first stroke on an unsure look preserves the color visible on an untouched square', () => {
  const design = toy(['A'], { variants: { far: art('AB') } });
  const coloring = open(design);
  coloring.paint('front', [[0, 0]], red);
  assert.equal(drawing(coloring, 'front.far').state, 'unsure');
  assert.equal(coloring.worn().ink.plain.A, red);
  const before = snapshot(coloring);
  coloring.paint('front.far', [[1, 0]], blue);
  assert.equal(drawing(coloring, 'front.far').state, 'painted');
  roundTrip(coloring, design);
  const [first, second] = pixels(coloring, 'front.far')[0];
  const shown = [first ?? palette.A, second ?? palette.B];
  coloring.undo();
  assert.deepEqual(snapshot(coloring), before);
  assert.deepEqual(shown, [red, blue]);
});

test('Color it too with no match: a letter with a chosen color goes on having the chosen one', () => {
  const design = toy(['A'], { variants: { far: art('B') } });
  const coloring = open(design);
  coloring.choose(['B'], green);
  coloring.paint('front', [[0, 0]], red);
  assert.equal(drawing(coloring, 'front.far').state, 'unsure');
  assert.equal(coloring.colorToo('front.far'), true);
  assert.equal(coloring.colorToo('front.far'), false);
  const shown = () => pixels(coloring, 'front.far')[0][0] ?? coloring.worn().colors.B;
  assert.equal(shown(), green);
  coloring.choose(['B'], blue);
  const skin = roundTrip(coloring, design);
  const letter = skin.drawings['front.far'].ink[0];
  assert.deepEqual(
    { keptPaint: skin.inks[letter] ?? null, shown: shown() },
    { keptPaint: null, shown: blue },
    'the chosen color is no square paint, so a later choice for that letter is seen there too',
  );
});

test('letters keep their shades and a null choice restores the original colors', () => {
  const design = toy(['AAB']);
  const coloring = open(design);
  assert.equal(coloring.choose(['B', 'A'], '#A0A0A0'), true);
  const chosen = coloring.result().colors;
  assert.equal(chosen.A, '#a0a0a0');
  for (const channel of chosen.B.slice(1).match(/../g)) {
    assert.ok(Math.abs(parseInt(channel, 16) - 0x80) <= 1, chosen.B);
  }
  assert.equal(coloring.choose(['A', 'B'], null), true);
  assert.deepEqual(coloring.result(), { problem: 'unchanged' });
  coloring.undo();
  assert.deepEqual(coloring.result().colors, chosen);
  roundTrip(coloring, design);
});

test('outside and empty squares, unknown letters and repeated entries are harmless', () => {
  const design = toy(['A.', '.B']);
  const coloring = open(design);
  const before = snapshot(coloring);
  assert.equal(coloring.paint('front', [[-1, 0], [2, 0], [0, -1], [0, 2], [1, 0], [0, 1]], red), false);
  assert.equal(coloring.paint('absent', [[0, 0]], red), false);
  assert.equal(coloring.choose(['Z'], red), false);
  assert.equal(coloring.setPlain('absent', true), false);
  assert.equal(coloring.colorToo('absent'), false);
  assert.equal(coloring.undo(), false);
  assert.equal(coloring.redo(), false);
  assert.deepEqual(snapshot(coloring), before);

  assert.equal(coloring.paint('front', [[1, 0], [0, 0], [0, 0], [0, 2]], '#D02030'), true);
  assert.deepEqual(pixels(coloring, 'front'), [[red, null], [null, null]]);
  assert.equal(coloring.paint('front', [[0, 0]], red), false);
  assert.equal(coloring.undo(), true);
  assert.deepEqual(snapshot(coloring), before);
  assert.deepEqual(coloring.can(), { undo: false, redo: true });
});

test('a used ink keeps its letter, new ink takes the first free one, and unused ink is omitted', () => {
  const design = toy(['ABC'], { palette: { A: '#808080', B: '#606060', C: '#a0a0a080' } });
  const [, second, third] = PAINT_LETTERS;
  const skin = freeze(kept({
    id, name, palette: design.body.palette, colors: {}, inks: { [second]: red, [third]: blue },
    drawings: { front: dot('ABC', second + third + '.') },
  }));
  const coloring = openColoring(design, { skin });
  coloring.paint('front', [[1, 0]], null);
  coloring.paint('front', [[2, 0]], green);
  const saved = roundTrip(coloring, design);
  const first = PAINT_LETTERS[0];
  assert.deepEqual(saved.inks, { [second]: red, [first]: green });
  assert.deepEqual(saved.drawings.front, dot('ABC', second + '.' + first));
  assert.deepEqual(saved.palette, design.body.palette);
});

test('64 ink colors fit, the 65th reports a problem, and undo restores the file', () => {
  const design = toy(Array(9).fill('AAAAAAAA'));
  const coloring = open(design);
  for (let i = 0; i < 64; i++) {
    coloring.paint('front', [[i % 8, Math.floor(i / 8)]], '#' + (0x123400 + i).toString(16));
  }
  const full = roundTrip(coloring, design);
  assert.deepEqual(new Set(Object.keys(full.inks)), new Set(PAINT_LETTERS));
  assert.equal(coloring.paint('front', [[0, 8]], blue), true);
  assert.deepEqual(coloring.result(), { problem: 'colors' });
  assert.equal(coloring.undo(), true);
  assert.deepEqual(coloring.result(), full);
  assert.equal(coloring.redo(), true);
  assert.deepEqual(coloring.result(), { problem: 'colors' });
});

test('opening classifies main-derived paint, corrections, and both kinds of plain', () => {
  const design = toy(['AB'], {
    side: art('AB'),
    variants: { copy: art('AB'), fixed: art('AB'), off: art('AB'), far: art('CC') },
  });
  const skin = freeze(kept({
    id, name, palette, colors: {}, inks: { a: red, b: blue },
    drawings: {
      front: dot('AB', 'a.'), side: dot('AB', 'a.'), 'front.copy': dot('AB', 'a.'), 'front.fixed': dot('AB', 'ab'),
      'front.off': { on: ['AB'], plain: true }, 'front.far': { on: ['CC'], plain: true },
    },
  }));
  const coloring = openColoring(design, { skin });
  assert.deepEqual(states(coloring), {
    front: 'painted', 'front.copy': 'follows', 'front.fixed': 'painted', 'front.off': 'plain', 'front.far': 'unsure', side: 'follows',
  });
  assert.deepEqual(coloring.result(), skin);
  coloring.paint('front', [[1, 0]], green);
  assert.deepEqual(pixels(coloring, 'front.fixed'), [[red, blue]]);
  assert.deepEqual(pixels(coloring, 'front.copy'), [[red, green]]);
  roundTrip(coloring, design);
  coloring.undo();
  assert.deepEqual(coloring.result(), skin);
});

test('a still-fitting saved skin comes out on today’s drawings and reports lost paint', () => {
  const design = toy(['AB'], { side: art('CC'), variants: { new: art('AB') } });
  const skin = freeze(kept({
    id, name, palette, colors: {}, inks: { a: red, b: blue },
    drawings: { front: dot('AB', 'a.'), side: dot('AB', 'b.'), 'front.gone': dot('AB', 'b.') },
  }));
  const coloring = openColoring(design, { skin });
  assert.equal(coloring.another, false);
  assert.deepEqual(new Set(coloring.lost), new Set(['side', 'front.gone']));
  assert.deepEqual(coloring.result(), skin, 'nobody changed it: it comes out as it went in');
  coloring.rename('Dusk');
  const saved = roundTrip(coloring, design);
  assert.deepEqual(saved.drawings.front, dot('AB', 'a.'));
  assert.deepEqual(saved.drawings['front.new'], dot('AB', 'a.'));
  assert.deepEqual(saved.drawings.side, { on: ['CC'], plain: true });
  assert.deepEqual(Object.values(saved.inks), [red]);
});

test('a completely different companion opens with its own colors', () => {
  const design = toy(['BB']);
  const skin = freeze(kept({
    id, name, palette, colors: { A: blue }, inks: { a: red }, drawings: { front: dot('AA', 'aa') },
  }));
  assert.equal(fitSkin(skin, design).skin, null);
  const coloring = openColoring(design, { skin });
  assert.equal(coloring.another, true);
  assert.deepEqual(pixels(coloring, 'front'), [[null, null]]);
  assert.deepEqual(coloring.worn().colors, {});
  coloring.paint('front', [[0, 0]], green);
  assert.deepEqual(pixels(coloring, 'front'), [[green, null]]);
  roundTrip(coloring, design);
});

test('a side without a front can be painted and kept', () => {
  const design = toy(null, { side: art('AB') });
  const coloring = open(design);
  assert.deepEqual(states(coloring), { side: 'follows' });
  assert.equal(coloring.paint('side', [[1, 0]], blue), true);
  assert.deepEqual(pixels(coloring, 'side'), [[null, blue]]);
  assert.deepEqual(Object.keys(roundTrip(coloring, design).drawings), ['side']);
});

test('ids and literal names survive a made companion’s own skin', () => {
  const design = freeze({ ...toy(['A']), id });
  const coloring = open(design);
  assert.deepEqual(coloring.result(), { problem: 'unchanged' });
  assert.equal(coloring.rename('Été 東京 & <rose>'), true);
  assert.equal(coloring.rename('Été 東京 & <rose>'), false);
  const skin = roundTrip(coloring, design, { inFile: false });
  assert.equal(skin.id, id);
  assert.equal(skin.name, 'Été 東京 & <rose>');
  assert.equal(coloring.worn().label, skin.name);
  assert.equal(openColoring(design, { skin, name: 'Other' }).result().name, skin.name);
  coloring.rename('   ');
  assert.ok(coloring.result().name.trim());
  if (coloring.result().name !== skin.name) assert.equal(coloring.undo(), true);
  const invalid = open(design, { id: 'outside' });
  invalid.paint('front', [[0, 0]], red);
  assert.equal(cleanOwnSkin(invalid.result()), null);
  assert.equal(coloring.undo(), true);
  assert.deepEqual(coloring.result(), { problem: 'unchanged' });
});

test('a colors-only built-in skin becomes choices and Gold leaves its movement behind', () => {
  const design = toy(['AA'], { main: 'A' }, { cherry: { label: 'Cherry', colors: { A: red } } });
  const still = open(design, { from: 'cherry' });
  assert.equal(still.moving, false);
  still.rename('Still');
  const stillSkin = roundTrip(still, design);
  assert.equal(stillSkin.from, undefined);
  assert.deepEqual(stillSkin.colors, { A: red });

  const gold = open(design, { from: 'gold' });
  assert.equal(gold.moving, true);
  gold.rename('Still gold');
  const goldSkin = roundTrip(gold, design);
  assert.equal(goldSkin.from, undefined);
  assert.match(goldSkin.colors.A, /^#[0-9a-f]{6}$/i);
  assert.notEqual(goldSkin.colors.A.toLowerCase(), palette.A);
  assert.equal(gold.worn().fx, undefined);
});

test('a named built-in hat stays with the skin', () => {
  const design = toy(['A'], {}, {
    cap: { label: 'Cap', wear: { head: 'party' } },
  });
  const coloring = open(design, { from: 'cap' });
  coloring.paint('front', [[0, 0]], green);
  assert.equal(roundTrip(coloring, design).from, 'cap');
  assert.deepEqual(coloring.worn().wear, design.skins.cap.wear);
});

test('Clawd has a front and a side to paint, and the file calls his body’s color "body"', () => {
  const design = freeze(load('clawd'));
  const coloring = open(design);
  assert.deepEqual(coloring.drawings().map(({ key, on }) => [key, on.length, on[0].length]), [['front', 4, 12], ['side', 4, 9]]);
  assert.equal(coloring.paint('front', [[0, 0]], red), true);
  assert.equal(coloring.choose(['B'], blue), true);
  assert.equal(coloring.choose(['eye'], green), true);
  const skin = kept(coloring.result());
  assert.deepEqual(Object.keys(skin.drawings), ['front', 'side']);
  assert.deepEqual(skin.colors, { body: blue, eye: green });
  assert.equal(coloring.worn().colors.B, blue);
  roundTrip(coloring, design);
});

test('Medusa keeps a correction on an idle frame through a front recolor and undo', () => {
  const design = freeze(load('medusa'));
  const coloring = open(design);
  coloring.choose(['arms'], green);
  coloring.choose(['iris'], blue);
  coloring.paint('front', [[0, 0]], red);
  assert.ok(drawing(coloring, 'front.f0').group.includes('front.f1'));
  coloring.paint('front.f0', [[0, 0]], blue);
  const fixed = snapshot(coloring);
  coloring.paint('front', [[0, 0]], green);
  assert.equal(pixels(coloring, 'front')[0][0], green);
  assert.equal(pixels(coloring, 'front.f0')[0][0], blue);
  const skin = roundTrip(coloring, design);
  assert.deepEqual(skin.colors, { arms: green, iris: blue });
  assert.equal(skin.palette.arms, design.body.arms.color);
  assert.equal(coloring.worn().eyes.iris, blue);
  coloring.undo();
  assert.deepEqual(snapshot(coloring), fixed);
});

test('Medusa’s extra and Byte’s opacity survive editing built-in skins', () => {
  for (const [companion, from, feature, column] of [
    ['medusa', 'stheno', 'extra', 0],
    ['byte', 'ice', 'opacity', 2],
  ]) {
    const design = freeze(load(companion));
    const coloring = open(design, { from });
    coloring.paint('front', [[column, 0]], red);
    assert.equal(pixels(coloring, 'front')[0][column], red);
    assert.equal(roundTrip(coloring, design).from, from);
    assert.deepEqual(coloring.worn()[feature], design.skins[from][feature]);
  }
});

test('Byte’s Chocolate bar uses its own drawings and never paints a hole', () => {
  const design = freeze(load('byte'));
  const coloring = open(design, { from: 'chocolate' });
  assert.deepEqual(drawing(coloring, 'front').on, design.skins.chocolate.body.art);
  assert.notDeepEqual(drawing(coloring, 'front').on, design.body.art);
  assert.equal(coloring.paint('front', [[0, 0], [2, 0], [2, 0]], red), true);
  assert.equal(pixels(coloring, 'front')[0][0], null);
  assert.equal(pixels(coloring, 'front')[0][2], red);
  const skin = roundTrip(coloring, design);
  assert.equal(skin.from, 'chocolate');
  assert.ok(skin.palette.G);
  for (const { on, ink } of Object.values(skin.drawings)) {
    if (!ink) continue;
    on.forEach((row, r) => [...row].forEach((letter, c) => {
      if (letter === '.') assert.equal(ink[r][c], '.');
    }));
  }
});

test('Persephone’s Proserpina keeps her winter and Winter Queen keeps her season', () => {
  const design = freeze(load('persephone'));
  for (const [from, feature] of [['proserpina', 'winter'], ['winterqueen', 'season']]) {
    const coloring = open(design, { from });
    assert.deepEqual(drawing(coloring, 'front').on, design.skins[from].body.art);
    coloring.paint('front', [[6, 0]], red);
    coloring.choose(['h'], blue);
    assert.equal(roundTrip(coloring, design).from, from);
    assert.equal(pixels(coloring, 'front')[0][6], red);
    assert.deepEqual(coloring.worn()[feature], design.skins[from][feature]);
  }
});

test('front strokes stay under 5 ms on Medusa and follower drawing costs are measured', t => {
  let slowest = { name: '', ms: 0 };
  for (const [name, column] of [['medusa', 0], ['byte', 2], ['persephone', 6]]) {
    const coloring = open(load(name));
    coloring.drawings();
    const strokes = [], reads = [], repeats = [];
    for (const color of [red, blue, green, red, blue]) {
      const start = performance.now();
      const changed = coloring.paint('front', [[column, 0]], color);
      const stroked = performance.now();
      const first = coloring.drawings();
      const read = performance.now();
      const again = coloring.drawings();
      const repeated = performance.now();
      assert.equal(changed, true);
      assert.deepEqual(again, first);
      strokes.push(stroked - start);
      reads.push(read - stroked);
      repeats.push(repeated - read);
    }
    const median = samples => samples.toSorted((a, b) => a - b)[Math.floor(samples.length / 2)];
    const stroke = median(strokes), read = median(reads), repeat = median(repeats);
    t.diagnostic(`${name} (median of five): paint ${stroke.toFixed(2)} ms, drawings ${read.toFixed(2)} ms, repeat ${repeat.toFixed(2)} ms`);
    if (name === 'medusa') assert.ok(stroke < 5, `Medusa paint took ${stroke.toFixed(2)} ms`);
    if (read > slowest.ms) slowest = { name, ms: read };
  }
  t.diagnostic(`Slowest of these companions: ${slowest.name}, ${slowest.ms.toFixed(2)} ms`);
});

test('200 seeded actions replay through undo and redo with file and preview in agreement', () => {
  const design = freeze(toy(['A.B'], { side: art('A.B'), variants: { near: art('.A.B'), far: art('CCC') } }));
  const original = structuredClone(design);
  const coloring = open(design);
  const history = [snapshot(coloring)];
  let position = 0, seed = 0xba51c;
  const pick = values => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return values[Math.floor(seed / 0x100000000 * values.length)];
  };
  const color = () => pick([red, blue, green, null]);
  const actions = [
    () => coloring.paint(pick(['front', 'side', 'front.near', 'front.far']), [[pick([0, 1, 2, 3]), 0]], color()),
    () => coloring.choose(pick([['A'], ['B', 'C'], ['Z']]), color()),
    () => coloring.setPlain(pick(['side', 'front.near', 'front.far']), pick([true, false])),
    () => coloring.colorToo('front.far'),
    () => coloring.rename(pick(['Sunset', 'Night', 'Été'])),
  ];

  for (let i = 0; i < 200; i++) {
    const action = pick([0, 0, 0, 1, 2, 3, 4, 'undo', 'redo']);
    const context = `seed 0xba51c, action ${i + 1} (${action})`;
    if (action === 'undo' || action === 'redo') {
      const next = position + (action === 'undo' ? -1 : 1);
      const possible = next >= 0 && next < history.length;
      assert.equal(coloring[action](), possible, context);
      if (possible) position = next;
    } else if (actions[action]()) {
      history.splice(++position, history.length, snapshot(coloring));
    }
    assert.deepEqual(coloring.can(), { undo: position > 0, redo: position + 1 < history.length }, context);
    assert.deepEqual(snapshot(coloring), history[position], context);
    if (!coloring.result().problem) {
      try {
        roundTrip(coloring, design);
      } catch (error) {
        throw new Error(context, { cause: error });
      }
    }
  }
  const last = position;
  while (position > 0) {
    assert.equal(coloring.undo(), true);
    assert.deepEqual(snapshot(coloring), history[--position]);
  }
  assert.equal(coloring.undo(), false);
  while (position < last) {
    assert.equal(coloring.redo(), true);
    assert.deepEqual(snapshot(coloring), history[++position]);
  }
  assert.deepEqual(design, original);
});
