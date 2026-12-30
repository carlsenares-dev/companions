import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import test, { before } from 'node:test';
import { pathToFileURL } from 'node:url';
import { cleanName } from '../engine/made-name.js';

let readers, writers;
const MAX_BYTES = 256 * 1024;
const ID = 'my-0123456789ab';
const LETTERS = 'aBCDEFGHIJKLMNOPQRSTUVWXYZbcdefghijklmnopqrstuvwxyz0123456789ÀÁ';
const PARTS = ['armL', 'armR', ...Array.from({ length: 8 }, (_, i) => `leg${i}`), 'tail', 'held'];
const colors = (count = 1) => Object.fromEntries([...LETTERS.slice(0, count)].map(ch => [ch, '#aBc123']));
const paper = (wide, high) => Array(high).fill('a'.repeat(wide));
const picture = (wide, high) => ({ art: paper(wide, high) });
const step = (fields = {}) => ({ ms: 80, ...fields });
const shown = (fields = {}) => step({ pic: 0, ...fields });
const gone = () => step({ gone: true });
const thing = (fields = {}) => ({ is: 'thing', name: 'Tile', colors: colors(), pictures: [picture(3, 2)], steps: [shown()], ...fields });
const self = (fields = {}) => ({ is: 'self', steps: [step()], ...fields });
const view = (fields = {}) => ({ on: { palette: { B: '#aBc123' }, art: ['B'] }, colors: colors(), follows: {}, pictures: [picture(3, 2)], ...fields });
const scene = (fields = {}) => ({ format: 'companion-scene', version: 1, for: 'gingerbread', scene: { id: ID, name: 'A new scene', as: 'idle', times: 1, rows: [thing(), self()], ...fields } });
const object = (fields = {}) => ({ format: 'companion-object', version: 1, for: 'everyone', object: { id: ID, name: 'Bench', colors: colors(), pictures: [picture(3, 2)], ...fields } });
const fullScene = () => scene({ off: true, rows: [
  thing({ from: { id: 'my-bench', mark: '0123abc' }, places: { sit: [2, 1] }, steps: [shown({ at: [0, 0], size: 1, turn: 0, by: 'feet', glide: 'soft', plane: 'behind' }), gone()] }),
  self({ front: view({ follows: { a: 'B' }, pictures: [{ art: paper(3, 2), head: { cols: [0, 2], top: 1 } }] }),
    side: view(), uses: { front: { armL: [0, 0, 0] }, side: { armR: [1, 0, 0] } }, steps: [
      step({ joints: { armL: 0 }, sit: true }), step({ pic: 0 }), step({ joints: { armR: 0 }, side: true, left: true }), step({ pic: 0, side: true }),
    ] }),
] });
const fullObject = () => object({ places: { hold: [2, 1] }, pictures: [{ ...picture(3, 2), ms: 80 }, { ...picture(1, 1), ms: 5000 }] });
const sorted = value => Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])])) : value;
const reverseKeys = value => Array.isArray(value) ? value.map(reverseKeys) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().reverse().map(key => [key, reverseKeys(value[key])])) : value;
const canonical = value => JSON.stringify(sorted(value));
const kindOf = file => file.format === 'companion-object' ? 'object' : 'scene';

before(async () => {
  const path = process.env.SCENE_FILE;
  const url = path ? pathToFileURL(path) : new URL('../engine/scene-file.js', import.meta.url);
  let module;
  try { module = await import(url); } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND' || error.url !== url.href) throw error;
    throw new Error('The object and scene file tests need engine/scene-file.js or a module at SCENE_FILE.', { cause: error });
  }
  readers = { object: module.objectParts, scene: module.sceneParts };
  writers = { object: module.writeObject, scene: module.writeScene };
  for (const kind of ['object', 'scene']) {
    assert.equal(typeof readers[kind], 'function', `The ${kind} reader is missing.`);
    assert.equal(typeof writers[kind], 'function', `The ${kind} writer is missing.`);
  }
});

function roundTrip(file, label, expected = file) {
  const original = canonical(file), wanted = canonical(expected);
  const kind = kindOf(file), { format, version, ...parts } = expected;
  const answer = readers[kind](file);
  assert.ok(answer, `${label}: the file opens`);
  assert.equal(answer.for, parts.for, label);
  assert.deepEqual(answer[kind], parts[kind], label);
  assert.equal(answer.left, false, `${label}: everything was read`);
  const text = writers[kind](answer);
  assert.equal(typeof text, 'string', label);
  assert.equal(canonical(JSON.parse(text)), wanted, label);
  const again = readers[kind](JSON.parse(text));
  assert.ok(again, `${label}: the written file opens`);
  assert.equal(writers[kind](again), text, `${label}: saving again gives the same text`);
  assert.equal(canonical(file), original, `${label}: opening and saving leave the input alone`);
  return text;
}

