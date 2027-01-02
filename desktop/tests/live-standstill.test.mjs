// The measurement of whether the companions stand still while the settings window opens: what macOS' tools write and what is read of it
// (live/stacks.mjs), what is opened and reckoned, on a made-up app and clock (live/standing.mjs), and the script in the pages
// (live/standstill-page.js) in a headless Chrome.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { servePages, startApp as startPages } from './fake-app.mjs';
import { Log } from './live/log.mjs';
import { between, doing, readSample, readSpindump, shape, sharesOf, short, tree, waitsIn } from './live/stacks.mjs';
import { gapsOf, planOf, reckon, stackFiles, standing, standingReport, WAYS, WHO, withScript } from './live/standing.mjs';

const LIVE = path.join(import.meta.dirname, 'live'), DESKTOP = path.join(import.meta.dirname, '..');

// ---------- what macOS' tools write ----------
const SAMPLE = `Analysis of sampling made-up (pid 10) every 10 milliseconds
Process:         made-up [10]
Path:            /made/up/path

Call graph:
    100 Thread_1   DispatchQueue_1: com.apple.main-thread  (serial)
    + 100 start  (in dyld) + 10  [0x100]
    +   60 CFRunLoopRunSpecific  (in CoreFoundation) + 10  [0x101]
    +   ! 60 __CFRunLoopServiceMachPort  (in CoreFoundation) + 10  [0x102]
    +   !   60 mach_msg2_trap  (in libsystem_kernel.dylib) + 10  [0x103]
    +   30 WebKit::Asks::forAnswer(int, std::optional<std::pair<int, int>>)  (in WebKit) + 10,20  [0x104,0x105]
    +   : 30 WTF::BinarySemaphore::waitUntil(WTF::Time)  (in JavaScriptCore) + 10  [0x106]
    +   :   30 _pthread_cond_wait  (in libsystem_pthread.dylib) + 10  [0x107]
    +   :     30 __psynch_cvwait  (in libsystem_kernel.dylib) + 10  [0x108]
    +   10 companions_lib::panel::build::h0123456789abcdef  (in made-up) + 10  [0x109]
    100 Thread_2: a helper
    + 100 ???  (in made-up)  load address 0x100 + 0x10  [0x110]

Total number in stack (recursive counted multiple, when >=5):
        5       never read  (in dyld) + 0  [0x111]

Binary Images:
       0x100 - 0x200 made-up (1.0) <MADE-UP> /made/up/path
`;
test('the call graph of sample is read into threads, without paths, addresses and parameters', () => {
  const [main, other, ...rest] = readSample(SAMPLE, 'the app');
  assert.deepEqual([main.who, main.name, main.looks, other.name, rest.length], ['the app', 'main', 100, 'a helper', 0]);
  assert.deepEqual(main.stacks.map(one => [one.count, one.frames.at(-1), doing(one)]), [[60, 'mach_msg2_trap', 'at rest'], [30, '__psynch_cvwait', 'waits'], [10, 'companions_lib::panel::build', 'works']]);
  const { works, waits, places, ...others } = sharesOf(main);
  assert.deepEqual([works, waits, others['at rest'], places], [0.1, 0.3, 0.6, [{ name: 'WebKit::Asks::forAnswer', share: 0.3, waitsFor: null }]]);
  assert.deepEqual(tree(main), [' 60 mach_msg2_trap', ' 30 WebKit::Asks::forAnswer', '    WTF::BinarySemaphore::waitUntil', '    __psynch_cvwait', ' 10 companions_lib::panel::build']);
  assert.deepEqual(tree(other), ['100 ??? in made-up']);
  assert.doesNotMatch(JSON.stringify([main, other]), /0x|\/made/);
  assert.deepEqual(readSample('nothing of the kind', 'the app'), []);
});

