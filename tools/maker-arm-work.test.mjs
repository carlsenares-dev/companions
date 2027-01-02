import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LARGEST, SMALLEST } from '../engine/made-source.js';
import { colorOf, marksOf, markSized } from '../maker/editor/marks.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import { move, resize, shift } from '../maker/source.js';
import { drawing, marked } from './lib/drawn-sources.mjs';

const red = '#aa2222', amber = '#ca781f', green = '#22aa22', blue = '#2244cc';
const left = { row: 1, at: 0, width: 2, length: 3, color: red, hand: amber };
const right = { row: 3, at: -1, width: 1, length: 2, color: green, hand: green };
const body = Array(8).fill('...BBBB...');
const ready = (l = left, r = right, style = 'block') => ({
  how: 'added', ...(style === 'block' && { style }), ...(l ?? r),
  ...(l && r ? { right: r } : { only: l ? 'left' : 'right' }),
});

function editor(source) {
  const kept = [];
  const work = createWork({ source, name: 'Two colors' }, {
    kept: about => kept.push(about), changed() {}, release() {},
  });
  return { work, kept };
}

function armPair(part) {
  if (part.how !== 'added') return [null, null];
  const get = arm => ({
    row: arm.row ?? 0, at: arm.at ?? 0,
    ...(part.style === 'block' && { width: arm.width ?? 2, length: arm.length ?? 4 }),
    color: arm.color, ...(part.style === 'block' && { hand: arm.hand ?? arm.color }),
  });
  return [part.only === 'right' ? null : get(part), part.only === 'left' ? null : get({ ...part, ...(!part.only && part.right) })];
}

function exceptArms(source) {
  const { arms, ...front } = source.front;
  if (source.side?.from !== 'drawn') return { ...source, front };
  const { arms: sideArms, ...side } = source.side;
  return { ...source, front, side };
}

function expectArms(source, expected) {
  assert.deepEqual(armPair(source.front.arms), expected);
  assert.deepEqual(marksOf(source, 'front', 'arms').map(mark => mark.id),
    expected.flatMap((arm, i) => arm ? [`arms:${i}`] : []));
}

function hold(work, i) {
  if (work.state().about !== 'arms') work.known('arms');
  work.hold(`arms:${i}`);
}

function moveArm(work, i, by) {
  hold(work, i);
  assert.equal(work.nudge(by), true);
  work.confirm();
}

function sizeArm(work, i, way, by) {
  hold(work, i);
  const [l, t, r, b] = work.marks().find(mark => mark.id === `arms:${i}`).box;
  const cell = [way[0] > 0 ? r : l, way[1] > 0 ? b : t];
  work.down(cell, { id: `arms:${i}`, way });
  work.move([[cell[0] + by[0], cell[1] + by[1]]]);
  work.up();
}

function tintArm(work, i, color) {
  hold(work, i);
  work.tint('arms');
  work.mix(color);
  work.end();
}

function removeArm(work, i) {
  hold(work, i);
  work.away(`arms:${i}`);
}

function assertSingleStep(work, kept, before, change) {
  const snapshot = structuredClone(before);
  change();
  const after = work.now().source;
  const edited = structuredClone(after);
  assert.deepEqual(before, snapshot, 'editing leaves the previous source intact');
  assert.notDeepEqual(after, before, 'the edit changed the source');
  assert.equal(kept.length, 1, 'one completed edit was kept');
  work.undo();
  assert.deepEqual(work.now().source, snapshot);
  assert.equal(work.can().undo, false, 'one Undo reaches the starting drawing');
  work.redo();
  assert.deepEqual(work.now().source, edited);
  assert.equal(work.can().redo, false);
  return after;
}

const actions = {
  'Moving right': {
    run: work => moveArm(work, 1, [1, 1]),
    left: { ...left, at: -1, row: 2 }, right: { ...right, at: -2, row: 4 },
  },
  'Sizing right': {
    run: work => sizeArm(work, 1, [1, 1], [1, 1]),
    left: { ...left, width: 3, length: 4 }, right: { ...right, width: 2, length: 3 },
  },
  'Tinting right': {
    run: work => tintArm(work, 1, blue),
    left: { ...left, color: blue, hand: blue }, right: { ...right, color: blue, hand: blue },
  },
  'Removing right': { run: work => removeArm(work, 1), left: null, right: null },
};

