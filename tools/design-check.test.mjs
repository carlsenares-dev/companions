// The check every design from outside goes through (engine/design-check.js): our own designs come out as
// they are, each field of a made one is kept in its range and left out beyond it, and files made to do
// harm don't. What comes out of those is used by the real engine in tools/design-use.test.mjs.
//   node --test tools/design-check.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { cleanDesign, DesignError, LIMITS, NAMES, NEEDS, COLOR_LETTERS, KEPT_LETTERS, MOVE_LETTERS } from '../engine/design-check.js';
import { MADE_MOVES, MADE_DEFAULTS } from '../engine/made-moves.js';
import { ACTIONS } from '../engine/catalog.js';
import { OUTFITS } from '../engine/outfits.js';
import { CAREFUL, FAR_OUT, FULL, HARMFUL, LEGS, art, change, frozen, harm, largest, plain, tallest } from './lib/hostile-designs.mjs';

const companions = new URL('../companions/', import.meta.url);
const ours = readdirSync(companions, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => JSON.parse(readFileSync(new URL(`${d.name}/design.json`, companions), 'utf8')));
const clean = design => cleanDesign(frozen(design), { made: true });
const paths = notes => notes.map(n => `${n.code} ${n.path}`);
const refuses = (design, code) => assert.throws(() => clean(design), e => e instanceof DesignError && e.code === code);
const without = (design, path) => change(design, path, undefined);

test('every design of ours comes out as it is, without a note', () => {
  assert.ok(ours.length > 100);
  for (const design of ours) {
    const before = JSON.stringify(design), { design: out, notes } = cleanDesign(design, { made: false });
    assert.deepEqual(notes, [], design.id);
    assert.deepEqual(out, design);
    assert.equal(JSON.stringify(design), before, `${design.id} is as it was`);
    assert.notEqual(out.body, design.body);
  }
});

test('one of ours, cleaned as if somebody had made it, is clean', () => {
  for (const design of ours) {
    let once;
    try { once = clean(design).design; } catch (e) { assert.ok(e instanceof DesignError, `${design.id}: ${e.stack}`); continue; }   // (Clawd has no drawing, one uses Greek letters)
    const { design: twice, notes } = clean(once);
    assert.deepEqual([twice, notes], [once, []], design.id);
  }
});

test('nothing that comes out belongs to what went in', () => {
  const inside = value => (value && typeof value === 'object' ? [value, ...Object.values(value).flatMap(inside)] : []);
  for (const [design, made] of [[FULL, true], ...ours.slice(0, 20).map(d => [d, false])]) {
    const given = new Set(inside(design));
    assert.ok(!inside(cleanDesign(design, { made }).design).some(part => given.has(part)));
  }
  // Nor to the table of moves: changing it changes no other companion.
  const { design } = clean(plain());
  design.moves.idle?.push('x'); design.moves.travel?.push('x');
  assert.deepEqual(clean(plain()).design.moves.walk, MADE_DEFAULTS.legs.walk);
  assert.ok(!MADE_DEFAULTS.legs.idle.includes('x') && !MADE_DEFAULTS.legs.travel.includes('x'));
});

test('the names written down in the check are the engine\'s', async () => {
  await import('./live-runtime.mjs');                       // (sets up a page without a browser)
  const { SKINS } = await import('../engine/skins.js'), { ITEMS } = await import('../engine/props.js');
  const rig = readFileSync(new URL('../engine/rig.js', import.meta.url), 'utf8'), skins = readFileSync(new URL('../engine/skins.js', import.meta.url), 'utf8');
  assert.deepEqual(NAMES.shared, Object.keys(SKINS));
  assert.deepEqual(NAMES.items, Object.keys(ITEMS));
  assert.deepEqual(NAMES.hats, Object.keys(OUTFITS.head));
  assert.deepEqual(NAMES.actions, ACTIONS.map(a => a.id));
  assert.deepEqual(NAMES.arms, [...rig.match(/const ARM_ANGLE = \{([^}]*)\}/)[1].matchAll(/(\w+):/g)].map(m => m[1]));
  assert.deepEqual([...NAMES.effects].sort(), [...new Set([...skins.matchAll(/kind === '(\w+)'/g)].map(m => m[1]))].filter(n => n !== 'art').sort());
  // Every kind of need the table of moves uses is one the check can look for.
  for (const [id, { needs = {} }] of Object.entries(MADE_MOVES)) for (const kind of Object.keys(needs)) assert.ok(Object.hasOwn(NEEDS, kind), `${id}: ${kind}`);
});

test('the letters colors can have', () => {
  assert.equal(new Set(COLOR_LETTERS).size, 460);
  assert.ok([...COLOR_LETTERS].every(ch => /^[0-9A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F]$/.test(ch) && ch === ch.normalize('NFC')));
  assert.ok([...KEPT_LETTERS].every(ch => COLOR_LETTERS.includes(ch)) && KEPT_LETTERS.length === 16);
  assert.deepEqual([...MOVE_LETTERS], Object.values(MADE_MOVES).flatMap(m => m.letters || []));
  for (const ch of ['0', 'Z', 'a', '\u00C0', '\u024F']) assert.equal(clean(plain({ letter: ch })).notes.length, 0, ch);
  for (const ch of [' ', '^', '_', '~', '+', '@', '"', '\\', '\u00D7', '\u00F7', '\u0250', '\u0391', '', 'ab']) refuses(plain({ letter: ch }), ch.length > 1 ? 'color' : 'drawing');
});

// ---------- every field ----------
test('a design with every field comes out whole', () => {
  const { design, notes } = clean({ ...FULL, id: 'constructor', group: 5 });
  assert.deepEqual(notes, []);
  assert.deepEqual(design, FULL);
});

// Changing `path` to a wrong value: what of it has to be gone (its own place, or the thing it's a part of), or what is
// there instead ({ path: value }).
const wrong = [];                       // [path, value, gone]
const right = [];                       // [path, value]
// A number in a range: the ends stay; below, above, a text, null, a list and 1e999 go.
const range = (path, lo, hi, { gone = path, step = 1, whole = true } = {}) => {
  right.push([path, lo], [path, hi]);
  for (const v of [lo - step, hi + step, String(lo), null, [lo], {}, true, JSON.parse('1e999'), JSON.parse('-1e999'), 1e9, ...(whole ? [lo + 0.5] : [])]) wrong.push([path, v, gone]);
};
const kinds = (path, values, { gone = path } = {}) => { for (const v of values) wrong.push([path, v, gone]); };
const COLORS = [5, 'red', '#12345', '#GGGGGG', '#1234567', '', null, ['#123456'], 'url(#a)', '#123456;'], TAGS = [...COLORS, '@', '@Q', '@constructor', '@+constructor', '@~', '@KK', 'E.'];
const CLEAR = ['#11223344', '#112233FF'], EYE_TAGS = [...TAGS, ...CLEAR];   // (an eye's color has six digits)
const PATTERNS = ['', 5, null, {}, [], 'constructor', '__proto__', 'toString', '../../runtime/clock'];
const DRAWINGS = ['KK', 5, {}, [], [''], [null], [5], ['K', 'KK'], ['K '], ['K', 'Q'], [['K']], Array(49).fill('K'), ['K'.repeat(49)]];
const BLANK = ['....', '....'];
const PLACE = 16;                       // how far outside a drawing of 10 x 10 a place may be
const place = (path, { gone = path, whole = true } = {}) => range(path, -PLACE, 9 + PLACE, { gone, whole });

