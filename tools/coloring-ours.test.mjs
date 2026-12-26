// Coloring our own companions (maker/coloring.js): what a stroke does on an arm or a wing, on a side before its front has
// anything, what the eraser takes back, what a look that is unsure gets, and what is there again when a skin is opened. The
// rules one by one are in coloring.test.mjs.
//   node --test tools/coloring-ours.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchOf } from '../engine/carry.js';
import { limbDrawings, squareColor } from '../engine/drawings.js';
import { behindShown } from '../engine/ink.js';
import { cleanOwnSkin, skinParts, writeSkin } from '../engine/own-file.js';
import { fitSkin } from '../engine/own-skin.js';
import { lookFor } from '../engine/skins.js';
import { openColoring } from '../maker/coloring.js';

const read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8'));
const load = name => read(`${name}/design.json`);
const ID = 'my-000000000001', RED = '#ff0000', BLUE = '#0000ff', GOLD = '#ffe08a';
const open = (design, more) => openColoring(design, { id: ID, name: 'Sunset', ...more });
const at = (coloring, name) => coloring.drawings().find(one => one.key === name);
const stateOf = (coloring, name) => at(coloring, name).state;
// The squares of a drawing, those with something in them: [[column, row], ...].
const squaresOf = (on, isMeant = () => true) => on.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && isMeant(ch, c, r) ? [[c, r]] : [])));
// The colors painted on a drawing, by square: { "3,5": "#ff0000" }. As it's worn, so null when plain colors are seen.
function wornOn(coloring, name) {
  const { colors, drawings } = coloring.worn().ink, ink = drawings[name];
  return ink ? Object.fromEntries(squaresOf(ink).map(([c, r]) => [`${c},${r}`, colors[ink[r][c]]])) : null;
}
const countOn = (coloring, name) => Object.keys(wornOn(coloring, name) ?? {}).length;
const all = coloring => JSON.stringify([coloring.drawings(), coloring.worn(), coloring.result()]);
// It goes into a file and comes out as it was, nothing in it has to be fitted again, and the file shows what is worn.
function keeps(coloring, design, what) {
  const skin = coloring.result();
  assert.ok(!skin.problem, `${what}: ${skin.problem}`);
  assert.deepEqual(cleanOwnSkin(structuredClone(skin)), { skin, left: false }, what);
  const fit = fitSkin(skin, design);
  assert.deepEqual([fit.again, fit.skin], [[], coloring.worn()], what);
  return skin;
}
// The file, and the skin that is read from it.
const textOf = (skin, { id }) => writeSkin({ for: id, skin }), fromText = text => skinParts(JSON.parse(text)).skin;
// The same companion with some of its drawings changed: change gets a copy of it.
const redrawn = (design, change) => { const copy = structuredClone(design); change(copy); return copy; };

// ---------- arms, legs, tails and what lies behind ----------
const ARM = ['SS', 'SK', 'KK', 'HH'];
const limbed = (body = {}) => ({ id: 'somebody', name: 'Somebody', colors: {}, body: { kind: 'art', main: 'B', eyes: { style: 'none', at: [] }, palette: { B: '#3060a0', S: '#a03020', K: '#701818', H: '#f0c0a0' },
  legs: { style: 'block', color: '#223344' }, art: ['BBBB', 'BSSB', 'BBBB', 'BBBB'], side: { art: ['BBB', 'BSB', 'BBB', 'BBB'], eyes: [] }, ...body } });

test('two arms that are one drawing are colored as one, and the arm at the side with them, as one step to undo', () => {
  const design = limbed({ arms: { style: 'block', color: '#a03020', art: ARM, artR: ARM, sideArt: ARM } }), coloring = open(design), before = all(coloring);
  assert.deepEqual(coloring.drawings().map(({ key }) => key), ['front', 'side', 'arm', 'armR', 'armSide']);
  for (const clicked of ['arm', 'armR']) {
    assert.equal(coloring.paint(clicked, [[0, 1], [1, 3]], RED), true);
    for (const one of ['arm', 'armR', 'armSide']) assert.deepEqual(wornOn(coloring, one), { '0,1': RED, '1,3': RED }, `${one}, clicked on ${clicked}`);
    assert.deepEqual([wornOn(coloring, 'front'), wornOn(coloring, 'side')], [{}, {}], 'the body has nothing of it');
    keeps(coloring, design, clicked);
    assert.deepEqual([coloring.undo(), all(coloring) === before, coloring.can().undo], [true, true, false]);
  }
  // What was corrected on one of them stays, also when the stroke is taken back.
  coloring.paint('arm', [[0, 1], [1, 3]], RED);
  coloring.paint('armSide', [[1, 3]], BLUE);
  coloring.paint('arm', [[0, 1], [1, 3]], null);
  assert.deepEqual(['arm', 'armR', 'armSide'].map(one => wornOn(coloring, one)), [{}, {}, { '1,3': BLUE }]);
});