for (const [action, edit] of Object.entries(actions)) {
  for (const mirror of [false, true]) {
    test(`${action} ${mirror ? 'with both sides on changes both unequal arms' : 'with both sides off leaves the left arm alone'}`, () => {
      const source = drawing(body, { arms: ready() });
      const { work, kept } = editor(source);
      if (!mirror) work.mirror();
      const after = assertSingleStep(work, kept, source, () => edit.run(work));
      expectArms(after, [mirror ? edit.left : left, edit.right]);
      assert.deepEqual(exceptArms(after), exceptArms(source));
    });
  }
}

test('the switch leaves both history stacks, the drawing and the held frame alone', () => {
  const source = drawing(body, { arms: ready() });
  const { work, kept } = editor(source);
  hold(work, 1);
  assert.equal(work.state().mirror, true);
  work.mirror();
  assert.equal(work.state().mirror, false);
  assert.equal(work.state().mark, 'arms:1');
  assert.equal(work.now().source, source);
  assert.deepEqual(work.can(), { undo: false, redo: false });
  assert.equal(kept.length, 0);
  moveArm(work, 1, [0, 1]);
  const after = work.now().source;
  work.undo();
  const count = kept.length;
  work.mirror();
  assert.equal(work.state().mirror, true);
  assert.deepEqual(work.can(), { undo: false, redo: true });
  assert.equal(kept.length, count);
  assert.equal(work.now().source, source);
  work.redo();
  assert.equal(work.now().source, after);
  assert.equal(work.state().mirror, true);
});

test('a held right frame supplies its own tint with both sides off', () => {
  const source = drawing(body, { arms: ready() });
  const { work } = editor(source);
  work.mirror();
  hold(work, 1);
  assert.equal(work.tinting(), green);
  assert.equal(colorOf(source.front.arms, 1), green);
  hold(work, 0);
  assert.equal(work.tinting(), red);
});

test('applying the left arm color to both arms also tints a different right arm', () => {
  const l = { row: 0, color: red }, r = { row: 1, color: green };
  const source = drawing(['.BB.', '.BB.', '.BB.', '.BB.'], { arms: ready(l, r, 'thin') });
  const { work, kept } = editor(source);
  tintArm(work, 1, red);
  expectArms(work.now().source, [{ ...l, at: 0 }, { ...r, at: 0, color: red }]);
  assert.equal(kept.length, 1);
  work.undo();
  assert.deepEqual(work.now().source, source);
});

test('a move and a resize stop each arm at its own limits', () => {
  const l = { ...left, row: 0, at: -8, width: 6 }, r = { ...right, row: 2 };
  const { work } = editor(drawing(body, { arms: ready(l, r) }));
  moveArm(work, 1, [1, -1]);
  expectArms(work.now().source, [l, { ...r, row: 1, at: -2 }]);
  sizeArm(work, 1, [1, 0], [1, 0]);
  expectArms(work.now().source, [l, { ...r, row: 1, at: -2, width: 2 }]);
});

test('a lone right arm keeps its frame and never grows a partner', () => {
  const { work } = editor(drawing(body, { arms: ready(null, right) }));
  moveArm(work, 1, [0, 1]);
  sizeArm(work, 1, [1, 0], [1, 0]);
  tintArm(work, 1, blue);
  expectArms(work.now().source, [null, { ...right, row: 4, width: 2, color: blue, hand: blue }]);
  removeArm(work, 1);
  expectArms(work.now().source, [null, null]);
});

test('changing the kind of ready arms keeps the lone right arm at its own place and color', () => {
  const source = drawing(body, { arms: ready(null, right) });
  const { work, kept } = editor(source);
  work.known('arms');
  const after = assertSingleStep(work, kept, source, () => work.ready('thin'));
  expectArms(after, [null, { row: right.row, at: right.at, color: right.color }]);
});

for (const mirror of [false, true]) {
  test(`sizing the visible arm from the drawn side ${mirror ? 'also sizes its partner' : 'keeps its partner the same size'}`, () => {
    const source = drawing(body, { arms: ready(), side: {
      art: body, arms: ready({ ...left, row: 2, at: 1 }, { width: 1, length: 2, color: green, hand: green }),
    } });
    const { work, kept } = editor(source);
    work.look('front');
    if (work.state().mirror !== mirror) work.mirror();
    work.look('side');
    assert.equal(work.state().view, 'side');
    const after = assertSingleStep(work, kept, source, () => sizeArm(work, 0, [0, 1], [0, 1]));
    expectArms(after, [{ ...left, length: 4 }, { ...right, length: mirror ? 3 : 2 }]);
    assert.equal(after.side.arms.row, 2);
    assert.equal(after.side.arms.at, 1);
    assert.deepEqual(exceptArms(after), exceptArms(source));
  });
}

