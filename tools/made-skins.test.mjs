// The skins somebody made for a companion of their own: in its source (engine/made-source.js, maker/source.js), fitted to
// what is built from it (maker/plans/skins.js), and in its files (engine/made-file.js, maker/room.js, maker/drafts.js).
//   node --test tools/made-skins.test.mjs        RUNS=5000 for more companions by chance, SEED=100 for others
import { pretendRuntime } from './lib/pretend-runtime.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanDesign } from '../engine/design-check.js';
import { LIMITS, bytesIn, cleanName, readDraft, readKept, readMade, withId, writeDraft, writeMade } from '../engine/made-file.js';
import { cleanOwnSkin } from '../engine/own-file.js';
import { fitSkin } from '../engine/own-skin.js';
import { squareColor } from '../engine/drawings.js';
import { SKINS, lookFor } from '../engine/skins.js';
import { openColoring } from '../maker/coloring.js';
import { createMade } from '../maker/companions.js';
import { createDrafts } from '../maker/drafts.js';
import { pieceOf } from '../maker/editor/selection.js';
import { createWork } from '../maker/editor/work.js';
import { build, sideToPaint } from '../maker/plans/free.js';
import { hasRoom } from '../maker/room.js';
import * as change from '../maker/source.js';
import { createKept } from '../preview/kept.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { bindMade } from '../runtime/made.js';
import { STRINGS } from '../ui/strings.js';
import { anySource, anyWalker, drawing, marked, NONE } from './lib/drawn-sources.mjs';
import { anySkin, coloredFor, crowded, filler, skinId } from './lib/made-skins.mjs';

const { addSkin, cleanSource, createHistory, MOST, PAINT_LETTERS, removeSkin, renameSkin, replaceSkin } = change;
const RUNS = Number(process.env.RUNS) || 1000, SEED = Number(process.env.SEED) || 0;
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const ID = 'my-000000007777', PINK = '#ff5fa2', TEAL = '#1fa3a0', GOLD = '#ffe08a';
const FIVE = ['bit', 'clawd', 'dachshund', 'jellyfish', 'lamp'].map(name => [name, frozen(cleanSource(JSON.parse(read(`./maker/${name}.json`))))]);
const bit = FIVE[0][1];

const withSkins = (source, ...skins) => skins.reduce((now, skin) => { const next = addSkin(now, skin); assert.notEqual(next, now, 'it takes that skin'); return next; }, source);
const fileOf = (source, { id = ID, name = 'Pebble' } = {}) => writeMade({ design: { id, ...build(source, { name }).design }, source });
const draftOf = (source, more) => writeDraft({ name: 'Pebble', source, ...more });
const readAgain = text => JSON.parse(text), opened = text => readMade(text, { source: true });
// A file whose source is changed as text, by somebody who knows nothing about it.
const changed = (text, does) => { const json = readAgain(text); does(json.source, json); return JSON.stringify(json); };
// What is seen on a drawing of a companion in one of its skins: the color of every square.
function seen(design, id, key = 'front') {
  const rows = key === 'side' ? design.body.side.art : design.body.art, me = { design, look: lookFor(design, id) };
  return rows.map((row, r) => [...row].map((ch, c) => squareColor(me, key, c, r, 0)?.toLowerCase() ?? null));
}
// A small one whose squares are easy to count: a body, a belly, two legs, two eyes.
const SMALL = ['BBBBBBBB', 'BBBBBBBB', 'BKBBBBKB', 'BBBWWBBB', 'BBBWWBBB', 'BBBBBBBB', '.DD..DD.', '.DD..DD.'];
const small = ({ rows = SMALL, ...more } = {}) => frozen(drawing(rows, { kind: 'legs', legs: marked([1, 6, 2, 7], [5, 6, 6, 7]), eyes: marked([1, 2, 1, 2], [6, 2, 6, 2]), ...more }));
const coloring = (source, id = skinId(1), name = 'Sunset') => { const { skins, ...bare } = build(source, { name: 'Pebble' }).design; return openColoring(bare, { id, name }); };
const only = (source, does, id) => { const it = coloring(source, id); does(it); const skin = it.result(); assert.ok(!skin.problem, skin.problem); return frozen(skin); };

// ---------- in the source and in its files ----------

test('a source without skins is as it always was, to the letter', () => {
  for (const name of ['./maker/saved-free-1.json', './maker/saved-free-2.json']) {
    const text = read(name).trim(), file = opened(text);
    assert.equal(file.locked, undefined, name);
    assert.ok(!('skins' in file.source));
    assert.equal(writeMade(file), JSON.stringify(readAgain(text)), name);
  }
  for (const [name, source] of FIVE) {
    assert.ok(!('skins' in source) && !('skins' in build(source).design) && !('skins' in build(source)), name);
    const skin = coloredFor(source, 1);
    assert.equal(fileOf(removeSkin(withSkins(source, skin), skin.id)), fileOf(source), `${name}: the last one taken out`);
    assert.equal(draftOf(removeSkin(withSkins(source, skin), skin.id)), draftOf(source));
  }
  const kept = readKept(read('./skin/saved-1.json'));
  assert.ok(!kept.problem && !kept.locked);
});

test('files with skins: written, read and written again they are the same, and nothing is locked', () => {
  for (const [name, source] of FIVE) for (const n of [1, 3, MOST.skins]) {
    const all = withSkins(source, ...Array.from({ length: n }, (_, i) => coloredFor(source, i + 1))), text = fileOf(all), draft = draftOf(all);
    const file = opened(text), kept = readDraft(draft);
    assert.deepEqual([file.locked, file.problem, kept.locked], [undefined, undefined, undefined], name);
    assert.deepEqual(file.source, all, name);
    assert.deepEqual(Object.keys(file.design.skins), all.skins.map(({ id }) => id));
    assert.equal(writeMade(file), text, name);
    assert.equal(writeDraft(kept), draft, name);
    assert.deepEqual(build(file.source, { name: 'Pebble' }).design.skins, file.design.skins, `${name}: built from what was read`);
  }
});

