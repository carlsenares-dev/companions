// The run with snow in turns (live/many.mjs --steps weather) without an app: whole runs on a made-up desktop
// (live-desktop.mjs), and what each thing that can be wrong with the snow is called.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextSnow } from '../../engine/weather/showers.js';
import { allDesigns, mix } from './live/cast.mjs';
import { liveSnow, RUNS, TURNS } from './live/snow.mjs';
import { judge, LIMITS, report } from './live/snowcost.mjs';
import { lentOut } from './live/unattended.mjs';
import { desktop } from './live-desktop.mjs';

const about = (value, expected, by, what) => assert.ok(Math.abs(value - expected) <= by, `${what}: ${value}, not about ${expected}`);
const MINUTE = 60000, NOON = Date.UTC(2026, 11, 22, 12), OFTEN = 'rarely';
// A time from `t` on after which no shower comes by itself for two hours, and one with a shower eight minutes later.
const dryFrom = t => { while (nextSnow(t, t + 120 * MINUTE, OFTEN, 0) < t + 120 * MINUTE) t += MINUTE; return t; };
const DRY = dryFrom(NOON), SOON = nextSnow(NOON, NOON + 9999 * MINUTE, OFTEN, 0) - 8 * MINUTE;

const EVERYBODY = ['bit', 'robot', 'byte', 'qubit', 'corner', 'slime', 'extra'];
async function run({ wrong = [], system = 'macOS', begins = DRY, lent = false } = {}) {
  const made = desktop({ wrong: [].concat(wrong), system, begins }), said = [], pictures = [];
  const picture = () => { pictures.push({ at: made.clock.now() - begins, flakes: made.flakes() }); return 'made-up.png'; };
  const ran = await liveSnow({ ids: EVERYBODY, lent, picture, windows: made.windows, work: made.screen.work, clock: made.clock, computer: () => 25, compositor: made.compositor, tell: text => said.push(text),
    startApp: ({ step, ...how }) => made.startApp(step, how) });
  const judged = judge({ ...ran, system });
  return { ran, judged, said, pictures, switched: made.switched, took: made.clock.now() - begins, text: report({ title: 'Made up', about: ['a made-up computer'], ...judged, broke: ran.broke, system }) };
}
const whats = ({ judged }) => judged.findings.map(f => `${f.run}: ${f.what}`);