// Each variation starts with a whole file. A missing field is different from a written null.
const missing = Symbol('missing');
function change(file, path, value) {
  const copy = structuredClone(file);
  const parent = path.slice(0, -1).reduce((one, key) => one[key], copy);
  if (value === missing) delete parent[path.at(-1)];
  else Object.defineProperty(parent, path.at(-1), { value, enumerable: true, configurable: true, writable: true });
  return copy;
}
const describe = value => value === missing ? 'missing' : String(JSON.stringify(value) ?? value);
function wrong(file, path, values) {
  const kind = kindOf(file);
  for (const value of values) {
    const changed = change(file, path, value);
    if (readers[kind](changed) !== null) assert.fail(`${path.join('.')} was accepted with ${describe(value)}`);
  }
}
function field(file, path, right, refused) {
  for (const value of right) roundTrip(change(file, path, value), `${path.join('.')} with ${describe(value)}`);
  wrong(file, path, refused);
}

test('the candle and the block scene can be opened and saved without losing anything', () => {
  for (const text of examples) {
    const input = JSON.parse(text), written = roundTrip(input, input.format);
    assert.equal(roundTrip(reverseKeys(input), 'fields in reverse order'), written);
  }
});

test('written zeroes, unit size and fractional positions survive a save', () => {
  const input = fullScene();
  input.scene.rows[1].steps[0].at = [0.1234567890123, -0.000000000003];
  input.scene.rows[1].steps[0].turn = -0.1234567890123;
  input.scene.rows[1].steps[0].size = [1.0000000001, 0.9999999998];
  roundTrip(input, 'explicit defaults and precision');
  roundTrip(fullObject(), 'different sized candle pictures with their own durations');
  const negativeZero = JSON.parse(JSON.stringify(fullScene()).replace('"turn":0', '"turn":-0'));
  const parts = readers.scene(negativeZero);
  assert.ok(parts && parts.left === false, 'a written negative zero is still a valid zero');
  assert.equal(canonical(JSON.parse(writers.scene(parts))), canonical(fullScene()));
});

test('a file keeps its owner and identity and opens even with a long or empty name', () => {
  field(object(), ['for'], ['everyone'], [missing, null, ID, 'gingerbread', 'Everyone']);
  field(scene(), ['for'], ['gingerbread', ID], [missing, null, 'everyone', 'Gingerbread', 'two words', 'constructor', 7]);
  for (const [file, path] of [[object(), ['object']], [scene(), ['scene']], [fullScene(), ['scene', 'rows', 0]]]) {
    for (const name of ['', '  Wide   gate  ', 'a'.repeat(24), 'a'.repeat(25), 'नमस्ते'.repeat(24)]) {
      const input = change(file, [...path, 'name'], name);
      if (cleanName(name)) roundTrip(input, name, change(input, [...path, 'name'], cleanName(name)));
      else {
        const answer = readers[kindOf(input)](input);
        assert.ok(answer && answer.left === false, 'an empty name does not lock or refuse the file');
        const actual = path.slice(1).reduce((one, key) => one[key], answer[path[0]]).name;
        assert.equal(typeof actual, 'string');
        assert.equal(actual, cleanName(actual), 'the displayed name is clean');
      }
    }
    wrong(file, [...path, 'name'], [missing, null, false, 4, ['Bench'], {}]);
    if (path.length === 1) field(file, [...path, 'id'], [ID, 'my-000000000000'],
      [missing, null, ID.slice(0, -1), ID + '0', ID.toUpperCase(), 'block', `${ID}\n`]);
  }
});

