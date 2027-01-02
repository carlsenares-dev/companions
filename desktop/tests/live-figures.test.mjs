// What is said of what the app needs (live/figures-table.mjs) and how its turns are played (live/figures-play.mjs), without the app: on a
// made-up computer whose clock jumps. All numbers, names and lines here are made up.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { playing, playInto, resultsIn, startOf } from './live/figures-play.mjs';
import { aboutCheck, compared, differs, evidenceIn, GLANCE, inTheWay, judged, lengthOf, LIMITS, MEASURES, numbersOf, PLANS, readingsOf, reasonOf, releaseOf, ROWS, shortened, spent, SPOILS, tableOf, TIMES, Told, wrongIn } from './live/figures-table.mjs';
import { Log } from './live/log.mjs';
import { Incomplete, macReading, readPs, readServices, windowsReading } from './live/processes.mjs';

const SECOND = 1000, MINUTE = 60 * SECOND, MB = 1e6, FIRST = PLANS.first, BLOCK = FIRST.blocks[0], copy = v => JSON.parse(JSON.stringify(v));

const scratch = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-figures-test-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };

// ---------- made-up turns ----------
const SCREENS = [{ x: 0, y: 0, width: 1920, height: 1080, scale: 1.25, primary: true }];
const SETUP = { system: 'Windows', release: '10.0.1', arch: 'x64', chip: 'Made-up 8', cores: 8, memory: 16e9, screens: SCREENS, power: { ac: true, saver: false }, animations: true,
  app: { sha256: 'ab'.repeat(32), commit: '1'.repeat(40) }, plan: 'first', rows: ROWS, times: TIMES };
const HZ = 2e9, WALL = 1.8e12;

// When the turn at each place begins: they follow each other as on a real computer.
const beginOf = place => 1.5e6 + 2.5e5 * place;
const looksFrom = (from, to, change = l => l) => Array.from({ length: Math.ceil((to - from) / SECOND) + 1 }, (_, i) => {
  const t = from + i * SECOND;
  return change({ t, wall: WALL + t, idle: t + HOUR, front: true, display: true, thermal: null, power: { ac: true, charging: false, percent: 80, saver: false }, screens: copy(SCREENS) }, i);
});
const HOUR = 60 * MINUTE;
// A turn in which nothing goes wrong. Shares in % of one core; memory in MB; a reading every so many seconds (`every`), and what else it is made of
// (`over`).
function turnOf(row, place, { page = 10, app = 2, gpu = 3, dwm = 5, rest = 20, memory = 200, set = 150, fps = 20, attempt = 1, speed = 10, hz = HZ, every = 30, ...over } = {}) {
  const runs = Boolean(ROWS[row].screens), from = beginOf(place), to = from + 4 * every * SECOND, until = runs ? to + 10 * SECOND : to, began = WALL + from - MINUTE;
  const process = (pid, kind, share, i) => ({ key: `${pid} ${began}`, kind, seconds: 0, cycles: hz * (5 + share / 100 * every * i) });
  const readings = [0, 1, 2, 3, 4].map(i => {
    const shares = dwm + rest + (runs ? page + app + gpu : 0), all = 8 * every * i, t = from + every * SECOND * i;
    return { t, wall: WALL + t, machine: { cycles: hz * (9 + shares / 100 * every * i), all: 2e5 + all }, compositor: process(1, 'compositor', dwm, i),
      app: runs ? [process(10, 'app', app, i), process(11, 'page', page, i), process(12, 'gpu', gpu, i)] : [] };
  });
  const own = (pid, kind, share) => ({ key: `${pid} ${began}`, kind, memory: memory * MB * share, set: set * MB * share });
  const ids = ROWS[row].screens?.[0] ?? [];
  return { block: 'A', place, row, attempt, cores: 8, from, to, until, readings, rates: [{ hz }, { hz }], speed, problems: [], looks: looksFrom(from - 5 * SECOND, until + 5 * SECOND),
    memory: runs ? { from: 180 * SECOND, to: 180.4 * SECOND, processes: [own(10, 'app', 0.25), own(11, 'page', 0.5), own(12, 'gpu', 0.25)] } : null,
    log: runs ? { pages: [{ ever: ids, always: ids, asleep: [], awake: ids, paused: false, lines: 131, silence: 1000, frames: fps * 120, still: 300, power: ['mains'], covered: false }], modes: ['lively'], restarts: 0, failed: [], errors: 0, screens: false, session: [] } : null,
    ...over };
}
const PLAIN = { Z: {}, 5: {}, 20: { page: 40, app: 4, gpu: 8, dwm: 9, memory: 300, set: 240, fps: 30 } };
const blockOf = change => ({ turns: BLOCK.turns.map((row, i) => turnOf(row, i + 1, { ...PLAIN[row], ...change?.(row, i + 1) })) });
const about = { rows: ROWS, setup: SETUP, times: TIMES, power: 'mains' };
const marksOf = (turns, more) => judged(turns, { ...about, ...more }).at(-1).marks.map(m => m.name);
const measure = id => MEASURES.find(m => m.id === id);

// ---------- what is played ----------
test('a plan: its turns mirrored, between two without the app, with companions that are there, and in time', () => {
  const known = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../companions/index.json'), 'utf8'));
  for (const plan of Object.values(PLANS)) for (const { turns, compare } of plan.blocks) {
    assert.deepEqual(turns, [...turns].reverse());
    assert.deepEqual([turns[0], turns.at(-1)], ['Z', 'Z']);
    for (const id of new Set(turns)) assert.equal(turns.filter(row => row === id).length, 2, id);
    for (const id of compare.flat()) assert.ok(turns.includes(id), id);
  }
  for (const [id, { screens }] of Object.entries(ROWS)) if (screens) {
    assert.equal(new Set(screens.flat()).size, Number(id), 'as many as its name says, and nobody twice');
    for (const one of screens.flat()) assert.ok(known.includes(one), one);
  }
  assert.ok(lengthOf(FIRST, TIMES) <= 20 * MINUTE, `${lengthOf(FIRST, TIMES) / MINUTE} min`);
  const tried = shortened(20);
  assert.deepEqual([tried.from, tried.counted, tried.memory], [50, 20, 80].map(s => s * SECOND));
  assert.equal(shortened(120), TIMES);
});

test('how the app is started for a row', () => {
  const start = startOf({ ...ROWS[5], screens: [['bit', 'duck'], ['cat']], mode: 'wild' });
  assert.equal(start.env.COMPANIONS_DEBUG_COMPANIONS, 'bit,duck;cat');
  assert.deepEqual([start.ids, start.flags, JSON.parse(start.settings.mode), start.settings['desktop.modesBegun'], start.settings.weather], [['bit', 'duck', 'cat'], 'log,awake,measure', { mode: 'wild' }, '1', 'off']);
  assert.equal(startOf({ ...ROWS[5], asleep: true }).flags, 'log,measure');
});

// ---------- counters ----------
test('what was used: first the difference of each process with itself, then the sum', () => {
  const p = (pid, started, seconds, kind = 'page') => ({ key: `${pid} ${started}`, kind, seconds }), at = (wall, ...app) => ({ wall, app }), all = readings => spent(readings, r => r.app, one => one.seconds);
  assert.deepEqual(all([at(1000, p(1, 10, 5), p(2, 20, 7, 'gpu')), at(31000, p(1, 10, 6), p(2, 20, 9, 'gpu'))]), { kinds: { page: 1, gpu: 2 }, ended: [], strange: [] });
  assert.deepEqual(all([at(1000, p(1, 10, 50), p(2, 20, 7)), at(31000, p(2, 20, 9))]), { kinds: { page: 2 }, ended: ['page'], strange: [] }, 'one that ended takes nothing out of the sum, and is told');
  assert.deepEqual(all([at(100000, p(1, 10, 50)), at(130000, p(1, 110000, 3))]), { kinds: { page: 3 }, ended: ['page'], strange: [] }, 'the number of one that ended, given to another that began meanwhile');
  assert.deepEqual(all([at(100000), at(130000, p(1, 10, 50))]), { kinds: {}, ended: [], strange: ['page'] }, 'one that ran before and was not listed');
  assert.deepEqual(all([at(1000, p(1, 10, 5)), at(31000, p(1, 10, 4))]), { kinds: {}, ended: [], strange: ['page'] }, 'a counter that runs backwards');
  assert.deepEqual(all([at(1000, p(1, 10, 1)), at(31000, p(1, 10, 2), p(3, 15000, 9)), at(61000, p(1, 10, 3))]).ended, ['page'], 'there only in between');
});

test("a turn's numbers, in % of one core and in bytes", () => {
  const near = (v, to) => assert.ok(Math.abs(v - to) < 1e-6, `${v}, not ${to}`);
  const n = numbersOf(turnOf('5', 2));
  near(n.processor, 15); near(n.compositor, 5); near(n.computer, 40); near(n.others, 20); near(n.kinds.page, 10);
  assert.deepEqual([n.memory, n.set, n.memories.page, n.frames], [200 * MB, 150 * MB, 100 * MB, 20]);
  const z = numbersOf(turnOf('Z', 1));
  near(z.computer, 25); near(z.others, 20);
  assert.deepEqual([z.processor, z.memory], [null, null]);
  // macOS tells the time itself, so no rate is needed.
  const seconds = ({ cycles, ...p }) => ({ ...p, seconds: cycles / HZ, cycles: null }), mac = turnOf('5', 2);
  for (const r of mac.readings) { r.app = r.app.map(seconds); r.compositor = seconds(r.compositor); r.machine = { idle: 1e5 + r.machine.all - r.machine.cycles / HZ, all: r.machine.all }; }
  const told = numbersOf({ ...mac, rates: [] });
  near(told.processor, 15); near(told.computer, 40); near(told.others, 20);
});