const SPINDUMP = `Date/Time:        2030-01-02 10:00:00.000 +0100
End time:         2030-01-02 10:00:01.000 +0100
OS Version:       made up
Steps:            10 (100ms sampling interval)

Heaviest stack for the main thread of the target process:
  10  never + 10 (read) [0x100]

Process:          Made-up Page [20]
Path:             /made/up/path
Num samples:      10 (1-10)

  Thread 0x1    DispatchQueue "com.apple.main-thread"(1)    10 samples (1-10)    priority 40 (base 40)
  <thread QoS user interactive, IO tier 0>
  10  start + 10 (dyld + 10) [0x100] 1-10
    3   WebCore::Page::draws(WTF::Vector<int, 0ul>&) + 10 (WebCore + 10) [0x101] (running) 1-3
    5   WebKit::Asks::forAnswer() + 10 (WebKit + 10) [0x102] 4-8
      5   mach_msg2_trap + 10 (libsystem_kernel.dylib + 10) [0x103] 4-8
       *5   ??? (kernel.made-up + 10) [0x200] (blocked by turnstile waiting for com.apple.WebKit.GPU [30] thread 0x5 after 2 hops) 4-8
    2   WebCore::Page::draws(WTF::Vector<int, 0ul>&) + 10 (WebCore + 10) [0x101] (runnable) 9-10

  Thread 0x2    Thread name "a helper"    10 samples (1-10)    priority 20 (base 20)
  10  _pthread_wqthread + 10 (libsystem_pthread.dylib + 10) [0x104] 1-10
    10  __workq_kernreturn + 10 (libsystem_kernel.dylib + 10) [0x105] 1-10
     *10  ??? (kernel.made-up + 10) [0x201] 1-10

  Binary Images:
                 0x100 -                ???  made-up (1)  <MADE-UP>  /made/up/path


Process:          somebody else [40]

  Thread 0x3    10 samples (1-10)    priority 20 (base 20)
  10  start + 10 (dyld + 10) [0x100] 1-10
`;
const whose = ({ pid }) => (pid === 20 ? WHO.page : null);
test('a timeline of spindump says when a thread ran, had to wait for a processor, and for whom it waited', () => {
  const read = readSpindump(SPINDUMP, whose), at = Date.parse('2030-01-02T10:00:00.000+01:00');
  assert.deepEqual([read.from, read.to, read.looks, read.threads.length], [at, at + 1000, 10, 2], 'nobody else is in it');
  const [main, helper] = read.threads, all = sharesOf(main);
  assert.deepEqual([main.name, helper.name, main.stacks.length], ['main', 'a helper', 10]);
  assert.deepEqual(main.stacks.map(doing), [...Array(3).fill('works'), ...Array(5).fill('waits'), 'held back', 'held back']);
  assert.deepEqual(all.places.map(({ name, waitsFor }) => [name, waitsFor]), [['WebKit::Asks::forAnswer', 'the graphics process']]);
  assert.equal(sharesOf(helper)['at rest'], 1);
  // From 300 to 800 ms it only waited.
  const [part] = between(read, at + 310, at + 790);
  assert.deepEqual([part.looks, sharesOf(part).waits], [5 + 1, 5 / 6]);
  assert.deepEqual(tree(part).slice(0, 2), [' 83 WebKit::Asks::forAnswer', '    mach_msg2_trap']);
  assert.doesNotMatch(JSON.stringify(read), /0x|\/made|\[30\]|kernel/);
  assert.equal(readSpindump('spindump: made-up trouble', whose), null);
  const others = [['waiting for WindowServer [50]', 'the window server'], ['waiting for made-up [60] thread 0x6', 'another program'], ['waiting for this process', 'itself'], ['mach_msg receive on port name "made.up"', null]];
  for (const [how, who] of others) assert.equal(readSpindump(SPINDUMP.replace('waiting for com.apple.WebKit.GPU [30] thread 0x5 after 2 hops', how), whose).threads[0].stacks[4].waitsFor, who, how);
});

test('a text that cannot be read is told by how its lines look', () => {
  const looks = shape(SPINDUMP.replaceAll(' 1-10', ' from 1 to 10'));
  assert.match(looks, /^Date\/Time: +0-0-0 0:0:0\.0 \+0 \u23ce End time: /);
  assert.match(looks, /\u23ce {3}x 0x +x "x"\(0\) +0 x /, 'a thread');
  assert.doesNotMatch(looks, /[mM]ade|dyld|WebKit/);
  assert.equal(shape(''), 'nothing');
});

test('names are short, and who waits is the one that wanted something', () => {
  assert.equal(short('std::__1::unique_ptr<A::B<int>, C<D> > A::make<E>(F const&, G)'), 'std::__1::unique_ptr<\u2026> A::make<\u2026>');
  assert.equal(short('-[NSWindow(Made) up:with:]'), '-[NSWindow(Made) up:with:]');
  assert.equal(short('<alloc::boxed::Box<F> as core::ops::FnOnce>::call_once::h0123456789abcdef'), '<alloc::boxed::Box<F> as core::ops::FnOnce>::call_once');
  assert.equal(short('x'.repeat(200)).length, 110);
  assert.equal(waitsIn({ frames: ['A::asks', 'WTF::Semaphore::wait', '_pthread_cond_wait', '__psynch_cvwait'] }), 'A::asks');
});

