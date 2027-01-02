// When a move's own thing begins and ends (tools/move-times.mjs): the measure on made-up moves, and the table. Playing the moves needs a
// browser and isn't here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { designs } from './stills/rows.mjs';
import { FIELDS, timesOf, usualOf } from './stills/times.js';

// A move of a made-up companion, from parts one after the other: [seconds, { what is another way than when it stands }].
const STANDS = { worth: 10, doing: 'trick', x: 50, y: 40, jump: 0, turn: 0, alpha: 1, sink: 0, pose: 'stands', extra: '', eyes: 'center', moving: 0, rest: 'stand', box: [45, 30, 55, 40], unlike: 0, moved: 9, things: '', bits: 0, wide: 10, high: 10, others: [] };
function made(key, ...parts) {
  const words = [], word = text => { if (!words.includes(text)) words.push(text); return words.indexOf(text); }, rows = [];
  for (const [seconds, other] of [[0.1, { doing: '' }], ...parts]) for (let n = 0; n < seconds * 10; n++) {
    const row = { ...STANDS, ...other, time: rows.length / 10 };
    for (const field of ['doing', 'pose', 'extra', 'eyes', 'rest', 'things']) row[field] = word(row[field]);
    row.others = row.others.map(([id, doing, pose, ...rest]) => [word(id), word(doing), word(pose), ...rest]);
    rows.push(FIELDS.map(field => row[field]));
  }
  return { key, played: true, reason: 'done', words, rows };
}
const WALKS = { doing: 'walk<trick', pose: 'walks', moving: 1 };
const usual = usualOf(made('near', [1, { ...WALKS, doing: 'walk<near' }], [1, { doing: '' }]));
const times = (trace, pick) => { const { from, still, to } = timesOf(trace, usual, pick); return { from, still, to }; };
const saidOf = trace => timesOf(trace, usual).doubts.map(({ text }) => text).join('; ');

test('the way there and standing about afterwards are not of the thing', () => {
  const trace = made('trick', [1, WALKS], [0.5, {}], [2, { pose: 'juggles', worth: 90 }], [2, {}]);
  const { from, still, to } = times(trace);
  assert.deepEqual([from, to], [1.6, 3.6]);
  assert.ok(still >= from && still <= to);
  assert.match(saidOf(trace), /2\.0 s more come after it|1\.9 s more come after it/);
});
test('it is told by its pose, by what it holds, by what flies about, and by being gone', () => {
  for (const other of [{ pose: 'juggles' }, { things: 'ball' }, { bits: 5 }, { box: null }, { alpha: 0.4 }, { sink: 3 }, { turn: 0.5 }, { jump: -6 }, { high: 7 }, { unlike: 0.5 }])
    assert.deepEqual([times(made('trick', [1, {}], [1, other], [1, {}]))].map(({ from, to }) => [from, to])[0], [1.1, 2.1], JSON.stringify(other));
});
test('one odd picture is no thing, and a move with nothing of its own is doubtful', () => {
  const trace = made('trick', [1, WALKS], [0.1, { pose: 'juggles' }], [1, {}]);
  assert.deepEqual([times(trace).from, times(trace).to], [0, 2.1]);
  assert.match(saidOf(trace), /only standing and walking/);
});
test('what a friend does with something else is not of the thing, what it does with this one is', () => {
  const friend = (doing, jump) => ({ things: 'cup@pal', bits: 3, others: [['pal', doing, 'stands', 0, jump, 1, 0, null]] });
  assert.match(saidOf(made('trick', [1, {}], [1, friend('tea', -5)], [1, {}])), /only standing and walking/);
  assert.deepEqual([times(made('trick', [1, {}], [1, { ...friend('trick', -5), things: '', bits: 0 }], [1, {}])).from], [1.1]);
});
test('a look at its friend just before belongs to it, one long before does not', () => {
  assert.equal(times(made('trick', [1, {}], [0.4, { eyes: 'right' }], [1, { pose: 'juggles' }])).from, 1.1);
  assert.equal(times(made('trick', [0.4, { eyes: 'right' }], [2, {}], [1, { pose: 'juggles' }])).from, 2.5);
});
test('of a last pose that it only stays in a moment is enough', () => {
  const { to } = times(made('trick', [3, { pose: 'juggles' }], [2, { pose: 'bows', moved: 0 }]));
  assert.ok(to > 3.4 && to < 4, `${to}`);
  assert.equal(times(made('trick', [3, { pose: 'juggles' }], [2, { rest: 'sit', moved: 0 }])).to, 5, 'unless it sits');
});
test('onto its seat it hops first', () => {
  const at = y => ({ y, doing: 'hop<trick' });
  assert.equal(times(made('trick', [1, {}], [0.1, at(38)], [0.1, at(34)], [0.5, at(30)], [2, { y: 30, rest: 'sit' }])).from, 1);
});
test('the picture somebody chose counts while it is of the thing, otherwise the best one of it', () => {
  const trace = made('trick', [2, { worth: 99 }], [1, { pose: 'juggles', worth: 50 }], [1, { pose: 'juggles', worth: 70 }]);
  assert.equal(times(trace, 2.4).still, 2.4);
  assert.ok(times(trace).still > 3, 'the dearest moment is before it begins');
  assert.match(timesOf(trace, usual, 1).doubts.map(({ text }) => text).join(), /chose for it/);
});
test('of a big blow the blow counts, of a walk the walk, of being evil all of it', () => {
  assert.deepEqual(Object.values(times(made('fight.ultra', [1, { turn: 1 }], [2, { things: 'storm' }], [2, { pose: 'gets up' }]))).filter((_, i) => i !== 1), [1.1, 3.1]);
  assert.deepEqual(Object.values(times(made('near', [0.5, {}], [2, { ...WALKS, doing: 'near' }], [1, {}]))).filter((_, i) => i !== 1), [0.6, 2.6]);
  assert.equal(times(made('fight.evil', [3, {}])).from, 0);
});

test('of a way of its own that is its plain walk, too, all of the trip counts', () => {
  const flies = usualOf(made('near', [1, { ...WALKS, doing: 'flit<near' }])), trip = made('flit', [0.5, { doing: 'flit' }], [2, { ...WALKS, doing: 'flit<flit' }], [1, {}]);
  assert.deepEqual([timesOf(trip, flies).from, timesOf(trip, flies).to], [0.6, 2.6]);
});

test('the table has times in order, for companions there are', () => {
  const table = JSON.parse(readFileSync(new URL('./move-times.json', import.meta.url), 'utf8'));
  for (const [id, its] of Object.entries(table)) {
    assert.ok(designs[id], id);
    for (const [key, { from, still, to }] of Object.entries(its)) assert.ok(from >= 0 && from <= still && still <= to && to <= 45, `${id} ${key}: ${from} ${still} ${to}`);
  }
});
