// What may be in a skin or an animation somebody made themselves (engine/own-file.js): each limit at its last right
// value and one beyond, names every object has, what is written and read again, and files changed by chance.
//   node --test tools/own-file.test.mjs                  a few thousand changed files, seconds
//   FILES=500000 node --test tools/own-file.test.mjs     so many (long)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanAnimation, cleanOwnSkin, cleanPlay, skinParts, writeAnimation, writeSkin } from '../engine/own-file.js';
import { inOrder } from '../engine/made-file.js';
import { PAINT_LETTERS } from '../engine/made-source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { ANIMATION, SKIN } from './lib/own-files.mjs';

const FILES = Number(process.env.FILES) || 4000, MAX_FILE = 256 * 1024;
const skinWith = more => ({ ...SKIN.skin, ...more }), playWith = more => ({ ...ANIMATION.play, ...more }), fileWith = more => ({ ...ANIMATION, ...more });
const skin = (more, options) => cleanOwnSkin(skinWith(more), options), play = (more, letters = ANIMATION.colors) => cleanPlay(playWith(more), letters);
const json = text => JSON.parse(text);                          // (the only way "__proto__" is a key like any other)
const rows = (w, h, ch = 'W') => Array(h).fill(ch.repeat(w));
// Comes out as it went in, or as `as` and with `left`.
const whole = (got, part, wanted, what) => { assert.ok(got, what); assert.deepEqual([got[part], got.left], [wanted, false], what); };
const without = (got, part, wanted, what) => { assert.ok(got, what); assert.deepEqual([got[part], got.left], [wanted, true], what); };
const keepsSkin = (more, what = JSON.stringify(more).slice(0, 80)) => whole(skin(more), 'skin', skinWith(more), what);
const keepsPlay = (more, letters, what = JSON.stringify(more).slice(0, 80)) => whole(play(more, letters), 'play', playWith(more), what);
const refusesPlay = (more, what = JSON.stringify(more)?.slice(0, 80)) => assert.equal(play(more), null, what);
const letters = (from, many) => Array.from({ length: many }, (_, i) => String.fromCharCode(from + i));

// What is no object, no list and no text.
const NOT = { object: [undefined, null, 1, 'x', [], ['#112233'], true], list: [undefined, null, 1, 'WWW', {}, { length: 1, 0: 'WWW' }], text: [undefined, null, 1, {}, [], ['W'], true] };
const HUGE = Array(1e9);                                        // (a list of a billion holes)
// Names that every object has.
const EVERYWHERE = ['__proto__', 'constructor', 'toString', 'valueOf', 'hasOwnProperty'];

test('the examples come out whole', () => {
  assert.deepEqual(skinParts(SKIN), { for: 'ghost', skin: SKIN.skin, left: false });
  assert.deepEqual(cleanOwnSkin(SKIN.skin), { skin: SKIN.skin, left: false });
  const { format, version, ...parts } = ANIMATION;
  assert.deepEqual(cleanAnimation(ANIMATION), { ...parts, left: false });
  assert.deepEqual(cleanPlay(ANIMATION.play, ANIMATION.colors), { play: ANIMATION.play, left: false });
  // One that has no drawing: only colors.
  whole(skin({ palette: { body: '#d97757' }, colors: { body: '#112233' }, inks: {}, drawings: {} }), 'skin', skinWith({ palette: { body: '#d97757' }, colors: { body: '#112233' }, inks: {}, drawings: {} }));
});

test('the text of a file: always the same, and read again it is the same', () => {
  for (const [file, read, write] of [[SKIN, skinParts, writeSkin], [ANIMATION, cleanAnimation, writeAnimation]]) {
    const { left, ...parts } = read(file), text = write(parts), again = json(text);
    assert.match(text, new RegExp(`^\\{"format":"${file.format}","version":1,"for":`));
    assert.deepEqual(again, file);
    assert.deepEqual(read(again), { ...parts, left: false });
    // In whatever order the fields come.
    const turned = value => (Array.isArray(value) ? value.map(turned) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).reverse().map(([key, v]) => [key, turned(v)])) : value);
    assert.equal(write(turned(parts)), text);
    assert.equal(write({ ...parts, left: true, more: 1 }), text);
  }
});

test('what is nothing of the kind is refused', () => {
  for (const bad of [undefined, null, 0, 1, 'x', true, [], {}, [SKIN.skin], [ANIMATION.play], json('{"__proto__":{"id":"my-k3v9x0qpl2aa"}}')])
    for (const got of [cleanOwnSkin(bad), cleanPlay(bad, {}), cleanAnimation(bad), skinParts(bad), skinParts({ ...SKIN, skin: bad }), cleanAnimation(fileWith({ play: bad })), cleanAnimation(fileWith({ on: bad }))]) assert.equal(got, null, String(bad));
  assert.equal(cleanPlay(ANIMATION.play, null), null);
});

test('whose it is, and its id', () => {
  const both = id => [skinParts({ ...SKIN, for: id }), cleanAnimation(fileWith({ for: id }))];
  for (const id of ['ghost', 'a', 'easter-bunny', 'b2', `a${'b'.repeat(23)}`, 'my-cat', 'my', 'match']) for (const got of both(id)) assert.deepEqual([got?.for, got?.left], [id, false], id);
  for (const id of [...NOT.text, '', `a${'b'.repeat(24)}`, 'Ghost', '2b', '-a', 'a_b', 'a.b', 'a/b', '../a', 'a b', 'ghost\n', 'gh\u00F6st', ['ghost'], 'my-k3v9x0qpl2aa', ...EVERYWHERE]) for (const got of both(id)) assert.equal(got, null, String(id));
  for (const id of ['my-000000000000', 'my-zzzzzzzzzzzz']) { keepsSkin({ id }); keepsPlay({ id }); }
  for (const id of [...NOT.text, 'my-k3v9x0qpl2a', 'my-k3v9x0qpl2aaa', 'my-k3v9x0qpl2aA', 'My-k3v9x0qpl2aa', 'k3v9x0qpl2aa', 'my-k3v9x0qpl2a\n', ['my-k3v9x0qpl2aa'], ...EVERYWHERE]) { assert.equal(skin({ id }), null, String(id)); refusesPlay({ id }); }
});