// ---------- the reckoning ----------
test('gaps are told by when they were, and which one went along with what', () => {
  const frames = [0, 50, 100, 400, 450, 500, 1200, 1250, 1400];
  assert.deepEqual(gapsOf(frames, { from: 200, to: 2000, reach: 1450 }), [{ from: -100, to: 200, ms: 300 }, { from: 300, to: 1000, ms: 700 }, { from: 1050, to: 1200, ms: 150 }]);
  assert.deepEqual(gapsOf([0, 50], { from: 20, to: 400, reach: 400 }), [{ from: 30, to: 380, ms: 350 }], 'one that is not over');
  assert.deepEqual(gapsOf([0, 50, 300], { from: 60, to: 100, reach: 300, least: 300 }), []);
  const gaps = [{ from: -100, to: 200, ms: 300 }, { from: 300, to: 1000, ms: 700 }, { from: 1050, to: 1200, ms: 150 }], marks = { begins: 250, menu: 310, drawn: 1100 };
  const { making, after, next, since } = reckon({ window: 150, gaps, marks });
  assert.deepEqual([making.ms, after.ms, next.ms, since], [300, 700, 150, 'menu']);
  assert.deepEqual([reckon({ window: null, gaps, marks: {} }).making, reckon({ window: null, gaps, marks: {} }).since, reckon({ window: 150, gaps: [], marks }).after], [null, null, null]);
});

test('each way is opened in turns, and as it is at least ten times with sample', () => {
  const plan = planOf(), all = plan.flatMap(({ start, openings }) => openings.map(([way, how]) => ({ start, way, how })));
  assert.ok(all.every(one => WAYS[one.way]));
  assert.ok(all.filter(one => one.way === 'as it is' && one.how === 'sample').length >= 10);
  for (const way of Object.keys(WAYS).filter(way => way !== 'nothing')) assert.ok(all.filter(one => one.way === way && one.how === 'bare').length >= 4, way);
  const first = plan[0].openings.slice(1, 15).map(([way]) => way);
  assert.deepEqual(first.slice(7), [...first.slice(0, 7)].reverse());
});