test('the Kratt has two arms of its own: each is colored by itself, and the side shows the right one', () => {
  const design = load('kratt'), coloring = open(design), on = at(coloring, 'armR').on;
  coloring.paint('armR', squaresOf(on), RED);
  assert.deepEqual([countOn(coloring, 'armR'), countOn(coloring, 'armSide'), countOn(coloring, 'arm')], [squaresOf(on).length, squaresOf(on).length, 0]);
  keeps(coloring, design, 'the right arm');
  coloring.undo();
  coloring.paint('arm', squaresOf(at(coloring, 'arm').on), RED);
  assert.equal(countOn(coloring, 'armR'), 0);
});

test('legs: those that are one drawing together, the eight of the spider each by itself', () => {
  const leg = ['KK', 'KH'], pair = limbed({ legs: { style: 'block', color: '#223344', art: [leg, ['HK', 'KK'], leg] } }), coloring = open(pair);
  coloring.paint('leg.2', [[0, 1]], RED);
  assert.deepEqual([0, 1, 2].map(i => wornOn(coloring, `leg.${i}`)), [{ '0,1': RED }, {}, { '0,1': RED }]);
  const design = load('spider'), spider = open(design), [square] = squaresOf(at(spider, 'leg.3').on);
  spider.paint('leg.3', [square], RED);
  assert.deepEqual(Array.from({ length: 8 }, (_, i) => countOn(spider, `leg.${i}`)), [0, 0, 0, 1, 0, 0, 0, 0]);
  keeps(spider, design, 'one leg');
});

test('a part takes its letters wherever they are, on an arm too, and what is painted there stays', () => {
  const design = limbed({ arms: { style: 'block', color: '#a03020', art: ARM, artR: ARM, sideArt: ARM } }), coloring = open(design);
  coloring.paint('arm', [[0, 0]], BLUE);
  assert.equal(coloring.choose(['S'], RED), true);
  assert.equal(coloring.choose(['H'], GOLD), true, 'a letter that only the arms have');
  const worn = { ...design, skins: { [ID]: coloring.worn() } }, look = lookFor(worn, ID), colorAt = (name, c, r) => squareColor({ design: worn, look }, name, c, r, 0).toLowerCase();
  for (const one of ['arm', 'armR', 'armSide']) assert.deepEqual([colorAt(one, 0, 0), colorAt(one, 1, 0), colorAt(one, 0, 3)], [BLUE, RED, GOLD], one);
  assert.equal(colorAt('front', 1, 1), RED);
  assert.equal(keeps(coloring, design, 'chosen').palette.H, '#f0c0a0');
});

test('a pixel on Cupid\'s wing stays through the flapping, and one on a step of it is there in every step', () => {
  const design = load('cupid'), coloring = open(design), wing = at(coloring, 'behind.0').on, flap = at(coloring, 'behind.flap.0').on, found = matchOf(wing, flap);
  const place = found.find(one => one >= 0 && found.filter(other => other === one).length === 1), w = wing[0].length;
  coloring.paint('behind.0', [[place % w, Math.floor(place / w)]], RED);
  for (const one of coloring.drawings().filter(({ key }) => /^behind\..*0$/.test(key))) assert.equal(Object.values(wornOn(coloring, one.key) ?? {}).includes(RED), true, one.key);
  assert.equal(countOn(coloring, 'behind.1'), 0, 'the other wing is another one');
  const before = all(coloring), [square] = squaresOf(flap, (ch, c, r) => at(coloring, 'behind.flap.0').ink[r][c] === '.');
  coloring.paint('behind.flap.0', [square], BLUE);
  assert.deepEqual([wornOn(coloring, 'behind.flap.0')[square.join()], Object.values(wornOn(coloring, 'behind.0')).includes(BLUE)], [BLUE, false], 'it never goes into the main one');
  keeps(coloring, design, 'the wing');
  coloring.undo();
  assert.equal(all(coloring), before);
  // Both wings of a step are plain together: one of them alone would show no paint either.
  coloring.setPlain('behind.flap.0', true);
  assert.deepEqual([stateOf(coloring, 'behind.flap.0'), stateOf(coloring, 'behind.flap.1'), wornOn(coloring, 'behind.flap.1')], ['plain', 'plain', null]);
  keeps(coloring, design, 'a wing with plain colors');
});

// What lies behind a companion in its idle animation, a list for each thing: its keys in every step, the main one first.
const behindIdle = ({ body }) => ['front', 'side'].flatMap(view => {
  const shown = [...new Set(['', ...body.cycle?.variants ?? []])].map(look => behindShown(body, view, look)), most = Math.max(...shown.map(({ list }) => list.length));
  return Array.from({ length: body.cycle ? most : 0 }, (_, i) => [...new Set(shown.filter(({ list }) => list[i]).map(({ word }) => `${word}.${i}`))]).filter(keys => keys.length > 1);
});
const WINGED = read('index.json').map(name => [name, load(name)]).filter(([, design]) => behindIdle(design).length);

