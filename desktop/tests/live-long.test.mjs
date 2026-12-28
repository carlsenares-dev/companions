// The long run (live/long.mjs) without an app: whose processes are read and what they use, what counts as growth and
// what as chance, the day that a seed makes, and a whole run on a made-up desktop (live-desktop.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { median } from './live/answering.mjs';
import { allDesigns } from './live/cast.mjs';
import { dayOf, lineAt, liveDay, SNOWY, ROUND, seeded } from './live/day.mjs';
import { compare, cut, judge, LIMITS, pausedLoads, report, usedBetween } from './live/growth.mjs';
import { aboutRates, byRates, onMac, onWindows, rateAt, rateOf, readFootprints, readParts, readPs, readServices } from './live/processes.mjs';
import { desktop } from './live-desktop.mjs';

// ---------- the processes ----------
const XPC = '/System/Library/Frameworks/WebKit.framework/Versions/A/XPCServices';
const webKit = part => `${XPC}/com.apple.WebKit.${part}.xpc/Contents/MacOS/com.apple.WebKit.${part}`;
const PS = `    1  12345 312:04.11 /sbin/launchd
  700  21216   1:44.70 /tmp/apps/Companions.app/Contents/MacOS/companions
  701   5728   0:06.10 ${webKit('GPU')}
  702   3776   0:00.59 ${webKit('Networking')}
  703  15552 1-00:00:23.37 ${webKit('WebContent')}
  801   4704   9:45.81 ${webKit('WebContent')}
`;
const SERVICES = `pid/700 = {
	type = pid
	active count = 8
	services = {
		     701      - 	com.apple.WebKit.GPU.11111111-1111-4111-8111-111111111111
		     703      - 	com.apple.WebKit.WebContent.22222222-2222-4222-8222-222222222222
		       0   (pe) 	com.apple.appkit.xpc.ThemeWidgetControlViewService
		       0      - 	com.apple.WebKit.WebContent
		     702      - 	com.apple.WebKit.Networking.33333333-3333-4333-8333-333333333333
	}
	service stubs = {
		com.apple.SafariServices
	}
}
`;

test("macOS: the app's web views are those the system lists as its services, with their time and footprint", () => {
  const ps = readPs(PS), services = readServices(SERVICES);
  assert.deepEqual([...services], [[701, 'gpu'], [703, 'page'], [702, 'network']]);
  const footprints = readFootprints({ processes: [{ pid: 700, footprint: 1, auxiliary: { phys_footprint: 26002464 } }, { pid: 703, footprint: 126599960 }] });
  const found = onMac(700, { ps, services, footprints });
  assert.deepEqual(found.map(p => [p.pid, p.kind, p.seconds, p.memory]), [[700, 'app', 104.7, 26002464], [701, 'gpu', 6.1, null], [702, 'network', 0.59, null], [703, 'page', 86423.37, 126599960]]);
  assert.equal(found[0].resident, 21216 * 1024);
});
test("macOS: what a page's memory is used for, the largest first, without what is hardly anything", () => {
  const parts = readParts({ processes: [{ pid: 703, categories: { stack: { dirty: 32768, swapped: 0 }, 'JS JIT': { dirty: 4e6 }, 'WebKit malloc': { dirty: 90e6, swapped: 20e6, clean: 5e6 }, IOSurface: { dirty: 0, clean: 8e6 } } }, { pid: 704 }] });
  assert.deepEqual([...parts].map(([pid, of]) => [pid, Object.entries(of)]), [[703, [['WebKit malloc', 90e6], ['JS JIT', 4e6]]], [704, []]]);
});
test("macOS: where the system doesn't list them, those that weren't there before are the app's", () => {
  const nothing = readServices('pid/700 = {\n\tservices = {\n\t}\n}\n');
  assert.deepEqual(onMac(700, { ps: readPs(PS), services: nothing, before: new Set([801]) }).map(p => p.pid), [700, 701, 702, 703]);
});

const process_ = (ProcessId, ParentProcessId, Started, more = {}) => ({ ProcessId, ParentProcessId, Started, Name: 'msedgewebview2.exe', Type: '',
  KernelModeTime: 2e7, UserModeTime: 3e7, PrivatePageCount: 5e7, WorkingSetSize: 6e7, HandleCount: 300, ...more });
