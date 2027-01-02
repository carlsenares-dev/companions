// Rules that hold for every skin fitted to a companion that was drawn anew (engine/own-skin.js), written without looking at
// how it works. Its parts have their own tests in tools/own-skin.test.mjs.
// The kept skin contract in FORMATS-DESIGN.md 2.1–2.3, through fitting and the file and design checks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cleanDesign } from '../engine/design-check.js';
import { LOOK_GROUPS } from '../engine/look-groups-data.js';
import { cleanOwnSkin, writeSkin } from '../engine/own-file.js';
import { fitSkin, groupsOf } from '../engine/own-skin.js';
import { limbDrawings } from '../engine/drawings.js';

const read = path => JSON.parse(readFileSync(new URL('../companions/' + path, import.meta.url), 'utf8'));
const ours = read('index.json').map(id => read(id + '/design.json')).filter(d => d.body.art);
const inks = { a: '#fa4698', b: '#ffe086' }, id = 'my-000000000001';
const map = (obj, fn) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fn(v, k)]));
const occupied = c => c !== '.' && c !== ' ';
const grid = (art, fn) => art.map((row, r) => [...row].map((c, i) => occupied(c) ? fn(c, r, i) : '.').join(''));
const count = rows => (rows?.join('').match(/[^. ]/g) ?? []).length;
const painted = (on, ink = grid(on, (_, r) => r % 2 ? 'b' : 'a')) => ({ on, ink });

function drawings(body) {
  const out = {};
  for (const [view, part] of [['front', body], ['side', body.side], ['left', body.side?.left]]) {
    if (part?.art) out[view] = part.art;
    for (const [key, { art }] of Object.entries(part?.variants ?? {})) if (art) out[view + '.' + key] = art;
    for (const [key, { art }] of Object.entries(part?.sized ?? {})) if (art) out[view + '@' + key] = art;
  }
  return Object.assign(out, Object.fromEntries(limbDrawings(body)));
}

// Behind a companion with an idle animation one drawing left plain leaves all of them plain there.
const behindIdle = (body, key) => !!body.cycle && /^(behind|sideBehind|leftBehind)\./.test(key);

function kept(entries, extra = {}) {
  const palette = {};
  for (const { on } of Object.values(entries)) for (const c of on.join('')) if (occupied(c)) palette[c] = '#765432';
  const saved = { id, name: 'Evening', palette, colors: {}, inks, drawings: entries, ...extra };
  assert.deepEqual(cleanOwnSkin(saved), { skin: saved, left: false });
  return saved;
}

function check(result, saved, today, again) {
  assert.ok(result.skin, 'the skin can still be worn');
  assert.deepEqual([...result.again].sort(), [...again].sort(), 'drawings to fit again');
  const ink = result.skin.ink;
  for (const [letter, color] of Object.entries(ink?.colors ?? {})) assert.equal(color, saved.inks[letter], letter);
  for (const color of Object.values(ink?.plain ?? {})) assert.ok(Object.values(saved.inks).includes(color), color);
  const grids = ink?.drawings ?? {};
  for (const [key, rows] of Object.entries(grids)) {
    assert.ok(today[key], key + ' still exists');
    assert.equal(rows.length, today[key].length, key + ' height');
    assert.ok(count(rows), key + ' has ink to show');
    rows.forEach((row, r) => {
      assert.equal(row.length, today[key][r].length, key + ' width');
      [...row].forEach((letter, c) => {
        if (letter === '.') return;
        assert.ok(occupied(today[key][r][c]), `${key} ink at ${c},${r} lies on the figure`);
        assert.ok(Object.hasOwn(ink.colors, letter), key + ' only uses the person’s ink');
      });
    });
  }
  return grids;
}

for (const design of ours) test(design.id + ' keeps the seeded paint square for square', () => {
  let seed = 0x7e1a2026;
  const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24;
  const today = drawings(design.body);
  // (The steps of an idle animation aren't left plain one by one: with a plain one all of them are.)
  const isStep = key => design.body.cycle?.variants.includes(key.split('.')[1] ?? '');
  // (Drawings shown quickly one after the other have their paint together or not at all, so they are left plain together, too.
  // Where their view's main drawing is one of them, it's what holds them: they are all plain when it is.)
  const together = groupsOf(design, design.body, new Map(Object.entries(today))).filter(group => !group.includes('front')), left = new Map();
  const isLeft = key => {
    const own = roll() < 80, group = together.find(keys => keys.includes(key));
    if (!group) return own;
    if (!left.has(group)) left.set(group, own);          // (a main drawing comes before its looks)
    return left.get(group) || (own && group.some(one => ['side', 'left'].includes(one)));
  };
  const saved = kept(map(today, (on, key) => {
    if (!count(on) || (key !== 'front' && !isStep(key) && !behindIdle(design.body, key) && isLeft(key))) return { on, plain: true };
    let first = true;
    return painted(on, grid(on, () => {
      if (first) { first = false; return 'a'; }
      return '....ab'[roll() % 6];
    }));
  }), { palette: design.body.palette });
  const result = fitSkin(saved, design);
  const expected = Object.fromEntries(Object.entries(saved.drawings).filter(([, d]) => d.ink).map(([key, d]) => [key, d.ink]));
  assert.deepEqual(check(result, saved, today, []), expected);
  const checked = cleanDesign({ ...design, skins: { ...design.skins, [id]: result.skin } }, { made: false });
  assert.deepEqual(checked.notes, []);
  assert.deepEqual(checked.design.skins[id], result.skin);
});

