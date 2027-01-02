// Public contract only. Run with node --test tools/design-check-outside.test.mjs.
// SWEEP=3000 runs seeds 0 through 2999. SWEEP=seed:42 runs just seed 42.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { cleanDesign, DesignError, LIMITS, NAMES, COLOR_LETTERS, KEPT_LETTERS, MOVE_LETTERS, NEEDS } from '../engine/design-check.js';
import { MADE_MOVES } from '../engine/made-moves.js';

const failures = new Set(['damaged', 'plan', 'drawing', 'color', 'big']);
function designError(error) {
  assert.ok(error instanceof DesignError && failures.has(error.code), String(error));
  return true;
}

const repo = new URL('../companions/', import.meta.url);
const read = id => JSON.parse(readFileSync(new URL(id + '/design.json', repo), 'utf8'));
const ids = () => readdirSync(repo, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && entry.name !== 'node_modules')
  .map(entry => entry.name).filter(id => readdirSync(new URL(id + '/', repo)).includes('design.json'));

const made = { made: true };
const art = (w, h = w, ch = 'A') => Array(h).fill(ch.repeat(w));
const head = { cols: [2, 5], top: 0 };
const eyes = { style: 'pupil', at: [[2, 2], [5, 2]], w: 2, h: 2, iris: '#102030' };
const neck = { head: [[1, 6, 3]], pivot: [3.5, 3], turn: 20, drop: 1 };
const tail = { at: [1, 5], art: ['A', 'B'], angle: 35, tip: { art: ['B'], angle: -15 } };
const hanging = { parts: [{ at: [3, 5], art: ['B', 'B'] }], turn: 8, every: 2400 };
const item = { art: ['AB', 'BA'], grip: [0, 1], reads: [0, 0, 2, 1], front: true };
const aura = { colors: ['#c08040'], every: 200, life: 600, area: [0, 0, 1, 1], size: [0.6, 1], rise: 3, drift: 1, fade: 0.8, awake: true };
// The smallest drawing there may be: four squares have to be visible.
const minimal = () => ({ name: 'Outside', body: { kind: 'art', art: ['AA', 'AA'], palette: { A: '#345678' } } });

function specimen() {
  const view = art(8, 8);
  view[0] = 'ABAAAAAA';
  view[7] = '........';
  const base = {
    name: 'Outside', about: 'A drawing with several views.', outfits: ['head', 'body'], bed: true,
    does: { lean: false }, items: { flag: item },
    moves: { walk: 'waddle', hop: 'bounce', travel: ['bounce'], attack: 'stomp', sleep: 'liedown', idle: ['peekaboo'], no: ['jetpack'], goo: ['B', 'main'], pace: 1, danceTempo: 1 },
    fight: { hits: [3, 5], tempo: 1 },
    body: {
      kind: 'art', art: view, palette: { A: '#345678', B: '#c08040' }, main: 'A',
      eyes: { ...eyes, lenses: [[2, 2], [5, 2]], closed: { B: 'A' }, wide: 'wave', gaze: { left: { A: 'B' } } },
      arms: { style: 'block', row: 3, width: 1, length: 2, at: 1, sleeve: 1, swing: 1, rest: 'side',
        wrist: 0, wristL: 0, wristSide: 0, grip: 'flag', gripL: 'flag', upright: true, art: ['A', 'B'],
        artR: ['A', 'A'], sideArt: ['B', 'A'], color: '#123456', hand: '#654321' },
      legs: { style: 'block', cols: [2, 5], width: 1, length: 2, footRows: 1, give: 0,
        art: ['A', 'B'], sideArt: ['A', 'A'], color: '#fedcba', foot: '#abcdef',
        splay: { hip: 5, reach: [-3, 3] } },
      head, neck, hanging, fit: 'careful', hat: { letters: ['B'], head },
      hands: { at: [4, 4], letter: 'B', hour: 2, minute: 3 },
      clothesRow: 4, dress: ['A'], overHat: ['A'],
      keep: ['B'], paint: ['A', 'arms'], tones: { A: 0.2 }, gap: 0.04, opacity: { B: 0.8 }, bob: [1, 2200],
      blink: { letter: 'B', off: 'A', period: 900 }, flicker: { frames: [{}, { B: 'A' }], every: 150 },
      behind: [[0, 0, ['B']]], aura: [aura],
      variants: { wave: { art: art(8, 8, 'B'), eyes: [[2, 2]], head, neck, behind: [[1, 0, ['B']]], legs: [2, 5], arms: false },
        rest: { art: view } },
      cycle: { variants: ['', 'wave'], every: 160, under: ['rest'] },
      sized: { '9x7': { art: art(9, 7), eyes: [[1, 1], [6, 1]] } },
      side: {
        art: view, eyes: [[4, 2]], eye: { w: 1, h: 2, look: 'in', white: '#fefefe' }, legs: [2, 5],
        armCol: 2, armRow: 3, clothesRow: 4, back: { col: 1, rows: [2, 5] }, head, tail, neck,
        hat: { head }, splay: { hip: 5, reach: [-3, 3] }, behind: [[0, 2, ['B']]], hanging: { parts: hanging.parts },
        sized: { '9x7': { art: art(9, 7), eyes: [[4, 1]] } },
        variants: { wave: { art: art(8, 8, 'B'), eyes: [[4, 2]], tail: { art: ['B'], tip: { art: ['A'] } } } },
        left: { art: art(8, 8, 'B'), arm: ['B', 'B'], leg: ['A', 'B'], behind: [[0, 0, ['A']]],
          hanging: { parts: [] }, sized: { '9x7': { art: art(9, 7, 'B'), eyes: [[3, 1]] } },
          variants: { wave: { art: view, eyes: [[3, 2]], tail: false } } },
      },
    },
    skins: { amber: { label: 'Amber', colors: { A: '#996600', C: '#ffaa0055' }, eye: '#123abc',
      eyes: { white: '#ffefaf' }, fx: 'charged', wear: { head: 'fedora', glasses: true }, opacity: { B: 0.9 },
      extra: { front: [[0, 1, ['C']]], side: [[0, 1, ['C']]] },
      body: { art: art(8, 8, 'C'), cycle: null, eyes: { iris: '#101010' }, side: { eye: { h: 3 } } }, items: { flag: item } } },
  };
  return JSON.parse(JSON.stringify(base));
}

const get = (obj, path) => path.split('.').reduce((value, key) => value?.[key], obj);
function put(obj, path, value) {
  const keys = path.split('.'), last = keys.pop();
  for (const [i, key] of keys.entries()) obj = obj[key] ??= /^\d+$/.test(keys[i + 1] ?? last) ? [] : {};
  obj[last] = value;
}