for (const [path, gone] of [['about'], ['skins.robin.label', 'skins.robin']]) kinds(path, [5, null, {}, [], '', '   ', '\u202E\u0007'], { gone });
kinds('outfits', ['head', 5, null, {}, ['x'], ['constructor'], ['head', 'body', 'head']]);
kinds('does', [5, null, [], { flying: true }, { constructor: true }, { jetpack: 1 }]);
kinds('bed', [1, 'yes', null]);
kinds('fight.hits', [[5, 3], [0, 3], [3, 10], [3], [3, 4, 5], 5, '3', [1.5, 3], [3, 1e9]]); right.push(['fight.hits', [1, 9]], ['fight.hits', [9, 9]]);
range('fight.tempo', 0.5, 1.5, { step: 0.1, whole: false });
range('moves.pace', 0.25, 3, { step: 0.1, whole: false }); range('moves.danceTempo', 0.25, 2, { step: 0.1, whole: false });
kinds('moves.weapon', PATTERNS); right.push(['moves.weapon', 'swordUp']);
kinds('moves.goo', ['K', [], ['Q'], ['constructor'], Array(9).fill('K')]);
kinds('moves.no', [5, {}, ['flying'], ['constructor'], 'lean', Array(65).fill('lean')]); right.push(['moves.no', NAMES.actions]);
for (const list of ['travel', 'idle']) kinds(`moves.${list}`, ['bounce', 5, null, {}, ['x'], [null], ['constructor'], ['../../runtime/clock'], ['sit'], Array(13).fill(list === 'travel' ? 'leap' : 'topple')], { gone: list === 'idle' ? ['moves.idle', 'does.topple'] : 'moves.travel' });
kinds('moves.hop', [...PATTERNS, 'sit']);

kinds('items', [5, [], null, Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`i${i}`, FULL.items.sword]))], { gone: ['items', 'moves.weapon', 'body.arms.grip', 'body.arms.gripL', 'skins.robin.body.arms.grip'] });
kinds('items.shield', [5, null, [], { grip: [0, 0] }], { gone: ['items.shield', 'body.arms.gripL'] });
kinds('items.shield.art', [...DRAWINGS, BLANK, art(33, 3), art(3, 33)], { gone: ['items.shield', 'body.arms.gripL'] });
right.push(['items.shield.art', art(32, 32)]);
range('items.shield.grip.0', -4, 7, { gone: 'items.shield.grip' }); range('items.shield.grip.1', -4, 7, { gone: 'items.shield.grip' });
kinds('items.shield.grip', [[1], [1, 2, 3], 5, null]);
kinds('items.shield.front', [1, 'yes', null]);
kinds('items.shield.reads', [[0, 0, 5, 1], [0, 0, 1, 5], [3, 0, 2, 1], [0, 3, 1, 2], [-1, 0, 1, 1], [0, 0, 0, 1], [0, 0, 1, 0], [0, 0, 1e9, 1], [1e9, 0, 1, 1], [0.5, 0, 1, 1], [0, 0, 1], 5, null]);
right.push(['items.shield.reads', [0, 0, 4, 4]], ['items.shield.reads', [3, 3, 1, 1]]);

// The body.
kinds('body.main', [...PATTERNS, 'Q']);
kinds('body.palette.p', COLORS);
for (const path of ['body.palette.p', 'body.arms.color', 'body.arms.hand', 'body.legs.color', 'body.legs.foot', 'skins.robin.colors.w']) right.push([path, '#12345678']);   // (these can be see-through)
for (const list of ['keep', 'paint', 'dress', 'overHat']) kinds(`body.${list}`, ['K', 5, null, {}, ['Q'], ['constructor'], [5], [null]]);
kinds('body.dress', [['arms'], Array(65).fill('K')]); kinds('body.overHat', [Array(17).fill('K')]); kinds('body.keep', [Array(257).fill('K')]);
range('body.tones.K', -0.6, 0.6, { step: 0.1, whole: false, gone: 'body.tones' }); range('body.gap', 0, 0.2, { step: 0.1, whole: false });
range('body.opacity.w', 0.1, 1, { step: 0.05, whole: false, gone: 'body.opacity' });
kinds('body.opacity', [5, [], null, { Q: 0.5 }, { constructor: 0.5 }]);
range('body.bob.0', 0, 4, { step: 0.5, whole: false, gone: 'body.bob' }); range('body.bob.1', 500, 10000, { whole: false, gone: 'body.bob' });
kinds('body.bob', [[1], 1, null, '1', [5, 0]]);
kinds('body.faces', ['left', 5, null, true]);
place('body.clothesRow');
for (const [head, gone] of [['body.head'], ['body.side.head'], ['body.variants.flap.head'], ['body.hat.head'], ['body.side.hat.head', 'body.side.hat'], ['body.variants.flap.hat.head', 'body.variants.flap.hat']]) {
  place(`${head}.top`, { gone: { [`${head}.top`]: 0 } }); right.pop(); right.pop(); right.push([`${head}.top`, -PLACE]);
  kinds(`${head}.cols`, [[1], [5, 2], [1, 2, 3], 5, null, [1, 26], [-17, 2], ['1', 2], [1.5, 2], []], { gone: gone || head });
}
kinds('body.hat.letters', [5, null, '', {}, ['Q'], 'KQ', 'K '], { gone: 'body.hat' }); right.push(['body.hat.letters', 'Kw'], ['body.hat.letters', []]);
for (const neck of ['body.neck', 'body.side.neck', 'body.variants.flap.neck', 'body.side.variants.flap.neck']) {
  range(`${neck}.turn`, -90, 90, { whole: false, gone: neck }); range(`${neck}.drop`, 0, 16, { whole: false, gone: neck });
  kinds(`${neck}.head`, [undefined, [], [[1, 2]], [[1, 2, 1e6]], Array(5).fill([0, 1, 2]), 5], { gone: neck });
  kinds(`${neck}.pivot`, [undefined, [1], 5, [1e6, 1], ['1', 2]], { gone: neck });
}
kinds('body.reads', [[], ['KK'], ['Kw', 'wK'], ['KQ'], [5], 'Kw', 5, null, ['']]);
place('body.hands.at.0', { gone: 'body.hands' }); place('body.hands.at.1', { gone: 'body.hands' });
range('body.hands.hour', 1, 24, { whole: false, gone: 'body.hands' }); range('body.hands.minute', 1, 24, { whole: false, gone: 'body.hands' });
kinds('body.hands.letter', [undefined, 'Q', 5, 'constructor'], { gone: 'body.hands' });
range('body.flicker.every', 60, 2000, { whole: false, gone: 'body.flicker' });
kinds('body.flicker.frames', [undefined, [], [5], [{ K: 'Q' }], [{ Q: 'K' }], [{ K: '.' }], Array(33).fill({}), {}], { gone: 'body.flicker' }); right.push(['body.flicker.frames', [{}]]);
range('body.blink.period', 200, 10000, { whole: false, gone: 'body.blink' });
for (const key of ['letter', 'off']) kinds(`body.blink.${key}`, [undefined, 'Q', '.', 5], { gone: 'body.blink' });
range('body.cycle.every', 40, 5000, { whole: false, gone: 'body.cycle' });
kinds('body.cycle.variants', [undefined, [], [5], ['nothere'], ['constructor'], Array(49).fill('flap'), 'flap', { 0: 'flap' }], { gone: 'body.cycle' });
right.push(['body.cycle.variants', ['']], ['body.cycle.variants', Array(48).fill('flap')]);
kinds('body.cycle.under', [5, ['nothere'], ['constructor'], 'flap', Array(49).fill('flap')]);