test('a name is put in order, and one with nothing to see in it is a name all the same', () => {
  for (const name of ['Sunset', 'x'.repeat(24), '\u{1F469}\u200D\u{1F680}', '<b>Bold</b>', '__proto__', 'constructor', '\u65E5\u843D']) { keepsSkin({ name }); keepsPlay({ name }); }
  const names = [['x'.repeat(25), 'x'.repeat(24)], [' Sun  set ', 'Sun set'], ['Sun\nset', 'Sun set'], ['Sun\u0000\u0007set', 'Sunset'], ['\u202Etesnus\u202C', 'tesnus'], ['Sun\u2066set\u2069', 'Sunset'], ['Sun\u200B\uFEFFset', 'Sunset'],
    ['Sun\uD800set', 'Sunset'], ['', 'Unnamed'], ['\u202E\u200B', 'Unnamed'], ['   ', 'Unnamed'], ...NOT.text.map(value => [value, 'Unnamed'])];
  for (const [name, as] of names) { without(skin({ name }), 'skin', skinWith({ name: as }), String(name)); without(play({ name }), 'play', playWith({ name: as }), String(name)); }
  without(cleanOwnSkin(json(`{"id":"${SKIN.skin.id}"}`)), 'skin', { id: SKIN.skin.id, name: 'Unnamed', palette: {}, colors: {}, inks: {}, drawings: {} });
});

test('a skin: the one it was started from, and what is not known', () => {
  for (const from of ['ice', 'a', 'Ice-2', 'a'.repeat(24)]) {
    keepsSkin({ from });
    without(skin({ from }, { inFile: false }), 'skin', SKIN.skin, 'a skin in a companion\'s source has none');
  }
  whole(skin({}, { inFile: false }), 'skin', SKIN.skin);
  for (const from of [null, 1, '', 'a'.repeat(25), '2x', 'a.b', ['ice'], {}, ...EVERYWHERE]) without(skin({ from }), 'skin', SKIN.skin, String(from));
  for (const more of [{ more: 1 }, { label: 'Sunset' }, { for: 'ghost' }, { body: {} }, { toString: 1 }]) without(skin(more), 'skin', SKIN.skin, JSON.stringify(more));
  const { format, version, ...parts } = SKIN;
  for (const more of [{ more: 1 }, { source: {} }, { source: null }]) assert.deepEqual(skinParts({ ...SKIN, ...more }), { ...parts, left: true }, JSON.stringify(more));
  assert.deepEqual(skinParts(json(`{"__proto__":1,${JSON.stringify(SKIN).slice(1)}`)), { ...parts, left: true });
  assert.deepEqual(skinParts({ ...SKIN, skin: skinWith({ more: 1 }) }), { ...parts, left: true });
  assert.deepEqual(skinParts(parts), { ...parts, left: false }, 'its format and version are somebody else\'s to look at');
});

test('a skin: its three kinds of colors', () => {
  const PARTS = ['arms', 'hands', 'armsR', 'handsR', 'legs', 'feet', 'eye', 'white', 'iris', 'lid', 'body'], GOOD = ['#abcdef', '#ABCDEF', '#012345'], BAD = [null, 1, '', '#abc', '#abcdeg', '#abcdef0', '#abcdef000', 'abcdef', 'red', '#abcdef\n', 'url(x)', ['#abcdef'], {}];
  const { palette, colors, inks } = SKIN.skin;
  for (const color of GOOD) { keepsSkin({ palette: { ...palette, W: color } }); keepsSkin({ colors: { W: color } }); keepsSkin({ inks: { ...inks, a: color } }); }
  keepsSkin({ palette: { ...palette, W: '#abcdef00' } });
  for (const color of BAD) without(skin({ palette: { ...palette, Z: color } }), 'skin', SKIN.skin, String(color));
  for (const color of [...BAD, '#abcdefff']) {
    without(skin({ colors: { ...colors, W: color } }), 'skin', SKIN.skin, String(color));
    without(skin({ inks: { ...inks, c: color } }), 'skin', SKIN.skin, String(color));
  }
  // Their letters, and the names of what has none.
  const all = Object.fromEntries(PARTS.map(key => [key, '#112233']));
  keepsSkin({ palette: { ...palette, ...all } });
  keepsSkin({ colors: all });
  keepsSkin({ palette: { ...palette, '\u0394': '#112233', '\u00E9': '#112233', 7: '#112233' }, colors: { '\u0394': '#445566', 7: '#445566' } });
  keepsSkin({ inks: { ...inks, ...Object.fromEntries([...PAINT_LETTERS].map(ch => [ch, '#112233'])) } }, 'all 64');
  assert.equal(PAINT_LETTERS.length, 64);
  for (const key of [...EVERYWHERE, 'tail', 'Arms', '.', ' ', '', '@', '\u00B7', '\n', 'WW', '\uD83D\uDE00']) {
    const and = of => json(`{${JSON.stringify(key)}:"#112233",${JSON.stringify(of).slice(1)}`);
    assert.ok(Object.hasOwn(and(palette), key));
    for (const more of [{ palette: and(palette) }, { colors: and(colors) }, { inks: and(inks) }]) without(skin(more), 'skin', SKIN.skin, key);
  }
  for (const key of ['\u0394', '\u00E9', ...PARTS]) without(skin({ inks: { ...inks, [key]: '#112233' } }), 'skin', SKIN.skin, `${key} is no ink`);
  without(skin({ colors: { ...colors, Q: '#112233' } }), 'skin', SKIN.skin, 'a letter the companion doesn\'t have');
  // 256 letters, and the names besides.
  const many = [...letters(0x41, 26), ...letters(0x61, 26), ...letters(0x100, 204)], full = Object.fromEntries([...PARTS, ...many].map(key => [key, '#112233']));
  assert.equal(many.length, 256);
  keepsSkin({ palette: full });
  without(skin({ palette: { ...full, '\u0200': '#112233' } }), 'skin', skinWith({ palette: full }), 'one letter more');
  for (const key of ['palette', 'colors', 'inks']) for (const bad of NOT.object) {
    const got = skin({ [key]: bad });
    assert.ok(got.left, `${key} ${bad}`);
    assert.deepEqual(got.skin[key], {});
  }
  // Without its ink a square has no color of its own, and its drawing stays.
  const { a, ...left } = inks, { skin: got } = skin({ inks: left });
  assert.deepEqual(got.drawings.front, { on: SKIN.skin.drawings.front.on, ink: ['.......', '.......', '.......', 'bbbbbbb', '.......'] });
  // Without a color of the companion's the drawing stays too, and a choice for that color goes.
  const { S, ...others } = palette, bare = skin({ palette: others });
  assert.deepEqual([bare.skin.drawings, bare.skin.colors, bare.left], [SKIN.skin.drawings, { iris: '#40210f' }, true]);
});