test('an object keeps each picture, its solid colors, duration and places on the first sheet', () => {
  const file = fullObject();
  const path = ['object'];
  field(file, [...path, 'colors'], [{ a: '#000000', À: '#FfFfFf' }], [missing, {}, [], null, { a: '#abc' }, { a: '#11223344' },
    { a: 'red' }, { a: 112233 }, { ...colors(), '.': '#123456' }, { ...colors(), ab: '#123456' }, { ...colors(), b: null }]);
  field(object(), [...path, 'pictures', 0, 'art'], [['...', '.a.', '...'], ['a'], paper(48, 48)],
    [missing, null, 'aaa', [], [''], ['..'], ['aaa', 'aa'], [3], ['aba'], ['a a'], paper(49, 1), paper(1, 49)]);
  field(file, [...path, 'pictures', 0, 'ms'], [80, 5000], [missing, null, 79, 5001, 80.5, '80']);
  wrong(object(), [...path, 'pictures', 0, 'ms'], [80, null]);
  wrong(file, [...path, 'pictures'], [missing, null, [], {}, [null]]);
  wrong(object(), path, [missing, null, [], 'Bench']);
  field(file, [...path, 'places'], [missing, { sit: [0, 0], sit2: [2, 1], stand: [2, 0], hold: [0, 1] }],
    [null, {}, [], { seat: [0, 0] }]);
  for (const key of ['sit', 'sit2', 'stand', 'hold']) {
    field(file, [...path, 'places'], [{ [key]: [2, 1] }], [[-1, 0], [0, -1], [3, 0], [0, 2], [1.5, 0], ['1', 0], [1], [1, 0, 0], null]
      .map(value => ({ [key]: value })));
  }
  wrong(object({ places: { hold: [0, 0] }, pictures: [{ art: ['a'], ms: 80 }, { art: ['aaa'], ms: 80 }] }), [...path, 'places', 'hold'], [[2, 0]]);
});

test('a scene stays an idle with one companion and every row has something to do', () => {
  const file = fullScene(), path = ['scene'], rows = [...path, 'rows'];
  wrong(file, path, [missing, null, [], 'Scene']);
  field(file, [...path, 'as'], ['idle'], [missing, null, 'fight', 'walk', 'dance', 'Idle']);
  field(file, [...path, 'off'], [missing, true], [false, 0, 1, null, 'true']);
  field(file, [...path, 'times'], [1, 20], [missing, null, 0, 21, 1.5, '1']);
  field(file, rows, [[self()], [self(), thing()]], [missing, null, [], {}, [null], [thing()], [self(), self()]]);
  for (const i of [0, 1]) {
    wrong(file, [...rows, i, 'is'], [missing, null, 'pet', i === 0 ? 'self' : 'thing']);
    wrong(file, [...rows, i, 'steps'], [missing, null, {}, [], [null]]);
  }
});

test('a copied thing keeps its origin, art and editor places without needing its original object', () => {
  const file = fullScene(), row = ['scene', 'rows', 0];
  field(file, [...row, 'from'], [missing, { id: '-', mark: '0' }, { id: 'a0-'.repeat(13) + 'z', mark: 'a0'.repeat(8) }],
    [null, {}, { id: 'bench' }, { mark: 'abc' }]);
  wrong(file, [...row, 'from', 'id'], ['', 'a'.repeat(41), 'Bench', 'a_b', 'b\n', 1]);
  wrong(file, [...row, 'from', 'mark'], ['', 'a'.repeat(17), 'A', 'a-b', 'a\n', 1]);
  field(file, [...row, 'colors'], [{ a: '#000000', b: '#FFFFFF' }], [missing, {}, null, [], { a: '#12345678' }, { a: 'red' }, { a: '#000000', '.': '#ffffff' }]);
  wrong(file, [...row, 'pictures'], [missing, null, [], {}, [null]]);
  field(file, [...row, 'pictures', 0, 'art'], [['...', '.a.'], paper(48, 48)],
    [missing, null, [], ['...'], ['b'], ['aa', 'a'], paper(49, 1), paper(1, 49)]);
  field(file, [...row, 'places'], [missing, { sit: [2, 1], sit2: [0, 0], hold: [1, 1], stand: [2, 0] }],
    [null, {}, { hold: [0, 2] }, { sit: [3, 0] }, { sit2: [1.5, 1] }, { stand: [-1, 0] }]);
});

