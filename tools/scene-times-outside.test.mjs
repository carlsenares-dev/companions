import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import { pathToFileURL } from 'node:url';

let roundOf, placeAt, mostAtOnce, boxOf;
const step = (fields = {}) => ({ ms: 80, ...fields });
const shown = (fields = {}) => step({ pic: 0, ...fields });
const picture = (w, h) => ({ art: Array(h).fill('a' + '.'.repeat(w - 1)) });
const colors = { a: '#643220' };
const view = drawing => ({ on: { palette: colors, art: ['a'] }, colors, follows: {}, pictures: [drawing] });
const thing = (w, h, steps = [shown()]) => ({ is: 'thing', name: 'Paper', colors, pictures: [picture(w, h)], steps });
const self = (steps, front, side) => ({ is: 'self', steps, ...(front && { front: view(front) }), ...(side && { side: view(side) }) });
const scene = (...rows) => ({ id: 'my-0123456789ab', name: 'On paper', as: 'idle', times: 3, rows });
const level = { front: 0, side: 0 };
const quarter = Math.PI / 2;
const epsilon = 1e-8;

before(async () => {
  const path = process.env.SCENE_TIMES;
  const url = path ? pathToFileURL(path) : new URL('../engine/scene-times.js', import.meta.url);
  let module;
  try { module = await import(url); } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND' || error.url !== url.href) throw error;
    throw new Error('The placement and timing tests need engine/scene-times.js or a module at SCENE_TIMES.', { cause: error });
  }
  for (const name of ['roundOf', 'stepAt', 'placeAt', 'pointAt', 'mostAtOnce', 'boxOf']) {
    assert.equal(typeof module[name], 'function', `The scene module needs to export ${name}.`);
  }
  ({ roundOf, placeAt, mostAtOnce, boxOf } = module);
});