test('each is what the check of skins gives for one in its source: whatever else there is locks both files', () => {
  const source = withSkins(bit, coloredFor(bit, 1), coloredFor(bit, 2)), text = fileOf(source), draft = draftOf(source), [first, second] = source.skins;
  const locks = (does, left, why) => {
    const wrong = changed(text, does), file = opened(wrong), kept = readDraft(changed(draft, does));
    assert.deepEqual([file.locked, kept.locked], [true, true], why);
    assert.deepEqual(file.source.skins, left, why);
    assert.deepEqual(kept.source.skins, left, why);
    assert.deepEqual(file.design, opened(text).design, `${why}: what is on screen stays`);
  };
  locks(s => { s.skins[0].from = 'gold'; }, [first, second], 'a skin in its companion says nothing of another one');
  locks(s => { s.skins[0].for = 'ghost'; }, [first, second], 'nor of a companion');
  locks(s => { s.skins[0].later = 1; }, [first, second], 'a field nobody knows');
  locks(s => { s.skins[1].drawings.wing = s.skins[1].drawings.front; }, [first, second], 'a drawing nobody knows');
  locks(s => { s.skins[1].id = 'bit'; }, [first], 'an id of ours');
  locks(s => { s.skins[1].id = 'gold'; }, [first], 'the name of a shared skin');
  locks(s => { s.skins[1].id = s.skins[0].id; }, [first], 'the same id twice');
  locks(s => { s.skins.splice(1, 0, null, 5, 'x', []); }, [first, second], 'what is no skin');
  locks(s => { s.skins = { 0: s.skins[0] }; }, undefined, 'no list');
  const full = withSkins(bit, ...Array.from({ length: MOST.skins }, (_, i) => coloredFor(bit, i + 1)));
  assert.equal(MOST.skins, 12);
  const over = changed(fileOf(full), s => { s.skins.push({ ...s.skins[0], id: skinId(50) }); });
  assert.deepEqual([opened(over).locked, opened(over).source.skins.length], [true, 12], 'one too many');
  assert.equal(opened(changed(fileOf(bit), s => { s.skins = []; })).locked, undefined, 'an empty list says nothing that could be lost');
});

test('no skin of the engine has an id that somebody could get', () => {
  for (const id of Object.keys(SKINS)) assert.ok(!id.startsWith('my-'), id);
});

test('a file from later: its text stays as it is, nothing is written over it, and what it had is never saved thinner', async t => {
  const source = withSkins(bit, coloredFor(bit, 1), coloredFor(bit, 2));
  const later = changed(fileOf(source), s => { s.skins[0].later = { shine: 1 }; s.skins.push({ id: skinId(9), kind: 'new' }); });
  const { host, texts, writes } = await pretendHost({ made: { [ID]: later }, drafts: { [ID]: draftOf(cleanSource(readAgain(later).source), { was: null }) } });
  const { made, drafts } = await windowOn(t, host);
  assert.equal(made.drawing(ID).locked, true);
  assert.equal((await made.change(ID, { name: 'Other' })).refused.code, 'newer');
  const thin = cleanSource(readAgain(later).source), { design } = build(thin, { name: 'Pebble' });
  const used = await made.changeDrawn(ID, { design, source: thin, name: 'Pebble' }, () => true);
  assert.equal(used.refused.code, 'newer');
  // The draft looks just like what this version sees of it. That isn't all there is, so it isn't taken for nothing new.
  assert.ok(texts.drafts.get(ID), 'the draft is still there');
  assert.equal(texts.made.get(ID), later);
  assert.deepEqual(writes, []);
  // A copy beside it has all of it too, with another id.
  const taken = await made.takeIn(changed(later, (s, file) => { file.design.name = 'Copy'; }), { how: 'both' });
  const copy = texts.made.get(taken.id);
  assert.notEqual(taken.id, ID);
  assert.deepEqual(readAgain(copy).source, readAgain(later).source, 'also what nobody knows here');
  assert.equal(texts.made.get(ID), later);
});

test('"keep both" gives the companion another id and leaves its skins alone', () => {
  const text = fileOf(withSkins(bit, coloredFor(bit, 1), coloredFor(bit, 2))), copy = withId(text, 'my-000000008888');
  assert.equal(copy, text.replace(ID, 'my-000000008888'));
  const [one, other] = [text, copy].map(opened);
  assert.equal(other.locked, undefined);
  assert.deepEqual(other.source, one.source);
  assert.deepEqual(other.design.skins, one.design.skins);
});

// ---------- the four functions for them ----------