test('every square behind a companion that is painted alone is there in each step of its idle animation', () => {
  let squares = 0;
  for (const [name, design] of WINGED) {
    const coloring = open(design);
    for (const keys of behindIdle(design)) for (const one of keys) for (const square of squaresOf(at(coloring, one).on)) {
      coloring.paint(one, [square], RED);
      // (A stroke on a step is for all steps, not for the main one.)
      for (const step of one === keys[0] ? keys : keys.slice(1)) assert.ok(Object.values(wornOn(coloring, step) ?? {}).includes(RED), `${name}: ${square} on ${one}, looked for on ${step}`);
      assert.equal(wornOn(coloring, one)[square.join()], RED);
      coloring.undo();
      squares++;
    }
  }
  // (More than fifteen squares in each picture, the smallest things with the largest.)
  const pictures = WINGED.flatMap(([, design]) => behindIdle(design).flat()).length;
  assert.deepEqual([WINGED.map(([name]) => name).sort(), pictures > 40, squares > 15 * pictures], [['camelia', 'coffee', 'cupid', 'ziggy'], true, true], `${squares} in ${pictures}`);
});

test('a wing painted as a whole is painted in every step, folded too, and so is a half of it; erased it is all gone', () => {
  for (const [name, design] of WINGED) for (const keys of behindIdle(design)) {
    const coloring = open(design), { on } = at(coloring, keys[0]), before = all(coloring), rows = on.length;
    coloring.paint(keys[0], squaresOf(on), RED);
    for (const step of keys) assert.equal(countOn(coloring, step), squaresOf(at(coloring, step).on).length, `${name} ${step}`);
    coloring.paint(keys[0], squaresOf(on), null);
    for (const step of keys) assert.equal(countOn(coloring, step), 0, `${name} ${step}`);
    coloring.undo(); coloring.undo();
    // Its upper half: about as much of each step.
    coloring.paint(keys[0], squaresOf(on, (ch, c, r) => 2 * r < rows), RED);
    const share = step => countOn(coloring, step) / squaresOf(at(coloring, step).on).length;
    for (const step of keys) assert.ok(Math.abs(share(step) - share(keys[0])) < 0.25, `${name} ${step}: ${share(step)} of it, ${share(keys[0])} at rest`);
    keeps(coloring, design, name);
    coloring.undo();
    assert.equal(all(coloring), before);
  }
});

test('Camelia with other names for two looks whose wings are drawn alike: her paint is still there, and is saved again', () => {
  const design = load('camelia'), coloring = open(design);
  for (const [name, from, many] of [['behind.2', 30, 6], ['sideBehind.1', 20, 6]]) coloring.paint(name, squaresOf(at(coloring, name).on).slice(from, from + many), RED);
  const skin = coloring.result(), { up, tuck } = Object.fromEntries(['up', 'tuck'].map(look => [look, skin.drawings[`behind.${look}.2`]]));
  assert.ok(up.on.join() === tuck.on.join() && up.ink && tuck.plain, 'one has a grid of its own, the other shows plain colors');
  for (const [names, gone] of [[{ up: 'raised', tuck: 'folded' }], [{ up: 'raised' }, 'tuck'], [{ up: 'raised' }]]) {
    const today = redrawn(design, ({ body }) => {
      for (const part of [body, body.side, body.side.left]) if (part?.variants) part.variants = Object.fromEntries(Object.entries(part.variants).filter(([look]) => look !== gone).map(([look, its]) => [names[look] ?? look, its]));
      body.cycle.variants = body.cycle.variants.map(look => names[look] ?? look);
    });
    const again = openColoring(today, { skin }), what = JSON.stringify([names, gone]);
    for (const name of ['behind.2', 'behind.flap.2', 'sideBehind.1']) assert.deepEqual(wornOn(again, name), wornOn(coloring, name), `${name}, ${what}`);
    again.paint('front', [squaresOf(at(again, 'front').on)[0]], BLUE);
    assert.deepEqual(wornOn(openColoring(today, { skin: keeps(again, today, what) }), 'behind.2'), wornOn(coloring, 'behind.2'), what);
  }
});

test('Cupid with another name for his beating wings: what was painted there is there, and is saved again', () => {
  const design = load('cupid'), coloring = open(design), [first] = squaresOf(at(coloring, 'behind.flap.1').on);
  coloring.paint('behind.0', [[1, 2]], RED);
  coloring.paint('behind.flap.1', [first], BLUE);
  coloring.paint('sideBehind.flap.0', [[1, 1]], GOLD);
  const skin = coloring.result(), isBeat = one => one.replace('.flap', '.beat');
  const beating = redrawn(design, ({ body }) => { for (const part of [body, body.side]) { const { flap: its, ...others } = part.variants; part.variants = { ...others, beat: its }; } body.cycle.variants = ['', 'beat']; });
  const again = openColoring(beating, { skin });
  assert.deepEqual(again.lost, []);
  for (const { key } of coloring.drawings()) assert.deepEqual(wornOn(again, isBeat(key)), wornOn(coloring, key), key);
  assert.equal(again.result(), skin, 'nobody changed it');
  again.paint('front', [squaresOf(at(again, 'front').on)[0]], RED);
  const kept = keeps(again, beating, 'another name'), third = openColoring(beating, { skin: kept });
  assert.equal(wornOn(third, 'behind.beat.1')[first.join()], BLUE);
  assert.deepEqual(wornOn(third, 'behind.beat.1'), wornOn(coloring, 'behind.flap.1'));
  // Erased there by hand it stays erased.
  coloring.paint('behind.flap.0', squaresOf(at(coloring, 'behind.flap.0').on), null);
  const bare = openColoring(beating, { skin: coloring.result() });
  assert.deepEqual([countOn(bare, 'behind.0'), countOn(bare, 'behind.beat.0')], [1, 0]);
  // A wing that is drawn otherwise besides has no place for it any more, nor has a look that is gone: both are named.
  const other = redrawn(beating, ({ body }) => { body.variants.beat.behind[1][2] = body.variants.beat.behind[1][2].map((row, r) => row.replace(/[^.]/g, (_, c) => 'wv'[(c + r) % 2])); });
  assert.deepEqual(openColoring(other, { skin }).lost.filter(one => one.startsWith('behind.')), ['behind.flap.1']);
  const without = redrawn(design, ({ body }) => { for (const part of [body, body.side]) delete part.variants.flap; body.cycle.variants = ['']; });
  assert.deepEqual(openColoring(without, { skin }).lost, ['behind.flap.0', 'behind.flap.1', 'sideBehind.flap.0']);
});

