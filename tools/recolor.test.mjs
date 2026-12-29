// Choosing which parts of a companion take the picked color, on its pictures (ui/recolor.js), as a person does it: with the
// pointer on the squares of what is drawn.
//   node --test tools/recolor.test.mjs
import { click, openPage, press, send } from './lib/pretend-page.mjs';     // (first: it sets up a page without a browser)
import { pixelCanvases } from './lib/pixel-canvas.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { design as read } from './live-runtime.mjs';
import { makeCompanion } from '../engine/companion.js';
import { LIMITS } from '../engine/design-check.js';
import { squareColor } from '../engine/drawings.js';
import { packed, unpacked } from '../engine/paint-squares.js';
import { buildCompanion } from '../engine/rig.js';
import { applySettings, checkPaint, settingsOf } from '../engine/settings.js';
import { lookFor } from '../engine/skins.js';
import { build } from '../maker/plans/player.js';
import { normalize, readSkin } from '../maker/skin/index.js';
import { placesOn } from '../ui/colorgroups.js';
import { createChanges } from '../ui/menu/changes.js';
import { createHistory } from '../ui/menu/history.js';
import { createPlace } from '../ui/menu/place.js';
import { recolor } from '../ui/menu/pages/looks-yours.js';
import { draw } from '../ui/menu/tree.js';
import { choiceOf } from '../ui/recolor-choice.js';
import { seenOn } from '../ui/recolor.js';
import { TEST_SKINS } from './skin/test-skins.mjs';

pixelCanvases();
const page = openPage(), WIDE = 8;                            // WIDE: how large a square is on the page

// The choice of a companion on its page, open: its pictures side by side, drawn anew after each change as the menu does it.
function begin(design, settings = {}) {
  const me = makeCompanion(design, 1), place = createPlace(), root = document.createElement('div'), it = { me, said: [], changes: 0, paint: () => settingsOf(me).paint, on: key => page.find(`[data-focus="${key}"]`), all: page.all };
  // (While a pointer is down nothing is drawn anew, as in the menu.)
  let isHeld = false, waits = false;
  const runtime = { inspect: { all: { [design.id]: me } }, getCompanion: () => settingsOf(me), setCompanion(id, partial) { it.set(partial); it.changes++; } }, say = text => it.said.push(text);
  const does = { room: () => 748, say, hold(on) { isHeld = on; if (!on && waits) redraw(); }, redraw, ...createChanges({ runtime, around: {}, everyone: null, history: createHistory(), say, redraw }) };
  // The Undo beside its pictures, and what the whole menu has (`it.menu.undo()`).
  it.menu = does;
  it.undo = async () => { click(it.on('recolor:undo')); await setImmediate(); };
  it.set = partial => { applySettings(me, { ...settingsOf(me), ...partial }); redraw(); };
  function redraw() {
    waits = isHeld;
    if (isHeld) return;
    draw(root, [recolor(place, does, me)]);
    let left = 100;
    for (const [i, node] of page.all('.recolor-pic').entries()) { const { w, h } = seenOn(design)[i]; node.box = [left, 50, w * WIDE, h * WIDE]; left += w * WIDE + 20; }
  }
  applySettings(me, settings);
  place.go('one', { id: design.id });
  page.body.replaceChildren(root);
  redraw();
  click(it.on('recolor'));
  // The middle of a square (columns from its middle, rows from its feet) in one of the pictures, and `by` px beside it.
  it.at = ([c, r], view = 0, [right, down] = [0, 0]) => { const [left, top] = page.all('.recolor-pic')[view].box, { x, y } = seenOn(design)[view]; return { clientX: left + (c - x + 0.5) * WIDE + right, clientY: top + (r - y + 0.5) * WIDE + down }; };
  const pointer = it.pointer = (type, where) => send(page.find('.recolor-pick'), type, { pointerId: 1, pointerType: 'mouse', button: 0, ...where });
  it.drag = (...places) => { pointer('pointerdown', places[0]); for (const one of places.slice(1)) pointer('pointermove', one); pointer('pointerup', places.at(-1)); };
  it.click = (...where) => it.drag(it.at(...where));
  return it;
}
// The squares of an area of its front, from the top.
const squaresOf = (design, i = 0) => seenOn(design)[0].squares[i].toSorted((a, b) => a[1] - b[1]);
const colorsOf = ({ look }, letters) => letters.map(letter => look.color('@' + letter, 0, 0, 0)).join();