function allCases(cases, check) {
  const errors = [];
  for (const [name, value] of cases) {
    try { check(name, value); } catch (error) { errors.push(name + ' — ' + error.message.split('\n')[0]); }
  }
  assert.equal(errors.length, 0, errors.join('\n'));
}

// Places, sizes and times consumed by the engine, grouped by the operation that uses them.
// A tuple uses a whole-value check below if its order or its other coordinates matter.
const ranges = {
  // rig: eye sizes, shoulder and leg dimensions (including rotated limb buffers).
  'body.eyes.w': [1, 2, 6], 'body.eyes.h': [1, 3, 6], 'body.side.eye.w': [1, 2, 6], 'body.side.eye.h': [1, 3, 6],
  'body.arms.width': [1, 2, 6], 'body.arms.length': [1, 3, 16], 'body.legs.width': [1, 2, 8],
  'body.legs.length': [0, 3, 16], 'body.legs.footRows': [1, 2, 4], 'body.legs.give': [0, 0, 1],
  'body.arms.at': [-8, 2, 8], 'body.arms.sleeve': [0, 3, 16], 'body.arms.swing': [0, 1.2, 4],
  'body.arms.rest': [-3.2, 1, 3.2], 'body.arms.wrist': [-3.2, 0.5, 3.2], 'body.arms.wristL': [-3.2, 0.5, 3.2],
  'body.arms.wristSide': [-3.2, 0.5, 3.2],
  // rig/outfits: hat rows, anchoring clothes, wings, head joints and clock hands.
  'body.arms.row': [0, 3, 7], 'body.clothesRow': [0, 3, 7], 'body.side.armRow': [0, 3, 7],
  'body.side.armCol': [0, 3, 7], 'body.side.clothesRow': [0, 3, 7], 'body.head.top': [0, 3, 7], 'body.hat.head.top': [0, 3, 7],
  'body.side.back.col': [0, 3, 7], 'body.neck.drop': [0, 2, 16], 'body.neck.turn': [-90, 25, 90],
  'body.side.tail.angle': [-180, 45, 180], 'body.side.tail.tip.angle': [-180, 45, 180],
  'body.hands.hour': [1, 4, 24], 'body.hands.minute': [1, 4, 24], 'body.legs.splay.hip': [0, 3, 7],
  // rig/companion/skins: time sampling, reach cache, hover, particles and color ramps.
  'body.bob.0': [0, 1, 4], 'body.bob.1': [500, 2200, 10000],
  'body.cycle.every': [40, 160, 5000], 'body.flicker.every': [60, 150, 2000], 'body.blink.period': [200, 900, 10000],
  'body.aura.0.every': [100, 200, null], 'body.aura.0.life': [null, 600, 3000],
  'body.aura.0.rise': [-12, 3, 12], 'body.aura.0.drift': [-8, 1, 8], 'body.aura.0.fade': [0, 0.8, 1],
  'body.gap': [0, 0.04, 0.2], 'body.opacity.B': [0.1, 0.8, 1], 'body.tones.A': [-0.6, 0.2, 0.6],
  'skins.amber.opacity.B': [0.1, 0.8, 1],
  // catalog/travel/fights: movement and hit counts.
  'moves.pace': [0.25, 1, 3], 'moves.danceTempo': [0.25, 1, 2], 'fight.tempo': [0.5, 1, 1.5],
};
// In-bounds examples for the 8x8 fixture. These coordinates can also sit outside its art.
const artworkPositions = new Set([
  'body.arms.row', 'body.clothesRow', 'body.side.armRow', 'body.side.armCol', 'body.side.clothesRow',
  'body.head.top', 'body.hat.head.top', 'body.side.back.col', 'body.legs.splay.hip',
]);

function requireNoAliases(input, output) {
  const source = new Set();
  const visit = (value, check) => {
    if (!value || typeof value !== 'object') return;
    if (check) assert.ok(!source.has(value), 'output aliases an input object');
    else if (source.has(value)) return;
    else source.add(value);
    for (const entry of Object.values(value)) visit(entry, check);
  };
  visit(input, false);
  visit(output, true);
}

function serializable(design) {
  assert.deepEqual(JSON.parse(JSON.stringify(design)), design);
}

function stable(design) {
  serializable(design);
  const next = cleanDesign(design, made);
  assert.deepEqual(next.design, design, 'second clean changed the design');
  assert.deepEqual(next.notes, [], 'second clean still produced notes');
}

