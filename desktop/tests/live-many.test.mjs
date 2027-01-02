// The run with many (live/many.mjs) without an app: who comes in which order, what frames, clocks and the test's own
// window say, and a whole run on a made-up desktop (live-desktop.mjs).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LEVELS, RATES } from '../app/pacing.js';
import { allDesigns, mix } from './live/cast.mjs';
import { deskOf } from './live/day.mjs';
import { aboutStall, fromPage, fromSystem, judge, pace, report, spread, stallsIn, stepNumbers, wrongIn } from './live/lag.mjs';
import { compositorOnMac, compositorOnWindows, readPs } from './live/processes.mjs';
import { countsOf, liveSteps, pointerAt, TIMES, windowAt } from './live/steps.mjs';
import { aboutSpeed, speed } from './live/unattended.mjs';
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
  assert.deepEqual(compositorOnMac(ps), { pid: 200, key: '200 compositor', kind: 'compositor', seconds: 60000.5, exact: 60000.5, memory: null, resident: 50000 * 1024, handles: null });
  assert.equal(compositorOnMac(ps.slice(0, 1)), null);
  const p = (ProcessId, Name, SessionId, more) => ({ ProcessId, Name, SessionId, Started: 5, KernelModeTime: 1e7, UserModeTime: '20000000', PrivatePageCount: 9e7, WorkingSetSize: 8e7, HandleCount: 7, ...more });
  const list = [p(1, 'dwm.exe', 1), p(2, 'dwm.exe', 2, { Cycles: 5e9 }), p(3, 'node.exe', 2), p(4, 'node.exe', 3)];
  assert.deepEqual(compositorOnWindows(3, list), { pid: 2, key: '2 5', kind: 'compositor', seconds: 3, exact: null, cycles: 5e9, memory: 9e7, resident: 8e7, handles: 7 });
  assert.equal(compositorOnWindows(4, list), null, 'a desktop without one');
  assert.equal(compositorOnWindows(3, [p(2, 'dwm.exe', 2, { KernelModeTime: null }), list[2]]), null, 'no time is not no time used');
});

// ---------- the numbers ----------
test("the system's clock and the page's are told in the app's time", () => {
  const entries = [{ kind: 'x', t: 10, qpc: 50100 }, { kind: 'x', t: 500 }, { kind: 'attach', overlay: 'a', t: 600, qpc: 56000 }, { kind: 'x', t: 1010, qpc: 60100 }];
  about(fromSystem(entries)(55100), 510, 0.01, 'ten ticks a millisecond');
  assert.ok(Number.isNaN(fromSystem([])(1)));
  const line = (t, now, more) => ({ kind: 'timing', overlay: 'a', t, now, at: [], levels: '', modes: '', ms: { moving: [], drawing: [], areas: [], regions: [], acting: [], pacing: [] }, worlds: [], pointer: [], ...more });
  const page = fromPage([line(1, 1), ...entries, line(2705, 2000), line(4701, 4000, { at: [3000], levels: 'f', modes: 'b', ms: { moving: [1], drawing: [2], areas: [3], regions: [0], acting: [0], pacing: [0] }, worlds: [[2, 3100]], pointer: [[3200, 5, 6]] }), line(9999, 1, { overlay: 'b' })], 'a');
  assert.deepEqual(page, { frames: [{ at: 3701, level: 'fast', mode: 'battery', ms: { moving: 1, drawing: 2, areas: 3, regions: 0, acting: 0, pacing: 0 } }], worlds: [[2, 3801]], pointer: [[3901, 5, 6]], timers: [2701, 4701] },
    'by the line that was under way for the shortest time, of this page since it started');
});
test('a page that notes less, as one of an earlier commit, has no number for the rest, and the others all the same', () => {
  const page = fromPage([{ kind: 'timing', overlay: 'a', t: 2000, now: 2000, at: [100, 200], levels: 'aa', ms: { moving: [1, 1], drawing: [2, 4], regions: [0, 0], acting: [0, 0], pacing: [0, 0] }, worlds: [], pointer: [] }], 'a');
  const { parts, modes, work, wanted } = pace([page.frames]);
  assert.deepEqual([parts.areas, modes, parts.drawing, work.worst], [null, null, 3, 5]);
  about(wanted, 30, 0.01, 'wanted, as on the mains');
});
test('of a list: the middle, what 95 of 100 stay below, the worst and the average', () => {
  assert.deepEqual(spread(Array.from({ length: 100 }, (_, i) => 100 - i)), { median: 50.5, high: 95, worst: 100, mean: 50.5, count: 100 });
  assert.equal(spread([]), null);
});