// Its light, squares and all.
range('body.aura.0.every', 100, 10000, { whole: false, gone: 'body.aura' }); range('body.aura.0.life', 100, 3000, { whole: false });
range('body.aura.0.rise', -12, 12, { whole: false }); range('body.aura.0.drift', -8, 8, { whole: false }); range('body.aura.0.fade', 0, 1, { step: 0.1, whole: false });
for (let i = 0; i < 2; i++) range(`body.aura.0.size.${i}`, 0.3, 2, { step: 0.1, whole: false, gone: 'body.aura.0.size' });
for (let i = 0; i < 4; i++) range(`body.aura.0.area.${i}`, -1, 2, { step: 0.1, whole: false, gone: 'body.aura.0.area' });
kinds('body.aura.0.awake', [1, 'yes', null]);
kinds('body.aura.0.colors', [undefined, [], ['red'], ['@Q'], ['@+constructor'], [5], '#123456', Array(9).fill('#123456')], { gone: 'body.aura' });
right.push(['body.aura.0.colors', ['#12345678']]);
kinds('body.aura', [5, {}, null, Array(5).fill(FULL.body.aura[0]), Array(3000).fill({ colors: ['#123456'], every: 0 })]);

// Eyes.
const NO_EYES = 'eyes';                 // (a body without them: { style: 'none', at: [] })
kinds('body.eyes', [5, null, [], undefined], { gone: NO_EYES });
kinds('body.eyes.at', [undefined, 5, null, [[1]], [[]], [5], [[10, 1]], [[1, 10]], [[-1, 1]], [[1.5, 1]], [[1e9, 1]], Array(9).fill([1, 1]), 'x'], { gone: NO_EYES });
right.push(['body.eyes.at', []], ['body.eyes.at', Array(8).fill([9, 9])]);
kinds('body.eyes.style', ['ghost', 'constructor', 5, null]);
for (const eye of ['body.eyes', 'body.side.eye']) { range(`${eye}.w`, 1, 6); range(`${eye}.h`, 1, 6); kinds(`${eye}.look`, ['up', 'constructor', 5]); for (const c of ['white', 'iris']) { kinds(`${eye}.${c}`, EYE_TAGS); right.push([`${eye}.${c}`, '#123456']); } }
kinds('body.eyes.lid', EYE_TAGS); kinds('body.eyes.glow', EYE_TAGS); kinds('body.eyes.color', [...COLORS, ...CLEAR, '@K']);
kinds('body.eyes.closed', [5, [], null, { K: '.' }, { K: 'Q' }, { Q: 'K' }, { K: 5 }, { constructor: 'K' }]);
kinds('body.eyes.gaze.left', [5, [], null, { K: '.' }, { K: 'Q' }]); kinds('body.eyes.gaze', [5, null, []]);
kinds('body.eyes.wide', ['nothere', 'constructor', 5, null, '']);
kinds('body.eyes.lenses', [5, [], [[1, 1]], [[1, 1], [2, 1e9]], [[1, 1], [2, 2], [3, 3]], null]);
right.push(['body.eyes.iris', '@^K'], ['body.eyes.iris', '@~arms'], ['body.eyes.iris', '@main'], ['body.eyes.glow', 'E']);

// Limbs.
const ARMS = ['body.arms', 'body.side.left.arm', 'skins.robin.body.arms'];
kinds('body.arms', [5, 'x', null, []], { gone: ARMS }); place('body.arms.row', { gone: ARMS }); range('body.arms.at', -8, 8);
kinds('body.arms.width', [0, 7, 1.5, '2', null, 1e9], { gone: ['body.arms.width', 'body.arms.art'] });   // (the right one and the painted one for the side have their own)
range('body.arms.length', 1, 16); range('body.arms.sleeve', 0, 16); range('body.arms.swing', 0, 4, { step: 0.5, whole: false });
for (const key of ['rest', 'wrist', 'wristL', 'wristSide']) range(`body.arms.${key}`, -3.2, 3.2, { step: 0.1, whole: false });
kinds('body.arms.rest', ['constructor', 'sideways']); right.push(['body.arms.rest', 'forward']);
kinds('body.arms.upright', [1, 'yes', null]);
// One arm by itself: "only" says that there is just one, "right" and "side" what differs of the right one and the one painted for the side.
kinds('body.arms.only', [...PATTERNS, 'both', 'L', true]); right.push(['body.arms.only', 'right']);
for (const arm of ['body.arms.right', 'body.arms.side']) {
  kinds(arm, [5, 'x', null, []]); right.push([arm, {}]);
  place(`${arm}.row`); range(`${arm}.at`, -8, 8); range(`${arm}.sleeve`, 0, 16); range(`${arm}.rest`, -3.2, 3.2, { step: 0.1, whole: false }); kinds(`${arm}.rest`, ['constructor', 'sideways']);
  for (const key of ['color', 'hand']) { kinds(`${arm}.${key}`, [...COLORS, '@K']); right.push([`${arm}.${key}`, '#12345678']); }
}
for (const arm of ['right', 'side']) {
  for (const [key, most] of [['width', 7], ['length', 17]]) kinds(`body.arms.${arm}.${key}`, [0, most, 1.5, '2', null, 1e9]);
  right.push([`body.arms.${arm}.length`, 1]); kinds(`body.arms.${arm}.width`, [2, 4].map(String));
}
for (const key of ['grip', 'gripL']) { kinds(`body.arms.${key}`, PATTERNS); right.push([`body.arms.${key}`, 'berries']); }
for (const key of ['art', 'artR', 'sideArt']) { kinds(`body.arms.${key}`, [...DRAWINGS, art(2, 3), art(4, 3), art(3, 17)]); right.push([`body.arms.${key}`, art(3, 16)], [`body.arms.${key}`, ['...', '...']]); }
kinds('body.legs', [5, 'x', null, []], { gone: LEGS });
for (const key of ['body.legs.cols', 'body.side.legs', 'body.variants.flap.legs', 'body.side.variants.flap.legs']) {
  const gone = key === 'body.legs.cols' ? LEGS : key;
  kinds(key, [5, [1.5], ['1'], [26], [-17], Array(13).fill(1), null], { gone }); right.push([key, Array(12).fill(25)]);
}
kinds('body.legs.width', [0, 9, 1.5, '2', null, 1e9], { gone: ['body.legs.width', 'body.legs.art', 'body.legs.give', 'body.legs.sideArt', 'body.side.left.leg'] });
range('body.legs.length', 0, 16, { gone: 'body.legs.length' }); right.splice(-2, 2, ['body.legs.length', 3]);   // (its shapes go by it)
range('body.legs.footRows', 1, 4); range('body.legs.give', 0, 2);
for (const key of ['art', 'sideArt']) {   // one for all legs, or one for each
  kinds(`body.legs.${key}`, [...DRAWINGS, art(2, 3), art(3, 17), [art(3, 3), []], [art(3, 3), art(2, 3)], [art(3, 3), art(3, 17)], [art(3, 3), ['QQQ']], [art(3, 3), 'KKK'], Array(13).fill(art(3, 3))], { gone: key === 'art' ? ['body.legs.art', 'body.legs.give'] : 'body.legs.sideArt' });
  right.push([`body.legs.${key}`, [art(3, 3)]], [`body.legs.${key}`, [art(3, 3), art(3, 16, 'w')]], [`body.legs.${key}`, Array(12).fill(art(3, 3))]);
}
for (const splay of ['body.legs.splay', 'body.side.splay']) {
  place(`${splay}.hip`, { gone: splay });
  kinds(`${splay}.reach`, [undefined, [], [0, 0], [17], [-17], [1.5], ['3'], Array(13).fill(2), 5], { gone: splay }); right.push([`${splay}.reach`, [-16, 16]], [`${splay}.reach`, Array(12).fill(1)]);
}
kinds('body.arms.style', ['constructor', 'stick', 5]); kinds('body.legs.style', ['constructor', 'stick', 5], { gone: ['body.legs.style', 'body.legs.give'] });   // (without its drawing nothing can give)
for (const key of ['color', 'hand']) kinds(`body.arms.${key}`, [...COLORS, '@K'], { gone: `body.arms.${key}` });
for (const key of ['color', 'foot']) kinds(`body.legs.${key}`, [...COLORS, '@K'], { gone: `body.legs.${key}` });