const checks = {
  'bundled designs round-trip unchanged'() {
    const names = ids();
    assert.ok(names.length > 100);
    allCases(names.map(id => [id, read(id)]), (id, design) => {
      const result = cleanDesign(design, { made: false });
      assert.deepEqual(result.design, design, id);
      assert.deepEqual(result.notes, [], id);
      requireNoAliases(design, result.design);
    });
    console.log(names.length + ' bundled designs');
  },

  'required input and drawing error codes'() {
    const cases = [
      ['damaged', null], ['damaged', []], ['plan', { ...minimal(), plan: 'player' }],
      ['drawing', { body: { ...minimal().body, art: ['.'] } }],
      ['drawing', { body: { ...minimal().body, art: ['A', 'AA'] } }],
      ['color', { body: { ...minimal().body, art: ['B'] } }],
    ];
    allCases(cases, (code, input) => assert.throws(
      () => cleanDesign(input, made), { name: 'DesignError', code }));
    for (const bad of [{}, { body: { ...minimal().body, art: [] } }, { body: { ...minimal().body, art: 'AAAA' } }]) {
      assert.throws(() => cleanDesign(bad, made), designError);
    }
  },

  'rig and timing bounds on bad numbers and types'() {
    allCases(Object.entries(ranges), (path, [lo, ordinary, hi]) => {
      const inputs = [String(ordinary), NaN, JSON.parse('1e999'), Math.sign(ordinary || 1) * Number.MAX_SAFE_INTEGER];
      if (!artworkPositions.has(path)) {
        if (lo !== null) inputs.push(lo - 1);
        if (hi !== null) inputs.push(hi + 1);
      }
      for (const value of inputs) {
        const input = specimen();
        put(input, path, value);
        const result = cleanDesign(input, made);
        assert.ok(!Object.is(get(result.design, path), value), 'retained ' + value);
        serializable(result.design);
        if (typeof value === 'number' && !Number.isFinite(value)) drawProbe(result.design);
      }
    });
  },

  'nested places and drawing references get the same validation'() {
    const paths = [
      'body.eyes.at.0.0', 'body.eyes.lenses.0.1', 'body.legs.cols.0', 'body.legs.splay.reach.0',
      'body.hands.at.0', 'body.head.cols.0', 'body.hat.head.cols.0',
      'body.neck.head.0.2', 'body.neck.pivot.1', 'body.behind.0.1', 'body.hanging.parts.0.at.0',
      'body.variants.wave.head.top', 'body.variants.wave.neck.drop', 'body.variants.wave.eyes.0.0', 'body.variants.wave.legs.0',
      'body.side.legs.0', 'body.side.splay.reach.0', 'body.side.eyes.0.0', 'body.side.back.rows.1', 'body.side.tail.at.0',
      'body.side.variants.wave.tail.tip.angle', 'body.side.left.behind.0.0', 'body.side.left.variants.wave.eyes.0.0',
      'body.sized.9x7.eyes.0.0', 'body.side.sized.9x7.eyes.0.0', 'body.side.left.sized.9x7.eyes.0.0',
      'items.flag.grip.1', 'items.flag.reads.2', 'skins.amber.items.flag.reads.0',
      'skins.amber.extra.front.0.0', 'skins.amber.extra.side.0.1', 'skins.amber.body.side.eye.h',
      'skins.amber.body.eyes.w', 'skins.amber.body.arms.length', 'skins.amber.body.legs.length',
      'skins.amber.body.side.left.sized.9x7.eyes.0.0', 'skins.amber.body.variants.wave.neck.drop',
      'body.aura.0.area.0', 'body.aura.0.size.0', 'body.hanging.every', 'body.hanging.turn',
    ];
    allCases(paths.map(path => [path, JSON.parse('1e999')]), (path, value) => {
      const input = specimen();
      put(input, path, value);
      const { design } = cleanDesign(input, made);
      serializable(design);
      drawProbe(design);
    });

    for (const path of ['body.cycle.variants.1', 'body.flicker.frames.1', 'items.flag.art.0',
      'body.side.left.art.0', 'body.side.left.sized.9x7.art.0', 'body.side.variants.wave.tail.art.0']) {
      const input = specimen();
      put(input, path, null);
      const { design } = cleanDesign(input, made);
      assert.notEqual(get(design, path), null, path);
    }
    const input = specimen();
    input.skins.amber.body.cycle = null;
    const { design } = cleanDesign(input, made);
    assert.equal(design.skins.amber.body.cycle, null);
  },

  'independent entries and length limits'() {
    const input = specimen();
    input.body.variants.empty = { art: ['.'] };
    input.body.variants.broken = null;
    input.body.behind.push([0, 0, ['.']], null);
    input.body.aura.push({ colors: [] });
    input.body.hanging.parts.push({ at: [0, 7], art: ['AA', 'AA'] });
    input.moves.idle.unshift('waddle', 'unlisted');
    input.items.blank = { art: ['.'] };
    const { design } = cleanDesign(input, made);
    allCases([
      ['body.variants', ['rest', 'wave']], ['body.behind', [input.body.behind[0]]],
      ['body.aura.length', 1], ['body.hanging.parts.length', 1], ['moves.idle', ['peekaboo']], ['items.blank', undefined],
    ], (path, expected) => {
      const actual = get(design, path);
      assert.deepEqual(path === 'body.variants' ? Object.keys(actual).sort() : actual, expected,
        path === 'body.behind' ? 'kept a behind drawing containing only "."' : 'wrong entries did not drop independently');
    });
  },

  'an over-limit list is discarded whole'() {
    const excessive = specimen();
    excessive.body.aura = Array(5).fill(aura);
    excessive.body.behind = Array(5).fill([0, 0, ['A']]);
    excessive.moves.idle = Array(13).fill('peekaboo');
    excessive.body.variants = Object.fromEntries(Array.from({ length: LIMITS.looks + 1 }, (_, i) => ['v' + i, { art: ['B'] }]));
    const oversized = cleanDesign(excessive, made).design;
    for (const key of ['aura', 'behind', 'variants']) assert.equal(oversized.body[key], undefined, key);
    assert.equal(oversized.moves.idle, undefined);
  },

  'cycle references are repaired after their looks are pruned'() {
    const input = minimal();
    input.body.art = art(4);
    input.body.variants = { blink: { art: ['.'] } };
    input.body.cycle = { variants: ['blink'], every: 160 };
    const { design } = cleanDesign(input, made);
    assert.ok(!design.body.variants?.blink);
    assert.equal(design.body.cycle, undefined, 'cycle still refers to its discarded look');

    input.body.variants = Object.fromEntries(Array.from({ length: LIMITS.looks + 1 }, (_, i) => ['v' + i, { art: art(4) }]));
    input.body.cycle.variants = ['', 'v0'];
    const checked = cleanDesign(input, made).design;
    assert.ok(!checked.body.cycle?.variants.includes('v0'), 'cycle still refers to a look from the discarded map');
  },

  'plain output, input identity, and notes'() {
    const input = specimen();
    input.body.variants.alias = input.body.variants.wave;
    input.skins.amber.items.flag = input.items.flag;
    input.skins.amber.body.behind = input.body.behind;
    const marker = 'quiet private note';
    for (let i = 0; i < 10_000; i++) input[marker + i] = marker;
    const before = structuredClone(input);
    const freeze = value => {
      if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        Object.freeze(value);
        Object.values(value).forEach(freeze);
      }
    };
    freeze(input);
    const { design, notes } = cleanDesign(input, made);
    assert.deepEqual(input, before);
    requireNoAliases(input, design);
    assert.ok(notes.length > 0 && notes.length <= LIMITS.notes + 1);
    assert.ok(!JSON.stringify(notes).includes(marker));
    assert.equal(notes.at(-1).code, 'more');
    for (const note of notes) {
      assert.ok(['wrong', 'unknown', 'dropped', 'limit', 'more'].includes(note.code));
      assert.ok(Object.keys(note).every(key => key === 'code' || key === 'path'));
    }
    stable(design);
  },

  'only own JSON data enters the result'() {
    const input = minimal();
    const marker = 'inherited value';
    input[Symbol('private')] = 7;
    Object.setPrototypeOf(input.body, { neck: { ...neck } });
    for (const object of [input, input.body, input.body.palette]) {
      Object.defineProperty(object, '__proto__', { enumerable: true, value: { marker } });
      object.constructor = marker;
      object.toString = marker;
    }
    try {
      const { design, notes } = cleanDesign(input, made);
      assert.equal(design.about, undefined);
      assert.equal(design.body.neck, undefined);
      for (const value of [design, design.body, design.body.palette]) {
        assert.equal(Object.getOwnPropertySymbols(value).length, 0);
        for (const key of ['__proto__', 'constructor', 'toString']) assert.ok(!Object.hasOwn(value, key));
      }
      assert.ok(!JSON.stringify(notes).includes(marker));
      stable(design);
    } catch (error) { designError(error); }
  },

  'deep unknown data, sparse arrays, numeric text, and signed zero'() {
    const input = specimen();
    let deep = {};
    for (let i = 0; i < 12_000; i++) deep = { child: deep };
    input.unused = deep;
    input.body.flicker.frames = [, { A: 'B' }];
    input.body.eyes.at = [, [2, 2]];
    input.body.bob = [0, '2200'];
    input.body.tones.A = -0;
    input.name = '123';
    input.skins.amber.label = '42';
    const { design } = cleanDesign(input, made);
    assert.equal(design.unused, undefined);
    assert.equal(design.body.bob, undefined);
    assert.equal(design.name, '123');
    assert.equal(design.skins.amber.label, '42');
    stable(design);
  },

  'file names, object keys, and colors are validated before use'() {
    const input = specimen();
    input.id = 'bit';
    input.group = 'Garden';
    input.body.kind = 'block';
    input.shapes = { normal: [8, 8, 1] };
    input.clothes = { unknown: 'Unknown' };
    input.blocks = { unknown: 'Unknown' };
    input.moves.weapon = 'constructor';
    input.outfits = ['head', 'missing'];
    input.fight.hits = [1, 10];
    input.fight.ultra = 'unlisted';
    input.fight.fall = 'unlisted';
    input.body.arms.rest = 'constructor';
    input.body.arms.grip = 'toString';
    input.body.eyes.iris = 'red';
    input.body.eyes.color = 1;
    input.skins.amber.eye = '#11223344';
    input.skins.amber.wear.head = 'constructor';
    for (const map of [input.skins, input.items, input.body.variants, input.body.sized, input.does]) {
      Object.assign(map, { constructor: null, toString: null });
      Object.defineProperty(map, '__proto__', { enumerable: true, value: null });
    }
    const { design } = cleanDesign(input, made);
    assert.equal(design.body.kind, 'art');
    for (const k of ['id', 'group', 'shapes', 'clothes', 'blocks']) assert.equal(design[k], undefined, k);
    assert.ok(!design.outfits?.includes('missing'));
    allCases(['fight.ultra', 'fight.fall', 'fight.hits', 'moves.weapon', 'body.arms.rest', 'body.arms.grip',
      'body.eyes.iris', 'body.eyes.color', 'skins.amber.eye', 'skins.amber.wear.head'].map(k => [k, undefined]),
    (path, expected) => assert.equal(get(design, path), expected));
    for (const map of [design.skins, design.items, design.body.variants, design.body.sized, design.does]) {
      for (const key of ['__proto__', 'constructor', 'toString']) assert.ok(!map || !Object.hasOwn(map, key), key);
    }
    checkMoveNames(design);
  },

  'permitted numeric boundaries survive'() {
    allCases(Object.entries(ranges), (path, values) => {
      for (const value of new Set(values.filter(x => x !== null))) {
        const input = specimen();
        if (path === 'body.arms.width') for (const key of ['art', 'artR', 'sideArt']) delete input.body.arms[key];
        if (path === 'body.legs.width') for (const key of ['art', 'sideArt']) delete input.body.legs[key];
        if (path === 'body.opacity.B') delete input.body.eyes.gaze;   // (its whole body turns into B as it looks aside)
        put(input, path, value);
        assert.equal(get(cleanDesign(input, made).design, path), value, String(value));
      }
    });
  },

  'permitted parts survive together'() {
    const input = specimen();
    const { design } = cleanDesign(input, made);
    const leaves = pathsOf(input).filter(path => {
      const value = get(input, path);
      return !value || typeof value !== 'object' || Object.keys(value).length === 0;
    });
    allCases(leaves.map(path => [path, get(input, path)]), (path, expected) => {
      assert.deepEqual(get(design, path), expected);
    });
    stable(design);
  },

  'minimum, usual, and largest art and text survive'() {
    for (const length of [1, 8, 24, 25]) {
      const input = { ...minimal(), name: 'a'.repeat(length), skins: { custom: { label: 'b'.repeat(length) } } };
      input.body.art = art(4);
      const { design } = cleanDesign(input, made);
      assert.equal(design.name, 'a'.repeat(Math.min(24, length)));
      assert.equal(design.skins.custom.label, 'b'.repeat(Math.min(24, length)));
    }
    for (const length of [1, 150, 1200, 1201]) {
      const input = { ...minimal(), about: 'a'.repeat(length) };
      input.body.art = art(4);
      assert.equal(cleanDesign(input, made).design.about, 'a'.repeat(Math.min(1200, length)));
    }
    assert.throws(() => cleanDesign({ ...minimal(), body: { ...minimal().body, art: art(1) } }, made), { name: 'DesignError', code: 'drawing' });
    allCases([2, 16, 48].map(n => [String(n), n]), (_name, size) => {
      const plain = minimal();
      plain.body.art = art(size);
      assert.deepEqual(cleanDesign(plain, made).design.body.art, plain.body.art);
    });
  },

  'move defaults, needed anatomy, and skin restrictions'() {
    const input = minimal();
    input.body.art = art(8);
    input.body.arms = { style: 'block', row: 1, width: 1, length: 1, color: '#123456', hand: '#654321' };
    input.moves = { attack: 'swing' };
    input.skins = { amber: { label: 'Amber', body: { arms: { style: 'none' } } } };
    input.skins.hidden = { colors: { A: '#123456' } };
    input.skins.red = { label: 'Red', body: { palette: { A: '#ffffff' }, main: 'A', bob: [1, 2000], faces: 'right' } };
    const { design } = cleanDesign(input, made);
    const base = { name: input.name, body: input.body, moves: input.moves };
    const baseResult = cleanDesign(base, made).design;
    allCases([
      ['block arms allow swing', baseResult.moves.attack === 'swing'],
      ['the arm-less skin goes before swing', design.moves.attack === 'swing' && design.skins?.amber === undefined],
      ['an unlabeled custom skin is dropped', design.skins?.hidden === undefined],
      ...['palette', 'main', 'bob', 'faces'].map(key => ['skin cannot override ' + key, design.skins?.red?.body?.[key] === undefined]),
    ], (_name, passes) => assert.ok(passes, 'move or skin rule differed'));
    for (const style of ['block', 'none']) {
      const floating = minimal();
      floating.body.art = art(8);
      floating.body.legs = { style, cols: [0], length: 3, color: '#123456' };
      floating.moves = { walk: 'unlisted', sleep: 'unlisted', idle: ['unlisted'], travel: ['unlisted'] };
      const result = cleanDesign(floating, made).design;
      if (style === 'none') {
        assert.equal(result.moves.walk, 'none');
        assert.ok(result.moves.travel.length > 0);
      } else assert.equal(result.moves.walk, 'walk');
      assert.equal(result.moves.idle, undefined);   // (it can do without an idle move, so none takes its place)
      checkMoveNames(result);
    }
  },

  'exported names agree with the engine'() {
    assert.deepEqual(new Set(NAMES.shared), new Set(Object.keys(engine.SKINS)));
    assert.deepEqual(new Set(NAMES.items), new Set(Object.keys(engine.ITEMS)));
    assert.deepEqual(new Set(NAMES.hats), new Set(Object.keys(engine.OUTFITS.head)));
    assert.deepEqual(new Set(NAMES.actions), new Set([...engine.ACTIONS, ...engine.ALWAYS].map(row => row.id)));
    for (const [name, table] of Object.entries({ COLOR_LETTERS, KEPT_LETTERS, MOVE_LETTERS, NEEDS })) {
      assert.ok(table && ['string', 'object'].includes(typeof table), name);
    }
  },
};