test('a skin: which drawings it can have', () => {
  const { drawings } = SKIN.skin, one = { on: ['WW'], ink: ['a.'] }, plain = { on: ['WW'], plain: true };
  const keeps = more => keepsSkin({ drawings: { ...drawings, ...more } }), leaves = (more, what) => without(skin({ drawings: { ...drawings, ...more } }), 'skin', SKIN.skin, what ?? JSON.stringify(more).slice(0, 80));
  for (const key of ['left', 'left.shy', 'side.a', `front.${'a'.repeat(24)}`, 'front.my-7hq2m0c4ztpe-23', 'front@12x20', 'side@1x1', 'left@99x99', 'front.front']) { keeps({ [key]: one }); keeps({ [key]: plain }); }
  // What is drawn beside the body: a word alone, one with a look, one with a number up to as many as there can be.
  for (const key of ['arm', 'armR', 'armSide', 'leg', 'legSide', 'leftArm', 'leftLeg', 'tail', 'tailTip', 'tail.sit', 'tailTip.sit', 'leftTail.sit', 'leftTailTip.sit', 'tail.my-7hq2m0c4ztpe-23', 'leg.0', 'leg.9', 'leg.11', 'legSide.0', 'legSide.11', 'behind.0', 'behind.3', 'sideBehind.3', 'leftBehind.3', 'behind.flap.0', 'behind.flap.3', 'sideBehind.flap.3', 'leftBehind.flap.3', 'behind.behind.0', 'hanging.0', 'hanging.7', 'sideHanging.7']) { keeps({ [key]: one }); keeps({ [key]: plain }); }
  for (const key of ['leg.12', 'legSide.12', 'behind.4', 'sideBehind.4', 'leftBehind.4', 'hanging.8', 'sideHanging.8', 'leg.01', 'leg.00', 'leg.-1', 'leg.-0', 'leg.+1', 'leg.1e0', 'leg.0x1', 'leg.1.0', 'leg.0.5', 'leg. 1', 'leg.1 ', 'leg.1\n', 'leg.', 'leg.constructor', 'leg.a', 'legSide.shy', 'leg@2x2', 'arm@2x2', 'arm.0', 'armR.shy', 'armSide.0', 'armL', 'leftArm.0', 'leftLeg.0', 'leftTail', 'leftTailTip',
    'leftHanging.0', 'behind', 'sideBehind', 'behind.flap', 'behind.flap.4', 'behind.flap.00', 'behind.flap.-1', 'behind.flap.', 'behind..0', 'behind.0.0', 'behind.0.flap', 'behind.2a.0', 'behind.constructor.0', 'behind.flap.0.0', 'behind.flap.0\n', 'behind.flap@2x2', 'hanging.flap.0', 'sideHanging.flap.0', 'leg.flap.0', 'tail.sit.0', 'front.flap.0', 'hanging', 'hanging@1x1', 'behind.constructor', 'tail.', 'tail.2a', 'tail.constructor', 'tail@2x2', 'tails', 'Tail', 'tailtip', 'arm\n', 'tail\n', 'legs', 'arms']) { leaves({ [key]: one }, key); leaves({ [key]: plain }, key); }
  for (const key of ['back', 'Front', 'arm.shy', '', 'front.', 'front@', `front.${'a'.repeat(25)}`, 'front.2a', 'front.a.b', 'front.shy@2x2', 'front@2x2.shy', 'front@0x2', 'front@02x2', 'front@100x2', 'front@2X2', 'front@2x', 'front@2.5x2', 'front\n', 'front.shy\n', 'front@2x2\n', ' front', '.shy',
    ...EVERYWHERE, ...EVERYWHERE.flatMap(key => ['front', 'side'].map(view => `${view}.${key}`))]) leaves(json(`{${JSON.stringify(key)}:${JSON.stringify(one)}}`), key), assert.ok(skin({ drawings: json(`{${JSON.stringify(key)}:${JSON.stringify(plain)},"side":${JSON.stringify(one)}}`) }).left, key);
  // Paint or plain colors, one of them.
  for (const bad of [{ on: ['WW'] }, { ...one, plain: true }, { ...one, plain: false }, { ...plain, plain: false }, { ...plain, plain: 1 }, { ...plain, plain: 'true' }, { ...plain, ink: null }, { ink: ['a.'] }, { plain: true }, null, 1, 'WW', [], [one]]) leaves({ 'side.a': bad });
  without(skin({ drawings: { ...drawings, 'side.a': { ...one, more: 1 } } }), 'skin', skinWith({ drawings: { ...drawings, 'side.a': one } }));
  for (const bad of NOT.object) without(skin({ drawings: bad }), 'skin', skinWith({ drawings: {} }));
});