// What's drawn beside it.
for (const key of ['body.behind', 'body.side.behind', 'body.variants.flap.behind', 'body.side.variants.flap.behind', 'body.side.left.behind', 'skins.robin.extra.front', 'skins.robin.extra.side']) {
  const most = key.includes('extra') ? 16 : 4, one = [0, 0, ['K']];
  kinds(key, [5, {}, null, [5], [[0, 0]], [[0, ['K']]], [[1e6, 0, ['K']]], [[0, 1e6, ['K']]], [['0', 0, ['K']]], [[0, 0, []]], [[0, 0, ['K', 'KK']]], [[0, 0, ['Q']]], [[0, 0, ['.']]], [[0, 0, BLANK], [1, 1, BLANK]], Array(most + 1).fill(one)]);
  right.push([key, []], [key, Array(most).fill(one)], [key, [[-PLACE, 9 + PLACE, ['K']]]]);
}
for (const key of ['body.variants', 'body.sized']) kinds(key, [5, [], null]);
kinds('body.variants.duck.art', [...DRAWINGS, BLANK], { gone: 'body.variants.duck' }); right.push(['body.variants.duck.art', art(48, 48)]);
kinds('body.side.variants.duck.art', [...DRAWINGS, BLANK], { gone: 'body.side.variants.duck' });
for (const look of ['body.variants.flap', 'body.side.variants.flap', 'body.side.left.variants.flap']) {
  kinds(`${look}.art`, DRAWINGS, { gone: look.includes('left') ? 'body.side.left.variants' : look }); kinds(`${look}.arms`, [true, null, 0]); kinds(`${look}.eyes`, [5, [[1]], [[10, 1]], Array(9).fill([1, 1]), null]); right.push([`${look}.eyes`, []]);
}
for (const sized of ['body.sized', 'body.side.sized', 'body.side.left.sized']) {
  kinds(`${sized}.11x9.art`, [undefined, ...DRAWINGS, BLANK], { gone: sized });
  kinds(`${sized}.11x9.eyes`, [5, [[11, 1]], [[1, 9]], [[1e9, 0], [-1e9, 0]], null]); right.push([`${sized}.11x9.eyes`, [[10, 8]]]);
}
// The side view.
kinds('body.side.art', [undefined, ...DRAWINGS, BLANK], { gone: ['body.side', 'skins.robin.body.side'] }); kinds('body.side', [5, null, [], 'x'], { gone: ['body.side', 'skins.robin.body.side'] });
kinds('body.side.eyes', [5, [[1]], [[10, 1]], null]);
for (const key of ['armRow', 'armCol', 'clothesRow']) place(`body.side.${key}`);
// What hangs from it: each part inside the drawing (10 x 10), and none that goes up too far as it swings.
kinds('body.fit', ['bold', 'constructor', 5, null, true]);
range('body.hanging.turn', 0, 30, { whole: false }); range('body.hanging.every', 400, 10000, { whole: false });
for (const key of ['body.hanging', 'body.side.hanging', 'body.side.left.hanging']) {
  const one = { at: [0, 0], art: ['K'] }, part = more => [{ ...one, ...more }];
  kinds(`${key}.parts`, [undefined, 5, {}, null, 'K', [5], [[0, 0, ['K']]], [{ at: [0, 0] }], [{ art: ['K'] }], Array(9).fill(one), ...[[-1, 0], [0, -1], [10, 0], [0, 10], [0.5, 0], [0], [0, 0, 0], ['0', 0], [1e9, 0], null].map(at => part({ at })),
    ...DRAWINGS.map(art => part({ art })), part({ at: [9, 0], art: ['KK'] }), part({ at: [0, 9], art: ['K', 'K'] }), part({ art: ['.', '.'] }), part({ art: art(10, 1) })], { gone: key });   // (10 wide goes up by more than 2 at 12 degrees)
  right.push([`${key}.parts`, []], [`${key}.parts`, Array(8).fill(one)], [`${key}.parts`, part({ at: [9, 9] })], [`${key}.parts`, part({ at: [1, 0], art: art(9, 10) })]);
  kinds(key, [5, [], null, {}, 'x']);
}
kinds('body.side.hanging.turn', [5]); kinds('body.side.hanging.every', [900]);   // (the side views swing like the front)
place('body.side.back.col', { gone: 'body.side.back' });
kinds('body.side.back.rows', [undefined, [1], [0, 1e9], [0, 26], 5, ['0', 5]], { gone: 'body.side.back' });
for (const tail of ['body.side.tail', 'body.side.variants.flap.tail']) {
  const gone = tail === 'body.side.tail' ? tail : null;
  for (const i of [0, 1]) place(`${tail}.at.${i}`, { gone: gone || `${tail}.at`, whole: false });
  range(`${tail}.angle`, -180, 180, { whole: false }); range(`${tail}.tip.angle`, -180, 180, { whole: false });
  kinds(`${tail}.art`, [...DRAWINGS, art(17, 3), art(3, 33)], { gone: gone || `${tail}.art` }); kinds(`${tail}.tip.art`, [...DRAWINGS, art(17, 3)], { gone: gone ? `${tail}.tip` : `${tail}.tip.art` });
}
right.push(['body.side.variants.flap.tail', false]); kinds('body.side.variants.flap.tail', [true, 5, null, []]);
kinds('body.side.left.art', [...DRAWINGS, art(9, 10), art(10, 9), BLANK], { gone: 'body.side.left' });
kinds('body.side.left.arm', [...DRAWINGS, art(2, 3)], { gone: 'body.side.left.arm' }); kinds('body.side.left.leg', DRAWINGS, { gone: 'body.side.left.leg' });