function near(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${message}: ${actual} instead of ${expected}`);
}

const axes = size => Array.isArray(size) ? size : [size, size];
function place(row, ms, { index, at = [0, 0], turn = 0, size = 1, joints = {} }) {
  const found = placeAt(row, ms);
  assert.equal(found.step, index, `the step, and with it the picture and flags, at ${ms} ms`);
  assert.equal(!!found.gone, row.steps[index].gone === true, `visibility at ${ms} ms`);
  if (found.gone) return;
  near(found.at[0], at[0], `right at ${ms} ms`);
  near(found.at[1], at[1], `up at ${ms} ms`);
  near(found.turn, turn, `angle at ${ms} ms`);
  for (const i of [0, 1]) near(axes(found.size)[i], axes(size)[i], `scale on axis ${i} at ${ms} ms`);
  for (const name of new Set([...Object.keys(joints), ...Object.keys(found.joints ?? {})])) {
    near(found.joints?.[name] ?? 0, joints[name] ?? 0, `${name} at ${ms} ms`);
  }
}

test('each new picture and its flags appear at the border, and the round ends on its last picture', () => {
  const companion = self([step({ sit: true, plane: 'behind' }), shown({ side: true, left: true, plane: 'front', by: 'feet' }), step({ at: [-1, 3] })],
    picture(2, 2), picture(3, 3));
  const ball = thing(3, 2, [shown(), step({ gone: true }), shown({ at: [3, 4], ms: 100 })]);
  assert.equal(roundOf(scene(companion, ball)), 260);
  for (const [ms, index, at] of [[0, 0], [79.999, 0], [80, 1], [80.001, 1], [159.999, 1], [160, 2, [-1, 3]], [239.999, 2, [-1, 3]], [240, 2, [-1, 3]], [260, 2, [-1, 3]]]) {
    place(companion, ms, { index, at });
  }
  for (const [ms, index, at] of [[0, 0], [79.999, 0], [80, 1], [80.001, 1], [159.999, 1], [160, 2, [3, 4]], [259.999, 2, [3, 4]], [260, 2, [3, 4]]]) {
    place(ball, ms, { index, at });
  }
});

test('a short row finishes its return glide and holds that place and its last picture', () => {
  const row = thing(3, 3, [shown({ at: [4, 2], turn: 0.1 }), shown({ pic: 1, at: [12, 6], turn: 1.1, size: [3, 2], glide: 'even', plane: 'front' })]);
  row.pictures.push(picture(1, 5));
  const companion = self([step({ ms: 260 })]);
  assert.equal(roundOf(scene(row, companion)), 260);
  place(row, 80, { index: 1, at: [12, 6], turn: 1.1, size: [3, 2] });
  place(row, 120, { index: 1, at: [8, 4], turn: 0.6, size: [2, 1.5] });
  for (const ms of [160, 161, 259, 260]) place(row, ms, { index: 1, at: [4, 2], turn: 0.1 });
});

test('an even glide travels equal distances in equal time and turns the long way round', () => {
  const row = thing(2, 2, [shown({ glide: 'even' }), shown({ at: [8, 12], turn: 6.28, size: [3, 0.5] })]);
  for (const [ms, x, y, angle, w, h] of [[0, 0, 0, 0, 1, 1], [20, 2, 3, 1.57, 1.5, 0.875], [40, 4, 6, 3.14, 2, 0.75], [60, 6, 9, 4.71, 2.5, 0.625], [80, 8, 12, 6.28, 3, 0.5]]) {
    place(row, ms, { index: ms === 80 ? 1 : 0, at: [x, y], turn: angle, size: [w, h] });
  }
});

test('a tossed ball slows on the way up and speeds up on the way down', () => {
  const row = thing(3, 3, [shown({ glide: 'falls' }), shown({ at: [8, 16], turn: 2, size: 3, glide: 'falls' }), shown({ at: [16, 0] })]);
  // In four equal intervals the up distances are 7, 5, 3, 1. The down distances are 1, 3, 5, 7.
  for (const [leg, distances] of [[0, [7, 5, 3, 1]], [1, [-1, -3, -5, -7]]]) {
    let up = leg * 16;
    for (let i = 0; i < 4; i++) {
      place(row, leg * 80 + i * 20, { index: leg, at: [leg * 8 + i * 2, up], turn: leg ? 2 - i / 2 : i / 2, size: leg ? 3 - i / 2 : 1 + i / 2 });
      up += distances[i];
    }
  }
  place(row, 160, { index: 2, at: [16, 0] });
});

test('a thing stays put until it disappears even if its visible step asks for a glide', () => {
  for (const glide of ['even', 'falls', 'soft']) {
    const row = thing(3, 3, [shown({ glide, at: [5, 6], turn: 0.2, size: 2 }), step({ gone: true }), shown({ at: [7, 9] })]);
    for (const ms of [0, 20, 40, 60, 79.999]) place(row, ms, { index: 0, at: [5, 6], turn: 0.2, size: 2 });
    place(row, 80, { index: 1 });
    place(row, 160, { index: 2, at: [7, 9] });
  }
});

// Divide the control polygon three times to get the point on the cubic.
// The inner points are picked from the distance traveled in one third of a step
// at the known joining speed. Coincident points give a start or stop at rest.
function onCurve(points, fraction) {
  while (points.length > 1) points = points.slice(1).map((next, i) => points[i] * (1 - fraction) + next * fraction);
  return points[0];
}

test('soft motion leaves and arrives gently, carries speed through a line and stops at a reversal or pause', () => {
  const motions = [
    { positions: [0, 12], curves: [[0, 0, 12, 12]], glides: [true] },
    { positions: [0, 12, 24], curves: [[0, 0, 8, 12], [12, 16, 24, 24]], glides: [true, true] },
    { positions: [0, 12, 12, 24], curves: [[0, 0, 12, 12], [12, 12, 12, 12], [12, 12, 24, 24]], glides: [true, true, true] },
    { positions: [0, 12, 0], curves: [[0, 0, 12, 12], [12, 12, 0, 0]], glides: [true, true] },
  ];
  for (const { positions, curves, glides } of motions) {
    const row = thing(3, 3, positions.map((x, i) => shown({ at: [x, 0], ...(glides[i] && { glide: 'soft' }) })));
    for (const [i, curve] of curves.entries()) {
      for (let ms = 0; ms < 80; ms += 5) place(row, i * 80 + ms, { index: i, at: [onCurve(curve, ms / 80), 0] });
    }
  }
  // The adjoining slopes are 3 and 6 squares per 80 ms. The joining slope is 4 per 80 ms.
  const unequal = thing(2, 2, [shown({ glide: 'soft' }), shown({ at: [3, 0], glide: 'soft' }), shown({ at: [9, 0] })]);
  place(unequal, 40, { index: 0, at: [onCurve([0, 0, 5 / 3, 3], 0.5), 0] });
  place(unequal, 120, { index: 1, at: [onCurve([3, 13 / 3, 9, 9], 0.5), 0] });
  const wraps = thing(2, 2, [shown({ glide: 'soft' }), shown({ at: [6, 0], glide: 'soft' }), shown({ at: [-6, 0], glide: 'soft' })]);
  // The return moves from -6 to 0 at the end of one round. The next round starts at rest.
  place(wraps, 220, { index: 2, at: [onCurve([-6, -6, 0, 0], 0.75), 0] });
  place(wraps, 240, { index: 2, at: [0, 0] });
  place(wraps, 20, { index: 0, at: [onCurve([0, 0, 6, 6], 0.25), 0] });
});

test('joints glide from rest only between undrawn poses in the same view', () => {
  const row = self([
    step({ joints: { armR: 2, leg0: -2 }, glide: 'even' }),
    step({ joints: { armR: 4, held: 2 }, glide: 'even' }),
    step({ side: true, joints: { armR: -2 }, glide: 'even' }),
    shown({ side: true, glide: 'even' }),
    step({ side: true, sit: true, joints: { armR: 6 }, glide: 'even' }),
    step({ side: true, joints: { armR: 0 }, glide: 'even' }),
  ], undefined, picture(2, 3));
  row.uses = { front: { armR: [2, 3, 0], leg0: [1, 0, 0], held: [2, 2, 0] }, side: { armR: [2, 3, 0] } };
  const cases = [
    [0, 0, { armR: 2, leg0: -2 }], [40, 0, { armR: 3, leg0: -1, held: 1 }],
    [80, 1, { armR: 4, held: 2 }], [159.99, 1, { armR: 4, held: 2 }],
    [160, 2, { armR: -2 }], [239.99, 2, { armR: -2 }],
    [240, 3, {}], [319.99, 3, {}], [320, 4, { armR: 6 }], [360, 4, { armR: 3 }],
    [400, 5, { armR: 0 }], [480, 5, { armR: 0 }],
  ];
  for (const [ms, index, joints] of cases) place(row, ms, { index, joints });
});

// Check the four distances from the origin with a scene that straddles it.
// The page does not say whether left/down are signed edges or positive distances.
function edges(box) {
  return [Math.abs(box.left), box.right, box.up, Math.abs(box.down)];
}
function covers(got, need, name, extra = Infinity) {
  for (const [i, key] of ['left', 'right', 'up', 'down'].entries()) {
    assert.ok(got[i] + epsilon >= need[i] && got[i] <= need[i] + extra + epsilon,
      `${name}, ${key}: the picture needs ${need[i]} and the room gives ${got[i]}`);
  }
}
const anchor = () => thing(2, 2, [shown({ at: [0, -1] })]);
const standing = () => self([step()]);

test('paper edges stay in the room when odd sheets grow, even sheets turn or side views are mirrored', () => {
  // Plot the rectangle on graph paper. A clockwise quarter turn sends its top edge
  // to the right, and when it turns on its feet the midpoint of the feet stays put.
  const cases = [
    ['even edges', thing(4, 2), level, [2, 2, 2, 1]],
    ['odd edges', thing(5, 3), level, [2, 3, 3, 1]],
    ['odd thing grows about the middle column', thing(5, 3, [shown({ size: [2, 1.5] })]), level, [4.5, 5.5, 4.5, 1]],
    ['even quarter turn about the middle', thing(8, 2, [shown({ turn: quarter })]), level, [1, 1, 5, 3]],
    ['odd wide sheet turned about its scaled middle', thing(5, 4, [shown({ turn: quarter, size: [3, 0.5] })]), level, [1, 1.5, 8.5, 6.5]],
    ['quarter turn about the feet', thing(8, 2, [shown({ turn: quarter, by: 'feet' })]), level, [1, 2, 4, 4]],
    ['mirrored odd side sheet', self([shown({ side: true, left: true })], undefined, picture(5, 3)), level, [3, 2, 3, 1]],
    ['mirrored side sheet scales from the companion anchor', self([shown({ side: true, left: true, size: [2, 1.5] })], undefined, picture(5, 3)), { front: 0, side: 2 }, [6, 4, 7.5, 1]],
    ['a floating side sheet turns about the feet', self([shown({ side: true, left: true, turn: quarter, by: 'feet', size: [2, 1] })], undefined, picture(5, 4)), { front: 0, side: 2 }, [1, 6, 6, 4]],
  ];
  for (const [name, row, under, expected] of cases) {
    const animation = scene(anchor(), row, ...(row.is === 'self' ? [] : [standing()]));
    covers(edges(boxOf(animation, under)), expected, name, 0.5);
  }
});

test('the room holds both pictures at a border, including the picture just before it vanishes', () => {
  const out = thing(5, 6, [shown({ at: [-12, 3], size: 2 }), step({ gone: true }), shown({ at: [10, -5] })]);
  const companion = self([shown({ side: true, left: true, at: [5, 11] }), shown({ at: [0, 2] })], picture(3, 4), picture(7, 3));
  covers(edges(boxOf(scene(out, companion), { front: 1, side: 2 })), [16.5, 13, 16, 5], 'all sheets on both sides of each border', 0.5);
});

test('a quick full turn reserves space for the corners between its two ends', () => {
  const corner = Math.hypot(24, 24);
  for (const [ms, start, end] of [[80, 0, 5 * quarter], [81, 0.117, 7.81]]) {
    const row = thing(48, 48, [shown({ ms, turn: start, glide: 'even' }), shown({ turn: end })]);
    covers(edges(boxOf(scene(row, standing()), level)), [corner, corner, 24 + corner, corner - 24], 'a square spinning through a diagonal');
  }
});

test('the drawing budget counts the sheet, its larger scales, turns and the companion figure', () => {
  const one = thing(10, 5, [
    shown({ size: [1, 3], glide: 'even' }),
    shown({ size: [4, 1], turn: 1 }),
    step({ gone: true }),
  ]);
  assert.equal(mostAtOnce(scene(one, standing())), 400 + 1200, 'the two larger axes combine, and the turn doubles the sheet');
  one.steps[0] = shown({ size: [1, 3] });
  assert.equal(mostAtOnce(scene(one, standing())), 400 + 400, 'a jump never takes the next step scale along');
  assert.equal(mostAtOnce(scene(thing(10, 5, [shown({ size: 0.25, turn: 1, glide: 'soft' }), step({ gone: true })]), standing())), 500);
  const here = thing(10, 5, [shown({ size: 4 }), step({ gone: true })]);
  const later = thing(10, 5, [step({ gone: true }), shown({ size: 4 })]);
  assert.equal(mostAtOnce(scene(here, later, standing())), 1200, 'two things appear one at a time');
  const drawn = self([shown(), shown({ side: true })], picture(2, 3), picture(3, 4));
  assert.equal(mostAtOnce(scene(drawn)), 12, 'only the paper of the active view counts');
  const resizes = self([shown({ glide: 'even', size: 4 }), shown({ side: true })], picture(2, 3), picture(3, 4));
  assert.equal(mostAtOnce(scene(resizes)), 96, 'the large scale belongs to the small sheet until the border');
  assert.equal(mostAtOnce(scene(here, thing(10, 5, [shown(), step({ gone: true })]), standing())), 1250,
    'things that really overlap count together');
  const short = thing(10, 5, [shown({ size: 4 })]);
  const arrivesLate = thing(10, 5, [step({ ms: 160, gone: true }), shown({ size: 4 })]);
  assert.equal(mostAtOnce(scene(short, arrivesLate, standing())), 2000, 'a shorter row still stands when a later row arrives');
});

// Draw a board by counting columns from the middle one and rows from the ground.
// Then reflect and stretch that drawing, and swing each marked corner on a circle.
function markPaper(w, h, x, y, wide, high, angle, feet, drawing, flip, under) {
  const marks = [[], []];
  for (let column = 0; column <= w; column++) {
    if (column === 0 || column === w) marks[0].push(column - Math.trunc(w / 2));
  }
  for (let row = 0; row <= h; row++) {
    if (row === 0 || row === h) marks[1].push(row + under);
  }
  const pinX = drawing ? 0 : (marks[0][0] + marks[0][1]) / 2;
  const pinY = feet ? 0 : (marks[1][0] + marks[1][1]) / 2 * high;
  const points = [];
  for (const column of marks[0]) for (const row of marks[1]) {
    const across = (flip ? pinX - column : column - pinX) * wide;
    const above = row * high - pinY;
    const reach = Math.hypot(across, above), bearing = Math.atan2(above, across) - angle;
    points.push([x + pinX + reach * Math.cos(bearing), y + pinY + reach * Math.sin(bearing)]);
  }
  return points;
}

// A change of pace can be walked in small, equal ticks. A falling interval of
// n ticks has successive distances 1, 3, 5 ... and rising uses those in reverse.
function frames(row, round, under) {
  const frames = [];
  for (const [i, first] of row.steps.entries()) {
    const next = row.steps[(i + 1) % row.steps.length];
    const glide = first.glide && !next.gone;
    const last = glide ? next : first;
    const a = first.at ?? [0, 0], b = last.at ?? [0, 0];
    const [w0, h0] = axes(first.size ?? 1), [w1, h1] = axes(last.size ?? 1);
    const t0 = first.turn ?? 0, t1 = last.turn ?? 0;
    const n = first.ms;
    let vertical = 0;
    const drawing = row.is === 'self', side = Boolean(first.side);
    const pic = drawing ? row[side ? 'side' : 'front']?.pictures[first.pic] : row.pictures[first.pic];
    const w = pic?.art[0].length, h = pic?.art.length;
    for (let tick = 0; tick <= n; tick++) {
      const progress = tick / n;
      const move = (from, to) => from * (1 - progress) + to * progress;
      const x = move(a[0], b[0]), y = a[1] + (b[1] - a[1]) * vertical;
      const wide = move(w0, w1), high = move(h0, h1), angle = move(t0, t1);
      const points = pic && !first.gone ? markPaper(w, h, x, y, wide, high, angle, first.by === 'feet', drawing, drawing && side && first.left, drawing ? under[side ? 'side' : 'front'] : 0) : [];
      const area = first.gone ? 0 : (pic ? w * h : 400) * Math.max(1, wide) * Math.max(1, high) * (angle ? 2 : 1);
      if (tick < n || i === row.steps.length - 1) frames.push({ points, area });
      if (first.glide === 'falls') {
        const tickOfFall = b[1] > a[1] ? n - 1 - tick : tick;
        vertical += (2 * tickOfFall + 1) / (n * n);
      } else vertical += 1 / n;
    }
  }
  while (frames.length <= round) frames.push(frames.at(-1));
  return frames;
}

function randomScene(seed) {
  let state = seed;
  function pick(n) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 0x100000000 * n);
  }
  function moves(drawing) {
    return Array.from({ length: 1 + pick(3) }, () => {
      const ms = 80 + pick(21);
      if (!drawing && pick(5) === 0) return step({ ms, gone: true });
      const glide = [undefined, 'even', 'falls'][pick(3)];
      const side = drawing && pick(2);
      return {
        ms, ...(!drawing || pick(4) !== 0 ? { pic: 0 } : {}),
        at: [pick(23) - 11, pick(17) - 8], size: [(1 + pick(14)) / 4, (1 + pick(14)) / 4],
        ...(pick(2) && { turn: (pick(25) - 12) * 0.4 }), ...(pick(2) && { by: 'feet' }), ...(glide && { glide }),
        ...(side && { side: true }), ...(side && pick(2) && { left: true }),
      };
    });
  }
  const under = { front: pick(4), side: pick(4) };
  const companion = self(moves(true), picture(1 + pick(9), 1 + pick(10)), picture(1 + pick(9), 1 + pick(10)));
  return { animation: scene(anchor(), companion, thing(1 + pick(12), 1 + pick(12), moves(false))), under };
}

test('a thousand changing drawings fit their room and drawing budget throughout their motion', () => {
  for (let seed = 1; seed <= 1100; seed++) {
    const { animation, under } = randomScene(seed * 2713);
    const round = Math.max(...animation.rows.map(row => row.steps.reduce((sum, one) => sum + one.ms, 0)));
    const walked = animation.rows.map(row => frames(row, round, under));
    const room = edges(boxOf(animation, under)), budget = mostAtOnce(animation);
    const stride = seed <= 100 ? 1 : 5;
    for (let ms = 0; ms <= round; ms = Math.min(round, ms + stride)) {
      let sum = 0;
      for (const row of walked) {
        const { area, points } = row[ms];
        sum += area;
        for (const [x, y] of points) {
          if (x < -room[0] - epsilon || x > room[1] + epsilon || y > room[2] + epsilon || y < -room[3] - epsilon) {
            assert.fail(`A corner of drawing ${seed} left its room at ${ms} ms: [${x}, ${y}] with room [${room}].`);
          }
        }
      }
      if (sum > budget + epsilon) assert.fail(`Drawing ${seed} needs ${sum} squares at ${ms} ms but has ${budget}.`);
      if (ms === round) break;
    }
  }
});