test('editing arms leaves eyes, legs and the hanging part alone in both views and in the built design', () => {
  const art = ['..........', '...BBBB...', '...BEBBT..', '...BBBBT..', '...BBBB...', '...BBBB...', '...F..F...', '..........'];
  const parts = { arms: ready(), eyes: marked([4, 2, 4, 2]), legs: marked([3, 6, 3, 6], [6, 6, 6, 6]), hanging: marked([7, 2, 7, 3]) };
  const source = drawing(art, { ...parts, kind: 'legs', side: { art, ...parts } });
  const { work } = editor(source);
  work.mirror();
  const before = build(source).design;
  assert.ok(before);
  moveArm(work, 1, [1, 1]);
  tintArm(work, 1, blue);
  const after = work.now().source;
  assert.deepEqual(exceptArms(after), exceptArms(source));
  const rebuilt = build(after).design;
  assert.ok(rebuilt);
  for (const part of ['eyes', 'legs', 'hanging']) {
    for (const view of ['front', 'side']) {
      assert.deepEqual(marksOf(after, view, part), marksOf(source, view, part));
    }
    assert.deepEqual(rebuilt.body[part], before.body[part]);
    assert.deepEqual(rebuilt.body.side[part], before.body.side[part]);
  }
});

const paintedRows = [
  '..LBBBB....', '..LBBBB.RR.', '..LBBBB.RR.', '...BBBB.RR.', '...BBBB....', '...........',
];
const paintedBoxes = [[2, 0, 2, 2], [8, 1, 9, 3]];
const paintedEdits = {
  Moving: {
    run: work => moveArm(work, 1, [-1, 1]),
    left: [3, 1, 3, 3], right: [7, 2, 8, 4],
  },
  Sizing: {
    run: work => sizeArm(work, 1, [1, 1], [1, 1]),
    left: [1, 0, 2, 3], right: [8, 1, 10, 4],
  },
  Removing: { run: work => removeArm(work, 1), left: null, right: null },
};

for (const [action, edit] of Object.entries(paintedEdits)) {
  for (const mirror of [false, true]) {
    test(`${action} a painted arm frame ${mirror ? 'reflects the edit to its partner' : 'leaves its partner alone'}`, () => {
      const source = drawing(paintedRows, { arms: marked(...paintedBoxes) });
      const { work, kept } = editor(source);
      if (!mirror) work.mirror();
      const after = assertSingleStep(work, kept, source, () => edit.run(work));
      const expected = [mirror ? edit.left : paintedBoxes[0], edit.right].filter(Boolean);
      assert.deepEqual(after.front.arms.boxes ?? [], expected);
      assert.deepEqual(exceptArms(after), exceptArms(source));
      expectLiveMarks(after);
    });
  }
}

test('painting over one square of a marked arm changes only that square', () => {
  const source = drawing(paintedRows, { arms: marked(...paintedBoxes) });
  const { work, kept } = editor(source);
  work.mirror();
  work.choose(blue);
  const after = assertSingleStep(work, kept, source, () => { work.down([2, 1]); work.up(); });
  const letter = after.front.art[1][2];
  assert.equal(after.colors[letter], blue);
  const expected = [...paintedRows];
  expected[1] = expected[1].slice(0, 2) + letter + expected[1].slice(3);
  assert.deepEqual(after.front.art, expected);
  assert.deepEqual(after.front.arms, source.front.arms);
  expectLiveMarks(after);
});

function edgeDrawing(size) {
  const middle = 'BB'.padStart(Math.floor(size / 2) + 1, '.').padEnd(size, '.');
  const withArms = (l, r) => l + middle.slice(1, -1) + r;
  const art = Array(size).fill(middle);
  art[0] = withArms('L', '.');
  art[1] = withArms('.', 'R');
  art[2] = withArms('.', 'R');
  return drawing(art, { arms: { ...marked([0, 0, 0, 0], [size - 1, 1, size - 1, 2]), turn: [[1, 1], [2 * size - 1, 3]] } });
}