// Skins.
kinds('skins', [5, [], null, Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`s${i}`, { label: 'One' }]))]);
kinds('skins.robin', [5, null, []]);
kinds('skins.robin.fx', ['on small card', 'constructor', 5, null]);
kinds('skins.robin.eye', [...COLORS, ...CLEAR, '@K']); for (const c of ['white', 'iris', 'lid', 'glow']) kinds(`skins.robin.eyes.${c}`, EYE_TAGS);
kinds('skins.robin.wear.head', ['constructor', 'cap', 5]); kinds('skins.robin.wear.glasses', [1, 'yes']);
range('skins.robin.opacity.w', 0.1, 1, { step: 0.05, whole: false, gone: 'skins.robin.opacity' }); right.push(['skins.robin.opacity', {}]);
kinds('skins.robin.colors.w', COLORS); kinds('skins.robin.items', [5, null, { shield: { grip: [0, 0] } }, { constructor: FULL.items.sword }]);
kinds('skins.robin.body', [5, [], null]); kinds('skins.robin.body.art', DRAWINGS.filter(d => d !== null)); kinds('skins.robin.colors.arms', COLORS);
kinds('skins.gold.off', [false, 1, null]); kinds('skins.robin.body.side.tail', [5, {}, { art: ['K'] }, { at: [1, 2] }], { gone: 'skins.robin.body.side.tail' });
kinds('skins.robin.body.arms.width', [0, 9, null], { gone: 'skins.robin.body.arms.width' });

test('each field stays in its range, and beyond it is left out whole', () => {
  for (const [path, value] of right) {
    const design = change(FULL, path, value), out = clean(design);
    assert.deepEqual(out.notes, [], `${path} = ${JSON.stringify(value).slice(0, 60)}`);
    assert.deepEqual(out.design, design, path);
  }
  for (const [path, value, gone] of wrong) {
    const say = `${path} = ${JSON.stringify(value)?.slice(0, 60)}`, { design, notes } = clean(change(FULL, path, value));
    let expected = gone === NO_EYES ? change(FULL, 'body.eyes', { style: 'none', at: [] }) : FULL;
    if (gone !== NO_EYES) for (const each of [gone].flat()) expected = typeof each === 'string' ? without(expected, each) : harm(each, expected);
    assert.deepEqual(design, expected, say);
    if (value !== undefined || gone !== path) assert.ok(notes.length || value === undefined, say);
    assert.ok(notes.every(n => Object.keys(n).join() === 'code,path' && !/nothere|constructor|runtime/.test(n.path)), say);
  }
});

test('every field has its line in that list', () => {
  const lines = new Set(wrong.map(([path]) => path)), checked = path => lines.has(path) || [...lines].some(line => line.startsWith(`${path}.`));
  const all = (value, at = '') => (value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value).flatMap(([k, v]) => [`${at}${k}`, ...all(v, `${at}${k}.`)]) : []);
  const same = path => path.replace(/^skins\.\w+\.body\./, 'body.').replace(/^skins\.robin\.items\./, 'items.').replace(/side\.left\.(variants|sized)/, 'side.$1').replace(/side\.variants\.flap\.(?!tail)/, 'variants.flap.').replace(/items\.\w+/, 'items.shield');
  const missing = all(FULL).filter(path => !checked(path) && !checked(same(path)) && !/^(name|shapes|body|body\.(art|kind|palette)|moves\.(walk|sleep|attack))$|^shapes\.|palette\.|variants\.\w+$|colors(\.\w)?$|opacity|tones|side\.hat|hat$|closed\.|gaze\.|frames|\d+x\d+$|does\.|^skins\.\w+$|\.label$/.test(path));
  assert.deepEqual(missing, []);
});

// ---------- how far out it's drawn ----------
// It takes clicks only where it can be seen (engine/clickable.js), so nothing goes only for being far away.
test('a drawing keeps all its places, however far out a small look would throw them', () => {
  const far = FAR_OUT.map(([what, more, skins]) => [what, plain({ more: { art: art(48, 48), ...more }, ...(skins && { skins }) })]);
  for (const [what, design] of [...far, ['the tallest', tallest()], ['stretched', tallest({ stretched: true })], ['resized with care', CAREFUL]]) {
    const { design: out, notes } = clean(design);
    assert.deepEqual([paths(notes), out.body, out.skins, out.shapes], [[], design.body, design.skins, design.shapes], what);
  }
  // (A skin's own small body only fits what the design has at places a body of that size may have.)
  const worn = clean(plain({ more: { art: art(48, 48), behind: [[63, 63, ['K']]] }, skins: { one: { label: 'One', body: { art: ['KK', 'KK'] } }, two: { label: 'Two' } } }));
  assert.deepEqual([Object.keys(worn.design.skins), paths(worn.notes)], [['two'], ['wrong skins.*']]);
});

// ---------- what it can't do without ----------
test('a head always says how high its top is', () => {
  const head = { cols: [1, 8] }, more = { head, hat: { letters: ['K'], head }, side: { art: art(10, 10), head, hat: { head }, variants: { duck: { head } } }, variants: { duck: { head, hat: { head } } } };
  const { design, notes } = clean(plain({ more })), text = JSON.stringify(design.body);
  assert.deepEqual(notes, []);
  assert.equal((text.match(/"cols":\[1,8\],"top":0/g) || []).length, 7, text);
  assert.equal(clean(plain({ more: {}, skins: { one: { label: 'One', body: { head } } } })).design.skins.one.body.head.top, 0);
});