const figure = ['...ABC....', '..ABCDE...', '.ABCDEFG..', '.ABFDFGH..', '.ABCDGHH..',
  'IABCDEFGHI', 'IABCDEFGHI', '.BCDEFGH..', '..C..FG...', '..CC.FGG..'];
const band = [...'ABCDEFGHIJ'].map(letter => letter.repeat(10));
const bare = ['QQQQQQQQQQ'];
const variants = arts => map(arts, art => ({ art }));
function design(art = figure, looks = {}, extra = {}) {
  return { id: 'outside', name: 'Outside', body: { kind: 'art', art, eyes: { style: 'none' }, variants: variants(looks),
    palette: Object.fromEntries([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => [c, '#765432'])), ...extra } };
}
const redraw = (rows, at, line) => rows.map((row, i) => i === at ? line : row);
const pad = (rows, side) => ({
  top: ['.'.repeat(rows[0].length), ...rows], bottom: [...rows, '.'.repeat(rows[0].length)],
  left: rows.map(row => '.' + row), right: rows.map(row => row + '.'),
})[side];

for (const side of ['top', 'bottom', 'left', 'right']) test('one more row or column at the ' + side, () => {
  const saved = kept({ front: painted(figure) }), today = design(pad(figure, side));
  const grids = check(fitSkin(saved, today), saved, drawings(today.body), ['front']);
  assert.deepEqual(grids, { front: pad(saved.drawings.front.ink, side) });
});

for (const [name, art] of [
  ['changed squares', redraw(figure, 1, '..AB.DE...')],
  ['a foot moved one square', redraw(figure, 9, '.CC..FGG..')],
  ['a renamed letter', figure.map(row => row.replaceAll('I', 'Z'))],
]) test(name, () => {
  const saved = kept({ front: painted(figure) }), today = design(art);
  const grids = check(fitSkin(saved, today), saved, drawings(today.body), ['front']);
  assert.ok(count(grids.front) >= 0.8 * count(saved.drawings.front.ink), 'most of the paint survives');
});

test('a look joins, a look goes, and a deliberately plain look stays plain after a redraw', () => {
  const saved = kept({ front: painted(figure), 'front.gone': painted(figure), 'front.plain': { on: figure, plain: true } });
  const today = design(figure, { added: figure, plain: pad(figure, 'top'), empty: bare });
  const grids = check(fitSkin(saved, today), saved, drawings(today.body), ['front.added', 'front.plain', 'front.empty']);
  assert.deepEqual(grids, { front: saved.drawings.front.ink, 'front.added': saved.drawings.front.ink });
});

for (const [name, savedBand, art, passes] of [
  ['80% of paint lands', band, band.slice(0, 8), true],
  ['70% of paint lands', band, band.slice(0, 7), false],
  ['80% of new squares are placed', band.slice(0, 8), band.slice(0, 8).concat(Array(2).fill(bare[0])), true],
  ['70% of new squares are placed', band.slice(0, 7), band.slice(0, 7).concat(Array(3).fill(bare[0])), false],
]) test(name, () => {
  const saved = kept({ front: painted(savedBand), 'front.rest': painted(savedBand), side: painted(savedBand) });
  const today = design(art, { rest: savedBand }, { side: { art: savedBand } });
  const grids = check(fitSkin(saved, today), saved, drawings(today.body), ['front']);
  assert.deepEqual(grids, passes ? {
    front: art.map((row, i) => row === bare[0] ? '.'.repeat(10) : saved.drawings.front.ink[i]),
    'front.rest': saved.drawings['front.rest'].ink, side: saved.drawings.side.ink,
  } : {});
});