test('drawn front and side views keep the paper, its source, color links and marked head', () => {
  const file = fullScene(), row = ['scene', 'rows', 1];
  for (const side of ['front', 'side']) {
    const path = [...row, side];
    wrong(file, path, [missing, null, {}, []]); // each of these views is used by a picture step
    wrong(file, [...path, 'on'], [missing, null, {}, []]);
    field(file, [...path, 'on', 'palette'], [{ B: '#aBc123', G: '#123456' }],
      [missing, null, {}, [], { B: 'red' }, { B: '#aBc123', badKey: '#123456' }]);
    field(file, [...path, 'on', 'art'], [Array(48).fill('B'.repeat(48))],
      [missing, null, [], ['A'], ['BB', 'B'], ['B'.repeat(49)], Array(49).fill('B')]);
    field(file, [...path, 'colors'], [{ ...colors(), b: '#012345' }], [missing, null, {}, [], { a: '#0000' }, { a: '#000000', aa: '#ffffff' }]);
    field(file, [...path, 'follows'], [{}, { a: 'B' }], [missing, null, [], { a: 'G' }, { b: 'B' }, { a: ['B'] }]);
    field(file, [...path, 'pictures'], [[picture(2, 1), picture(3, 2)]], [missing, null, [], {}, [null]]);
    const art = [...path, 'pictures', 0, 'art'];
    const withoutHead = side === 'front' ? change(file, [...path, 'pictures', 0, 'head'], missing) : file;
    field(withoutHead, art, [['a'], ['....', '..a.', '....'], paper(48, 48)],
      [missing, null, [], ['.'], ['A'], ['a', 'aa'], paper(49, 1), paper(1, 49)]);
    const head = [...path, 'pictures', 0, 'head'];
    field(file, head, [missing, { cols: [0, 2], top: 0 }, { cols: [2, 2], top: 1 }],
      [null, {}, { cols: [0, 2] }, { top: 0 }, { cols: [-1, 2], top: 0 }, { cols: [2, 0], top: 0 }, { cols: [0, 3], top: 0 },
        { cols: [0, 1, 2], top: 0 }, { cols: [0, 1.5], top: 0 }, { cols: [0, 2], top: -1 }, { cols: [0, 2], top: 2 }, { cols: [0, 2], top: 0.5 }]);
    roundTrip(scene({ rows: [self({ [side]: view(), steps: [shown(side === 'side' ? { side: true } : {})] })] }), `only the ${side} is drawn`);
  }
});

test('one extra row or step cannot make a saved animation too large to play', () => {
  const manyRows = count => scene({ rows: [self(), ...Array.from({ length: count - 1 }, () => thing())] });
  roundTrip(manyRows(24), '24 rows');
  assert.equal(readers.scene(manyRows(25)), null, '25 rows');
  const manySteps = count => scene({ rows: [self({ steps: Array.from({ length: count }, () => step()) })] });
  roundTrip(manySteps(48), '48 steps in one row');
  assert.equal(readers.scene(manySteps(49)), null, '49 steps in one row');
  const manyTogether = count => scene({ rows: [
    self({ steps: Array.from({ length: 47 }, () => step()) }),
    ...Array.from({ length: 9 }, () => thing({ steps: Array.from({ length: 48 }, () => shown()) })),
    thing({ steps: Array.from({ length: count - 479 }, () => gone()) }),
  ] });
  for (const count of [480, 481]) {
    const file = manyTogether(count);
    if (count === 480) roundTrip(file, '480 steps altogether');
    else assert.equal(readers.scene(file), null, '481 steps altogether');
  }
});

test('a painter can fill all 24 picture slots and all 32 color slots in each row or view', () => {
  const file = fullScene();
  for (const path of [['scene', 'rows', 0], ['scene', 'rows', 1, 'front'], ['scene', 'rows', 1, 'side']]) {
    field(file, [...path, 'pictures'], [Array.from({ length: 24 }, () => picture(3, 2))], [Array.from({ length: 25 }, () => picture(3, 2))]);
    field(file, [...path, 'colors'], [colors(32)], [colors(33)]);
  }
  const pictures = Array.from({ length: 24 }, () => picture(2, 1));
  const last = scene({ rows: [thing({ pictures, steps: [shown({ pic: 23 })] }),
    self({ side: view({ pictures }), steps: [shown({ pic: 23, side: true })] })] });
  roundTrip(last, 'picture number 23 on both kinds of row');
  for (const i of [0, 1]) wrong(last, ['scene', 'rows', i, 'steps', 0, 'pic'], [24]);
});

test('repeating an animation cannot hold the screen for more than twenty seconds', () => {
  const forTime = (times, ms) => scene({ times, rows: [thing({ steps: [shown({ ms })] }), self()] });
  for (const [times, ms] of [[1, 20000], [20, 1000]]) roundTrip(forTime(times, ms), `${times} rounds of ${ms} ms`);
  assert.equal(readers.scene(forTime(1, 20001)), null);
  assert.equal(readers.scene(forTime(20, 1001)), null);
  const oneMore = scene({ rows: [self({ steps: [step({ ms: 19921 }), step()] })] });
  assert.equal(readers.scene(oneMore), null, '20,001 ms from steps that are each legal');
});