test('a press that goes on over the same area is no click: nothing changes, in this color and in all others', () => {
  const mallow = read('ghost'), it = begin(mallow, { skin: 'red' }), body = squaresOf(mallow), column = body.filter(([c]) => c === 0), red = colorsOf(it.me, ['W', 'L', 's']);
  assert.ok(body.length > 100 && column.length > 10, 'nearly all of it is one area');
  it.drag(...column.map(square => it.at(square)));
  assert.deepEqual([it.paint(), it.changes], [{}, 0]);
  it.drag(it.at(column[0]), it.at(column[5]), it.at(column[0]));
  assert.equal(it.changes, 0, 'nor one that comes back to where it began');
  assert.equal(colorsOf(it.me, ['W', 'L', 's']), red);
  // A hand that trembles a little still clicks.
  it.drag(it.at(column[4]), it.at(column[4], 0, [2, 3]));
  assert.equal(it.changes, 1);
  assert.deepEqual([it.paint().W, colorsOf(it.me, ['W'])], [false, mallow.body.palette.W]);
  it.click(column[4]);
  assert.deepEqual(it.paint(), {}, 'a second click takes it back');
});

test('Undo takes back one step after the other, and Reset all of it, as one more step; what is changed elsewhere ends that', async () => {
  const tux = read('tux'), it = begin(tux, { skin: 'red' }), [one, two] = seenOn(tux)[0].squares.filter(its => its.length > 3), seen = [it.paint()];
  assert.deepEqual([it.on('recolor:undo'), it.on('recolor:reset')], [null, null]);
  for (const its of [one, two]) { it.click(its[0]); seen.push(it.paint()); }
  assert.equal(new Set(seen.map(paint => JSON.stringify(paint))).size, 3);
  assert.equal(it.on('recolor:undo').textContent, 'Undo');
  click(it.on('recolor:reset'));
  assert.deepEqual([it.paint(), it.on('recolor:reset')], [{}, null]);
  for (const before of [seen[2], seen[1], seen[0]]) { await it.undo(); assert.deepEqual(it.paint(), before); }
  assert.equal(it.on('recolor:undo'), null);
  it.click(one[0]);
  it.set({ skin: 'blue' });
  assert.ok(it.on('recolor:undo'), 'another color takes the same parts');
  it.set({ paint: {} });
  assert.equal(it.on('recolor:undo'), null);
});

test('Undo beside the pictures and the menu’s own are one: each step goes back once, whichever of them is pressed', async () => {
  const tux = read('tux'), it = begin(tux, { skin: 'red' }), [one, two] = seenOn(tux)[0].squares.filter(its => its.length > 3);
  it.click(one[0]);
  const first = it.paint();
  it.click(two[0]);
  const second = it.paint();
  await it.undo();
  assert.deepEqual(it.paint(), first);
  await it.menu.undo();
  assert.deepEqual([it.paint(), it.on('recolor:undo')], [{}, null]);
  await it.menu.redo();
  await it.menu.redo();
  assert.deepEqual(it.paint(), second);
  // It takes only what is about the colors, also when something else was changed after them.
  it.menu.set('tux', { skin: 'blue' }, 'Blue');
  await it.undo();
  assert.deepEqual([it.paint(), settingsOf(it.me).skin], [first, 'blue']);
  await it.menu.undo();
  assert.deepEqual([it.paint(), settingsOf(it.me).skin], [first, 'red']);
});

