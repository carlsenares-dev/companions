import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test as nodeTest } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createPlayWork } from '../maker/editor/play-work.js';
import { createSelection } from '../maker/editor/play-selection.js';
import { cleanPlay, cleanAnimation } from '../engine/own-file.js';
import { layPlays } from '../engine/lay-plays.js';
import { cleanDesign } from '../engine/design-check.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { colorOf } from '../engine/pixels.js';
import { build } from '../maker/plans/free.js';
import { drawing, marked } from './lib/drawn-sources.mjs';

const checkout = new URL('../', import.meta.url);
const local = text => text.replaceAll(checkout.href, '').replaceAll(fileURLToPath(checkout), '');

function test(title, check) {
  nodeTest(title, context => {
    try {
      check(context);
    } catch (error) {
      if (error instanceof Error) {
        error.message = local(error.message);
        if (error.stack) error.stack = local(error.stack);
      }
      throw error;
    }
  });
}

const ID = 'my-000000000001';
const colors = { A: '#637484', B: '#c25521', C: '#215fc2', D: '#3e9b65' };
const art = ['.AABB.', 'AABBAA', 'AAAAAA', 'AAAAAA'];
function make(...args) {
  const { design } = build(drawing(...args), { name: 'Paper' });
  assert.ok(design, 'the source makes a companion');
  return cleanDesign({ ...design, id: ID }, { made: true }).design;
}
const paper = make(art, { colors, side: { art: ['AAAAAB', 'AAAAAA', 'AAAAAA', 'AAAAAA'] } });
const shipped = id => JSON.parse(readFileSync(new URL('../companions/' + id + '/design.json', import.meta.url)));
const raw = (arts = [art], { as = 'idle', times = 1, ...fields } = {}) => ({
  id: ID, name: 'Paper dance', as, view: 'front', ...(as === 'idle' && { times }),
  pictures: arts.map((rows, i) => Array.isArray(rows) ? { art: rows, ms: 100 + i } : rows),
  ...fields,
});
const workFor = (design, fields, hooks = {}) => createPlayWork({ design, id: ID, name: 'Paper dance', ...fields }, hooks);
const opened = (arts, fields, options, hooks) =>
  workFor(paper, { colors, follows: {}, reserved: [], play: raw(arts, fields), ...options }, hooks);

const chooseColor = (work, color) => work.choose(color);
const place = ([c, r]) => [c + 0.5, r + 0.5];

function setMirror(work, on) {
  if (work.state().mirror !== on) work.mirror(on);
}

function startStroke(work, square, color) {
  work.tool('pencil');
  chooseColor(work, color);
  work.down(place(square));
}

function stroke(work, square, color) {
  startStroke(work, square, color);
  work.up();
}

function nameAnimation(work, name) {
  work.typing(name);
  work.end();
}

function mixColor(work, letter, to) {
  work.chooser(work.row().colors[letter]);
  work.mix(to);
}

const finishColor = work => work.end();

function recolor(work, letter, to) {
  mixColor(work, letter, to);
  finishColor(work);
}

function floatPart(work) {
  work.tool('select');
  work.down(place([5, 5]));
  work.move([place([6, 5])]);
  work.up();
  work.nudge([0, 2]);
}

function dragHat(work) {
  work.hold('head');
  const { box: [c, r] } = work.marks()[0];
  work.down(place([c, r]), 'move');
  work.move([place([c, r + 1])]);
  work.up();
}

const inView = (design, view) => view === 'side' ? design.body.side : design.body;
const newColor = '#f467a9';
const otherColor = '#c49ef8';
const paint = { A: colors.A, B: colors.B };
const reasons = ['none', 'empty', 'room', 'size', 'kind', 'wrong'];
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const swap = (rows, c, r, ch) => rows.map((row, i) => i === r ? row.slice(0, c) + ch + row.slice(c + 1) : row);
const rowsOf = work => work.row().pictures.map(picture => picture.art);
const padded = art => [...Array(5).fill('.'.repeat(art[0].length + 6)), ...art.map(row => '...' + row + '...')];
const crop = (paper, art) => {
  const edge = (paper[0].length - art[0].length) / 2;
  return paper.slice(paper.length - art.length).map(row => row.slice(edge, edge + art[0].length));
};
const saved = work => {
  const result = work.result();
  assert.ok(result.out, 'the animation can be kept (reason: ' + result.problem + ')');
  return result.out;
};
const appearance = (rows, palette) => rows.map(row => [...row].map(ch => ch === '.' ? null : palette[ch]));
const stateOf = work => {
  const { open, ...row } = work.row();
  const { out, problem, less } = work.result();
  return { row, out, problem, less, name: work.now().name, as: work.state().as, view: work.state().view };
};

function samePixels(rig, looked, rows, palette, context) {
  const actual = new Map();
  const top = rig.bottom + 1 - rows.length;
  for (const layer of rig.layers) {
    assert.ok(!layer.limb, context + ' has a separately drawn limb');
    for (const [c, r, tag, ink] of layer.px ?? []) {
      const color = colorOf(tag, c, r, 0, looked, ink).toLowerCase();
      if (!color.endsWith('00') || color.length !== 9) actual.set((c - rig.L0) + ',' + (r - top), color.slice(0, 7));
    }
  }
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) {
    const location = c + ',' + r, letter = rows[r][c];
    const expected = letter === '.' ? null : palette[letter];
    const got = actual.get(location) || null;
    if (got !== expected) assert.equal(got, expected, context + ' at square ' + location);
    actual.delete(location);
  }
  assert.equal(actual.size, 0, context + ' has a square outside the grid');
}