test('add, replace, rename and take out: each a step that Undo takes back, and all else is the same object', () => {
  const [a, b, c] = [1, 2, 3].map(n => frozen(coloredFor(bit, n))), start = frozen(withSkins(bit, a, b)), history = createHistory(start);
  const again = only(start, it => it.paint('front', [[3, 3], [4, 3]], TEAL), b.id);
  const steps = [
    ['add', s => addSkin(s, c), [a, b, c]],
    ['replace', s => replaceSkin(s, again), [a, again, c]],
    ['rename', s => renameSkin(s, a.id, '  Other   name '), [{ ...a, name: 'Other name' }, again, c]],
    ['take out', s => removeSkin(s, b.id), [{ ...a, name: 'Other name' }, c]],
  ];
  const all = [start];
  for (const [what, does, skins] of steps) {
    const before = history.now(), now = frozen(history.push(does(before)));
    assert.deepEqual(now.skins, skins, what);
    assert.deepEqual({ ...now, skins: null }, { ...before, skins: null }, `${what}: nothing else`);
    assert.ok(now.front === before.front && now.colors === before.colors && now.side === before.side);
    for (const skin of now.skins) assert.ok(before.skins.includes(skin) || !before.skins.some(one => one === skin || JSON.stringify(one) === JSON.stringify(skin)), `${what}: those it isn't about are the same objects`);
    assert.deepEqual(cleanSource(structuredClone(now)), now);
    all.push(now);
  }
  assert.ok(history.now().skins[0].drawings === a.drawings, 'another name is all that is new');
  for (const before of all.slice(0, -1).reverse()) assert.equal(history.undo(), before);
  assert.equal(history.now().skins[1], b, 'the one that was replaced and taken out is back');
});

test('what is no skin for it, or changes nothing, is no step', () => {
  const skin = frozen(coloredFor(bit, 1)), source = frozen(withSkins(bit, skin)), other = frozen(coloredFor(bit, 2));
  const full = frozen(withSkins(bit, ...Array.from({ length: 12 }, (_, i) => coloredFor(bit, i + 1))));
  for (const wrong of [null, undefined, 5, {}, { ...other, id: 'bit' }, { ...other, id: 'my-gold' }, { ...other, from: 'gold' }, { ...other, for: 'ghost' }, { ...other, later: 1 }, { problem: 'unchanged' }]) {
    assert.equal(addSkin(source, wrong), source);
    assert.equal(replaceSkin(source, wrong && { ...wrong, id: skin.id, later: 1 }), source);
  }
  assert.equal(addSkin(source, { ...other, id: skin.id }), source, 'its id is taken');
  assert.equal(addSkin(full, coloredFor(bit, 13)), full, 'there are twelve');
  assert.equal(replaceSkin(source, other), source, 'there is none with that id');
  assert.equal(replaceSkin(source, structuredClone(skin)), source, 'it is that one');
  assert.equal(replaceSkin(bit, skin), bit);
  assert.equal(renameSkin(source, skin.id, skin.name), source);
  assert.equal(renameSkin(source, skin.id, '  '), source, 'a text that shows nothing is no name');
  assert.equal(renameSkin(source, other.id, 'X'), source);
  assert.equal(removeSkin(source, other.id), source);
  assert.equal(removeSkin(bit, skin.id), bit);
});

// ---------- changes of the drawing ----------

// Every change there is, on a companion with a side of its own.
const CHANGES = {
  paint: s => change.paint(s, 'front', [[3, 1]], TEAL), fill: s => change.fill(s, 'front', [0, 0], TEAL), shift: s => change.shift(s, 'front', 1, 1),
  resize: s => change.resize(s, 'front', { top: 2 }), flip: s => change.flip(s, 'front', [0, 0, 3, 7], 'across'), move: s => change.move(s, 'front', [0, 0, 7, 7], 0, -1),
  changeColor: s => change.changeColor(s, 'B', TEAL), mergeColors: s => change.mergeColors(s, 'W', 'B'), setKind: s => change.setKind(s, 'floats', 3), setFacing: s => change.setFacing(s, true),
  setSide: s => change.setSide(s, { from: 'drawn' }), plainSide: s => change.setSide(s, { from: 'plain' }), setPart: s => change.setPart(s, 'front', 'legs', NONE), setFirm: s => change.setFirm(s, true), pickMove: s => change.pickMove(s, 'walk', 'waddle'),
  lay: s => change.lay(s, 'front', { cells: [[0, 0, GOLD]] }, [3, 3]),
};

test('whatever is done to the drawing, its skins stay as they are, the very same objects', () => {
  const source = frozen(withSkins(small(), only(small(), it => it.paint('front', [[3, 3], [4, 3], [3, 4], [4, 4]], PINK))));
  for (const [what, does] of Object.entries(CHANGES)) {
    const next = does(source);
    assert.notEqual(next, source, what);
    assert.equal(next.skins, source.skins, what);
    const { skins, ...bare } = next, { skins: was, ...before } = source;
    assert.deepEqual(bare, does(before), `${what}: the drawing is as it would be without them`);
  }
});

test('what somebody sees of a skin after each change, and what is said of it', () => {
  const belly = [[3, 3], [4, 3], [3, 4], [4, 4]], source = withSkins(small(), only(small(), it => { it.paint('front', belly, PINK); it.choose('D', GOLD); }));
  const after = does => { const { design, skins: [note] } = build(does(source)); return { design, note, front: seen(design, skinId(1)), pinks: seen(design, skinId(1)).flat().filter(color => color === PINK).length }; };
  const start = after(s => s);
  assert.deepEqual([start.pinks, start.note], [4, undefined]);
  const painted = after(CHANGES.paint);
  assert.deepEqual([painted.pinks, painted.front[1][3], painted.note.again.includes('front')], [4, TEAL, true], 'paint stays, a new square is plain');
  const wider = s => change.resize(s, 'front', { top: 2, left: 3 }), alike = { wider, shifted: s => change.shift(wider(s), 'front', -1, -2), setFirm: CHANGES.setFirm, pickMove: CHANGES.pickMove, side: s => change.setSide(s, { from: 'drawn', ...sideToPaint(s) }) };
  for (const [what, does] of Object.entries(alike)) assert.deepEqual([after(does).front, after(does).note], [start.front, undefined], what);
  assert.ok(after(CHANGES.shift).note.again.includes('front'), 'squares went over the edge');
  const moved = after(s => change.move(s, 'front', [3, 3, 4, 4], 0, 1));
  assert.deepEqual([moved.pinks, moved.front[5][3], moved.note.again.includes('front')], [4, PINK, true], 'paint goes along with what is moved');
  const recolored = after(CHANGES.changeColor);
  assert.deepEqual([recolored.pinks, recolored.front[0][0], recolored.note], [4, TEAL, undefined], 'what is plain has the new color');
  const chosen = after(s => change.changeColor(s, 'D', TEAL));
  assert.equal(lookFor(chosen.design, skinId(1)).color('@D', 0, 0, 0).toLowerCase(), GOLD, 'what was chosen stays');
  assert.equal(chosen.note, undefined);
  for (const does of [s => change.changeColor(s, 'K', TEAL), s => change.mergeColors(s, 'K', 'B')]) assert.deepEqual(after(does).note, { id: skinId(1), again: [], colors: ['eye'] }, 'no square of a drawing says that its eyes are others');
  const without = after(CHANGES.setPart);
  assert.equal(without.design.body.legs.style, 'none');
  assert.ok(without.note.again.includes('front'), 'its legs are part of the body');
  // The way back gives everything back.
  const there = CHANGES.setPart(source), back = change.setPart(there, 'front', 'legs', source.front.legs);
  assert.deepEqual(build(back), build(source));
});