function checkMoveNames(design) {
  for (const [slot, value] of Object.entries(design.moves ?? {})) {
    if (!['walk', 'hop', 'sleep', 'attack', 'pointer', 'travel', 'idle'].includes(slot)) continue;
    for (const name of Array.isArray(value) ? value : [value]) {
      assert.ok(Object.hasOwn(MADE_MOVES, name) && MADE_MOVES[name].as.includes(slot), 'unapproved ' + slot + ' move');
    }
  }
  assert.ok(design.fight?.ultra === undefined && design.fight?.fall === undefined);
  for (const name of engine.abilityNames(design)) assert.ok(Object.hasOwn(MADE_MOVES, name));
}

// The canvas never allocates a raster. Validate dimensions at the setter, and drawing arguments
// at the call site so clipping and the runtime's failure recovery cannot hide bad geometry.
let largestCanvas = 0;
let canvasFault;
function geometry(ok, message) {
  if (!ok) {
    canvasFault ??= new Error(message);
    throw canvasFault;
  }
}
function finite(args) {
  for (const n of args) geometry(Number.isFinite(n), 'nonfinite canvas argument: ' + n);
}
class CheckedCanvas {
  widthValue = 300;
  heightValue = 150;
  style = {};
  stack = 0;
  fills = 0;
  ctx = {
    save: () => { this.stack++; },
    restore: () => { geometry(this.stack > 0, 'canvas restore without save'); this.stack--; },
    fillRect: (...args) => { finite(args); this.fills++; },
    drawImage: (canvas, ...args) => {
      geometry(canvas.width > 0 && canvas.height > 0, 'drawImage received an empty canvas');
      finite(args);
      this.fills++;
    },
    createLinearGradient: (...args) => { finite(args); return { addColorStop: finiteStop }; },
    createRadialGradient: (...args) => { finite(args); return { addColorStop: finiteStop }; },
  };
  constructor() {
    for (const key of ['translate', 'rotate', 'scale', 'setTransform', 'clearRect', 'rect', 'moveTo', 'lineTo',
      'quadraticCurveTo', 'bezierCurveTo', 'arc', 'ellipse', 'strokeRect']) this.ctx[key] = (...args) => finite(args);
    for (const key of ['beginPath', 'closePath', 'clip', 'fill', 'stroke']) this.ctx[key] = () => {};
  }
  set width(n) { this.widthValue = this.dimension(n); }
  set height(n) { this.heightValue = this.dimension(n); }
  get width() { return this.widthValue; }
  get height() { return this.heightValue; }
  getContext() { return this.ctx; }
  dimension(n) {
    geometry(Number.isInteger(n) && n >= 0 && n <= 4096, 'canvas side outside 0–4096: ' + n);
    largestCanvas = Math.max(largestCanvas, n);
    this.stack = 0;
    return n;
  }
}
const finiteStop = n => finite([n]);

