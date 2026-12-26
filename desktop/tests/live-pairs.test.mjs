// Two versions of the app on one computer (live/pairs.mjs) without an app: what counts as a difference, and whole runs on a
// made-up desktop (live-desktop.mjs), with versions that differ and some that don't.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { knownIn } from './live/cast.mjs';
import { difference, judge, report } from './live/pairs.mjs';
import { AT_REST, IN_TURNS, liveSteps, TIMES, TURNS } from './live/steps.mjs';
import { desktop } from './live-desktop.mjs';

const about = (value, expected, by, what) => assert.ok(Math.abs(value - expected) <= by, `${what}: ${value}, not about ${expected}`);
const EVERYBODY = ['bit', 'robot', 'byte', 'qubit', 'corner', 'slime', ...Array.from({ length: 44 }, (_, i) => `extra-${i}`)];
async function run({ wrong = [], versions = {}, system = 'Windows', counts = [5, 10, 20, 50], resting = false } = {}) {
  const made = desktop({ wrong: [].concat(wrong), versions, system }), starts = [], hows = [];
  const ran = await liveSteps({ ids: EVERYBODY, counts, turns: TURNS, resting, windows: made.windows, work: made.screen.work, clock: made.clock, computer: () => 25, compositor: made.compositor,
    startApp: ({ step, ...how }) => { starts.push([step, how.version, how.env.COMPANIONS_DEBUG_COMPANIONS]); hows.push(how); return made.startApp(step, how); } });
  const judged = judge({ ...ran, system });
  return { ran, judged, starts, hows, took: made.clock.now(), text: report({ title: 'Made up', about: ['a made-up computer'], ...judged, broke: ran.broke }) };
}
const rowOf = ({ judged }, count, part, name) => judged.counts.find(c => c.count === count).parts[part].find(r => r.name === name);
const ID = 'extra-4';   // the second one of five
const CPU = 'Processor time, % of a core', DRAWS = '– drawing', AREAS = '– where they can be clicked';

test('a difference is told only when it is more than two turns of the same version differ by', () => {
  assert.deepEqual(difference([10, 12], [20, 21]), { pairs: [10, 9], apart: 2, by: 9.5, told: true });
  assert.deepEqual(difference([10, 14], [13, 15]), { pairs: [3, 1], apart: 4, by: 2, told: false });
  assert.equal(difference([10, 14], [13, 19]).told, false, 'the other version may be the one that differs');
  // Every turn takes 5 more than the one before it: in the order before, after, after, before.
  assert.deepEqual(difference([10, 25], [15, 20]), { pairs: [5, -5], apart: 15, by: 0, told: false });
  assert.deepEqual(difference([3, 3], [3, 3]), { pairs: [0, 0], apart: 0, by: 0, told: false });
  for (const missing of [[[1], [1, 2]], [[1, 2], []], [[1, null], [1, 2]], [[1, 2], [1, NaN]]]) assert.equal(difference(...missing), null);
});