test('eight thousand squares fit on screen, and a single extra square refuses the file', () => {
  // 3 × 48 × 48 + 32 × 34 = 8000, including the companion's drawn sheet.
  const file = scene({ rows: [
    ...Array.from({ length: 3 }, () => thing({ pictures: [picture(48, 48)] })),
    self({ front: view({ pictures: [picture(32, 34)] }), steps: [shown()] }),
    thing({ steps: [gone()], pictures: [picture(1, 1)] }),
  ] });
  roundTrip(file, '8,000 simultaneous squares');
  const tooMuch = structuredClone(file);
  tooMuch.scene.rows.at(-1).steps[0] = shown();
  assert.equal(readers.scene(tooMuch), null, '8,001 simultaneous squares');
});

// The round and per-row limits cannot both be reached with 20 repetitions:
// 48 steps of at least 80 ms can fit at most five times.
function packedScene() {
  const pictures = (w, h) => [picture(w, h), ...Array.from({ length: 23 }, () => picture(3, 2))];
  const rows = Array.from({ length: 24 }, (_, i) => {
    const count = i < 9 ? 48 : i === 9 ? 6 : 3;
    const steps = Array.from({ length: count }, (_, j) => i <= 3 ? shown() : gone());
    if (i < 9) steps.at(-1).ms += 160;
    if (i === 3) return self({ front: view({ colors: colors(32), pictures: pictures(32, 34) }), side: view({ colors: colors(32), pictures: pictures(4, 3) }), steps });
    return thing({ name: `Tile ${i + 1}`, colors: colors(32), pictures: pictures(48, 48), steps });
  });
  // Fill the unused slots of the first three rows with full sheets as well.
  for (const row of rows.slice(0, 3)) {
    for (let i = 1; i < row.pictures.length; i++) row.pictures[i] = picture(48, 48);
  }
  return scene({ name: 'Festival of tiles', times: 5, rows });
}

test('a tower, a seat, a catch and a full festival can be saved and opened again', () => {
  const tower = scene({ name: 'Stacking sixteen bricks', rows: [
    ...Array.from({ length: 16 }, (_, height) => thing({ name: `Brick ${height + 1}`, pictures: [picture(10, 3)],
      steps: [step({ ms: 80 * (height + 1), gone: true }), shown({ at: [0, height * 3] })] })),
    self({ steps: Array.from({ length: 17 }, (_, height) => step({ at: [0, 3 * height], ...(height < 16 && { glide: 'even' }) })) }),
  ] });
  const bench = scene({ name: 'A rest on the bench', rows: [
    thing({ name: 'Bench', from: { id: 'park-bench', mark: 'c0ffee' }, pictures: [{ art: ['aaaaaaaaa', 'a.......a', 'aaaaaaaaa', 'a.......a'] }],
      places: { sit: [4, 2], sit2: [6, 2], stand: [0, 0] }, steps: [shown({ plane: 'behind' })] }),
    self({ steps: [step({ at: [-8, 0], glide: 'even', side: true }), step({ at: [0, 2], side: true, sit: true, ms: 900 })] }),
  ] });
  const ball = scene({ name: 'Throw and catch', rows: [
    self({ uses: { front: { armR: [2, 4, 0.6] } }, steps: [step({ joints: { armR: 1.1 }, ms: 300 }), step({ joints: { armR: 0.7 }, ms: 300 })] }),
    thing({ name: 'Ball', pictures: [{ art: ['.a.', 'aaa', '.a.'] }], steps: [
      shown({ at: [3, 4], ms: 250, glide: 'falls' }), shown({ at: [3, 18], ms: 250, glide: 'falls' }), shown({ at: [3, 4], ms: 120, plane: 'front' }),
    ] }),
  ] });
  for (const file of [tower, bench, ball, packedScene()]) roundTrip(file, file.scene.name);
});