test("Windows: the app's are its descendants, and not those of an earlier process with the same number", () => {
  const list = [process_(4, 0, 0, { Name: 'System', Type: '' }), process_(10, 4, 1000, { Name: 'companions.exe' }), process_(12, 11, 1200, { Type: 'renderer' }), process_(11, 10, 1100),
    process_(13, 11, 1200, { Type: 'gpu-process' }), process_(14, 11, 1200, { Type: 'utility' }), process_(15, 11, 1150, { Type: 'crashpad-handler' }),
    // Started long before by a process whose number the browser has now.
    process_(20, 11, 500, { Name: 'explorer.exe' }), process_(21, 20, 600, { Name: 'notepad.exe' })];
  const found = onWindows(10, list);
  assert.deepEqual(found.map(p => [p.pid, p.kind]).sort(([a], [b]) => a - b), [[10, 'app'], [11, 'browser'], [12, 'page'], [13, 'gpu'], [14, 'utility'], [15, 'crash handler']]);
  assert.deepEqual((({ seconds, exact, cycles, memory, resident, handles }) => [seconds, exact, cycles, memory, resident, handles])(found[0]), [5, null, null, 5e7, 6e7, 300]);
  assert.deepEqual((({ exact, cycles }) => [exact, cycles])(onWindows(4, [process_(4, 0, 0, { Cycles: 7e9 })])[0]), [null, 7e9], 'what time that is, the rate says');
  assert.deepEqual(onWindows(99, list), [], 'it is gone');
});

test("the processor's rate is what the better half of the pieces of work agree on, and else it is not known", () => {
  const pieces = (...rates) => rates.map(million => [10, million * 1e4]);
  assert.deepEqual(rateOf(pieces(...Array(20).fill(2000))), { hz: 2e9 });
  // Whoever gets in between takes time and no cycles.
  assert.deepEqual(rateOf(pieces(...Array(9).fill(300), ...Array(11).fill(2000))), { hz: 2e9 });
  assert.match(rateOf(pieces(...Array(15).fill(300), ...Array(5).fill(2000))).why, /^for the same work the processor counted from 300 to 2,000 million cycles a second$/);
  for (const none of [[], pieces(2000), Array(20).fill([10, 0])]) assert.match(rateOf(none).why, /counted no cycles/);
});
test('cycles become time by the rate measured just before and after, and without one they stay unknown', () => {
  const rates = [{ at: 0, hz: 2e9 }, { at: 100, hz: 3e9 }, { at: 200, why: 'made up' }, { at: 300, why: 'made up' }];
  assert.deepEqual([50, 99, 150, 250].map(t => rateAt(rates, t)), [2.5e9, 2.5e9, 3e9, null]);
  const samples = [10, 90, 150, 250].map((at, i) => ({ at, processes: [{ key: 'a', cycles: [5e9, 1e10, 1.2e10, 2e10][i], exact: null }, { key: 'b', cycles: null, exact: null }, { key: 'c', exact: 7 }] }));
  byRates(samples, rates);
  assert.deepEqual(samples.map(s => s.processes.map(p => p.exact)), [[2, null, 7], [4, null, 7], [4, null, 7], [null, null, 7]]);
});
test("the report says the measured rate and the registry's, or that no share of a core is known", () => {
  assert.equal(aboutRates([]), null);
  assert.equal(aboutRates([{ hz: 2e9, registry: 2500 }]), 'The processor counted 2,000 million cycles a second, measured once; the registry says 2,500. The shares of a core are by what was measured.');
  assert.match(aboutRates([{ hz: 2e9, registry: 2500 }, { why: 'made up' }, { hz: 3e9 }]), /^The processor counted 2,000 to 3,000 million cycles a second, measured 2 times \(once it could not be told\); the registry says 2,500\./);
  assert.equal(aboutRates([{ why: 'made up', registry: null }]), '⚠️ How much of a core was used is not known, and nothing of it is compared: made up (the registry says nothing).');
});

// ---------- growth or chance ----------
// The quiet stretches of `minutes` with a page's memory as it is: it goes up by `saw` MB within some minutes and comes
// down at once when the page cleans up, some noise on every sample, and `perHour` MB on top. In bytes, one for each round.
function memories(seed, { minutes = 120, perHour = 0, saw = 15, noise = 3 } = {}) {
  const random = seeded(seed), normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const begins = random(), lasts = 3 + 5 * random();
  return Array.from({ length: minutes / 10 - 1 }, (_, i) => median([6, 7, 8, 9, 10].map(m => (i + 1) * 10 + m)
    .map(t => (300 + perHour * t / 60 + saw * ((t / lasts + begins) % 1) + noise * normal()) * 1e6)));
}
const memory = (values, minutes = 120) => compare(values, { hours: (minutes - 20) / 60, limit: LIMITS.memory });
const seeds = Array.from({ length: 200 }, (_, i) => i + 1);