test('a skin: the squares of a drawing and its paint', () => {
  const { drawings } = SKIN.skin;
  const at = more => ({ ...drawings, 'side.a': more }), keeps = more => keepsSkin({ drawings: at(more) }), leaves = (more, what) => without(skin({ drawings: at(more) }), 'skin', SKIN.skin, what ?? JSON.stringify(more).slice(0, 80));
  for (const [w, h] of [[1, 1], [48, 48], [48, 1], [1, 48]]) { keeps({ on: rows(w, h), ink: rows(w, h, 'a') }); keeps({ on: rows(w, h, '.'), ink: rows(w, h, '.') }); }
  keeps({ on: ['\u0394\u00E97.'], ink: ['aab.'] });
  keeps({ on: ['\u00D7\u00F7[}'], ink: ['aab.'] });
  const holes = [, 'WW'];
  for (const on of [...NOT.list, [], rows(49, 1), rows(1, 49), [''], ['', ''], ['WW', 'W'], ['WW', 'WWW'], ['WW', null], [['W', 'W']], [{ length: 2 }], ['W W'], ['W\n'], ['W@'], ['W\u00B7'], ['\uD83D\uDE00'], holes, Array(3), HUGE]) {
    const what = `on ${on === HUGE ? 'without end' : String(on).slice(0, 60)}`;
    leaves({ on, plain: true }, what);
    leaves({ on, ink: on }, what);
  }
  for (const ink of [...NOT.list, [], ['aa'], ['a', 'a'], ['aaa', 'aaa'], ['aa', 'aa', 'aa'], ['aa', 'a'], ['aa', 1], [['a', 'a'], 'aa'], [, 'aa'], Array(2)]) leaves({ on: ['WW', 'WW'], ink }, `ink ${ink}`);
  leaves({ on: ['W.'], ink: ['aa'] }, 'paint where nothing is drawn');
  for (const ink of ['zz', '!!', '\uD83D\uDE00', '\n ', 'WK', '\u0394a']) without(skin({ drawings: at({ on: ['WW'], ink: [ink] }) }), 'skin', skinWith({ drawings: at({ on: ['WW'], ink: [ink.replace(/[^a]/g, '.')] }) }), ink);
});

test('a skin: how many drawings, and how many squares in all', () => {
  const many = (n, w = 1, h = 1) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`front.a${i}`, { on: rows(w, h), plain: true }]));
  keepsSkin({ drawings: many(160) });
  without(skin({ drawings: many(161) }), 'skin', skinWith({ drawings: many(160) }));
  without(skin({ drawings: { armL: { on: ['W'], plain: true }, ...many(160) } }), 'skin', skinWith({ drawings: many(160) }), 'one that can\'t be used takes no place');
  // 43 x 48 x 48 = 99,072 and 928 = 29 x 32: exactly 100,000. Empty squares count.
  const full = { ...many(43, 48, 48), side: { on: rows(29, 32, '.'), plain: true } };
  keepsSkin({ drawings: full }, '100,000 squares');
  without(skin({ drawings: { ...full, left: { on: ['W'], plain: true } } }), 'skin', skinWith({ drawings: full }), 'one square more');
  // A later one that is small enough still finds room.
  const { side, ...most } = full;
  without(skin({ drawings: { ...most, left: { on: rows(29, 33), plain: true }, side } }), 'skin', skinWith({ drawings: full }));
});

test('an animation: what each moment needs', () => {
  const pictures = (...ms) => ms.map(ms => ({ art: ['ab'], ms }));
  const of = (as, more) => { const { back, times, ...rest } = ANIMATION.play; return { ...rest, as, pictures: pictures(100, 100), ...more }; };
  const keeps = (as, more, what = `${as} ${JSON.stringify(more).slice(0, 90)}`) => whole(cleanPlay(of(as, more), ANIMATION.colors), 'play', of(as, more), what);
  const refuses = (as, more, what = `${as} ${JSON.stringify(more).slice(0, 90)}`) => assert.equal(cleanPlay(of(as, more), ANIMATION.colors), null, what);
  const NEEDS = { walk: { stride: 3 }, fly: {}, sleep: {}, attack: { hit: 1 }, idle: { times: 1 }, dance: {}, hop: {}, travel: {}, pointer: {}, win: {}, lose: {}, fight: { hit: 1 } };
  for (const [as, more] of Object.entries(NEEDS)) {
    for (const view of ['front', 'side']) { keeps(as, { ...more, view }); keeps(as, { ...more, view, back: true }); }
    const least = as === 'walk' || as === 'fly' ? 2 : 1, long = n => pictures(...Array(n).fill(80));
    keeps(as, { ...more, ...(more.hit && { hit: 0 }), pictures: long(least) });
    if (least === 2) refuses(as, { ...more, pictures: long(1) });
    keeps(as, { ...more, pictures: long(24) });
    refuses(as, { ...more, pictures: long(25) });
    // A number that belongs to another moment is left out, right or wrong.
    for (const [key, value] of [['stride', 3], ['times', 1], ['hit', 0], ['stride', 'x']]) if (!Object.hasOwn(more, key)) without(cleanPlay(of(as, { ...more, [key]: value }), ANIMATION.colors), 'play', of(as, more), `${key} of a ${as}`);
  }
  for (const as of [...NOT.text, 'other', 'Idle', 'Dance', 'dance.bounce', ['idle'], ['dance'], ...EVERYWHERE]) refuses(as, { times: 1, stride: 3, hit: 0 });
  for (const view of [...NOT.text, 'left', 'back', 'Front', ['front'], ...EVERYWHERE]) refuses('sleep', { view });
  const WRONG = [undefined, null, '3', [3], {}, true, NaN, json('1e999'), json('-1e999'), -3];
  for (const stride of [2, 2.5, 96]) keeps('walk', { stride });
  for (const stride of [...WRONG, 1.99, 0, 96.01, 97]) refuses('walk', { stride });
  for (const times of [1, 20]) keeps('idle', { times });
  for (const times of [...WRONG, 0, 1.5, 21]) refuses('idle', { times });
  for (const as of ['attack', 'fight']) {
    for (const hit of [0, 1]) keeps(as, { hit });
    for (const hit of [...WRONG, 0.5, 2]) refuses(as, { hit });
  }
  const zero = cleanPlay(of('attack', { hit: json('-0') }), ANIMATION.colors);
  assert.ok(Object.is(zero.play.hit, 0) && !zero.left);
});