async function loadEngine() {
  globalThis.document = { createElement: () => new CheckedCanvas() };
  globalThis.window = { devicePixelRatio: 2 };
  const names = ['core', 'companion', 'rig', 'skins', 'props', 'outfits', 'catalog', 'abilities', 'travel', 'acts', 'pestkinds'];
  const modules = await Promise.all(names.map(name => import('../engine/' + name + '.js')));
  return Object.assign({}, ...modules, await import('../runtime/index.js'));
}

function checkBox(box) {
  assert.ok(box);
  finite([box.l, box.r, box.t, box.b]);
  assert.ok(box.r >= box.l && box.b >= box.t);
  assert.ok(box.r - box.l <= 4096 && box.b - box.t <= 4096, 'drawing bounds exceed 4096');
}

function checkRig(me) {
  if (canvasFault) throw canvasFault;
  checkBox(me.bbox);
  for (const [x, y, color] of me.rig.px) {
    finite([x, y]);
    assert.equal(typeof color, 'string');
  }
  for (const point of Object.values(me.rig.hand)) finite(point);
}

function drawProbe(design) {
  const canvas = new CheckedCanvas();
  engine.env.ctx = canvas.ctx;
  canvasFault = undefined;
  const me = engine.makeCompanion(design, 5);
  me.outfit = { head: 'tophat', body: 'cape' };
  for (const skin of ['original', ...Object.keys(design.skins ?? {})]) {
    me.look = engine.lookFor(design, skin);
    for (const [view, face] of [['front', 1], ['side', 1], ['side', -1]]) {
      engine.setShape(me, view === 'side' ? 'sideSquash' : 'squash', view, face);
      engine.snapShape(me);
      Object.assign(me.pose, { variant: 'wave', eyes: 'left', glasses: true, nod: 0.6,
        tail: 0.3, pack: view === 'side' ? 'jetNew' : null });
      me.rot = 0.2;
      engine.drawCompanion(me, 1234);
      checkRig(me);
    }
  }
  assert.ok(canvas.fills > 0);
}

async function live(design, run) {
  checkMoveNames(design);
  canvasFault = undefined;
  const canvas = new CheckedCanvas();
  let time = 1000, sequence = 0, callbacks = new Map(), regions = [];
  const errors = [], failures = [], originalError = console.error, id = 'outside-test';
  const originalRandom = Math.random;
  Math.random = randomFor(8192);
  console.error = error => errors.push(error);
  let runtime;
  try {
    runtime = await engine.createRuntime({
      canvas, designs: { [id]: { ...design, id } },
      world: { snapshot: () => ({ viewport: { width: 1200, height: 800, dpr: 2 }, surfaces: [], occluders: [] }) },
      clock: { now: () => time, requestFrame: cb => { callbacks.set(++sequence, cb); return sequence; }, cancelFrame: n => callbacks.delete(n) },
      options: { alive: false, companions: [id], gatherings: 'never', size: 5, language: 'en' },
    });
    runtime.on('hitRegions', next => { regions = next; });
    runtime.on('change', event => { if (event.type === 'failed') failures.push(event); });
    runtime.start();
    const me = runtime.inspect.all[id];
    assert.ok(me && runtime.inspect.cast.includes(me), 'the checked design never reached the runtime');
    const step = async (ms = 33) => {
      time += ms;
      const batch = callbacks;
      callbacks = new Map();
      for (const callback of batch.values()) callback(time);
      await setImmediate();
      if (canvasFault) throw canvasFault;
      if (errors.length) throw errors[0];
      assert.deepEqual(failures, []);
      assert.ok(runtime.inspect.cast.includes(me), 'the runtime removed the checked design');
      assert.equal(canvas.stack, 0);
      assert.equal(regions.length, 1, 'there must be one hit region');
      const [{ x, y, width, height, parts }] = regions;
      finite([x, y, width, height]);
      assert.ok(width > 0 && width < 1200 && height > 0 && height < 800, 'outsize hit region');
      assert.ok(x > -1200 && x < 2400 && y > -800 && y < 1600, 'hit region is far off the viewport');
      assert.ok(parts.length > 0 && parts.length <= 24, 'a hit region has 1 to 24 parts');
      for (const part of parts) finite([part.x, part.y, part.width, part.height]);
      checkRig(me);
    };
    await step();
    await run({ runtime, me, id, step });
  } finally {
    try { await runtime?.destroy(); } finally { console.error = originalError; Math.random = originalRandom; }
  }
}