test('legs in a look, a side view or a skin go when the body has none to give them a color', () => {
  const legs = [2, 6], none = (more, skins) => without(plain({ more, ...(skins && { skins }) }), 'body.legs'), places = design => (JSON.stringify(design).match(/"legs":\[/g) || []).length;
  const all = { side: { art: art(10, 10), legs, variants: { duck: { legs, arms: false } }, left: { art: art(10, 10), variants: { duck: { legs, arms: false } } } }, variants: { duck: { legs, arms: false } } };
  assert.equal(places(clean(plain({ more: all })).design), 4);
  const { design, notes } = clean(none(all));
  assert.deepEqual(paths(notes).sort(), ['wrong body.side.left.variants.*.legs', 'wrong body.side.legs', 'wrong body.side.variants.*.legs', 'wrong body.variants.*.legs']);
  assert.deepEqual([places(design), design.body.variants], [0, { duck: { arms: false } }], 'the looks stay');
  // One wrong place takes the body's legs along, and so those of its looks.
  assert.equal(places(clean(plain({ more: { ...all, legs: { cols: [2, 'x'], color: '#123456' } } })).design), 0);
  for (const [body, gone, left] of [[{ variants: { duck: { legs, arms: false } } }, 'variants.*.legs', { variants: { duck: { arms: false } } }], [{ side: { legs, armRow: 3 } }, 'side.legs', { side: { armRow: 3 } }]]) {
    const skinned = clean(none({ side: { art: art(10, 10) } }, { one: { label: 'One', body } }));
    assert.deepEqual([paths(skinned.notes), skinned.design.skins.one.body], [[`wrong skins.*.body.${gone}`], left]);
  }
});

// ---------- a drawing without a colored square ----------
test('a drawing without a colored square: without its front one there is no design, any other is left out', () => {
  const none = ['....', '....'], hanging = { parts: [{ at: [0, 0], art: ['K'] }] }, eyes = { at: [[1, 0]], style: 'pupil' };
  // Whatever else there would be to see of it.
  for (const more of [{}, { main: 'K' }, { hanging }, { eyes }, { hanging, eyes, behind: [[0, 0, ['KK']]], arms: { row: 1, color: '#123456' } }, { side: { art: art(4, 2) }, variants: { duck: { art: art(4, 2) } } }]) refuses(plain({ more: { art: none, ...more } }), 'drawing');
  refuses(plain({ more: { art: none, main: 'K' }, skins: { one: { label: 'One', body: { art: art(4, 2) } } } }), 'drawing');
  refuses(plain({ more: { art: ['K...', '....'] } }), 'drawing');                  // (and four squares are the least)
  const left = (more, skins) => { const { design, notes } = clean(without(plain({ more: { art: art(4, 2), ...more }, ...(skins && { skins }) }), 'body.legs')); return { ...design, notes: paths(notes) }; };
  const side = left({ side: { art: none, armCol: 1 } });
  assert.deepEqual([side.body.side, side.notes], [undefined, ['wrong body.side']]);
  const sideLook = left({ side: { art: art(4, 2), variants: { flap: { art: none } }, left: { art: none } } });
  assert.deepEqual([sideLook.body.side, sideLook.notes], [{ art: art(4, 2) }, ['wrong body.side.variants', 'wrong body.side.left']]);
  // A look, and with it the idle animation it's a frame of; a drawing for one size; a skin's own drawing.
  const look = left({ variants: { flap: { art: none }, duck: { art: art(4, 1) } }, cycle: { variants: ['', 'flap'], every: 100 }, sized: { '5x2': { art: none } } });
  assert.deepEqual([look.body.variants, look.body.cycle, look.body.sized, look.notes], [{ duck: { art: art(4, 1) } }, undefined, undefined, ['wrong body.variants.*', 'wrong body.sized', 'wrong body.cycle']]);
  const worn = left({}, { one: { label: 'One', body: { art: none } } });
  assert.deepEqual([worn.skins, worn.notes], [{ one: { label: 'One' } }, ['wrong skins.*.body.art', 'wrong skins.*.body']]);
  const hung = left({ hanging: { parts: [{ at: [0, 0], art: ['.'] }] } });
  assert.deepEqual([hung.body.hanging, hung.notes], [undefined, ['wrong body.hanging']]);
  // Of several small ones behind it, or that a skin adds, only the empty ones.
  const few = [[0, 0, ['.']], [1, 0, ['.K']], [2, 0, ['..', '..']]], small = left({ behind: few }, { one: { label: 'One', extra: { front: few } } });
  assert.deepEqual([small.body.behind, small.skins.one.extra, small.notes], [[few[1]], { front: [few[1]] }, ['wrong body.behind.*', 'wrong body.behind.*', 'wrong skins.*.extra.front.*', 'wrong skins.*.extra.front.*']]);
  const held = clean({ ...plain(), items: { flag: { art: ['.'] }, sign: { art: ['K'] } } });
  assert.deepEqual([Object.keys(held.design.items), paths(held.notes)], [['sign'], ['wrong items.*']]);
});

// ---------- files made to do harm ----------
test('each harmful value is refused or left out, and the rest stays', () => {
  for (const [what, changes, comes] of HARMFUL) {
    const design = harm(changes);
    if (typeof comes === 'string') { assert.throws(() => clean(design), e => e instanceof DesignError && e.code === comes, what); continue; }
    const out = clean(design), left = Array.isArray(comes) ? comes.reduce(without, FULL) : harm(comes || {});
    assert.deepEqual(out.design, left, what);
    assert.equal(out.notes.length > 0, comes !== null && !(Object.hasOwn(changes, 'name') && changes.name === undefined), what);
  }
  assert.equal(Object.prototype.art, undefined);
});

test('what isn\'t a design at all', () => {
  for (const input of [undefined, null, 5, '', 'x', true, [], [FULL], () => FULL]) refuses(input, 'damaged');
  for (const input of [{}, { body: null }, { body: [] }, { body: 'x' }, { body: {} }]) refuses(input, 'drawing');
  refuses(JSON.parse('{"__proto__": {"body": {}}, "constructor": {}}'), 'drawing');
});

test('a wrong move gives way to the one of its kind of body', () => {
  const kinds = { legs: {}, noLegs: { legs: undefined }, floats: { legs: { style: 'none', length: 3 } } };
  for (const [kind, more] of Object.entries(kinds)) {
    const { walk, sleep, attack, travel } = MADE_DEFAULTS[kind], { moves } = clean(plain({ more })).design;
    assert.deepEqual(moves, { walk, sleep, attack, ...(kind === 'floats' ? { travel } : {}) }, kind);
    for (const [id, { as, needs = {} }] of Object.entries(MADE_MOVES)) for (const list of ['walk', 'hop', 'sleep', 'attack', 'travel', 'idle']) {
      const many = list === 'travel' || list === 'idle', out = clean(plain({ more, moves: { [list]: many ? [id] : id } })).design.moves[list];
      const can = as.includes(list) && (needs.legs === undefined || needs.legs === (kind === 'legs')) && (needs.floats === undefined || needs.floats === (kind === 'floats')) && Object.keys(needs).every(n => n === 'legs' || n === 'floats');
      assert.equal(many ? !!out?.includes(id) : out === id, can || (!many && id === MADE_DEFAULTS[kind][list]) || (many && kind === 'floats' && list === 'travel' && travel[0] === id), `${id} as ${list}, ${kind}`);
    }
  }
  // A way that only goes down is never the first one of a companion that floats.
  const down = Object.keys(MADE_MOVES).find(id => MADE_MOVES[id].down && MADE_MOVES[id].needs?.floats), { travel } = clean(plain({ more: kinds.floats, moves: { travel: [down] } })).design.moves;
  assert.deepEqual(travel, [MADE_DEFAULTS.floats.travel[0], down]);
  // The kind is that of the drawing as it came, legs that can't be read are none.
  assert.equal(clean(plain({ more: { legs: { cols: 5, color: '#123456' } } })).design.moves.walk, MADE_DEFAULTS.noLegs.walk);
});

test('its shapes: all of them, near the size of its drawings', () => {
  const sizes = FULL.shapes, keeps = shapes => { const { design, notes } = clean({ ...FULL, shapes }); return !!design.shapes && !notes.length; };
  assert.ok(keeps(sizes)); assert.ok(keeps(without(sizes, 'sideLie')));
  for (const key of Object.keys(sizes)) if (key !== 'sideLie') assert.ok(!keeps(without(sizes, key)), key);
  assert.ok(!keeps({ ...sizes, sideLie: 5 })); assert.ok(!keeps([])); assert.ok(!keeps({}));
  const exact = ['normal', 'side'];
  for (const key of Object.keys(sizes)) for (const i of [0, 1]) {
    const as = v => { const shape = [...sizes[key]]; shape[i] = v; return { ...sizes, [key]: shape }; };
    for (const v of [5, 15]) assert.equal(keeps(as(v)), !exact.includes(key), `${key} ${v}`);
    for (const v of [4, 16, 0, -1, 1e9, 10.5, null]) assert.ok(!keeps(as(v)), `${key} ${v}`);
    for (const leg of [0, 5]) assert.ok(keeps({ ...sizes, [key]: [...sizes[key].slice(0, 2), leg] }), `${key} with legs ${leg}`);
    for (const leg of [-1, 6, 1e9, 1.5]) assert.ok(!keeps({ ...sizes, [key]: [...sizes[key].slice(0, 2), leg] }), `${key} with legs ${leg}`);
  }
  // A flat one stays as high as it is, and isn't pressed below three rows.
  const flat = h => { const all = Object.fromEntries(Object.keys(sizes).map(key => [key, [10, h, 2]])); return change(plain({ shapes: all }), 'body.art', art(10, h)); };
  for (const h of [1, 2, 3, 5]) assert.ok(clean(flat(h)).design.shapes, `${h} high`);
  assert.ok(clean(change(flat(5), 'shapes.squash', [10, 3, 0])).design.shapes); assert.ok(!clean(change(flat(4), 'shapes.squash', [10, 2, 0])).design.shapes);
});

// ---------- skins ----------
test('a skin\'s own body is checked as the engine lays it over the design\'s', () => {
  const wear = (body, more = {}) => { const { design, notes } = clean(plain({ letter: 'K', skins: { one: { label: 'One', body, ...more } }, more: { arms: { row: 4, color: '#123456', hand: '#123456', art: art(2, 3), style: 'block' }, side: { art: art(8, 10), armCol: 3 }, head: { cols: [1, 8] }, cycle: { variants: ['', 'duck'], every: 200 }, variants: { duck: { art: art(10, 6) } } } })); return { skin: design.skins?.one, notes: paths(notes) }; };
  // Only its own part comes out, not what it's laid over.
  assert.deepEqual(wear({ side: { armCol: 4 }, arms: { row: 5 } }), { skin: { label: 'One', body: { side: { armCol: 4 }, arms: { row: 5 } } }, notes: [] });
  // null takes a part away, where one can be missing; elsewhere it means nothing.
  for (const body of [{ head: null }, { cycle: null }, { variants: null, cycle: null }, { arms: { art: null } }, { side: { armRow: 5, tail: null } }]) assert.deepEqual(wear(body), { skin: { label: 'One', body }, notes: [] });
  for (const [body, path] of [[{ side: null }, 'side'], [{ arms: null }, 'arms'], [{ legs: null }, 'legs'], [{ eyes: null }, 'eyes'], [{ art: null }, 'art'], [{ side: { art: null } }, 'side.art'], [{ arms: { width: null } }, 'arms.width'], [{ clothesRow: null }, 'clothesRow']]) {
    const { skin, notes } = wear(body);
    assert.deepEqual([skin, notes[0]], [{ label: 'One' }, `wrong skins.*.body.${path}`], path);
  }
  // Its looks replace the design's, whose idle animation then has none: that goes from the skin, and the skin with it.
  assert.equal(wear({ variants: {} }).skin?.body?.cycle, undefined);
  // Its limb is another size than the design's drawing of it.
  assert.equal(wear({ arms: { width: 4 } }).skin?.body?.arms?.art, undefined);
  // Its colors are the design's and its own "colors", not those of a palette in its body.
  assert.deepEqual(wear({ art: art(10, 10, 'z') }, { colors: { z: '#00FF00' } }).skin.body.art, art(10, 10, 'z'));
  assert.deepEqual(wear({ art: art(10, 10, 'z'), palette: { z: '#00FF00' } }), { skin: { label: 'One' }, notes: ['dropped skins.*.body.palette', 'wrong skins.*.body.art', 'wrong skins.*.body'] });
  // What the engine reads of the design alone does nothing there.
  for (const key of ['bob', 'faces', 'gap', 'main', 'keep', 'paint', 'tones', 'opacity', 'kind']) assert.equal(wear({ [key]: FULL.body[key] }).skin.body, undefined, key);
});

test('a skin that a move can\'t be done in goes, not the move', () => {
  const skins = { flat: { label: 'Flat', body: { legs: { style: 'none', length: 3 } } }, red: { label: 'Red' } };
  const { design, notes } = clean(plain({ skins, moves: { walk: 'walk' } }));
  assert.deepEqual([design.moves.walk, Object.keys(design.skins), paths(notes)], ['walk', ['red'], ['wrong skins.*']]);
});

test('a skin has a name, unless it\'s one all companions have', () => {
  const { design, notes } = clean(plain({ skins: { one: {}, gold: {}, black: { off: true }, two: { label: 'Two', off: true }, match: { label: 'Match' }, 'a b': { label: 'A' }, Fine9: { label: '  Fine \u202E ' } } }));
  assert.deepEqual(design.skins, { gold: {}, black: { off: true }, two: { label: 'Two' }, Fine9: { label: 'Fine' } });
  assert.deepEqual(paths(notes), ['wrong skins.*', 'wrong skins.*.off', 'wrong skins.*', 'wrong skins.*']);
});

// ---------- how much ----------
test('at most fifty notes, then one that there are more', () => {
  const many = n => clean({ ...plain(), ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`field${i}`, 1])) }).notes;
  assert.deepEqual(many(LIMITS.notes), Array(LIMITS.notes).fill({ code: 'unknown', path: '*' }));
  for (const n of [LIMITS.notes + 1, 5000]) assert.deepEqual(many(n), [...Array(LIMITS.notes).fill({ code: 'unknown', path: '*' }), { code: 'more', path: '' }]);
});