test('every companion of ours: a stroke on each thing beside its body is seen there, and all of it can be kept', () => {
  for (const name of read('index.json')) {
    const design = load(name);
    if (design.body.kind !== 'art') continue;
    const coloring = open(design), beside = limbDrawings(design.body).map(([key]) => key);
    assert.deepEqual(coloring.drawings().map(({ key }) => key).filter(key => beside.includes(key)), beside, name);
    for (const one of beside) {
      const [square] = squaresOf(at(coloring, one).on);
      if (!square) continue;
      coloring.paint(one, [square], RED);
      assert.equal(wornOn(coloring, one)?.[square.join()], RED, `${name}: ${one}`);
    }
    if (coloring.can().undo) keeps(coloring, design, name);
  }
});

// ---------- the side first ----------
test('Medusa and Byte with the side colored first: the front stays without paint, and undo brings back both', () => {
  for (const name of ['medusa', 'byte']) {
    const design = load(name), coloring = open(design), before = all(coloring), squares = squaresOf(at(coloring, 'side').on).slice(20, 23), painted = Object.fromEntries(squares.map(square => [square.join(), RED]));
    coloring.paint('side', squares, RED);
    assert.deepEqual([wornOn(coloring, 'side'), wornOn(coloring, 'front')], [painted, {}], name);
    assert.deepEqual(keeps(coloring, design, name).drawings.front, { on: at(coloring, 'front').on, ink: at(coloring, 'front').on.map(row => '.'.repeat(row.length)) }, 'its front is in the file, with nothing on it');
    assert.deepEqual([coloring.undo(), all(coloring) === before, stateOf(coloring, 'side')], [true, true, 'follows']);
    // Following again means that it goes with the front. (Medusa's side is too unlike it, so it's plain then.)
    coloring.paint('front', squaresOf(at(coloring, 'front').on), GOLD);
    assert.deepEqual([stateOf(coloring, 'side'), countOn(coloring, 'side') > squares.length], name === 'byte' ? ['follows', true] : ['unsure', false], name);
  }
});

test('Byte from a file that says nothing about the front: it gets no paint made out of the side', () => {
  const design = load('byte'), first = open(design), on = at(first, 'side').on, squares = squaresOf(on);
  first.paint('side', squares.slice(0, 1), BLUE);
  const { front, ...others } = first.result().drawings, coloring = open(design, { skin: { ...first.result(), drawings: others } });
  assert.equal(at(coloring, 'front').ink.join('').replaceAll('.', ''), '');
  coloring.paint('side', squares.slice(20, 23), RED);
  assert.deepEqual([countOn(coloring, 'front'), countOn(coloring, 'side')], [0, 4]);
  keeps(coloring, design, 'the side only');
});

// ---------- the eraser ----------
test('Bit: a square of the front is two of the side. Erased, the one that was painted there by hand stays, in any color', () => {
  const design = load('bit'), coloring = open(design), front = at(coloring, 'front').on, side = at(coloring, 'side').on, w = front[0].length, places = new Map();
  matchOf(front, side).forEach((place, i) => { if (place >= 0) places.set(place, [...(places.get(place) ?? []), [i % side[0].length, Math.floor(i / side[0].length)]]); });
  const twice = [...places].filter(([, those]) => those.length > 1);
  assert.ok(twice.length > 1);
  for (const [place, [mine, ...others]] of twice) for (const [what, color, isFirst] of [['another color, after the stroke', BLUE, false], ['the same color, before the stroke', RED, true]]) {
    while (coloring.undo());
    const square = [[place % w, Math.floor(place / w)]], byHand = () => coloring.paint('side', [mine], color);
    if (isFirst) byHand();
    coloring.paint('front', square, RED);
    if (!isFirst) byHand();
    assert.deepEqual(others.map(one => wornOn(coloring, 'side')[one.join()]), others.map(() => RED), what);
    coloring.paint('front', square, null);
    assert.deepEqual([wornOn(coloring, 'side'), wornOn(coloring, 'front')], [{ [mine.join()]: color }, {}], what);
  }
});