// ---------- the run ----------
// Runs it with an app that stands still as `stands(way, part)` says: [[from, to], ...] in ms since it was asked for the window.
const FRAME = 50, TELLS = 2000, PAGE = 700, SYSTEM = 5e9;   // (ms, ms, how much later the overlay's clock began, and the system's in ns)
async function run(stands, { plan, wrong = {}, tools = () => ({}) } = {}) {
  let time = 1000000, file = '';
  const clock = { now: () => time, sleep: async ms => { time += ms; } }, told = { openings: [], memory: [], left: 0 }, starts = [], asked = [], others = [];
  function start(how) {
    const began = time, here = () => time - began, log = new Log(null), still = [], due = [], app = { log, pid: 10, exit: null, async end() { app.exit ??= { code: null, why: 'ended' }; } };
    let noted = 0, hidden = null, isOpen = false, pageBegan = 0;
    const say = (kind, more = {}, after = 0) => due.push({ kind, t: here() + after, ...more });
    const ofPage = (after, what) => due.push({ kind: 'mark', what, overlay: 'settings', t: here() + after + 2, at: here() + after - pageBegan, now: here() + after - pageBegan });
    const stand = (way, part) => { for (const [from, to] of stands(way, part)) { still.push([here() + from, here() + to]); due.push({ kind: 'stuck', overlay: 'overlay-0', t: here() + to + 1, from: here() + from - PAGE, to: here() + to - PAGE, now: here() + to - PAGE }); } };
    log.read = () => {
      for (; noted + TELLS <= here(); noted += TELLS) {
        const at = [];
        for (let t = noted + FRAME; t <= noted + TELLS; t += FRAME) if (!still.some(([a, b]) => t > a && t < b)) at.push(t - PAGE);
        due.push({ kind: 'timing', overlay: 'overlay-0', t: noted + TELLS + 1, now: noted + TELLS - PAGE, at });
      }
      due.sort((a, b) => a.t - b.t);
      while (due.length && due[0].t <= here()) { const e = due.shift(); log.entries.push({ ...e, qpc: (began + e.t) * 1e6 + SYSTEM }); }
      return log.entries.length;
    };
    starts.push({ how, app });
    say('attach', { overlay: 'overlay-0', companions: 2 });
    say('started', {}, 500);
    say('everyone', {}, 900);
    app.stands = stand;
    app.processes = () => [{ kind: 'app', pid: 10, seconds: 1, memory: 20e6 }, { kind: 'page', pid: 19, seconds: 0, memory: 10e6 }, { kind: 'page', pid: 20, seconds: 9, memory: 70e6 }, { kind: 'gpu', pid: 30, seconds: 5, memory: 20e6 }, ...(isOpen ? [{ kind: 'page', pid: 40, seconds: 1, memory: 80e6 }] : [])];
    app.command = what => {
      say('command', { error: wrong.refuses ?? null, line: '' });
      if (what.do === 'openSettings' && !isOpen) {
        const [page, more] = file.split(' '), way = Object.keys(WAYS).find(one => WAYS[one].page === page && Boolean(WAYS[one].hidden) === (more === 'hidden'));
        asked.push(way); isOpen = true; hidden = more === 'hidden' ? way : null; pageBegan = here() + 300;
        if (!wrong.noWindow) say('panel', { window: 'win:1' }, 200);
        stand(way, 'made');
        if (!wrong.silent) for (const [after, mark] of [[300, 'begins'], [900, 'menu']]) ofPage(after, mark);
        if (!hidden) ofPage(1000, 'drawn');
      } else if (what.do === 'openSettings') { stand(hidden, 'shown'); ofPage(100, 'seen'); }
      if (what.do === 'closeSettings') { isOpen = false; say('panel', { closed: true }, 2000); }
      if (what.do === 'quit') { say('quit'); app.exit = { code: 0, why: 'exit code 0' }; }
    };
    return app;
  }
  const helper = { async clock() { return time * 1e6 + SYSTEM; }, async open() { others.push('open'); return { id: others.length }; }, async close() { others.push('close'); }, async watch() {}, async watched() { return { late: [[0, 5], [20, 40]] }; } };
  const given = { plan: plan ?? [{ start: 'as it is', openings: [['as it is', 'bare'], ['made ahead', 'bare'], ['another program', 'bare'], ['as it is', 'bare']] }], start, asks: text => { file = text; }, windows: helper, more: helper, places: {}, clock, told,
    tools: { sample: async ids => ({ ends: async () => ({ ms: 7000, threads: readSample(SAMPLE, WHO.app), ids }) }), ...tools(clock) } };
  let error = null;
  try { await standing({ ...given, ...wrong.given }); } catch (e) { error = e.message; }
  return { told, error, starts, asked, others, now: () => time };
}
const near = (value, wanted) => assert.ok(Math.abs(value - wanted) <= FRAME, `${value}, not about ${wanted}`);

test('a gap while the window is made and one after it are told apart, with where the page was', async () => {
  const { told, error, starts, asked, others } = await run((way, part) => (way === 'made ahead' ? { made: [[50, 250]], shown: [[100, 700]] }[part] : [[50, 250], [1000, 1500]]));
  assert.equal(error, null);
  assert.ok(starts[0].app.exit);
  assert.deepEqual(asked, ['as it is', 'made ahead', 'as it is']);
  assert.deepEqual(others, ['open', 'open', 'close'], 'the one that is watched stays');
  assert.deepEqual(told.openings.map(one => [one.way, one.what, one.first]), [['as it is', 'it opens', true], ['made ahead', 'it is made', false], ['made ahead', 'it is shown', false], ['another program', 'it opens', false], ['as it is', 'it opens', false]]);
  const own = told.openings[4], { making, after, next, since } = reckon(own);
  near(own.window, 200); near(making.ms, 200); near(after.from, 1000); near(after.ms, 500);
  assert.deepEqual([next, since, own.beside], [null, 'drawn', { turn: 20, drawn: 40 }]);
  near(own.stuck.at(-1).from, 1000); near(own.marks.menu, 900);
  const [made, shown, other] = told.openings.slice(1).map(one => ({ ...one, ...reckon(one) }));
  near(made.making.ms, 200);
  assert.deepEqual([made.after, shown.window, shown.making, other.making, other.after, Object.keys(shown.marks)], [null, null, null, null, null, ['seen']]);
  near(shown.after.ms, 600);
  assert.deepEqual(told.memory.map(one => [one.what, one.bytes, one.pages]), [['before', 120e6, 2], ['with the window open', 200e6, 3], ['with the window made and not shown', 200e6, 3], ['with the window made ahead, once it is shown', 200e6, 3], ['with the window open', 200e6, 3]]);
  const text = standingReport({ title: 'Made up', about: ['a note'], broke: null, ...told });
  assert.match(text, /\| as it is \| as it is: it opens \| bare \| 1 \| 20\d ms \| \d+ ms \(\d+ to \d+\) \| \d+ ms \(\d+ to \d+\) \| \d+ ms to \d+ ms \| drawn 1 \|/);
  assert.match(text, /\| made ahead: it is shown \| bare \| 1 \| \u2013 \| \u2013 \|/);
  assert.match(text, /\| as it is \| with the window made and not shown \| 200 MB \| 3 \|/);
});