function drawPictures(design, play, row, { face = 1, skin, palette = row.colors, floats = play.as === 'fly' } = {}) {
  const record = design.plays.find(item => item.id === ID);
  assert.ok(record, 'the preview contains the whole animation');
  assert.equal(record.steps.length, row.pictures.length);
  assert.equal(record.as, play.as);
  assert.equal(record.view, play.view);
  for (const field of ['stride', 'times', 'hit', 'back']) assert.equal(record[field], play[field], 'preview ' + field);
  const look = lookFor(design, skin);
  const side = record.view === 'side';
  const leg = floats ? design.shapes?.[side ? 'side' : 'normal']?.[2] ?? design.body.legs?.length ?? 0 : 0;
  for (const [i, picture] of row.pictures.entries()) {
    const [variant, ms] = record.steps[i];
    assert.equal(ms, picture.ms, 'picture ' + i + ' holds for ' + picture.ms + ' ms');
    const art = crop(picture.art, play.pictures[i].art);
    const rig = buildCompanion(design, {
      view: record.view, face, variant, bw: art[0].length, bh: art.length,
      leg, eyes: 'center', eyeColors: look.eyes, armL: 'side', armR: 'side', legs: 'stand', pace: 0,
      outfit: { head: 'none', body: 'none' },
    }, 0);
    const rows = face === -1 ? art.map(row => [...row].reverse().join('')) : art;
    samePixels(rig, look, rows, palette, 'picture ' + i);
  }
}

function verify(work, base, { allowRefusal = false, laid = new Map(), floats } = {}) {
  const result = work.result();
  if (result.out === null) {
    assert.ok(allowRefusal, 'the animation says ' + result.problem);
    assert.ok(reasons.includes(result.problem), 'a refused animation says why');
    assert.equal(result.design, null);
    return;
  }
  const { out, design } = result, { play, colors } = out;
  assert.equal(result.problem, null);
  const row = work.row();
  const open = work.picture();
  if (!open.held && !work.trial()) {
    assert.deepEqual(open.art, row.pictures[row.open].art);
    assert.deepEqual(open.colors, row.colors);
  }
  assert.deepEqual(row.pictures.map(({ art, ms }, i) => ({ art: crop(art, play.pictures[i].art), ms })), play.pictures.map(({ art, ms }) => ({ art, ms })));
  const fingerprint = JSON.stringify([out, row.colors]);
  const identical = laid.get(fingerprint);
  if (identical) {
    assert.deepEqual(design, identical, 'the same saved animation gives the same preview');
    return;
  }
  const clean = cleanPlay(play, colors);
  assert.equal(clean?.left, false, 'the saved animation needs no cleaning');
  assert.deepEqual(clean.play, play);
  const attached = layPlays(base, [play], out);
  assert.deepEqual(attached.left, [], 'the whole animation fits the companion');
  assert.deepEqual(attached.design, design, 'keeping it gives the same preview');
  if (!base.id) {
    const checked = cleanDesign(design, { made: true });
    assert.deepEqual(checked.notes, [], 'the made design has no notes');
    assert.deepEqual(checked.design, design);
  }
  drawPictures(design, play, row, { floats: floats ?? work.moments().some(({ as }) => as === 'fly') });
  if (laid.size >= 128) laid.delete(laid.keys().next().value);
  laid.set(fingerprint, design);
}

function begun(design, way = 'still', options = {}) {
  const work = workFor(design, options);
  assert.ok(work.ways().some(item => item.id === way), 'the ' + way + ' beginning is offered');
  work.begin(way);
  return work;
}

function oneStep(work, change, check = () => {}) {
  const before = work.now(), prior = stateOf(work);
  change();
  const after = work.now(), next = stateOf(work);
  assert.notStrictEqual(after, before, 'the action makes a step');
  check();
  work.undo();
  assert.strictEqual(work.now() === before, true, 'one Undo brings back the original state');
  assert.deepEqual(stateOf(work), prior);
  work.redo();
  assert.strictEqual(work.now() === after, true, 'one Redo brings back the change');
  assert.deepEqual(stateOf(work), next);
}

function noStep(work, change, message) {
  const prior = work.now(), can = work.can();
  change();
  assert.equal(work.now() === prior, true, 'the action leaves the animation alone');
  assert.deepEqual(work.can(), can);
  if (typeof message === 'string') assert.equal(work.state().message?.key, message);
  if (message === true) assert.ok(work.state().message?.key, 'the action explains why it cannot be done');
}

const eight = ['bit', 'ghost', 'camelia', 'cupid', 'goldfish', 'medusa', 'duck', 'cat'];
const grown = [
  ['Paper', paper],
  ['Boots', make(['..AAAA..', '.BAAAAB.', 'AAAAAAAA', '..A..A..', '..B..B..'], {
    colors: paint, kind: 'legs', arms: marked([1, 1, 1, 1], [6, 1, 6, 1]), legs: marked([2, 3, 2, 4], [5, 3, 5, 4]),
  })],
  ['Lantern', make(['.AAAA.', 'AABBAA', 'AAAAAA', '.AAAA.'], { colors: paint, kind: 'floats', height: 4 })],
  ['Mask', make(['..AAAA..', '.ABBBBA.', '.AAAAAA.', '..AAAA..'], {
    colors: paint, eyes: marked([2, 1, 2, 1], [5, 1, 5, 1]), side: { art: ['AAAABB', 'AAAAAB', '.AAAA.'] },
  })],
];

