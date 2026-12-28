// What a person does in a skin's editor, without a page (maker/editor/skin-work.js): a part, single squares, its own color again,
// the other poses, Undo, and the skin that comes out.
//   node --test tools/skin-work.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanDesign } from '../engine/design-check.js';
import { cleanOwnSkin } from '../engine/own-file.js';
import { colorOf } from '../engine/pixels.js';
import { buildCompanion } from '../engine/rig.js';
import { SKINS, lookFor, skinsFor } from '../engine/skins.js';
import { createSkinWork } from '../maker/editor/skin-work.js';

const load = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
// (Which looks are shown quickly one after the other is measured (engine/look-groups-data.js) and can change. Kratt under another
// id has none of that: each of its looks is a pose by itself.)
const alone = () => ({ ...load('kratt'), id: 'kratt-alone' });
const ID = 'my-000000000001', RED = '#ff0000', LIME = '#00ff01', BLUE = '#0000ff';
const spot = ([c, r]) => [c + 0.5, r + 0.5];

function open(id, more = {}) {
  const kept = [], told = { released: 0, changed: [] };
  const work = createSkinWork({ design: typeof id === 'string' ? load(id) : id, id: ID, ...more }, { kept: about => kept.push(about), changed: what => told.changed.push(what), release() { told.released++; } });
  const colorAt = square => work.colorAt(square);
  return {
    work, kept, told, colorAt,
    press(...squares) { const shown = [work.down(spot(squares[0]))]; for (const square of squares.slice(1)) shown.push(work.move([spot(square)])); work.up(); return shown; },
    result: () => work.workedOut().skin,
    all: () => work.picture().colors.map(row => row.join()).join('/'),
    // The first square with one of these in it: { key, letter } or { part }.
    find(what, n = 0) { const { figure } = work.seen(work.now(), work.picture().key); const got = figure.squares.filter(one => Object.entries(what).every(([name, value]) => one[name] === value))[n]; return got && [got.c, got.r]; },
  };
}
const keeps = (design, skin) => { const got = cleanOwnSkin(JSON.parse(JSON.stringify(skin))); assert.ok(got && !got.left, 'a file takes it'); assert.deepEqual(got.skin, skin); return got.skin; };

for (const id of ['bit', 'clawd', 'ghost', 'jellyfish']) test(`${id}: the eyes show their new color while it’s mixed`, () => {
  const design = load(id), one = open(design), { work } = one, dark = (design.body.eyes.color ?? design.colors.eye).toLowerCase();
  const before = one.all();
  work.choose(dark); work.chooser(dark); work.mix(RED);
  const trial = one.all();
  work.end(); one.result();
  assert.notEqual(one.all(), before);
  assert.equal(trial, one.all());
});