test('a file at the byte limit can reach the reader but one extra byte is refused', async () => {
  const { readKept } = await import('../engine/made-file.js');
  for (const file of [object({ name: 'é'.repeat(24) }), packedScene()]) {
    const kind = kindOf(file), raw = JSON.stringify(file);
    const text = raw + ' '.repeat(MAX_BYTES - Buffer.byteLength(raw));
    assert.equal(Buffer.byteLength(text), MAX_BYTES);
    assert.notEqual(readKept(text).problem, 'too-big');
    assert.equal(readKept(text + ' ').problem, 'too-big');
    const readings = [];
    for (let i = 0; i < 10; i++) {
      const before = performance.now();
      const parts = readers[kind](JSON.parse(text));
      readings.push(performance.now() - before);
      assert.ok(parts && parts.left === false, `the largest ${kind} opens`);
    }
    const fastest = Math.min(...readings);
    assert.ok(fastest < 20, `reading the ${kind} took at least ${fastest} ms`);
  }
});

test('opening a hundred thousand damaged files does not throw or return a half-read drawing', () => {
  const loop = {};
  loop.self = loop;
  const cases = [undefined, null, false, 4, '', 'not even JSON', [], {}, [scene()], [object()], loop];
  const inputs = [fullScene(), fullObject()];
  for (const file of inputs) {
    const text = JSON.stringify(file);
    for (const fragment of ['[', '{', '"', '\\', 'x']) {
      for (let i = 0; i < text.length; i += 13) cases.push(text.slice(0, i) + fragment);
    }
    for (const value of [null, [], false, {}, 'none', Infinity, NaN]) cases.push(change(file, [kindOf(file)], value));
  }
  for (let i = 0; i < 50000; i++) {
    const index = i % cases.length;
    if (readers.scene(cases[index]) !== null || readers.object(cases[index]) !== null) {
      assert.fail(`Damaged input ${index} was opened.`);
    }
  }
});

test('a visible step keeps its timing, angle, scale and layer and rejects values it cannot play', () => {
  const file = fullScene();
  for (const row of [0, 1]) {
    const path = ['scene', 'rows', row, 'steps', 0];
    field(file, [...path, 'ms'], [80], [missing, null, 79, 20001, 80.5, '80']);
    field(file, [...path, 'at'], [missing, [-80, -8], [80, 160], [0.1234, 0.00001]], [null, [0], [0, 0, 0], { 0: 0, 1: 0 },
      ['0', 0], [0, null], [-81, 0], [81, 0], [0, -9], [0, 161], [Infinity, 0]]);
    field(file, [...path, 'turn'], [missing, -26, 26, 0, 0.12345678], [null, '-1', -27, 27, Infinity, NaN]);
    field(file, [...path, 'by'], [missing, 'feet'], [null, 'middle', 'Feet', true]);
    field(file, [...path, 'size'], [missing, 0.25, 4, [0.25, 4], [4, 0.25], [1.1, 0.33333]],
      [null, -0.75, 0, 5, '1', [1], [1, 1, 1], [1, 5], [0.24, 1], ['1', 1], [1, Infinity]]);
    field(file, [...path, 'glide'], [missing, 'even', 'soft', 'falls'], [null, 'linear', false, 'Fall']);
    field(file, [...path, 'plane'], [missing, 'behind', 'front'], [null, 'middle', 'back', 0]);
  }
  roundTrip(scene({ rows: [self({ steps: [step({ ms: 20000 })] })] }), 'one very long step');
  const prop = ['scene', 'rows', 0, 'steps', 0], companion = ['scene', 'rows', 1, 'steps', 1];
  field(file, [...prop, 'pic'], [0], [missing, null, '0', -1, 0.5, 1]);
  field(file, [...companion, 'pic'], [missing, 0], [null, '0', -1, 0.5, 1]);
  for (const key of ['side', 'left', 'sit', 'joints']) wrong(file, [...prop, key], [true]);
  for (const key of ['side', 'left', 'sit']) {
    const path = [...companion.slice(0, -1), 2, key];
    field(file, path, [true], [null, false, 1, 'true']);
  }
  wrong(file, [...companion, 'joints'], [{ armL: 0 }]);
  wrong(file, [...companion, 'gone'], [true]);
  wrong(scene({ rows: [self({ front: view(), steps: [shown()] })] }), ['scene', 'rows', 0, 'steps', 0, 'side'], [true]);
  const differentViews = scene({ rows: [self({ front: view(), side: view({ pictures: [picture(3, 1), picture(2, 3)] }), steps: [shown({ side: true, pic: 1 })] })] });
  roundTrip(differentViews, 'the second picture is in the side view');
  wrong(differentViews, ['scene', 'rows', 0, 'steps', 0, 'side'], [missing]);
});