test('A hop on Bit can be painted and every saved picture plays in its grid colors.', () => {
  const design = shipped('bit'), work = begun(design, 'hop');
  verify(work, design);
  setMirror(work, false);
  stroke(work, [0, 0], newColor);
  verify(work, design);
  assert.equal(work.colorAt([0, 0]), newColor);
});

test('A single picture made from scratch can become a sleeping animation.', () => {
  const work = begun(paper, 'still', { as: 'sleep', colors: paint, reserved: [] });
  assert.equal(work.row().pictures.length, 1);
  verify(work, paper);
});

test('A walking companion shows all its hand-painted side pictures.', () => {
  const [name, design] = grown[1];
  const work = begun(design, 'still', { name, as: 'walk', colors: paint, reserved: [] });
  assert.equal(work.state().view, 'side');
  assert.ok(work.row().pictures.length >= 2);
  oneStep(work, () => stroke(work, [0, 0], newColor), () => verify(work, design));
});

test('Marigold shows the same side animation mirrored when it faces left.', () => {
  const design = shipped('goldfish'), work = workFor(design, { as: 'sleep' });
  assert.ok(work.views().includes('side'));
  work.look('side');
  work.begin('still');
  const result = work.result();
  verify(work, design);
  assert.equal(result.mirrored, true);
  drawPictures(result.design, result.out.play, work.row(), { face: -1 });
});

test('A block that does not say how large it stands explains why there is no animation to keep.', () => {
  const { shapes, ...clawd } = shipped('clawd'), work = workFor(clawd);
  assert.deepEqual(work.ways(), []);
  assert.equal(work.result().out, null);
  assert.ok(reasons.includes(work.result().problem));
  assert.equal(work.size(), null);
});

test('An imported picture keeps both same-colored letters, its hat and its shortest hold.', () => {
  const same = { A: paint.A, B: paint.A };
  const play = freeze(raw([{ art, ms: 80, head: { cols: [1, 4], top: 0 } }], { name: 'Two blues', times: 20 }));
  const follows = freeze({ A: 'A', B: 'B' });
  const work = opened(undefined, undefined, { colors: freeze(same), play, follows });
  const out = saved(work);
  assert.deepEqual({ play: out.play, colors: out.colors, follows: out.follows }, { play, colors: same, follows });
  verify(work, paper);
});

test('A stranger’s animation keeps all twenty-four pictures, its long holds and its there-and-back setting.', () => {
  const arts = Array.from({ length: 24 }, (_, i) => ({
    art: [i.toString(2).padStart(6, '0').replaceAll('0', 'A').replaceAll('1', 'B'), ...art.slice(1)],
    ms: i === 0 ? 80 : 5000,
    ...(i % 2 && { head: { cols: [1, 3], top: 1 } }),
  }));
  const play = freeze(raw(arts, { as: 'sleep', times: undefined, back: true }));
  const { times, ...sleep } = play;
  const work = opened(undefined, undefined, { colors: paint, play: freeze(sleep) });
  assert.deepEqual(saved(work).play, sleep);
  verify(work, paper);
});

test('An animation file opens with its original drawing, palette, letters and holds intact.', () => {
  const design = shipped('bit'), original = design.body.art;
  const letter = [...original.join('')].find(ch => Object.hasOwn(design.body.palette, ch));
  const A = design.body.palette[letter].slice(0, 7).toLowerCase();
  const palette = Object.fromEntries([...new Set(original.join(''))]
    .filter(ch => Object.hasOwn(design.body.palette, ch)).map(ch => [ch, design.body.palette[ch].toLowerCase()]));
  const on = { view: 'front', art: original, palette };
  const canvases = [80, 5000].map((ms, i) => ({
    art: original.map(row => [...row].map(ch => Object.hasOwn(design.body.palette, ch) ? 'A' : '.').join('')),
    ms, ...(i && { head: { cols: [3, 8], top: 2 } }),
  }));
  const payload = freeze({ play: raw(canvases, { times: 3 }), colors: { A }, follows: { A: letter }, on });
  const file = cleanAnimation({ format: 'companion-animation', version: 1, for: 'bit', ...payload });
  assert.equal(file?.left, false, 'the file is valid as written');
  const work = workFor(design, payload);
  assert.deepEqual(saved(work), payload);
  verify(work, design);
});

test('A freshly started animation records the main drawing of the view it was made on.', () => {
  const design = shipped('bit'), work = begun(design, 'still');
  const { on } = saved(work);
  assert.equal(on.view, work.state().view);
  assert.deepEqual(on.art, inView(design, on.view).art);
  verify(work, design);
});

test('A copied picture opens just after its original and can be painted on its own.', () => {
  const work = opened([art, swap(art, 0, 1, 'B')], {}, { colors: paint });
  const original = rowsOf(work), first = work.row().pictures[0];
  oneStep(work, () => work.add(0), () => {
    assert.deepEqual(rowsOf(work), [original[0], ...original]);
    assert.equal(work.state().open, 1);
    assert.notEqual(work.row().pictures[1].key, first.key);
    verify(work, paper);
  });
  setMirror(work, false);
  oneStep(work, () => stroke(work, [0, 0], newColor), () => {
    assert.equal(work.colorAt([0, 0]), newColor);
    assert.deepEqual(rowsOf(work).filter((_, i) => i !== 1), original);
    verify(work, paper);
  });
});

