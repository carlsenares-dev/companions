import assert from 'node:assert/strict';
import test from 'node:test';
import { play } from './lib/play-companion.mjs';
import { randomSkin } from './skin/random-skins.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { checkPlayer, cleanName, isMadeId, newMadeId, readMade, writeMade } from '../engine/made-file.js';
import { applyPlan, PLANS } from '../engine/plans.js';
import { build } from '../maker/plans/player.js';
import { encodePng, normalize, openSkin, readSkin, SKIN_BY, skinBytes } from '../maker/skin/index.js';
import { randomFrom } from '../preview/gallery/random.js';

const ID = 'my-0123456789ab', OTHER_ID = 'my-ba9876543210', LIMIT = 256 * 1024;
const positionedEyes = [
  { c: 1, r: 4, w: 2, h: 1 },
  { c: 0, r: 0, w: 1, h: 1 },
  { c: 1, r: 0, w: 3, h: 4 },
  { c: 3, r: 7, w: 1, h: 1 },
  { c: 0, r: 4, w: 3, h: 4 },
  { c: 2, r: 1, w: 2, h: 2 },
  { c: 2, r: 2, w: 2, h: 3 },
  { c: 0, r: 3, w: 1, h: 1 },
  { c: 3, r: 5, w: 1, h: 2 },
  { c: 1, r: 6, w: 2, h: 2 },
];
const count = (key, fallback) => {
  const value = Number(process.env[key] ?? fallback);
  assert.ok(Number.isSafeInteger(value) && value > 0, `${key} must be a positive whole number`);
  return value;
};
const randomCount = count('MADE_FILE_RANDOM', 120);
const playCount = count('MADE_FILE_PLAY', 8);
const wrap = (design, name = 'Outside') => ({ id: ID, name, group: 'Yours', ...design });
const envelope = (design, extra) => ({ format: 'companion', version: 1, design, ...extra });
const file = (design, extra) => JSON.stringify(envelope(design, extra));
const readSource = { source: true, id: ID };
const fromPixels = (skin, eyes) => wrap(build(readSkin(normalize(TEST_SKINS[skin].draw()), { eyes })).design);
const courier = fromPixels('courier', positionedEyes[0]);
const tallEyes = fromPixels('courier', positionedEyes[4]);
const oneColor = TEST_SKINS.reefling.draw();
for (let i = 0; i < oneColor.data.length; i += 4) oneColor.data.set([232, 119, 107], i);
const reef = wrap(build(readSkin(normalize(oneColor), { eyes: positionedEyes[0] })).design);
const helmet = TEST_SKINS.knight.draw();
// Paint the top row of the hat layer on three faces so both side views have an edge.
for (let x = 32; x < 56; x++) helmet.data.set([250, 200, 30, 255], (8 * 64 + x) * 4);
const knight = wrap(build(readSkin(normalize(helmet), { eyes: positionedEyes[0] })).design);
const fixtures = { courier, 'tall eyes': tallEyes, reef, knight };
let importedCourier;
async function courierFile() {
  importedCourier ??= openSkin(await encodePng(TEST_SKINS.courier.draw()), { confirmed: true, eyes: positionedEyes[0] });
  const { design, source } = await importedCourier;
  return { design: wrap(design), source };
}

// Keep going through a table of cases so a bad field does not hide another one.
function audit(t, cases, check) {
  const failures = new Map();
  let total = 0;
  for (const [label, value] of cases) {
    try { check(value, label); }
    catch (error) {
      const reason = error.message.split('\n')[0];
      const list = failures.get(reason) ?? [];
      list.push(label);
      failures.set(reason, list);
    }
    total++;
  }
  t.diagnostic(`${total} cases`);
  if (failures.size) {
    assert.fail([...failures].map(([reason, labels]) =>
      `${reason} (${labels.length}): ${labels.slice(0, 8).join(', ')}`).join('\n'));
  }
}

function reverseKeys(value) {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).reverse().map(([key, child]) => [key, reverseKeys(child)]));
  }
  return value;
}

function roundTrip(design, source = null) {
  assert.deepEqual(checkPlayer(design), design, 'check changed or refused the imported design');
  const text = writeMade({ design, source });
  const copy = readMade(text, readSource);
  assert.deepEqual(copy, { design, source }, 'read changed or refused the imported file');
  assert.equal(writeMade(reverseKeys({ design, source })), text, 'key order changed the file');
  assert.equal(writeMade(copy), text, 'opening and saving changed the file');
  return copy.design;
}

for (const [skin, { name, draw }] of Object.entries(TEST_SKINS)) {
  test(`all eye and arm choices round trip for ${skin}`, async t => {
    const bytes = await encodePng(draw());
    const cases = [];
    for (const arms of ['auto', 'wide', 'slim']) {
      for (const eyes of ['auto', 'none', ...positionedEyes]) {
        const result = await openSkin(bytes, { eyes, arms, confirmed: true });
        cases.push([`${arms} ${JSON.stringify(eyes)}`, result]);
      }
    }
    audit(t, cases, ({ design, source, refused }) => {
      assert.ok(design, `import refused the skin (${refused?.code})`);
      roundTrip(wrap(design, name), source);
    });
  });
}