test('Medusa and the ghost: a part painted on the front and erased leaves nothing on a look but its correction', () => {
  for (const [name, most] of [['medusa', 40], ['ghost', 40]]) {
    const design = load(name), coloring = open(design), { on } = at(coloring, 'front');
    let tries = 0;
    for (const letter of new Set(on.join('').replaceAll('.', ''))) {
      while (coloring.undo());
      const part = squaresOf(on, ch => ch === letter);
      coloring.paint('front', part, RED);
      // (On Medusa every sixth: she has a hundred.)
      const looks = coloring.drawings().filter(({ state, ink }) => state === 'follows' && squaresOf(ink).length > 1).filter((_, i) => name === 'ghost' || i % 6 === 0);
      for (const { key: look, ink } of looks) {
        if (tries++ >= most) break;
        const [square] = squaresOf(ink), before = all(coloring);
        coloring.paint(look, [square], BLUE);
        coloring.paint('front', part, null);
        assert.deepEqual(wornOn(coloring, look), { [square.join()]: BLUE }, `${name}: ${letter} on ${look}`);
        // One stroke is one step, with all it did.
        assert.deepEqual([coloring.undo(), coloring.undo(), all(coloring) === before], [true, true, true]);
      }
    }
    assert.ok(tries > 15, `${name}: ${tries}`);
  }
});

test('what is set to plain colors is left out of a stroke, and its own paint is there again afterwards', () => {
  const design = load('ghost'), coloring = open(design), part = squaresOf(at(coloring, 'front').on, ch => ch === 'W');
  coloring.paint('front', part, RED);
  const [square] = squaresOf(at(coloring, 'front.boo').ink);
  coloring.paint('front.boo', [square], BLUE);
  const own = wornOn(coloring, 'front.boo');
  coloring.setPlain('front.boo', true);
  coloring.paint('front', part, null);
  assert.equal(wornOn(coloring, 'front.boo'), null);
  coloring.setPlain('front.boo', false);
  assert.deepEqual(wornOn(coloring, 'front.boo'), own);
});

test('the ghost: a stroke or the eraser in a pose never changes the main one, though they are one group', () => {
  const design = load('ghost');
  for (const pose of ['front.boo', 'front.shy', 'front.tuck', 'front.hem']) {
    const coloring = open(design), part = squaresOf(at(coloring, 'front').on, ch => ch === 'W');
    assert.ok(at(coloring, pose).group.includes('front'));
    coloring.paint('front', part, RED);
    const front = wornOn(coloring, 'front');
    coloring.paint(pose, squaresOf(at(coloring, pose).on), GOLD);
    assert.deepEqual(wornOn(coloring, 'front'), front, pose);
    coloring.paint(pose, squaresOf(at(coloring, pose).on), null);
    assert.deepEqual([wornOn(coloring, 'front'), wornOn(coloring, pose)], [front, {}], pose);
  }
});

// ---------- steps of an idle animation ----------
test('a stroke or the eraser on one step is there in all of them, and not on the main drawing', () => {
  for (const [name, step] of [['ghost', 'front.hem'], ['jellyfish', 'front.pulse'], ['qubit', 'front.q2'], ['medusa', 'front.f3']]) {
    const design = load(name), coloring = open(design), steps = design.body.cycle.variants.filter(Boolean).map(look => `front.${look}`).filter(one => at(coloring, one)), { on } = at(coloring, step);
    const r = Math.floor(on.length / 2), square = squaresOf(on, (ch, c, row) => row === r && c >= on[0].length / 3)[0];
    coloring.paint(step, [square], RED);
    for (const one of steps) assert.ok(countOn(coloring, one) > 0, `${name}: ${one}`);
    assert.equal(countOn(coloring, 'front'), 0, name);
    keeps(coloring, design, `${name}, a step`);
    assert.deepEqual([coloring.undo(), coloring.can().undo], [true, false], 'one step to undo');
    // Painted on the front, erased on a step.
    coloring.paint('front', squaresOf(at(coloring, 'front').on, (ch, c, row) => row === r), RED);
    const front = wornOn(coloring, 'front');
    coloring.paint(step, squaresOf(at(coloring, step).ink), null);
    for (const one of steps) assert.equal(countOn(coloring, one), 0, `${name}: ${one}, erased`);
    assert.deepEqual(wornOn(coloring, 'front'), front, name);
  }
});

test('a single pixel at the edge of a step is there in all steps, and one on the main drawing too', () => {
  // The ones that are hard to find again: the tip of a snake, the rim of a jellyfish, a wing's corner, a hem.
  const at4 = (rows, most) => { const all = squaresOf(rows).filter(([c, r]) => [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]].some(([x, y]) => (rows[y]?.[x] ?? '.') === '.')); return all.filter((_, i) => i % Math.ceil(all.length / most) === 0); };
  for (const [name, view, step, only] of [['medusa', 'front', 'f9', [[2, 0]]], ['jellyfish', 'front', 'pulse'], ['jellyfish', 'side', 'pulse'], ['bee', 'side', 'flap'], ['ghost', 'side', 'hem'], ['octopus', 'front', '']]) {
    const design = load(name), coloring = open(design), steps = design.body.cycle.variants.filter(Boolean).map(look => `${view}.${look}`).filter(one => at(coloring, one));
    const used = at(coloring, `${view}.${step}`) ? `${view}.${step}` : steps[0];
    for (const [one, shown] of only ? [[used, steps]] : [[used, steps], [view, [view, ...steps]]]) for (const square of only ?? at4(at(coloring, one).on, 40)) {
      coloring.paint(one, [square], RED);
      for (const other of shown) assert.ok(Object.values(wornOn(coloring, other) ?? {}).includes(RED), `${name}: ${square} on ${one}, looked for on ${other}`);
      coloring.undo();
    }
  }
});