test('Moving a picture moves its hold, keeps its identity and changes the drawing order.', () => {
  const work = opened([art, swap(art, 1, 0, 'B'), swap(art, 2, 0, 'B')]);
  const pictures = work.row().pictures;
  oneStep(work, () => work.shift(0, 2), () => {
    assert.deepEqual(work.row().pictures, [pictures[1], pictures[2], pictures[0]]);
    verify(work, paper);
  });
});

test('Deleting a picture leaves its neighbors in order and Undo puts it back.', () => {
  const work = opened([art, swap(art, 1, 0, 'B'), swap(art, 2, 0, 'B')]);
  const pictures = work.row().pictures;
  oneStep(work, () => work.remove(1), () => {
    assert.deepEqual(work.row().pictures, [pictures[0], pictures[2]]);
    verify(work, paper);
  });
});

test('The last idle picture and the second walking picture cannot be deleted.', () => {
  const idle = opened();
  const walk = opened([art, art], { as: 'walk', stride: 3, times: undefined });
  noStep(idle, () => idle.remove(0), 'play.least');
  noStep(walk, () => walk.remove(1), 'play.least');
});

test('There is room to copy up to twenty-four pictures and the next copy is explained.', () => {
  const work = opened(Array(23).fill(art));
  work.add();
  assert.equal(work.row().pictures.length, 24);
  noStep(work, () => work.add(), 'play.most');
  verify(work, paper);
});

for (const [label, act] of [
  ['Opening', work => work.show(2)],
  ['Copying', work => work.add(-1)],
  ['Deleting', work => work.remove(2)],
  ['Timing', work => work.time(400, 2)],
]) test(label + ' a picture outside the row leaves the animation alone.', () => {
  const work = opened([art, art]);
  noStep(work, () => act(work));
  assert.equal(work.state().open, 0);
});

test('A person can set the fastest hold on one picture and the slowest hold on all pictures.', () => {
  const work = opened([art, art, art], { as: 'sleep', times: undefined });
  oneStep(work, () => work.time(80, 1), () => assert.deepEqual(work.row().pictures.map(p => p.ms), [100, 80, 102]));
  oneStep(work, () => work.time(5000), () => {
    assert.deepEqual(work.row().pictures.map(p => p.ms), [5000, 5000, 5000]);
    verify(work, paper);
  });
});

test('A picture moved past the end of the row is the last one.', () => {
  const work = opened([art, swap(art, 0, 0, 'B')]), [first, last] = work.row().pictures.map(({ key }) => key);
  oneStep(work, () => work.shift(0, 2), () => assert.deepEqual(work.row().pictures.map(({ key }) => key), [last, first]));
});

test('A hold outside the allowed range is the nearest one that is allowed.', () => {
  for (const [ms, held] of [[79, 80], [5001, 5000]]) {
    const work = opened();
    oneStep(work, () => work.time(ms, 0), () => assert.equal(work.row().pictures[0].ms, held));
    verify(work, paper);
  }
});

test('There and back holds the middle picture twice in each round.', () => {
  const work = opened([art, art, art]);
  oneStep(work, () => work.thereAndBack(true), () => {
    assert.equal(work.clock().round, 100 + 101 + 102 + 101);
    assert.equal(saved(work).play.pictures.length, 3);
    verify(work, paper);
  });
});

test('An idle can play once or twenty times, within twenty seconds.', () => {
  const work = opened();
  oneStep(work, () => work.often(20), () => assert.equal(work.clock().times, 20));
  oneStep(work, () => work.often(1), () => assert.equal(work.clock().times, 1));
  assert.equal(work.clock().most, 20);
  verify(work, paper);
});

test('A repeat count outside the limits is the nearest one that is allowed, and the most is known before.', () => {
  for (const [times, played] of [[0, 1], [5, 4], [21, 4]]) {
    const work = opened([{ art, ms: 5000 }]);
    assert.equal(work.clock().most, 4);
    work.often(times);
    assert.equal(work.clock().times, played);
    verify(work, paper);
  }
});

test('The previous picture is visible under the first one until the person turns it off.', () => {
  const other = swap(art, 0, 0, 'B'), work = opened([art, other], { as: 'sleep' });
  assert.deepEqual(work.picture().before, padded(other));
  noStep(work, () => work.before(false));
  assert.equal(work.picture().before, null);
  noStep(work, () => work.before(true));
  work.show(1);
  assert.deepEqual(work.picture().before, padded(art));
});

test('Widening and making the grid taller keeps the middle, ground and hat in place.', () => {
  const head = { cols: [1, 4], top: 1 }, work = opened([{ art, ms: 100, head }, art]);
  const before = saved(work);
  oneStep(work, () => work.more('sides'), () => {
    assert.deepEqual(work.size(), [14, 9]);
    assert.deepEqual(rowsOf(work)[0], padded(art).map(row => '.' + row + '.'));
    assert.deepEqual(saved(work), before);
  });
  oneStep(work, () => work.more('top'), () => {
    assert.deepEqual(work.size(), [14, 10]);
    assert.equal(rowsOf(work)[0][0], '.'.repeat(14));
    assert.deepEqual(saved(work), before);
    verify(work, paper);
  });
});

test('The grid stops growing at forty-eight squares and says why.', () => {
  const canvas = Array(48).fill('A'.repeat(48));
  const work = opened([canvas], {}, { colors: paint });
  for (const side of ['top', 'sides']) {
    assert.equal(work.fits(side), 'most');
    noStep(work, () => work.more(side), 'most');
  }
  verify(work, paper);
});