test('two colors become one, or a letter gets another color: no skin shows something else without a note', () => {
  // Somebody chose a color for the belly. It becomes one with the body. (Its letter is the first of all: what is free is looked for from there.)
  const plain = small({ rows: SMALL.map(row => row.replaceAll('W', 'A')), colors: { A: '#ffffff', B: '#3db4f5', D: '#1f78c2', K: '#1b2a40' } });
  assert.equal(PAINT_LETTERS[0], 'A');
  const chosen = withSkins(plain, only(plain, it => it.choose('A', PINK)));
  const merged = build(change.mergeColors(chosen, 'A', 'B'));
  assert.deepEqual(merged.skins, [{ id: skinId(1), again: ['front', 'side'], colors: ['A'] }], 'the choice has nothing to color');
  assert.ok(!seen(merged.design, skinId(1)).flat().includes(PINK));
  assert.deepEqual(change.mergeColors(chosen, 'A', 'B').skins[0].colors, { A: PINK }, 'but it is still there');
  // The letter that became free goes to another color last of all, or that would have the color of the belly.
  const next = change.paint(change.mergeColors(chosen, 'A', 'B'), 'front', [[0, 0]], TEAL), letter = next.front.art[0][0];
  assert.notEqual(letter, 'A');
  assert.equal(seen(build(next).design, skinId(1))[0][0], TEAL);
  // The same when nothing is drawn in it any more, and every other letter has a color.
  const erased = change.paint(chosen, 'front', [[3, 3], [4, 3], [3, 4], [4, 4]], '#3db4f5'), rest = [...PAINT_LETTERS].filter(ch => !erased.colors[ch]);
  const full = { ...erased, colors: { ...erased.colors, ...Object.fromEntries(rest.map((ch, i) => [ch, `#0000${(i + 16).toString(16)}`])) } };
  assert.equal(Object.keys(full.colors).length, 64);
  const got = change.paint(full, 'front', [[0, 0]], TEAL).front.art[0][0];
  assert.ok(rest.includes(got), 'a letter that no skin knows');
  // With no other left it is that one, and the front isn't the one that was colored.
  const all = rest.reduce((s, ch, i) => change.paint(s, 'front', [[i % 8, 8 + Math.floor(i / 8)]], s.colors[ch]), change.resize(full, 'front', { bottom: 8 }));
  const last = change.paint(all, 'front', [[0, 0]], TEAL);
  assert.equal(last.front.art[0][0], 'A');
  assert.ok(build(last).skins[0].again.includes('front'));
});

test('eyes that go by a letter: a note when that letter has a color of its own in a skin', () => {
  const eyes = white => ({ how: 'added', style: 'pupil', at: [[1, 2], [5, 2]], color: '#101010', white });
  const plain = drawing(SMALL.slice(0, 6).map(row => row.replaceAll('K', 'B')), { colors: { B: '#3db4f5', W: '#ffffff', G: '#4caf50' }, eyes: eyes('@G') });
  const source = withSkins(plain, only(plain, it => it.choose('W', PINK)));
  assert.equal(build(source).skins.length, 0);
  const merged = build(change.mergeColors(source, 'G', 'W'));
  assert.deepEqual(merged.skins, [{ id: skinId(1), again: [], colors: ['white'] }], 'no drawing is another, but its eyes turn pink');
  // They went by the belly's color when it was colored: they are as they were.
  const own = drawing(SMALL.slice(0, 6).map(row => row.replaceAll('K', 'B')), { colors: { B: '#3db4f5', W: '#ffffff' }, eyes: eyes('@W') });
  const pink = withSkins(own, only(own, it => it.choose('W', PINK)));
  assert.deepEqual(build(pink).skins, []);
  assert.deepEqual(build(change.changeColor(pink, 'W', GOLD)).skins, [], 'they are pink in it whatever that color is in the companion');
  // A color nothing else is drawn in can be chosen, too.
  const { design, skins } = build(withSkins(plain, only(plain, it => it.choose('G', PINK))));
  assert.ok(!design.body.art.join('').includes('G'));
  assert.deepEqual([skins, lookFor(design, skinId(1)).color('@G', 0, 0, 0)], [[], PINK]);
});