test('a failed side clears its view, including unchanged looks and a drawn left survives', () => {
  const saved = kept(map({ front: band, side: band, 'side.rest': band, left: band }, art => painted(art)));
  const today = design(band, {}, { side: { art: band.slice(0, 6), variants: variants({ rest: band }), left: { art: band } } });
  const grids = check(fitSkin(saved, today), saved, drawings(today.body), ['side']);
  assert.deepEqual(grids, { front: saved.drawings.front.ink, left: saved.drawings.left.ink });
});

// (With an empty row below: a step with the very outline of the main drawing has its paint square for square.)
for (const n of [5, 6]) test(`a cycle under a look uses the group's total (${n * 10 + 100}/200)`, () => {
  const saved = kept(map({ front: band, 'front.step': band, 'front.under': band }, art => painted(art)));
  const today = design(band, { step: pad(band.slice(0, n).concat(Array(10 - n).fill(bare[0])), 'bottom'), under: band },
    { cycle: { variants: ['step'], under: ['under'], every: 100 } });
  const grids = check(fitSkin(saved, today), saved, drawings(today.body), ['front.step']);
  assert.deepEqual(Object.keys(grids).sort(), n === 6 ? ['front', 'front.step', 'front.under'] : ['front']);
  if (n === 6) assert.deepEqual(grids['front.step'], saved.drawings.front.ink.slice(0, 6).concat(Array(5).fill('.'.repeat(10))));
});

test('a measured group drops together when it has no main drawing returning to it', () => {
  const group = LOOK_GROUPS.medusa.find(keys => keys.includes('front.coil'));
  const [steady, ruined] = group.map(key => key.split('.')[1]);
  const saved = kept(map({ front: band, ['front.' + steady]: band, ['front.' + ruined]: band }, art => painted(art)));
  const today = { ...design(band, { [steady]: band, [ruined]: bare }), id: 'medusa' };
  const grids = check(fitSkin(saved, today), saved, drawings(today.body), ['front.' + ruined]);
  assert.deepEqual(grids, { front: saved.drawings.front.ink });
});

test('a play drops both pictures when their combined landing falls below 80%', () => {
  const play = 'my-000000000002', first = play + '-0', second = play + '-1';
  const saved = kept(map({ front: band, ['front.' + first]: band, ['front.' + second]: band }, art => painted(art)));
  const today = { ...design(band, { [first]: pad(band, 'right'), [second]: bare }),
    plays: [{ id: play, label: 'Wave', as: 'idle', view: 'front', steps: [[first, 100], [second, 100]] }] };
  for (const picture of Object.values(today.body.variants)) Object.assign(picture, { arms: false, legs: [], hanging: false });
  const grids = check(fitSkin(saved, today), saved, drawings(today.body), ['front.' + first, 'front.' + second]);
  assert.deepEqual(grids, { front: saved.drawings.front.ink });
});

test('a cycle with the painted front keeps what lands; with a frame where nothing lands all of that view is plain', () => {
  const saved = kept(map({ front: band, 'front.wave': band, 'front.blank': band }, art => painted(art)));
  const wave = pad(band.slice(0, 4).concat(Array(6).fill(bare[0])), 'bottom');
  const cycle = { variants: ['', 'wave'], every: 100 }, today = design(band, { wave, blank: bare }, { cycle }), result = fitSkin(saved, today);
  const flashing = design(band, { wave, blank: bare }, { cycle: { ...cycle, variants: ['', 'wave', 'blank'] } });
  assert.deepEqual(fitSkin(saved, flashing).skin.ink.drawings, {});
  assert.deepEqual(check(result, saved, drawings(today.body), ['front.wave', 'front.blank']), {
    front: saved.drawings.front.ink, 'front.wave': saved.drawings.front.ink.slice(0, 4).concat(Array(7).fill('.'.repeat(10))),
  });
  assert.equal(result.skin.ink.plain.A, inks.a);
});

test('a new drawing takes the most similar painted drawing, even when it was a different look', () => {
  const other = band.slice(0, 8).concat(Array(2).fill(bare[0]));
  const saved = kept({ front: painted(band), 'front.old': painted(other, grid(other, () => 'b')) });
  const today = design(band, { new: other });
  assert.deepEqual(check(fitSkin(saved, today), saved, drawings(today.body), ['front.new']), {
    front: saved.drawings.front.ink, 'front.new': saved.drawings['front.old'].ink,
  });
});

test('another companion’s drawings make this skin unwearable', () => {
  const bit = ours.find(d => d.id === 'bit'), dog = ours.find(d => d.id === 'dog');
  const saved = kept(map(drawings(bit.body), art => painted(art)), { palette: bit.body.palette });
  assert.equal(fitSkin(saved, { ...bit, body: dog.body }).skin, null);
});

function reverseKeys(value) {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).reverse().map(([k, v]) => [k, reverseKeys(v)]));
}