test('memory that grows by 20 MB an hour is grown after two hours, noise and all, and noise alone is not', () => {
  const verdicts = how => seeds.map(seed => memory(memories(seed, how)).verdict), count = (list, verdict) => list.filter(v => v === verdict).length;
  assert.deepEqual(verdicts().filter(v => v !== 'level'), []);
  assert.ok(count(verdicts({ perHour: 20 }), 'grown') >= 198);
  // Noisier than any page measured: nearly always "can't be told" when it isn't level, hardly ever "grown".
  const loud = verdicts({ saw: 30, noise: 8 });
  assert.ok(count(loud, 'grown') <= 2, `${count(loud, 'grown')} of 200`);
  const { from, to, perHour, seen } = memory(memories(1, { perHour: 20 }));
  assert.ok(to > from && perHour > 12e6 && perHour < 28e6 && seen >= 15e6, JSON.stringify({ from, to, perHour, seen }));
});

test('growth that begins late, or comes in one step, is not smoothed away; one odd stretch is no growth', () => {
  const flat = [300, 303, 299, 301, 302, 298, 301, 300, 302, 299, 301], of = change => memory(flat.map((v, i) => (v + change(i)) * 1e6)).verdict;
  assert.equal(of(() => 0), 'level');
  assert.equal(of(i => Math.max(0, i - 5) * 8), 'grown', 'from the second hour on');
  assert.equal(of(i => (i >= 9 ? 60 : 0)), 'grown', 'a step before the end');
  assert.equal(of(i => (i === 0 || i === 10 ? 60 : 0)), 'level');
  assert.equal(of(i => (i === 10 ? 60 : 0)), 'level', 'only the last one: a longer run has to tell');
  assert.equal(of(i => -4 * i), 'level', 'it shrinks');
});

test('numbers that jump further than they grow can not be told, and too few are too few', () => {
  const jumping = [300, 380, 290, 370, 310, 390, 300, 380, 320, 400, 330];
  assert.equal(memory(jumping.map(v => v * 1e6)).verdict, 'unclear');
  assert.equal(memory([300e6, 340e6, 380e6]).verdict, 'too short');
  assert.deepEqual([memory([]).verdict, memory([]).from], ['too short', null]);
  assert.deepEqual([memory(Array(11).fill(null)).verdict, memory([null, ...Array(10).fill(3e8)]).verdict], ['unknown', 'level'], 'what is not known is left out');
  // The more hours, the more it may be: 5 MB an hour.
  assert.deepEqual([1, 3, 8].map(hours => LIMITS.memory(hours) / 1e6), [15, 15, 40]);
  assert.deepEqual([4, 40].map(from => LIMITS.cpu(2, from)), [3, 10]);
});

test("a process that ended doesn't take back what it had used", () => {
  const p = (key, exact) => ({ key, exact });
  assert.equal(usedBetween({ processes: [p('a', 10), p('b', 50)] }, { processes: [p('a', 13), p('c', 2)] }), 5);
});

test("the processor time is not known where that of one process isn't, and what the ticks say is never taken for it", () => {
  const p = (key, seconds, exact = null, kind = 'page') => ({ key, seconds, exact, kind }), used = (a, b, only) => usedBetween({ processes: a }, { processes: b }, only);
  assert.equal(used([p('a', 1, 5)], [p('a', 2, 11)]), 6);
  assert.equal(used([p('a', 1)], [p('a', 2, 11)]), null);
  assert.equal(used([p('a', 1, 5)], [p('a', 2)]), null);
  assert.equal(used([], [p('a', 2, 11)]), 11, 'started since');
  assert.equal(used([p('a', 1), p('b', 1, 1)], [p('a', 2), p('b', 5, 5, 'gpu')], x => x.kind === 'gpu'), 4, 'of those that are asked for');
});

test('the load of a pause is from its first sample to its last', () => {
  const s = (t, exact, paused) => ({ t, paused, processes: [{ key: 'a', kind: 'page', seconds: 0, exact }] });
  assert.deepEqual(pausedLoads([s(0, 0, false), s(10000, 5, true), s(15000, 5.1, true), s(20000, 5.5, true), s(60000, 20, false), s(90000, 30, true), s(120000, 50, false)]), [5], 'one with a single sample says nothing');
});