test('plain colors on one step: the coloring says it of all of them, and turned off on any of them they are back', () => {
  const design = load('qubit'), coloring = open(design), steps = design.body.cycle.variants.filter(Boolean).map(look => `front.${look}`);
  coloring.paint('front', squaresOf(at(coloring, 'front').on, (ch, c, r) => r < 6), RED);
  const before = steps.map(one => wornOn(coloring, one));
  coloring.setPlain('front.q2', true);
  assert.deepEqual([...new Set(steps.map(one => stateOf(coloring, one)))], ['plain']);
  assert.ok(steps.every(one => wornOn(coloring, one) === null && at(coloring, one).ink === null));
  coloring.setPlain('front.q5', false);
  assert.deepEqual(steps.map(one => wornOn(coloring, one)), before);
});

// ---------- a look by itself ----------
test('a look colored alone is seen as it says, also when its main drawing has nothing', () => {
  const looks = { bee: ['front.pollen'], slime: ['front.puddle'], ziggy: ['front.bristle', 'side.curl'], nessie: ['front.hump', 'side.neck'], medusa: ['front.hiss', 'front.cover', 'front.pet', 'side.preen'] };
  for (const [name, mine] of Object.entries(looks)) for (const look of mine) {
    const design = load(name), coloring = open(design), [square] = squaresOf(at(coloring, look).on);
    coloring.paint(look, [square], RED);
    assert.deepEqual([stateOf(coloring, look), wornOn(coloring, look)?.[square.join()]], ['painted', RED], `${name}: ${look}`);
    // Whatever the coloring says, it's what the engine draws.
    for (const { key, ink } of coloring.drawings()) assert.equal(!!ink && ink.join('') !== '.'.repeat(ink.join('').length), countOn(coloring, key) > 0, `${name}: ${key} beside ${look}`);
    keeps(coloring, design, `${name}: ${look}`);
  }
});

// ---------- "Color it too" ----------
test('Nessie: "Color it too" shows what was found before it was too little, also with nothing on the main ones', () => {
  const design = load('nessie'), coloring = open(design), top = one => squaresOf(at(coloring, one).on, (ch, c, r) => r < at(coloring, one).on.length / 3);
  coloring.paint('front.leap', top('front.leap'), RED);
  assert.deepEqual([countOn(coloring, 'front'), stateOf(coloring, 'front.hump'), wornOn(coloring, 'front.hump')], [0, 'unsure', null]);
  const before = all(coloring);
  assert.equal(coloring.colorToo('front.hump'), true);
  assert.ok(countOn(coloring, 'front.hump') > 20, `${countOn(coloring, 'front.hump')}`);
  assert.deepEqual([stateOf(coloring, 'front.hump'), countOn(coloring, 'front')], ['painted', 0]);
  keeps(coloring, design, 'colored too');
  assert.deepEqual([coloring.undo(), all(coloring) === before], [true, true]);
});

test('Qubit: "Color it too" on one step does it for the whole animation, in one step to undo', () => {
  const design = load('qubit'), coloring = open(design);
  coloring.paint('front.q2', squaresOf(at(coloring, 'front.q2').on, (ch, c) => c < at(coloring, 'front.q2').on[0].length / 3), RED);
  const { group } = at(coloring, 'side.q3'), before = all(coloring);
  assert.ok(group.length > 10 && group.every(one => stateOf(coloring, one) === 'unsure'));
  coloring.colorToo('side.q3');
  for (const one of group) assert.ok(countOn(coloring, one) > 0, one);
  assert.deepEqual([coloring.undo(), all(coloring) === before], [true, true]);
});

test('the ghost: where nothing was found for a square it has the plain color, clicked itself or colored too', () => {
  const design = load('ghost'), sheet = coloring => coloring.paint('front', squaresOf(at(coloring, 'front').on, (ch, c, r) => ch === 'W' && (r < 7 || r > 10)), RED);
  const clicked = open(design), too = open(design);
  for (const coloring of [clicked, too]) {
    sheet(coloring);
    assert.deepEqual([stateOf(coloring, 'side'), coloring.worn().ink.plain.W], ['unsure', RED]);
  }
  const { on } = at(clicked, 'side'), front = at(clicked, 'front'), found = matchOf(front.on, on), square = squaresOf(on, ch => ch === 'W')[0], isLost = ([c, r]) => found[r * on[0].length + c] < 0;
  clicked.paint('side', [square], BLUE);
  too.colorToo('side');
  too.paint('side', [square], BLUE);
  const lost = squaresOf(on, ch => ch === 'W').filter(one => isLost(one) && one !== square);
  for (const coloring of [clicked, too]) {
    assert.equal(wornOn(coloring, 'side')[square.join()], BLUE);
    for (const one of lost) assert.equal(wornOn(coloring, 'side')[one.join()], RED, `${one}`);
    keeps(coloring, design, 'the side');
  }
  // The group follows it.
  assert.deepEqual(['side.hem', 'side.boo'].map(one => stateOf(too, one)), ['follows', 'follows']);
});

