// The check every design from outside goes through (engine/design-check.js): our own designs come out as
// they are, each field of a made one is kept in its range and left out beyond it, and files made to do
// harm don't. What comes out of those is used by the real engine in tools/design-use.test.mjs.
//   node --test tools/design-check.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { cleanDesign, DesignError, LIMITS, NAMES, NEEDS, COLOR_LETTERS, KEPT_LETTERS, MOVE_LETTERS } from '../engine/design-check.js';
import { MADE_MOVES, MADE_DEFAULTS } from '../engine/made-moves.js';
import { ACTIONS, ALWAYS, can } from '../engine/catalog.js';
import { clickable } from '../engine/clickable.js';
import { OUTFITS } from '../engine/outfits.js';
import { LIMITS as FILE, readKept } from '../engine/made-file.js';
import { lookFor } from '../engine/skins.js';
import { BITE, CAREFUL, DANCE, FAR_OUT, FULL, HARMFUL, LEGS, PLAYED, SWAY, WALK, art, change, frozen, get, harm, largest, manyPictures, plain, tallest } from './lib/hostile-designs.mjs';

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
    try { once = clean(design).design; } catch (e) { assert.ok(e instanceof DesignError, `${design.id}: ${e.stack}`); continue; }   // (Clawd has no drawing, two use letters only ours have, one has too many drawings)
    const { design: twice, notes } = clean(once);
    assert.deepEqual([twice, notes], [once, []], design.id);
  }
});

test('what only our own designs can have: signs as letters, a part that stays level, more drawings than a file may hold', () => {
  const design = plain(), look = design.body.art, letter = look.join('').match(/[^.]/)[0], signs = look.map(row => row.replaceAll(letter, '['));
  refuses({ ...design, body: { ...design.body, art: signs, palette: { ...design.body.palette, '[': '#112233' } } }, 'drawing');
  const level = { at: [1, 1], turns: [letter] }, one = { ...design, body: { ...design.body, level } };
  assert.deepEqual([clean(one).design.body.level, cleanDesign(one, { made: false }).design.body.level], [undefined, level]);
  const many = { ...design, skins: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`s${i}`, { label: 'S', body: { variants: Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`l${k}`, { art: look.map(row => row) }])) } }])) };
  refuses(many, 'big');
  assert.deepEqual(cleanDesign(many, { made: false }).notes, []);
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

// File basketball was two switches once. A companion that somebody made while it was has them, on or off.
test('the old switches of file basketball pass, and mean nothing', () => {
  for (const on of [true, false]) {
    const does = { 'basketball.throw': on, 'basketball.catch': on, nap: false }, one = ours.find(d => d.id === 'terminal'), { design, notes } = clean({ ...one, does });
    assert.deepEqual([design.does, paths(notes).filter(note => note.includes('does'))], [does, []]);
    assert.deepEqual(['basketball.throw', 'basketball.catch', 'nap'].map(id => can({ design }, id)), [true, false, false], `both ${on}`);   // (it has arms, and doesn't open up)
  }
});