function expectLiveMarks(source) {
  const { art } = source.front;
  const marks = marksOf(source, 'front', 'arms');
  for (const { id, box, at } of marks) {
    if (box) {
      const [l, t, r, b] = box;
      assert.ok(l >= 0 && t >= 0 && r < art[0].length && b < art.length, `${id} must be on the grid`);
      assert.ok(art.slice(t, b + 1).some(row => /[^.]/.test(row.slice(l, r + 1))), `${id} points at an empty box ${box}`);
    } else {
      assert.ok(marks.some(mark => mark.box && mark.id === id.replace('turn:', 'arms:')), `${id} needs an arm`);
      assert.ok(at.every((x, i) => x >= 0 && x <= 2 * (i ? art.length : art[0].length)), `${id} must be on the grid`);
    }
  }
}

for (const [grid, size] of [['smallest', SMALLEST], ['largest', LARGEST]]) {
  test(`erasing an edge square on the ${grid} grid leaves no empty arm frame`, () => {
    const source = edgeDrawing(size);
    const { work, kept } = editor(source);
    work.mirror();
    work.tool('eraser');
    const after = assertSingleStep(work, kept, source, () => { work.down([0, 0]); work.up(); });
    assert.equal(after.front.art[0][0], '.');
    assert.deepEqual(after.front.art.map(row => row.at(-1)), source.front.art.map(row => row.at(-1)));
    expectLiveMarks(after);
  });

  test(`moving the drawing over the top of the ${grid} grid preserves the surviving painted arm`, () => {
    const after = shift(edgeDrawing(size), 'front', 0, -1);
    assert.deepEqual(after.front.arms.boxes, [[size - 1, 0, size - 1, 1]]);
    expectLiveMarks(after);
  });

  test(`moving a ready arm over the top of the ${grid} grid keeps the other one`, () => {
    const art = edgeDrawing(size).front.art;
    const source = drawing(art, { arms: ready({ ...left, row: 0 }, { ...right, row: 1 }) });
    expectArms(shift(source, 'front', 0, -1), [null, { ...right, row: 0 }]);
  });
}

test('cutting the top edge off preserves the ready arm below it', () => {
  const source = drawing(body, { arms: ready({ ...left, row: 0 }, right) });
  const after = resize(source, 'front', { top: -1 });
  assert.equal(after.front.art.length, body.length - 1);
  expectArms(after, [null, { ...right, row: 2 }]);
});

test('moving one colored square out of its frame leaves no empty arm frame', () => {
  const source = edgeDrawing(SMALLEST);
  const after = move(source, 'front', [0, 0, 0, 0], 0, SMALLEST - 1);
  assert.equal(after.front.art[0][0], '.');
  assert.equal(after.front.art.at(-1)[0], 'L');
  expectLiveMarks(after);
});

for (const [grid, size] of [['just above minimum', SMALLEST + 1], ['maximum', LARGEST]]) {
  test(`cutting a top row at ${grid} size preserves the painted arm below it`, () => {
    const source = edgeDrawing(size);
    const after = resize(source, 'front', { top: -1 });
    assert.equal(after.front.art.length, size - 1);
    assert.deepEqual(after.front.arms.boxes, [[size - 1, 0, size - 1, 1]]);
    expectLiveMarks(after);
  });
}

test('the frame operation reflects a resize without using the first arm as the second arm size', () => {
  const source = drawing(body, { arms: ready() });
  const after = markSized(source, 'front', 'arms:1', [1, 1], [1, 1], true);
  expectArms(after, [{ ...left, width: 3, length: 4 }, { ...right, width: 2, length: 3 }]);
  for (const [i, dx] of [[0, -1], [1, 1]]) {
    const prior = marksOf(source, 'front', 'arms')[i].box;
    const edited = marksOf(after, 'front', 'arms')[i].box;
    const [l, t, r, b] = prior;
    assert.deepEqual(edited, [l + Math.min(dx, 0), t, r + Math.max(dx, 0), b + 1]);
  }
});