test('seeded skins keep their design and key order', t => {
  const cases = Array.from({ length: randomCount }, (_, i) => [`seed ${i + 401}`, i + 401]);
  // Some pixel fixtures are deliberately noisy enough to fail the picture check.
  // Start at the pixel-to-design step so those still exercise the file check.
  audit(t, cases, seed => {
    const { picture, eyes, arms } = randomSkin(seed);
    roundTrip(wrap(build(readSkin(normalize(picture), { eyes, arms })).design));
  });
});

test('changing only the source leaves the exact design text alone', async () => {
  const { design, source } = await courierFile();
  const designText = text => {
    const end = text.lastIndexOf(',"source"');
    return end < 0 ? text.slice(0, -1) : text.slice(0, end);
  };
  for (const next of [null, { ...source, eyes: 'none' }, { ...source, by: SKIN_BY + 1 }]) {
    const before = writeMade({ design, source });
    const after = writeMade({ design: reverseKeys(design), source: next });
    assert.ok(designText(after) === designText(before), 'changing the source changed the design text');
  }
  assert.equal(JSON.parse(writeMade({ design: { ...design, group: 'Elsewhere' } })).design.group, 'Yours');
});

const object = value => value !== null && typeof value === 'object';
const own = (value, key, data) => Object.defineProperty(value, key, {
  value: data, enumerable: true, configurable: true, writable: true,
});
const at = (value, path) => path.reduce((parent, key) => parent[key], value);
function* fields(value, path = []) {
  yield [path, value];
  if (object(value)) {
    for (const [key, child] of Object.entries(value)) yield* fields(child, [...path, key]);
  }
}

// Save the actual links as well as the values. This also sees holes, hidden
// properties and getters without calling them.
function graph(root) {
  const seen = new Map(), pending = [root];
  while (pending.length) {
    const value = pending.pop();
    if (!object(value) || seen.has(value)) continue;
    const props = Object.getOwnPropertyDescriptors(value);
    seen.set(value, { props, proto: Object.getPrototypeOf(value), extensible: Object.isExtensible(value) });
    for (const key of Reflect.ownKeys(props)) pending.push(props[key].value);
  }
  return seen;
}

function unchanged(before) {
  for (const [value, { props, proto, extensible }] of before) {
    assert.equal(Object.getPrototypeOf(value), proto, 'input prototype changed');
    assert.equal(Object.isExtensible(value), extensible, 'input extensibility changed');
    assert.deepEqual(Reflect.ownKeys(value), Reflect.ownKeys(props), 'input keys changed');
    for (const key of Reflect.ownKeys(props)) {
      const now = Object.getOwnPropertyDescriptor(value, key), old = props[key];
      assert.ok(Object.is(now.value, old.value), 'input value or object link changed');
      assert.ok(now.get === old.get && now.set === old.set, 'input accessor changed');
      assert.ok(now.writable === old.writable && now.enumerable === old.enumerable &&
        now.configurable === old.configurable, 'input property flags changed');
    }
  }
}

function checked(input, original = input) {
  const before = graph(original);
  let result;
  try { result = checkPlayer(input); }
  finally { unchanged(before); }
  if (result !== null) {
    assert.ok(object(result), 'check returned something other than an object or null');
    for (const [value, { props, proto }] of graph(result)) {
      assert.ok(!before.has(value), 'result shares an object with the input');
      assert.equal(proto, Array.isArray(value) ? Array.prototype : Object.prototype, 'result has a custom prototype');
      if (Array.isArray(value)) {
        assert.ok(Object.keys(value).length === value.length, 'result has an array hole or an extra array property');
        for (let i = 0; i < value.length; i++) assert.ok(Object.hasOwn(value, i), 'result has an array hole');
      }
      for (const key of Reflect.ownKeys(props)) {
        assert.ok(typeof key === 'string' && !['__proto__', 'constructor', 'toJSON'].includes(key),
          'result has an unsafe key');
        assert.ok(Object.hasOwn(props[key], 'value') && typeof props[key].value !== 'function',
          'result contains an accessor or function');
      }
    }
  }
  return result;
}

test('checked designs are independent plain data, even with a frozen input', () => {
  const input = structuredClone(courier);
  for (const value of graph(input).keys()) Object.freeze(value);
  const result = checked(input);
  assert.deepEqual(result, input);
  result.body.art[0] = '........';
  assert.deepEqual(input, courier);
});