// ---------- plain colors ----------
test('plain colors hide what is on a look: in the file there is only one of the two, and both ways back bring it back', () => {
  const design = load('medusa'), coloring = open(design), look = 'front.hiss', [a, b] = squaresOf(at(coloring, look).on);
  coloring.paint('front', squaresOf(at(coloring, 'front').on, (ch, c, r) => r < 6), RED);
  coloring.paint(look, [a, b], BLUE);
  const mine = wornOn(coloring, look), before = all(coloring);
  coloring.setPlain(look, true);
  assert.deepEqual([at(coloring, look).ink, wornOn(coloring, look), coloring.result().drawings[look]], [null, null, { on: at(coloring, look).on, plain: true }]);
  const kept = keeps(coloring, design, 'plain');
  coloring.setPlain(look, false);
  assert.deepEqual([wornOn(coloring, look), all(coloring) === before], [mine, true]);
  coloring.undo();
  coloring.undo();
  assert.equal(all(coloring), before);
  // Opened again it's still plain, and gets what it would follow when that is turned off.
  const again = open(design, { skin: kept });
  assert.equal(stateOf(again, look), 'plain');
  again.setPlain(look, false);
  assert.notEqual(stateOf(again, look), 'plain');
});

test('one that only shows plain colors because of another of its group: a click there turns them into paint', () => {
  const design = load('qubit'), coloring = open(design), { on } = at(coloring, 'front'), row = squaresOf(on, (ch, c, r) => r < 6);
  coloring.paint('front', row, RED);
  coloring.setPlain('front.q2', true);
  for (const { key, ink, state } of coloring.drawings()) assert.equal(ink === null, wornOn(coloring, key) === null, `${key}: ${state}`);
  const step = at(coloring, 'front.q7'), [square] = squaresOf(step.on);
  assert.equal(coloring.paint('front.q7', [square], BLUE), true);
  assert.equal(wornOn(coloring, 'front.q7')?.[square.join()], BLUE);
  keeps(coloring, design, 'a click on a plain one');
  // It says so of itself, too: not painted while plain colors are what is seen.
  for (const [name, plain, look] of [['ghost', 'front.shy', 'front.boo'], ['slime', 'front.happy', 'front.gulp'], ['bee', 'front.flap', 'front.pollen']]) {
    const design = load(name), coloring = open(design), mine = squaresOf(at(coloring, look).on);
    coloring.paint(look, mine.slice(0, 9), RED);
    coloring.setPlain(plain, true);
    assert.deepEqual([stateOf(coloring, look), at(coloring, look).ink, wornOn(coloring, look)], ['plain', null, null], `${name}: ${look} beside ${plain}`);
    assert.equal(coloring.paint(look, mine.slice(-1), BLUE), true);
    assert.equal(wornOn(coloring, look)?.[mine.at(-1).join()], BLUE, `${name}: ${look}`);
    keeps(coloring, design, `${name}: ${look} beside ${plain}`);
    // Turned off there instead, all is as it was.
    coloring.undo();
    assert.equal(coloring.setPlain(look, false), true);
    assert.deepEqual(wornOn(coloring, look), Object.fromEntries(mine.slice(0, 9).map(square => [square.join(), RED])), `${name}: ${look}`);
  }
});

// ---------- opened again ----------
const painted = (design, looks = 2) => {
  const coloring = open(design);
  coloring.choose([coloring.drawings()[0].on.join('').replaceAll('.', '')[0]], GOLD);
  coloring.paint('front', squaresOf(at(coloring, 'front').on, (ch, c, r) => r % 4 === 1), RED);
  for (const { key, on } of coloring.drawings().filter(({ key }) => key !== 'front').slice(0, looks)) coloring.paint(key, squaresOf(on).slice(3, 6), BLUE);
  return coloring;
};

test('a skin that nobody changed is given back as it came, also when we drew the companion anew since', () => {
  for (const name of ['medusa', 'byte', 'cupid', 'persephone', 'santa']) {
    const design = load(name), text = textOf(painted(design).result(), design), skin = fromText(text);
    const { body: { art } } = design, anew = redrawn(design, ({ body }) => { body.art = art.map((row, r) => (r === art.length - 2 ? row.replace(/[^. ]/, '.') : row)); });
    for (const today of [design, anew]) {
      const coloring = open(today, { skin });
      assert.deepEqual([coloring.another, coloring.result() === skin, textOf(coloring.result(), design) === text], [false, true, true], name);
      // Something done and taken back is nothing done.
      coloring.paint('front', squaresOf(at(coloring, 'front').on).slice(0, 2), BLUE);
      assert.notEqual(coloring.result(), skin);
      coloring.undo();
      assert.equal(coloring.result(), skin);
    }
  }
});