test('the most of everything', () => {
  const letters = COLOR_LETTERS.slice(0, LIMITS.letters);
  assert.equal(Object.keys(clean(plain({ more: { palette: { K: '#3E8E5A', ...Object.fromEntries([...letters].map(ch => [ch, '#123456'])) } } })).design.body.palette).length, LIMITS.letters);
  refuses(plain({ more: { palette: Object.fromEntries([...COLOR_LETTERS].slice(0, LIMITS.letters + 1).map(ch => [ch, '#123456'])) } }), 'color');
  const looks = n => plain({ more: { variants: Object.fromEntries(Array.from({ length: n }, (_, i) => [`look${i}`, { arms: false }])) } });
  assert.equal(Object.keys(clean(looks(LIMITS.looks)).design.body.variants).length, LIMITS.looks);
  assert.equal(clean(looks(LIMITS.looks + 1)).design.body.variants, undefined);
  // Cells: 43 drawings of 48 x 48, not 44.
  const drawn = n => change(plain({ more: { art: art(48, 48) } }), 'body.variants', Object.fromEntries(Array.from({ length: n - 1 }, (_, i) => [`look${i}`, { art: art(48, 48) }])));
  assert.equal(clean(drawn(43)).notes.length, 0); refuses(drawn(44), 'big');
  // Drawings: 128, not 129. Those of its legs in the side view count one by one: with 116 others, twelve.
  const variants = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`look${i}`, { art: art(4, 4) }])), legs = { style: 'block', cols: [0, 2], width: 1, length: 2, color: '#123456', sideArt: Array.from({ length: 12 }, () => ['K', 'K']) };
  const many = n => plain({ more: { art: art(4, 4), variants: variants(48), legs, side: { art: art(4, 4), variants: variants(48) } }, skins: { one: { label: 'One', body: { variants: variants(n - 98) } } } });
  assert.deepEqual(clean(many(116)).notes, []); assert.deepEqual(clean(many(116)).design.body.legs, legs); refuses(many(117), 'big');
  // A drawing for one size counts with all it fills: one square for 72 x 72 is 5,184.
  const thin = [...art(48, 1), ...art(48, 47, '.')], wide = [72, 72, 1], shapes = { ...Object.fromEntries(['stretch', 'tall', 'lie', 'side', 'sideSquash', 'lean'].map(key => [key, [48, 48, 1]])), normal: [48, 48, 1], squash: wide };
  const filled = (size, behind) => plain({ shapes, more: { art: thin, sized: { [size]: { art: ['K'] } }, behind: [[0, 0, art(48, behind)]] } });
  assert.deepEqual(clean(filled('72x72', 10)).notes, []); refuses(filled('72x72', 40), 'big');
  assert.deepEqual(clean(filled('75x72', 40)).notes, [], 'one it never gets isn\'t drawn');
  // A look from the front counts with its own drawing: 2,304 squares, behind it one patch of as many, or two.
  const look = patches => plain({ more: { art: thin, variants: { a: { art: art(48, 48) } }, behind: Array(patches).fill([0, 0, art(48, 48)]) } });
  assert.deepEqual(clean(look(1)).notes, []); refuses(look(2), 'big');
  assert.deepEqual(clean(change(look(2), 'body.variants', undefined)).notes, [], 'without the look it fits');
  const worn = clean({ ...change(look(2), 'body.variants', undefined), skins: { one: { label: 'One', body: { variants: { a: { art: art(48, 48) } } } }, two: { label: 'Two' } } });
  assert.deepEqual(Object.keys(worn.design.skins), ['two']);
  // Steps of an idle animation, in all skins together.
  const steps = (n, skins) => clean(largest({ letters, steps: n, skins })), few = steps(2, 24), long = steps(48, 2);
  assert.ok(few.design.body.cycle && Object.keys(few.design.skins).length, JSON.stringify(few.notes));
  assert.ok(!long.design.body.cycle && long.notes.some(n => n.code === 'limit' && n.path === 'body.cycle'));
  for (const design of ours) try { assert.ok(!clean(design).notes.some(n => n.code === 'limit'), design.id); } catch (e) { if (!(e instanceof DesignError)) throw e; }
});