test('both versions live in turns, with the same companions, from a first start each, and under two hours with the build', { timeout: 120000 }, async () => {
  const { ran, judged, starts, took, text } = await run();
  assert.deepEqual([ran.broke, ran.zero, judged.findings, judged.notes, judged.agreed], [null, null, [], [], []]);
  assert.deepEqual(starts.slice(0, 6).map(([step, version]) => [step, version]), [['0-before', 'before'], ['0-after', 'after'], ['5-1-before', 'before'], ['5-2-after', 'after'], ['5-3-after', 'after'], ['5-4-before', 'before']]);
  assert.equal(starts.length, 2 + 4 * 4);
  assert.equal(new Set(starts.map(([step]) => step)).size, starts.length, 'each in a folder of its own');
  for (const count of [5, 10, 20, 50]) assert.equal(new Set(starts.filter(([step]) => String(step).startsWith(`${count}-`)).map(([, , ids]) => ids)).size, 1, 'the same companions');
  assert.ok(IN_TURNS.life < TIMES.life && took < 75 * 60000, `${took / 60000} min`);
  assert.match(text, /^### Made up: nothing found$/m);
  assert.match(text, /^\*\*What differs with at least 3 of them:\*\* nothing$/m);
  assert.equal(text.match(/^\| \*\*With \d+\*\* \| Before \| After \| After, less before \| The same version differs by \| Difference \|$/gm).length, 4);
  assert.doesNotMatch(text, /NaN|undefined|null|−0\.0/);
  for (const line of text.split('\n').filter(l => l.startsWith('| '))) assert.equal(line.split(' | ').length, 6, line);
  assert.ok(!/ \(× /.test(text), 'nothing differs');
});

test('at rest nobody is awake until the pointer moves, each start counts equally long after the last input, and what differs shows as well', { timeout: 120000 }, async () => {
  const awake = await run({ counts: [5] }), at = await run({ counts: [5], resting: true, versions: { after: { work: 1.5 } } });
  assert.deepEqual([at.ran.broke, at.judged.findings, at.judged.notes], [null, [], []]);
  for (const [{ hows }, flags, activity] of [[awake, 'log,awake,measure', undefined], [at, AT_REST.flags, 'background']]) {
    assert.deepEqual(hows.slice(2).map(h => [h.flags, h.settings?.activity]), Array(4).fill([flags, activity]));
  }
  const asleep = r => r.ran.steps.map(s => s.entries.filter(e => e.kind === 'where').every(e => e.companions.every(c => c.asleep)));
  assert.deepEqual([asleep(awake), asleep(at)], [Array(4).fill(false), Array(4).fill(true)]);
  for (const step of at.ran.steps) about(step.samples.life[0].t - awake.ran.steps[step.turn - 1].samples.life[0].t, AT_REST.after, 1000, 'later than awake');
  assert.ok(rowOf(at, 5, 'life', CPU).told);
});

test('what a version takes more of is found with every number of companions, and nothing else is', { timeout: 120000 }, async () => {
  const more = await run({ versions: { after: { work: 1.5 } } }), { judged, text } = more;
  for (const count of [5, 10, 20, 50]) {
    const cpu = rowOf(more, count, 'life', CPU), draws = rowOf(more, count, 'busy', DRAWS);
    assert.ok(cpu.told, `${count}`); about(cpu.by, count, 0.5, 'half of 2 % for each');
    assert.ok(draws.told); about(draws.by, (1 + 0.1 * count) / 2, 0.01, 'half as long again');
  }
  const names = judged.agreed.map(a => a.name);
  for (const name of [CPU, DRAWS, AREAS]) assert.ok(names.includes(name), name);
  assert.ok(judged.agreed.every(a => a.more && a.with.length >= 3), JSON.stringify(judged.agreed));
  for (const same of ['Memory', 'The whole computer is busy', "Another program's window is drawn after: 95 of 100 below"]) assert.ok(!names.includes(same), same);
  assert.match(text, /^- – drawing \(nobody at the computer\): \+0\.75 ms with 5, \+1\.00 ms with 10, \+1\.50 ms with 20, \+3\.00 ms with 50$/m);
  assert.match(text, /^\| – drawing \| 1\.50 ms · 1\.50 ms \| 2\.25 ms · 2\.25 ms \| \+0\.75 ms · \+0\.75 ms \| 0\.00 ms \| \+0\.75 ms \(× 1\.50\) \|$/m);
  const less = await run({ versions: { before: { work: 1.5 } }, counts: [5] });
  assert.match(less.text, /^\| – drawing \| .* \| −0\.75 ms \(× 0\.67\) \|$/m);
  assert.match(less.text, /nothing can be said with fewer than 3 numbers of companions$/m);
});

test('a computer that gets slower all the time is no difference, and hides a small one instead of telling it wrong', { timeout: 120000 }, async () => {
  const wrong = 'the computer gets slower and slower', same = await run({ wrong });
  assert.deepEqual(same.judged.agreed.map(a => a.name), []);
  for (const count of [5, 50]) { const r = rowOf(same, count, 'life', DRAWS); assert.equal(r.told, false); assert.ok(r.apart > 0.01, `${r.apart}`); }
  assert.match(same.text, /^\| – drawing \| .* \| can't be told \|$/m);
  assert.equal(rowOf(await run({ wrong, versions: { after: { work: 1.02 } }, counts: [50] }), 50, 'life', DRAWS).told, false);
  assert.ok(rowOf(await run({ wrong, versions: { after: { work: 1.5 } }, counts: [50] }), 50, 'life', DRAWS).told, 'a large one is still there');
});

test('a version whose page does not time the click areas by itself: they count as drawing for both', { timeout: 120000 }, async () => {
  const ran = await run({ versions: { before: { older: true } }, counts: [50] }), { judged, text } = ran;
  assert.deepEqual([judged.findings, rowOf(ran, 50, 'life', AREAS)], [[], undefined]);
  const draws = rowOf(ran, 50, 'life', DRAWS);
  assert.equal(draws.told, false); about(draws.before[0], 6 + 0.75, 0.02, 'with the areas'); about(draws.after[0], 6 + 0.75, 0.02, 'with the areas');
  assert.match(text, /^- The page of this version doesn't time by itself "where they can be clicked": that is in "drawing", for both versions\.$/m);
});

test('what the later version does wrong is a finding, what only the earlier one does a note', { timeout: 120000 }, async () => {
  const wrong = ['one fails with many'], later = await run({ versions: { after: { wrong } }, counts: [5] }), earlier = await run({ versions: { before: { wrong } }, counts: [5] });
  assert.deepEqual(later.judged.findings.map(f => [f.count, f.version, f.turn, f.what]), [2, 3].map(turn => [5, 'after', turn, `${ID} stopped with an error: TypeError: oops`]));
  assert.match(later.text, /^- ❌ with 5, after \(turn 2\), after \d+ s: extra-4 stopped/m);
  assert.deepEqual([earlier.judged.findings, earlier.judged.notes], [[], [1, 4].map(turn => `With 5, before (turn ${turn}): ${ID} stopped with an error: TypeError: oops`)]);
});

test('a turn that is missing leaves dashes, and nothing is told of it', { timeout: 120000 }, async () => {
  const { ran, judged, text } = await run({ versions: { before: { wrong: ['it is gone with many'] } }, counts: [5] });
  assert.equal(ran.broke, null);
  assert.ok(judged.counts[0].parts.life.every(r => !r.told));
  assert.match(text, /^\| – drawing \| – \| 1\.50 ms · 1\.50 ms \| – \| – \| – \|$/m);
  assert.doesNotMatch(text, /NaN|undefined|null/);
  const none = await run({ versions: { before: { wrong: ['knows nothing of measuring'] } }, counts: [5] });
  assert.match(none.ran.broke, /^with 5, before \(turn 1\): its page times the frames: .* from before COMPANIONS_DEBUG=measure/);
});

test('only companions take part that both versions know', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-known-'));
  try {
    const checkout = (name, ids) => { const folder = path.join(tmp, name); fs.mkdirSync(path.join(folder, 'companions'), { recursive: true }); fs.writeFileSync(path.join(folder, 'companions/index.json'), JSON.stringify(ids)); return folder; };
    const after = checkout('after', ['bit', 'new', 'robot', 'byte']), before = checkout('before', ['bit', 'byte', 'robot', 'gone']);
    assert.deepEqual(knownIn([after, before]), ['bit', 'robot', 'byte']);
    assert.deepEqual(knownIn([after]), ['bit', 'new', 'robot', 'byte']);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
