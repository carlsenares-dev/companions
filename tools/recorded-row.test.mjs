// A recorded move's two lists as one row, and what in it goes round (maker/editor/recorded-row.js), on rows made here. The real ones: record.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inOneRow, rounds } from '../maker/editor/recorded-row.js';

const self = more => ({ at: [0, 0], turn: 0, about: [0, 0], size: 1, stretch: [1, 1], view: 'front', left: false, sits: false, eyes: 'center', shut: false, usual: true, drawing: 0, joints: {}, parts: {}, off: [], ...more });
const one = (ms, more, glides = false) => ({ ms, glides, self: self(more), instead: null });
const cutOf = (pictures, { around, shows = [] } = {}) => { const ms = pictures.reduce((n, one) => n + one.ms, 0); return { ms, pictures, around: around ?? [{ ms, show: null }], shows }; };
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i)).flat();
const only = (cut, ...keys) => rounds(cut).map(round => keys.map(key => round[key]));
const arm = n => ({ joints: { armR: n } });
let seed = 11;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = n => Math.floor(chance() * n);

// ---------- one row ----------
test('one row: a new one wherever either of the two lists has one, and whose it is', () => {
  const cut = cutOf([one(300), one(200), one(500)], { around: [{ ms: 100, show: null }, { ms: 400, show: 3 }, { ms: 500, show: 1 }] });
  assert.deepEqual(inOneRow(cut), [
    { start: 0, ms: 100, picture: 0, since: 0, show: null, begins: true },
    { start: 100, ms: 200, picture: 0, since: 100, show: 3, begins: false },
    { start: 300, ms: 200, picture: 1, since: 0, show: 3, begins: true },
    { start: 500, ms: 500, picture: 2, since: 0, show: 1, begins: true }]);
  assert.deepEqual(inOneRow(cutOf([one(250)])), [{ start: 0, ms: 250, picture: 0, since: 0, show: null, begins: true }]);
});

test('one row of any two lists loses nothing of either of them', () => {
  for (let n = 0; n < 300; n++) {
    const parts = () => { const cuts = new Set(Array.from({ length: pick(12) }, () => 1 + pick(999))), all = [0, ...[...cuts].sort((a, b) => a - b), 1000]; return all.slice(1).map((v, i) => v - all[i]); };
    const pictures = parts().map(ms => one(ms)), around = parts().map((ms, i) => ({ ms, show: i % 3 ? i : null })), cut = cutOf(pictures, { around }), row = inOneRow(cut);
    assert.ok(row.every(({ ms, start }, i) => ms > 0 && start === (i ? row[i - 1].start + row[i - 1].ms : 0)) && row.at(-1).start + row.at(-1).ms === 1000);
    assert.deepEqual(pictures.map((_, i) => row.filter(({ picture }) => picture === i).reduce((n, { ms }) => n + ms, 0)), pictures.map(({ ms }) => ms));
    assert.deepEqual(row.filter(({ begins }) => begins).map(({ picture, since }) => [picture, since]), pictures.map((_, i) => [i, 0]));
    let at = 0;
    for (const { ms, show } of around) { for (const part of row) if (part.start >= at && part.start < at + ms) assert.equal(part.show, show); at += ms; }
  }
});

// ---------- rounds ----------
test('the same two again and again: where that begins, how many it has, how long it is and how often it comes', () => {
  const cut = cutOf([one(300, { view: 'side' }), ...times(5, () => [one(200, arm(0.8)), one(100, arm(-0.8))]), one(400, { sits: true })]);
  assert.deepEqual(rounds(cut), [{ from: 1, to: 11, times: 5, one: 1, pictures: 2, ms: 300, goes: [0, 0] }]);
});

test('twice is no round, and neither is it when the third one is shorter, stands another way or goes another way round', () => {
  const two = times(2, () => [one(200, arm(0.8)), one(200, arm(-0.8)), one(200, arm(0))]), none = { 'only twice': [], 'a shorter one': [one(200, arm(0.8)), one(100, arm(-0.8)), one(100, arm(0))], 'another arm': [one(200, arm(0.8)), one(200, { joints: { armL: -0.8 } }), one(200, arm(0))],
    'the other way round': [one(200, arm(-0.8)), one(200, arm(0.8)), one(200, arm(0))], 'looking away': [one(200, arm(0.8)), one(200, { ...arm(-0.8), eyes: 'left' }), one(200, arm(0))], 'an arm higher up': [one(200, arm(0.8)), one(200, { ...arm(-0.8), parts: { armR: { at: [0, 3] } } }), one(200, arm(0))] };
  for (const [name, third] of Object.entries(none)) assert.deepEqual(rounds(cutOf([one(300, { sits: true }), ...two, ...third, one(300, { sits: true })])), [], name);
});