test('a good app: nothing found, every turn is what it should be, and all numbers are there, on both systems', { timeout: 120000 }, async () => {
  for (const system of ['macOS', 'Windows']) {
    const ran = await run({ system }), { judged, text, took } = ran;
    assert.equal(ran.ran.broke, null);
    assert.deepEqual([whats(ran), judged.notes, judged.unmeasured, ran.switched], [[], [], [], []]);
    assert.equal(judged.facts.length, 2, judged.facts.join('\n'));
    assert.equal(judged.facts[0], `${system} shows animations here, so the page makes all the flakes.`);
    assert.match(judged.facts[1], new RegExp(`^The test touched the mouse before each turn\\. For ${system} the last input was up to \\d+\\.\\d min ago right before that, and up to 0\\.1 s right after it: the touch counts\\.$`));
    assert.ok(took > 60 * MINUTE && took < 80 * MINUTE, `${took / MINUTE} min`);
    assert.deepEqual(judged.runs.map(r => [r.run, r.count, r.turns.map(t => t.kind)]), Object.keys(RUNS).map(name => [name, 5, TURNS]));
    const [awake, resting] = judged.runs.map(r => r.turns);
    for (const turns of [awake, resting]) for (const { kind, weather: w, used, compositor } of turns) {
      assert.ok(w.looks > 80, `${w.looks} looks`); assert.equal(w.other, 0);
      assert.deepEqual([w.flakes, w.heaps], { off: [0, 0], falling: [100, 3], lying: [0, 3] }[kind]);
      about(w.each, kind === 'falling' ? 2 : 0, 0.05, 'pictures of a heap a second');
      about(compositor.cpu, kind === 'falling' ? 6.5 : 5.5, 0.05, 'the compositor');
      about(used.cpu, (turns === awake ? 14 : 6) + (kind === 'falling' ? 2 : 0), 0.3, `the app, ${kind}`);
    }
    // Awake, somebody moves all the time and no frame comes for the snow. At rest all 15 a second do.
    assert.deepEqual(awake.map(t => t.weather.frames), TURNS.map(() => 0));
    assert.deepEqual(awake.map(t => t.weather.asked.drift > 5000), TURNS.map(kind => kind === 'falling'));
    for (const { kind, weather, pace } of resting) {
      about(weather.frames / weather.seconds, kind === 'falling' ? 15 : 0, 0.2, kind);
      about(pace.reached, kind === 'falling' ? 15 : 3, 0.2, kind); about(pace.wanted, pace.reached, 0.2, kind);
      assert.equal(weather.asleep, 5);
    }
    assert.match(text, /^### Made up: nothing found$/m);
    assert.match(text, /^\| \*\*Awake\*\* \| No weather \| It falls \| It lies \| No weather \| It falls \| It lies \| No weather \|$/m);
    assert.match(text, /^\| Processor time, % of a core \| 14\.0 % \| 16\.\d % \(\+2\.\d\d, \+2\.\d\d\) \| 14\.0 % \([+−]0\.\d\d, [+−]0\.\d\d\) \| 14\.0 % \|/m);
    assert.match(text, /^\| Share of the time at each pace \(60 · 30 · 15 · 5 · 3 frames a second on mains\) \| – · – · – · – · 100 % \| – · – · 100 % · – · – \|/m);
    assert.match(text, /^\| Frames a second that came because of the weather \| 0\.0 \| 1[45]\.\d \| 0\.0 \| 0\.0 \| 1[45]\.\d \| 0\.0 \| 0\.0 \|$/m);
    assert.doesNotMatch(text, /NaN|undefined|null/);
    for (const line of text.split('\n').filter(l => l.startsWith('| '))) assert.equal(line.split(' | ').length, 8, line);
  }
});

test('the five are those of the measurement with many', () => {
  const ids = allDesigns().map(d => d.id);
  assert.equal(new Set(mix(ids, 5)).size, 5);
});

test('what the weather must not do is found by counting, in both runs', { timeout: 120000 }, async () => {
  for (const [wrong, what, times] of [
    ['snow is drawn too often', /^each heap was drawn 9\.0 times a second, not at most 4 times$/, 4],
    ['lying snow is drawn again', /^\d\d pictures of the snow were drawn, though nothing changed$/, 4],
    ['snow wants the fast pace', /^the weather asked for 60 frames a second \d+ times$/, 4],
    ['snow stays when it is switched off', /^it was switched off, but there was still weather, (\d+) of the \1 times the log says so$/, 4],
    ['no snow stays', /^the snow should lie, but there was none, (\d+) of the \1 times the log says so$/, 4],
    ['it never snows', /^it was switched on, but no flake was in the air, .* \(the app has none (after 10 minutes without input, on battery saver,|on battery saver) and when its page works over 12 ms for a frame; here it worked 2\.3 ms\)$/, 4],
  ]) {
    const ran = await run({ wrong }), found = ran.judged.findings.filter(f => what.test(f.what));
    assert.equal(ran.ran.broke, null, wrong);
    assert.equal(found.length, times, `${wrong}: ${whats(ran).join('\n')}`);
    assert.deepEqual([...new Set(found.map(f => f.run))], ['awake', 'resting']);
    assert.match(ran.text, /^### Made up: \d+ findings$/m);
    assert.match(ran.text, /^- ❌ Awake, after \d+ min: /m);
    assert.doesNotMatch(ran.text, /NaN|undefined|null/);
  }
});

test('one frame that lying snow asks for is found where nothing else asks for frames', { timeout: 120000 }, async () => {
  const ran = await run({ wrong: 'lying snow keeps the frames up' });
  assert.equal(whats(ran).length, 2, whats(ran).join('\n'));
  for (const what of whats(ran)) assert.match(what, /^resting: \d frames? came because of the weather in 1[678]0 s, though the snow only lay there$/);
});

test('a weather that ends with an error, or that its switch does not begin, is found', { timeout: 120000 }, async () => {
  const ended = await run({ wrong: 'the weather ends' });
  assert.ok(whats(ended).includes('awake: an error: The weather ended: oops'), whats(ended).join('\n'));
  const still = await run({ wrong: 'its switch does nothing' });
  assert.equal(whats(still).filter(w => /but no flake was in the air/.test(w)).length, 4, whats(still).join('\n'));
  assert.equal(whats(still).filter(w => /the snow should lie, but there was none/.test(w)).length, 4);
});

test('what costs too much is a finding when it does both times, with what it took', { timeout: 120000 }, async () => {
  for (const [wrong, runs, what] of [
    ['snow costs too much', ['awake'], /^the app's share of a core: 14\.0 % without weather and 24\.\d % while it falls, then 14\.0 % without weather and 24\.\d % while it falls: over a quarter more$/],
    ['lying snow costs something', ['awake', 'resting'], /^the app's share of a core: .* % while it lies: more than turns without weather differ from each other$/],
    ['snow costs the compositor too much', ['awake'], /^the compositor's share of a core: 5\.5 % without weather and 10\.5 % while it falls, .*: over a quarter more$/],
    ['snow leaves memory behind', ['awake', 'resting'], /^the app's memory: \d+ MB without weather after the first snowfall, \d+ MB after the second: over 10 MB stayed behind$/],
  ]) {
    const ran = await run({ wrong });
    assert.deepEqual(ran.judged.findings.map(f => f.run), runs, `${wrong}: ${whats(ran).join('\n')}`);
    for (const f of ran.judged.findings) assert.match(f.what, what);
  }
  const memory = await run({ wrong: 'snow takes memory' });
  assert.deepEqual(whats(memory).map(w => w.replace(/\d+ MB/g, 'n MB')), ['awake', 'resting'].flatMap(name => ['falls', 'lies'].map(does =>
    `${name}: the app's memory: n MB without weather and n MB while it ${does}, then n MB without weather and n MB while it ${does}: over n MB more`)));
});

test('what is so only once is told, and is no finding', async () => {
  const ran = await run({ wrong: 'snow costs too much' }), [{ entries, turns, ...step }] = ran.ran.steps;
  // The second time it falls it takes what it takes without weather.
  const [, , , calm, falls] = turns, less = JSON.parse(JSON.stringify(falls));
  less.samples = calm.samples.map((s, i) => ({ ...s, compositor: less.samples[i].compositor }));
  const judged = judge({ steps: [{ ...step, entries, turns: turns.with(4, less) }], motion: null, picture: null, rates: [], system: 'macOS' });
  assert.deepEqual(judged.findings, []);
  assert.equal(judged.notes.length, 1); assert.match(judged.notes[0], /^Awake, after \d min: the app's share of a core was 14\.0 % without weather and 24\.\d % while it falls, over a quarter more, but only this once\.$/);
});

const falling = ({ judged }) => judged.runs.flatMap(r => r.turns.filter(t => t.kind === 'falling').map(t => t.weather.flakes));

test('where Windows shows no animations they are on while the app runs, on a machine that is lent out, and the report says so', { timeout: 120000 }, async () => {
  const ran = await run({ wrong: 'the system shows no animations', system: 'Windows', lent: true });
  assert.deepEqual(ran.switched, [[true, 'before it'], [false, 'after it']]);
  assert.deepEqual([ran.ran.broke, whats(ran), ran.judged.unmeasured, falling(ran)], [null, [], [], [100, 100, 100, 100]]);
  assert.match(ran.text, /^### Made up: nothing found$/m);
  assert.match(ran.text, /^- Windows showed no animations here, and then the page is told that less motion is wanted and makes only 37 of 100 flakes\. They were switched on before the app started, so it made all of them, and off again at the end\.$/m);
});

test('they are never switched on a computer of somebody, on a Mac, or where Windows refuses it: then all the flakes are not measured', { timeout: 120000 }, async () => {
  const off = 'the system shows no animations';
  for (const [how, why] of [
    [{ wrong: off, system: 'Windows', lent: false }, "this may be somebody's own computer, where the test changes no setting"],
    [{ wrong: off, system: 'macOS', lent: true }, 'on a Mac the test only reads it'],
    [{ wrong: [off, 'the animations can not be switched'], system: 'Windows', lent: true }, 'made up'],
  ]) {
    const ran = await run(how);
    assert.deepEqual([ran.ran.broke, ran.switched, whats(ran), falling(ran)], [null, [], [], [37, 37, 37, 37]], why);
    assert.match(ran.text, /^### Made up: nothing found, one thing not measured$/m);
    assert.ok(ran.text.includes(`\n- ⚠️ Not measured: what all the flakes cost. ${how.system} shows no animations here, so the page is told that less motion is wanted and makes only 37 of 100 flakes, and they weren't switched on: ${why}.\n`), ran.text.slice(0, 900));
  }
});

test('a machine is lent out only where GitHub says it is its own', () => {
  assert.equal(lentOut({ CI: 'true', GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'github-hosted' }), true);
  assert.equal(lentOut({ CI: 'true', GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'self-hosted' }), false);
  assert.equal(lentOut({ CI: 'true' }), false);
  assert.equal(lentOut({}), false);
});

test('a touch of the mouse that does not count leaves falling snow not measured at rest, and is no finding; all the rest is measured', { timeout: 120000 }, async () => {
  for (const [wrong, says] of [['the pointer can not be moved', 'the touch does not count (made up)'], ['a touch of the mouse does not count', 'the touch does not count']]) {
    const ran = await run({ wrong, system: 'Windows' }), [awake, resting] = ran.judged.runs.map(r => r.turns);
    assert.deepEqual([ran.ran.broke, whats(ran), falling(ran)], [null, [], [100, 100, 0, 0]]);
    assert.deepEqual([awake, resting].map(turns => turns.map(t => Boolean(t.unmeasured))), [TURNS.map(() => false), TURNS.map(kind => kind === 'falling')]);
    assert.match(ran.text, /^### Made up: nothing found, one thing not measured$/m);
    assert.match(ran.text, /^- ⚠️ Not measured: what falling snow costs at rest, in 2 turns\. For Windows the last input was over 10 minutes ago there, and then the app makes no flakes\.$/m);
    assert.match(ran.text, /^- The test touched the mouse before each turn\. For Windows the last input was up to 2\d\d\.\d min ago right before that, and up to 2\d\d\.\d min right after it: /m);
    assert.ok(ran.text.includes(`right after it: ${says}.\n`), ran.text.slice(0, 900));
    assert.match(ran.text, /^\| \*\*At rest\*\* \| No weather \| It falls, not measured \| It lies \| No weather \| It falls, not measured \| It lies \| No weather \|$/m);
  }
});

test('an app that makes no flakes though the system has nothing against them is found, and awake the time without input is no reason', { timeout: 120000 }, async () => {
  const none = await run({ wrong: 'it makes no flakes', system: 'Windows' });
  assert.deepEqual([none.judged.findings.map(f => f.run), none.judged.unmeasured], [['awake', 'awake', 'resting', 'resting'], []]);
  for (const { run: name, what } of none.judged.findings) assert.equal(/minutes without input/.test(what), name === 'resting', `${name}: ${what}`);
  // Where the touch doesn't count either, that explains the turns at rest, and no others.
  const both = await run({ wrong: ['it makes no flakes', 'a touch of the mouse does not count'], system: 'Windows' });
  assert.deepEqual([both.judged.findings.map(f => f.run), both.judged.unmeasured.length], [['awake', 'awake'], 1]);
  assert.match(both.text, /^### Made up: 2 findings, one thing not measured$/m);
});

test('one picture of the screen is taken while snow falls for the first time and before that counts, and none on a computer of somebody', { timeout: 120000 }, async () => {
  const ran = await run({ system: 'Windows', lent: true }), [{ began, turns: [, first] }] = ran.ran.steps, started = began / 1e4 - 5000;
  assert.deepEqual(ran.pictures.map(p => p.flakes), [100]);
  const at = ran.pictures[0].at - started;
  assert.ok(first.kind === 'falling' && at > first.touch.t + 30000 && at < first.samples[0].t - 20000, `at ${at}, the turn: ${first.touch.t} to ${first.samples[0].t}`);
  assert.match(ran.text, /^- The whole screen in the first turn with falling snow, right before that counts: made-up\.png$/m);
  const own = await run({ system: 'Windows' });
  assert.deepEqual(own.pictures, []);
  assert.doesNotMatch(own.text, /The whole screen/);
});

test('a shower that would come by itself is waited for, and is in no turn', { timeout: 120000 }, async () => {
  const [dry, soon] = [await run(), await run({ begins: SOON })];
  assert.ok(soon.took > dry.took + 5 * MINUTE, `${soon.took / MINUTE} min, not much more than ${dry.took / MINUTE}`);
  assert.deepEqual([whats(soon), soon.judged.notes], [[], []]);
});

test('what can not be told is not judged: a compositor that says nothing, and loads without the rate of the processor', { timeout: 120000 }, async () => {
  const unknown = await run({ wrong: ["the processor's rate can not be told", 'snow costs too much', 'snow costs the compositor too much'], system: 'Windows' });
  assert.deepEqual([unknown.ran.broke, whats(unknown)], [null, []]);
  assert.match(unknown.text, /^- ⚠️ How much of a core was used is not known, and nothing of it is compared: made up /m);
  assert.match(unknown.text, /^\| Processor time, % of a core \|( not known \|){7}$/m);
  const none = await run({ wrong: ['the compositor says nothing', 'snow costs the compositor too much'] });
  assert.deepEqual([none.ran.broke, whats(none), none.judged.notes], [null, [], ["The system's compositor can't be read here: made up."]]);
  assert.match(none.text, /^\| The system's compositor .* % of a core \|( can't be read here \|){7}$/m);
});

test('an app that says nothing of its weather ends the run at once, and one that goes is found', async () => {
  const old = await run({ wrong: 'knows nothing of weather' });
  assert.match(old.ran.broke, /^awake: its log says nothing of the weather\./);
  assert.match(old.text, /not run to the end/);
  const gone = await run({ wrong: 'it is gone with many' });
  assert.deepEqual(whats(gone).map(w => w.replace(/^.*?: /, '')), ['the app is gone (signal SIGSEGV)', 'the app is gone (signal SIGSEGV)']);
});

test('what snow may cost at most', () => {
  assert.deepEqual([LIMITS.falling, LIMITS.memory, LIMITS.pictures], [0.25, 1e7, 4]);
});