test('a file made to be slow is read in no time', t => {
  const letters = COLOR_LETTERS.slice(0, LIMITS.letters), many = (n, value) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, value]));
  const slow = {
    'the largest': largest({ letters }), 'the longest animation': largest({ letters, steps: 48 }),
    'fields nobody knows': { ...plain(), ...many(20000, 1), body: { ...plain().body, ...many(20000, 1) } },
    'a palette without end': plain({ more: { palette: { K: '#123456', ...many(20000, '#123456') } } }),
    'hanging parts without end': plain({ more: { hanging: { parts: Array(125000).fill(0) } } }), 'skins without end': plain({ skins: many(9000, { label: 'One' }) }), 'emitters without end': plain({ more: { aura: Array(9000).fill({ colors: ['@K'], every: 100 }) } }),
    'a row without end': change(plain(), 'body.art', Array(3).fill('K'.repeat(80000))), 'a name without end': { ...plain(), name: ' '.repeat(250000), about: 'a '.repeat(120000) },
    'small looks everywhere': plain({ more: { art: art(48, 48), behind: Array(4).fill([-16, -16, ['K']]), variants: many(48, { arms: false, behind: [[-16, 0, ['K']]] }), side: { art: ['K'], variants: many(48, { eyes: [[0, 0]] }), left: { art: ['K'], variants: many(48, { legs: [0] }) } } },
      skins: many(24, { label: 'S', extra: { front: Array(16).fill([1, 1, ['K']]), side: Array(16).fill([0, 0, ['K']]) }, body: { art: ['KK', 'KK'], neck: { head: [[0, 1, 1]], pivot: [0, 0], turn: 90, drop: 16 } } }) }),
    'skins that change everything': { ...FULL, skins: Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`s${i}`, { label: 'S', colors: Object.fromEntries([...letters].map(ch => [ch, '#123456'])), body: { variants: Object.fromEntries(Array.from({ length: 48 }, (_, k) => [`l${k}`, { eyes: [[1e9, 1]], legs: [1, 'x'], arms: 0, behind: [[0, 0, 5]] }])), cycle: { variants: ['l1'], every: 100 }, arms: { art: ['K'], width: 1e9 }, side: { left: { arm: 5 } } } }])) },
  };
  for (const [what, design] of Object.entries(slow)) {
    const text = JSON.stringify(design), times = [];
    assert.ok(text.length < 1024 * 1024, what);
    for (let i = 0; i < 5; i++) { const input = JSON.parse(text), start = process.cpuUsage(); try { clean2(input); } catch (e) { assert.ok(e instanceof DesignError, `${what}: ${e.stack}`); } const { user, system } = process.cpuUsage(start); times.push((user + system) / 1000); }
    t.diagnostic(`${what}: ${times.map(ms => ms.toFixed(1)).join(', ')} ms`);
    assert.ok(Math.min(...times) < 50, `${what}: ${Math.min(...times).toFixed(1)} ms`);
  }
});
const clean2 = design => cleanDesign(design, { made: true });      // (without freezing it first, which takes longer than the check)