test('an animation: how long it takes, with the way back', () => {
  const pictures = (...ms) => ms.map(ms => ({ art: ['ab'], ms })), idle = (times, back, ...ms) => ({ times, back, pictures: pictures(...ms) });
  const keeps = more => { const { back, ...rest } = playWith(more); whole(cleanPlay({ ...rest, ...(back && { back }) }, ANIMATION.colors), 'play', { ...rest, ...(back && { back }) }, JSON.stringify(more).slice(0, 90)); };
  for (const ms of [80, 5000]) keeps(idle(1, false, ms));
  for (const ms of [undefined, null, '100', [100], NaN, json('1e999'), json('-0'), 79, 79.9, 5001, 130.5, -100]) refusesPlay(idle(1, true, ms));
  // An idle: all rounds together at most 20 s.
  keeps(idle(4, false, 5000)); keeps(idle(2, false, 5000, 5000)); keeps(idle(20, false, 1000));
  refusesPlay(playWith(idle(4, true, 5000, 80, 80))); refusesPlay(idle(5, true, 5000)); refusesPlay(idle(20, true, 1001));
  keeps(idle(1, true, 5000, 5000, 5000)); refusesPlay(idle(1, true, 5000, 5000, 80, 5000));             // (15 s there, 20 s with the way back; 15.08 s, 20.16 s)
  keeps(idle(1, false, 5000, 5000, 5000, 4920, 80)); refusesPlay(idle(1, false, 5000, 5000, 5000, 4921, 80));
  keeps(idle(2, true, 5000, 5000));                                                                     // (two pictures: there is nothing between them)
  // A bug: 10 s.
  const attack = (back, ...ms) => { const { times, ...rest } = ANIMATION.play; return cleanPlay({ ...rest, as: 'attack', hit: 0, back, pictures: pictures(...ms) }, ANIMATION.colors); };
  assert.ok(attack(true, 5000, 5000)); assert.equal(attack(true, 5000, 80, 5000), null);
  assert.ok(attack(undefined, 5000, 4920, 80)); assert.equal(attack(undefined, 5000, 4921, 80), null);
  assert.ok(attack(true, 2500, 2500, 2500)); assert.equal(attack(true, 2500, 2501, 2500), null); assert.ok(attack(undefined, 2500, 2501, 2500));
  // A dance: 8 s.
  const dance = (back, ...ms) => { const { times, ...rest } = ANIMATION.play; return cleanPlay({ ...rest, as: 'dance', back, pictures: pictures(...ms) }, ANIMATION.colors); };
  assert.ok(dance(undefined, 80)); assert.ok(dance(undefined, 4000, 4000)); assert.equal(dance(undefined, 4000, 4001), null);
  assert.ok(dance(true, 2000, 2000, 2000)); assert.equal(dance(true, 2000, 2001, 2000), null); assert.ok(dance(undefined, 2000, 2001, 2000));
  // The others can take as long as their pictures do.
  const { times, ...rest } = ANIMATION.play;
  assert.ok(cleanPlay({ ...rest, as: 'sleep', pictures: pictures(...Array(24).fill(5000)) }, ANIMATION.colors));
});

test('an animation: its pictures', () => {
  const two = (a, b = a) => [{ art: a, ms: 100 }, { art: b, ms: 100 }];
  for (const [w, h] of [[1, 1], [48, 48], [48, 1], [1, 48]]) keepsPlay({ pictures: two(rows(w, h, 'a')) });
  keepsPlay({ pictures: two(rows(3, 3, '.')) }, undefined, 'an empty one, to be drawn yet');
  for (const pictures of [...NOT.list, [], [null], [[]], ['ab'], [, two(['ab'])[0]], Array(2), HUGE, { ...two(['ab']), length: 2 }, two(['ab'], ['abb']), two(['ab'], ['ab', 'ab']), two(rows(49, 1, 'a')), two(rows(1, 49, 'a')),
    ...[...NOT.list, [], [''], ['ab', 'a'], ['ab', 1], ['aG'], ['a '], ['a\n'], ['a@'], ['\uD83D\uDE00'], [, 'ab'], [['a', 'b']]].map(art => two(art))]) refusesPlay({ pictures }, pictures === HUGE ? 'without end' : `pictures ${JSON.stringify(pictures)?.slice(0, 80)}`);
  refusesPlay({ pictures: two(['ab'], ['az']) }, 'one letter without a color');
  assert.equal(cleanPlay(ANIMATION.play, {}), null);
  // What may be missing is left out alone.
  for (const back of [false, null, 1, 'true']) { const { back: _, ...rest } = ANIMATION.play; without(play({ back }), 'play', rest, String(back)); }
  without(play({ more: 1 }), 'play', ANIMATION.play); without(play({ label: 'Wing dance' }), 'play', ANIMATION.play);
  const art = rows(6, 5, 'a'), withHead = head => [{ art, ms: 100, head }], bare = [{ art, ms: 100 }];
  for (const head of [{ cols: [0, 5], top: 0 }, { cols: [5, 5], top: 4 }]) keepsPlay({ pictures: withHead(head) });
  for (const head of [null, 1, [], {}, { cols: [0, 1] }, { top: 0 }, { cols: [3, 2], top: 0 }, { cols: [0, 1, 2], top: 0 }, { cols: [, 1], top: 0 }, { cols: ['0', 1], top: 0 }, { cols: [0, 1.5], top: 0 }, { cols: [0, json('1e999')], top: 0 }, { cols: [6, 7], top: 0 }, { cols: [0, 1], top: 5 }, { cols: [0, 1], top: -1 }])
    without(play({ pictures: withHead(head) }), 'play', playWith({ pictures: bare }), JSON.stringify(head));
  without(play({ pictures: withHead({ cols: [-3, 9], top: 1 }) }), 'play', playWith({ pictures: withHead({ cols: [0, 5], top: 1 }) }), 'one that sticks out is cut to the picture');
  without(play({ pictures: withHead({ cols: [0, 1], top: 1, more: 1 }) }), 'play', playWith({ pictures: withHead({ cols: [0, 1], top: 1 }) }));
  without(play({ pictures: [{ ...bare[0], more: 1 }] }), 'play', playWith({ pictures: bare }));
});