test('Medusa’s last space can be filled and the picture copied again.', () => {
  const design = shipped('medusa'), work = begun(design);
  setMirror(work, false);
  const room = work.pictureRoom(), [w] = work.size();
  assert.equal(room, 9);
  for (let i = 0; i < room; i++) {
    work.add();
    stroke(work, [i % w, 0], newColor);
  }
  assert.equal(work.pictureRoom(), 0);
  work.add();
  const pictures = work.result().out.play.pictures;
  assert.equal(pictures.length, 11);
  assert.deepEqual(pictures.at(-1), pictures.at(-2));
  verify(work, design);
});

test('A picture without its eyes makes the animation keep the painted eyes in the other picture.', () => {
  const base = { ...paper, body: { ...paper.body, eyes: { style: 'notch', at: [[1, 1], [4, 1]], color: colors.B, lid: colors.A } } };
  const blank = Array(4).fill('AAAAAA'), face = swap(swap(blank, 1, 1, 'B'), 4, 1, 'B');
  const work = workFor(base, { colors: paint, reserved: [], play: raw([face, blank]) });
  assert.deepEqual(work.result().eyes, { at: [1], all: true });
  verify(work, base);
});

test('An erased picture that shows too little is refused whole and points to the picture.', () => {
  const work = opened([art, art]);
  work.show(1);
  const [w, h] = work.size();
  work.tool('eraser');
  for (let r = 0; r < h; r++) {
    work.down([0.5, r + 0.5]);
    work.move([[w - 0.5, r + 0.5]]);
    work.up();
  }
  assert.equal(work.result().out, null);
  assert.equal(work.result().problem, 'empty');
  assert.deepEqual(work.result().at, [1]);
});

test('Painting a square changes only that square in only the open picture.', () => {
  const work = opened([art, art], {}, { colors: paint });
  setMirror(work, false);
  const before = work.row();
  oneStep(work, () => stroke(work, [4, 5], newColor), () => {
    const row = work.row(), letter = row.pictures[0].art[5][4];
    assert.equal(row.colors[letter], newColor);
    assert.deepEqual(rowsOf(work), [padded(swap(art, 1, 0, letter)), padded(art)]);
    assert.deepEqual(appearance(row.pictures[1].art, row.colors), appearance(padded(art), before.colors));
    verify(work, paper);
  });
});

test('Painting forty-one new colors leaves the old squares in their original colors.', () => {
  const canvas = Array(8).fill('AAAAAA'), work = opened([canvas, canvas], {}, { colors: { A: colors.A } });
  setMirror(work, false);
  for (let n = 0; n < 41; n++) stroke(work, [3 + n % 6, 5 + Math.floor(n / 6)], '#' + (0x123400 + n).toString(16));
  const row = work.row();
  assert.equal(new Set([...row.pictures[0].art.join('').replaceAll('.', '')]).size, 42);
  assert.deepEqual(appearance(row.pictures[1].art, row.colors), appearance(padded(canvas), colors));
  verify(work, paper);
});

test('Moving a selection keeps the two lookalike letters distinct.', () => {
  const work = opened([art, art], {}, { colors: { A: colors.A, B: colors.A } });
  const clipboard = { piece: null };
  const selection = createSelection({
    hand: () => ({}), art: () => art, keep: () => assert.fail('checking paste changes a picture'),
    colorOf: letter => colors[letter], bring: () => null, size: () => [6, 4], clipboard, changed: () => {},
  });
  assert.equal(selection.canPaste(), false, 'paste is unavailable before anything is copied');
  const before = rowsOf(work);
  floatPart(work);
  work.confirm();
  assert.deepEqual(rowsOf(work), [padded(['.A..B.', 'AABBAA', 'AAABAA', 'AAAAAA']), before[1]]);
  work.undo();
  assert.deepEqual(rowsOf(work), before);
  verify(work, paper);
});

test('Changing the idle to a walk and back restores the single picture and its timing.', () => {
  const work = opened([{ art, ms: 499, head: { cols: [1, 4], top: 1 } }], { times: 7 });
  const idle = saved(work), before = work.row();
  oneStep(work, () => work.moment('walk'), () => {
    assert.equal(work.state().view, 'front');
    assert.deepEqual(rowsOf(work), [padded(art), padded(art)]);
    verify(work, paper);
  });
  oneStep(work, () => work.moment('idle'), () => {
    assert.deepEqual(saved(work), idle);
    assert.deepEqual(work.row().pictures, before.pictures);
    verify(work, paper);
  });
});

test('A short bug attack recovers its longer nap holds when it becomes a nap again.', () => {
  const work = opened(Array.from({ length: 3 }, () => ({ art, ms: 5000 })), { as: 'sleep', times: undefined, back: true });
  const nap = saved(work);
  work.moment('attack');
  assert.ok(work.clock().round <= 10000);
  assert.ok(work.result().less.includes('ms'));
  verify(work, paper);
  work.moment('sleep');
  assert.deepEqual(saved(work), nap);
});

test('A companion that walks is told why these pictures cannot be used for flying.', () => {
  const work = opened();
  assert.ok(!work.moments().some(({ as, why }) => as === 'fly' && why === null));
  noStep(work, () => work.moment('fly'), 'play.not.kind');
});

test('Ghost, Camelia and Cupid explain the flight size limit before a picture is made.', () => {
  for (const id of ['ghost', 'camelia', 'cupid']) {
    const work = workFor(shipped(id));
    assert.equal(work.moments().find(({ as }) => as === 'fly')?.why, 'size', id);
  }
});