test('a later overlay adds to the memory breakdown, a settings page that stays does not', () => {
  const page = (key, seconds, mb) => ({ kind: 'page', key, seconds, exact: seconds, memory: mb * 1e6, parts: { 'WebKit malloc': mb * 1e6 } });
  const first = page('a', 10, 50), settings = page('b', 20, 500), another = page('d', 10, 100);
  const entries = [{ kind: 'overlay', overlay: 'overlay-0', t: 0 }, { kind: 'overlay', overlay: 'overlay-1', t: 90000 }];
  const samples = [{ t: 0, processes: [first] }, { t: 60000, processes: [first, settings] },
    // A second settings page opens in the same interval as the new overlay. Only the overlay keeps working.
    ...[120000, 240000, 300000].map((t, i) => ({ t, round: 2, quiet: true, processes: [first, settings, another, page('c', 5 + i, 30)],
      on: { bit: 'floor' }, frames: { ms: 1000, drawn: 10 } }))];
  const { rounds, findings } = judge({ samples, entries, stretches: [{ round: 2, from: 120000, to: 300000 }], regulars: ['bit'], system: 'macOS',
    expected: [], problems: [], text: { window: null, scrolled: [] }, rates: [] });
  assert.deepEqual(rounds[0].parts, { 'WebKit malloc': 80e6 });
  assert.deepEqual(findings, [], 'the later overlay was not missing at the start');
});

test('a part of a companion past the edge of the screen for a moment is told, much of it or for long is found', () => {
  // (As on GitHub's Mac: it stands on the floor and howls, its tail to the edge.)
  const body = (l, w = 63) => ({ l, r: l + w, t: 639, b: 699 });
  const line = (t, b) => ({ kind: 'where', overlay: 'overlay-0', t, width: 1024, height: 767, paused: false, companions: [{ id: 'blue-jackal', on: 'floor', owner: null, rest: 'stand', edge: { x1: 0, x2: 1024, y: 708 },
    x: 32.4, y: 708, body: b, outside: Math.max(0, -b.l, b.r - 1024), moving: false, to: null, idle: true, held: false, asleep: false, shown: true }] });
  const of = (b, seconds) => judge({ samples: [], stretches: [], expected: [], problems: [], text: { window: null, scrolled: [] }, rates: [], regulars: [], system: 'macOS',
    entries: [line(1009100, body(14.4, 45)), ...Array.from({ length: seconds + 1 }, (_, i) => line(1015710 + i * 1000, b)), line(1015910 + seconds * 1000, body(14.4, 45))] });
  const { findings, notes } = of(body(-6.6), 6);
  assert.deepEqual([findings, notes], [[], ['Beside the edge of the screen a part of a companion was past it for a moment: blue-jackal after 17 min (6.6 px, 10 % of it, for 6 s).']]);
  assert.match(of(body(-30), 6).findings[0].what, /^blue-jackal is up to 30 px off the screen for 6 s, resting on floor$/);
  assert.match(of(body(985), 6).findings[0].what, /^blue-jackal is up to 24 px off/, 'on the right');
  assert.match(of(body(-6.6), 40).findings[0].what, /^blue-jackal is up to 6.6 px off the screen for 40 s/);
});

// ---------- the day ----------
const WORK = { x: 0, y: 25, width: 1200, height: 755 }, DESIGNS = allDesigns();
const plan = (seed, rounds = 12) => dayOf({ seed, rounds, designs: DESIGNS, work: WORK });

test('a seed is a day, and another one another', () => {
  assert.deepEqual(plan(7), plan(7));
  assert.notDeepEqual(plan(7).rounds, plan(8).rounds);
  assert.notDeepEqual(plan(7).cast, plan(8).cast);
});

