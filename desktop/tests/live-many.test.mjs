// The run with many (live/many.mjs) without an app: who comes in which order, what frames, clocks and the test's own
// window say, and a whole run on a made-up desktop (live-desktop.mjs).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LEVELS, RATES } from '../app/pacing.js';
import { allDesigns, mix } from './live/cast.mjs';
import { deskOf } from './live/day.mjs';
import { fromPage, fromSystem, judge, pace, report, spread, stepNumbers } from './live/lag.mjs';
import { compositorOnMac, compositorOnWindows, readPs } from './live/processes.mjs';
import { countsOf, liveSteps, pointerAt, TIMES, windowAt } from './live/steps.mjs';
import { desktop } from './live-desktop.mjs';
import { readYaml } from './workflow-yaml.mjs';

const about = (value, expected, by, what) => assert.ok(Math.abs(value - expected) <= by, `${what}: ${value}, not about ${expected}`);

// ---------- who, and where to ----------
test('so many of them are spread over the whole list, each once, Bit among them, and the same every time', () => {
  const ids = allDesigns().map(d => d.id);
  assert.deepEqual(mix(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 3), ['a', 'c', 'e']);
  for (const n of [1, 5, 20, 50, ids.length]) {
    const some = mix(ids, n);
    assert.equal(new Set(some).size, n);
    assert.equal(some[0], 'bit');
    assert.ok(some.every((id, i) => !i || ids.indexOf(id) > ids.indexOf(some[i - 1])), 'in their order');
  }
  assert.deepEqual(mix(ids, 999), ids);
  assert.ok(new Set(mix(ids, 20).map(id => allDesigns().find(d => d.id === id).group)).size >= 5, 'a few are of many kinds');
});
test('the numbers asked for: in order, each once, and never more than there are', () => {
  assert.deepEqual(countsOf(['1', '5', '20', '50', 'all'], 135), [1, 5, 20, 50, 135]);
  assert.deepEqual(countsOf(['all', '200', '5', '1', '5'], 30), [1, 5, 30]);
  for (const wrong of ['0', '-1', '1.5', 'many', '1e3']) assert.throws(() => countsOf(['1', wrong], 135), /--steps 1,/, wrong);
});
test('the pointer and the window stay in the work area, and the window ends where it began', () => {
  const work = { x: 0, y: 25, width: 1024, height: 680 }, desk = deskOf(work);
  assert.deepEqual([windowAt(work, desk, 0), windowAt(work, desk, 12000)], [{ x: desk.x, y: desk.y }, { x: desk.x, y: desk.y }]);
  for (let ms = 0; ms <= TIMES.busy; ms += 33) {
    const p = pointerAt(work, ms), w = windowAt(work, desk, ms);
    assert.ok(p.x >= 0 && p.x < 1024 && p.y >= 25 && p.y < 705, JSON.stringify(p));
    assert.ok(w.x >= 0 && w.x + desk.width <= 1024 && w.y >= 25 && w.y + desk.height <= 705, JSON.stringify(w));
  }
});

// ---------- the system's compositor ----------
test("the system's compositor is found, on Windows that of this desktop, and one that says nothing is none", () => {
  const ps = readPs('  1 100 0:01.00 /sbin/launchd\n200 50000 1000:00.50 /System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer\n');
  assert.deepEqual(compositorOnMac(ps), { pid: 200, key: '200 compositor', kind: 'compositor', seconds: 60000.5, exact: null, memory: null, resident: 50000 * 1024, handles: null });
  assert.equal(compositorOnMac(ps.slice(0, 1)), null);
  const p = (ProcessId, Name, SessionId, more) => ({ ProcessId, Name, SessionId, Started: 5, KernelModeTime: 1e7, UserModeTime: '20000000', PrivatePageCount: 9e7, WorkingSetSize: 8e7, HandleCount: 7, ...more });
  const list = [p(1, 'dwm.exe', 1), p(2, 'dwm.exe', 2, { Cycles: 5e9, MHz: 2500 }), p(3, 'node.exe', 2), p(4, 'node.exe', 3)];
  assert.deepEqual(compositorOnWindows(3, list), { pid: 2, key: '2 5', kind: 'compositor', seconds: 3, exact: 2, memory: 9e7, resident: 8e7, handles: 7 });
  assert.equal(compositorOnWindows(4, list), null, 'a desktop without one');
  assert.equal(compositorOnWindows(3, [p(2, 'dwm.exe', 2, { KernelModeTime: null }), list[2]]), null, 'no time is not no time used');
});