test('colors for parts that are gone have a note, and nothing for those that are there', () => {
  const arms = { how: 'added', row: 3, color: '#3db4f5' }, source = drawing(SMALL.slice(0, 6), { arms, eyes: marked([1, 2, 1, 2], [6, 2, 6, 2]) });
  const skin = only(source, it => { it.choose('arms', PINK); it.choose('eye', GOLD); }), both = withSkins(source, skin);
  assert.deepEqual(Object.keys(skin.colors).sort(), ['arms', 'eye']);
  assert.deepEqual(build(both).skins, []);
  assert.deepEqual(build(change.setPart(both, 'front', 'arms', NONE)).skins, [{ id: skinId(1), again: [], colors: ['arms'] }]);
  assert.ok(build(change.setPart(both, 'front', 'eyes', NONE)).skins[0].colors.includes('eye'));
});

// ---------- building ----------

test('each is fitted to the body as it is built, and what changed is said of each', () => {
  const [a, b] = [only(small(), it => it.paint('front', [[3, 3], [4, 4]], PINK), skinId(1)), only(small(), it => it.choose('B', GOLD), skinId(2))];
  const next = change.paint(withSkins(small(), a, b), 'front', [[0, 5]], TEAL), { design, skins } = build(next);
  for (const skin of [a, b]) {
    const { skin: fitted, again } = fitSkin(skin, { body: design.body });
    assert.deepEqual(design.skins[skin.id], fitted);
    assert.deepEqual(skins.find(({ id }) => id === skin.id), { id: skin.id, again, colors: [] });
    assert.ok(again.length > 0);
  }
  assert.deepEqual(Object.keys(design.skins), [a.id, b.id], 'in their order');
});

test('one that can\'t be fitted is not in the design but in the source, with a note, and comes back', () => {
  const lamp = FIVE.find(([name]) => name === 'lamp')[1], skin = coloredFor(small(), 1), source = withSkins(lamp, skin), { design, skins } = build(source);
  assert.deepEqual(design.skins, {});
  assert.deepEqual(skins.map(({ id, why }) => [id, why]), [[skin.id, 'another']]);
  assert.equal(source.skins[0], skin);
  const file = opened(fileOf(source));
  assert.equal(file.locked, undefined);
  assert.deepEqual(file.source.skins, [skin]);
  assert.deepEqual(build({ ...small(), skins: source.skins }).skins, [], 'on the drawing it was made for it is there again');
});

test('the same body and the same skin: the very same object, not worked out again', () => {
  const source = withSkins(bit, coloredFor(bit, 1), coloredFor(bit, 2)), [one, two] = source.skins, worn = s => build(s).design.skins, first = worn(source);
  for (const same of [source, change.setFirm(source, true), change.pickMove(source, 'walk', 'waddle'), renameSkin(source, two.id, 'Other'), removeSkin(source, two.id), structuredClone({ ...source, skins: null }) && { ...structuredClone(source), skins: source.skins }]) assert.equal(worn(same)[one.id], first[one.id]);
  const other = worn(change.paint(source, 'front', [[5, 5]], TEAL));
  assert.notEqual(other[one.id], first[one.id]);
  assert.equal(worn(source)[one.id], first[one.id], 'and with Undo right after');
});

test('one square changed on the largest drawing with twelve skins: at most 50 ms more', () => {
  const bare = crowded(), skins = Array.from({ length: 12 }, (_, i) => coloredFor(bare, i + 1, { share: 0.9 })), source = withSkins(bare, ...skins);
  assert.ok(bytesIn(fileOf(source)) < LIMITS.file);
  const time = start => {
    let least = Infinity, now = start;
    for (let i = 0; i < 9; i++) { now = change.paint(now, 'front', [[10 + i, 20]], '#0a0b0c'); const t = performance.now(); build(now); least = Math.min(least, performance.now() - t); }
    return least;
  };
  const without = time(bare), all = time(source);
  assert.ok(all - without < 50, `${all.toFixed(1)} ms with them, ${without.toFixed(1)} without`);
  assert.deepEqual(cleanDesign({ id: ID, ...build(source).design }, { made: true }).notes, []);
});

test('whatever is drawn and whatever its skins are: the design is what the check gives back', () => {
  let there = 0, out = 0;
  for (let i = SEED; i < SEED + RUNS; i++) {
    const source = i % 2 ? anySource(i) : anyWalker(i), other = i % 3 ? source : anyWalker(i + 1), skins = [coloredFor(other, i, { id: skinId(1) }), coloredFor(source, i + 1, { id: skinId(2) }), anySkin(i, skinId(3))].filter(Boolean);
    const all = withSkins(source, ...skins), { design, skins: notes, problem } = build(all, { name: 'Pebble' });
    assert.deepEqual(cleanSource(structuredClone(all)), all, `source ${i}`);
    if (problem) continue;
    const got = cleanDesign({ id: ID, ...design }, { made: true });
    assert.deepEqual([got.notes, got.design], [[], design], `source ${i}`);
    for (const { id } of skins) { const isIn = Object.hasOwn(design.skins, id), note = notes.find(one => one.id === id); assert.equal(isIn, !note?.why, `source ${i}`); if (isIn) there++; else out++; }
    if (other === source) assert.ok(Object.hasOwn(design.skins, skinId(1)) && !notes.some(({ id }) => id === skinId(1)), `source ${i}: on the drawing it was made for`);
  }
  assert.ok(there > RUNS && out > RUNS / 4, `${there} in the design, ${out} not`);
});

// ---------- undo ----------