test('every round has the same things in it, in less than four minutes, and ends as it began', () => {
  for (const seed of seeds.slice(0, 40)) {
    const { cast, desk, rounds } = plan(seed), sorted = blocks => blocks.flatMap(b => b.steps.map(s => s.do)).sort();
    assert.equal(cast.regulars[0], 'bit');
    assert.equal(new Set([...cast.regulars, ...cast.visitors]).size, 8);
    assert.ok(cast.ways.every(w => cast.walkers.includes(w.id)));
    for (const blocks of rounds) {
      const steps = blocks.flatMap(b => b.steps), took = steps.reduce((all, s) => all + s.wait + (s.ms ?? 0), 0);
      assert.deepEqual(sorted(blocks), sorted(rounds[0]));
      assert.ok(took < 3.9 * 60000 && took > 2 * 60000, `${took} ms`);
      assert.deepEqual(steps.filter(s => s.do === 'cast').at(-1).ids, cast.regulars);
      // Nobody is sent anywhere, or asked for a Show me, who is switched off just then.
      let there = cast.regulars;
      for (const s of steps) { if (s.do === 'cast') there = s.ids; if (s.id) assert.ok(there.includes(s.id), JSON.stringify(s)); }
      // Every window is there when something is done with it, and none is left.
      const open = new Set();
      for (const s of steps.filter(x => x.window)) { if (s.do === 'open') open.add(s.window); else assert.ok(open.has(s.window)); if (s.do === 'close') open.delete(s.window); }
      assert.equal(open.size, 0);
      for (const { x, y, width, height } of [desk, ...steps.flatMap(s => [s.frame, s.to].filter(Boolean))]) {
        assert.ok(x >= WORK.x && y >= WORK.y && x + width <= WORK.x + WORK.width && y + height <= WORK.y + WORK.height && width > 100 && height > 60, JSON.stringify({ x, y, width, height }));
      }
    }
  }
});

test('a day of two hours has some hundreds of windows, and the same number in every round', () => {
  const opened = blocks => blocks.flatMap(b => b.steps).filter(s => s.do === 'open').length, { rounds } = plan(7);
  assert.ok(rounds.reduce((all, blocks) => all + opened(blocks), 0) >= 300);
  assert.equal(new Set(rounds.map(opened)).size, 1);
});

test('after each scroll other lines of the text are in view, some of them with room for somebody at their end', () => {
  const { text } = plan(7), from = nth => text.slice(lineAt(nth), lineAt(nth) + 16).map(line => line.length);
  assert.equal(text.length, 60);
  for (let nth = 1; nth <= 80; nth++) {
    const now = from(nth), before = from(nth - 1);
    assert.equal(now.length, 16);
    assert.ok(now.filter((n, i) => n === before[i]).length < 8, `scroll ${nth}`);
    assert.ok(now.filter((n, i) => i && i < 15 && n > now[i - 1] + 5 && n > now[i + 1] + 5).length >= 3, `scroll ${nth}`);
  }
});

// ---------- a whole run ----------
test('a day starts with what it is given: snow, or nothing of it', { timeout: 60000 }, async () => {
  for (const [given, weather] of [[{}, undefined], [{ settings: SNOWY }, 'snow']]) {
    const made = desktop({ system: 'macOS', hours: true }), started = [];
    await liveDay({ day: plan(3, 1), windows: made.windows, clock: made.clock, ...given, startApp: how => { started.push(how.settings); return made.startApp('day', how); } });
    assert.deepEqual(started.map(s => [s.weather, s.language]), [[weather, 'en']]);
  }
});

async function live(wrong = [], { system = 'macOS', rounds = 12 } = {}) {
  const made = desktop({ wrong: [].concat(wrong), system, hours: true }), day = plan(3, rounds);
  const ran = await liveDay({ day, windows: made.windows, clock: made.clock, startApp: how => made.startApp('day', how), computer: () => 40 });
  const judged = judge({ ...ran, regulars: day.cast.regulars, system });
  return { ...ran, ...judged, ran, day, what: judged.findings.map(f => f.what), verdicts: judged.compared.map(c => c.verdict),
    text: report({ title: 'A day', about: ['made up'], ...judged, broke: ran.broke }) };
}