// A seed determines the starting pair and the sequence. Each history entry keeps the
// independent arm model and a full source snapshot, including the fields we never edit.
function randomSequence(seed, editSize) {
  let bits = seed;
  const integer = n => {
    bits = (Math.imul(bits, 1664525) + 1013904223) >>> 0;
    return Math.floor(bits / 2 ** 32 * n);
  };
  const initial = [
    seed % 4 === 1 ? null : { ...left, row: integer(3) + 1, width: integer(2) + 2 },
    seed % 4 === 2 ? null : { ...right, row: integer(3) + 3, length: integer(2) + 1 },
  ];
  const thin = seed % 5 === 0;
  if (thin) {
    for (const arm of initial.filter(Boolean)) {
      delete arm.width;
      delete arm.length;
      delete arm.hand;
    }
  }
  const source = drawing(body, { arms: ready(...initial, thin ? 'thin' : 'block') });
  const { work, kept } = editor(source);
  let cursor = 0, mirror = true;
  const history = [{ source: structuredClone(source), arms: initial }];
  const trace = [];
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const edits = ['move', 'tint', 'move', 'tint', 'remove'];
  if (editSize && !thin) edits.push('size', 'size');
  for (let step = 0; step < 32; step++) {
    const current = history[cursor], live = current.arms.flatMap((arm, i) => arm ? [i] : []);
    const actions = ['mirror', 'undo', 'redo', ...(live.length ? edits : ['undo', 'undo'])];
    const action = actions[integer(actions.length)], i = live[integer(live.length)];
    const sign = integer(2) ? 1 : -1;
    const horizontal = integer(2) === 0;
    const delta = horizontal ? [sign, 0] : [0, sign];
    const color = [blue, red, green].find(color => current.arms.every(arm => arm?.color !== color));
    trace.push([action, i, delta, mirror]);
    try {
      if (action === 'mirror') {
        const count = kept.length;
        work.mirror();
        mirror = !mirror;
        assert.equal(kept.length, count);
      } else if (action === 'undo' || action === 'redo') {
        work[action]();
        cursor = clamp(cursor + (action === 'undo' ? -1 : 1), 0, history.length - 1);
      } else {
        const next = current.arms.map((arm, j) => {
          if (!arm || (i !== j && !mirror)) return arm;
          if (action === 'remove') return null;
          if (action === 'tint') return { ...arm, color, ...(!thin && { hand: color }) };
          if (action === 'size') return { ...arm, width: clamp(arm.width + delta[0], 1, 6), length: clamp(arm.length + delta[1], 1, 16) };
          return { ...arm, row: clamp(arm.row + delta[1], 0, body.length - 1), at: clamp(arm.at + (i === 0 ? delta[0] : -delta[0]), -8, 8) };
        });
        if (JSON.stringify(next) === JSON.stringify(current.arms)) continue;
        const count = kept.length;
        if (action === 'move') moveArm(work, i, delta);
        if (action === 'tint') tintArm(work, i, color);
        if (action === 'size') sizeArm(work, i, horizontal ? [i === 0 ? -1 : 1, 0] : [0, 1], [i === 0 ? -delta[0] : delta[0], delta[1]]);
        if (action === 'remove') removeArm(work, i);
        assert.equal(kept.length, count + 1, 'one completed edit');
        cursor++;
        history.splice(cursor, history.length, { source: structuredClone(work.now().source), arms: next });
      }
      const actual = work.now().source;
      expectArms(actual, history[cursor].arms);
      assert.deepEqual(exceptArms(actual), exceptArms(source));
      assert.deepEqual(actual, history[cursor].source);
      assert.equal(work.state().mirror, mirror);
      assert.deepEqual(work.can(), { undo: cursor > 0, redo: cursor < history.length - 1 });
    } catch (error) {
      throw new Error(`seed ${seed}, trace [operation, arm, delta, both sides] ${JSON.stringify(trace)}`, { cause: error });
    }
  }
}

const runs = Number(process.env.ARM_EDITOR_RUNS ?? 18);
assert.ok(Number.isSafeInteger(runs) && runs > 0, 'ARM_EDITOR_RUNS must be a positive integer');
for (const editSize of [false, true]) {
  test(`seeded sequences of edits, switching, undo and redo ${editSize ? 'with resizing' : 'with moves, tints and removals'}`, () => {
    let failure;
    for (let seed = 1; seed <= runs; seed++) {
      try { randomSequence(seed, editSize); } catch (error) { failure ??= error; }
    }
    if (failure) throw failure;
  });
}