test('two hundred steps by chance, skins among them: Undo gives every state back, and what didn\'t change is shared', () => {
  for (const [n, [name, source]] of FIVE.entries()) {
    const random = randomFrom(seedOf(`steps ${n}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)];
    const color = () => `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}`, history = createHistory(source), states = [[source, JSON.stringify(source)]];
    let made = 0;
    const id = s => (s.skins?.length ? one(s.skins).id : skinId(0)), wide = s => s.front.art[0].length, place = s => [whole(0, wide(s) - 1), whole(0, s.front.art.length - 1)];
    const skin = (s, of) => coloredFor(s, ++made, { id: of });
    const does = [
      s => change.paint(s, 'front', [place(s), place(s)], one([color(), null])), s => change.fill(s, 'front', place(s), color()), s => change.changeColor(s, one(Object.keys(s.colors)), color()),
      s => change.mergeColors(s, one(Object.keys(s.colors)), one(Object.keys(s.colors))), s => change.shift(s, 'front', whole(-1, 1), whole(-1, 1)), s => change.resize(s, 'front', { top: whole(-1, 2) }),
      s => change.setKind(s, one(change.KINDS)), s => change.setSide(s, { from: one(['front', 'plain', 'drawn']) }), s => change.setFacing(s, one([true, false])),
      s => { const got = skin(s, skinId(made + 1)); return got ? addSkin(s, got) : s; }, s => { const got = s.skins && skin(s, id(s)); return got ? replaceSkin(s, got) : s; }, s => renameSkin(s, id(s), `Name ${whole(1, 99)}`), s => removeSkin(s, id(s)),
    ];
    let tries = 0;
    while (states.length <= 200) {
      assert.ok(tries++ < 3000);
      const now = history.now(), next = one(does)(now);
      if (next === now) continue;
      history.push(next);
      states.push([next, JSON.stringify(next)]);
      for (const part of next.skins ?? []) if ((now.skins ?? []).some(was => was.id === part.id && JSON.stringify(was) === JSON.stringify(part))) assert.ok(now.skins.includes(part), `${name}: a skin that isn't changed is shared`);
      if (next.skins && now.skins && JSON.stringify(next.skins) === JSON.stringify(now.skins)) assert.equal(next.skins, now.skins, name);
    }
    assert.ok(states.filter(([s]) => s.skins?.length).length > 60, name);
    for (const [state, text] of states.slice(0, -1).reverse()) { assert.equal(history.undo(), state, name); assert.equal(JSON.stringify(state), text, name); }
  }
});

// ---------- how much there is room for ----------

// A companion with skins that fill its file, so many bytes are left.
function filledTo(left, source = bit, textOf = fileOf) {
  const room = of => LIMITS.file - bytesIn(textOf(of));
  let now = source, n = 900;
  while (room(now) - left > 95000) now = withSkins(now, filler(90000, skinId(n++)));
  for (let size = room(now) - left - 200, tries = 0; tries < 20; tries++) {
    const full = withSkins(now, filler(size, skinId(n))), more = room(full) - left;
    if (!more) return full;
    size += more;
  }
  throw new Error('It never came to that');
}

test('a change its files have no room for isn\'t made, and it says so', () => {
  const full = filledTo(300), skin = coloredFor(bit, 1), more = addSkin(full, skin);
  assert.ok(bytesIn(fileOf(more)) > LIMITS.file);
  assert.equal(hasRoom(full, 'Pebble'), true);
  assert.equal(hasRoom(more, 'Pebble', full), false);
  assert.equal(hasRoom(renameSkin(full, full.skins[0].id, 'x'), 'Pebble', full), true);
  // To the byte, with the name it has.
  const last = filledTo(0);
  assert.deepEqual(['Pebble', 'Pebbl', 'Pebbles', 'Pebblé'].map(name => hasRoom(last, name)), [true, true, false, false]);
  assert.equal(opened(fileOf(last)).locked, undefined);
  assert.ok(opened(fileOf(last, { name: 'Pebbles' })).problem, 'nobody could read that');
  // It counts both files: here only the draft is too large, because nothing can be built from it.
  const empty = change.emptySource('noLegs', 4, 4);
  assert.equal(build(empty).problem, 'empty');
  const large = [100000, 100000, 62000].map((size, i) => filler(size, skinId(i))), draft = withSkins(empty, ...large);
  assert.ok(bytesIn(draftOf(draft)) > LIMITS.file);
  assert.equal(hasRoom(draft, 'Pebble'), false);
  // (That one also says which look of its companion it was begun with: a mark of up to 16 letters.)
  const begun = filledTo(0, empty, of => draftOf(of, { was: '0'.repeat(16) }));
  assert.deepEqual(['Pebble', 'Pebbles'].map(name => hasRoom(begun, name)), [true, false]);
  // One that is too large already: a change that makes it no larger has room, any other hasn't.
  assert.equal(hasRoom(removeSkin(more, skin.id), 'Pebble', more), true);
  assert.equal(hasRoom(renameSkin(more, skin.id, 'S'), 'Pebble', more), true);
  assert.equal(hasRoom(renameSkin(more, skin.id, `${skin.name} and more`), 'Pebble', more), false);
  assert.equal(hasRoom(bit, 'Pebble'), true, 'without skins there always is');
  assert.equal(hasRoom({ get front() { throw new Error('nothing is built for that'); } }, 'Pebble'), true);
});

test('what has room while it has no name can be saved with any it gets', () => {
  const long = `\u0e01${'\u0e38'.repeat(15)}`.repeat(24), named = [long, 'My companion', 'Pebble'];
  assert.equal(cleanName(long), long, 'a name can be that long');
  for (const none of ['', null]) {
    const full = filledTo(0, bit, source => fileOf(source, { name: long }));
    assert.ok(hasRoom(full, none));
    for (const name of named) assert.equal(opened(fileOf(full, { name })).problem, undefined);
    // One byte more has no room, though a short name would still fit.
    const { id, name } = full.skins[0], more = renameSkin(full, id, `${name}s`);
    assert.deepEqual([hasRoom(more, none), hasRoom(more, none, full), hasRoom(more, 'Pebble')], [false, false, true]);
    assert.equal(hasRoom(full, none, more), true);
  }
});