function views(body, view, face) {
  const viewBody = view === 'side' ? body.side : body;
  return new Set([null, ...Object.keys(body.variants ?? {}), ...Object.keys(viewBody?.variants ?? {}),
    ...Object.keys(face < 0 && view === 'side' ? viewBody?.left?.variants ?? {} : {})]);
}

checks['checked design in the runtime: skins, views, sizes, outfits and moves'] = async () => {
  const input = specimen();
  // Three independent optional mistakes. The remainder still has all of its engine entry points.
  input.body.head.top = 'extra';
  input.body.variants.wave.behind.push(null);
  input.moves.idle.unshift('unlisted');
  const { design } = cleanDesign(input, made);
  await live(design, async ({ runtime, me, id, step }) => {
    for (let frame = 0; frame < 60 && !me.idle; frame++) await step();
    assert.ok(me.idle);
    runtime.setCompanion(id, { outfit: { head: 'tophat', body: 'cape' } });
    assert.equal(me.outfit.head, 'tophat');
    for (const skin of engine.skinsFor(me.design)) {
      runtime.setCompanion(id, { skin });
      assert.equal(me.look.key, skin);
      const body = (me.look.design ?? me.design).body;
      finite([engine.reachOf(me), engine.heightOf(me)]);
      for (const [view, face] of [['front', 1], ['front', -1], ['side', 1], ['side', -1]]) {
        const side = view === 'side' ? body.side : body;
        const sizes = new Set([...Object.keys(me.shapes), ...Object.keys(side?.sized ?? {}),
          ...Object.keys(view === 'side' && face < 0 ? side?.left?.sized ?? {} : {})]);
        for (const size of sizes) for (const variant of views(body, view, face)) {
          engine.setShape(me, size, view, face);
          if (/^\d+x\d+$/.test(size)) {
            const [bw, bh] = size.split('x').map(Number);
            Object.assign(me.target, { bw, bh });
          }
          engine.snapShape(me);
          Object.assign(me.pose, { variant, nod: 0.6, tail: 0.3, glasses: true, eyes: 'left', pack: view === 'side' ? 'jetNew' : null,
            legs: 'walk', stride: 1.5, pace: 1 });
          me.rot = 0.2;   // makes the engine size and draw its offscreen canvas
          await step();
        }
      }
    }
    engine.resetPose(me);
    runtime.setCompanion(id, { skin: 'amber', outfit: { head: 'none', body: 'none' } });
    const perform = async (slot, cb) => {
      let complete = false;
      runtime.commands.run(me, async g => { await cb(g); complete = true; });
      for (let i = 0; i < 260 && !complete; i++) await step();
      assert.ok(complete, slot + ' did not finish in the simulated time');
      for (let i = 0; i < 30 && !me.idle; i++) await step();
    };
    const m = me.design.moves;
    await perform('walk', g => engine.walkOn(me.anchor.ledge, me.x + 2 * me.s, g));
    await perform('hop', g => {
      const here = { x: me.x, y: me.y };
      return engine.hopTo(() => here, g, me.s);
    });
    await perform('travel', g => engine.ability(m.travel[0]).travel({ ...me.anchor, dx: me.anchor.dx + 4 * me.s }, g));
    await perform('idle', g => engine.ability(m.idle[0]).idle(g));
    await perform('attack', g => {
      const { ledge, dx } = me.anchor;
      const mite = engine.makePest('bug', { ledge, dx: dx + me.s * 12, x: me.x + me.s * 12, y: me.y, s: me.s });
      return engine.ability(m.attack).attack(g, mite);
    });
    let slept = false;
    await perform('sleep', g => engine.sleep(g, () => { slept = me.sleeping; return true; }, { minMs: 2000, bed: false }));
    assert.ok(slept);
  });
  assert.ok(largestCanvas > 0);
};

checks['item rectangles and look artwork at their documented limits'] = () => {
  for (const n of [1, 8, 32]) {
    const input = minimal();
    input.body.art = art(32);
    input.items = { flag: { art: art(n), grip: [n - 1, n - 1], reads: [0, 0, n, n] } };
    input.body.arms = { style: 'block', row: 1, width: 1, length: 1, grip: 'flag' };
    input.body.variants = { small: { art: art(32), eyes: [] } };
    const { design } = cleanDesign(input, made);
    assert.deepEqual(design.items.flag, input.items.flag);
    assert.deepEqual(design.body.variants, input.body.variants);
    for (const mirrored of [false, true]) {
      const { px } = engine.itemArt(design, 'flag', mirrored);
      assert.equal(px.length, n * n);
      for (const [x, y] of px) {
        assert.ok(x >= 1 - n && x <= 0);
        assert.ok(y >= 1 - n && y <= 0);
      }
    }
  }
  const input = specimen();
  input.items.flag.reads = [1, 0, 2, 1];
  assert.equal(cleanDesign(input, made).design.items.flag.reads, undefined, 'rectangle extends past its drawing');
};

checks['text in a mirrored body keeps its reading order'] = () => {
  const design = minimal();
  Object.assign(design.body, { art: ['AB..', 'AAAA'], palette: { A: '#345678', B: '#654321' },
    faces: 'right', reads: ['AB'], eyes: { style: 'none', at: [] }, legs: { style: 'none' } });
  // The text cells each use a unique letter in the source.
  design.body.art[1] = 'CCCC';
  design.body.palette.C = '#abcdef';
  const result = cleanDesign(design, made).design;
  assert.deepEqual(result.body.reads, ['AB']);
  const me = engine.makeCompanion(result, 5);
  const canvas = new CheckedCanvas();
  engine.env.ctx = canvas.ctx;
  for (const face of [1, -1]) {
    engine.setShape(me, 'normal', 'front', face);
    engine.snapShape(me);
    engine.drawCompanion(me, 1000);
    checkRig(me);
    const text = me.rig.px.filter(([, , tag]) => ['@A', '@B'].includes(tag)).sort((a, b) => a[0] - b[0]);
    assert.deepEqual(text.map(([, , tag]) => tag), ['@A', '@B']);
  }
};