test('Byte with another front: the side we didn\'t touch keeps all that was painted on it, and it\'s saved again', () => {
  const design = load('byte'), first = open(design), side = at(first, 'side').on, mine = squaresOf(side).slice(10, 40);
  first.paint('front', squaresOf(at(first, 'front').on, (ch, c, r) => r < 3), RED);
  first.paint('side', mine, BLUE);
  const skin = first.result(), kept = skin.drawings.side;
  // (A front on which what was painted has no place any more.)
  const letters = [...new Set(design.body.art.join('').replace(/[. ]/g, ''))], today = redrawn(design, ({ body }) => { body.art = body.art.map((row, r) => r > body.art.length / 2 ? row : [...row].map((ch, c) => (/[. ]/.test(ch) ? ch : letters[(3 * c + 5 * r + c * r) % letters.length])).join('')); });
  assert.deepEqual(at(open(today), 'side').on, side);
  const coloring = open(today, { skin });
  assert.equal(coloring.another, false);
  const colorsOn = (one, inks) => one.ink.map(row => [...row].map(ch => inks[ch] ?? ch));
  assert.deepEqual(colorsOn(at(coloring, 'side'), coloring.worn().ink.colors), colorsOn(kept, skin.inks), 'it\'s in the coloring as it was saved');
  coloring.rename('Dusk');
  const again = keeps(coloring, today, 'renamed');
  assert.deepEqual(colorsOn(again.drawings.side, again.inks), colorsOn(kept, skin.inks), 'and in the file');
});

test('the ghost with another step in its idle animation: the front we didn\'t touch shows what was saved', () => {
  const design = load('ghost'), first = open(design), top = squaresOf(at(first, 'front').on, (ch, c, r) => r < 4);
  first.paint('front', top, RED);
  const skin = first.result(), mine = wornOn(first, 'front'), letters = [...new Set(at(first, 'front').on.join('').replaceAll('.', ''))];
  const today = redrawn(design, ({ body: { variants: { hem } } }) => { hem.art = hem.art.map((row, r) => [...row].map((ch, c) => (/[. ]/.test(ch) ? ch : letters[(3 * c + 5 * r + c * r) % letters.length])).join('')); });
  const coloring = open(today, { skin });
  assert.deepEqual([coloring.another, stateOf(coloring, 'front.hem')], [false, 'unsure']);
  for (const one of ['front', 'front.boo']) assert.deepEqual(wornOn(coloring, one), mine, one);
  coloring.rename('Dusk');
  assert.equal(squaresOf(keeps(coloring, today, 'another step').drawings.front.ink).length, top.length);
});

test('one that became another character starts with its colors and nothing painted, as a new skin', () => {
  const design = load('byte'), skin = painted(design).result(), today = { ...load('santa'), id: design.id }, coloring = open(today, { skin });
  const own = Object.fromEntries(Object.entries(skin.colors).filter(([letter]) => letter.length > 1 || Object.hasOwn(today.body.palette, letter)));
  assert.equal(coloring.another, true);
  assert.ok(coloring.drawings().every(({ ink }) => ink && ink.join('').replaceAll('.', '') === ''));
  const result = coloring.result();
  assert.deepEqual([result.fresh, result.colors, result.inks, result.name], [true, own, {}, skin.name]);
  assert.ok(!textOf(result, today).includes('fresh') && !Object.keys(result).includes('fresh'), 'the file has nothing of it');
  coloring.paint('front', squaresOf(at(coloring, 'front').on).slice(0, 3), RED);
  assert.equal(coloring.result().fresh, true);
  assert.equal(countOn(coloring, 'front'), 3);
  // One that still fits is no new one.
  const other = open(design, { skin });
  other.rename('Dusk');
  assert.equal(other.result().fresh, undefined);
});

test('the same strokes always give the same file, whoever looks in between, and what is on it is there again', () => {
  // (The last one is a look that would have paint. Of one that would be unsure anyway the file can't say that it was set to plain.)
  for (const [name, plain] of [['medusa', 'front.hiss'], ['byte', 'side'], ['ghost', 'side.boo'], ['cupid', 'behind.flap.0'], ['qubit', 'front.q3']]) {
    const design = load(name), quiet = open(design), asked = open(design), looks = quiet.drawings();
    for (const coloring of [quiet, asked]) {
      const look = () => { if (coloring === asked) { coloring.result(); coloring.drawings(); } };
      looks.filter((_, i) => i % 5 < 2).slice(0, 8).forEach(({ key, on }, i) => {
        coloring.paint(key, squaresOf(on).filter((_, j) => j % 7 === i % 7), [RED, BLUE, GOLD, '#00aa55'][i % 4]);
        look();
        if (i % 3 === 2) coloring.paint(key, squaresOf(on).slice(0, 9), null);
        look();
      });
      coloring.setPlain(plain, true);
    }
    const skin = keeps(quiet, design, name), text = textOf(skin, design);
    assert.equal(textOf(asked.result(), design), text, name);
    const again = open(design, { skin: fromText(text) });
    assert.equal(textOf(again.result(), design), text, name);
    for (const { key } of looks) assert.deepEqual(wornOn(again, key), wornOn(quiet, key), `${name}: ${key}`);
    assert.deepEqual([stateOf(again, plain), wornOn(again, plain)], ['plain', null], name);
  }
});