// ---------- the numbers ----------
test("the system's clock and the page's are told in the app's time", () => {
  const entries = [{ kind: 'x', t: 10, qpc: 50100 }, { kind: 'x', t: 500 }, { kind: 'attach', overlay: 'a', t: 600, qpc: 56000 }, { kind: 'x', t: 1010, qpc: 60100 }];
  about(fromSystem(entries)(55100), 510, 0.01, 'ten ticks a millisecond');
  assert.ok(Number.isNaN(fromSystem([])(1)));
  const line = (t, now, more) => ({ kind: 'timing', overlay: 'a', t, now, at: [], levels: '', ms: { moving: [], drawing: [], regions: [], acting: [], pacing: [] }, worlds: [], pointer: [], ...more });
  const page = fromPage([line(1, 1), ...entries, line(2705, 2000), line(4701, 4000, { at: [3000], levels: 'f', ms: { moving: [1], drawing: [2], regions: [0], acting: [0], pacing: [0] }, worlds: [[2, 3100]], pointer: [[3200, 5, 6]] }), line(9999, 1, { overlay: 'b' })], 'a');
  assert.deepEqual(page, { frames: [{ at: 3701, level: 'fast', ms: { moving: 1, drawing: 2, regions: 0, acting: 0, pacing: 0 } }], worlds: [[2, 3801]], pointer: [[3901, 5, 6]] },
    'by the line that was under way for the shortest time, of this page since it started');
});
test('of a list: the middle, what 95 of 100 stay below, the worst and the average', () => {
  assert.deepEqual(spread(Array.from({ length: 100 }, (_, i) => 100 - i)), { median: 50.5, high: 95, worst: 100, mean: 50.5, count: 100 });
  assert.equal(spread([]), null);
});

const frames = (gaps, levels, work = 3) => { let at = 0; return [0, ...gaps].map((gap, i) => ({ at: at += gap, level: levels[i] ?? levels.at(-1), ms: { moving: 1, drawing: work - 1, regions: 0, acting: 0, pacing: 0 } })); };
test('a pace that is kept is as many frames as wanted, one that is not is fewer, with how late they came', () => {
  const kept = pace([frames(Array(300).fill(1000 / 30), ['active'])]);
  about(kept.reached, 30, 0.01, 'reached'); about(kept.wanted, 30, 0.01, 'wanted'); about(kept.late.worst, 0, 0.01, 'late');
  const slow = pace([frames(Array(300).fill(50), ['active'], 45)]);
  about(slow.reached, 20, 0.01, 'reached'); about(slow.wanted, 30, 0.01, 'wanted'); about(slow.late.median, 16.7, 0.1, 'late');
  assert.deepEqual([slow.work.median, slow.parts.moving, slow.parts.drawing], [45, 1, 44]);
  about(slow.at.active.load, 90, 0.1, 'that much of a core'); assert.deepEqual([slow.at.active.share, slow.at.fast.share, slow.at.fast.reached, slow.spared], [1, 0, null, 0]);
  const once = pace([frames([...Array(50).fill(1000 / 30), 400, ...Array(50).fill(1000 / 30)], ['active'])]);
  about(once.late.worst, 366.7, 0.1, 'one long wait is the worst'); about(once.late.median, 0, 0.01, 'and not the usual');
});
test('of each pace: how long it was the one, what came of it, what it cost, and what a limit would leave out', () => {
  // A second at 60 with 4 ms for a frame, then two at 30 with 4 ms.
  const { at, spared, reached } = pace([frames([...Array(60).fill(1000 / 60), ...Array(60).fill(1000 / 30)], [...Array(61).fill('fast'), 'active'], 4)]);
  about(at.fast.share, 1 / 3, 0.001, 'of the time at 60'); about(at.active.share, 2 / 3, 0.001, 'and at 30');
  about(at.fast.reached, 60, 0.01, 'came at 60'); about(at.active.reached, 30, 0.01, 'and at 30');
  about(at.fast.load, 24, 0.01, 'of a core at 60'); about(at.active.load, 12, 0.01, 'and at 30');
  about(reached, 40, 0.01, 'in all'); about(spared, 0.25, 0.001, '30 of 120 frames');
  const never = pace([frames(Array(60).fill(40), ['fast'], 40)]);
  about(never.spared, 0, 0, 'where 60 came to 25, a limit of 30 spares nothing');
});
test('nobody blames a page at rest for few frames, or for the wait before it had to be quick', () => {
  const rest = pace([frames(Array(20).fill(1000 / 3), ['still'])]);
  about(rest.wanted, rest.reached, 0.01, 'three a second are wanted');
  const early = pace([frames([1000 / 3, 90, 243, 1000 / 3], ['still'])]);
  assert.ok(early.wanted >= early.reached, 'a blink that ends brings one forward');
  const wakes = pace([frames([300, 33.3, 33.3], ['still', 'active'])]);
  about(wakes.wanted, wakes.reached, 0.01, 'planned at rest, then somebody set off');
  assert.equal(pace([[], frames([], ['active'])]).late, null);
  about(pace([frames([33.3], ['active']), frames([33.3], ['active'])]).reached, 30, 0.1, 'and nothing is counted from one stretch to the next');
});