test('an animation\'s file: its colors, what they follow, and the drawing it was made for', () => {
  const { format, version, ...parts } = ANIMATION, { colors, follows, on } = parts;
  const keeps = (more, what = JSON.stringify(more).slice(0, 90)) => assert.deepEqual(cleanAnimation(fileWith(more)), { ...parts, ...more, left: false }, what);
  const leaves = (more, as = {}, what = JSON.stringify(more)?.slice(0, 90)) => assert.deepEqual(cleanAnimation(fileWith(more)), { ...parts, ...as, left: true }, what);
  const refuses = (more, what = JSON.stringify(more)?.slice(0, 90)) => assert.equal(cleanAnimation(fileWith(more)), null, what);
  for (const more of [{ more: 1 }, { source: null }, { skin: {} }]) leaves(more);
  assert.deepEqual(cleanAnimation(json(`{"__proto__":1,${JSON.stringify(ANIMATION).slice(1)}`)), { ...parts, left: true });
  leaves({ play: playWith({ more: 1 }) });
  // 32 colors. One too many goes, and with it the animation when a picture has it.
  const others = [...PAINT_LETTERS].filter(ch => !Object.hasOwn(colors, ch)), full = { ...colors, ...Object.fromEntries(others.slice(0, 29).map(ch => [ch, '#112233'])) };
  assert.equal(Object.keys(full).length, 32);
  keeps({ colors: full });
  leaves({ colors: { ...full, [others[60]]: '#112233' } }, { colors: full });
  const last = others[60], pictures = [{ art: [`a${last}`], ms: 100 }];
  refuses({ colors: { ...full, [last]: '#112233' }, play: playWith({ pictures }) });
  for (const [key, color] of [['c', '#1122334'], ['c', '#112233ff'], ['c', 'red'], ['c', null], ['arms', '#112233'], ['\u0394', '#112233'], ['.', '#112233'], ...EVERYWHERE.map(key => [key, '#112233'])]) leaves({ colors: json(`{${JSON.stringify(key)}:${JSON.stringify(color)},${JSON.stringify(colors).slice(1)}`) }, {}, key);
  refuses({ colors: { ...colors, a: 'red' } }, 'a color the pictures need');
  for (const bad of NOT.object) refuses({ colors: bad });
  // From one of its colors to a letter of the companion's.
  keeps({ follows: {} }); keeps({ follows: { a: 'G', k: 'G', b: 'G' } });
  for (const [key, to] of [['c', 'G'], ['b', 'Q'], ['b', 'a'], ['b', null], ['b', 1], ['b', ['G']], ['b', '@G'], ['b', ''], ...EVERYWHERE.flatMap(name => [[name, 'G'], ['b', name]])]) leaves({ follows: json(`{${JSON.stringify(key)}:${JSON.stringify(to)},${JSON.stringify(follows).slice(1)}`) }, {}, `${key} ${to}`);
  for (const bad of NOT.object) leaves({ follows: bad }, { follows: {} });
  // The drawing.
  const other = more => ({ on: { ...on, ...more } });
  // Or to a limb whose color is there by its name. (Not an eye, nor the body of one that is no drawing.)
  const limbs = Object.fromEntries(['arms', 'hands', 'armsR', 'handsR', 'legs', 'feet'].map((name, i) => [name, `#4466${i}${i}`])), named = other({ palette: { ...on.palette, ...limbs } });
  for (const name of Object.keys(limbs)) { keeps({ ...named, follows: { ...follows, b: name } }); leaves({ follows: { ...follows, b: name } }); }
  for (const name of ['eye', 'white', 'iris', 'lid', 'body', 'tail']) leaves({ ...other({ palette: { ...on.palette, [name]: '#446600' } }), follows: { ...follows, b: name } }, {}, name);
  for (const [w, h] of [[2, 1], [48, 48]]) keeps(other({ art: rows(w, h, 'G') }));
  keeps(other({ palette: { ...on.palette, G: '#3f8f6b80', '\u0394': '#112233' } }));
  keeps({ ...other({ view: 'side' }), play: playWith({ view: 'side' }) });
  for (const more of [{ view: 'side' }, { view: 'left' }, { view: undefined }, { view: ['front'] }, ...NOT.list.map(art => ({ art })), { art: [] }, { art: [''] }, { art: rows(49, 1, 'G') }, { art: rows(1, 49, 'G') }, { art: ['GG', 'G'] }, { art: ['GQ'] }, { art: ['G '] }, { art: [, 'G'] },
    { palette: { G: '#3f8f6b' } }, { palette: { ...on.palette, K: 'black' } }, ...NOT.object.map(palette => ({ palette }))]) refuses(other(more));
  for (const more of [{ palette: { ...on.palette, Q: 'red' } }, { palette: { ...on.palette, eye: '#112233' } }, { more: 1 }]) leaves(other(more));
});

test('the pictures go with the drawing their file brings along, or the file is refused', () => {
  const file = (as, [w, h], [wide, high], view = 'front') => cleanAnimation(fileWith({ on: { view, palette: { G: '#3f8f6b' }, art: rows(wide, high, 'G') }, follows: {}, play: { id: ANIMATION.play.id, name: 'Up', as, view,
    ...({ walk: { stride: 3 }, idle: { times: 1 }, attack: { hit: 1 } }[as]), pictures: [{ art: rows(w, h, 'a'), ms: 100 }, { art: rows(w, h, 'b'), ms: 100 }] } }));
  // As wide in odd or even: the middle column stays the middle of the feet. How high they are doesn't matter.
  for (const as of ['walk', 'sleep', 'attack', 'idle', 'dance']) for (const view of ['front', 'side']) {
    for (const [size, main] of [[[6, 5], [6, 5]], [[1, 1], [47, 48]], [[48, 48], [2, 1]], [[8, 3], [6, 9]]]) assert.equal(file(as, size, main, view)?.left, false, `${as} ${size} on ${main}`);
    for (const [size, main] of [[[5, 5], [6, 5]], [[6, 5], [5, 5]], [[1, 1], [48, 48]], [[48, 1], [1, 1]]]) assert.equal(file(as, size, main, view), null, `${as} ${size} on ${main}`);
  }
  // Pictures of flying: exactly as large.
  for (const size of [[1, 1], [6, 5], [48, 48]]) assert.equal(file('fly', size, size)?.left, false, `fly ${size}`);
  for (const size of [[8, 5], [4, 5], [6, 4], [6, 6], [5, 5], [5, 6]]) assert.equal(file('fly', size, [6, 5]), null, `fly ${size}`);
  // A play alone brings no drawing: whoever has the companion checks that.
  assert.equal(play({ pictures: [{ art: ['aaa'], ms: 100 }], back: undefined })?.play.pictures.length, 1);
});