// ---------- single squares ----------
const pixels = it => click(it.on('recolor:by:pixels')), marksOf = it => Object.fromEntries(Object.entries(it.paint().squares ?? {}).map(([key, grid]) => [key, unpacked(grid)])), count = rows => (rows ?? []).join('').replace(/\./g, '').length;
const plain = design => ({ design, look: lookFor(design), evil: false });
// A companion of a player skin: nearly each of its pixels is one of its own.
const playerOf = name => ({ id: 'my-000000000001', name: 'Mia', group: 'Yours', ...build(readSkin(normalize(TEST_SKINS[name].draw()), {}), {}).design });
// The squares of its front in a row, those that can be chosen, from the left.
const rowOf = (design, r, from = -99, to = 99) => seenOn(design)[0].squares.flat().filter(([c, y]) => y === r && c >= from && c <= to).toSorted((a, b) => a[0] - b[0]);
// The canvas over a picture has just what takes the color.
const isChosen = (it, [c, r], view = 0) => { const [, chosen] = it.all('.recolor-pic')[view].querySelectorAll('canvas'), { x, y, w } = seenOn(it.me.design)[view], k = chosen.width / w; return chosen.getContext('2d').getImageData((c - x) * k + (k >> 1), (r - y) * k + (k >> 1), 1, 1).data[3] > 0; };

test('a click on one square switches that one, before any color is chosen, and the next color is on all but that', () => {
  const mallow = read('ghost'), it = begin(mallow);
  assert.equal(it.all('.recolor-pic').length, seenOn(mallow).length, 'its pictures are there in its own colors');
  pixels(it);
  const [one, two] = rowOf(mallow, -11), at = placesOn(mallow).front.get(String(one));
  assert.ok(isChosen(it, one) && isChosen(it, two));
  it.click(one);
  assert.deepEqual([count(marksOf(it).front), marksOf(it).front[at.row][at.col], isChosen(it, one), isChosen(it, two)], [1, '-', false, true]);
  it.set({ skin: 'red' });
  assert.equal(squareColor(it.me, 'front', at.col, at.row, 0), mallow.body.palette[at.letter]);
  assert.notEqual(squareColor(it.me, 'front', at.col + 1, at.row, 0), squareColor(plain(mallow), 'front', at.col + 1, at.row, 0));
  // One that stays by its letter takes the color, of that skin and of every other.
  const cheek = rowOf(mallow, -9).find(square => 'pP'.includes(placesOn(mallow).front.get(String(square)).letter)), its = placesOn(mallow).front.get(String(cheek));
  it.click(cheek);
  assert.equal(marksOf(it).front[its.row][its.col], '+');
  for (const skin of ['red', 'blue', 'rainbow']) { it.set({ skin }); assert.notEqual(squareColor(it.me, 'front', its.col, its.row, 0), mallow.body.palette[its.letter], skin); }
  it.click(one); it.click(cheek);
  assert.deepEqual(it.paint(), {}, 'both once more: as it was');
});

test('a pull does with every square on its way what it does with the first, also a quick one, and is one step', async () => {
  const mallow = read('ghost'), it = begin(mallow, { skin: 'gold' }), row = rowOf(mallow, -11);
  pixels(it);
  it.click(row[3]);
  const before = it.changes;
  it.drag(it.at(row[0]), it.at(row.at(-1)));
  assert.deepEqual([count(marksOf(it).front), it.changes - before], [row.length, 1]);
  // Back over one of them it does nothing more, and off its picture it goes on afterwards.
  await it.undo();
  assert.equal(count(marksOf(it).front), 1);
  it.drag(it.at(row[0]), it.at(row[1]), it.at(row[0]));
  assert.equal(count(marksOf(it).front), 3);
  // One that is broken off changes nothing, also not what is seen.
  const seen = row.map(square => isChosen(it, square));
  it.pointer('pointerdown', it.at(row[5])); it.pointer('pointermove', it.at(row[8]));
  assert.notDeepEqual(row.map(square => isChosen(it, square)), seen);
  it.pointer('pointercancel', it.at(row[8]));
  assert.deepEqual([row.map(square => isChosen(it, square)), count(marksOf(it).front)], [seen, 3]);
});