checks['optional draw lists and maps use documented limits'] = () => {
  const choices = {
    'body.eyes.at': [0, 2, 8, [2, 2]],
    'body.legs.cols': [1, 2, 12, 2],
    'body.behind': [1, 2, 4, [0, 1, ['B']]],
    'body.aura': [1, 2, 4, aura],
    'body.aura.0.colors': [1, 3, 8, '#654321'],
    'body.neck.head': [1, 2, 4, [1, 6, 3]],
    'body.legs.splay.reach': [1, 4, 12, 3],
    'body.flicker.frames': [1, 2, 32, { A: 'B' }],
    'body.cycle.variants': [1, 2, 48, 'wave'],
  };
  allCases(Object.entries(choices), (path, [min, usual, max, value]) => {
    for (const count of new Set([min, usual, max])) {
      const input = specimen();
      const entries = Array.from({ length: count }, () => structuredClone(value));
      put(input, path, entries);
      assert.deepEqual(get(cleanDesign(input, made).design, path), entries, count + ' entries');
    }
  });
  for (const [low, high] of [[0.5, 0.5], [0.6, 1.2], [2, 2]]) {
    const input = specimen();
    input.body.aura[0].size = [low, high];
    assert.deepEqual(cleanDesign(input, made).design.body.aura[0].size, [low, high]);
  }
  for (const hits of [[1, 1], [3, 5], [9, 9]]) {
    const input = { ...minimal(), fight: { hits } };
    input.body.art = art(4);
    assert.deepEqual(cleanDesign(input, made).design.fight.hits, hits);
  }
  for (const letters of [['B'], ['A', 'B'], 'AB']) {
    const input = specimen();
    input.body.hat.letters = letters;
    assert.deepEqual([...cleanDesign(input, made).design.body.hat.letters], [...letters]);
  }
};

// A dense 48x48 face makes the reach pass draw nearly its full allowance. Unused dense looks
// exercise the total art scan. Formatting and legal metadata bring the JSON to the reader limit.
function budgetFixture(frames) {
  const input = minimal();
  const dense = art(LIMITS.side, LIMITS.side, 'À');
  Object.assign(input.body, { art: dense, palette: { À: '#345678', A: '#654321' }, fit: 'careful',
    variants: Object.fromEntries(Array.from({ length: 42 }, (_, i) => ['v' + i, { art: dense }])),
    cycle: { variants: ['', ...Array.from({ length: frames - 1 }, (_, i) => 'v' + i)], every: 40 } });
  // 43 x 2304 = 99,072 cells; 15 skins x frames x 2304 body squares per pass.
  const source = JSON.stringify(input, null, 2);
  const bytes = 256 * 1024;
  assert.ok(Buffer.byteLength(source) < bytes);
  return source.padEnd(source.length + bytes - Buffer.byteLength(source));
}

checks['256 KiB and cold reach timings'] = () => {
  let source, frames;
  for (let count = 14; count >= 7; count--) {
    const candidate = budgetFixture(count);
    const { design } = cleanDesign(JSON.parse(candidate), made);
    if (design.body.cycle?.variants.length !== count) continue;
    source = candidate;
    frames = count;
    break;
  }
  assert.ok(source, 'no dense fixture retained its complete cycle');
  const cleanTimes = [], reachTimes = [];
  const canvas = new CheckedCanvas();
  engine.env.ctx = canvas.ctx;
  for (let k = 0; k < 3; k++) {
    const input = JSON.parse(source);
    let start = performance.now();
    const { design } = cleanDesign(input, made);
    cleanTimes.push(performance.now() - start);
    assert.equal(Object.keys(design.body.variants).length, 42);
    assert.equal(design.body.cycle.variants.length, frames);
    start = performance.now();
    const me = engine.makeCompanion(design, 5);
    for (const skin of engine.skinsFor(design)) {
      me.look = engine.lookFor(design, skin);
      finite([engine.reachOf(me), engine.heightOf(me)]);
      engine.drawCompanion(me, 1234);
      checkRig(me);
    }
    reachTimes.push(performance.now() - start);
  }
  console.log(Buffer.byteLength(source) + ' bytes, 42 looks, ' + frames + ' cycle frames, ' + NAMES.shared.length + ' skins');
  console.log('clean ms ' + cleanTimes.map(n => n.toFixed(1)).join(', ') +
    ' / cold construction, reach and first draw of every skin ms ' + reachTimes.map(n => n.toFixed(1)).join(', '));
  // The best of three, with room for a slow or busy computer: this is about ten times too much, not about a few ms.
  assert.ok(Math.min(...cleanTimes) < 100);
  assert.ok(Math.min(...reachTimes) < 1500);
};

checks['shared skins count toward the idle cycle budget'] = () => {
  const input = JSON.parse(budgetFixture(15));
  // Even the base pixels alone exceed the budget: 48 x 48 x 15 x 15.
  try {
    const { design } = cleanDesign(input, made);
    const frames = design.body.cycle?.variants.length ?? 0;
    const turns = design.body.art.length * design.body.art[0].length * frames * engine.skinsFor(design).length;
    assert.ok(turns <= LIMITS.turns, 'retained a cycle over the shared-skin budget');
  } catch (error) {
    if (!(error instanceof DesignError)) throw error;
    assert.equal(error.code, 'big');
  }
};