test('two hours with a good app: nothing found, on both systems, and more than half of the time is quiet', { timeout: 120000 }, async () => {
  for (const system of ['macOS', 'Windows']) {
    const r = await live([], { system });
    assert.deepEqual([r.broke, r.what, r.notes, r.verdicts], [null, [], [], ['level', 'level', 'level']]);
    assert.equal(r.samples.length, 121 + 24, 'one a minute, and two more in each pause');
    assert.ok(r.samples.filter(s => s.paused).length >= 24);
    assert.equal(r.stretches.length, 12);
    assert.ok(r.stretches.reduce((all, s) => all + s.to - s.from, 0) > 0.55 * 120 * 60000);
    assert.deepEqual(r.rounds.map(x => x.why), ['the first round', ...Array(11).fill(null)]);
    // The settings windows of the last half hour are still there on a Mac, and aren't in the memory that is compared.
    assert.equal(r.rounds.at(-1).processes, system === 'macOS' ? 7 : 4);
    assert.ok(r.rounds.at(-1).memory < 310e6);
    assert.match(r.text, /^### A day: nothing found\n/);
    assert.equal(r.text.includes('Handles'), system === 'Windows');
    const tables = r.text.split('\n\n').filter(t => t.startsWith('|')).map(t => new Set(t.split('\n').filter(Boolean).map(l => l.split('|').length)));
    assert.deepEqual(tables.map(widths => widths.size), [1, 1, 1], 'three tables, each with as many cells in every row');
    assert.equal(/^- The processor counted 2,000 million cycles a second, measured 13 times; the registry says 2,500\. /m.test(r.text), system === 'Windows');
    // What each kind of process uses is all of it together, and in a pause nobody works.
    for (const { cpu, kinds } of r.rounds) assert.ok(cpu > 13 && cpu < 15 && Math.abs(kinds.reduce((all, k) => all + k.cpu, 0) - cpu) < 1e-9, `${cpu} %`);
    assert.match(r.text, /^- While everyone was paused: 0\.0 % of a core, at most 0\.0 %$/m);
    for (const { places } of r.rounds) assert.ok(places.length > 1 && Math.abs(places.reduce((all, [, share]) => all + share, 0) - 100) < 1e-9, JSON.stringify(places));
  }
});

test("without the processor's rate no share of a core is told, and none is taken for no growth", { timeout: 120000 }, async () => {
  const r = await live(["the processor's rate can not be told", 'it works more and more'], { system: 'Windows' });
  assert.deepEqual([r.what, r.verdicts], [[], ['level', 'unknown', 'level']]);
  assert.match(r.text, /^- ⚠️ How much of a core was used is not known, and nothing of it is compared: made up \(the registry says 2,500\)\.$/m);
  assert.match(r.text, /^\| Processor time at rest \| – \| – \| – \| ⚠️ not known \| – \|$/m);
  assert.match(r.text, /^- While everyone was paused: not known$/m);
  assert.doesNotMatch(r.text, /\d % of a core|NaN|null|undefined/);
});

test('what grows is found, with the numbers', { timeout: 120000 }, async () => {
  for (const wrong of ['memory grows', 'memory grows in the second hour']) {
    const r = await live(wrong);
    assert.equal(r.what.length, 1, wrong);
    assert.match(r.what[0], /^Memory: from 2\d\d MB in the first quiet stretches to 3\d\d MB in the last ones/);
    // And whose it is.
    const more = kind => (r.rounds.at(-1).kinds.find(k => k.kind === kind).memory - r.rounds[1].kinds.find(k => k.kind === kind).memory) / 1e6;
    assert.ok(more('page') > 25 && Math.abs(more('app')) < 1 && Math.abs(more('gpu')) < 5, `${more('page')} ${more('gpu')}`);
  }
  assert.match((await live('it works more and more')).what.join(), /^Processor time at rest: from 1\d\.\d % of a core .*; it drew 25.0 frames a second at first and 25.0 at the end$/);
  assert.match((await live('closed windows stay')).what.join(), /^Processes: from /);
  assert.match((await live('works on while paused')).text, /^- While everyone was paused: 14\.0 % of a core/m);
});

test('the report says what the memory of the overlay\'s page is used for, and what that page says it keeps, where somebody told', { timeout: 120000 }, async () => {
  const { ran, day, text } = await live([], { rounds: 6 }), hour = t => t / 3600000;
  assert.ok(!/What the page/.test(text), 'nobody told');
  // (A settings window's page has parts too, and is none of the overlay's: neither one that was closed, nor one that is there from the second sample to the end.)
  for (const { t, processes } of ran.samples.slice(1)) processes.push({ ...processes.find(p => p.key === 'page'), key: 'settings', memory: 300e6 + 40e6 * hour(t), seconds: 1, exact: 1 });
  for (const { t, processes } of ran.samples) for (const p of processes) if (p.kind === 'page') p.parts = p.key === 'page' ? { 'WebKit malloc': 50e6 + 40e6 * hour(t), 'JS JIT': 9e6, stack: 4e5 } : { 'WebKit malloc': 500e6 };
  const kept = Array.from({ length: 60 }, (_, i) => ({ t: 60000 * i, overlay: 'overlay-0', kind: 'kept', counts: { canvases: 1000 + i, 'canvas bytes': 2e6 }, canvases: { 'small.js': { canvases: 999 + i, bytes: 5e5 }, 'large.js': { canvases: 1, bytes: 15e5 } }, marker: 30000 * i }));
  const judged = judge({ ...ran, entries: [...ran.entries, ...kept], regulars: day.cast.regulars, system: 'macOS' }), said = report({ title: 'A day', about: [], ...judged, broke: null });
  const table = name => said.split('\n\n').find(part => part.startsWith(`| ${name}`)).split('\n').filter(Boolean).map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));
  const memory = table("What the page's memory is used for"), page = table('What the page keeps');
  assert.deepEqual([memory[0].slice(1), memory.length], [['WebKit malloc', 'JS JIT'], 2 + 6]);
  assert.ok(memory.slice(2).every(([, , jit]) => jit === '9.0 MB'));
  const [first, last] = [memory[2], memory.at(-1)].map(cells => parseFloat(cells[1]));
  assert.ok(first > 50 && first < 60 && last > 85 && last < 90, `from ${first} to ${last} MB`);
  assert.deepEqual([page[0].slice(1), page[2].slice(1), page.length], [['canvases', 'canvas bytes', 'oldest marker not cleaned up'], ['1,010', '2.0 MB', '5.0 min'], 2 + 6]);
  assert.match(said, /^Most of the page's canvases, min \d+–60, by the file that made them: large\.js 1 \(1\.5 MB\), small\.js 1058 \(0\.5 MB\)\.$/m);
});