test('what is chosen in another window while a pull goes on stays: only the squares of the pull are added', () => {
  const mallow = read('ghost'), it = begin(mallow, { skin: 'red' }), row = rowOf(mallow, -11), [other] = rowOf(mallow, -14);
  pixels(it);
  it.pointer('pointerdown', it.at(row[0])); it.pointer('pointermove', it.at(row[1]));
  it.set({ paint: choiceOf(mallow, { p: true }, 'red').withSquares([placesOn(mallow).front.get(String(other))], false) });
  it.pointer('pointermove', it.at(row[2])); it.pointer('pointerup', it.at(row[2]));
  assert.deepEqual([it.paint().p, count(marksOf(it).front)], [true, 4]);
  assert.deepEqual([other, ...row.slice(0, 4)].map(square => isChosen(it, square)), [false, false, false, false, true]);
});

test('a square that changes more than one is seen on every picture it changes while the pointer is down, and goes back everywhere', () => {
  // An arm in one color has no squares of its own. And the two sides of a player skin can be one drawing.
  const tux = read('tux'), courier = playerOf('courier');
  const same = (design, fits) => Object.values(placesOn(design)).flatMap((places, view) => [...places].filter(([, one]) => fits(one)).map(([at]) => [at.split(',').map(Number), view]));
  for (const [design, all, least] of [[tux, same(tux, ({ key, letter }) => !key && letter === 'arms'), 8], [courier, same(courier, ({ key, col, row }) => key === 'side' && col === 1 && row === 2), 2]]) {
    const it = begin(design, { skin: 'red' }), now = () => all.map(([square, view]) => isChosen(it, square, view)), [first] = all;
    pixels(it);
    const before = now();
    assert.ok(all.length >= least && new Set(all.map(([, view]) => view)).size === 2, `${design.id}: ${all.length}`);
    it.pointer('pointerdown', it.at(...first));
    assert.deepEqual([now(), it.paint()], [before.map(isOn => !isOn), {}], `${design.id}: it is seen`);
    it.pointer('pointercancel', it.at(...first));
    assert.deepEqual([now(), it.paint()], [before, {}], `${design.id}: broken off`);
    it.click(...first);
    assert.deepEqual(now(), before.map(isOn => !isOn), `${design.id}: and stays so`);
  }
});

test('an area that is switched takes its single squares along', () => {
  const mallow = read('ghost'), it = begin(mallow, { skin: 'red' }), [one] = rowOf(mallow, -11);
  pixels(it);
  it.click(one);
  click(it.on('recolor:by:areas'));
  it.click(rowOf(mallow, -11)[4]);
  assert.deepEqual(it.paint(), {}, 'part of it stayed: a click makes all of it take the color');
});

test('a limb in one color has no squares: all of it is switched', () => {
  const bot = read('tux'), limb = [...placesOn(bot).front].find(([, { key }]) => !key), it = begin(bot, { skin: 'red' });
  assert.ok(limb, 'it has one');
  pixels(it);
  it.click(limb[0].split(',').map(Number));
  assert.ok(typeof it.paint()[limb[1].letter] === 'boolean' && !it.paint().squares);
});

test('with the arrow keys from square to square, past what can’t be chosen, and from one picture to the next', () => {
  const mallow = read('ghost'), it = begin(mallow, { skin: 'red' });
  pixels(it);
  const pick = page.find('.recolor-pick'), here = () => page.find('.recolor-pick');
  press(pick, 'ArrowRight'); press(here(), 'ArrowDown'); press(here(), 'ArrowDown'); press(here(), ' ');
  assert.equal(count(marksOf(it).front), 1);
  press(here(), 'ArrowRight'); press(here(), ' ');
  assert.ok(marksOf(it).front.some(row => row.includes('--')), 'after a square was switched it goes on from there');
  for (let i = 0; i < 40; i++) press(here(), 'ArrowRight');
  press(here(), 'Enter');
  assert.equal(count(Object.values(marksOf(it)).flat()), 3);
  assert.ok(Object.keys(marksOf(it)).some(key => key.startsWith('side')), Object.keys(marksOf(it)).join());
});