test('what macOS saw is told for those processes and for the gaps', async () => {
  let ids = null;
  // (It looks for eight seconds: for the first 2.4 of them the thread works, and then it waits for four.)
  const tools = clock => ({ spindump: async its => { const from = clock.now(); ids = its; return { ends: async () => ({ ...readSpindump(SPINDUMP, whose), from, to: from + 8000 }) }; } });
  const { told, error } = await run(way => (way === 'as it is' ? [[2000, 3000]] : []), { plan: [{ start: 'as it is', openings: [['as it is', 'sample'], ['nothing', 'sample'], ['as it is', 'spindump']] }], tools });
  assert.equal(error, null);
  assert.deepEqual(ids, { app: 10, page: 20, graphics: 30 }, 'the page that worked is the overlay\u2019s');
  const [own, calm, lines] = told.openings;
  assert.deepEqual([own.beside, calm.gaps, own.did.all.threads.map(one => one.name)], [null, [], ['main', 'a helper']]);
  assert.ok(lines.did.rest && !lines.did.making && lines.did.after.ms >= 1000);
  near(lines.did.looked.from, -700);
  const text = standingReport({ title: 'Made up', about: [], broke: null, ...told }), files = stackFiles(told.openings);
  assert.match(text, /\| as it is: it opens \| the app \| 1 \| 700 ms \| 2100 ms \| 2100 ms in WebKit::Asks::forAnswer \|/);
  assert.match(text, /\*\*3\. as it is, it opens: the longest after that, 20\d\d to 30\d\d ms\*\* .*\n {2}- the overlay's page, the main thread: works 0 %, has nothing to do 0 %, waits 100 % \(100 % in WebKit::Asks::forAnswer, for the graphics process\)\n/);
  assert.match(text, /before it was asked for, -700 to 0 ms\*\* .*\n {2}- the overlay's page, the main thread: works 100 %/);
  assert.deepEqual(Object.keys(files), ['stacks-01-as-it-is-it-opens-sample.txt', 'stacks-02-nothing-nothing-opens-sample.txt', 'stacks-03-as-it-is-it-opens-spindump.txt']);
  assert.match(files['stacks-01-as-it-is-it-opens-sample.txt'], /--- the app, main, looked at 100 times: works 10 %, .*waits 30 % \(30 % in WebKit::Asks::forAnswer\)\n/);
});

test('what cannot be read is said, and the rest goes on; an opening that fails ends it', async () => {
  const plan = [{ start: 'as it is', openings: [['as it is', 'sample'], ['as it is', 'bare']] }];
  const none = await run(() => [], { plan, tools: () => ({ sample: async () => ({ ends: async () => ({ why: 'made-up trouble' }) }) }) });
  assert.deepEqual([none.error, none.told.openings.length], [null, 2]);
  assert.match(standingReport({ title: '', about: [], broke: null, ...none.told }), /- sample: made-up trouble/);
  assert.match((await run(() => [], { wrong: { silent: true } })).error, /standstill-page\.js is not in it/);
  assert.match((await run(() => [], { wrong: { noWindow: true } })).error, /no window was made/);
  assert.match((await run(() => [], { wrong: { refuses: 'made-up trouble' } })).error, /made-up trouble/);
  const short = await run(() => [], { plan: [...plan.map(one => ({ ...one, openings: [['as it is', 'bare'], ['as it is', 'bare'], ['as it is', 'bare']] })), { start: 'in the background', openings: [['as it is', 'bare']] }], wrong: { given: (() => { let asked = 0; return { timeUp: () => ++asked > 2 }; })() } });
  assert.deepEqual([short.error, short.told.openings.length, short.told.left, short.starts.length], [null, 1, 3, 1]);
  assert.match(standingReport({ title: '', about: [], broke: 'made up', ...short.told }), /3 openings were not done[\s\S]*Not run to the end: made up/);
});

// ---------- where it runs, and what it puts into the app ----------
test('it runs only on a Mac that GitHub lends out', () => {
  const { RUNNER_ENVIRONMENT, ...env } = process.env, tried = spawnSync(process.execPath, [path.join(LIVE, 'standstill.mjs')], { encoding: 'utf8', env: { ...env, CI: 'true' } });
  assert.deepEqual([tried.status, /only on a Mac that GitHub lends out/.test(tried.stderr)], [2, true]);
});

test('no page of the app has the script, and it comes before a page\u2019s own', () => {
  for (const name of ['settings.html', 'overlay.html']) {
    const html = fs.readFileSync(path.join(DESKTOP, 'app', name), 'utf8');
    assert.doesNotMatch(html, /standstill/);
    // (Scripts that are modules wait until the whole page was read.)
    const scripts = [...withScript(html).matchAll(/<script([^>]*) src="([^"]+)"/g)];
    assert.deepEqual(scripts.filter(([, how]) => !how.includes('module')).map(([, , src]) => src), ['standstill-page.js']);
  }
  assert.throws(() => withScript('<p>'), /no <\/body>/);
});

test('in the page: how far it is, when it was stuck, and what is held back until the menu is there', { timeout: 300000 }, async t => {
  const own = name => fs.readFileSync(path.join(DESKTOP, 'app', name), 'utf8'), put = name => fs.readFileSync(path.join(LIVE, name), 'utf8');
  const server = await servePages({ instead: { 'app/settings.html': withScript(own('settings.html')), 'app/overlay.html': withScript(own('overlay.html')), 'app/standstill-page.js': put('standstill-page.js'), 'app/standstill-empty.html': put('standstill-empty.html') } });
  const browser = await launchBrowser();
  t.after(async () => { await browser.close(); server.close(); });
  const IS = { later: '.list', parts: '.page h1', pictures: '.list canvas' }, seen = what => `getComputedStyle(document.querySelector('#panel ${what}')).visibility`;
  for (const way of [null, ...Object.keys(IS)]) {
    const app = await startPages({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } });
    const settings = await app.openSettings({ page: `settings.html${way ? `?${way}` : ''}` }), marks = () => app.logged.filter(e => e.overlay === 'settings' && e.kind === 'mark').map(e => e.what);
    const comes = async what => { for (const end = Date.now() + 30000; !marks().includes(what); await sleep(10)) if (Date.now() > end) throw new Error(`${way}: no ${what}, only ${marks()}`); };
    await comes('menu');
    if (way) {
      assert.equal(await settings.evaluate(seen(IS[way])), 'hidden', way);
      if (way === 'parts') assert.equal(await settings.evaluate(seen('.list')), 'visible');
      if (way === 'pictures') assert.deepEqual([await settings.evaluate(seen('.page h1')), await settings.evaluate("document.querySelector('#panel iframe').src")], ['visible', '']);
      await comes('drawn again');
      assert.equal(await settings.evaluate(seen(IS[way])), 'visible', way);
      await settings.until("/scene\\.html/.test(document.querySelector('#panel iframe').src)", 'the big picture is loaded');
    }
    await comes('drawn');
    assert.deepEqual(['begins', 'frame', 'menu', 'drawn'].map(what => marks().filter(one => one === what).length), [1, 1, 1, 1]);
    assert.equal(marks().includes('shown'), Boolean(way));
    await settings.evaluate('for (const end = performance.now() + 300; performance.now() < end;); 0');
    for (const end = Date.now() + 5000; !app.logged.some(e => e.overlay === 'settings' && e.kind === 'stuck' && e.to - e.from >= 300); await sleep(10)) assert.ok(Date.now() < end, 'it was stuck');
    assert.ok(app.logged.every(e => e.overlay === 'settings' || e.kind !== 'mark'), 'the overlay only says when it was stuck');
    assert.deepEqual(app.errors, []);
    await app.close();
  }
});