// What "Use it" will write: every drawing a companion has, and all of its skins', painted square by square.
test('every drawing of our companions can be kept, in one file', () => {
  const read = path => json(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8'));
  let most = 0;
  for (const id of read('index.json')) {
    const { body, skins = {} } = read(`${id}/design.json`);
    for (const [from, { colors = {}, body: own }] of [[undefined, {}], ...Object.entries(skins)]) {
      if (!body.art || (from && !own)) continue;
      const drawings = {}, look = { ...body, ...own, side: { ...body.side, ...own?.side } };
      for (const [view, of] of Object.entries({ front: look, side: look.side, left: look.side.left })) if (of) {
        for (const [key, art] of [[view, of.art], ...Object.entries(of.variants || {}).map(([key, { art }]) => [`${view}.${key}`, art]), ...Object.entries(of.sized || {}).map(([key, { art }]) => [`${view}@${key}`, art])])
          if (art) drawings[key] = { on: art, ink: art.map(row => row.replace(/[^.]/g, 'a')) };
      }
      const drawn = new Set(Object.values(drawings).flatMap(({ on }) => [...on.join('')])), palette = Object.fromEntries(Object.entries({ ...body.palette, ...own?.palette, ...colors }).filter(([key]) => drawn.has(key)));
      const file = { ...SKIN, for: id, skin: { id: SKIN.skin.id, name: 'All', ...(from && { from }), palette, colors: {}, inks: { a: '#ff5fa2' }, drawings } }, text = writeSkin(file);
      whole(skinParts(json(text)), 'skin', file.skin, `${id} ${from}`);
      most = Math.max(most, text.length);
    }
  }
  assert.ok(most > 10000 && most < MAX_FILE, `the longest has ${most}`);
});

test('the largest files take no time', () => {
  const timed = (read, text) => { const file = json(text); let best = Infinity; for (let i = 0; i < 5; i++) { const start = performance.now(); read(file); best = Math.min(best, performance.now() - start); } return best; };
  const fill = (file, key) => { const room = MAX_FILE - JSON.stringify(file).length - `,"${key}":""`.length; return JSON.stringify({ ...file, [key]: 'x'.repeat(room) }); };
  const drawings = Object.fromEntries(Array.from({ length: 43 }, (_, i) => [`front.a${i}`, { on: rows(48, 48), ink: rows(48, 48, 'a') }]));
  const full = { ...SKIN, skin: skinWith({ palette: { ...SKIN.skin.palette, ...Object.fromEntries(letters(0x100, 250).map(ch => [ch, '#112233'])) }, drawings }) };
  assert.equal(skinParts(full).left, false);
  const many = (n, entry) => `{${Array.from({ length: n }, (_, i) => entry(i)).join()}}`;
  const moving = { ...ANIMATION, play: playWith({ times: 1, pictures: Array.from({ length: 24 }, () => ({ art: rows(48, 48, 'a'), ms: 80 })) }) };
  const cases = {
    'a skin with all its squares painted': [skinParts, fill(full, 'more')],
    'a skin with thousands of colors': [skinParts, JSON.stringify({ ...SKIN, skin: skinWith({ colors: json(many(12000, i => `"x${i}":"#112233"`)) }) })],
    'a skin with thousands of drawings': [skinParts, JSON.stringify({ ...SKIN, skin: skinWith({ drawings: json(many(6000, i => `"front.a${i}":{"on":["W"],"plain":true}`)) }) })],
    'one thing in another, very deep': [skinParts, JSON.stringify({ ...SKIN, skin: skinWith({ from: 0 }) }).replace('"from":0', `"from":${'['.repeat(5000)}${']'.repeat(5000)}`)],
    'an animation of the largest pictures': [cleanAnimation, fill(moving, 'more')],
  };
  for (const [what, [read, text]] of Object.entries(cases)) {
    assert.ok(text.length <= MAX_FILE, `${what}: ${text.length}`);
    assert.ok(read(json(text))?.left, what);
    const ms = timed(read, text);
    assert.ok(ms < 50, `${what}: ${ms.toFixed(1)} ms`);
  }
});

// ---------- files changed by chance ----------
const VALUES = ['null', '0', '-0', '1', '1.5', '2', '79', '80', '1e999', '-1e999', '""', '"x"', '"W"', '"."', '"#112233"', '"#11223344"', '"__proto__"', '"constructor"', '"\\u202Ex"', '"\\ud800"', '[]', '{}', 'true', 'false', '[null]', '["WW"]', '["aa","aa"]', '{"on":["WW"],"ink":["a."]}', '{"on":["W."],"ink":["aa"]}',
  '{"on":["WW"],"plain":true}', '{"length":2}', '"front"', '"side"', '"walk"', '"fly"', '"sleep"', '"attack"', '"idle"', '"dance"', '"my-000000000000"'];
const KEYS = ['__proto__', 'constructor', 'toString', 'arm', 'leg', 'leg.1', 'leg.01', 'tail.sit', 'behind.0', 'front', 'side', 'left', 'left.a', 'front@2x1', 'a', 'W', 'z', '\u0394', 'arms', 'on', 'ink', 'plain', 'from', 'stride', 'times', 'hit', 'back', 'head', 'for', 'name', '0', '7', 'more'];
function changed(file, random) {
  const pick = list => list[Math.floor(random() * list.length)], places = [];
  const walk = value => { if (value && typeof value === 'object') { places.push(value); Object.keys(value).forEach(key => walk(value[key])); } };
  walk(file);
  const at = pick(places), keys = Object.keys(at), key = pick(keys), value = json(pick(VALUES)), set = (key, value) => Object.defineProperty(at, key, { value, enumerable: true, configurable: true, writable: true });
  if (Array.isArray(at)) { if (random() < 0.3) at.splice(Math.floor(random() * at.length), 1); else if (random() < 0.4) at.push(structuredClone(pick(at)) ?? value); else at[Math.floor(random() * at.length)] = value; return; }
  if (keys.length && random() < 0.2) delete at[key];
  else if (keys.length && typeof at[key] === 'string' && random() < 0.4) { const i = Math.floor(random() * at[key].length); set(key, at[key].slice(0, i) + pick(['.', 'a', 'W', '!', '\n', '\u202E', '']) + at[key].slice(i + 1)); }
  else set(random() < 0.5 && keys.length ? key : pick(KEYS), random() < 0.8 ? value : structuredClone(at[key]) ?? value);
}
// Whether all that came out may be there, looked at in another way than the check does.
const isId = id => /^my-[a-z0-9]{12}$/.test(id), solid = color => /^#[0-9a-fA-F]{6}$/.test(color);
const only = (value, needed, optional = []) => { const keys = Object.keys(value); assert.ok(needed.every(key => keys.includes(key)) && keys.every(key => [...needed, ...optional].includes(key)), keys.join()); };
const grid = (art, allowed) => { assert.ok(Array.isArray(art) && art.length >= 1 && art.length <= 48 && art[0].length >= 1 && art[0].length <= 48); for (const row of art) assert.ok(typeof row === 'string' && row.length === art[0].length && [...row].every(ch => ch === '.' || allowed(ch)), row); return art; };
function rightSkin({ skin }) {
  only(skin, ['id', 'name', 'palette', 'colors', 'inks', 'drawings'], ['from']);
  assert.ok(isId(skin.id) && skin.name.length > 0);
  for (const [key, color] of Object.entries(skin.colors)) assert.ok(solid(color) && (key.length > 1 || skin.palette[key]));
  for (const [key, color] of Object.entries(skin.inks)) assert.ok(solid(color) && key.length === 1);
  for (const [key, drawing] of Object.entries(skin.drawings)) {
    assert.match(key, /^((front|side|left)([.@]\w[\w-]*)?|arm|leg|leg\.1|tail\.sit|behind\.0)$/);
    only(drawing, ['on', drawing.plain ? 'plain' : 'ink']);
    grid(drawing.on, ch => /[\p{L}\d]/u.test(ch));
    if (drawing.ink) { grid(drawing.ink, ch => Object.hasOwn(skin.inks, ch)); assert.deepEqual([drawing.ink.length, drawing.ink[0].length], [drawing.on.length, drawing.on[0].length]); drawing.ink.forEach((row, r) => [...row].forEach((ch, c) => assert.ok(ch === '.' || drawing.on[r][c] !== '.'))); }
  }
}
function rightAnimation({ colors, follows, on, play }) {
  for (const [key, color] of Object.entries(colors)) assert.ok(solid(color) && key.length === 1);
  for (const [from, to] of Object.entries(follows)) assert.ok(Object.hasOwn(colors, from) && typeof to === 'string' && Object.hasOwn(on.palette, to));
  only(on, ['view', 'palette', 'art']); grid(on.art, ch => Object.hasOwn(on.palette, ch)); assert.equal(on.view, play.view);
  only(play, ['id', 'name', 'as', 'view', 'pictures', ...{ walk: ['stride'], idle: ['times'], attack: ['hit'], fly: [], sleep: [], dance: [] }[play.as]], ['back']);
  assert.ok(isId(play.id) && ['front', 'side'].includes(play.view) && [undefined, true].includes(play.back));
  for (const picture of play.pictures) { only(picture, ['art', 'ms'], ['head']); grid(picture.art, ch => Object.hasOwn(colors, ch)); assert.ok(Number.isInteger(picture.ms) && picture.ms >= 80 && picture.ms <= 5000); assert.deepEqual([picture.art.length, picture.art[0].length], [play.pictures[0].art.length, play.pictures[0].art[0].length]); }
  assert.ok(play.pictures.length <= 24 && (play.as !== 'attack' || (play.hit >= 0 && play.hit < play.pictures.length)) && (play.as !== 'walk' || (play.stride >= 2 && play.stride <= 96)));
  const once = play.pictures.map(({ ms }) => ms), round = [...once, ...(play.back ? once.slice(1, -1) : [])].reduce((sum, ms) => sum + ms, 0) * (play.times ?? 1);
  assert.ok(round <= ({ idle: 20000, attack: 10000, dance: 8000 }[play.as] ?? Infinity), `${play.as}: ${round} ms`);
}
const objectsIn = (value, all = new Set()) => { if (value && typeof value === 'object') { all.add(value); Object.values(value).forEach(v => objectsIn(v, all)); } return all; };
const freeze = value => { for (const one of objectsIn(value)) Object.freeze(one); return value; };

test('files changed by chance: nothing wrong comes out, twice is as once, and left says whether anything changed', () => {
  const seen = { null: 0, whole: 0, left: 0 };
  for (let i = 0; i < FILES; i++) {
    const [start, read, write, right] = i % 2 ? [SKIN, skinParts, writeSkin, rightSkin] : [ANIMATION, cleanAnimation, writeAnimation, rightAnimation];
    const random = randomFrom(seedOf(`own file ${i}`)), file = structuredClone(start), what = () => `file ${i}: ${JSON.stringify(file)}`;
    for (let n = 1 + Math.floor(random() * 4); n > 0; n--) changed(file, random);
    freeze(file);
    const got = read(file);
    if (!got) { seen.null++; continue; }
    const { left, ...parts } = got, { format, version, ...given } = file;
    try { right(parts); } catch (error) { assert.fail(`${what()}\n${error.message}`); }
    assert.equal(left, JSON.stringify(inOrder(parts)) !== JSON.stringify(inOrder(given)), what());
    assert.deepEqual(read({ format, version, ...parts }), { ...parts, left: false }, what());
    assert.deepEqual(read(json(write(parts))), { ...parts, left: false }, what());
    const theirs = objectsIn(file);
    for (const one of objectsIn(parts)) assert.ok(!theirs.has(one), `${what()}: a part of the file itself came out`);
    seen[left ? 'left' : 'whole']++;
  }
  for (const [kind, n] of Object.entries(seen)) assert.ok(n > FILES / 100, `${kind}: ${n} of ${FILES}`);
});