test('in the editor: the stroke isn\'t there, and it says why', () => {
  const steps = [], work = createWork({ source: filledTo(60), name: 'Pebble' }, { kept: about => steps.push(about.source) }), { source } = work.now();
  work.tool('pencil');
  const stroke = n => { work.choose(`#1fa3${(0x10 + n).toString(16)}`); work.down([n + 0.5, 0.5]); work.up(); return work.state().message; };
  // Each one takes some bytes for its color, until there are none left.
  let n = 0;
  while (!stroke(n) && n < 12) n++;
  assert.ok(n > 0 && n < 12, `${n} strokes had room`);
  const last = work.now().source;
  assert.deepEqual(work.state().message, { at: 'top', key: 'fileFull' });
  assert.match(STRINGS['editor.fileFull'], /no room left/);
  assert.equal(steps.length, n);
  assert.equal(steps.at(-1), last);
  assert.ok(bytesIn(fileOf(last)) <= LIMITS.file && bytesIn(fileOf(change.paint(last, 'front', [[n, 0]], `#1fa3${(0x10 + n).toString(16)}`))) > LIMITS.file);
  for (; n > 0; n--) work.undo();
  assert.deepEqual([work.now().source === source, work.can().undo], [true, false]);
  // The mirror stays with the drawing when that can't turn.
  const full = createWork({ source: filledTo(5), name: 'Pebble' }), before = full.now();
  assert.equal(full.state().mirror, true);
  full.faces(true);
  assert.deepEqual([full.now() === before, full.state().mirror, full.state().message], [true, true, { at: 'top', key: 'fileFull' }]);
});

test('in the editor: a step there is no room for changes nothing beside the drawing either, and only that is said', () => {
  const drawn = change.setSide(bit, { from: 'drawn', ...sideToPaint(bit) }), both = frozen({ ...drawn, front: { ...drawn.front, eyes: NONE } }), full = frozen(filledTo(0, bit)), withSide = frozen(filledTo(0, both));
  const select = (work, [c0, r0, c1, r1]) => { work.tool('select'); work.down([c0 + 0.5, r0 + 0.5]); work.move([[c1 + 0.5, r1 + 0.5]]); work.up(); };
  const drag = (work, from, to) => { work.down(from.map(v => v + 0.5)); work.move([to.map(v => v + 0.5)]); work.up(); };
  const EYE = [3, 5, 4, 7], steps = {
    'a selection that is moved': [full, work => select(work, EYE), work => { drag(work, [3, 5], [3, 8]); assert.equal(String(work.selected()), '3,8,4,10'); work.end(); }],
    'a selection that is pasted': [full, work => { select(work, [0, 0, 3, 3]); work.tool('select'); work.unselect(); }, work => { work.paste(); assert.ok(work.isOpen()); work.end(); }],
    'a frame around the mouth': [full, work => { work.known('mouth'); work.aim('frame'); }, work => drag(work, [5, 8], [8, 10])],
    'ready eyes, while the other side has some': [withSide, work => work.known('eyes'), work => work.ready('round')],
    'one more thing it does by itself': [full, work => work.tab('moves'), work => work.animate('idle', 'constellation')],
    'that it looks to a side': [full, work => select(work, EYE), work => work.faces(true)],
    'a side to draw on': [full, work => select(work, EYE), work => work.side('drawn')],
  };
  for (const [name, [source, before, does]] of Object.entries(steps)) {
    const other = createWork({ source: change.paint(bit, 'front', [[0, 0]], '#c81e5a'), name: 'Other' }), clipboard = { piece: null };
    const work = createWork({ source, name: 'Pebble' }, { clipboard });
    before(work);
    if (name.endsWith('pasted')) clipboard.piece = pieceOf(other.now().source, 'front', [0, 0, 3, 3]);
    const all = () => ({ now: work.now(), selected: work.selected(), view: work.state().view, mirror: work.state().mirror, plays: work.plays(), eyed: work.eyed(), about: work.state().about, aim: work.state().aim }), was = all();
    does(work);
    assert.deepEqual([all(), work.state().message], [was, { at: 'top', key: 'fileFull' }], name);
    // With room for it the same step is one.
    const roomy = createWork({ source: source === full ? bit : both, name: 'Pebble' }, { clipboard });
    before(roomy); if (name.endsWith('pasted')) clipboard.piece = pieceOf(other.now().source, 'front', [0, 0, 3, 3]);
    const first = roomy.now();
    does(roomy);
    assert.notEqual(roomy.now(), first, `${name}: with room`);
  }
});

test('one that is too large all the same isn\'t saved, neither as a draft nor as a companion, and what is there stays', async t => {
  const full = filledTo(300), over = addSkin(full, coloredFor(bit, 1)), text = fileOf(full), { host, texts, writes } = await pretendHost({ made: { [ID]: text } }), { made, drafts } = await windowOn(t, host);
  const answer = await made.changeDrawn(ID, { design: build(over).design, source: over }, () => true);
  assert.deepEqual([answer.refused.code, answer.refused.text], ['too-big', STRINGS['made.draft.no.too-big']]);
  const used = await drafts.use(ID, { design: build(over).design, source: over, name: 'Pebble' });
  assert.deepEqual([used.became, used.refused.code, used.refused.text], ['refused', 'too-big', STRINGS['made.draft.no.too-big']]);
  const huge = withSkins(bit, ...[100000, 100000, 62000].map((size, i) => filler(size, skinId(i)))), kept = drafts.keep(ID, huge);
  await drafts.flush();
  const { became, refused } = await kept;
  assert.deepEqual([became, refused.code, refused.text], ['refused', 'too-big', STRINGS['made.draft.no.too-big']]);
  assert.deepEqual([texts.made.get(ID), writes], [text, []]);
});