// What was chosen on the drawing it stands in is there in all others.
const marksIn = grid => (grid ?? []).flatMap(row => [...row]).filter(ink => ink?.on !== undefined).length;
test('squares that are chosen are there in every step of the idle animation, in every size and in each look that has that place', () => {
  for (const id of ['ghost', 'duck', 'medusa', 'camelia', 'zeus', 'goldfish']) {
    const design = read(id), it = begin(design, { skin: 'gold' }), { body } = design;
    pixels(it);
    for (const [view, name] of [[0, 'front'], [1, 'side']]) {
      const { at, x, y, w } = seenOn(design)[view] ?? { at: [] }, those = at.flatMap((n, i) => (n >= 0 ? [[i % w + x, Math.floor(i / w) + y]] : [])).filter(square => placesOn(design)[view ? 'right' : 'front'].get(String(square))?.key?.startsWith(name));
      if (!those.length) continue;
      const [c, r] = those[those.length >> 1];
      it.drag(it.at([c - 1, r], view), it.at([c + 1, r], view));
    }
    const { drawings } = it.me.look.design.body.ink, steps = body.cycle?.variants ?? [''];
    for (const [name, of] of [['front', body], ['side', body.side]]) {
      if (!Object.keys(marksOf(it)).some(key => key.split('.')[0] === name)) continue;
      const main = Object.keys(marksOf(it)).find(key => key.split('.')[0] === name);
      assert.ok(marksIn(drawings[main]) >= 1, `${id} ${main}`);
      for (const step of new Set(steps)) if (step ? of.variants?.[step]?.art : of.art) assert.ok(marksIn(drawings[step ? `${name}.${step}` : name]) >= 1, `${id}: ${name}, step “${step}”`);
      for (const size of Object.keys(of.sized ?? {})) assert.ok(marksIn(drawings[`${name}@${size}`]) >= 1, `${id}: ${name} at ${size}`);
    }
    // Every look can be drawn, and says a color for each of its squares.
    for (const look of [null, ...Object.keys(body.variants ?? {})]) for (const side of ['front', 'side']) {
      const { px, layers } = buildCompanion(it.me.look.design, { ...it.me.pose, ...it.me.shapes[side === 'side' ? 'side' : 'normal'], view: side, variant: look }, 0);
      for (const [c, r, tag, ink] of (layers ?? [{ px }]).flatMap(({ px, limb }) => px ?? limb.px)) if (tag[0] === '@') assert.match(it.me.look.color(tag, c, r, 0, ink), /^#[0-9a-f]{6}/i, `${id} ${look} ${tag}`);
    }
  }
});

test('squares of a drawing that has another size by now lie on nothing, and what isn’t a grid is none', () => {
  const mallow = read('ghost'), wide = mallow.body.art[0].length, h = mallow.body.art.length;
  const it = begin(mallow, { skin: 'red', paint: { squares: { front: packed(Array(h).fill('-'.repeat(wide + 1))) } } });
  assert.equal(squareColor(it.me, 'front', 5, 5, 0), squareColor({ design: mallow, look: lookFor(mallow, 'red') }, 'front', 5, 5, 0));
  assert.ok(it.paint().squares, 'but they are kept');
  for (const squares of [null, [], {}, 'front', { front: '--' }, { front: '' }, { front: ['--'] }, { front: 5 }, { front: '2x2' }, { front: '2x2:"' }, { front: '2x2:u' }, { front: '2x2:\\' }, { front: '2x2:GG' }, { front: '0x2:' }, { front: '65x2:G' }, { front: '2x65:G' }, { '#': '2x2:G' }]) {
    it.set({ paint: { squares } });
    assert.deepEqual(it.paint(), {}, JSON.stringify(squares));
  }
  // One of several that is none is left out alone.
  const front = packed(['-', '+']);
  for (const [name, broken] of [['side', '2x2:u'], ['side', ['--']], ['#', front]]) assert.deepEqual(checkPaint({ W: true, squares: { [name]: broken, front } }), { W: true, squares: { front } }, `${name}: ${broken}`);
});

const allOf = design => Object.values(placesOn(design)).flatMap(places => [...places.values()]);
test('two of three squares of a whole player skin chosen by hand take a few hundred characters, and each is what was chosen', () => {
  for (const name of Object.keys(TEST_SKINS)) {
    const design = playerOf(name), all = allOf(design), some = all.filter((_, i) => i % 3), before = choiceOf(design, {}, 'gold'), paint = before.withSquares(some, false), text = JSON.stringify(paint);
    assert.ok(all.length > 300 && text.length < 400, `${name}: ${text.length} characters for ${all.length} squares`);
    assert.deepEqual(checkPaint(JSON.parse(text)), paint, name);
    const its = choiceOf(design, paint, 'gold'), at = ({ key, col, row }) => `${key} ${col} ${row}`, chosen = new Set(some.map(at));
    assert.deepEqual(all.filter(one => its.takes(one) !== (!chosen.has(at(one)) && before.takes(one))), [], name);
  }
});

test('all squares of the largest drawing there can be, 48 by 48 from the front and from both sides, take less than 2,000 of the 16,384 characters there are for a companion', () => {
  const duck = read('duck'), { side } = LIMITS, art = Array(side).fill(duck.body.main.repeat(side)), design = { ...duck, body: { ...duck.body, art, side: { ...duck.body.side, art, left: { art } } } };
  const all = allOf(design), paint = choiceOf(design, {}, 'gold').withSquares(all, false), text = JSON.stringify(paint);
  assert.deepEqual([side, all.length, Object.keys(paint.squares)], [48, 3 * 48 * 48, ['front', 'side', 'left']]);
  assert.ok(text.length < 2000, `${text.length} characters`);
  assert.deepEqual(checkPaint(JSON.parse(text)), paint);
});

// The same raccoon, its arms a row longer: a design a person drew on, or a newer version of one of ours.
const longer = ({ body, ...design }) => ({ ...design, body: { ...body, arms: { ...body.arms, length: 4, art: [body.arms.art[0], body.arms.art[1], body.arms.art[1], body.arms.art[2]] } } });
const armsOf = (design, row, view = 'front') => [...placesOn(design)[view]].filter(([, its]) => its.key === 'arm' && its.row === row).map(([at]) => at.split(',').map(Number));
test('on an arm that has grown since, what was chosen stays, and its new squares can be chosen, too; on a shorter one the rest stays', () => {
  const raccoon = read('raccoon'), it = begin(raccoon, { skin: 'red' });
  pixels(it);
  it.click(armsOf(raccoon, 0)[0]);
  const { squares } = it.paint(), row = marksOf(it).arm[0];
  assert.equal(count(marksOf(it).arm), 1);
  const grown = begin(longer(raccoon), { skin: 'red', paint: { squares } });
  pixels(grown);
  assert.deepEqual([isChosen(grown, armsOf(grown.me.design, 0)[0]), isChosen(grown, armsOf(grown.me.design, 2)[0])], [false, true]);
  grown.click(armsOf(grown.me.design, 2)[0]);
  assert.deepEqual([marksOf(grown).arm.length, marksOf(grown).arm[0], count(marksOf(grown).arm)], [4, row, 2]);
  const shorter = begin(raccoon, { skin: 'red', paint: { squares: { arm: packed([row, '..', '..', '--']) } } });
  pixels(shorter);
  shorter.click(armsOf(raccoon, 1)[0]);
  assert.deepEqual([marksOf(shorter).arm.length, marksOf(shorter).arm[0], count(marksOf(shorter).arm)], [3, row, 2]);
});

test('what was painted on the part of an arm that is new since is still seen', () => {
  // (A color in a player skin's own pixels: with a color picked it goes along with that of its fur.)
  const bare = longer(read('raccoon')), painted = { ...bare, body: { ...bare.body, ink: { colors: { a: '#ff5fa2' }, drawings: { arm: ['..', '..', '..', 'aa'] }, follows: { a: 'G' } } } };
  const hand = (design, paint) => { const me = makeCompanion(design, 1); applySettings(me, { skin: 'red', paint }); return squareColor(me, 'arm', 0, 3, 0); };
  assert.notEqual(hand(painted, {}), hand(bare, {}));
  assert.equal(hand(painted, { squares: { arm: packed(['-.', '..', '..']) } }), hand(painted, {}));
});