// ---------- a whole run ----------
const EVERYBODY = ['bit', 'robot', 'byte', 'qubit', 'corner', 'slime', ...Array.from({ length: 194 }, (_, i) => `extra-${i}`)];
async function run({ wrong = [], system = 'macOS', counts = [1, 5] } = {}) {
  const made = desktop({ wrong: [].concat(wrong), system }), said = [];
  const ran = await liveSteps({ ids: EVERYBODY.slice(0, counts.at(-1)), counts, windows: made.windows, work: made.screen.work, clock: made.clock, computer: () => 25, compositor: made.compositor, tell: text => said.push(text),
    startApp: ({ step, ...how }) => made.startApp(step, how) });
  const judged = judge({ ...ran, system });
  return { ran, judged, said, took: made.clock.now(), text: report({ title: 'Made up', about: ['a made-up computer'], all: counts.at(-1), ...judged, broke: ran.broke, system }) };
}

test('a good app with more and more: nothing found, and every number is there, on both systems', { timeout: 120000 }, async () => {
  for (const system of ['macOS', 'Windows']) {
    const { ran, judged, text, took } = await run({ system, counts: [1, 5, 200] });
    assert.equal(ran.broke, null);
    assert.deepEqual([judged.findings, judged.notes], [[], []]);
    assert.ok(took < 25 * 60000, `${took / 60000} min`);
    assert.deepEqual(ran.steps.map(s => [s.count, s.ids.length, s.life.length, s.busy.length]), [[1, 1, 3, 2], [5, 5, 3, 2], [200, 200, 3, 2]]);
    const [one, five, all] = judged.steps;
    about(one.there, 1010, 3, 'until it is there'); about(all.there, 3000, 3, 'until all are there');
    about((all.life.used.memory - five.life.used.memory) / 195 / 1e6, 1, 0.1, 'a megabyte each');
    about((all.life.used.cpu - five.life.used.cpu) / 195, 2, 0.1, '2 % of a core each');
    assert.deepEqual(Object.keys(one.life.used.kinds).sort(), ['app', 'gpu', 'network', 'page']);
    for (const [n, count] of [[judged.zero, 0], [one, 1], [all, 200]]) for (const part of [n.life, n.busy]) {
      about(part.compositor.cpu, count ? 5 + 0.1 * count : 2, 0.01, 'the compositor'); about(part.compositor.memory, 9e7 + 1e5 * count, 1, 'and its memory');
    }
    assert.match(text, /^\| The system's compositor \((WindowServer|dwm\.exe)\), not in the app's: % of a core \| 2\.0 % \| 5\.1 % \(\+3\.10\) \| 5\.5 % \(\+0\.10\) \| 25\.0 % \(\+0\.10\) \|$/m);
    about(five.life.pace.reached, 30, 0.3, 'reached'); about(five.life.pace.wanted, 30, 0.3, 'wanted');
    about(all.life.pace.reached, 1000 / 51, 0.3, 'as many as there is time for'); about(all.life.pace.wanted, 30, 0.3, 'wanted with all');
    about(all.life.pace.work.mean, 51, 0.1, 'work'); about(all.life.pace.parts.drawing, 21, 0.1, 'of it drawing');
    about(all.life.beside.drawn.median, 104, 0.1, 'the other window'); about(all.life.beside.often, 60000 / 33, 3, 'always late'); assert.equal(five.life.beside.often, 0);
    for (const s of [one, all]) {
      about(s.busy.pointer.median, 4, 0.1, 'the pointer, and 1 ms for the quickest line of the log'); assert.ok(s.busy.pointer.count > 1500, `${s.busy.pointer.count}`);
      about(s.busy.world.median, 24, 0.1, 'the window'); assert.ok(s.busy.world.count > 700, `${s.busy.world.count}`);
    }
    for (const part of [judged.zero.life, judged.zero.busy]) assert.deepEqual([part.computer, part.beside.turn.median, part.beside.drawn.worst], [25, 1, 4]);
    assert.match(text, /^### Made up: nothing found$/m);
    assert.match(text, /^\| {2}\| Without the app \| 1 \| 5 \| 200 \(all\) \|$/m);
    assert.match(text, /^\| Until all are there \| – \| 1\.0 s \| 1\.1 s \| 3\.0 s \|$/m);
    assert.match(text, /^\| Processor time, % of a core \| – \| [\d.]+ % \| [\d.]+ % \(\+2\.0\d\) \| [\d.]+ % \(\+2\.0\d\) \|$/m);
    assert.match(text, /^\| Frames a second, of those wanted \| – \| 30\.0 of 30\.0 \| 30\.0 of 30\.0 \| 19\.\d of 30\.0 \|$/m);
    const paces = [...LEVELS].reverse(), row = ` | ${paces.map(l => (l === 'active' ? '100 %' : '–')).join(' · ')}`;
    assert.ok(text.includes(`| Share of the time at ${paces.map(l => RATES.mains[l]).join(' · ')} frames a second | –${row.repeat(3)} |`));
    assert.match(text, /^\| Frames left out if 60 were 30 \| – \| 0 % \| 0 % \| 0 % \|$/m);
    assert.doesNotMatch(text, /NaN|undefined|null|−0\.0/);
    for (const line of text.split('\n').filter(l => l.startsWith('| '))) assert.equal(line.split(' | ').length, 5, line);
    assert.equal(/whole milliseconds/.test(text), system === 'macOS');
  }
});

test('what goes wrong with some number is found, said with that number, and the others go on', { timeout: 120000 }, async () => {
  for (const [wrong, what] of [
    ['one never comes', /^robot never came$/], ['its page starts again with many', /^the page of overlay-0 started again$/], ['one fails with many', /^robot stopped with an error: TypeError: oops$/],
    ['it is gone with many', /^the app is gone \(signal SIGSEGV\)$/], ['crashes on quit', /^quitting: it ended with exit code 3$/],
  ]) {
    const { ran, judged, text } = await run({ wrong, counts: [1, 5, 6] }), always = wrong === 'crashes on quit';
    assert.equal(ran.broke, always ? 'it ended with exit code 3' : null, wrong);
    if (always) continue;                                      // (that shows before anything is measured)
    assert.deepEqual(judged.findings.map(f => f.count), [5, 6], `${wrong}: ${JSON.stringify(judged.findings)}`);
    for (const f of judged.findings) assert.match(f.what, what);
    assert.match(text, /^### Made up: 2 findings$/m);
    assert.match(text, /^- ❌ With 5, after \d min: /m);
    assert.doesNotMatch(text, /NaN|undefined|null/);
    assert.ok(judged.steps[0].busy.pace.reached > 29);
    assert.equal(judged.steps[1].busy === null, wrong === 'it is gone with many');
  }
});

test('a compositor that can not be read is said so in the table, and is no finding', async () => {
  const { ran, judged, text } = await run({ wrong: 'the compositor says nothing', counts: [1] });
  assert.deepEqual([ran.broke, judged.findings], [null, []]);
  assert.deepEqual(judged.notes, ["The system's compositor can't be read here: made up."]);
  assert.equal(text.split('\n').filter(l => /^\| The system's compositor.* \| can't be read here \| can't be read here \|$/.test(l)).length, 3);
});

test('a move that never comes is not taken for a late one', async () => {
  const { judged } = await run({ wrong: 'some moves are not heard', counts: [1] });
  about(judged.steps[0].busy.pointer.worst, 4, 0.1, 'the pointer');
});

test('an app that can not be measured, or a system that says nothing of its memory, ends the run at once', async () => {
  const { ran, text } = await run({ wrong: 'knows nothing of measuring', counts: [1, 5] });
  assert.match(ran.broke, /^with 1: its page times the frames: .* from before COMPANIONS_DEBUG=measure/);
  assert.equal(ran.steps.length, 1);
  assert.match(text, /not run to the end/);
  const made = desktop();
  const silent = await liveSteps({ ids: EVERYBODY, counts: [1, 5], windows: made.windows, work: made.screen.work, clock: made.clock, compositor: made.compositor, startApp: ({ step, ...how }) => {
    const app = made.startApp(step, how), processes = app.processes;
    return Object.assign(app, { processes: () => processes().map(p => ({ ...p, memory: null })) });
  } });
  assert.match(silent.broke, /^with 1: the system does not say how much memory/);
});

test('numbers without the app, or of a step that was cut short, are dashes', () => {
  const step = { count: 5, ids: [], began: 0, life: [], busy: [], samples: { life: [], busy: [] }, missing: [], problems: [], entries: [] };
  assert.deepEqual(stepNumbers(step, 'win:1'), { count: 5, there: null, life: null, busy: null });
  assert.match(report({ title: 'x', about: [], all: 135, zero: null, steps: [stepNumbers(step, 'win:1')], findings: [], notes: [], broke: 'oops', system: 'Windows' }), /^\| Until all are there \| – \|$/m);
});

// ---------- at GitHub ----------
const SOAK = readFileSync(new URL('../../.github/workflows/soak.yml', import.meta.url), 'utf8'), { on, jobs } = readYaml(SOAK);
const { inputs } = on.workflow_dispatch;

test('the workflow has the kind many, with the numbers the run knows by itself, on both systems', () => {
  assert.ok(inputs.kind.options.includes('many'));
  assert.deepEqual(countsOf(inputs.steps.default.split(','), 135), [1, 5, 20, 50, 135]);
  assert.ok(Object.keys(inputs).length <= 25, 'GitHub allows no more');
  for (const [, name] of SOAK.matchAll(/inputs\.(\w+)/g)) assert.ok(inputs[name], `there is no input ${name}`);
  assert.deepEqual(jobs.app.strategy.matrix.include.map(m => m.name), ['macOS', 'Windows']);
  for (const kind of inputs.kind.options) assert.ok(Object.values(jobs).some(job => job.if.includes(`inputs.kind == '${kind}'`)), `nothing runs for ${kind}`);
});

// (Its steps run in bash there, on Windows too. Here node stands in for the run and says what it was called with.)
test('what is asked for reaches the run as it is, and nothing else does', { skip: process.platform === 'win32' }, () => {
  const step = name => jobs.app.steps.find(s => s.name === name).run;
  const bash = (script, env) => spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], { encoding: 'utf8', env: { PATH: process.env.PATH, COMMIT: 'a'.repeat(40), SEED: '1', MINUTES: '120', RUNNER_TEMP: '/tmp/x y', ...env } });
  const ask = env => bash(step('What to run'), env).status;
  for (const STEPS of ['1,5,20,50,all', 'all', '7']) assert.equal(ask({ KIND: 'many', STEPS }), 0, STEPS);
  for (const STEPS of ['', '0', '1,', ',1', '1 5', 'all;ls', '$(ls)', '1,5\n6']) assert.equal(ask({ KIND: 'many', STEPS }), 2, STEPS);
  assert.equal(ask({ KIND: 'app', STEPS: '' }), 0, 'the other kind has none');
  assert.equal(ask({ KIND: 'many', STEPS: 'all', SEED: 'x' }), 2);
  const called = env => bash(`node() { printf '%s|' "$@"; }\n${step('Live through it')}`, env).stdout;
  assert.equal(called({ KIND: 'many', STEPS: '1,all', RUNNER_OS: 'macOS' }), 'desktop/tests/live/many.mjs|--steps|1,all|--app|/tmp/x y/target/release/bundle/macos/Companions.app|--out|/tmp/x y/numbers|');
  assert.equal(called({ KIND: 'app', STEPS: '1,all', RUNNER_OS: 'Windows' }), 'desktop/tests/live/long.mjs|--for|120|--seed|1|--app|/tmp/x y/target/release/companions.exe|--out|/tmp/x y/numbers|');
});