test('a draft the host has no room for stays unsaved and says so', async t => {
  const { host, texts } = await pretendHost({}, { isFull: true }), { drafts } = await windowOn(t, host);
  const kept = drafts.keep(ID, withSkins(bit, coloredFor(bit, 1)));
  await drafts.flush();
  assert.deepEqual((await kept).refused, { code: 'write-failed', text: STRINGS['made.draft.no.write-failed'] });
  assert.equal(texts.drafts.size, 0);
  assert.equal(drafts.unsent().length, 1, 'this page still has it');
});

// ---------- a design that isn't what its source gives ----------

test('opening one whose skins would look otherwise says which, and writes nothing', async t => {
  const [a, b, c] = [1, 2, 3].map(n => coloredFor(bit, n)), source = withSkins(bit, a, b), text = fileOf(source);
  const other = changed(text, (s, file) => {
    const ink = file.design.skins[b.id].ink;
    file.design.skins[c.id] = { ...file.design.skins[a.id], label: 'Only here' };
    ink.colors[Object.keys(ink.colors)[0]] = '#010203';
  });
  assert.equal(opened(other).locked, undefined);
  for (const [what, files, from] of [['its companion', { made: { [ID]: other } }, 'companion'], ['its draft', { made: { [ID]: other }, drafts: { [ID]: draftOf(change.paint(source, 'front', [[5, 5]], TEAL)) } }, 'draft']]) {
    const { host, texts, writes } = await pretendHost(files), { drafts } = await windowOn(t, host), found = await drafts.open(ID);
    assert.equal(found.from, from);
    assert.deepEqual(found.skins, [{ id: b.id, name: b.name, what: 'other' }, { id: c.id, name: 'Only here', what: 'gone' }], what);
    await drafts.flush();
    assert.deepEqual([texts.made.get(ID), writes], [other, []], `${what}: nothing is written`);
  }
  const { host } = await pretendHost({ made: { [ID]: text } }), { drafts } = await windowOn(t, host);
  assert.ok(!('skins' in await drafts.open(ID)), 'nothing to say where both are the same');
});

test('what somebody drew is given back, also when nothing can be said about its skins', async t => {
  const source = withSkins(bit, coloredFor(bit, 1)), { host } = await pretendHost({ made: { [ID]: fileOf(source) } }), { made, drafts } = await windowOn(t, host), drawn = change.paint(source, 'front', [[5, 5]], TEAL), said = [];
  t.mock.method(console, 'error', error => said.push(error.message));
  t.mock.method(made, 'wornBy', () => { throw new Error('no skins today'); });
  drafts.keep(ID, drawn, 'Pebble');
  const { source: back, from, name, ...more } = await drafts.open(ID);
  assert.deepEqual([back, from, name, more], [drawn, 'draft', 'Pebble', {}]);
  await drafts.flush();
  const again = await drafts.open(ID);
  assert.deepEqual([again.source, again.from, 'skins' in again], [drawn, 'draft', false], 'and once it is sent');
  assert.deepEqual(new Set(said), new Set(['no skins today']));
});

test('using it keeps its skins, in both parts of the file', async t => {
  const skin = coloredFor(bit, 1), { host, texts } = await pretendHost({ made: { [ID]: fileOf(bit) } }), { drafts } = await windowOn(t, host), { source, name } = await drafts.open(ID);
  const next = addSkin(source, skin), answer = await drafts.use(ID, { design: build(next, { name }).design, source: next, name });
  assert.equal(answer.became, 'kept');
  const file = opened(texts.made.get(ID));
  assert.deepEqual([file.source.skins, Object.keys(file.design.skins)], [[skin], [skin.id]]);
  assert.equal(texts.drafts.size, 0);
});

// ---------- a host that keeps files, and a window on it ----------
// made, drafts: { id: text }, what it has from the beginning. writes: what was saved over it or taken away since. isFull: no
// draft can be written.
async function pretendHost({ made = {}, drafts = {} }, { isFull = false } = {}) {
  const disk = createKept({ setOnScreen() {} }), texts = { made: new Map(), drafts: new Map() }, writes = [], stores = { made: disk, drafts: disk.drafts };
  for (const [kind, all] of Object.entries({ made, drafts })) for (const [id, text] of Object.entries(all)) { await stores[kind].save(id, text, 0); texts[kind].set(id, text); }
  const side = kind => ({ ...stores[kind],
    async save(id, text, on) {
      if (isFull && kind === 'drafts') throw Object.assign(new Error('There is no room'), { code: 'write-failed' });
      if (texts[kind].has(id)) writes.push(`${kind} ${id} saved`);
      const got = await stores[kind].save(id, text, on);
      texts[kind].set(id, text);
      return got;
    },
    async remove(id, ...more) { writes.push(`${kind} ${id} removed`); const got = await stores[kind].remove(id, ...more); texts[kind].delete(id); return got; } });
  return { host: { ...side('made'), drafts: side('drafts') }, texts, writes };
}
// (A test that fails ends it too: its timers would keep the whole run from ending.)
async function windowOn(t, host) {
  const runtime = pretendRuntime(), shown = { ...host, setOnScreen: async (id, on) => runtime.setOnScreen(id, on) }, made = createMade({ runtime, host: shown }), drafts = createDrafts({ host: shown, made });
  await made.ready;
  await drafts.ready;
  t.after(() => { drafts.stop(); bindMade(runtime, shown).stop(); });
  return { made, drafts };
}