test('reordering two equally similar one-square drawings keeps the new look’s ink', () => {
  const saved = kept({ front: painted(['A'], ['a']), 'front.wave': painted(['A'], ['b']) });
  const today = design(['A'], { wave: ['A'], new: ['A'] });
  const result = fitSkin(saved, today);
  assert.deepEqual(fitSkin(saved, reverseKeys(today)), result, 'today’s design keys');
  assert.deepEqual(fitSkin(reverseKeys(saved), today), result, 'kept skin keys');
});

test('fitting is repeatable, pure, and stable after saving again', () => {
  const saved = kept({ front: painted(figure), 'front.wave': painted(figure, grid(figure, () => 'b')) });
  const today = design(pad(figure, 'left'), { wave: pad(figure, 'left'), rest: figure, empty: bare });
  const before = JSON.stringify([saved, today]);
  const result = fitSkin(saved, today), snapshot = structuredClone(result);
  const art = drawings(today.body);
  const grids = check(result, saved, art, Object.keys(art));
  assert.deepEqual(fitSkin(saved, today), snapshot);
  assert.equal(JSON.stringify([saved, today]), before);
  const resaved = kept(map(art, (on, key) => grids[key] ? painted(on, grids[key]) : { on, plain: true }));
  assert.deepEqual(fitSkin(resaved, today), { skin: snapshot.skin, again: [] });
});

for (const [companion, from] of [['medusa', 'mosaic'], ['persephone', 'golden'], ['persephone', 'winterqueen']]) {
  test(`from ${companion}.${from} uses its own drawings and keeps its fields`, () => {
    const today = ours.find(d => d.id === companion), base = today.skins[from];
    const body = { ...today.body, ...base.body, side: { ...today.body.side, ...base.body.side } };
    const art = drawings(body), letter = [...art.front.join('')].find(occupied);
    const entries = map(art, on => count(on) ? painted(on) : { on, plain: true });
    const saved = kept(entries, { from, colors: { [letter]: '#aabbcc' } });
    const result = fitSkin(saved, today);
    const expected = Object.fromEntries(Object.entries(entries).filter(([, d]) => d.ink).map(([key, d]) => [key, d.ink]));
    assert.deepEqual(check(result, saved, art, []), expected);
    for (const [key, value] of Object.entries(base)) {
      if (key !== 'label' && key !== 'colors') assert.deepEqual(result.skin[key], value, key);
    }
    assert.equal(result.skin.label, saved.name);
    assert.deepEqual(result.skin.colors, { ...base.colors, ...saved.colors });
    assert.ok(!Object.hasOwn(result.skin, 'from'));
  });
}

test('a missing from falls back to our front and asks for that skin again', () => {
  const saved = kept({ front: painted(figure) }, { from: 'gone' });
  const today = design();
  const result = fitSkin(saved, today);
  assert.deepEqual(check(result, saved, drawings(today.body), ['from']), { front: saved.drawings.front.ink });
  assert.ok(!Object.hasOwn(result.skin, 'from'));
});

test('160 drawings and 100,000 squares fit the companion with the most drawings in under 1 s CPU', t => {
  const [today] = ours.map(d => [d, Object.keys(drawings(d.body)).length]).sort((a, b) => b[1] - a[1])[0];
  const entries = { front: painted(pad(today.body.art, 'right')) };
  const area = ({ on }) => on.length * on[0].length;
  for (let i = 0; i < 157; i++) {
    const row = today.body.art[i % today.body.art.length].repeat(4).slice(0, 48);
    entries['front.old' + i] = painted(Array(13).fill(row));
  }
  const remaining = 100000 - Object.values(entries).reduce((n, d) => n + area(d), 0);
  const large = Math.floor((remaining - 1) / 48);
  entries['front.last'] = painted(Array(large).fill('A'.repeat(48)));
  entries['front.tail'] = painted(['A'.repeat(remaining - large * 48)]);
  const saved = kept(entries);
  assert.equal(Object.keys(entries).length, 160);
  assert.equal(Object.values(entries).reduce((n, d) => n + area(d), 0), 100000);
  assert.ok(Buffer.byteLength(writeSkin({ for: today.id, skin: saved })) <= 262144);
  const start = process.cpuUsage();
  const result = fitSkin(saved, today);
  const { user, system } = process.cpuUsage(start), ms = (user + system) / 1000;
  t.diagnostic(`${today.id}, ${Object.keys(drawings(today.body)).length} drawings, ${ms.toFixed(1)} ms CPU`);
  assert.ok(ms < 1000, `fit took ${ms.toFixed(1)} ms CPU`);
  assert.ok(result.skin);
});