test('a walk goes on by as much each time; there and back are two; one that goes further each time isn\'t the same', () => {
  const walk = (from, by, n, more) => times(n, i => [one(200, { at: [from + i * by, 0], ...arm(0.5), ...more }, true), one(200, { at: [from + (i + 0.5) * by, 0], ...arm(-0.5), ...more }, true)]);
  const cut = cutOf([...walk(0, 6, 4, { view: 'side' }), one(300, { at: [24, 0] }), ...walk(24, -6, 5, { view: 'side', left: true }), one(300, { at: [-6, 0] })]);
  assert.deepEqual(only(cut, 'from', 'to', 'times', 'pictures', 'ms', 'goes'), [[0, 8, 4, 2, 400, [6, 0]], [9, 19, 5, 2, 400, [-6, 0]]]);
  assert.deepEqual(rounds(cutOf(times(4, i => [one(200, { at: [i * i * 5, 0], ...arm(0.5) }), one(200, { at: [i * i * 5, 0], ...arm(-0.5) })]))), []);
});

test('a blink makes no round another one, and the round that is shown is one without', () => {
  const calm = () => [one(300, arm(0.8)), one(300, arm(-0.8))], blinks = [one(100, arm(0.8)), one(133, { ...arm(0.8), shut: true }), one(67, arm(0.8)), one(300, arm(-0.8))];
  assert.deepEqual(only(cutOf([...blinks, ...calm(), ...calm(), ...calm()]), 'from', 'to', 'times', 'one', 'pictures'), [[0, 10, 4, 4, 2]]);
  // Blinking alone is none, however even it is, and shut eyes that stay shut are no blink.
  assert.deepEqual(rounds(cutOf([...times(5, () => [one(700), one(133, { shut: true })]), one(700)])), []);
  assert.deepEqual(only(cutOf(times(4, () => [one(700), one(700, { shut: true })])), 'times', 'pictures'), [[4, 2]]);
});

test('the same movement that is cut in two ways is the same movement', () => {
  const there = [one(200, { at: [0, 0] }, true), one(200, { at: [0, 6] }, true)], finer = [one(100, { at: [0, 0] }, true), one(100, { at: [0, 3] }, true), one(200, { at: [0, 6] }, true)];
  assert.deepEqual(only(cutOf([...there, ...finer, ...there, ...there, one(200, { at: [0, 0] })]), 'from', 'to', 'times', 'pictures'), [[0, 9, 4, 2]]);
});

test('turning all the way round is a round, also when it counts on; going on evenly is none', () => {
  assert.deepEqual(only(cutOf([...times(12, i => [one(100, { turn: i * Math.PI / 2 }, true)]), one(200)]), 'times', 'ms'), [[3, 400]]);
  assert.deepEqual(rounds(cutOf([...times(12, i => [one(200, { at: [i * 4, 0] }, true)]), one(200, { at: [48, 0] })])), []);
});

test('what is there in its place can go round, too', () => {
  const shows = [6, 8, 10].map(wide => ({ left: 0, up: 3, wide, squares: new Uint16Array(wide * 3).fill(1) })), flow = n => ({ ms: 133, glides: false, self: null, instead: n });
  assert.deepEqual(only(cutOf([one(300), ...times(4, () => [flow(0), flow(1), flow(2)]), one(300)], { shows }), 'from', 'to', 'times', 'pictures'), [[1, 13, 4, 3]]);
});

test('made-up rows: each round that was put in is found, and none where there isn\'t any', () => {
  for (let n = 0; n < 250; n++) {
    let last = 0;
    // (Each another one than all the others.)
    const any = () => one(100 + 33 * pick(8), { joints: { armL: (last += 0.4 + chance()) }, view: chance() > 0.5 ? 'side' : 'front' }), some = k => Array.from({ length: k }, any), before = some(pick(5)), its = some(2 + pick(4)), often = 1 + pick(6), after = some(pick(5));
    const got = rounds(cutOf([...before, ...times(often, () => structuredClone(its)), ...after])), from = before.length;
    if (often < 3) { assert.deepEqual(got, [], `${n}`); continue; }
    assert.deepEqual(got, [{ from, to: from + often * its.length, times: often, one: from, pictures: its.length, ms: its.reduce((sum, { ms }) => sum + ms, 0), goes: [0, 0] }], `${n}`);
  }
});

test('nothing in the cut is changed, and the shortest ones have no round', () => {
  const cut = cutOf(times(4, () => [one(200, arm(0.8)), one(100, arm(-0.8))])), before = structuredClone(cut);
  rounds(cut); inOneRow(cut);
  assert.deepEqual(cut, before);
  for (const pictures of [[], [one(100)], [one(100), one(100, arm(1))]]) assert.deepEqual(rounds({ ...cutOf(pictures), around: [] }), []);
});