test('what can not be read is no number, and says why', () => {
  const not = (change, id, why) => { const t = turnOf('5', 2); change(t); const n = numbersOf(copy(t)); assert.equal(n[id], null, id); assert.match(n.whys[id], why); return n; };
  not(t => { t.rates[1] = { why: 'made up' }; }, 'processor', /cycles could not be measured/);
  not(t => { t.rates = []; }, 'compositor', /cycles could not be measured/);
  not(t => { t.rates = []; }, 'computer', /cycles could not be measured/);
  not(t => { t.readings[4].machine.cycles = 0; }, 'computer', /does not say how busy/);
  not(t => { t.readings[4].machine.cycles = 9 * HZ * 120; }, 'computer', /does not say how busy/);
  not(t => { t.readings[2] = { why: 'made up' }; }, 'computer', /made up/);
  not(t => { t.readings = []; }, 'processor', /nothing was counted/);
  const without = not(t => { for (const r of t.readings) r.compositor = null; }, 'compositor', /does not say what its compositor uses/);
  assert.equal(without.others, null);
  assert.ok(without.processor > 0, 'the app is known all the same');
  not(t => { for (const r of t.readings) r.app = r.app.slice(0, 1); }, 'processor', /not all of the app's processes/);
  not(t => { for (const r of t.readings) r.app = r.app.filter(p => p.kind !== 'page'); }, 'processor', /not all of the app's processes/);
  not(t => { t.memory.processes.length = 1; }, 'memory', /not all of the app's processes/);
  not(t => { t.memory.processes.splice(1, 1); }, 'set', /not all of the app's processes/);
  not(t => { t.memory.processes[1].memory = null; }, 'memory', /does not say how much memory/);
  not(t => { t.memory = { why: 'made up' }; }, 'memory', /made up/);
  // A process that has worked and whose cycles stood still: that isn't a count of its cycles.
  const stuck = (t, of, seconds = 0.2) => { const [a, b] = [1, 2].map(i => of(t.readings[i])); b.cycles = a.cycles; b.seconds = a.seconds + seconds; for (const r of t.readings.slice(3)) of(r).seconds = b.seconds; };
  not(t => stuck(t, r => r.app[1]), 'processor', /no cycles of a process that worked/);
  not(t => stuck(t, r => r.compositor), 'compositor', /no cycles of a process that worked/);
  const atRest = turnOf('5', 2);
  stuck(atRest, r => r.app[1], 0.02);
  assert.ok(numbersOf(copy(atRest)).processor > 0);
  const twice = turnOf('5', 2);
  twice.memory.processes.push({ ...twice.memory.processes[1] });
  assert.equal(numbersOf(twice).memory, 200 * MB, 'a process that is listed twice counts once');
});

test('of all the times the memory was read the one in the middle counts, and the largest is told beside it', () => {
  const t = turnOf('5', 2), list = (page, set, app = 50) => [{ key: '10 5', kind: 'app', memory: app * MB, set: 10 * MB }, { key: '11 5', kind: 'page', memory: page * MB, set: set * MB }];
  t.memory = { ...t.memory, processes: list(160, 90), earlier: [list(100, 50), list(90, 40), list(110, 60), list(300, 200), list(105, 55)] };
  const n = numbersOf(copy(t));
  assert.deepEqual([n.memory, n.most, n.set, n.memories], [157.5 * MB, 350 * MB, 67.5 * MB, { app: 50 * MB, page: 107.5 * MB }]);
  assert.match(all(SETUP, { A: { turns: blockOf().turns.map(one => (one.place === 2 ? { ...one, memory: t.memory } : one)) } }), /\| 5 companions \| 158 MB · 200 MB \| .* \| 350 MB · 200 MB \|/);
  // One time that says too little, and there is no number.
  t.memory.earlier[1] = list(90, 40).slice(0, 1);
  assert.match(numbersOf(copy(t)).whys.memory, /not all of the app's processes/);
  t.memory.earlier[1] = list(90, NaN);
  assert.deepEqual([numbersOf(copy(t)).memory, numbersOf(copy(t)).set], [157.5 * MB, null]);
});

test('the system by the version that people know', () => {
  assert.equal(releaseOf({ system: 'macOS', release: '29.3.0', product: '30.2' }), '30.2');
  assert.equal(releaseOf({ system: 'macOS', release: '29.3.0' }), 'with the kernel 29.3.0', 'never the one for the other');
  const windows = (release, version) => releaseOf({ system: 'Windows', release, version });
  assert.deepEqual([windows('10.0.22000', 'Windows 10 Pro'), windows('10.0.21999', 'Windows 10 Pro'), windows('10.0.30000', 'Windows Server 2031 Datacenter')], ['11, build 22000', '10, build 21999', 'Server 2031, build 30000']);
});

test('one reading of the system, on macOS and on Windows', () => {
  const ps = readPs(['  1 Fri Jan  1 08:00:00 2027      100   0:01.00 /sbin/launchd', '200 Fri Jan  1 08:00:01 2027    50000  10:00.50 /System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer',
    '700 Sat Jan 30 09:10:11 2027    60000   0:02.25 /Somewhere/Companions.app/Contents/MacOS/companions', '701 Sat Jan 30 09:10:12 2027    90000   0:04.00 /System/Library/Frameworks/WebKit.framework/com.apple.WebKit.WebContent',
    '702 Sat Jan 30 09:10:12 2027    90000   0:01.00 /System/Library/Frameworks/WebKit.framework/com.apple.WebKit.GPU', '703 Sat Jan 30 09:10:12 2027    90000   0:00.50 /System/Library/Frameworks/WebKit.framework/com.apple.WebKit.Networking',
    '801 Sat Jan 30 09:10:12 2027    90000   0:09.00 /System/Library/Frameworks/WebKit.framework/com.apple.WebKit.WebContent', '900 Sat Jan 30 09:10:12 2027    90000   0:09.00 /Elsewhere/Companions.app/Contents/MacOS/companions'].join('\n'));
  assert.equal(ps.length, 8);
  const listed = '  701  -  com.apple.WebKit.WebContent.ABC\n  702  -  com.apple.WebKit.GPU.ABC\n  703  -  com.apple.WebKit.Networking.ABC\n', at = Date.parse('Sat Jan 30 09:10:11 2027'), services = readServices(listed), cpus = [{ times: { user: 1000, nice: 0, sys: 500, irq: 0, idle: 8500 } }, { times: { user: 0, nice: 0, sys: 0, irq: 0, idle: 10000 } }];
  const reading = more => macReading(700, { t: 5, wall: 6, cpus, ps, services, ...more }), mac = reading({ sizes: new Map([[700, 20 * MB], [701, 90 * MB]]) }), of = (pid, kind, seconds, memory = null) => ({ key: `${pid} ${at + (pid === 700 ? 0 : 1000)}`, kind, seconds, cycles: null, memory, set: null });
  assert.deepEqual(mac.app, [of(700, 'app', 2.25, 20 * MB), of(701, 'page', 4, 90 * MB), of(702, 'gpu', 1), of(703, 'network', 0.5)], "another app's web view isn't ours");
  assert.deepEqual([mac.machine, mac.compositor.seconds, mac.besides], [{ idle: 18.5, all: 20 }, 600.5, 1]);
  const alone = macReading(null, { t: 5, wall: 6, cpus, ps, services: new Map() });
  assert.deepEqual([alone.app, alone.besides], [[], 2]);
  // A list that lacks one of them is no reading.
  for (const [what, more] of Object.entries({ 'no web view': { services: new Map() }, 'no page': { services: readServices(listed.replace('WebContent', 'Other')) }, 'no graphics': { services: readServices(listed.replace('GPU', 'Other')) }, 'no network': { services: readServices(listed.replace('Networking', 'Other')) },
    'a screen without a page': { screens: 2 }, 'the page is gone by then': { ps: ps.filter(p => p.pid !== 701) }, 'the app is gone by then': { ps: ps.filter(p => p.pid !== 700) }, "somebody else has the page's number by then": { ps: ps.map(p => (p.pid === 701 ? { ...p, name: '/usr/bin/made-up' } : p)) } })) assert.throws(() => reading(more), Incomplete, what);
  assert.equal(reading({ screens: 2, services: readServices(`${listed}  801  -  com.apple.WebKit.WebContent.ABC\n`) }).app.length, 5);

  const one = (pid, parent, Name, Started, more) => ({ ProcessId: pid, ParentProcessId: parent, SessionId: 1, Name, Started, KernelModeTime: 1e7, UserModeTime: 2e7, Cycles: 4e9, PrivatePageCount: 9 * MB, WorkingSetSize: 8 * MB, PrivateWorkingSet: 5 * MB, HandleCount: 7, ...more });
  const told = { t: 5, wall: 6, took: 7, worked: 8e9, all: 20, processes: [one(4, 0, '', 1), one(5, 4, 'dwm.exe', 2), one(6, 4, '', 3), one(10, 6, 'companions.exe', 100), one(11, 10, 'msedgewebview2.exe', 110), one(12, 11, 'msedgewebview2.exe', 120), one(13, 11, '', 130), one(14, 11, 'msedgewebview2.exe', 50), one(15, 6, 'companions.exe', 140)] };
  const windows = windowsReading(10, 6, told, new Map([['11 110', 'browser'], ['12 999', 'gpu']]));
  assert.deepEqual(windows.app.map(p => [p.key, p.kind]), [['10 100', 'app'], ['11 110', 'browser'], ['12 120', 'other'], ['13 130', 'other']], 'an earlier process with that number has no say, and none is older than its parent');
  assert.deepEqual(windows.app[0], { key: '10 100', kind: 'app', seconds: 3, cycles: 4e9, memory: 9 * MB, set: 5 * MB });
  assert.deepEqual([windows.compositor.cycles, windows.machine, windows.took, windows.besides], [4e9, { cycles: 8e9, all: 20 }, 7, 1]);
  assert.equal(windowsReading(10, 6, { ...told, processes: told.processes.filter(p => p.Name !== 'dwm.exe') }, new Map()).compositor, null);
});

// ---------- the app's log ----------
// A log of 200 s: `pages` by their overlay's name, who is there; `change(entry)` may change a line, or leave it out with null.
function logOf(pages, { from = 0, to = 200 * SECOND, change = e => e } = {}) {
  const entries = [], add = (t, e) => entries.push({ t, qpc: 5e6 + 1e4 * t, ...e });
  add(1, { kind: 'monitors', overlays: [] });
  for (const [overlay] of pages) { add(2, { kind: 'overlay', overlay, primary: overlay === pages[0][0] }); add(3, { kind: 'attach', overlay, mode: 'lively' }); }
  add(4, { kind: 'session', event: { power: { onBattery: false } } });
  add(5, { kind: 'session', event: 'displayOn' });
  for (let t = from + SECOND; t <= to; t += SECOND) for (const [overlay, ids] of pages) {
    add(t, { kind: 'where', overlay, paused: false, companions: ids.map(id => ({ id, asleep: false })) });
    if (t % (2 * SECOND)) continue;
    const at = ids.length ? Array.from({ length: 40 }, (_, i) => t - 300 - 2 * SECOND + 50 * i) : [], all = at.map(() => 0);
    add(t, { kind: 'timing', overlay, now: t - 300, at, levels: 'a'.repeat(at.length), modes: 'm'.repeat(at.length), weather: 's'.repeat(at.length), ms: { moving: all, drawing: all, areas: all, regions: all, acting: all, pacing: all }, worlds: [], pointer: [] });
  }
  return entries.map(e => change(e)).filter(Boolean);
}
// (The system's clock is 500 ms ahead of the app's.)
const SPAN = { perMs: 1e4, from: 50.5 * SECOND, to: 170.5 * SECOND, until: 181 * SECOND }, FIVE = ROWS[5].screens[0];
const provenBy = log => judged([turnOf('5', 2, { log: copy(log), ...(log.pages.length > 1 && { looks: looksFrom(2e6 - 5000, 2e6 + 135000, l => ({ ...l, screens: [...SCREENS, SECONDS] })) }) })], { ...about, setup: { ...SETUP, screens: log.pages.length > 1 ? [...SCREENS, SECONDS] : SCREENS } })[0].marks.map(m => m.name);
const SECONDS = { ...SCREENS[0], x: 1920, primary: false };

test("what the app's log proves, for each of its pages", () => {
  const good = evidenceIn(logOf([['overlay-0', FIVE]]), SPAN), [page] = good.pages;
  assert.deepEqual([page.ever, page.always, page.asleep, page.paused, page.power, good.modes, good.restarts, good.session, good.screens], [FIVE, FIVE, [], false, ['mains'], ['lively'], 0, [], false]);
  assert.equal(page.frames, 2400);
  assert.ok(page.silence <= 1001 && page.still < 100, `${page.silence}, ${page.still}`);
  assert.deepEqual(provenBy(good), []);

  const two = evidenceIn(logOf([['overlay-3', FIVE], ['overlay-10', []], ['overlay-4', []]]), SPAN);
  assert.deepEqual(two.pages.map(p => [p.ever.length, p.lines > 100, p.frames > 0]), [[5, true, true], [0, true, false], [0, true, false]], 'the first screen first');
  const other = evidenceIn(logOf([['overlay-0', FIVE.slice(1)], ['overlay-1', [FIVE[0]]]]), SPAN);
  assert.deepEqual(provenBy(other), ['who'], 'one on the other screen');
  assert.deepEqual(provenBy(evidenceIn(logOf([['overlay-0', FIVE], ['overlay-1', []]]), SPAN)), [], 'nobody on the other one');
});

test('only what is in the log through all of that time is proven', () => {
  const from = 100 * SECOND, changed = (change, pages = [['overlay-0', FIVE]]) => provenBy(evidenceIn(logOf(pages, { change }), SPAN)), where = (e, t) => e.kind === 'where' && e.t === t;
  const sleeps = e => ({ ...e, companions: e.companions.map((c, i) => ({ ...c, asleep: i === 2 })) });
  assert.deepEqual(changed(e => (where(e, from) ? sleeps(e) : e)), ['asleep'], 'for a second');
  assert.deepEqual(changed(e => (where(e, 40 * SECOND) ? sleeps(e) : e)), [], 'before it counts');
  assert.deepEqual(changed(e => (where(e, 50 * SECOND) ? sleeps(e) : e)), ['asleep'], 'as it was when it began');
  assert.deepEqual(changed(e => (where(e, from) ? { ...e, companions: e.companions.slice(1) } : e)), ['who']);
  assert.deepEqual(changed(e => (where(e, from) ? { ...e, companions: [...e.companions, { id: 'cat', asleep: false }] } : e)), ['who']);
  assert.deepEqual(changed(e => (where(e, from) ? { ...e, paused: true } : e)), ['paused']);
  assert.deepEqual(changed(e => (e.kind === 'where' && e.t > from && e.t < from + 4.5 * SECOND ? null : e)), [], 'no line for 5 s');
  assert.deepEqual(changed(e => (e.kind === 'where' && e.t > from && e.t < from + 5.5 * SECOND ? null : e)), ['silent'], 'none for 6 s');
  assert.deepEqual(changed(e => (e.kind === 'where' && e.t > 175 * SECOND ? null : e)), ['silent'], 'none until the memory was read');
  assert.deepEqual(changed(e => (e.kind === 'where' ? null : e)), ['silent']);
  assert.deepEqual(provenBy(evidenceIn([], SPAN)), ['silent'], 'no log at all');
  assert.deepEqual(provenBy(evidenceIn(logOf([['overlay-0', FIVE]]), { ...SPAN, from: null, to: null, until: null })), ['silent'], 'nothing was counted');
  assert.deepEqual(changed(e => (e.kind === 'attach' ? { ...e, mode: undefined } : e)), ['silent'], 'a build that does not say the mode');
  assert.deepEqual(changed(e => (e.kind === 'attach' ? { ...e, mode: 'wild' } : e)), ['mode']);
  assert.deepEqual(changed(e => (e.kind === 'session' && e.t === 5 ? { ...e, kind: 'mode', mode: 'wild', t: from } : e)), ['mode'], 'another one meanwhile');
  assert.deepEqual(changed(e => (e.kind === 'session' && e.t === 5 ? { ...e, event: 'displayOff', t: from } : e)), ['paused']);
  assert.deepEqual(changed(e => (e.kind === 'session' && e.t === 5 ? { ...e, kind: 'fullscreen', overlay: 'overlay-0', on: true } : e)), ['paused'], 'covered since before it');
  assert.deepEqual(changed(e => (e.kind === 'session' && e.t === 5 ? { ...e, kind: 'monitors' } : e)), ['screens']);
  assert.deepEqual(changed(e => (e.kind === 'session' && e.t === 5 ? { ...e, kind: 'page_gone' } : e)), ['restarted']);
  assert.deepEqual(changed(e => (e.kind === 'session' && e.t === 5 ? { ...e, kind: 'failed', id: FIVE[1] } : e)), ['who'], 'stopped with an error');
  assert.deepEqual(changed(e => (e.kind === 'timing' ? { ...e, modes: 'b'.repeat(e.at.length) } : e)), ['pace'], 'drawn as on battery');
  const empty = { at: [], levels: '', modes: '', weather: '', ms: {} }, still = (e, s) => (e.kind === 'timing' && e.t > from && e.t <= from + s * SECOND ? { ...e, ...empty } : e);
  assert.deepEqual(changed(e => still(e, 8)), [], 'no frame for 8 s');
  assert.deepEqual(changed(e => still(e, 12)), ['still'], 'for 12 s');
});

// ---------- what spoils a turn ----------
test('each thing that spoils a turn: just over its limit, and just below it', () => {
  const five = over => turnOf('5', 2, over), z = over => turnOf('Z', 1, over), at = beginOf(2), looks = change => looksFrom(at - 5 * SECOND, at + 135 * SECOND, change), some = change => looks((l, i) => (i >= 60 && i < 63 ? { ...l, ...change } : l));
  const power = more => ({ ac: true, charging: false, percent: 80, saver: false, ...more }), page = more => { const t = five(); Object.assign(t.log.pages[0], more); return t; }, log = more => { const t = five(); Object.assign(t.log, more); return t; };
  const inMemory = (from, to) => { const t = five(); Object.assign(t.memory, { from, to }); return t; }, used = change => { const t = five(); change(t.readings); return t; };
  const touchedZ = z({ looks: looksFrom(beginOf(1) - 5000, beginOf(1) + 125000, (l, i) => (i === 50 ? { ...l, idle: 10 } : l)) });
  // (All of the turn so much after the end of the first one, by the clock that also goes on while the computer is off.)
  const later = ms => { const t = five(), by = z().looks.at(-1).wall + ms - t.looks[0].wall; for (const one of [...t.looks, ...t.readings]) one.wall += by; return t; };
  const withGap = ms => looks().flatMap((l, i) => (i < 60 ? [l] : l.t < at + 54 * SECOND + ms ? [] : [l]));
  const cases = {
    touched: [five({ looks: looks((l, i) => ({ ...l, idle: l.t - (at + 1) })) }), five({ looks: looks(l => ({ ...l, idle: l.t - (at - 1) })) })],
    locked: [five({ looks: some({ front: false }) }), five()],
    display: [five({ looks: some({ display: false }) }), five()],
    screens: [five({ looks: some({ screens: [...SCREENS, SECONDS] }) }), five({ looks: some({ screens: copy(SCREENS) }) })],
    plug: [five({ looks: some({ power: power({ ac: false }) }) }), five({ looks: some({ power: power({ percent: 81 }) }) })],
    pace: [page({ power: ['mains', 'battery'] }), page({ power: ['mains'] })],
    hot: [five({ looks: some({ thermal: 1 }) }), five({ looks: some({ thermal: 0 }) })],
    slowed: [five({ speed: 11.1 }), five({ speed: 10.9 })],
    others: [five({ rest: 20 + LIMITS.others + 1 }), five({ rest: 20 + LIMITS.others - 1 })],
    besides: [used(readings => { readings[2].besides = 1; }), used(readings => { for (const r of readings) r.besides = 0; })],
    app: [five({ problems: ['duck never came'] }), five()],
    ended: [used(readings => { readings[4].app.pop(); }), five()],
    restarted: [log({ restarts: 1 }), log({ restarts: 0 })],
    who: [page({ always: FIVE.slice(1) }), page({ always: FIVE, ever: FIVE })],
    asleep: [page({ asleep: ['duck'] }), five()],
    paused: [page({ covered: true }), five()],
    mode: [log({ modes: ['lively', 'wild'] }), log({ modes: ['lively'] })],
    still: [page({ still: LIMITS.still + 1 }), page({ still: LIMITS.still })],
    short: [five({ to: at + 2 * MINUTE - LIMITS.short - 1 }), five({ to: at + 2 * MINUTE - LIMITS.short })],
    late: [inMemory(180 * SECOND, 180 * SECOND + LIMITS.late + 1), inMemory(180 * SECOND, 180 * SECOND + LIMITS.late)],
    hole: [five({ looks: withGap(3001) }), five({ looks: withGap(2000) })],
    skewed: [used(readings => { readings[3].took = LIMITS.skew + 1; }), used(readings => { for (const r of readings) r.took = LIMITS.skew; })],
    unseen: [five({ looks: some({ idle: null }) }), five({ looks: some({ thermal: null }) })],
    strange: [used(readings => { for (const r of readings.slice(1)) r.app.push({ key: '77 5', kind: 'page', seconds: 0, cycles: 9 * HZ }); }), used(readings => { for (const r of readings.slice(1)) r.app.push({ key: `77 ${readings[0].wall + 5}`, kind: 'page', seconds: 0, cycles: 9e3 }); })],
    against: [five({ rest: -LIMITS.against - 1 }), five({ rest: -LIMITS.against + 1 })],
    alone: [used(readings => { for (const r of readings) r.compositor = null; }), five()],
    unmeasured: [[touchedZ, five()], [touchedZ, five(), turnOf('Z', 3)]],
    broken: [[z(), later(LIMITS.broken + 1)], [z(), later(LIMITS.broken)]],
    silent: [page({ silence: LIMITS.silent + 1 }), page({ silence: LIMITS.silent })],
  };
  assert.deepEqual(Object.keys(cases), SPOILS.map(s => s.name), 'there is a case for each');
  // (The turn that counts is the one with companions.)
  const marked = turns => judged(Array.isArray(turns) ? turns : [z(), turns], about).find(r => r.turn.row === '5').marks.map(m => m.name);
  for (const [name, [over, below]] of Object.entries(cases)) {
    assert.deepEqual(marked(over), [name], `${name}, over the limit`);
    assert.deepEqual(marked(below), [], `${name}, below it`);
  }
  // Whoever watched too late or stopped too early saw nothing of the rest.
  for (const part of [l => l.slice(10), l => l.slice(0, -8)]) assert.deepEqual(marksOf([z(), five({ looks: part(looks()) })]), ['hole']);
  assert.deepEqual(marksOf([z(), five({ looks: looks((l, i) => (i >= 60 ? { ...l, wall: l.wall + 10 * MINUTE } : l)) })]), ['hole'], 'it slept, and the other clock with it');
  assert.deepEqual(marksOf([z(), five({ looks: looks((l, i) => (i >= 60 ? { ...l, wall: l.wall - 3001 } : l)) })]), ['hole'], 'somebody set its clock back');
  assert.deepEqual(marksOf([z(), five({ looks: looks((l, i) => ({ ...l, wall: l.wall - 20 * i })) })]), [], 'it goes a little slower than the other one');
  assert.deepEqual(marksOf([z(), used(readings => { readings[2].t += LIMITS.short + 1; })]), ['short'], 'one reading beside its time');
  assert.deepEqual(marksOf([z(), used(readings => { readings[2].t += LIMITS.short; })]), []);
  assert.deepEqual(marksOf([z(), used(readings => { readings[4].machine.all += 1.05 * 0.1 * 8 * 120; })]), ['alone'], 'the whole computer counted another time');
  assert.deepEqual(marksOf([z(), used(readings => { readings[4].machine.all += 0.95 * 0.1 * 8 * 120; })]), []);
  assert.deepEqual(marksOf([z(), five({ hz: 0.89 * HZ })]), ['slowed']);
  assert.deepEqual(marksOf([z(), five({ rates: [{ hz: HZ }, { hz: 0.85 * HZ }] })]), ['slowed'], 'from before it to after it');
  assert.deepEqual(marksOf([z(), five({ looks: some({ power: power({ charging: true }) }) })]), ['plug']);
  // Without the app the same is watched.
  const alone = looksFrom(beginOf(1) - 5000, beginOf(1) + 125000, (l, i) => (i === 50 ? { ...l, idle: 10 } : l));
  assert.deepEqual(marksOf([z({ looks: alone })]), ['touched']);
  // With everybody asleep it is the other way round.
  const slept = { rows: { ...ROWS, 5: { ...ROWS[5], asleep: true } } };
  assert.deepEqual(marksOf([z(), five()], slept), ['asleep']);
  assert.deepEqual(marksOf([z(), page({ awake: [], asleep: FIVE, still: 50 * SECOND })], slept), []);
});

// ---------- the table ----------
const all = (setup, blocks, calm = { waited: MINUTE, calm: true }) => tableOf(copy({ setup, calm, blocks }), FIRST);

const TABLE = `# What the app needs on this computer

- The app: built from commit 1111111111111111111111111111111111111111; SHA-256 of its program abababababababababababababababababababababababababababababababab.
- Windows 10.0.1 (x64), Made-up 8, 8 cores, 16 GB of memory.
- One screen: 1920 × 1080 at 125 %.
- The plug is in. The system shows animations.
- Lively, no snow, everybody awake and on the first screen. Each turn counted for 120 s from 50 s after the start on.
- The memory was read 6 times from then until 180 s after the start: the middle one counts, as a page clears up by itself now and then. "Memory at most" is the largest one.
- The app kept a log meanwhile of who is there and of its frames. An installed one does not, so its own numbers have that in them.
- Everything on the computer is what all processes used together, in the same cycles as the app. What Windows does for devices in between (interrupts) is in no process, and what a program did that came and went between two looks is missing. Task Manager counts in another way, which has changed from one Windows to the next, so its number can be higher or lower.

## Block A: Z · 5 · 20 · 20 · 5 · Z

Both readings of each row, in the order of time.

|  | Memory (private bytes) | Memory (private working set, as in Task Manager) | Processor, % of one core | Processor, % of the whole computer | The system's compositor, % of one core | Everything on the computer, % of one core | Frames a second | Memory at most |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Without the app | – | – | – | – | 5.0 % · 5.0 % | 25.4 % · 25.0 % | – | – |
| 5 companions | 200 MB · 204 MB | 150 MB · 150 MB | 15.0 % · 15.4 % | 1.9 % · 1.9 % | 5.0 % · 5.0 % | 40.0 % · 40.4 % | 20.0 · 20.0 | 200 MB · 204 MB |
| 20 companions | 302 MB · 300 MB | 240 MB · 240 MB | 53.0 % · 52.0 % | 6.6 % · 6.5 % | 9.0 % · 9.0 % | 82.0 % · 81.0 % | 30.0 · 30.0 | 302 MB · 300 MB |

By part: memory, and % of one core.

|  | the app itself | pages | graphics |
| --- | ---: | ---: | ---: |
| 5 companions, memory | 50 MB · 51 MB | 100 MB · 102 MB | 50 MB · 51 MB |
| 5 companions, processor | 2.0 % · 2.0 % | 10.0 % · 10.4 % | 3.0 % · 3.0 % |
| 20 companions, memory | 76 MB · 75 MB | 151 MB · 150 MB | 76 MB · 75 MB |
| 20 companions, processor | 4.0 % · 4.0 % | 41.0 % · 40.0 % | 8.0 % · 8.0 % |

Differences: only where one is larger than what the two readings of each row lie apart.

|  | Memory (private bytes) | Memory (private working set, as in Task Manager) | Processor, % of one core | Processor, % of the whole computer | The system's compositor, % of one core | Everything on the computer, % of one core | Frames a second | Memory at most |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 5 companions − without the app | – | – | – | – | too small to tell | +15.0 % | – | – |
| 20 companions − without the app | – | – | – | – | +4.0 % | +56.3 % | – | – |
| 20 companions − 5 companions | +99.0 MB | +90.0 MB | +37.3 % | +4.7 % | +4.0 % | +41.3 % | +10.0 | +99.0 MB |

What each reading rests on.

|  | Who was there | Mode | Awake, and drawn | The computer, watched | Memory read at the age of |
| --- | --- | --- | --- | --- | --- |
| Without the app, 1st | nobody | – | – | 121 looks, at most 1.0 s apart | – |
| Without the app, 2nd | nobody | – | – | 121 looks, at most 1.0 s apart | – |
| 5 companions, 1st | first screen: bit, panda, lull, duck, poseidon | lively | all awake, never paused in 131 lines; 2,400 frames, at most 0.3 s without one | 131 looks, at most 1.0 s apart | 180.4 s |
| 5 companions, 2nd | first screen: bit, panda, lull, duck, poseidon | lively | all awake, never paused in 131 lines; 2,400 frames, at most 0.3 s without one | 131 looks, at most 1.0 s apart | 180.4 s |
| 20 companions, 1st | first screen: bit, usb, loose-shadow, cat, panda, snail, ghost, spider, lull, gingerbread, clock, excel, duck, lisp-alien, nutcracker, mona-lisa, poseidon, cupid, midas, nessie | lively | all awake, never paused in 131 lines; 3,600 frames, at most 0.3 s without one | 131 looks, at most 1.0 s apart | 180.4 s |
| 20 companions, 2nd | first screen: bit, usb, loose-shadow, cat, panda, snail, ghost, spider, lull, gingerbread, clock, excel, duck, lisp-alien, nutcracker, mona-lisa, poseidon, cupid, midas, nessie | lively | all awake, never paused in 131 lines; 3,600 frames, at most 0.3 s without one | 131 looks, at most 1.0 s apart | 180.4 s |

In brackets: disturbed or not proven, and in no difference. "–": not there, or not read, with the reason. "Too small to tell": the two readings of a row lie further apart than the rows do. Whether a change to the app saves something takes 3 blocks that say so; there is one here.
`;
test('made-up turns in, the table out', () => {
  const turns = blockOf((row, place) => (place === 1 ? { rest: 20.4 } : place === 3 ? { page: 41, memory: 302 } : place === 5 ? { page: 10.4, memory: 204 } : {}));
  assert.equal(all(SETUP, { A: turns }), TABLE);
});

test('a steady drift is in no difference, and one that is too small is no number', () => {
  const rows = change => { const turns = judged(blockOf(change).turns, about), found = readingsOf(BLOCK, turns); return id => found.find(r => r.id === id).readings; };
  // From turn to turn everything takes 0.2 of a point more.
  const drift = rows((row, place) => ({ dwm: 5 + 0.2 * place, page: 10 + 0.2 * place, app: 2, gpu: 3, memory: 200 + place }));
  for (const id of ['compositor', 'processor', 'memory']) assert.deepEqual(compared(measure(id), drift('20'), drift('5')), { why: 'too small to tell' }, id);
  assert.deepEqual(compared(measure('compositor'), drift('5'), drift('Z')), { why: 'too small to tell' });
  // The same with a real difference: the drift isn't in it.
  const real = rows((row, place) => ({ dwm: (row === '20' ? 12 : 5) + 0.2 * place }));
  assert.ok(Math.abs(compared(measure('compositor'), real('20'), real('5')).by - 7) < 1e-9);
  // Two readings of a row 3 apart: 2 more can't be told, 4 more can. With Z it is what the computer does by itself.
  const apart = (more, wide) => rows((row, place) => ({ dwm: 10 + (row === '20' ? more : 0) + (place === wide ? 3 : 0) }));
  for (const [wide, a, b] of [[2, '20', '5'], [3, '20', '5'], [1, '20', 'Z'], [6, '20', 'Z']]) {
    const sign = wide === 3 || wide === 4 ? 1.5 : -1.5;
    assert.equal(compared(measure('compositor'), apart(2 - sign, wide)(a), apart(2 - sign, wide)(b)).why, 'too small to tell', `place ${wide}`);
    assert.ok(Math.abs(compared(measure('compositor'), apart(4 - sign, wide)(a), apart(4 - sign, wide)(b)).by - 4) < 1e-9, `place ${wide}`);
  }
  const text = all(SETUP, { A: blockOf((row, place) => ({ dwm: 5 + (place === 3 ? 3 : 0) })) });
  assert.match(text, /\| 20 companions − 5 companions \|.*\| too small to tell \|/);
  assert.doesNotMatch(text, /[+−]1\.5/);
});

test('a turn is measured against the turns without the app that nothing spoiled, before it or after it', () => {
  const spoiled = place => ({ looks: looksFrom(beginOf(place) - 5000, beginOf(place) + 125000, l => ({ ...l, idle: l.t - beginOf(place) - 60000 })) }), found = (...turns) => judged(turns, about).map(r => r.marks.map(m => m.name));
  // The first one was touched, and much more went on in it than usual.
  const wild = { ...spoiled(1), rest: 200 }, loud = { rest: 20 + LIMITS.others + 5 };
  assert.deepEqual(found(turnOf('Z', 1, wild), turnOf('5', 2, loud), turnOf('Z', 3)), [['touched'], ['others'], []]);
  assert.deepEqual(found(turnOf('Z', 1, { ...wild, rest: 0 }), turnOf('5', 2), turnOf('Z', 3)), [['touched'], [], []]);
  assert.deepEqual(found(turnOf('Z', 1), turnOf('5', 2, loud), turnOf('Z', 3, loud), turnOf('5', 4, loud), turnOf('Z', 5)), [[], ['others'], ['others'], ['others'], []], 'and the last good one before it');
  assert.deepEqual(found(turnOf('Z', 1, spoiled(1)), turnOf('5', 2), turnOf('Z', 3, spoiled(3))), [['touched'], ['unmeasured'], ['touched']]);
});

test('one process that is listed as two gives no number, wherever it stands', () => {
  const none = (change, ids) => { const t = turnOf('5', 2); change(t); const n = numbersOf(t); for (const id of ids) { assert.equal(n[id], null, id); assert.match(n.whys[id], /lists one process as two/); } return n; }, all = ['processor', 'compositor', 'memory', 'set'];
  none(t => { for (const r of t.readings) r.compositor = { ...r.app[0], kind: 'compositor' }; }, all);
  none(t => { t.readings[2].app.push({ ...t.readings[2].app[1], kind: 'other' }); }, all);
  none(t => { t.readings[2].app.push({ ...t.readings[2].app[1], key: '11 5' }); }, all);
  none(t => { t.memory.processes[1].kind = 'gpu'; }, all);
});

test('what was disturbed is in brackets, says why, and is in no difference', () => {
  const touched = place => { const from = beginOf(place); return { looks: looksFrom(from - 5000, from + 135000, l => ({ ...l, idle: l.t - from - 60000 })) }; };
  const turns = blockOf().turns, [one, again] = [1, 2].map(attempt => turnOf('5', 2, { ...PLAIN[5], ...touched(2), attempt }));
  const text = all(SETUP, { A: { turns: [turns[0], one, again, ...turns.slice(2)] } });
  assert.match(text, /\| 5 companions \| \(200 MB\) · 200 MB \| \(150 MB\) · 150 MB \|/);
  assert.match(text, /- 5 companions, 1st reading: disturbed: somebody touched the computer \(played 2 times\)\./);
  assert.match(text, /\| 20 companions − 5 companions \|( disturbed \|){7}/);
  assert.match(text, /\| 20 companions − without the app \| – \| – \| – \| – \| \+4\.0 % \|/, 'the others stay');
  // Played again, and then fine: it counts like any other, and that it was is told.
  const fine = all(SETUP, { A: { turns: [turns[0], one, { ...turns[1], attempt: 2 }, ...turns.slice(2)] } });
  assert.match(fine, /- 5 companions \(turn 2\) was played again: somebody touched the computer\./);
  assert.match(fine, /\| 20 companions − 5 companions \| \+100\.0 MB \|/);
  // One without the app that is spoiled takes the differences with it.
  const noZ = all(SETUP, { A: blockOf((row, place) => (place === 6 ? touched(6) : {})) });
  assert.match(noZ, /\| 5 companions − without the app \| – \| – \| – \| – \| disturbed \| disturbed \| – \|/);
  assert.match(noZ, /\| 20 companions − 5 companions \| \+100\.0 MB \|/);
});

test('what is missing is a dash with its reason, and a try is called one', () => {
  const turns = blockOf().turns;
  for (const r of turns[2].readings) r.compositor = null;
  const text = all({ ...SETUP, times: shortened(20), animations: false, power: { ac: true, saver: true } }, { A: { turns } }, { waited: 10 * MINUTE, calm: false });
  assert.match(text, /⚠️ \*\*This is a try with shortened turns \(20 s counted instead of 120 s\), not a measurement\.\*\*/);
  assert.match(text, /- – The system's compositor, % of one core: the system does not say what its compositor uses \(20 companions, 1st reading\)\./);
  assert.match(text, /not proven: whether other programs worked is not known/);
  assert.match(text, /shows no animations/);
  assert.match(text, /The computer was not calm before the first turn: it was begun after 10 min/);
  assert.match(all(SETUP, {}), /Block A \(Z · 5 · 20 · 20 · 5 · Z\) was not played to its end, so nothing of it is told\./);
  assert.doesNotMatch(all(SETUP, { A: blockOf() }), /NaN|undefined|null|Infinity/);
});

test('a turn that is not there is told, and its row is in no difference', () => {
  const { turns } = blockOf(), text = all(SETUP, { A: { turns: turns.filter(t => t.place !== 2) } });
  assert.match(text, /- 5 companions, 1st reading: not there, as this turn was not played\./);
  assert.match(text, /\| 20 companions − 5 companions \|( not read \|){7}/);
  assert.match(text, /\| 5 companions, 2nd \| first screen/);
  assert.doesNotMatch(text, /\| 5 companions, 1st \|/);
});

test('blocks of another build, other screens, another plug, other turns or another computer never stand in one table', () => {
  assert.deepEqual(differs(copy(SETUP), SETUP), []);
  for (const [change, what] of [[{ app: { ...SETUP.app, sha256: 'cd' } }, /build/], [{ screens: [...SCREENS, SECONDS] }, /screens/], [{ power: { ac: false, saver: false } }, /plug/], [{ times: shortened(20) }, /length/],
    [{ plan: 'second' }, /plan/], [{ cores: 4 }, /computer/]]) { const said = differs(copy(SETUP), { ...SETUP, ...change }); assert.equal(said.length, 1); assert.match(said[0], what); }
});

// ---------- check ----------
test('what `check` says, and when it is ready', () => {
  const setup = { ...SETUP, times: GLANCE }, glance = over => {
    const t = turnOf('5', 2, { every: GLANCE.counted / SECOND / 4 });
    Object.assign(t.memory, { from: GLANCE.memory, to: GLANCE.memory + 100 });
    return { ...t, ...over };
  }, says = (over, more) => aboutCheck({ setup, turn: glance(over), ...more }, FIRST);
  const good = says();
  assert.equal(good.lines.at(-1), 'ready');
  assert.ok(good.ready && good.lines.every(l => !l.startsWith('✗') && !l.includes('\n')));
  assert.ok(good.lines.some(l => l === '✓ Memory (private bytes): 200 MB'));
  const not = (said, what) => { assert.equal(said.ready, false); assert.match(said.lines.at(-1), what); };
  not(says({}, { setup: { ...setup, power: { ac: false, saver: false } } }), /^not ready, because the plug has to be in$/);
  not(says({}, { setup: { ...setup, power: { ac: true, saver: true } } }), /the energy saver has to be off/);
  not(says({ rates: [] }), /can't be read: Processor, % of one core/);
  not(says({ looks: glance().looks.map(l => ({ ...l, display: null })) }), /the system does not say whether the screen is on/);
  not(says({ log: { ...glance().log, modes: [] } }), /the app's log does not say the mode/);
  not(says({ problems: ['the app is gone (exit code 1)'] }), /the app: the app is gone \(exit code 1\)/);
  not(aboutCheck({ setup, why: 'The app could not be watched: made up' }, FIRST), /^not ready, because the app could not be watched: made up$/);
  const late = says({ to: glance().from + 5 * SECOND });
  assert.ok(late.ready && late.lines.some(l => /took long to start/.test(l)), 'that it took long is told, and is no reason');
  // Whoever has just typed the command touched the computer, and that is no reason either.
  assert.ok(says({ looks: glance().looks.map(l => ({ ...l, idle: 10 })) }).ready);
  assert.deepEqual(inTheWay(SETUP, FIRST), []);
});

// ---------- nothing private ----------
const SAYS = {
  'duck, panda never came': 'duck, panda never came', 'duck, jane-doe never came': 'duck never came', 'Jane never came': 'somebody never came', 'not everybody was drawn within 60 s': 'not everybody was drawn within 60 s',
  'quitting: it still ran 15 s after Quit': 'it still ran 15 s after Quit', 'quitting: it ended with signal SIGKILL': 'after Quit it ended with signal SIGKILL', 'quitting: its log has no "quit" line': 'its log has no "quit" line',
  'the app is gone (exit code 1); the app starts: the app is gone (exit code 1)': 'the app is gone (exit code 1)', 'the app is gone (Jane Doe ended it)': 'the app is gone', 'quitting: it was gone already (signal SIGDOE)': 'the app is gone',
  'the app is gone (spawn C:\\Users\\Jane Doe\\tools\\companions.exe EACCES)': 'the system did not start it (EACCES)', 'spawn /Users/jane doe/a UNKNOWN': 'the system did not start it (UNKNOWN)',
  'the app starts: after 90 s no overlay page reported that it started': 'no overlay page reported that it started', "The test's window helper is gone (exit code 3).": 'the helper that watches the computer is gone',
  "The test's own window: look failed: no answer within 20 s": 'the helper that watches the computer gave no answer within 20 s', "The test's own window: usage failed: Geheim.docx": 'the helper that watches the computer could not do what it was asked for',
  'Command failed: xcrun swiftc -O -o /Users/me/x': 'the helper that watches the computer could not be compiled here', 'for the same work the processor counted from 1,990 to 2,990 million cycles a second': 'for the same work the processor counted from 1,990 to 2,990 million cycles a second',
  "ENOENT: no such file, open '/Users/jane doe/a/b.json'": 'a file that is needed is not there', "ENOENT: no such file, open '/Users/jane doe/X.app/Contents/Info.plist'": 'There is no such app', 'ENOSPC: no space left on device, write': 'the drive is full',
  '/Users/jane doe/figures has files in it that this tool did not make. Name a new or an empty folder.': 'The folder that --out names has files in it that this tool did not make. Name a new or an empty folder',
  'see ~/Jane/notes, please': 'something else went wrong', 'Steuer.exe owns Geheim.docx\nat /home/jane': 'something else went wrong', 'duck never came\nGeheim.docx': 'something else went wrong',
};
test('of a problem only which one it was is told, in our own words', () => {
  for (const [text, says] of Object.entries(SAYS)) for (const problem of [text, new Error(text), says]) assert.equal(reasonOf(problem), says, text);
  for (const problem of [undefined, null, {}, 7, new Error('')]) assert.equal(reasonOf(problem), 'something else went wrong');
  assert.equal(reasonOf(new Told('ours')), 'ours');
});

test('nothing the app or the system says comes into the results or on the screen as it is', async () => {
  const change = e => ({ ...e, ...(e.companions && e.t > 60 * SECOND && { companions: [...e.companions, { id: 'Jane Doe', asleep: true }] }), ...(e.kind === 'attach' && { mode: 'Geheim: Steuer' }), ...(e.kind === 'session' && e.t === 5 && { event: 'Jane Doe', t: 100 * SECOND }) });
  const kept = evidenceIn([...logOf([['overlay-0', FIVE]], { change }), { t: 7, kind: 'failed', id: '/Users/jane' }], SPAN);
  assert.deepEqual([kept.pages[0].ever, kept.pages[0].asleep, kept.modes, kept.failed, kept.session], [[...FIVE, 'somebody else'], ['somebody else'], ['another'], ['somebody else'], ['another']]);
  const broken = computer({ starts: n => { if (n === 1) throw new Error("spawn 'C:\\Users\\Jane Doe\\Steuer.exe' Geheim.docx"); } }), { why } = await broken.glance(FIRST);
  assert.equal(why, 'The app could not be watched: something else went wrong');
  const held = computer({ quits: 'it ended with Geheim.docx of Jane Doe' }), { blocks } = await plays(held);
  for (const said of [JSON.stringify(blocks), all(SETUP, blocks), held.told.join('\n')]) assert.doesNotMatch(said, SECRET);
  assert.match(held.told[1], /disturbed: the app: after Quit it ended with an error\. It is played again/);
});

test('a start that is refused names no folder', t => {
  const said = spawnSync(process.execPath, [path.join(import.meta.dirname, 'live/figures.mjs'), '--app', path.join(import.meta.dirname, 'Jane Doe', 'companions'), '--plan', 'first', '--out', scratch(t), '--take-the-screen'], { encoding: 'utf8' });
  assert.equal(said.status, 2);
  assert.match(said.stderr, /There is no such app/);
  assert.doesNotMatch(said.stdout + said.stderr, /Jane|Doe/);
  const bundle = spawnSync(process.execPath, [path.join(import.meta.dirname, 'live/figures.mjs'), '--app', path.join(import.meta.dirname, 'Jane Doe', 'Companions.app'), '--plan', 'first', '--out', scratch(t), '--take-the-screen'], { encoding: 'utf8' });
  assert.match(bundle.stderr, /^There is no such app\n/);
  assert.doesNotMatch(bundle.stdout + bundle.stderr, /Jane|Doe/);
});

// ---------- playing it ----------
// A made-up computer with Windows: what runs on it uses so much of a core (share), counted whenever the clock goes on. `spoil(n, t)`: what a look sees
// differently at t ms after the nth turn began. Its names of programs, windows and folders are telling ones.
const SECRET = /Steuer|Jane|Doe|Geheim/;
// `starts(n)`: told the nth start before it happens; `takes`: how long the system needs for one, in ms; `quits`: how the app ends when it was asked to, if not as it should. `tellsTime`: as macOS, which needs no rate to be measured, so that nothing takes a second. `rest(t)`: how much of a core other programs use t ms after it was switched on, idle(t): how long ago the last input was.
function computer({ spoil = () => null, starts = () => {}, takes = 0, quits = null, tellsTime = false, arrives = 2 * SECOND, rest = () => 20, idle = t => t, shares = ids => ({ app: 2, page: 2 * ids, gpu: 3 }) } = {}) {
  let time = 5e6, app = null, guarding = null, turns = 0, pid = 100;
  const told = [], started = [], asks = [], list = new Map(), machine = { worked: 7e9, all: 2e6 }, perMs = 1e4;
  const add = (number, parent, Name, share, memory = 50) => list.set(number, { ProcessId: number, ParentProcessId: parent, SessionId: 1, Name, Started: WALL + Math.round(time), cycles: 0, share, memory });
  add(1, 0, 'dwm.exe', 5); add(2, 0, 'Steuererklärung Jane Doe.exe', 20); add(3, 0, '', 0);
  function goOn(ms) {
    const all = [...list.values()];
    list.get(2).share = rest(time - 5e6);
    for (const p of all) p.cycles += p.share / 100 * ms / SECOND * HZ;
    machine.all += 8 * ms / SECOND; machine.worked += all.reduce((sum, p) => sum + p.share, 0) / 100 * ms / SECOND * HZ;
    time += ms;
  }
  const clock = { now: () => time, async sleep(ms) { goOn(Math.max(0, ms)); } };
  const look = t => ({ t, wall: WALL + t, idle: idle(t), front: true, display: true, thermal: null, screens: copy(SCREENS), power: { ac: true, charging: false, percent: 80, saver: false }, title: 'Geheim.docx' });
  const windows = {
    pid: 3, async clock() { return time * perMs; }, async rate() { if (tellsTime) return null; goOn(SECOND); return { hz: HZ, registry: 2000 }; }, async look() { return { ...look(time), perMs, animations: true }; },
    async guard() { turns++; guarding = time; },
    async guarded() {
      const from = guarding, { title, ...first } = look(from), looks = [];
      guarding = null;
      // (Never on the second, as each look takes a moment itself.)
      for (let t = from; t <= time; t += SECOND + 7) { const { title, ...l } = look(t); looks.push({ ...l, ...spoil(turns, t - from, l) }); }
      return looks;
    },
    usage: () => ({ t: time, wall: WALL + Math.round(time), ...machine, processes: [...list.values()].map(p => ({ ...p, KernelModeTime: 0, UserModeTime: p.cycles / HZ * 1e7, Cycles: tellsTime ? null : p.cycles, PrivatePageCount: p.memory * MB, WorkingSetSize: 9 * MB, PrivateWorkingSet: 8 * MB, HandleCount: 5 })) }),
  };
  // (macOS says of all cores together for how long they did nothing.)
  const asked = (app, kinds) => { const all = windowsReading(app, 3, windows.usage(), kinds), { all: had, worked } = machine; return tellsTime ? { ...all, machine: { idle: had - worked / HZ, all: had } } : all; };
  function startApp({ env, settings }) {
    const ids = env.COMPANIONS_DEBUG_COMPANIONS.split(','), t0 = time, log = new Log(null), own = pid, share = shares(ids.length);
    started.push({ ids, settings });
    starts(started.length);
    goOn(takes);
    pid += 10;
    add(own, 3, 'companions.exe', share.app); add(own + 1, own, 'msedgewebview2.exe', share.page, 100 + ids.length); add(own + 2, own + 1, 'msedgewebview2.exe', share.gpu);
    let noted = 0;
    const say = (t, e) => log.entries.push({ t, qpc: (t0 + t) * perMs, ...e });
    say(1, { kind: 'settings', file: 'C:\\Users\\Jane Doe\\settings.json' });
    const lines = logOf([['overlay-0', ids]], { from: arrives });
    log.read = () => {
      const now = time - t0;
      for (; noted < lines.length && lines[noted].t <= now; noted++) { const { t, qpc, ...e } = lines[noted]; say(t, e); }
      if (now >= arrives && !log.last('everyone')) { say(now, { kind: 'started', overlay: 'overlay-0' }); say(now, { kind: 'everyone', overlay: 'overlay-0' }); say(now, { kind: 'world', overlay: 'overlay-0', world: { occluders: [{ title: 'Geheim.docx' }] } }); }
      return log.entries.length;
    };
    app = { log, exit: null, pid: own, kinds: () => new Map([['app', own], ['page', own + 1], ['gpu', own + 2]].map(([kind, n]) => [`${n} ${list.get(n).Started}`, kind])),
      reading: async how => { asks.push(how.screens); return asked(own, how.kinds); },
      command({ do: what }) { if (what === 'quit') { say(time - t0, { kind: 'quit' }); app.exit = quits && { code: 1, why: quits.slice('it ended with '.length) }; app.end(); } },
      async end() { app.exit ??= { code: 0, why: 'exit code 0' }; for (const n of [own, own + 1, own + 2]) list.delete(n); } };
    return app;
  }
  const player = playing({ startApp, windows, work: { x: 0, y: 0, width: 1920, height: 1040 }, screens: 2, rest: async () => asked(null, new Map()), clock, cores: 8, perMs, speed: () => 10, tell: text => told.push(text) });
  return { ...player, told, started, asks };
}
async function plays(c) {
  const noted = [], blocks = {};
  await c.play({ plan: FIRST, blocks, setup: SETUP, note: turn => noted.push(turn), save: (id, block) => { blocks[id] = copy(block); } });
  return { blocks, noted };
}
// As the command does, with its folder. `breaksAfter`: it is broken off after so many turns. Returns how many were played.
async function playsIn(folder, { breaksAfter = Infinity } = {}) {
  const results = resultsIn(folder, SETUP, FIRST);
  let played = 0;
  await playInto({ results: { ...results, note: turn => { results.note(turn); if (++played === breaksAfter) throw new Error('broken off'); } }, player: computer(), plan: FIRST, setup: SETUP });
  return played;
}

test('the whole plan on a made-up computer: what it uses comes out', async () => {
  const c = computer(), first = ROWS[5];
  assert.deepEqual(await c.prepare(first, TIMES), { waited: MINUTE, calm: true });
  const { blocks, noted } = await plays(c), text = all(SETUP, blocks);
  assert.deepEqual(noted.map(t => [t.row, t.attempt]), BLOCK.turns.map(row => [row, 1]));
  assert.deepEqual(judged(blocks.A.turns, about).flatMap(r => r.marks), []);
  assert.match(text, /\| 5 companions \| 205 MB · 205 MB \| 24 MB · 24 MB \| 15\.0 % · 15\.0 % \| 1\.9 % · 1\.9 % \| 5\.0 % · 5\.0 % \| 40\.0 % · 40\.0 % \| 20\.0 · 20\.0 \|/);
  assert.match(text, /\| 20 companions − 5 companions \| \+15\.0 MB \| too small to tell \| \+30\.0 % \| \+3\.8 % \| too small to tell \| \+30\.0 % \| too small to tell \|/);
  for (const t of noted) if (t.memory) assert.deepEqual([t.memory.from, t.to - t.from], [TIMES.memory, TIMES.counted], 'at the same age each time');
  for (const t of noted) if (t.memory) assert.deepEqual(t.memory.earlier.map(list => list.length), Array(TIMES.parts + 1).fill(t.memory.processes.length), 'and as often as the processor was read');
  assert.deepEqual([...new Set(c.asks)], [2], 'each time it is known how many screens have a page');
  assert.deepEqual(c.started.slice(1).map(s => s.ids), ['5', '20', '20', '5'].map(id => ROWS[id].screens[0]));
  // Nothing of what the computer has names for is kept or told.
  for (const said of [JSON.stringify(blocks), JSON.stringify(noted), text, c.told.join('\n')]) assert.doesNotMatch(said, SECRET);
});

test('the same where the system tells the time itself', async () => {
  const { blocks } = await plays(computer({ tellsTime: true }));
  assert.deepEqual(judged(blocks.A.turns, about).flatMap(r => r.marks), []);
  assert.match(all(SETUP, blocks), /\| 5 companions \| 205 MB · 205 MB \| 24 MB · 24 MB \| 15\.0 % · 15\.0 % \|/);
});

test('`check` looks at one short turn, played as any other', async () => {
  const { turn, why } = await computer().glance(FIRST), { lines, ready } = aboutCheck({ setup: SETUP, turn, why }, FIRST);
  assert.deepEqual([why, turn?.row, turn?.to - turn?.from], [undefined, '5', GLANCE.counted]);
  assert.deepEqual([ready, lines.at(-1), lines.filter(l => l.startsWith('✗'))], [true, 'ready', []]);
});

const inMiddle = t => Math.round(t / SECOND) === 91;   // (one look)
test('a turn that is spoiled is played again at once; twice, and it stays in brackets', async () => {
  const touch = (...which) => (n, t, l) => (which.includes(n) && inMiddle(t) ? { idle: 5 } : null);
  const once = computer({ spoil: touch(2) }), first = await plays(once);
  assert.deepEqual(first.noted.map(t => [t.place, t.attempt]), [[1, 1], [2, 1], [2, 2], [3, 1], [4, 1], [5, 1], [6, 1]]);
  assert.match(once.told[1], /^Turn 2 of 6, 5 companions: disturbed: somebody touched the computer\. It is played again\.$/);
  assert.match(all(SETUP, first.blocks), /\| 20 companions − 5 companions \| \+15\.0 MB \|/);
  const twice = await plays(computer({ spoil: touch(2, 3) }));
  assert.equal(twice.noted.length, 7, 'and not a third time');
  assert.match(all(SETUP, twice.blocks), /\| 5 companions \| \(205 MB\) · 205 MB \|/);
  assert.match(all(SETUP, twice.blocks), /\| 20 companions − 5 companions \| disturbed \|/);
});

test('a turn whose mark would stay is not played again', async () => {
  // Somebody touches the computer in the first two turns, both without the app; then there is nothing to measure the next ones by, until the last one.
  const { noted, blocks } = await plays(computer({ spoil: (n, t) => (n <= 2 && inMiddle(t) ? { idle: 5 } : null) }));
  assert.deepEqual(noted.map(t => [t.place, t.attempt]), [[1, 1], [1, 2], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]]);
  assert.deepEqual(judged(blocks.A.turns, about).map(r => r.marks.map(m => m.name)), [['touched'], ['touched'], [], [], [], [], []]);
});

test('turns are played again for 20 minutes and no longer', async () => {
  const c = computer({ spoil: (n, t) => (inMiddle(t) ? { idle: 5 } : null) }), setup = { ...SETUP, times: { ...TIMES, repeats: 7 * MINUTE } }, noted = [];
  await c.play({ plan: FIRST, blocks: {}, setup, note: t => noted.push([t.place, t.attempt]), save() {} });
  assert.deepEqual(noted, [[1, 1], [1, 2], [2, 1], [2, 2], [3, 1], [3, 2], [4, 1], [5, 1], [6, 1]]);
});

test('broken off after any turn, the same table comes out', async t => {
  const folder = scratch(t), at = name => path.join(folder, name), table = () => fs.readFileSync(at('table.md'), 'utf8'), turns = () => fs.readdirSync(at('turns')).sort();
  assert.equal(await playsIn(folder), 6);
  const whole = table(), files = turns();
  assert.match(whole, /\| 20 companions − 5 companions \| \+15\.0 MB \|/);
  assert.deepEqual(files, ['A-1-Z.json', 'A-2-5.json', 'A-3-20.json', 'A-4-20.json', 'A-5-5.json', 'A-6-Z.json']);
  assert.equal(await playsIn(folder), 0, 'what was played to its end is not played again');
  for (let n = 1; n <= 6; n++) {
    fs.rmSync(at('results.json')); fs.rmSync(at('table.md')); fs.rmSync(at('turns'), { recursive: true });
    await assert.rejects(playsIn(folder, { breaksAfter: n }), /broken off/);
    assert.deepEqual([fs.existsSync(at('table.md')), turns().length], [false, n], 'nothing is told of a block that was broken off');
    fs.writeFileSync(at('turns/A-2-5-again.json'), '{}');
    assert.equal(await playsIn(folder), 6, 'it begins anew');
    assert.equal(table(), whole);
    assert.deepEqual(turns(), files, 'and nothing of the one before is left');
  }
  // Every block is there, and the table is not, as when the drive was full just then.
  fs.writeFileSync(at('table.md'), whole.slice(0, 100));
  assert.equal(await playsIn(folder), 0);
  assert.equal(table(), whole);
  fs.rmSync(at('table.md'));
  assert.equal(await playsIn(folder), 0);
  assert.equal(table(), whole);
  // Half a file is none.
  const text = fs.readFileSync(at('results.json'), 'utf8');
  fs.writeFileSync(at('results.json'), text.slice(0, text.length / 2));
  assert.equal(resultsIn(folder, SETUP, FIRST).open.length, 1);
  assert.equal(await playsIn(folder), 6);
  assert.equal(table(), whole);
  assert.deepEqual(resultsIn(folder, { ...SETUP, app: { ...SETUP.app, sha256: 'cd' } }, FIRST).others, ['another build of the app']);
  assert.doesNotMatch(fs.readFileSync(at('results.json'), 'utf8'), SECRET);
});

test('it takes long until everybody is there: the age at which the memory is read stays, and the turn is marked', async () => {
  const { blocks } = await plays(computer({ arrives: 40 * SECOND })), [turn] = blocks.A.turns.filter(t => t.row === '5');
  assert.deepEqual([turn.memory.from, turn.to - turn.from], [TIMES.memory, 108 * SECOND]);
  assert.match(all(SETUP, blocks), /5 companions, 1st reading: disturbed: 108 s were counted instead of 120 s; the processor's work was counted from the age of 62 s on instead of 50 s \(played 2 times\)/);
});

test('how old the app is goes by when the system started it, not by when it was asked to', async () => {
  const of = async takes => { const { blocks } = await plays(computer({ takes })), [turn] = blocks.A.turns.filter(t => t.row === '5'); return { turn, text: all(SETUP, blocks) }; };
  const { turn, text } = await of(7 * SECOND);
  assert.deepEqual([turn.begun, turn.memory.from, turn.memory.to], [TIMES.from - 7 * SECOND, TIMES.memory - 7 * SECOND, TIMES.memory - 7 * SECOND]);
  assert.match(text, /5 companions, 1st reading: disturbed: the processor's work was counted from the age of 43 s on instead of 50 s/);
  const quick = await of(2 * SECOND);
  assert.equal(quick.turn.begun, TIMES.from - 2 * SECOND);
  assert.doesNotMatch(quick.text, /disturbed:/);
});

test('the first turn waits until the computer is calm, and not for ever', async () => {
  const until = { five: 5 * MINUTE, never: Infinity }, busy = end => computer({ rest: t => (t < end ? LIMITS.calm + 5 : LIMITS.calm - 5) });
  const { waited, calm } = await busy(until.five).prepare(ROWS[5], TIMES);
  assert.ok(calm && waited > 5 * MINUTE && waited < 6.5 * MINUTE, `${waited}`);
  assert.deepEqual(await busy(until.never).prepare(ROWS[5], TIMES), { waited: 10 * MINUTE, calm: false });
  assert.equal((await computer({ idle: () => 1000 }).prepare(ROWS[5], TIMES)).calm, false, 'somebody is still at it');
});

// ---------- a try out of the zip ----------
test('a try works when everything was read, whatever was marked', async () => {
  const blocks = copy({ A: { turns: blockOf().turns } }), results = { setup: { ...SETUP, times: shortened(20) }, calm: null, blocks }, table = tableOf(results, FIRST), says = (code, text) => ({ code, text });
  const good = { check: says(1, '· Made-up 8\n✗ The plug is out\nnot ready, because the plug has to be in\n'), plan: says(0, 'Turn 1 of 6, without the app: done.\nDone.'), again: says(0, 'Done.'), results, table, after: { table, results: copy(results) }, names: ['jane', 'DESKTOP-1'] };
  assert.deepEqual(wrongIn(good), []);
  const wrong = (change, what) => { const said = wrongIn({ ...good, ...change }); assert.equal(said.length, 1, said.join('\n')); assert.match(said[0], what); };
  assert.deepEqual(wrongIn({ ...good, check: says(0, '· Made-up 8\nready\n') }), []);
  wrong({ check: says(1, '· Made-up 8\nready\n') }, /check ended with 1/);
  wrong({ check: says(1, 'Stopped: made up (figures.mjs:1)') }, /check ended with 1/);
  wrong({ plan: says('ETIMEDOUT', '') }, /the plan ended with ETIMEDOUT/);
  wrong({ again: says(0, 'Turn 1 of 6, without the app: done.\nDone.') }, /did not find everything played/);
  wrong({ after: { table: `${table} `, results } }, /another table/);
  wrong({ after: { table, results: { ...results, calm: { waited: 0, calm: true } } } }, /changed the results/);
  wrong({ check: says(1, "· Made-up 8\n✗ Made up\nnot ready, because the plug has to be in; the app could not be watched: made up\n") }, /check says: the app could not be watched: made up/);
  wrong({ check: says(1, "· Made-up 8\n✗ Made up\nnot ready, because this can't be read: Frames a second; the plug has to be in\n") }, /check says: this can't be read: Frames a second$/);
  wrong({ plan: says(0, 'It is in the folder of Jane') }, /what the plan says has a name in it/);
  wrong({ results: { ...results, more: 'desktop-1' }, after: { table, results: { ...results, more: 'desktop-1' } } }, /the results has a name in it/);
  // `change` is made to what the folder holds, before and after the same command again.
  const has = change => { const other = copy(results); change(other.blocks.A.turns, other); return wrongIn({ ...good, results: other, after: { table, results: other } }); };
  const readings = has(turns => { turns[0].readings = []; turns[1].memory = { why: 'made up' }; });
  assert.equal(readings.length, 6, readings.join('\n'));
  assert.match(readings[0], /^turn 1 \(Z\) has no number for "The system's compositor, % of one core": nothing was counted/);
  assert.match(readings[2], /^turn 2 \(5\) lacks the memory of each process$/);
  assert.match(readings[3], /^turn 2 \(5\) has no number for "Memory \(private bytes\)": made up$/);
  // The plan's turns, each in its place; one that was played again comes right after it.
  const order = change => has(change).filter(what => what.startsWith('block A has other turns than the plan'));
  assert.deepEqual(order(turns => turns.splice(1)), ['block A has other turns than the plan: Z']);
  assert.equal(order(turns => turns.reverse()).length, 1);
  assert.equal(order((_, other) => { other.blocks = {}; }).length, 1);
  assert.deepEqual(has(turns => turns.splice(2, 0, { ...copy(turns[1]), attempt: 2 })), []);
  assert.equal(order(turns => turns.splice(4, 0, { ...copy(turns[1]), attempt: 2 })).length, 1);
  // What a number is made of is there itself, also where the number comes out without it.
  const lacks = (change, what) => assert.ok(has(turns => change(turns[1])).some(said => said === `turn 2 (5) lacks ${what}`), what);
  lacks(t => { t.log.pages[0].lines = 0; }, 'a line of its log about who was there');
  lacks(t => { t.log.pages[0].frames = 0; }, 'a frame');
  lacks(t => { t.log.modes = []; }, 'the mode');
  lacks(t => { t.log = null; }, 'a line of its log about who was there, a frame, the mode');
  lacks(t => { t.looks = []; }, 'a look at the computer');
  lacks(t => { t.readings[2].app[1].cycles = null; }, 'the work of each process');
  lacks(t => { t.readings[2].compositor = null; }, 'the work of the compositor');
  lacks(t => { t.readings[2].machine.cycles = null; }, 'what the whole computer did');
  lacks(t => { t.readings[2].wall = null; }, 'when it was read');
  assert.ok(wrongIn({ ...good, results: null, table: null, after: { table: null, results: null } }).length >= 2);
  // One turn without the app, and a check that says it can't see the app.
  const little = copy(results);
  little.blocks.A.turns.splice(1);
  assert.equal(wrongIn({ ...good, results: little, after: { table, results: little }, check: says(1, 'not ready, because the app could not be watched: made up') }).length, 2);
});