test('the names written down in the check are the engine\'s', async () => {
  await import('./live-runtime.mjs');                       // (sets up a page without a browser)
  const { SKINS } = await import('../engine/skins.js'), { ITEMS } = await import('../engine/props.js');
  const rig = readFileSync(new URL('../engine/rig.js', import.meta.url), 'utf8'), skins = readFileSync(new URL('../engine/skins.js', import.meta.url), 'utf8');
  assert.deepEqual(NAMES.shared, Object.keys(SKINS));
  assert.deepEqual(NAMES.items, Object.keys(ITEMS));
  assert.deepEqual(NAMES.hats, Object.keys(OUTFITS.head));
  assert.deepEqual(NAMES.actions, [...ACTIONS, ...ALWAYS].map(a => a.id));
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
range('items.shield.grip.0', -4, 7, { gone: 'items.shield.grip' }); range('items.shield.grip.1', -4, 7, { gone: 'items.shield.grip', whole: false });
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
range('body.opacity.p', 0.1, 1, { step: 0.05, whole: false });   // (not w, which its whole body turns into as its eyes go right)
kinds('body.opacity', [5, [], null, { Q: 0.5 }, { constructor: 0.5 }]);
range('body.bob.0', 0, 4, { step: 0.5, whole: false, gone: 'body.bob' }); range('body.bob.1', 500, 10000, { whole: false, gone: 'body.bob' });
kinds('body.bob', [[1], 1, null, '1', [5, 0]]);
kinds('body.faces', ['left', 5, null, true]);
place('body.clothesRow');
// (A list, also of one: moves of others read its first. One of ours may say a single point.)
for (const path of ['body.mouths', 'body.side.mouths']) { right.push([path, [[-PLACE, 0.5], [9 + PLACE, 9]]]); kinds(path, [[4, 6], 5, null, {}, [], [[4]], [[4, 6, 1]], [['4', 6]], [[4, 100]], [null], 'mouth']); }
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
  kinds(`${look}.hanging`, [true, null, 0, {}, { parts: [] }]);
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

// ---------- animations of its own ----------
// Whatever is wrong with one, or with one of its pictures: all of it goes, with a note, and nothing else.
const withoutPlay = id => { const left = looks => Object.fromEntries(Object.entries(looks).filter(([key]) => !key.startsWith(id))); return harm({ plays: PLAYED.plays.filter(play => play.id !== id), 'body.variants': left(PLAYED.body.variants), 'body.side.variants': left(PLAYED.body.side.variants) }, PLAYED); };
const wrongPlay = (id, path, value) => {
  const say = `${path} = ${JSON.stringify(value)?.slice(0, 80)}`, { design, notes } = clean(change(PLAYED, path, value));
  assert.deepEqual(design, withoutPlay(id), say);
  assert.ok(paths(notes).includes('wrong plays.*') && notes.every(n => /^(plays|body\.(side\.)?variants)\.\*$/.test(n.path)), `${say}: ${paths(notes)}`);
};
const rightPlay = (path, value) => { const design = change(PLAYED, path, value), out = clean(design); assert.deepEqual([paths(out.notes), out.design], [[], design], `${path} = ${JSON.stringify(value).slice(0, 80)}`); };
const BAD_NUMBERS = ['5', null, [5], {}, true, JSON.parse('1e999'), JSON.parse('-1e999'), 1e9, -1];

test('animations of its own come out whole', () => {
  const { design, notes } = clean(PLAYED);
  assert.deepEqual([notes, design], [[], PLAYED]);
  assert.deepEqual(clean({ ...plain(), plays: [] }).design.plays, []);
  assert.equal(clean(plain()).design.plays, undefined);
  assert.deepEqual(paths(cleanDesign({ ...ours[0], plays: [] }, { made: false }).notes), ['dropped plays'], 'none of ours has any in its file');
});

test('each field of an animation: wrong, out of its range or missing, and it is left out whole', () => {
  PLAYED.plays.forEach(({ id, as, view, steps }, i) => {
    const at = `plays.${i}`, [first] = steps, more = look => [...steps, [look, 100]];
    for (const v of [5, null, [], {}, 'play']) wrongPlay(id, at, v);
    for (const v of [...PATTERNS, 'my-', 'my-7hq2m0c4ztp', 'my-7HQ2M0C4ZTPE', 'my-7hq2m0c4ztpee', undefined]) wrongPlay(id, `${at}.id`, v);
    for (const v of [...PATTERNS, 'jump', 'fly', 'Walk', undefined, ...['walk', 'idle', 'attack'].filter(other => other !== as)]) wrongPlay(id, `${at}.as`, v);   // (each wants a number that this one hasn't)
    for (const v of [...PATTERNS, 'back', 'left', view === 'side' ? 'front' : 'side', undefined]) wrongPlay(id, `${at}.view`, v);
    for (const v of [0, 1, 'yes', null, [true]]) wrongPlay(id, `${at}.back`, v);
    assert.deepEqual(clean(change(PLAYED, `${at}.back`, false)), clean(change(PLAYED, `${at}.back`, undefined)), 'only forwards, as without it');
    for (const v of [5, null, [], {}, 'x', [first, null], [first, first[0]], [first, [...first, 1]], [first, [first[0]]], more('duck'), more('flap'), more(''), more(null), more('my-nothere00001-0'), more('__proto__'), more('constructor'),
      more(`${id}-7`), more(`${id}-00`), more(`${id}-24`), more(`${id}-`), more(`${id}-x`), more(`${id}-0 `), Array(25).fill([first[0], 80]), undefined]) wrongPlay(id, `${at}.steps`, v);
    for (const v of [79, 5001, 100.5, ...BAD_NUMBERS]) wrongPlay(id, `${at}.steps.1.1`, v);
    rightPlay(`${at}.steps.1.1`, 80); rightPlay(`${at}.steps`, Array.from({ length: 24 }, (_, n) => [steps[n % 2][0], 80]));
    for (const v of [5, null, '', ' \u202E ', undefined]) assert.deepEqual(clean(change(PLAYED, `${at}.label`, v)).design, change(PLAYED, `${at}.label`, 'Unnamed'), `label ${v}`);
    for (const look of new Set(steps.map(([name]) => name))) {
      const all = view === 'side' ? 'body.side.variants' : 'body.variants', pic = `${all}.${look}`, { art: rows } = get(PLAYED, all)[look], w = rows[0].length, h = rows.length;
      for (const v of [5, null, [], {}, undefined]) wrongPlay(id, pic, v);
      // (Nothing to see in it, or of another size than the others.)
      for (const v of [...DRAWINGS, art(w, h, '.'), [...art(w, h - 1, '.'), `KKK${'.'.repeat(w - 3)}`], art(w, h + 1), art(w + 2, h), undefined]) wrongPlay(id, `${pic}.art`, v);
      for (const v of [true, null, 0, undefined]) { wrongPlay(id, `${pic}.arms`, v); wrongPlay(id, `${pic}.hanging`, v); if (view === 'side') wrongPlay(id, `${pic}.tail`, v); }
      for (const v of [[1], null, {}, 'x', false, undefined]) wrongPlay(id, `${pic}.legs`, v);
      for (const v of [5, null, {}, [[1]], [[-1, 0]], [[w, 0]], [[0, h]], Array(9).fill([1, 1])]) wrongPlay(id, `${pic}.eyes`, v);
      for (const v of [5, null, [], {}, { cols: [3, 2] }, { cols: [1, 99] }, { cols: [1, 2], top: 99 }]) wrongPlay(id, `${pic}.head`, v);
      rightPlay(`${pic}.eyes`, []); rightPlay(`${pic}.eyes`, [[0, 0], [w - 1, h - 1]]);
      // What no picture has goes by itself.
      for (const [field, v] of [['behind', [[0, 0, ['K']]]], ['neck', {}], ['hat', { head: { cols: [1, 2] } }], ['beak', [1, 1]], ['nothere', 5], ...(view === 'side' ? [] : [['tail', false]])]) {
        const out = clean(change(PLAYED, `${pic}.${field}`, v));
        assert.deepEqual([out.design, paths(out.notes)], [PLAYED, ['unknown plays.*.*']], `${pic}.${field}`);
      }
    }
  });
  for (const v of [1.9, 96.1, ...BAD_NUMBERS, undefined]) wrongPlay(WALK, 'plays.0.stride', v);
  for (const v of [0, 21, 1.5, ...BAD_NUMBERS, undefined]) wrongPlay(DANCE, 'plays.1.times', v);
  for (const v of [2, 0.5, 23, 24, ...BAD_NUMBERS, undefined]) wrongPlay(BITE, 'plays.2.hit', v);
  for (const [path, v] of [['plays.0.stride', 2], ['plays.0.stride', 96], ['plays.1.times', 1], ['plays.1.times', 20], ['plays.2.hit', 0]]) rightPlay(path, v);
  wrongPlay(WALK, 'plays.0.steps', PLAYED.plays[0].steps.slice(0, 1));
  // A number that only another kind has, and a field nobody knows (in which skins one of ours rests is never in a file).
  for (const [i, field, v, note] of [[1, 'stride', 4, 'dropped plays.*.stride'], [1, 'hit', 1, 'dropped plays.*.hit'], ...[1, 3].flatMap(i => [[i, 'notIn', ['original'], 'unknown plays.*.*'], [i, 'nothere', 1, 'unknown plays.*.*']]),
    ...[['stride', 4], ['times', 3], ['hit', 0]].map(([field, v]) => [3, field, v, `dropped plays.*.${field}`])]) {
    const out = clean(change(PLAYED, `plays.${i}.${field}`, v));
    assert.deepEqual([out.design, paths(out.notes)], [PLAYED, [note]]);
  }
});

test('how long an animation takes, there and back', () => {
  const steps = ms => PLAYED.plays[1].steps.map(([look]) => [look, ms]);
  // Three pictures there and back are four, five times: 20 seconds at most.
  rightPlay('plays.1', { ...PLAYED.plays[1], times: 5, steps: steps(1000) });
  wrongPlay(DANCE, 'plays.1', { ...PLAYED.plays[1], times: 5, steps: steps(1001) });
  const { back, ...once } = PLAYED.plays[1];
  rightPlay('plays.1', { ...once, times: 5, steps: steps(1333) });
  // An attack takes 10 seconds at most.
  const bite = ms => ({ ...PLAYED.plays[2], back: true, steps: [0, 1, 0].map(n => [`${BITE}-${n}`, ms]) });
  rightPlay('plays.2', bite(2500)); wrongPlay(BITE, 'plays.2', bite(2501));
  // A dance 8 seconds, there and back.
  const sway = ms => ({ ...PLAYED.plays[3], steps: [0, 1, 0].map(n => [`${SWAY}-${n}`, ms]) });
  rightPlay('plays.3', sway(2000)); wrongPlay(SWAY, 'plays.3', sway(2001));
});

// A design with one animation of `n` pictures of w x h, and what else is said about it.
const playing = (as, view, [w, h], { more = {}, n = 2, id = 'my-000000000001', play = {}, letter = 'K', ...rest } = {}) => {
  const looks = Object.fromEntries(Array.from({ length: n }, (_, i) => [`${id}-${i}`, { art: art(w, h, letter), arms: false, legs: [], hanging: false, ...(view === 'side' && { tail: false }) }]));
  const base = JSON.parse(JSON.stringify(plain({ more: { side: { art: art(8, 10) }, ...more }, ...rest })));
  if (view === 'side') base.body.side = { ...base.body.side, variants: { ...base.body.side?.variants, ...looks } }; else base.body.variants = { ...base.body.variants, ...looks };
  return { ...base, plays: [{ id, label: 'One', as, view, ...{ walk: { stride: 3 }, idle: { times: 1 }, attack: { hit: 0 } }[as], steps: Object.keys(looks).map(look => [look, 100]), ...play }] };
};
const HOVERS = { legs: { style: 'none', length: 3 } };

test('an animation fits the body: its kind, its side view, and where its middle is', () => {
  const plays = design => { const out = clean(design); assert.equal(!!out.design.plays?.length, !out.notes.length); assert.equal(JSON.stringify(out.design).includes('my-'), !!out.design.plays?.length, 'none of its pictures stays without it'); return out.design.plays?.length ?? 0; };
  for (const [as, view, size, more, fits] of [
    ['walk', 'front', [10, 10], {}, 1], ['walk', 'front', [10, 10], HOVERS, 0], ['walk', 'front', [10, 10], { legs: undefined }, 1], ['fly', 'front', [10, 10], {}, 0],
    // As wide in odd or even as the main drawing of its view, up to 48 x 48.
    ['sleep', 'front', [11, 10], {}, 0], ['sleep', 'front', [48, 48], {}, 1], ['sleep', 'front', [50, 10], {}, 0], ['sleep', 'front', [10, 49], {}, 0], ['sleep', 'side', [12, 3], {}, 1], ['sleep', 'side', [12, 3], { side: { art: art(9, 10) } }, 0], ['sleep', 'side', [13, 3], { side: { art: art(9, 10) } }, 1],
    // Up in the air exactly as large.
    ['fly', 'front', [10, 10], HOVERS, 1], ['fly', 'front', [12, 10], HOVERS, 0], ['fly', 'front', [10, 11], HOVERS, 0], ['fly', 'side', [8, 10], HOVERS, 1], ['fly', 'side', [10, 10], HOVERS, 0],
    // Without a side view there's nothing it could stand for.
    ['sleep', 'side', [10, 10], { side: undefined }, 0],
  ]) assert.equal(plays(playing(as, view, size, { more })), fits, `${as}, ${view}, ${size}, ${JSON.stringify(more).slice(0, 60)}`);
});

test('how many: one of each kind, twelve for now and then and twelve dances, sixteen in all, one with an id, as many looks as before', () => {
  const join = designs => designs.reduce((all, one) => ({ ...all, plays: [...all.plays, ...one.plays], body: { ...all.body, variants: { ...all.body.variants, ...one.body.variants } } }));
  const many = (as, n, from = 0, pictures = 2) => Array.from({ length: n }, (_, i) => playing(as, 'front', [10, 10], { id: `my-${String(from + i).padStart(12, '0')}`, n: pictures }));
  const kept = design => { const { design: out, notes } = clean(design); const looks = Object.keys(out.body.variants || {}).filter(key => key.startsWith('my-')); assert.deepEqual(new Set(looks), new Set((out.plays || []).flatMap(p => p.steps.map(([look]) => look)))); return [out.plays?.length ?? 0, paths(notes)]; };
  assert.deepEqual(kept(join([...many('sleep', 2), ...many('walk', 2, 2)])), [2, ['limit plays.*', 'limit plays.*']]);
  assert.deepEqual(kept(join([...many('idle', 12), ...many('sleep', 1, 12), ...many('attack', 1, 13)])), [14, []]);
  assert.deepEqual(kept(join(many('idle', 13))), [12, ['limit plays.*']]);
  assert.deepEqual([kept(join(many('dance', 12))), kept(join(many('dance', 13))), kept(join([...many('dance', 4), ...many('idle', 12, 4)]))], [[12, []], [12, ['limit plays.*']], [16, []]]);
  assert.deepEqual(kept(join([...many('idle', 14), ...many('sleep', 2, 14), ...many('walk', 1, 16)])), [13, ['limit plays', ...Array(3).fill('limit plays.*')]], 'of more than sixteen the first ones');
  assert.deepEqual(kept(join(many('idle', 5, 0, 12))), [4, ['limit plays.*']], '48 looks');
  const one = playing('idle', 'front', [10, 10]);
  assert.deepEqual(kept({ ...one, plays: [one.plays[0], { ...one.plays[0], label: 'Two' }] }), [1, ['wrong plays.*']]);
  assert.deepEqual(clean({ ...one, plays: [one.plays[0], { ...one.plays[0], label: 'Two' }] }).design.plays[0].label, 'One');
  // Not a list at all: the design stays, without any of them.
  for (const plays of [5, null, {}, 'x']) assert.deepEqual(kept({ ...one, plays }), [0, ['wrong plays']]);
});

test('a look with the name of a picture that no animation has goes, wherever it is', () => {
  const lost = 'my-lost00000001-0', look = { art: art(10, 10), arms: false, legs: [], hanging: false };
  for (const path of [`body.variants.${lost}`, `body.side.variants.${lost}`, `body.side.left.variants.${lost}`]) {
    const { design, notes } = clean(change(PLAYED, path, look));
    assert.deepEqual([design, paths(notes)], [PLAYED, [`wrong ${path.replace(lost, '*')}`]]);
  }
  // Nor can a skin have one, or an idle animation show it.
  const worn = clean(change(PLAYED, 'skins.robin.body.variants', { [`${DANCE}-0`]: look, flap: { arms: false } }));
  assert.deepEqual([Object.keys(worn.design.skins.robin.body.variants), paths(worn.notes)], [['flap'], ['wrong skins.*.body.variants.*']]);
  assert.equal(clean(change(PLAYED, 'body.cycle.variants', [`${DANCE}-0`])).design.body.cycle, undefined);
  assert.equal(clean(change(PLAYED, 'body.eyes.wide', `${DANCE}-0`)).design.body.eyes.wide, undefined);
});

test('an animation that is left out costs the others nothing', () => {
  // Two of 24 pictures of 48 x 48 are more than a design may have, one isn't.
  const one = (id, more = {}) => playing('idle', 'front', [48, 48], { id, n: 24, play: { steps: Array.from({ length: 24 }, (_, i) => [`${id}-${i}`, 80]) }, ...more });
  const A = 'my-00000000000a', B = 'my-00000000000b', both = (a, b) => ({ ...a, plays: [...a.plays, ...b.plays], body: { ...a.body, variants: { ...a.body.variants, ...b.body.variants } } });
  const good = one(B), kept = design => clean(design).design.plays?.map(({ id }) => id);
  assert.deepEqual(kept(good), [B]);
  assert.throws(() => clean(both(one(A), good)), { code: 'big' });
  // Left out as it's read, at its last picture.
  const bad = one(A);
  bad.body.variants[`${A}-23`].head = { cols: [2, 1], top: 0 };
  assert.deepEqual([kept(both(bad, good)), kept(both(good, bad))], [[B], [B]]);
  // Left out at the end, since a skin hides it.
  const hidden = one(A, { letter: 'q', more: { palette: { K: '#3E8E5A', q: '#445566' } } });
  assert.deepEqual(kept({ ...both(hidden, good), skins: { faint: { label: 'Faint', colors: { q: '#11223308' } } } }), [B]);
});

// q and r are painted, and t can't be seen.
const HIDES = { K: '#3E8E5A', q: '#445566', r: '#665544', t: '#44556600' }, NONE_DRAWN = { style: 'none', at: [] };
const hiding = {
  'eyes shut': { eyes: { ...NONE_DRAWN, closed: { q: 't', r: 't' } } },
  'eyes to the left': { eyes: { ...NONE_DRAWN, gaze: { left: { q: 't', r: 't' } } } },
  'eyes to the right': { eyes: { ...NONE_DRAWN, gaze: { right: { q: 't', r: 't' } } } },
  'a blink while it looks aside': { eyes: { ...NONE_DRAWN, closed: { q: 't' }, gaze: { left: { r: 't' } } } },
  'a light that blinks': { blink: { letter: 'q', off: 't', period: 10000 }, eyes: { ...NONE_DRAWN, closed: { r: 't' } } },
  'a light that flickers': { flicker: { every: 100, frames: [{ q: 'K' }, { q: 't', r: 't' }] } },
  'one change after another': { blink: { letter: 'q', off: 'K', period: 10000 }, eyes: { ...NONE_DRAWN, closed: { K: 'r' } }, flicker: { every: 100, frames: [{ r: 't' }] } },
  'a hat that comes off': { hat: { letters: 'qr', head: { cols: [1, 3], top: 0 } } },
  'letters that change places when it is mirrored': { reads: ['qt'], eyes: { ...NONE_DRAWN, closed: { r: 't' } } },
};
for (const [how, more] of Object.entries(hiding)) test(`a picture that can vanish isn't kept: ${how}`, () => {
  const kept = (rows, body, skins) => {
    const design = playing('attack', 'side', [10, 10], { more: { art: art(10, 10, 'm'), palette: { ...HIDES, m: '#112233' }, eyes: NONE_DRAWN, ...body }, skins });
    for (const [look] of design.plays[0].steps) design.body.side.variants[look].art = rows;
    return clean(design).design.plays?.length ?? 0;
  };
  const vanishes = [...art(10, 5, 'q'), ...art(10, 5, 'r')], stays = [...vanishes.slice(1), 'qqqKKKKqqq'], worn = { shy: { label: 'Shy', body: more } };
  // (Where K itself becomes r on the way, nothing stays.)
  const steady = how === 'one change after another' ? 0 : 1;
  assert.deepEqual([kept(vanishes, {}), kept(vanishes, more), kept(stays, more)], [1, 0, steady]);
  assert.deepEqual([kept(vanishes, {}, worn), kept(stays, {}, worn)], [0, steady], 'in a skin');
});

test('a design whose whole drawing vanishes for a moment is refused, and a skin in which it does is left out', () => {
  const made = (rows, more, skins) => clean(plain({ more: { art: rows, palette: HIDES, eyes: NONE_DRAWN, ...more }, skins })).design;
  const all = [...art(10, 5, 'q'), ...art(10, 5, 'r')], most = [...all.slice(1), 'qqqKKKKqqq'];
  for (const [how, more] of Object.entries(hiding)) {
    if (how === 'a hat that comes off') { assert.ok(made(all, more), 'another hat is there in its place'); continue; }
    refuses(plain({ more: { art: all, palette: HIDES, eyes: NONE_DRAWN, ...more } }), 'drawing');
    assert.deepEqual(Object.keys(made(all, {}, { shy: { label: 'Shy', body: more }, calm: { label: 'Calm' } }).skins), ['calm'], how);
    if (how !== 'one change after another') assert.deepEqual(Object.keys(made(most, more, { calm: { label: 'Calm' } }).skins), ['calm'], `${how}: four squares stay`);
  }
});

// All of the picture is q, and what `more` and `skins` add decides how opaque that is drawn.
const keeps = (more, skins) => {
  const design = playing('attack', 'side', [10, 10], { letter: 'q', more: { palette: HIDES, eyes: NONE_DRAWN, ...more }, skins });
  return (clean(design).design.plays?.length ?? 0) === 1;
};
const fades = { label: 'Fades', body: { blink: { letter: 'q', off: 't', period: 10000 } } };

test('a see-through letter that a shared skin leaves as it is hides a picture there, one that it colors does not', () => {
  assert.equal(keeps({}, { red: fades }), true, 'red paints it');
  assert.equal(keeps({ keep: ['t'] }, { red: fades }), false, 'every skin keeps it');
  assert.equal(keeps({ paint: ['K', 'q'] }, { red: fades }), false, 'it is not among what is painted');
});

test('a picture shows if it is opaque enough to be clicked', () => {
  const place = { x: 0, y: 0, lift: 0, s: 4, rot: 0, pivot: 0, floor: Infinity, reach: Infinity }, shown = [0.1, 0.2, 0.24, 0.25, 0.26, 0.8, 1];
  const clicked = q => clickable([[0, 0, '@q']], lookFor(plain({ more: { palette: HIDES, opacity: { q } } })), 0, place).parts.length > 0;
  assert.deepEqual(shown.map(q => keeps({ opacity: { q } })), shown.map(clicked));
  assert.deepEqual(shown.map(clicked), [false, false, false, true, true, true, true]);
  assert.deepEqual([keeps({}, { mist: { label: 'Mist', opacity: { q: 0.2 } } }), keeps({ opacity: { q: 0.2 } }, { solid: { label: 'Solid', opacity: {} } })], [false, false], 'in the design and in each skin');
});

test('how opaque a letter is said to be counts in place of what its own color says', () => {
  assert.equal(keeps({ blink: fades.body.blink }), false);
  assert.equal(keeps({ blink: fades.body.blink, opacity: { t: 0.8 } }), true);
});

test('one of ours keeps its own drawing as a picture, whatever its eyes and lights do', () => {
  let some = 0;
  for (const { plan, ...design } of ours) {
    if (!design.body.art) continue;
    const look = 'my-000000000001-0', body = { ...design.body, variants: { ...design.body.variants, [look]: { art: design.body.art, arms: false, legs: [], hanging: false } } };
    let got;
    try { got = clean({ ...design, body, plays: [{ id: look.slice(0, -2), label: 'One', as: 'sleep', view: 'front', steps: [[look, 100]] }] }).design; } catch (e) { assert.ok(['drawing', 'big'].includes(e.code), `${design.id}: ${e.stack}`); continue; }
    assert.equal(got.plays?.length, 1, design.id);
    some++;
  }
  assert.ok(some > 100, `${some} of them`);
});

test('an animation can be seen in every skin, and isn\'t too much to draw in any', () => {
  const skins = { faint: { label: 'Faint', colors: { q: '#11223308' } }, fine: { label: 'Fine', colors: { q: '#112233' } } }, more = { palette: { K: '#3E8E5A', q: '#445566' } };
  const design = playing('idle', 'front', [10, 10], { letter: 'q', more, skins });
  assert.deepEqual([clean(design).design.plays, paths(clean(design).notes)], [undefined, ['wrong plays.*']]);
  assert.deepEqual(Object.keys(clean(design).design.skins), ['faint', 'fine'], 'the skin stays');
  assert.equal(clean({ ...design, skins: { fine: skins.fine } }).design.plays.length, 1);
  assert.equal(clean(playing('idle', 'front', [10, 10], { letter: 'q', more: { ...more, opacity: { q: 0.1 } } })).design.plays, undefined);
  // A skin with looks of its own doesn't have the pictures: it rests there.
  assert.equal(clean({ ...design, skins: { faint: { ...skins.faint, body: { variants: { flap: { arms: false } } } } } }).design.plays.length, 1);
  // Its squares count with what the skin adds.
  const lots = { label: 'Lots', extra: { front: Array(2).fill([0, 0, art(48, 48)]) } }, big = playing('idle', 'front', [48, 48], { skins: { lots } });
  assert.deepEqual([clean(big).design.plays, clean(big).design.skins], [undefined, { lots }]);
  assert.equal(clean({ ...big, skins: { lots: { ...lots, extra: { front: lots.extra.front.slice(1) } } } }).design.plays.length, 1);
});

test('what comes out with animations comes out the same again', () => {
  for (const path of ['plays.0.id', 'plays.1.steps', 'body.palette.w', 'body.legs', 'body.side', 'body.variants', 'skins.robin.colors', 'plays.1.label', 'body.side.art']) for (const v of [undefined, null, 5]) {
    let once;
    try { once = clean(change(PLAYED, path, v)).design; } catch (e) { assert.ok(e instanceof DesignError); continue; }
    const twice = clean(once);
    assert.deepEqual([twice.design, paths(twice.notes)], [once, []], `${path} = ${v}`);
  }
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

// What each letter can be drawn as is worked out once, not for every picture in every skin again (that took 15 seconds).
for (const own of [false, true]) test(`a file with many pictures, whose letters can all be drawn as many others, is read quickly${own ? ', with lids of its own in each' : ''}`, t => {
  const letters = [...COLOR_LETTERS].slice(0, LIMITS.letters), made = manyPictures(letters), pictures = [made.body, made.body.side].flatMap(({ variants }) => Object.values(variants));
  if (own) pictures.forEach((look, n) => { look.lids = Object.fromEntries(letters.slice(n % 64, n % 64 + 64).map((ch, i) => [ch, letters[(i + n + 1) % letters.length]])); });
  const text = JSON.stringify({ format: 'companion', version: 1, design: { id: 'my-000000000001', ...made } }), times = [];
  assert.ok(new TextEncoder().encode(text).length < FILE.file);
  // (The best of three, by its own time, on a busy computer too. Once is enough when it's quick. Lids are asked about anew for each picture that has them.)
  const most = own ? 2000 : 300;                               // (a slow machine at GitHub needs up to 1100)
  while (times.length < 3 && !(Math.min(...times) < most)) {
    const start = process.cpuUsage(), { design } = readKept(text, { id: 'my-000000000001' }), { user, system } = process.cpuUsage(start);
    times.push((user + system) / 1000);
    assert.deepEqual([design.plays.length, Object.keys(design.skins).length], [4, 24]);   // (all of it was looked at)
  }
  t.diagnostic(`${times.map(ms => ms.toFixed(1)).join(', ')} ms`);
  assert.ok(Math.min(...times) < most, `${Math.min(...times).toFixed(1)} ms`);
});