test('the text is scrolled every ten seconds, in the quiet parts too, and the report says how many of its lines were places', { timeout: 120000 }, async () => {
  const good = await live(), { scrolled } = good.ran.text;
  assert.ok(scrolled.length > 650, `${scrolled.length} times`);
  for (const { from, to } of good.stretches) {
    const own = [from, ...scrolled.filter(t => t > from && t < to), to];
    assert.ok(own.slice(1).every((t, i) => t - own[i] <= 11000), `from ${from}`);
  }
  assert.match(good.text, new RegExp(`^- The text in the window that is there all day was scrolled ${scrolled.length} times, and the app named \\d{4} different lines of it as places\\.$`, 'm'));
  // Something that is kept for each of them.
  const r = await live('each line leaves something behind');
  assert.ok(r.what.length === 1 && r.what[0].startsWith('Memory: '), r.what.join(' | '));
});

test('where the app sees no line of the text, or always the same ones, that is not tested, and the title says so', { timeout: 120000 }, async () => {
  const blind = await live(['names no lines', 'each line leaves something behind']);
  assert.deepEqual([blind.what, blind.verdicts], [[], ['level', 'level', 'level']]);
  assert.match(blind.text, /^### A day: nothing found, one thing not tested\n/);
  assert.match(blind.text, /^- ⚠️ Not tested: .* was scrolled \d+ times, and the app named none of its lines as a place: macOS does not let it look into windows \(accessibility\)\.$/m);
  const windows = await live('names no lines', { system: 'Windows', rounds: 2 });
  assert.match(windows.text, /and the app named none of its lines as a place\.$/m);
  const same = await live('its lines keep their names', { rounds: 2 });
  assert.match(same.text, /^- ⚠️ Not tested: .* and the app named only \d+ different lines of it as places\.$/m);
  assert.match((await live("the test's text does not scroll", { rounds: 1 })).broke, /the text in the test's own window does not scroll/);
});

test('each thing that goes wrong after an hour is found, and nothing else', { timeout: 120000 }, async () => {
  const only = async (wrong, ...expected) => {
    const r = await live(wrong);
    assert.equal(r.broke, null);
    assert.equal(r.what.length, expected.length, `${wrong}: ${r.what.join(' | ')}`);
    expected.forEach((e, i) => assert.match(r.what[i], e));
    return r;
  };
  await only('an error after an hour', /^an error: Error: oops$/);
  await only('one is lost', /^\w[\w-]* is gone for \d+ min$/);
  await only('one gets stuck', /^bit does not move from its spot \(.+\) for \d+ min$/);
  await only('its page crashes', /^the page of overlay-0 started again$/, /^the overlay's page process ended$/);
  const gone = await only('it is gone', /^the app is gone \(signal SIGSEGV\)$/);
  assert.equal(gone.stretches.length, 5);
  // (Then nobody can see any more who is switched on or off, and nothing of it is compared.)
  const silent = await live('it falls silent');
  assert.match(silent.what[0], /^the page of overlay-0 said nothing for 60 min$/);
  assert.ok(silent.what.slice(1).every(w => w.startsWith('settings: ')), silent.what.join(' | '));
  assert.deepEqual(silent.rounds.slice(6).map(r => r.why), Array(6).fill('an overlay said nothing'));
});

test('a switch that does nothing any more: said each time, and the day goes on', { timeout: 120000 }, async () => {
  const r = await live('a switch does nothing');
  assert.equal(r.broke, null);
  assert.equal(r.stretches.length, 12);
  assert.ok(r.what.length === 6 && r.what.every(w => /^settings: \S+ is switched (off: after 20 s it is still there|on: after 30 s it is not there)$/.test(w)), r.what.join(' | '));
  const lost = await live('one does not come back');
  assert.ok(lost.what.some(w => /is switched on: after 30 s it is not there/.test(w)), lost.what.join(' | '));
  assert.ok(lost.notes.some(n => /not compared: not the same companions/.test(n)));
});

test('a short run says that it is too short to compare, and that is no finding', async () => {
  const r = await live([], { rounds: 3 });
  assert.deepEqual([r.what, r.verdicts], [[], ['too short', 'too short', 'too short']]);
  assert.match(r.text, /the run is too short for that/);
});

test('a system that does not say what the app uses ends the run at once', async () => {
  const made = desktop({ hours: true }), day = plan(1, 2);
  const startApp = how => { const app = made.startApp('day', how), { processes } = app; return Object.assign(app, { processes: () => processes().map(p => ({ ...p, memory: null })) }); };
  const r = await liveDay({ day, windows: made.windows, clock: made.clock, startApp });
  assert.match(r.broke, /does not say how much memory/);
  const text = report({ title: 'A day', about: [], ...judge({ ...r, regulars: day.cast.regulars, system: 'macOS' }), broke: r.broke });
  assert.match(text, /^### A day: not run to the end\n\n\*\*Not run to the end:/);
});

test('the kept log shows why a stretch was not compared, however short the pause was', async () => {
  const r = await live('it is paused for a moment', { rounds: 4 }), odd = r.rounds.filter(x => x.why === 'the overlay was paused');
  assert.deepEqual([r.what, odd.map(x => x.round)], [[], [3]]);
  const kept = cut(r.entries, r.findings, { shown: r.rounds.flatMap(x => x.shown) }).filter(e => e.kind === 'where' && e.t >= odd[0].from && e.t <= odd[0].to);
  const at = kept.findIndex(e => e.paused), after = kept.findLastIndex(e => e.paused) + 1;
  assert.ok(at > 0 && after - at >= 1 && !kept[at - 1].paused && !kept[after].paused, `${kept.map(e => e.paused)}`);
  assert.ok(kept[after].t - kept[at - 1].t <= 7000, 'with the lines on both sides of it, so one sees how long it was');
  assert.ok(!cut(r.entries, r.findings).some(e => e.kind === 'where' && e.paused && e.t >= odd[0].from), 'which the line a minute does not show');
  // The same for one that was silent, and for one that had others on it.
  for (const [wrong, why] of [['it falls silent', 'an overlay said nothing'], ['one is lost', 'not the same companions']]) {
    const x = await live(wrong, { rounds: 8 }), first = x.rounds.find(y => y.why === why);
    assert.ok(first && first.shown.length >= 1, wrong);
    assert.ok(first.shown.every(t => cut(x.entries, [], { shown: first.shown }).some(e => e.kind === 'where' && e.t === t)));
  }
});

test('of the log little is kept: every line that says something, where everyone is once a minute, and all of it around a finding', async () => {
  const r = await live('an error after an hour', { rounds: 7 }), kept = cut(r.entries, r.findings);
  assert.ok(kept.length < r.entries.length / 5);
  assert.equal(kept.filter(e => e.kind === 'error').length, 1);
  const near = e => Math.abs(e.t - r.findings[0].t) <= 20000;
  assert.deepEqual(kept.filter(near), r.entries.filter(near));
  assert.ok(kept.filter(e => e.kind === 'where' && !near(e)).length <= 71);
});