const frames = (gaps, levels, work = 3, modes = ['mains']) => { let at = 0; return [0, ...gaps].map((gap, i) => ({ at: at += gap, level: levels[i] ?? levels.at(-1), mode: modes[i] ?? modes.at(-1), ms: { moving: 1, drawing: work - 1, areas: 0, regions: 0, acting: 0, pacing: 0 } })); };
test('a pace that is kept is as many frames as wanted, one that is not is fewer, with how late they came', () => {
  const kept = pace([frames(Array(300).fill(1000 / 30), ['active'])]);
  about(kept.reached, 30, 0.01, 'reached'); about(kept.wanted, 30, 0.01, 'wanted'); about(kept.late.worst, 0, 0.01, 'late');
  const slow = pace([frames(Array(300).fill(50), ['active'], 45)]);
  about(slow.reached, 20, 0.01, 'reached'); about(slow.wanted, 30, 0.01, 'wanted'); about(slow.late.median, 16.7, 0.1, 'late');
  assert.deepEqual([slow.work.median, slow.parts.moving, slow.parts.drawing], [45, 1, 44]);
  about(slow.at.active.load, 90, 0.1, 'that much of the time'); assert.deepEqual([slow.at.active.share, slow.at.fast.share, slow.at.fast.reached, slow.spared], [1, 0, null, 0]);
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
test('how many are wanted is by the power mode of each frame, and never more than the limit that is set', () => {
  // A second at 60 on the mains, then one at 20 on battery saver.
  const both = frames([...Array(60).fill(1000 / 60), ...Array(20).fill(50)], ['fast'], 3, [...Array(61).fill('mains'), 'saver']), on = pace([both]);
  about(on.wanted, 40, 0.01, 'wanted'); about(on.reached, 40, 0.01, 'reached'); about(on.late.worst, 0, 0.01, 'late');
  about(on.modes.saver, 20 / 81, 0.001, 'on battery saver'); assert.equal(on.modes.battery, 0);
  about(on.spared, 30 / 80, 0.001, 'on battery saver the fast pace is the active one');
  const limited = pace([frames(Array(30).fill(100), ['fast'])], 10);
  about(limited.wanted, 10, 0.01, 'wanted with a limit'); about(limited.late.worst, 0, 0.01, 'late');
  about(pace([frames(Array(30).fill(1000 / 3), ['still'])], 10).wanted, 3, 0.01, 'which is no rate to be reached');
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
    assert.ok(text.includes(`| Share of the time at each pace (${paces.map(l => RATES.mains[l]).join(' · ')} frames a second on mains) | –${row.repeat(3)} |`));
    assert.match(text, /^\| Frames on mains · battery · battery saver \| –( \| 100 % · 0 % · 0 %){3} \|$/m);
    assert.match(text, /^\| – where they can be clicked \| – \| 0\.02 ms \| 0\.08 ms \(\+0\.02\) \| 3\.00 ms \(\+0\.01\) \|$/m);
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

test('a computer that was on battery saver for a while, or a limit that is set, is no page that lags', async () => {
  for (const [wrong, reached] of [['it is on battery saver for a while', 25], ['its frames have a limit', 10]]) {
    const { life } = (await run({ wrong, counts: [1] })).judged.steps[0];
    assert.ok(life.pace.reached < reached + 1, `${life.pace.reached}`);
    about(life.pace.wanted, life.pace.reached, 0.3, wrong);
  }
});

// ---------- stalls ----------
test('a stall is told with what else went on: the page ran or stood still, the computer was on time or late too', async () => {
  const during = '⚠️ after 215 s no frame came for 3.0 s while the pointer moved: ';
  for (const [wrong, what] of [
    ['no frame comes for a while', /^the page's code ran meanwhile \(\d\d moves of the pointer, [12] timers?\), only no frame came\. Another program's window was on time \(at most \d+ ms late\)\.$/],
    ['its page stands still for a while', /^for 3\.0 s of it none of the page's code ran, with \d\d moves of the pointer and 1 timer due\. Another program's window was on time \(at most \d+ ms late\)\.$/],
    ['the computer stands still for a while', /^for 3\.0 s of it none of the page's code ran, with \d\d moves of the pointer and 1 timer due\. Another program's window was late too, by up to (29|30)\d\d ms\.$/],
    ['a frame takes very long', /^the page worked 2\.9 s on the frame before, most of it on "drawing"\. Another program's window was on time/],
  ]) {
    const { ran, judged, text } = await run({ wrong, counts: [5] });
    assert.deepEqual([ran.broke, judged.findings, judged.notes.length, judged.steps[0].stalls.length], [null, [], 1, 1], wrong);
    assert.ok(judged.notes[0].startsWith(`With 5, ${during}`), judged.notes[0]);
    assert.match(judged.notes[0].slice(`With 5, ${during}`.length), what);
    assert.ok(text.includes(`\n- ${judged.notes[0]}\n`));
  }
});
// One start's log: frames at these times (ms) planned at these paces, and more lines. Everybody was there after a second.
const stalls = (at, levels, { more = [], timers = [], parts = [] } = {}) => stallsIn({ entries: [{ kind: 'overlay', overlay: 'a', primary: true, t: 0, qpc: 0 }, { kind: 'attach', overlay: 'a', t: 0, qpc: 0 },
  { kind: 'everyone', overlay: 'a', t: 1000, qpc: 1000 }, ...more.map(e => ({ overlay: 'a', ...e })),
  { kind: 'timing', overlay: 'a', t: 99000, qpc: 99000, now: 99000, at, levels, modes: 'm'.repeat(at.length), ms: Object.fromEntries(['moving', 'drawing', 'areas', 'regions', 'acting', 'pacing'].map(part => [part, at.map(() => 1)])), worlds: [], pointer: [] },
  ...timers.map(t => ({ kind: 'timing', overlay: 'a', t, qpc: t, now: t, at: [], levels: '', modes: '', ms: {}, worlds: [], pointer: [] }))] }, parts);
test('a wait that is meant to be is no stall, and what nobody could see is not claimed', () => {
  const where = (t, paused, companions = [{}]) => ({ kind: 'where', t, paused, companions });
  assert.deepEqual(stalls([2000, 2333, 2667, 3000], 'ssss'), [], 'at rest');
  assert.deepEqual(stalls([200, 900, 2000, 2033], 'aaaa', {}), [], 'before everybody was there');
  assert.deepEqual(stalls([2000, 2033, 9000], 'aaa', { more: [where(1000, false), where(2040, true), where(8990, false)] }), [], 'paused');
  assert.deepEqual(stalls([2000, 2033, 9000], 'aaa', { more: [where(1000, false), where(2040, false, []), where(8990, false)] }), [], 'nobody on it');
  const [short] = stalls([2000, 2033, 2933], 'aaa', { more: [where(1000, false)], timers: [1500] });
  assert.deepEqual([short.t, short.ms, short.stood, short.ran, short.beside, short.doing], [2033, 900, 0, { moves: 0, worlds: 0, timers: 0 }, null, null]);
  assert.equal(aboutStall(short), "⚠️ after 2 s no frame came for 0.9 s: nothing of the page's code was due meanwhile, so whether it could run isn't known.");
  // Its timer comes every two seconds: once on time, and once with the frame.
  assert.match(aboutStall(stalls([2000, 2033, 5033], 'aaa', { timers: [1500, 3500] })[0]), /: the page's code ran meanwhile \(1 timer\), only no frame came\.$/);
  assert.match(aboutStall(stalls([2000, 2033, 5033], 'aaa', { timers: [1500, 5030] })[0]), /: for 3\.0 s of it none of the page's code ran, with 1 timer due\.$/);
  const half = stalls([2000, 2033, 8033], 'aaa', { timers: [1500, 5500, 7500] })[0];
  assert.match(aboutStall(half), /no frame came for 6\.0 s: for 3\.5 s of it none of the page's code ran, with 1 timer due; in the rest it ran \(2 timers\) and only no frame came\.$/);
});
test('how fast this computer is stands in every report, with what that means for others', () => {
  assert.ok(speed(3) > 0);
  assert.match(aboutSpeed(20), /took this computer 20\.0 ms\. Numbers of another run come from another computer, .* never set them beside these/);
});

test('casts that are others are said to be, and only those', async () => {
  const { text } = await run({ counts: [4, 5, 10] });
  assert.match(text, /^- In brackets: the difference to the number before, for each companion more /m);
  assert.deepEqual(text.match(/^- The \d+ are not .*$/gm), ['- The 5 are not the 4 and some more: only 2 of those are among them. So in brackets under 5 is the difference between two casts, and not what a companion more adds.']);
  assert.doesNotMatch(text, /each companion more adds/);
});

test('a compositor that can not be read is said so in the table, and is no finding', async () => {
  const { ran, judged, text } = await run({ wrong: 'the compositor says nothing', counts: [1] });
  assert.deepEqual([ran.broke, judged.findings], [null, []]);
  assert.deepEqual(judged.notes, ["The system's compositor can't be read here: made up."]);
  assert.equal(text.split('\n').filter(l => /^\| The system's compositor.* \| can't be read here \| can't be read here \|$/.test(l)).length, 3);
});

test("without the processor's rate no share of a core is told, only that it is not known", async () => {
  const { judged, text } = await run({ wrong: "the processor's rate can not be told", system: 'Windows', counts: [1, 5] });
  assert.deepEqual([judged.findings, judged.steps[1].life.used.cpu, judged.steps[1].life.compositor.cpu], [[], null, null]);
  assert.match(text, /^\| Processor time, % of a core \| – \| not known \| not known \|$/m);
  assert.match(text, /^\| The system's compositor \(dwm\.exe\), not in the app's: % of a core \| not known \| not known \| not known \|$/m);
  assert.match(text, /^- ⚠️ How much of a core was used is not known, .*: made up \(the registry says 2,500\)\.$/m);
  const some = await run({ wrong: 'the compositor says no cycles', system: 'Windows', counts: [1] });
  assert.deepEqual(some.judged.notes, ['Windows did not say how many cycles its compositor used, so its share of a core is not known.']);
  assert.match(some.text, /^- The processor counted 2,000 million cycles a second, measured \d times; the registry says 2,500\. /m);
  assert.ok(some.judged.steps[0].life.used.cpu > 1);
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
  assert.deepEqual(stepNumbers(step, 'win:1'), { count: 5, ids: [], there: null, stalls: [], life: null, busy: null });
  assert.match(report({ title: 'x', about: [], all: 135, zero: null, steps: [stepNumbers(step, 'win:1')], findings: [], notes: [], broke: 'oops', system: 'Windows' }), /^\| Until all are there \| – \|$/m);
});

// ---------- at GitHub ----------
const SOAK = readFileSync(new URL('../../.github/workflows/soak.yml', import.meta.url), 'utf8'), { on, jobs } = readYaml(SOAK);
const { inputs } = on.workflow_dispatch;

test('the workflow has the kind many, with the numbers the run knows by itself, on both systems', () => {
  assert.ok(inputs.kind.options.includes('many'));
  assert.equal(inputs.steps.default, '', 'many.mjs knows them');
  assert.ok(Object.keys(inputs).length <= 25, 'GitHub allows no more');
  for (const [, name] of SOAK.matchAll(/inputs\.(\w+)/g)) assert.ok(inputs[name], `there is no input ${name}`);
  // On both systems, or on the one that is asked for. (The lists stand in GitHub's own way to choose: `system == 'windows' && list || ...`.)
  const { include } = jobs.app.strategy.matrix, lists = [...include.matchAll(/'(\[.*?\])'/g)].map(([, list]) => JSON.parse(list).map(m => `${m.name} ${m.os}`));
  assert.match(include, /inputs\.system == 'windows' && '\[.*?\]' \|\| inputs\.system == 'macos' && '\[.*?\]' \|\| inputs\.system == 'macos-27' && '\[.*?\]' \|\| '\[/);
  assert.deepEqual(lists, [['Windows windows-latest'], ['macOS macos-latest'], ['macOS 27 xcode-27'], ['macOS macos-latest', 'Windows windows-latest']]);
  for (const kind of inputs.kind.options) assert.ok(Object.values(jobs).some(job => job.if.includes(`inputs.kind == '${kind}'`)), `nothing runs for ${kind}`);
});

// (Its steps run in bash there, on Windows too. Here node stands in for the run and says what it was called with.)
test('what is asked for reaches the run as it is, and nothing else does', { skip: process.platform === 'win32' }, () => {
  const step = name => jobs.app.steps.find(s => s.name === name).run;
  const bash = (script, env) => spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], { encoding: 'utf8', env: { PATH: process.env.PATH, COMMIT: 'a'.repeat(40), AGAINST: '', SEED: '1', MINUTES: '120', RUNNER_TEMP: '/tmp/x y', ...env } });
  const ask = env => bash(step('What to run'), env).status;
  for (const STEPS of ['', '1,5,20,50,all', 'all', '7', 'rest:5,20', 'weather', 'snowfall']) assert.equal(ask({ KIND: 'many', STEPS }), 0, STEPS);
  for (const STEPS of ['0', '1,', ',1', '1 5', 'all;ls', '$(ls)', '1,5\n6', '5,weather', 'weather,5', 'weather;ls', 'snowfall,weather', 'rest:', 'rest:weather', 'rest:snowfall', '5,rest:20']) assert.equal(ask({ KIND: 'many', STEPS }), 2, STEPS);
  assert.equal(ask({ KIND: 'app', STEPS: '' }), 0, 'the other kind has none');
  for (const STEPS of ['', 'T1', 'T1,T6,T8']) assert.equal(ask({ KIND: 'press', STEPS }), 0, STEPS);
  for (const STEPS of ['T9', 'T1,', 'T1 T2', 'all', 'T1;ls', 'T1\nls']) assert.equal(ask({ KIND: 'press', STEPS }), 2, STEPS);
  assert.equal(ask({ KIND: 'many', STEPS: 'all', SEED: 'x' }), 2);
  const AGAINST = 'b'.repeat(40);
  assert.equal(ask({ KIND: 'many', STEPS: '', AGAINST }), 0);
  for (const STEPS of ['weather', 'snowfall']) assert.equal(ask({ KIND: 'many', STEPS, AGAINST }), 2, 'the snow with two versions');
  for (const wrong of ['b'.repeat(39), 'main', '$(ls)', `${AGAINST} ${AGAINST}`]) assert.equal(ask({ KIND: 'many', STEPS: '', AGAINST: wrong }), 2, wrong);
  const called = env => bash(`node() { printf '%s|' "$@"; }\n${step('Live through it')}`, env).stdout;
  assert.equal(called({ KIND: 'many', STEPS: '1,all', RUNNER_OS: 'macOS' }), 'desktop/tests/live/many.mjs|--from|/tmp/x y/after|--steps|1,all|--app|/tmp/x y/apps/after/Companions.app|--out|/tmp/x y/numbers|');
  assert.equal(called({ KIND: 'many', STEPS: 'snowfall', RUNNER_OS: 'Windows' }), 'desktop/tests/live/many.mjs|--from|/tmp/x y/after|--steps|weather|--turns|off,alone,off,alone,off,falling,off|--runs|resting|--app|/tmp/x y/apps/after/companions.exe|--out|/tmp/x y/numbers|');
  assert.equal(called({ KIND: 'many', STEPS: 'rest:5,20', RUNNER_OS: 'macOS' }), 'desktop/tests/live/many.mjs|--from|/tmp/x y/after|--steps|5,20|--at-rest|--app|/tmp/x y/apps/after/Companions.app|--out|/tmp/x y/numbers|');
  assert.equal(called({ KIND: 'many', STEPS: '', AGAINST, RUNNER_OS: 'Windows' }), `desktop/tests/live/many.mjs|--from|/tmp/x y/after,/tmp/x y/before|--against|/tmp/x y/apps/before/companions.exe|--note|Before: ${AGAINST}, after: ${'a'.repeat(40)}|--app|/tmp/x y/apps/after/companions.exe|--out|/tmp/x y/numbers|`);
  assert.match(called({ KIND: 'app', STEPS: 'weather', RUNNER_OS: 'Windows' }), /\/long\.mjs\|--for\|120\|--seed\|1\|--weather\|--app\|/);
  assert.equal(called({ KIND: 'app', STEPS: '1,all', RUNNER_OS: 'Windows' }), 'desktop/tests/live/long.mjs|--for|120|--seed|1|--app|/tmp/x y/apps/after/companions.exe|--out|/tmp/x y/numbers|');
  assert.equal(called({ KIND: 'press', STEPS: 'T1,T6', RUNNER_OS: 'macOS' }), `desktop/tests/live/pressing.mjs|--note|The commit ${'a'.repeat(40)}|--only|T1,T6|--app|/tmp/x y/apps/after/Companions.app|--out|/tmp/x y/numbers|`);
  assert.equal(called({ KIND: 'press', STEPS: '', RUNNER_OS: 'Windows' }), `desktop/tests/live/pressing.mjs|--note|The commit ${'a'.repeat(40)}|--app|/tmp/x y/apps/after/companions.exe|--out|/tmp/x y/numbers|`);
  // Both are built, the one it is compared with first, each from its own checkout and into a folder of its own.
  const built = env => bash(`for name in git npm npx ditto cp mkdir; do eval "$name() { echo $name \\"\\$@\\"; }"; done; pushd() { :; }; popd() { :; }\n${step('Build')}`, { STEPS: '', KIND: 'many', RUNNER_OS: 'Windows', ...env }).stdout.split('\n').filter(l => /^(git|cp)/.test(l));
  assert.deepEqual(built({}), [`git worktree add --detach /tmp/x y/after ${'a'.repeat(40)}`, 'cp /tmp/x y/target/release/companions.exe /tmp/x y/apps/after/']);
  assert.deepEqual(built({ AGAINST }).filter(l => l.startsWith('git')), [`git worktree add --detach /tmp/x y/before ${AGAINST}`, `git worktree add --detach /tmp/x y/after ${'a'.repeat(40)}`]);
  // Only for the tries with a press the box is put in, before the build.
  const all = env => bash(`for name in git node npm npx ditto cp mkdir; do eval "$name() { echo $name \\"\\$@\\"; }"; done; pushd() { :; }; popd() { :; }\n${step('Build')}`, { STEPS: '', RUNNER_OS: 'Windows', ...env }).stdout.split('\n');
  assert.deepEqual(all({ KIND: 'press' }).slice(0, 2), [`git worktree add --detach /tmp/x y/after ${'a'.repeat(40)}`, 'node desktop/tests/live/pressing.mjs --into /tmp/x y/after']);
  for (const KIND of ['app', 'many']) assert.ok(!all({ KIND }).some(line => line.startsWith('node')), KIND);
});

test('a measurement in which nearly nobody ever moves says so, but not at rest, nor with few', () => {
  const ids = Array.from({ length: 12 }, (_, k) => `one${k}`), said = 'nearly everyone stood on the same spot';
  // `goers` of them go somewhere, a bit each time.
  const linesOf = (all, goers) => [{ kind: 'everyone', t: 0 }, ...[1, 2, 3, 4].map(n => ({ kind: 'where', overlay: 'overlay-0', t: n * 1000,
    companions: all.map((id, k) => ({ id, x: 100 * k + (k < goers ? 9 * n : 0), y: 700, shown: true, moving: false, idle: true, body: { l: 0, r: 10, t: 0, b: 10 }, edge: { x1: 0, x2: 2000, y: 700 } })) }))];
  const says = (all, goers, how) => wrongIn({ ids: all, missing: [], problems: [], entries: linesOf(all, goers) }, [], 'macOS', how).findings.some(({ what }) => what.startsWith(said));
  assert.deepEqual([says(ids, 0), says(ids, 1), says(ids, 2)], [true, true, false]);
  assert.equal(says(ids, 0, { sleeps: true }), false);
  assert.equal(says(ids.slice(0, 4), 0), false);
});