test('a thing that is gone can carry only the duration of its absence', () => {
  const file = fullScene(), path = ['scene', 'rows', 0, 'steps', 1];
  for (const [key, value] of Object.entries({ at: [0, 0], pic: 0, turn: 0, size: 1, by: 'feet', plane: 'front', glide: 'even', side: true, left: true, sit: true, joints: { armL: 0 } })) {
    wrong(file, [...path, key], [value]);
  }
  wrong(file, [...path, 'gone'], [missing, null, false, 1, 'true']);
  wrong(file, [...path, 'ms'], [missing, null, 79]);
});

test('a named joint needs its rest position in the same view even when the angle is zero', () => {
  const file = fullScene(), row = ['scene', 'rows', 1], joints = [...row, 'steps', 0, 'joints'], uses = [...row, 'uses'];
  field(file, joints, [missing, { armL: -26 }, { armL: 26 }, { armL: 0.123456789 }], [null, {}, [], { armL: -27 }, { armL: 27 },
    { armL: '0' }, { armL: null }, { armL: Infinity }, { armR: 0 }, { leg8: 0 }, { tail: 0 }]);
  wrong(file, uses, [missing, null, {}, { front: {}, side: { armL: [0, 0, 0], armR: [0, 0, 0] } }, { front: { armL: [0, 0, 0] } }]);
  wrong(scene({ rows: [self()] }), ['scene', 'rows', 0, 'uses'], [{}, { front: {} }, { side: {} }]);
  field(file, [...uses, 'front', 'armL'], [[-48, 48, -7], [48, -48, 7], [0.001, -0.001, 0.12345]],
    [missing, null, {}, [0, 0], [0, 0, 0, 0], [49, 0, 0], [-49, 0, 0], [0, 49, 0], [0, -49, 0], [0, 0, 8], [0, 0, -8], [0, '0', 0]]);
  for (const [side, parts] of [[false, PARTS.filter(part => part !== 'tail')], [true, PARTS.filter(part => part !== 'armL')]]) {
    const pose = Object.fromEntries(parts.map(part => [part, 0]));
    roundTrip(scene({ rows: [self({ steps: [step({ ...(side && { side }), joints: pose })],
      uses: { [side ? 'side' : 'front']: Object.fromEntries(parts.map(part => [part, [0, 0, 0]])) } })] }), 'named parts in their view');
  }
});

test('a field from another version refuses the whole file even when buried inside a drawing', () => {
  function examine(file, value, path = []) {
    if (value === null || typeof value !== 'object') return;
    if (!Array.isArray(value)) {
      for (const key of ['future', '__proto__', 'constructor']) wrong(file, [...path, key], [true]);
    }
    for (const [key, child] of Object.entries(value)) examine(file, child, [...path, key]);
  }
  for (const file of [fullObject(), fullScene()]) examine(file, file);
  const file = fullScene();
  for (const key of ['for', 'off', 'repeat', 'left', 'sound']) wrong(file, ['scene', key], [key === 'off' ? false : true]);
  wrong(file, ['scene', 'rows', 0, 'id'], [ID]);
  for (const path of [[], ['scene', 'rows', 0], ['scene', 'rows', 1], ['scene', 'rows', 1, 'steps', 0]]) {
    wrong(file, [...path, 'off'], [true]);
  }
  wrong(fullObject(), ['object', 'off'], [true]);
  wrong(file, ['scene', 'rows', 0, 'pictures', 0, 'ms'], [80]);
  wrong(file, ['scene', 'rows', 1, 'side', 'on', 'view'], ['side']);
});