checks['drawing, cell and frame budgets apply across accepted parts'] = () => {
  const looks = (n, drawing) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['v' + i, { art: drawing }]));
  const looksWithArt = variants => Object.values(variants ?? {}).filter(look => look.art).length;
  const drawingCount = body => Number(!!body?.art) + Number(!!body?.side?.art) +
    looksWithArt(body?.variants) + looksWithArt(body?.side?.variants);
  const drawings = minimal();
  const small = art(4);
  Object.assign(drawings.body, { art: small, variants: looks(48, small), side: { art: small, variants: looks(48, small) } });
  drawings.skins = { custom: { label: 'Custom', body: { variants: looks(32, small) } } };
  const cells = minimal();
  const dense = art(48);
  Object.assign(cells.body, { art: dense, variants: looks(43, dense) });
  const frame = minimal();
  Object.assign(frame.body, { art: dense, behind: [[0, 0, dense], [0, 0, dense]] });
  const cases = [
    ['128 drawings', drawings, design => {
      const count = drawingCount(design.body) + Object.values(design.skins ?? {}).reduce((n, skin) => n + drawingCount(skin.body), 0);
      assert.ok(count <= LIMITS.drawings, 'retained ' + count + ' drawings');
    }],
    ['100,000 art cells', cells, design => {
      const count = dense.length * dense[0].length * (1 + looksWithArt(design.body.variants));
      assert.ok(count <= LIMITS.cells, 'retained ' + count + ' cells');
    }],
    ['6,000 squares per frame', frame, design => {
      const me = engine.makeCompanion(design, 5);
      engine.env.ctx = new CheckedCanvas().ctx;
      engine.drawCompanion(me, 1000);
      checkRig(me);
      assert.ok(me.rig.px.length <= LIMITS.squares, 'emitted ' + me.rig.px.length + ' squares');
    }],
  ];
  const inputs = cases.map(([name, input, check]) => [name, { input: JSON.parse(JSON.stringify(input)), check }]);
  allCases(inputs, (_name, { input, check }) => {
    try { check(cleanDesign(input, made).design); } catch (error) {
      if (!(error instanceof DesignError)) throw error;
      assert.equal(error.code, 'big');
    }
  });
};

function pathsOf(value, prefix = '') {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix + key;
    return [path, ...pathsOf(child, path + '.')];
  });
}

function randomFor(seed) {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ (state >>> 15), state | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 2 ** 32;
  };
}

function sweepSeeds() {
  const setting = process.env.SWEEP ?? '120';
  if (/^seed:\d+$/.test(setting)) return [Number(setting.slice(5))];
  assert.match(setting, /^\d+$/);
  const count = Number(setting);
  assert.ok(count > 0 && count <= 5000, 'SWEEP supports 1–5000 cases per gated run');
  return Array.from({ length: count }, (_, i) => i);
}

checks['seeded mutation and drawing sweep'] = () => {
  const seeds = sweepSeeds();
  const fixtures = ['bit', 'ghost', 'clock', 'cat', 'jellyfish', 'robot', 'frog', 'slime'].map(read);
  const canvas = new CheckedCanvas();
  engine.env.ctx = canvas.ctx;
  let accepted = 0, refused = 0, firstError;
  for (const seed of seeds) {
    // The parent uses this when a worker times out before it can report the seed itself.
    process.stderr.write('sweep seed ' + seed + '\n');
    const random = randomFor(seed);
    const choose = list => list[Math.floor(random() * list.length)];
    const original = choose(fixtures);
    const input = structuredClone(original);
    const other = choose(fixtures);
    const part = choose(['eyes', 'arms', 'legs', 'side', 'hat', 'flicker', 'aura', 'variants']);
    if (other.body[part] !== undefined) input.body[part] = structuredClone(other.body[part]);
    const mutations = [];
    const changed = [];
    for (let k = 0, n = 1 + Math.floor(random() * 5); k < n; k++) {
      const paths = pathsOf(input).filter(path => get(input, path) !== undefined &&
        !changed.some(prior => prior === path || path.startsWith(prior + '.') || prior.startsWith(path + '.')));
      if (!paths.length) break;
      const path = choose(paths);
      const value = choose([null, false, 0, -0, -1, 49, NaN, JSON.parse('1e999'), '4', '', 'constructor', [], {}, [null]]
        .filter(candidate => !Object.is(get(input, path), candidate)));
      put(input, path, value);
      changed.push(path);
      mutations.push(path + '=' + (typeof value === 'number' ? String(value) : JSON.stringify(value)));
    }
    try {
      let design;
      try { ({ design } = cleanDesign(input, made)); } catch (error) { designError(error); refused++; continue; }
      accepted++;
      checkMoveNames(design);
      serializable(design);
      const me = engine.makeCompanion(design, 5);
      const skins = engine.skinsFor(design);
      for (const skin of new Set(['original', choose(skins), Object.keys(design.skins ?? {})[0]].filter(Boolean))) {
        me.look = engine.lookFor(design, skin);
        const body = (me.look.design ?? design).body;
        for (const [view, face] of [['front', 1], ['side', 1], ['side', -1]]) {
          engine.setShape(me, choose(Object.keys(me.shapes)), view, face);
          engine.snapShape(me);
          Object.assign(me.pose, { variant: choose([...views(body, view, face)]), eyes: 'sleep', nod: 0.5, glasses: true });
          me.rot = 0.2;
          engine.drawCompanion(me, 1234);
          checkRig(me);
        }
      }
    } catch (error) {
      firstError ??= new Error('SWEEP=seed:' + seed + ' (' + original.id + ', ' + mutations.join(', ') + '): ' + error.message);
    } finally { canvasFault = undefined; }
  }
  console.log(seeds.length + ' random designs, ' + accepted + ' accepted, ' + refused + ' refused, largest canvas side ' + largestCanvas);
  if (firstError) throw firstError;
};

const file = fileURLToPath(import.meta.url);
let engine;
if (process.argv[2] === '--outside-child') {
  try {
    engine = await loadEngine();
    await checks[process.argv[3]]();
  } catch (error) {
    console.error(error.name + ': ' + error.message);
    const location = error.stack?.split('\n').find(line => line.includes('at ') && line.includes(file));
    if (location) console.error(location.trim());
    process.exitCode = 1;
  }
} else {
  const deadline = performance.now() + 50_000;
  for (const name of Object.keys(checks)) test(name, t => {
    const remaining = Math.floor(deadline - performance.now());
    assert.ok(remaining > 0, 'the suite reached its wall-clock budget');
    // Separate process even for contract-only checks: crashes and synchronous loops cannot be
    // caught with a node:test timeout. The drawing stub allocates no external raster memory.
    const child = spawnSync(process.execPath, ['--max-old-space-size=128', '--max-semi-space-size=4', file, '--outside-child', name], {
      encoding: 'utf8', timeout: Math.min(20_000, remaining), killSignal: 'SIGKILL', maxBuffer: 256 * 1024,
      env: { ...process.env, NODE_OPTIONS: '' },
    });
    if (child.stdout.trim()) t.diagnostic(child.stdout.trim());
    const stderr = (child.stderr ?? '').trim().split('\n');
    const isSeed = line => /^sweep seed \d+$/.test(line);
    const lastSeed = stderr.findLast(isSeed)?.slice('sweep seed '.length);
    const diagnostic = stderr.filter(line => !isSeed(line)).join('\n');
    if (child.error || child.signal) {
      const replay = lastSeed === undefined ? '' : ' (SWEEP=seed:' + lastSeed + ')';
      assert.fail(String(child.error ?? child.signal) + replay + '\n' + diagnostic);
    }
    if (child.status !== 0) assert.fail(diagnostic || 'worker exited with status ' + child.status);
  });
}