test('A flying animation cannot make its grid taller or wider.', () => {
  const design = grown[2][1], work = begun(design, 'still', { as: 'fly', colors: paint, reserved: [] });
  assert.equal(work.state().as, 'fly');
  for (const side of ['top', 'sides']) {
    assert.equal(work.fits(side), 'fly');
    noStep(work, () => work.more(side), 'play.flyRoom');
  }
  verify(work, design);
});

test('Choosing another view gives a chance to stay before replacing the pictures.', () => {
  const work = opened([art, art]);
  const before = saved(work);
  work.anew('side');
  assert.deepEqual(saved(work), before);
  work.stay();
  assert.deepEqual(saved(work), before);
  work.anew('side');
  work.begin('still');
  assert.equal(work.state().view, 'side');
  verify(work, paper);
  work.undo();
  assert.deepEqual(saved(work), before);
  assert.deepEqual([work.state().begins, work.state().view], [false, 'front'], 'the old pictures are on the grid, not the choice');
});

test('Changing a shared color repaints every picture and leaves reserved source colors as they were.', () => {
  const given = freeze({ ...paint, C: colors.C });
  const follows = freeze({ A: 'A', B: 'B', C: 'C' });
  const work = opened([art, art], {}, { colors: given, follows, reserved: ['A', 'C'] });
  oneStep(work, () => recolor(work, 'A', newColor), () => {
    const { colors: keptColors, follows: keptFollows, play } = saved(work);
    assert.equal(keptColors.A, given.A);
    assert.equal(keptColors.C, given.C);
    assert.equal(keptFollows.A, 'A');
    assert.equal(keptFollows.C, 'C');
    for (const picture of play.pictures) {
      const replacement = picture.art[0][1];
      assert.notEqual(replacement, 'A');
      assert.equal(keptFollows[replacement], undefined);
      assert.deepEqual(appearance(picture.art, keptColors), appearance(art, { ...given, A: newColor }));
    }
    verify(work, paper);
  });
});

test('A followed color changes with the companion’s skin until the person mixes a color of their own.', () => {
  const changedSkin = '#d790c8';
  const base = { ...paper, skins: { tint: { label: 'Tint', colors: { A: changedSkin } } } };
  const work = workFor(base, { colors: paint, follows: { A: 'A' }, reserved: [], play: raw([art, art]) });
  const showTint = A => {
    const { design, out } = work.result();
    drawPictures(design, out.play, work.row(), { skin: 'tint', palette: { ...work.row().colors, A } });
  };
  showTint(changedSkin);
  oneStep(work, () => recolor(work, 'A', newColor), () => {
    assert.equal(saved(work).follows.A, undefined);
    showTint(newColor);
    verify(work, base);
  });
  work.undo();
  showTint(changedSkin);
});

test('An unused picture color goes out of the saved palette and comes back with Undo.', () => {
  const work = opened([art], {}, { colors: paint });
  oneStep(work, () => recolor(work, 'B', otherColor), () => assert.equal(saved(work).colors.B, otherColor));
  oneStep(work, () => {
    setMirror(work, false);
    startStroke(work, [6, 5], colors.A);
    work.move([[7.5, 5.5], [6.5, 6.5], [5.5, 6.5]]);
    work.up();
  }, () => assert.ok(!Object.values(saved(work).colors).includes(otherColor)));
});

test('A hat dragged into place stays there when its picture is painted and comes back with Redo.', () => {
  const head = { cols: [1, 4], top: 1 }, work = opened([{ art, ms: 100, head }], {}, { colors: paint });
  work.hat(true);
  oneStep(work, () => dragHat(work), () => assert.notDeepEqual(saved(work).play.pictures[0].head, head));
  const adjusted = saved(work).play.pictures[0].head;
  oneStep(work, () => stroke(work, [3, 5], newColor), () => {
    assert.deepEqual(saved(work).play.pictures[0].head, adjusted);
    verify(work, paper);
  });
});

test('Undo and Redo restore the exact pictures, colors, name, holds, moment and hat after each action.', () => {
  const work = opened([{ art, ms: 100, head: { cols: [1, 4], top: 1 } }, art], {}, { colors: paint });
  setMirror(work, false);
  work.hat(true);
  const steps = [
    () => stroke(work, [0, 0], newColor),
    () => work.add(),
    () => work.time(321),
    () => work.shift(1, 2),
    () => nameAnimation(work, 'Paper lantern'),
    () => work.moment('sleep'),
    () => dragHat(work),
    () => work.remove(0),
  ];
  const history = [stateOf(work)];
  for (const step of steps) {
    step();
    const next = stateOf(work);
    assert.notDeepEqual(next, history.at(-1), 'each action changes something');
    history.push(next);
    verify(work, paper);
  }
  for (const expected of history.slice(0, -1).reverse()) {
    assert.equal(work.can().undo, true);
    work.undo();
    assert.deepEqual(stateOf(work), expected);
  }
  assert.equal(work.can().undo, false);
  for (const expected of history.slice(1)) {
    assert.equal(work.can().redo, true);
    work.redo();
    assert.deepEqual(stateOf(work), expected);
  }
  assert.equal(work.can().redo, false);
});

test('Looking around and doing the same thing again adds no Undo step and keeps Redo available.', () => {
  const work = opened([art, art], {}, { colors: paint });
  work.add();
  work.undo();
  for (const act of [
    () => work.show(1), () => work.shift(1, 1), () => work.time(101, 1),
    () => work.thereAndBack(false), () => work.often(1), () => work.moment('idle'),
    () => nameAnimation(work, 'Paper dance'), () => work.before(false),
  ]) noStep(work, act);
  work.redo();
  assert.equal(work.row().pictures.length, 3);
});