test('on every companion and its own skins the eyes that light up take the color, also after mixing it', () => {
  const ids = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url), 'utf8')), wrong = [];
  for (const id of ids) {
    const design = load(id);
    for (const from of ['original', ...skinsFor(design).filter(key => !SKINS[key])]) {
      const one = open(design, { from }), { work } = one;
      for (const part of ['eye', 'iris', 'white']) {
        const at = one.find({ part });
        if (!at) continue;
        const lit = work.aim(at), was = one.colorAt(at), to = was === LIME ? BLUE : LIME, what = `${id} ${from} ${part}`;
        assert.ok(lit?.length, what);
        const changed = () => { const { colors } = work.picture(); return lit.every(([c, r]) => colors[r][c] === to); };
        work.choose(to); one.press(at);
        if (!one.result() || !changed()) wrong.push(`${what} by part`);
        work.undo();
        work.choose(was); work.chooser(was); work.mix(to);
        if (!changed()) wrong.push(`${what} while mixing`);
        work.end();
        const skin = one.result();
        if (!skin || !changed()) wrong.push(`${what} once kept`);
        else {
          const again = open(design, { skin });
          assert.deepEqual(again.find({ part }), at, what);
          assert.equal(again.colorAt(at), to, what);
        }
        work.undo();
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('the glow over an eye follows it while its color is mixed', () => {
  const one = open('lisp-alien', { from: 'scheme' }), { work } = one, eye = one.find({ part: 'eye' });
  const dark = one.colorAt(eye);
  work.choose(dark); work.chooser(dark); work.mix(RED);
  assert.deepEqual(work.trial().worn.eyes, { iris: RED, glow: RED });
  const trial = one.all();
  work.end(); one.result();
  assert.equal(one.all(), trial);
});

test('the whole area eraser takes back a part’s color where there is no paint', () => {
  const one = open('bit'), { work } = one, at = one.find({ key: 'front', letter: 'B' }), before = one.all();
  work.choose(RED); one.press(at); one.result();
  work.tool('eraser'); work.tip('area');
  assert.ok(work.aim(at).length > 1);
  one.press(at); one.result();
  assert.equal(one.all(), before);
  work.undo();
  assert.equal(one.colorAt(at), RED);
  work.tool('pencil'); work.choose(BLUE); one.press(at);
  work.tool('eraser'); one.press(at); one.result();
  assert.equal(one.colorAt(at), RED, 'where there is paint only that goes');
});

test('it begins with "A part", a strong color, and the front. Red isn’t offered to somebody red', () => {
  const { work } = open('medusa'), { tool, color, view, pose } = work.state();
  assert.deepEqual([tool, color, view, pose, work.views], ['part', '#e5484d', 'front', null, ['front', 'side']]);
  assert.deepEqual([work.now().name, work.workedOut().problem, work.can()], ['', 'unchanged', { undo: false, redo: false }]);
  assert.equal(open('santa').work.state().color, '#3db4f5');
});

test('a click on the jacket makes it red, with its sleeves and its shades, as one step', () => {
  const one = open('medusa'), jacket = one.find({ key: 'front', letter: 'D' }), dark = one.find({ key: 'arm', letter: 'd' }), sleeve = one.find({ key: 'arm', letter: 'D' }), face = one.find({ key: 'front', letter: 'S' }), was = one.all();
  one.work.choose(RED);
  assert.ok(one.work.aim(jacket).some(([c, r]) => c === sleeve[0] && r === sleeve[1]), 'the sleeve lights up with it');
  one.press(jacket);
  assert.deepEqual([one.colorAt(jacket), one.colorAt(sleeve), one.kept.length, one.work.colors().last], [RED, RED, 1, [RED]]);
  assert.ok(one.colorAt(dark) !== RED && one.colorAt(dark).endsWith('0000'), 'its fold is a darker red');
  assert.notEqual(one.colorAt(face), RED);
  keeps(load('medusa'), one.result());
  one.work.undo();
  assert.deepEqual([one.all(), one.work.can()], [was, { undo: false, redo: true }]);
  one.work.redo();
  assert.equal(one.colorAt(jacket), RED);
});

test('a press that goes on to something else colors what it’s let go on, and one that ends beside the companion nothing', () => {
  const one = open('medusa'), jacket = one.find({ key: 'front', letter: 'D' }), face = one.find({ key: 'front', letter: 'S' }), was = one.colorAt(jacket);
  one.work.choose(RED);
  one.press(jacket, face);
  assert.deepEqual([one.colorAt(jacket), one.colorAt(face)], [was, RED]);
  one.press(face, [0, 20]);
  assert.equal(one.kept.length, 1);
});

test('the pencil colors single squares, on the body and on an arm, and nothing beside it', () => {
  const one = open('medusa'), body = one.find({ key: 'front', letter: 'D' }), arm = one.find({ key: 'arm', letter: 'S' });
  one.work.mirror(); one.work.tool('pencil'); one.work.choose(RED);
  const [shown] = one.press(body);
  assert.deepEqual(shown, { squares: [body], color: RED });
  assert.deepEqual([one.colorAt(body), one.kept.length], [RED, 1]);
  assert.equal(one.work.now().worn, undefined, 'what else becomes of it isn’t worked out while somebody goes on');
  one.press(arm);
  assert.equal(one.colorAt(arm), RED);
  const { drawings } = one.result();
  assert.deepEqual([drawings.front.ink.join('').replace(/\./g, '').length, drawings.arm.ink.join('').replace(/\./g, '').length], [1, 1]);
  assert.equal(one.colorAt(arm), RED, 'and it’s the same once it is worked out');
  const steps = one.kept.length;
  assert.deepEqual(one.press([0, 20], [0, 19]), [null, null]);
  assert.equal(one.kept.length, steps, 'beside it nothing happens');
  keeps(load('medusa'), one.result());
});

test('both halves at once, as long as the switch is on and it has two', () => {
  const one = open('medusa'), square = one.find({ key: 'front', letter: 'D' }), { w } = one.work.picture(), twin = [w - 1 - square[0], square[1]];
  one.work.tool('pencil'); one.work.choose(RED);
  one.press(square);
  assert.deepEqual([one.colorAt(square), one.colorAt(twin)], [RED, RED]);
  one.work.look('side');
  assert.equal(one.work.picture().axis, false);
});

test('a limb in one color and an eye are colored whole by the pencil too, and a stroke that goes over them leaves them', () => {
  const one = open('chrome'), arm = one.find({ part: 'arms' }), eye = one.find({ part: 'white' }) ?? one.find({ part: 'eye' }), body = one.find({ key: 'front' }), was = one.colorAt(arm);
  one.work.tool('pencil'); one.work.choose(RED);
  assert.ok(one.work.aim(arm).length > 1, 'all of it lights up');
  one.press(arm);
  const { squares } = one.work.seen(one.work.now(), 'front').figure;
  assert.ok(squares.every(({ part, c, r }) => (part === 'arms') === (one.colorAt([c, r]) === RED)), 'the arms, and only they');
  one.work.undo();
  one.press(body, arm, eye);
  assert.deepEqual([one.colorAt(arm), one.colorAt(eye) === RED], [was, false]);
});

test('what it holds can only be colored by “A part”: the pencil says so and changes nothing', () => {
  const one = open('ares'), { figure } = one.work.seen(one.work.now(), 'front'), held = figure.squares.find(({ key, part, letter }) => !key && !part && letter);
  one.work.choose(RED); one.work.tool('pencil');
  one.press([held.c, held.r]);
  assert.deepEqual([one.kept.length, one.work.state().message], [0, { at: 'top', key: 'skin.onlyPart' }]);
  one.work.tool('part');
  assert.equal(one.work.state().message, null);
  one.press([held.c, held.r]);
  assert.deepEqual([one.kept.length, one.colorAt([held.c, held.r])], [1, RED]);
});

test('its own color again: single squares where somebody painted, and a whole thing where nothing is painted', () => {
  const one = open('medusa'), jacket = one.find({ key: 'front', letter: 'D' }, 1), other = one.find({ key: 'front', letter: 'D' }, 4), own = one.colorAt(jacket);
  one.work.mirror(); one.work.choose(BLUE); one.press(jacket);
  one.work.tool('pencil'); one.work.choose(RED); one.press(jacket);
  one.work.tool('eraser');
  one.told.changed.length = 0;
  one.work.workedOut();
  assert.equal(one.work.aim(jacket), null, 'a painted square is erased by itself');
  assert.equal(one.work.down(spot(other)), null);
  one.work.move([spot(jacket)]);
  assert.deepEqual(one.work.picture().held, [{ squares: [jacket], color: BLUE }], 'meanwhile it’s seen in the color it will have');
  one.work.up();
  assert.deepEqual([one.colorAt(jacket), one.colorAt(other)], [BLUE, BLUE], 'a stroke that met something painted takes only that back');
  one.work.workedOut();
  assert.equal(one.work.aim(other).length, 9, 'now all of the jacket lights up, with both sleeves');
  one.press(other);
  assert.deepEqual([one.colorAt(jacket), one.work.workedOut().problem], [own, 'unchanged']);
  assert.equal(one.work.aim(other), null, 'and has nothing to be taken back');
  const { length } = one.kept;
  one.press(other);
  assert.equal(one.kept.length, length);
});

test('fill colors what lies together in one color, across the edge of a drawing, and not the empty squares', () => {
  const one = open('medusa'), square = one.find({ key: 'front', letter: 'D' }), was = one.colorAt(square), { w, h } = one.work.picture();
  one.work.mirror(); one.work.tool('fill'); one.work.choose(RED);
  const before = one.work.picture().colors.flat().filter(color => color === null).length;
  one.press(square);
  const colors = one.work.picture().colors.flat();
  assert.ok(colors.filter(color => color === RED).length > 1 && colors.length === w * h && colors.filter(color => color === null).length === before);
  assert.equal(one.kept.length, 1);
  one.press([0, h - 1]);
  assert.equal(one.kept.length, 1, 'beside it there is nothing to fill');
  one.work.undo();
  assert.equal(one.colorAt(square), was);
});

test('a color picked up goes into the hand, and the tool that was used last is back', () => {
  const one = open('medusa'), face = one.find({ key: 'front', letter: 'S' });
  one.work.tool('pencil'); one.work.tool('picker');
  one.press(face);
  assert.deepEqual([one.work.state().color, one.work.state().tool, one.kept.length], [one.colorAt(face), 'pencil', 0]);
  one.work.tool('part'); one.work.pick(one.find({ key: 'front', letter: 'D' }));
  assert.equal(one.work.state().tool, 'part');
});

test('its colors are those it’s seen in; one that is changed changes everywhere, chosen or painted, as one step', () => {
  const one = open('medusa'), jacket = one.find({ key: 'front', letter: 'D' }), face = one.find({ key: 'front', letter: 'S' }), colors = () => one.work.colors().own.map(([, color]) => color), purple = one.colorAt(jacket);
  assert.ok(colors().includes(purple) && new Set(colors()).size === colors().length);
  one.work.mirror(); one.work.tool('pencil'); one.work.choose(purple); one.press(face);
  one.work.chooser(purple); one.work.mix(LIME);
  assert.deepEqual([one.colorAt(face), one.work.picture().colors[jacket[1]][jacket[0]], one.kept.length], [purple, LIME, 1], 'seen while it’s mixed');
  assert.ok(colors().includes(LIME) && !colors().includes(purple));
  assert.equal(one.work.trial().worn.ink.colors[Object.keys(one.work.trial().worn.ink.colors)[0]], LIME);
  one.work.end();
  assert.deepEqual([one.colorAt(face), one.colorAt(jacket), one.kept.length], [LIME, LIME, 2]);
  assert.ok(!colors().includes(purple));
  one.work.undo();
  assert.deepEqual([one.colorAt(face), one.colorAt(jacket)], [purple, purple]);
  one.work.chooser(purple); one.work.mix(LIME);
  assert.equal(one.work.takeBack(), true);
  assert.deepEqual([one.colorAt(jacket), one.kept.length, one.work.can().redo], [purple, 3, true], 'Escape leaves nothing, and Redo stays');
});

test('the oldest Undo and Redo cover a whole recolor, even across drawings', () => {
  const one = open('medusa'), { work, press, find } = one;
  const jacket = find({ key: 'front', letter: 'D' }), face = find({ key: 'front', letter: 'S' }), arm = find({ key: 'arm', letter: 'S' });
  const purple = one.colorAt(jacket), state = () => [one.all(), one.result()];
  work.mirror(); work.tool('pencil'); work.choose(purple); press(face); press(arm);
  const before = state();
  work.chooser(purple); work.mix(LIME); work.end();
  const after = state();
  assert.deepEqual([jacket, face, arm].map(one.colorAt), [LIME, LIME, LIME]);
  work.choose(BLUE); press(arm); const painted = state(); work.undo();
  for (let i = 0; i < 199; i++) { work.choose(i % 2 ? RED : BLUE); press(jacket); }
  for (let i = 0; i < 199; i++) work.undo();
  assert.deepEqual(state(), after);
  work.undo();
  assert.deepEqual(state(), before);
  assert.equal(work.can().undo, false);
  work.redo();
  assert.deepEqual(state(), after);
  work.choose(BLUE); press(arm);
  assert.deepEqual(state(), painted);
  assert.equal(work.can().redo, false);
});

test('the side opens with what followed from the front, and what is colored there stays when the front goes on', () => {
  const one = open('medusa'), jacket = one.find({ key: 'front', letter: 'D' });
  one.work.choose(RED); one.press(jacket);
  one.work.look('side');
  const side = one.find({ key: 'side', letter: 'D' }), other = one.find({ key: 'side', letter: 'D' }, 1);
  assert.equal(one.colorAt(side), RED);
  one.work.tool('pencil'); one.work.choose(BLUE); one.press(side);
  one.work.look('front'); one.work.tool('part'); one.work.choose(LIME); one.press(jacket);
  one.work.look('side');
  assert.deepEqual([one.colorAt(side), one.colorAt(other)], [BLUE, LIME]);
  one.work.undo();
  assert.equal(one.work.state().view, 'front', 'Undo shows the side it takes something back on');
});

test('another pose goes on the grid by itself, in plain colors and back, and Undo leads there again', () => {
  const one = open(alone()), first = one.work.poses[0];
  one.work.mirror(); one.work.tool('pencil'); one.work.choose(RED); one.press(one.find({ key: 'front' }, 30));
  one.work.pose(first.id);
  assert.deepEqual([one.work.state().pose.id, one.work.picture().key, one.work.here()], [first.id, first.poses[0], 'colored']);
  const place = one.find({ key: first.poses[0] }, 40), was = one.colorAt(place);
  one.work.choose(LIME); one.press(place);
  assert.equal(one.colorAt(place), LIME);
  one.work.plain(true);
  assert.deepEqual([one.work.here(), one.colorAt(place)], ['plain', was]);
  assert.equal(one.work.states().find(({ id }) => id === first.id).state, 'plain');
  keeps(alone(), one.result());
  one.work.plain(false);
  assert.deepEqual([one.work.here(), one.colorAt(place)], ['colored', LIME], 'what was corrected there is back');
  one.work.back();
  assert.deepEqual([one.work.state().pose, one.work.picture().key], [null, 'front']);
  one.work.undo();
  assert.equal(one.work.state().pose.id, first.id);
  one.work.pose('nobody');
  assert.equal(one.work.state().pose.id, first.id);
});

test('a pose has pixels to hide only once somebody painted, not when a part has another color', () => {
  const { work, press, find } = open(alone()), square = find({ key: 'front', letter: 'Y' });
  press(square);
  work.pose('front.oh');
  assert.deepEqual([work.here(), work.hasPixels()], ['colored', false]);
  work.back(); work.tool('pencil'); work.choose(BLUE); press(square);
  assert.equal(work.hasPixels(), false, 'the front is no pose');
  work.pose('front.oh');
  assert.equal(work.hasPixels(), true);
  work.plain(true);
  assert.deepEqual([work.here(), work.hasPixels()], ['plain', false]);
});

test('several pictures of one pose are gone through in turn, and one with the main drawing in it can’t be made plain by itself', () => {
  const one = open('bee'), [flying] = one.work.poses;
  one.work.pose(flying.id);
  const seen = [0, 1, 2, 3].map(() => { const { key } = one.work.picture(); one.work.turn(1); return key; });
  assert.deepEqual(seen, [...flying.poses, flying.poses[0]]);
  one.work.plain(true);
  assert.deepEqual([one.kept.length, one.work.here()], [0, 'colored']);
});

test('where too little of the paint found its place, one press brings what there is', () => {
  const found = ['kratt', 'dog', 'cat', 'axolotl', 'red-panda', 'medusa', 'bat', 'octopus', 'robot'].map(id => {
    const one = open(id), { figure } = one.work.seen(one.work.now(), 'front');
    one.work.mirror(); one.work.tool('pencil');
    [RED, LIME, BLUE].forEach((color, n) => { one.work.choose(color); const mine = figure.squares.filter(({ key, c, r }) => key === 'front' && (c + r) % 3 === n).map(({ c, r }) => [c, r]); if (mine.length) one.press(...mine); });
    return { one, unsure: one.work.states().filter(({ state }) => state === 'unsure') };
  }).find(({ unsure }) => unsure.length);
  assert.ok(found, 'one of them has such a pose');
  const { one, unsure } = found, [pose] = unsure, steps = one.kept.length;
  assert.equal(one.work.states()[0].state, 'unsure', 'they come first');
  one.work.bring(pose.id);
  assert.deepEqual([one.kept.length, one.work.states().find(({ id }) => id === pose.id).state], [steps + 1, 'colored']);
  one.work.undo();
  assert.equal(one.work.states().find(({ id }) => id === pose.id).state, 'unsure');
});

test('a side with too little of the paint says so until it’s looked after, wherever the grid is', () => {
  const { work, press } = open('medusa');
  press([6, 11]); work.tool('pencil'); work.choose(BLUE); press([4, 5], [7, 5]);
  assert.deepEqual([work.unsureSides(), work.here()], [['side'], 'colored']);
  work.look('side');
  assert.equal(work.here(), 'unsure');
  work.bring();
  assert.deepEqual([work.unsureSides(), work.here()], [[], 'colored']);
});

test('a name is a step, and until it has one it’s called nothing', () => {
  const one = open('bit');
  one.work.typing('  Sun  set '); one.work.end();
  assert.deepEqual([one.work.now().name, one.kept.length, one.result().name], ['Sun set', 1, 'Sun set']);
  one.work.typing(''); one.work.end();
  assert.deepEqual([one.work.now().name, one.kept.length], ['Sun set', 1], 'no name is none');
  one.work.undo();
  assert.deepEqual([one.work.now().name, one.work.workedOut().problem], ['', 'unchanged']);
});

test('one that is kept comes back as the very same as long as nobody changes it, and is another when its companion is', () => {
  const design = load('medusa'), first = open('medusa');
  first.work.choose(RED); first.press(first.find({ key: 'front', letter: 'D' }));
  const skin = keeps(design, first.result()), again = open('medusa', { skin });
  assert.deepEqual([again.result() === skin, again.work.now().name, again.work.id], [true, skin.name, ID]);
  const other = open('bit', { skin });
  assert.equal(other.work.another, true);
  assert.ok(other.result().id !== ID && other.result().id === other.result().id, 'an id of its own, the same one each time');
  other.work.choose(BLUE); other.press(other.find({ key: 'front' }));
  assert.equal(keeps(load('bit'), other.result()).id, other.work.workedOut().skin.id);
});

test('with more than 64 colors there is no skin, and one step back there is', () => {
  const one = open('medusa'), { figure } = one.work.seen(one.work.now(), 'front'), own = figure.squares.filter(({ key }) => key === 'front');
  one.work.mirror(); one.work.tool('pencil');
  for (let i = 0; i < 65; i++) { one.work.choose(`#${(0x400000 + i * 0x010203).toString(16)}`); one.press([own[i].c, own[i].r]); }
  assert.deepEqual([one.work.workedOut().problem, one.result()], ['colors', null]);
  one.work.undo();
  assert.equal(one.work.workedOut().problem, null);
});

// ---------- Clawd, whose body is a block (engine/block.js) ----------
// The colors on the grid, and what the companion itself shows as it stands with that skin on: rows of colors, null where nothing is.
const grid = one => one.work.picture().colors.map(row => [...row].map(color => color?.toLowerCase() ?? null));
function shown(one, view) {
  const its = one.work.dressed(one.work.workedOut()), look = lookFor(its, ID), design = look.design ?? its, [bw, bh, leg] = design.shapes[view === 'side' ? 'side' : 'normal'], top = new Map();
  assert.equal(design.body.kind, 'block');
  for (const { px } of buildCompanion(design, { view, bw, bh, leg, face: 1, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', pace: 0 }, 0).layers) for (const [c, r, tag, ink] of px) top.set(`${c},${r}`, [c, r, colorOf(tag, c, r, 0, look, ink).toLowerCase()]);
  const all = [...top.values()], left = Math.min(...all.map(([c]) => c)), high = Math.min(...all.map(([, r]) => r)), rows = Array.from({ length: 5 }, () => Array(Math.max(...all.map(([c]) => c)) - left + 1).fill(null));
  for (const [c, r, color] of all) rows[r - high][c - left] = color;
  return rows;
}

test('Clawd: “A part” colors him with his arms and legs in one step, or his eyes, and gives them their own color again', () => {
  const one = open('clawd'), eye = one.find({ part: 'eye' }), body = one.find({ key: 'front' }), arm = one.find({ part: 'arms' }), leg = one.find({ part: 'legs' }), was = one.all();
  assert.deepEqual([one.work.views, one.work.poses, one.work.state().mirror], [['front', 'side'], [], true]);
  assert.deepEqual([body, arm, leg, eye].map(square => one.work.aim(square).length), [54, 4, 4, 2]);
  one.work.choose(BLUE); one.press(body);
  assert.deepEqual([one.kept.length, grid(one).flat().filter(color => color === BLUE).length, one.result().colors], [1, 54, { arms: BLUE, legs: BLUE, body: BLUE }]);
  one.work.choose(LIME); one.press(eye);
  assert.deepEqual([one.colorAt(eye), one.result().colors], [LIME, { arms: BLUE, legs: BLUE, eye: LIME, body: BLUE }]);
  // (On an arm the eraser means the arms, as the pencil does.)
  one.work.tool('eraser'); one.press(arm);
  assert.deepEqual(one.result().colors, { legs: BLUE, eye: LIME, body: BLUE });
  assert.equal(one.work.aim(body).length, 54);
  one.press(body);
  assert.deepEqual([one.result().colors, one.colorAt(leg), one.work.aim(body)], [{ eye: LIME }, '#d77757', null], 'and then nothing is left to take away there');
  one.press(eye);
  assert.deepEqual([one.all(), one.work.workedOut().problem], [was, 'unchanged']);
});

test('Clawd: the pencil colors single squares, both halves at once, and an arm all of it', () => {
  const one = open('clawd');
  one.work.tool('pencil'); one.work.choose(RED); one.press([4, 2]);
  assert.deepEqual(grid(one).flatMap((row, r) => row.flatMap((color, c) => (color === RED ? [[c, r]] : []))), [[4, 2], [11, 2]]);
  assert.deepEqual(one.result().drawings.front.ink, ['............', '............', '..A......A..', '............']);
  one.work.mirror(); one.work.choose(LIME); one.press([2, 0]);
  assert.deepEqual(one.result().drawings.front.ink[0], 'B...........');
  one.work.choose(BLUE); one.press(one.find({ part: 'arms' }));
  assert.deepEqual([one.result().colors, one.colorAt([3, 1])], [{ arms: BLUE }, '#d77757']);
  keeps(load('clawd'), one.result());
});

test('Clawd: the grid shows what he shows, from both sides, also begun from Gold, and what is kept shows the same', () => {
  for (const from of [undefined, 'gold', 'rainbow']) {
    const one = open('clawd', { from }), colorAll = work => { work.tool('pencil'); work.choose(RED); };
    colorAll(one.work); one.press([4, 0], [5, 0], [5, 1]); one.work.choose(BLUE); one.press([6, 3]); one.press(one.find({ part: 'legs' }));
    one.work.look('side'); one.work.choose(LIME); one.press([4, 3]);
    const again = open('clawd', { skin: keeps(load('clawd'), one.result()) });
    for (const view of ['front', 'side']) {
      one.work.look(view); again.work.look(view); one.work.workedOut();
      assert.deepEqual(grid(one), shown(one, view), `${from} ${view}`);
      assert.ok(new Set(grid(one).flat()).size > 4, `${from} ${view}: it's painted`);
      assert.deepEqual([grid(again), again.result()], [grid(one), one.result()], `${from} ${view}, opened again`);
    }
  }
});

test('for the preview it has this skin and its own ones, and the check of designs lets it through', () => {
  const one = open('medusa'), square = one.find({ key: 'front', letter: 'D' });
  one.work.tool('pencil'); one.work.choose(RED); one.press(square);
  const design = one.work.dressed(one.work.workedOut());
  assert.deepEqual(Object.keys(design.skins), [...Object.keys(load('medusa').skins), ID]);
  assert.deepEqual(cleanDesign(design, { made: false }).design.skins[ID].ink.colors, { [Object.keys(design.skins[ID].ink.colors)[0]]: RED });
});