const extraKeys = ['outside', '__proto__', 'constructor', 'toJSON'];
const optional = new Set([
  'body.behind', 'body.side.behind', 'body.side.left', 'body.side.left.behind',
  'body.eyes.closed', 'body.eyes.gaze', 'body.paint', 'body.keep', 'body.sized.7x14',
]);
const variable = /^(body\.(palette|paint|keep|behind|eyes\.(closed|gaze\.(left|right)))|body\.side(\.left)?\.behind)$/;
const letter = /^(?=[\u00c0-\u023f]$)\p{L}$/u;

test('mutation fixtures include the optional parts made by the import', () => {
  const paths = new Set();
  for (const design of Object.values(fixtures)) {
    assert.deepEqual(checked(design), design);
    for (const [path] of fields(design)) paths.add(path.join('.'));
  }
  for (const path of optional) assert.ok(paths.has(path), `fixtures are missing ${path}`);
});

function referencesExist({ body }) {
  const { palette, eyes, arms, legs, side, sized } = body;
  const rows = [body.art, arms.art, arms.artR, arms.sideArt, ...legs.art, legs.sideArt, side.art,
    ...Object.values(sized).map(shape => shape.art)];
  if (side.left) rows.push(side.left.art, side.left.arm, side.left.leg);
  for (const behind of [body.behind, side.behind, side.left?.behind]) {
    for (const [, , art] of behind ?? []) rows.push(art);
  }
  const known = ch => Object.hasOwn(palette, ch);
  assert.ok(Object.entries(palette).every(([ch, hex]) => letter.test(ch) && /^#[0-9A-F]{6}$/u.test(hex)),
    'allowed an invalid palette key or color');
  assert.ok(rows.every(art => art.every(row => [...row].every(ch => ch === '.' || known(ch)))),
    'allowed an art letter with no color');
  assert.ok(known(body.main), 'allowed a main letter with no color');
  for (const map of [eyes.closed, eyes.gaze?.left, eyes.gaze?.right]) {
    assert.ok(Object.entries(map ?? {}).every(([from, to]) => known(from) && known(to)),
      'allowed an eye letter with no color');
  }
  assert.ok((body.paint ?? []).every(ch => ch === 'arms' || ch === 'legs' || known(ch)));
  assert.ok((body.keep ?? []).every(known));
}

function* fieldChanges(design, kind) {
  for (const [path, value] of fields(design)) {
    const name = path.join('.') || 'design';
    const key = path.at(-1);
    const change = (why, edit, allowed = '') => [`${name} ${why}`, { path, edit, allowed }];
    if (kind === 'values') {
      if (!path.length) continue;
      const parent = at(design, path.slice(0, -1));
      const missing = Array.isArray(parent) || name === 'group' ? 'repair' :
        optional.has(name) || variable.test(path.slice(0, -1).join('.')) ? 'plain' : '';
      yield change('missing', data => delete data[key], missing);
      for (const [label, other] of [['null', null], ['undefined', undefined], ['boolean', true],
        ['number', 72], ['text', 'unrelated'], ['list', []], ['object', {}]]) {
        if (typeof other !== typeof value || other === null || other === undefined ||
            (object(other) && Array.isArray(other) !== Array.isArray(value))) {
          // Undefined in an optional field can be treated as an absent key.
          const absent = other === undefined && (optional.has(name) || name === 'group');
          yield change(label, data => own(data, key, other), absent ? (name === 'group' ? 'repair' : 'omit') : '');
        }
      }
      if (typeof value === 'number') {
        for (const number of [-1e9, 1e9, value + 0.125, NaN, Infinity, -Infinity]) {
          yield change(String(number), data => own(data, key, number));
        }
      } else if (typeof value === 'string') {
        yield change('longer', data => own(data, key, value + value[0]), name === 'name' ? 'plain' : '');
        yield change('shorter', data => own(data, key, value.slice(1)), name === 'name' ? 'plain' : '');
      } else if (Array.isArray(value)) {
        const allowed = variable.test(name) ? 'plain' : '';
        yield change('longer', data => data[key].push(value[0] ?? 0), allowed);
        if (value.length) yield change('shorter', data => data[key].pop(), allowed);
      }
    } else if (object(value)) {
      for (const extra of extraKeys) {
        // Extra array properties are harmless if the check drops them all.
        yield change(`extra ${extra}`, (_, target) => own(target, extra, { madeFileOutside: true }),
          Array.isArray(value) ? 'repair' : '');
      }
    }
  }
}

for (const [name, design] of Object.entries(fixtures)) {
  for (const kind of ['values', 'keys']) {
    test(`one changed field at a time in ${name} (${kind})`, t => {
      audit(t, fieldChanges(design, kind), ({ path, edit, allowed }) => {
        const input = structuredClone(design);
        edit(at(input, path.slice(0, -1)), at(input, path));
        const result = checked(input);
        if (path.join('.') === 'group' && !Object.hasOwn(input, 'group')) {
          assert.deepEqual(result, design, 'missing group should be repaired');
        } else if (!allowed) {
          assert.ok(result === null, 'allowed a field outside the import');
        } else if (result !== null) {
          if (allowed === 'omit') delete at(input, path.slice(0, -1))[path.at(-1)];
          assert.deepEqual(result, allowed === 'repair' ? design : input, 'an accepted edit changed the drawing or name');
          referencesExist(result);
        }
      });
      assert.equal(Object.prototype.madeFileOutside, undefined);
    });
  }
}

test('engine-only fields are refused before the plan runs', t => {
  const cases = [
    ['plan already applied', applyPlan(courier)],
    ['moves', { ...courier, moves: { walk: 'outside' } }],
    ['fight', { ...courier, fight: { ultra: 'outside' } }],
    ['skins', { ...courier, skins: { large: { eyes: { w: 1e9 } } } }],
    ['evil', { ...courier, evil: { eyes: { h: 1e9 } } }],
    ['sized eyes', { ...courier, body: { ...courier.body, sized: { '9x12': { art: [], eyes: [[1e9, 0]] } } } }],
    ['wrong group', { ...courier, group: 'Elsewhere' }],
  ];
  audit(t, cases, design => {
    assert.equal(checked(design), null);
    assert.deepEqual(readMade(file(design), readSource), { problem: 'refused' });
  });
});

test('drawings may use only the palette, with the eye marks and sizes of the plan', t => {
  const first = courier.body.art[0][0];
  const reserved = Object.keys(PLANS.player.palette)[0];
  const cases = [
    ['row with no palette color', d => { d.body.art[0] = 'Z' + d.body.art[0].slice(1); }],
    ['drawing with a missing color', d => { delete d.body.palette[first]; }],
    ['reserved palette letter', d => { d.body.palette[reserved] = '#123456'; }],
    ['non-letter palette key', d => { d.body.palette['×'] = '#123456'; }],
    ['49 different palette colors', d => {
      const letters = Array.from({ length: 0x240 - 0xc0 }, (_, i) => String.fromCharCode(0xc0 + i)).filter(ch => letter.test(ch));
      for (let i = 0; i < 49; i++) d.body.palette[letters[i]] = '#' + i.toString(16).toUpperCase().padStart(6, '0');
    }],
    ['color with a trailing line break', d => { d.body.palette[first] = '#123456\n'; }],
    ['unknown main letter', d => { d.body.main = 'Z'; }],
    ['unknown letter in paint', d => { d.body.paint.push('Z'); }],
    ['wrong side eye row', d => { d.body.side.eyes[0][1]--; }],
    ['wrong side eye column', d => { d.body.side.eyes[0][0]--; }],
    ['extra side eye', d => { d.body.side.eyes.push([6, d.body.eyes.at[0][1]]); }],
    ['floating point coordinate', d => { d.body.eyes.at[0][0] += 0.5; }],
    ['wide size key', d => { d.body.sized['900000x12'] = d.body.sized['9x12']; }],
    ['unknown eye color', d => { d.body.eyes.closed[first] = 'Z'; }],
    ['sleeve covers the hand', d => { d.body.arms.sleeve = d.body.arms.length; }],
  ];
  audit(t, cases, edit => {
    const design = structuredClone(courier);
    edit(design);
    assert.ok(checked(design) === null, 'allowed a drawing outside the plan');
  });
});

// JSON has none of these; a page could still pass them. What comes out is plain data, or nothing.
test('getters, inherited fields and serialization hooks are kept out of checked data', t => {
  let calls = 0;
  const getter = () => { calls++; return courier.body; };
  const throws = () => { calls++; throw new Error('test getter'); };
  const cases = [
    ['getter for body', d => Object.defineProperty(d, 'body', { get: getter, enumerable: true })],
    ['eye getter', d => { const { eyes } = d.body.side; Object.defineProperty(d.body.side, 'eyes', { get: () => { calls++; return eyes; }, enumerable: true }); }],
    ['unknown getter', d => Object.defineProperty(d.body, 'outside', { get: throws, enumerable: true })],
    ['own toJSON', d => own(d, 'toJSON', throws)],
    ['nested toJSON', d => own(d.body.palette, 'toJSON', throws)],
    ['array toJSON', d => own(d.body.art, 'toJSON', throws)],
    ['inherited body', d => { delete d.body; Object.setPrototypeOf(d, { body: courier.body }); }],
    ['inherited row in a hole', d => {
      delete d.body.art[0];
      Object.setPrototypeOf(d.body.art, Object.assign(Object.create(Array.prototype), { 0: courier.body.art[0] }));
    }],
  ];
  audit(t, cases, (edit, label) => {
    const design = structuredClone(courier);
    edit(design);
    calls = 0;
    const result = checked(design);
    const called = calls;
    if (['array toJSON', 'inherited row in a hole', 'getter for body', 'eye getter'].includes(label) && result !== null) {
      assert.deepEqual(result, courier, 'an accepted input changed the drawing');
      assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
      assert.equal(calls, called, 'what came out still has the getter or hook');
    } else {
      assert.ok(result === null, 'accepted a getter, hook or inherited field');
    }
  });
});

test('proxies cannot make the check throw or write to the input', t => {
  const fail = () => { throw new Error('test proxy trap'); };
  const cases = [
    ['getPrototypeOf', { getPrototypeOf: fail }],
    ['ownKeys', { ownKeys: fail }],
    ['getOwnPropertyDescriptor', { getOwnPropertyDescriptor: fail }],
    ['get', { get: fail }],
    ['has', { has: fail }],
  ];
  audit(t, cases, traps => {
    const design = structuredClone(courier);
    const proxy = new Proxy(design.body, traps);
    const result = checked({ ...design, body: proxy }, design);
    if (result !== null) assert.deepEqual(result, design, 'proxy changed the data');
  });
  const design = structuredClone(courier);
  let writes = 0;
  const write = () => { writes++; return false; };
  const transparent = new Proxy(design, {
    set: write, deleteProperty: write, defineProperty: write, setPrototypeOf: write, preventExtensions: write,
  });
  const result = checked(transparent, design);
  assert.equal(writes, 0);
  if (result !== null) assert.deepEqual(result, design);
});

test('odd JavaScript values never reach the drawing', t => {
  const deep = {};
  let bottom = deep;
  for (let i = 0; i < 20000; i++) bottom = bottom.child = {};
  const cycle = {};
  cycle.child = cycle;
  const cases = [
    ['whole input is null', null], ['whole input is an array', []], ['whole input is a number', 1],
    ['whole input is a string', '{}'], ['whole input is undefined', undefined],
    ['whole input is a function', () => courier],
    ['whole input is very deep', deep],
    ['deep body', { ...courier, body: deep }],
    ['cyclic body', { ...courier, body: cycle }],
    ['BigInt in gap', { ...courier, body: { ...courier.body, gap: 1n } }],
    ['boxed name', { ...courier, name: new String(courier.name) }],
    ['sparse eyes', { ...courier, body: { ...courier.body, eyes: { ...courier.body.eyes, at: Array(2) } } }],
    ['array with a large hole', { ...courier, body: { ...courier.body, art: Array(100_000) } }],
  ];
  audit(t, cases, value => assert.equal(checked(value), null));
});

const hostile = {
  markup: '<b>Outside</b>',
  url: 'url(example.invalid)',
  css: 'color: red; width: 9999px',
  long: 'A'.repeat(12000),
  direction: 'A\u202eB\u2069',
  invisible: 'A\u200bB\u2060',
  'high surrogate': 'A\ud800B',
  'low surrogate': 'A\udfffB',
};

test('hostile text cannot become art, colors, identifiers or plan settings', t => {
  function* cases() {
    for (const [fixture, design] of Object.entries(fixtures)) {
      for (const [path, value] of fields(design)) {
        if (typeof value !== 'string' || path[0] === 'name') continue;
        for (const [label, text] of Object.entries(hostile)) yield [
          `${fixture} ${path.join('.')} ${label}`, { design, path, text },
        ];
      }
    }
  }
  audit(t, cases(), ({ design, path, text }) => {
    const input = structuredClone(design);
    own(at(input, path.slice(0, -1)), path.at(-1), text);
    assert.ok(checked(input) === null, 'allowed hostile text in a drawing field');
  });
});

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const names = [
  'مُحَمَّد', 'م\u200dحمد', 'हिन्दी', 'क्\u200dष', 'ภาษาไทย', '한글', '日本語', 'é e\u0301',
  '👩🏽‍🚀', '👨‍👩‍👧‍👦', '🇮🇳 🇰🇷 🇯🇵',
  ...['gbeng', 'gbsct', 'gbwls'].map(code => '🏴' + [...code].map(ch =>
    String.fromCodePoint(0xe0000 + ch.charCodeAt(0))).join('') + '\u{e007f}'),
];
function cleanAndRead(raw) {
  const name = cleanName(raw);
  assert.equal(typeof name, 'string', 'cleaning did not return text');
  assert.equal(cleanName(name), name, 'cleaning twice changed the name');
  assert.ok(name.isWellFormed(), 'name contains an unpaired surrogate');
  assert.ok(name.length <= 384 && [...segmenter.segment(name)].length <= 24, 'name is too long');
  assert.ok(!/[\p{Cc}\p{Bidi_Control}\u200b\u2060\ufeff]/u.test(name), 'name contains a hidden control');
  assert.equal(name, name.trim().replace(/\s+/gu, ' '), 'name has extra space');
  const design = { ...courier, name };
  if (name) assert.deepEqual(readMade(file(design), readSource), { design, source: null }, 'cleaned name was refused');
  else assert.deepEqual(readMade(file(design), readSource), { problem: 'refused' });
  return name;
}

test('clean names keep scripts, accent groups and whole emoji', t => {
  audit(t, names.map(name => [name, name]), name => {
    assert.equal(cleanAndRead(name), name, 'cleaning changed a valid name');
  });
  for (const unit of ['👨‍👩‍👧‍👦', '🇯🇵', 'e\u0301', 'क्\u200dष', '한']) {
    assert.equal(cleanAndRead(unit.repeat(25)), unit.repeat(24), 'cut within a character or used the wrong limit');
    assert.deepEqual(readMade(file({ ...courier, name: unit.repeat(25) })), { problem: 'refused' });
  }
  cleanAndRead('x' + '\u0301'.repeat(500));
  assert.equal(cleanAndRead('  A\t\u00a0  B \u3000 C  '), 'A B C');
  assert.equal(cleanAndRead('\u200b\u202e\u2060\t  '), '');
  for (const value of [null, undefined, 42, false, {}, [], Symbol('name')]) assert.equal(cleanAndRead(value), '');
});

test('hostile names are refused when dirty and can only round trip as text', t => {
  audit(t, Object.entries(hostile), raw => {
    const name = cleanAndRead(raw);
    if (raw !== name) assert.deepEqual(readMade(file({ ...courier, name: raw })), { problem: 'refused' });
    // Punctuation belongs in a plain text name. Only the name may hold it.
    if (name) assert.deepEqual(checkPlayer({ ...courier, name }), { ...courier, name });
  });
});

test('ids are exact and must match the file name', t => {
  const good = [ID, OTHER_ID, 'my-zzzzzzzzzzzz'];
  for (let i = 0; i < 12; i++) good.push(newMadeId());
  for (const id of good) {
    assert.match(id, /^my-[a-z0-9]{12}$/u);
    assert.equal(id.length, 15);
    assert.equal(isMadeId(id), true);
    assert.equal(readMade(file({ ...courier, id }), { id }).design.id, id);
  }
  const bad = ['', ID.slice(1), ID.slice(0, -1), ID + '0', ID + '\n', ID.toUpperCase(),
    'my-0123456789a_', 'my-0123456789aä', '__proto__', 'constructor', '../' + ID, null, [ID]];
  audit(t, bad.map(id => [JSON.stringify(id), id]), id => {
    assert.equal(isMadeId(id), false);
    assert.deepEqual(readMade(file({ ...courier, id }), readSource), { problem: 'refused' });
    assert.deepEqual(readMade(file(courier), { id }), { problem: 'refused' });
  });
  assert.deepEqual(readMade(file(courier), { id: OTHER_ID }), { problem: 'refused' });
});

test('readMade handles damaged text, line endings and a byte order mark', t => {
  const good = file(courier);
  const damaged = [
    ['empty', ''], ['only space', ' \r\n\t'], ['plain text', 'outside'], ['half a file', good.slice(0, good.length / 2)],
    ['missing the last brace', good.slice(0, -1)], ['trailing text', good + '{}'],
    ['null', 'null'], ['array', '[]'], ['array of files', `[${good}]`], ['number', '1'],
    ['boolean', 'true'], ['string', JSON.stringify(good)], ['empty object', '{}'],
    ['design alone', JSON.stringify(courier)], ['literal NaN', good.replace('"gap":0.01', '"gap":NaN')],
    ['literal Infinity', good.replace('"gap":0.01', '"gap":Infinity')],
    ['undefined input', undefined], ['null input', null], ['object input', {}], ['bytes input', Buffer.from(good)],
  ];
  audit(t, damaged, text => assert.deepEqual(readMade(text, readSource), { problem: 'damaged' }));
  const crlf = JSON.stringify(envelope(courier), null, 2).replaceAll('\n', '\r\n');
  const expected = { design: courier, source: null };
  assert.deepEqual(readMade(crlf, readSource), expected);
  for (const text of [good, crlf]) {
    const marked = readMade('\ufeff' + text, readSource);
    // A JSON reader may reject the mark or strip it and read the whole file.
    assert.deepEqual(marked, marked.problem ? { problem: 'damaged' } : expected);
  }
});

test('readMade checks the file format and version before using its design', t => {
  const damaged = [
    ['missing format', { format: undefined }], ['null format', { format: null }],
    ['wrong format', { format: 'outside' }], ['format with trailing space', { format: 'companion ' }],
    ['missing version', { version: undefined }], ['null version', { version: null }],
    ['text version', { version: '1' }], ['old version', { version: 0 }],
    ['negative version', { version: -1 }], ['boolean version', { version: true }],
    ['array version', { version: [1] }], ['object version', { version: {} }],
    ...Object.entries(hostile).flatMap(([name, value]) => [
      [`format ${name}`, { format: value }], [`version ${name}`, { version: value }],
    ]),
  ];
  audit(t, damaged, extra => assert.deepEqual(readMade(file(courier, extra), readSource), { problem: 'damaged' }));
  for (const version of [2, Number.MAX_SAFE_INTEGER]) {
    assert.deepEqual(readMade(file(courier, { version }), readSource), { problem: 'newer' });
    assert.deepEqual(readMade(file(null, { version }), readSource), { problem: 'newer' });
  }
  for (const design of [null, undefined, [], {}, 'outside']) {
    assert.ok(['damaged', 'refused'].includes(readMade(file(design), readSource).problem));
  }
  for (const number of ['1e9999', '-1e9999']) {
    const text = file(courier).replace('"gap":0.01', `"gap":${number}`);
    assert.deepEqual(readMade(text, readSource), { problem: 'refused' });
  }
});

// Nothing writes such a file. JSON's own rule holds: the last one counts, so what runs is what was checked.
test('of a key that is there twice the last one counts, also for the check', async t => {
  const { design, source } = await courierFile();
  const good = file(design, { source });
  const cases = [
    ['version', ['"version":1', '"version":2,"version":1', '"version":1,"version":2']],
    ['format', ['"format":"companion"', '"format":"outside","format":"companion"', '"format":"companion","format":"outside"']],
    ['id', [`"id":"${ID}"`, `"id":"${OTHER_ID}","id":"${ID}"`, `"id":"${ID}","id":"${OTHER_ID}"`]],
    ['escaped id', [`"id":"${ID}"`, `"\\u0069d":"${OTHER_ID}","id":"${ID}"`, `"id":"${ID}","\\u0069d":"${OTHER_ID}"`]],
  ];
  audit(t, cases, ([once, goodLast, badLast]) => {
    assert.ok(good.includes(once));
    assert.deepEqual(readMade(good.replace(once, goodLast), readSource), { design, source });
    assert.ok(readMade(good.replace(once, badLast), readSource).problem, 'the last one was not checked');
  });
});

test('sources from a newer import and unknown saved fields lock the file', async t => {
  const { design, source } = await courierFile();
  const plain = { design, source: null };
  assert.deepEqual(readMade(file(design), readSource), plain);
  assert.deepEqual(readMade(file(design, { source: null }), readSource), plain);
  assert.deepEqual(readMade(file(design, { source }), { id: ID }), plain);
  assert.deepEqual(readMade(file(design, { source }), readSource), { design, source });
  const cases = [
    ['newer import', { source: { ...source, by: SKIN_BY + 1 } }],
    ['unknown source key', { source: { ...source, outside: 1 } }],
    ['unknown eye choice key', { source: { ...source, eyes: { ...source.eyes, outside: 1 } } }],
    ['unknown envelope key', { source, outside: 1 }],
    ['unknown envelope key without a source', { outside: 1 }],
    ...extraKeys.slice(1).flatMap(key => [
      [`source ${key}`, { source: own({ ...source }, key, { madeFileOutside: true }) }],
      [`envelope ${key}`, own({ source }, key, { madeFileOutside: true })],
    ]),
  ];
  audit(t, cases, extra => {
    const result = readMade(file(design, extra), readSource);
    assert.equal(result.locked, true, 'unknown saved data was lost without a lock');
    assert.deepEqual(result.design, design, 'unknown saved data prevented using the design');
  });
  assert.equal(Object.prototype.madeFileOutside, undefined);
});

test('unreadable sources lock the file and leave the drawing usable', async t => {
  const { design, source } = await courierFile();
  const cases = [
    ['string', 'outside'], ['list', []], ['boolean', false], ['empty object', {}],
    ['non-PNG base64', { ...source, skin: 'AAAA' }],
    ['bad base64', { ...source, skin: '?' }],
    ['eye outside face', { ...source, eyes: { c: 4, r: 0, w: 1, h: 1 } }],
  ];
  for (const [path, value] of fields(source)) {
    if (!path.length) continue;
    const bad = [['missing', undefined], ['null', null], ['wrong type', Array.of(value)]];
    if (typeof value === 'string') bad.push(...Object.entries(hostile));
    for (const [label, other] of bad) {
      const input = structuredClone(source);
      own(at(input, path.slice(0, -1)), path.at(-1), other);
      cases.push([`${path.join('.')} ${label}`, input]);
    }
  }
  audit(t, cases, input => {
    const result = readMade(file(design, { source: input }), readSource);
    assert.ok(!result.source, 'returned a source the importer cannot read');
    assert.deepEqual(result,
      { design, source: null, locked: true }, 'unreadable source was returned or lost without a lock');
  });
});

// Only the import can tell that a picture is cut off; it says so when somebody wants to change the companion.
test('a cut-off picture in a source leaves the drawing usable, and the import refuses the picture', async () => {
  const { design, source } = await courierFile();
  const cut = { ...source, skin: source.skin.slice(0, 40) };
  assert.deepEqual(readMade(file(design, { source: cut }), readSource).design, design);
  assert.equal((await openSkin(skinBytes(cut))).refused?.code, 'damaged');
});

test('the file limit counts bytes of UTF-8 and deep JSON leaves the design usable', () => {
  const good = file(courier);
  const padded = good + ' '.repeat(LIMIT - Buffer.byteLength(good));
  assert.equal(Buffer.byteLength(padded), LIMIT);
  assert.deepEqual(readMade(padded, readSource), { design: courier, source: null });
  assert.deepEqual(readMade(padded + ' ', readSource), { problem: 'damaged' });
  const withText = file(courier, { outside: '' });
  const room = LIMIT - Buffer.byteLength(withText);
  const wide = file(courier, { outside: '日'.repeat(Math.floor(room / 3)) + 'x'.repeat(room % 3) });
  assert.equal(Buffer.byteLength(wide), LIMIT);
  assert.ok(wide.length < LIMIT);
  assert.deepEqual(readMade(wide, readSource), { design: courier, source: null, locked: true });
  assert.deepEqual(readMade(wide.replace('日', '日x'), readSource), { problem: 'damaged' });
  const deep = '['.repeat(30000) + '0' + ']'.repeat(30000);
  const withSource = good.slice(0, -1) + `,"source":${deep}}`;
  assert.deepEqual(readMade(withSource, readSource), { design: courier, source: null, locked: true });
  const withBody = good.replace('"gap":0.01', `"gap":${deep}`);
  assert.deepEqual(readMade(withBody, readSource), { problem: 'refused' });
});

test('reading a good file and dense files at the limit takes under 50 ms each', async t => {
  const good = writeMade(await courierFile());
  const prefix = file(courier).slice(0, -1) + ',"source":{"outside":[';
  const entry = '{"a":0},';
  const dense = prefix + entry.repeat(Math.floor((LIMIT - Buffer.byteLength(prefix) - 4) / entry.length)) + '0]}}';
  const padded = dense + ' '.repeat(LIMIT - Buffer.byteLength(dense));
  assert.ok(readMade(padded, readSource).locked, 'it is read, not refused for its length');
  const lateError = padded.slice(0, -1) + 'x';
  for (const [label, text] of [['normal', good], ['many objects', padded], ['error after many objects', lateError]]) {
    readMade(text, readSource);
    const times = Array.from({ length: 5 }, () => {
      const start = performance.now();
      readMade(text, readSource);
      return performance.now() - start;
    }).sort((a, b) => a - b);
    const median = times[2];
    t.diagnostic(`${label}: ${median.toFixed(2)} ms median`);
    assert.ok(median < 50, `${label} took ${median.toFixed(2)} ms`);
  }
});

function assertDay({ seen }) {
  for (const pose of ['stands front 1', 'stands side 1', 'stands side -1', 'walks side 1', 'walks side -1', 'asleep']) {
    assert.ok(seen.has(pose), `did not see ${pose} (saw ${[...seen].join(', ')})`);
  }
}

for (const [skin, { name }] of Object.entries(TEST_SKINS)) {
  test(`the engine draws the same day before and after saving ${skin}`, async () => {
    const design = { ...fromPixels(skin, 'auto'), name };
    const saved = roundTrip(design);
    const before = await play(applyPlan(design));
    const after = await play(applyPlan(saved));
    assertDay(after);
    assert.equal(after.picture, before.picture, 'the painted frames changed');
  });
}

test('accepted changes still stand, turn, walk and sleep in the engine', async t => {
  const random = randomFrom(70346);
  const pick = list => list[Math.floor(list.length * random())];
  let played = 0;
  for (let i = 0; played < playCount && i < playCount * 3; i++) {
    const { picture, eyes, arms } = randomSkin(812 + i);
    const design = wrap(build(readSkin(normalize(picture), { eyes, arms })).design, `Changed ${i + 1}`);
    const { art, palette } = design.body;
    const color = pick(Object.keys(palette));
    if (i % 2 === 0) {
      palette[color] = '#' + Math.floor(random() * 0x1000000).toString(16).toUpperCase().padStart(6, '0');
    } else {
      const row = Math.floor(random() * art.length), col = Math.floor(random() * art[row].length);
      art[row] = art[row].slice(0, col) + color + art[row].slice(col + 1);
    }
    const result = checked(design);
    if (result === null) continue;
    referencesExist(result);
    const saved = readMade(file(result), readSource);
    assert.deepEqual(saved.design, result);
    const planned = applyPlan(saved.design);
    assert.deepEqual(planned.moves, PLANS.player.adds.moves);
    assert.equal(checkPlayer(planned), null);
    assertDay(await play(planned));
    played++;
  }
  assert.equal(played, playCount, 'too few edits made it through the check to play');
  t.diagnostic(`${played} designs played`);
});