// The two examples beside the format page, including their original whitespace.
const examples = [`{
  "format": "companion-object",
  "version": 1,
  "for": "everyone",
  "object": {
    "colors": {"a": "#f4e3b2", "b": "#ff9b3d", "c": "#6b4a2b"},
    "id": "my-8q2v0c4k1m7z",
    "name": "Candle",
    "pictures": [
      {"art": [".b.", "bbb", ".a.", ".a.", "ccc"], "ms": 200},
      {"art": ["..b", ".bb", ".a.", ".a.", "ccc"], "ms": 200}
    ],
    "places": {"hold": [1, 3]}
  }
}
`, `{
  "format": "companion-scene",
  "version": 1,
  "for": "gingerbread",
  "scene": {
    "as": "idle",
    "id": "my-4k2m9x0p7q1z",
    "name": "Up on a block",
    "rows": [
      {
        "colors": {"a": "#3e5a96", "b": "#5b7fc7"},
        "from": {"id": "block-blue", "mark": "dush05d0uh"},
        "is": "thing",
        "name": "Block",
        "pictures": [{"art": ["aaaaaaaaaa", "abbbbbbbba", "abbbbbbbba", "abbbbbbbba", "abbbbbbbba", "abbbbbbbba", "aaaaaaaaaa"]}],
        "places": {"stand": [5, 0]},
        "steps": [{"gone": true, "ms": 600}, {"ms": 80, "pic": 0}]
      },
      {
        "front": {
          "colors": {
            "a": "#C47A3F",
            "b": "#52C45E",
            "c": "#F2919B",
            "d": "#EE3F4C",
            "e": "#FFFFFF",
            "f": "#A35F2C",
            "g": "#D99A5E"
          },
          "follows": {"a": "B", "b": "G", "c": "P", "d": "R", "e": "W", "f": "b", "g": "h"},
          "on": {
            "art": ["...hhBBB...", ".hhBBBBBBb.", "hBBBBBBBBBb", "BBBBBBBBBBb", "BBBBBBBBBBb", "BPPWBBBWPPb", ".BBBWWWBBb.", "...BBBBb...", ".BBBBRBBBb.", "..BBBBBBb..", "..BBBGBBb.."],
            "palette": {
              "B": "#C47A3F",
              "G": "#52C45E",
              "P": "#F2919B",
              "R": "#EE3F4C",
              "W": "#FFFFFF",
              "b": "#A35F2C",
              "h": "#D99A5E"
            }
          },
          "pictures": [
            {
              "art": ["...........", ".ggaaaaaaf.", "gaaaaaaaaaf", "aaaaaaaaaaf", "aaaaaaaaaaf", "acceaaaeccf", "...aaaaf...", ".aaaadaaaf.", "..aaaaaaf..", "..aaabaaf..", "..aa...aa.."],
              "head": {"cols": [0, 10], "top": 1}
            }
          ]
        },
        "is": "self",
        "side": {
          "colors": {
            "a": "#C47A3F",
            "b": "#52C45E",
            "c": "#F2919B",
            "d": "#EE3F4C",
            "e": "#FFFFFF",
            "f": "#A35F2C",
            "g": "#D99A5E"
          },
          "follows": {"a": "B", "b": "G", "c": "P", "d": "R", "e": "W", "f": "b", "g": "h"},
          "on": {
            "art": ["...hhBBB..", ".hhBBBBBb.", "hBBBBBBBBb", "BBBBBBBBBB", "BBBBBBBBBB", "BBBBBPBWBB", ".bBBBBBBWW", "...BBBb...", "..BBBBBBR.", "..BBBBBBB.", "..bBBBBBG."],
            "palette": {
              "B": "#C47A3F",
              "G": "#52C45E",
              "P": "#F2919B",
              "R": "#EE3F4C",
              "W": "#FFFFFF",
              "b": "#A35F2C",
              "h": "#D99A5E"
            }
          },
          "pictures": [
            {
              "art": ["...ggaaa..", ".ggaaaaaf.", "gaaaaaaaaf", "aaaaaaaaaa", "aaaaaaaaaa", "aaaaacaeaa", ".faaaaaaee", "...aaaf...", "..aaaaaad.", "..aaaaaaa.", "..faaaaab.", "...aa.aa.."]
            },
            {
              "art": ["...ggaaa..", ".ggaaaaaf.", "gaaaaaaaaf", "aaaaaaaaaa", "aaaaaaaaaa", "aaaaacaeaa", ".faaaaaaee", "...aaaf...", "..aaaaaad.", "..aaaaaaa.", "..faaaaab.", "..aa...aa."]
            }
          ]
        },
        "steps": [
          {"glide": "soft", "ms": 350},
          {"joints": {"armL": 1.4, "armR": 1.4}, "ms": 250},
          {"ms": 200, "pic": 0},
          {"at": [0, 0], "glide": "falls", "ms": 150},
          {"at": [0, 7], "ms": 700},
          {"at": [0, 7], "glide": "even", "ms": 200, "pic": 0, "side": true},
          {"at": [4, 7], "ms": 200, "pic": 1, "side": true},
          {"at": [8, 7], "glide": "falls", "ms": 250, "side": true},
          {"at": [12, 0], "left": true, "ms": 500, "side": true}
        ],
        "uses": {"front": {"armL": [-4.5, 4.5, 0.85], "armR": [5.5, 4.5, 0.85]}}
      }
    ],
    "times": 1
  }
}
`];