const interruptions = {
  'copy a picture': work => work.add(),
  'open a picture': work => work.show(1),
  'turn to the next picture': work => work.turn(1),
  'move a picture': work => work.shift(0, 1),
  'remove a picture': work => work.remove(1),
  'change a hold': work => work.time(240, 1),
  'change the return trip': work => work.thereAndBack(true),
  'change the repeat count': work => work.often(2),
  'change the moment': work => work.moment('sleep'),
  'ask for a new view': work => work.anew('side'),
  'add room above': work => work.more('top'),
  'add room on the sides': work => work.more('sides'),
  'toggle the previous picture': work => work.before(false),
  'try a hat': work => work.hat(true),
  'change the tool': work => work.tool('fill'),
  'change the color': work => chooseColor(work, otherColor),
  'rename the animation': work => nameAnimation(work, 'Another dance'),
  'undo a step': work => work.undo(),
  'redo a step': work => work.redo(),
  'close the editor': work => work.close(),
  'toggle mirroring': work => work.mirror(),
};

for (const [label, start, finish] of [
  ['a stroke', e => startStroke(e, [0, 0], newColor), e => e.up()],
  ['a color mixture', e => mixColor(e, 'B', newColor), e => finishColor(e)],
  ['a floating selection', e => floatPart(e), e => e.confirm()],
]) test('Starting another action keeps ' + label + ' as its own Undo step.', () => {
  const failures = [];
  for (const [name, interrupt] of Object.entries(interruptions)) {
    const kept = [];
    const baseline = opened([art, swap(art, 0, 1, 'B')], {}, { colors: paint });
    const work = opened([art, swap(art, 0, 1, 'B')], {}, { colors: paint }, { kept: about => kept.push(about) });
    try {
      for (const editor of [baseline, work]) {
        setMirror(editor, false);
        start(editor);
      }
      finish(baseline);
      assert.notEqual(baseline.can().undo, false, 'finishing the open change makes a step');
      kept.length = 0;
      interrupt(work);
      assert.ok(kept.length, 'the unfinished change was kept');
      assert.deepEqual(work.row(kept[0]).pictures, baseline.row().pictures, 'the first step is the same as finishing it');
      assert.deepEqual(work.result(kept[0]).out, baseline.result().out);
    } catch (error) {
      failures.push(name + ' — ' + error.message.split('\n')[0]);
    }
  }
  assert.deepEqual(failures, []);
});

test('An asymmetric picture begins with mirroring off, and a symmetric one can be painted on both sides.', () => {
  const asymmetry = ['....B.', '.AAAA.', '.AAAA.', '.AAAA.'];
  const asymmetric = opened([asymmetry], {}, { colors: paint });
  assert.equal(asymmetric.state().mirror, false);
  const symmetric = opened([['......', '.AAAA.', '.AAAA.', '.AAAA.']], {}, { colors: paint });
  setMirror(symmetric, true);
  stroke(symmetric, [0, 0], newColor);
  assert.equal(symmetric.colorAt([0, 0]), newColor);
  assert.equal(symmetric.colorAt([symmetric.size()[0] - 1, 0]), newColor);
  verify(symmetric, paper);
});

function dayRandom(seed) {
  let state = Math.imul(seed + 1, 0x9e3779b9);
  return limit => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 0x100000000) * limit);
  };
}

function randomAction(work, number) {
  const n = work.row().pictures.length;
  const [w, h] = work.size() ?? [1, 1];
  const i = number(n + 2) - 1, j = number(n + 2) - 1;
  const [c, r] = [number(w), number(h)];
  const color = [newColor, otherColor, '#078abf', colors.A, colors.B][number(5)];
  const moment = ['idle', 'walk', 'fly', 'sleep', 'attack'][number(5)];
  const edits = [
    ['paint ' + c + ',' + r, () => stroke(work, [c, r], color)],
    ['start a stroke', () => startStroke(work, [c, r], color)],
    ['copy ' + i, () => n < 7 && work.add(i)],
    ['move ' + i + ' to ' + j, () => work.shift(i, j)],
    ['remove ' + i, () => work.remove(i)],
    ['set a hold', () => work.time([79, 80, 175, 5000, 5001][number(5)], i)],
    ['set return trip', () => work.thereAndBack(!!number(2))],
    ['set the repeat count', () => work.often(1 + number(22))],
    ['change to ' + moment, () => work.moment(moment)],
    ['add some room', () => w < 32 && h < 32 && work.more(number(2) ? 'sides' : 'top')],
    ['rename', () => nameAnimation(work, ['Lantern', 'Boots', 'Evening', 'Paper dance'][number(4)])],
  ];
  const gestures = [
    ['finish the stroke', () => work.up()],
    ['continue the stroke', () => work.move([place([c, r])])],
    ['open ' + i, () => work.show(i)],
    ['turn to another picture', () => work.turn(number(2) ? 1 : -1)],
    ['pick the color of a square', () => work.pick([c, r])],
    ['choose a color', () => chooseColor(work, color)],
    ['toggle the previous picture', () => work.before(!!number(2))],
    ['toggle mirroring', () => setMirror(work, !!number(2))],
    ['try a hat', () => work.hat(!!number(2))],
    ['Undo', () => work.undo()],
    ['Redo', () => work.redo()],
    ['choose a tool', () => work.tool(['eraser', 'fill', 'pencil', 'select'][number(4)])],
    ['cancel the open action', () => work.takeBack()],
  ];
  const choose = number(5) === 0 ? edits : gestures;
  return choose[number(choose.length)];
}

function playDay(seed, design, options, laid, failures, replaying, floats) {
  const number = dayRandom(seed), work = workFor(design, options);
  const start = work.now(), transcript = [];
  const checked = new WeakMap();
  const check = (at, action) => {
    try {
      const about = work.now(), result = work.result(about);
      if (replaying) return;
      if (checked.has(about)) {
        assert.strictEqual(result, checked.get(about), 'the same editing state keeps the same result');
      } else {
        verify(work, design, { allowRefusal: true, laid, floats });
        checked.set(about, result);
      }
    } catch (error) {
      const message = error.message.split('\n')[0];
      if (!failures.has(message)) failures.set(message, 'seed ' + seed + ', action ' + at + ' (' + action + ') — ' + message);
    }
  };
  for (let at = 1; at <= 60; at++) {
    let action = 'choose an action';
    try {
      const [name, doIt] = randomAction(work, number);
      action = name;
      doIt();
      check(at, action);
      transcript.push(JSON.stringify([action, work.now(), work.state(), work.can()]));
    } catch (error) {
      const message = error.message.split('\n')[0];
      if (!failures.has(message)) failures.set(message, 'seed ' + seed + ', action ' + at + ' (' + action + ') — ' + message);
      transcript.push(action + ' threw ' + message);
    }
  }
  let undos = 0;
  while (work.can().undo && undos < 181) {
    work.undo();
    check('Undo ' + ++undos, 'undo');
    transcript.push(JSON.stringify(work.now()));
  }
  assert.equal(work.can().undo, false, 'Undo reaches the start in seed ' + seed);
  assert.equal(work.now() === start, true, 'Undo restores the starting state in seed ' + seed);
  return transcript;
}

function firstDifference(first, again, field = '') {
  if (first === again) return null;
  if (first && again && typeof first === 'object' && typeof again === 'object') {
    for (const part of new Set([...Object.keys(first), ...Object.keys(again)])) {
      const difference = firstDifference(first[part], again[part], field ? field + '.' + part : part);
      if (difference) return difference;
    }
    return null;
  }
  return field + ' was ' + JSON.stringify(first) + ', then ' + JSON.stringify(again);
}

test('Each numbered day of editing replays exactly and Undo takes it back to its start.', t => {
  const count = Number(process.env.PLAY_WORK_OUTSIDE ?? 300);
  const only = process.env.PLAY_WORK_OUTSIDE_SEED;
  assert.ok(Number.isSafeInteger(count) && count > 0, 'PLAY_WORK_OUTSIDE is a positive day count');
  const fixtures = [...eight.map(id => [id, shipped(id), {}]),
    ...grown.map(([name, design]) => [name, design, { colors: paint, reserved: [] }])]
    .map(([name, design, options]) => {
      const start = workFor(design, options);
      const floats = start.moments().some(({ as }) => as === 'fly');
      const ways = start.ways();
      start.begin(ways.find(({ id }) => id === 'breathe')?.id ?? 'still');
      return { name, design, options: { ...options, ...saved(start) }, floats, laid: new Map() };
    });
  const days = only === undefined ? Array.from({ length: count }, (_, n) => n) : [Number(only)];
  assert.ok(days.every(seed => Number.isSafeInteger(seed) && seed >= 0), 'day numbers are nonnegative integers');
  const failures = new Map();
  for (const seed of days) {
    const { name, design, options, floats, laid } = fixtures[seed % fixtures.length];
    try {
      const runs = [false, true].map(replaying => {
        try {
          return playDay(seed, design, options, laid, failures, replaying, floats);
        } catch (error) {
          const message = error.message.split('\n')[0];
          if (!failures.has(message)) failures.set(message, 'seed ' + seed + ' (' + name + ') — ' + message);
          return null;
        }
      });
      const [first, again] = runs;
      if (!first || !again) continue;
      assert.equal(again.length, first.length, name + ' replays the same number of steps for seed ' + seed);
      const differs = again.findIndex((step, i) => step !== first[i]);
      if (differs !== -1) {
        const label = differs < 60 ? 'action ' + (differs + 1) : 'Undo ' + (differs - 59);
        const snapshot = text => {
          try { return JSON.parse(text); } catch { return text; }
        };
        const earlier = snapshot(first[differs]), later = snapshot(again[differs]);
        const difference = differs < 60 && Array.isArray(earlier) && Array.isArray(later)
          ? earlier[0] + ', ' + firstDifference(
            { action: earlier[0], saved: earlier[1], controls: earlier[2], history: earlier[3] },
            { action: later[0], saved: later[1], controls: later[2], history: later[3] })
          : firstDifference(earlier, later);
        assert.fail(name + ' replays differently at ' + label + ' in seed ' + seed + ' (' + difference + ')');
      }
    } catch (error) {
      const message = error.message.split('\n')[0];
      if (!failures.has(message)) failures.set(message, 'seed ' + seed + ' (' + name + ') — ' + message);
    }
  }
  t.diagnostic(days.length + ' days of 60 actions were played twice. Set PLAY_WORK_OUTSIDE_SEED to replay a single day.');
  assert.equal(failures.size, 0, [...failures.values()].slice(0, 8).join('\n'));
});
