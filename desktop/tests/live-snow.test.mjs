// The run with snow in turns (live/many.mjs --steps weather) without an app: whole runs on a made-up desktop
// (live-desktop.mjs), and what each thing that can be wrong with the snow is called.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextSnow } from '../../engine/weather/showers.js';
import { allDesigns, mix } from './live/cast.mjs';
import { liveSnow, minutesOf, RUNS, runsOf, TIMES, TURNS, turnsOf } from './live/snow.mjs';
import { judge, LIMITS, report } from './live/snowcost.mjs';
import { lentOut } from './live/unattended.mjs';
import { desktop } from './live-desktop.mjs';

const about = (value, expected, by, what) => assert.ok(Math.abs(value - expected) <= by, `${what}: ${value}, not about ${expected}`);
const MINUTE = 60000, NOON = Date.UTC(2026, 11, 22, 12), OFTEN = 'rarely';
// A time from `t` on after which no shower comes by itself for two hours, and one with a shower eight minutes later.
const dryFrom = t => { while (nextSnow(t, t + 120 * MINUTE, OFTEN, 0) < t + 120 * MINUTE) t += MINUTE; return t; };
const DRY = dryFrom(NOON), SOON = nextSnow(NOON, NOON + 9999 * MINUTE, OFTEN, 0) - 8 * MINUTE;

const EVERYBODY = ['bit', 'robot', 'byte', 'qubit', 'corner', 'slime', 'extra'];
// `holds`: [[from, to]] in minutes from the beginning, when somebody else needs the computer. Each look whether that is so
// is noted in `looks`, with what of the test was there: { at, taken, app, windows }.
async function run({ wrong = [], system = 'macOS', begins = DRY, lent = false, holds = null, ...how } = {}) {
  const made = desktop({ wrong: [].concat(wrong), system, begins }), said = [], pictures = [], starts = [], looks = [];
  const taken = holds && (() => {
    const at = (made.clock.now() - begins) / MINUTE, is = holds.some(([from, to]) => at >= from && at < to);
    looks.push({ at, taken: is, ...made.there() });
    return is;
  });
  const picture = () => { pictures.push({ at: made.clock.now() - begins, flakes: made.flakes() }); return 'made-up.png'; };
  const ran = await liveSnow({ ids: EVERYBODY, lent, picture, windows: made.windows, work: made.screen.work, clock: made.clock, computer: () => 25, compositor: made.compositor, tell: text => said.push(text), taken, ...how,
    startApp: ({ step, ...how }) => { starts.push({ step, at: (made.clock.now() - begins) / MINUTE }); return made.startApp(step, how); } });
  const judged = judge({ ...ran, system });
  return { ran, judged, said, pictures, starts, looks, switched: made.switched, took: made.clock.now() - begins, text: report({ title: 'Made up', about: ['a made-up computer'], ...judged, broke: ran.broke, system }) };
}
// In how many turns of both starts it falls, lies or is off.
const inBoth = kind => 2 * TURNS.filter(k => k === kind).length;
const whats = ({ judged }) => judged.findings.map(f => `${f.run}: ${f.what}`);

test('a good app: nothing found, every turn is what it should be, and all numbers are there, on both systems', { timeout: 120000 }, async () => {
  for (const system of ['macOS', 'Windows']) {
    const ran = await run({ system }), { judged, text, took } = ran;
    assert.equal(ran.ran.broke, null);
    assert.deepEqual([whats(ran), judged.notes, judged.unmeasured, ran.switched], [[], [], [], []]);
    assert.equal(judged.facts.length, 2, judged.facts.join('\n'));
    assert.equal(judged.facts[0], `${system} shows animations here, so the page makes all the flakes.`);
    assert.match(judged.facts[1], new RegExp(`^The test touched the mouse before each turn\\. For ${system} the last input was up to \\d+\\.\\d min ago right before that, and up to 0\\.1 s right after it: the touch counts\\.$`));
    assert.ok(took > 95 * MINUTE && took < 120 * MINUTE, `${took / MINUTE} min`);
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
    assert.match(text, /^\| \*\*Awake\*\* \| No weather \| It falls \| It lies \| No weather \| It falls \| It lies \| No weather \| It falls \| No weather \|$/m);
    assert.match(text, /^\| Processor time, % of a core \| 14\.0 % \| 16\.\d % \(\+2\.\d\d, \+2\.\d\d\) \| 14\.0 % \([+−]0\.\d\d, [+−]0\.\d\d\) \| 14\.0 % \|/m);
    assert.match(text, /^\| Share of the time at each pace \(60 · 30 · 15 · 5 · 3 frames a second on mains\) \| – · – · – · – · 100 % \| – · – · 100 % · – · – \|/m);
    assert.match(text, /^\| Frames a second that came because of the weather \| 0\.0 \| 1[45]\.\d \| 0\.0 \| 0\.0 \| 1[45]\.\d \| 0\.0 \| 0\.0 \| 1[45]\.\d \| 0\.0 \|$/m);
    assert.doesNotMatch(text, /NaN|undefined|null/);
    for (const line of text.split('\n').filter(l => l.startsWith('| '))) assert.equal(line.split(' | ').length, TURNS.length + 1, line);
  }
});

test('each minute of a turn is told, and whether it was a big snowfall', { timeout: 120000 }, async () => {
  const row = (ran, name) => ran.text.split('\n').findLast(line => line.startsWith(`| ${name}`)).split(' | ').slice(1).map(v => v.replace(/ \|$/, ''));
  const [plain, big, before] = [await run(), await run({ wrong: 'a big snowfall' }), await run({ wrong: 'its log says nothing of big snowfalls' })];
  // (The last table is the one at rest: everybody sleeps in each of the three minutes.)
  for (const [i, minutes] of row(plain, 'Each minute: % of a core · asleep · flakes').entries()) assert.match(minutes, TURNS[i] === 'falling' ? /^([78]\.\d · 5\.0 · 100\.0(<br>|$)){3}$/ : /^([56]\.\d · 5\.0 · 0\.0(<br>|$)){3}$/, TURNS[i]);
  const isBig = ran => row(ran, 'A big snowfall').filter((_, i) => TURNS[i] === 'falling');
  assert.deepEqual([plain, big, before].map(isBig), ['no', 'yes', '–'].map(says => TURNS.filter(kind => kind === 'falling').map(() => says)));
  assert.ok(row(big, 'A big snowfall').every((says, i) => TURNS[i] === 'falling' || says === '–'));
});

test('the five are those of the measurement with many', () => {
  const ids = allDesigns().map(d => d.id);
  assert.equal(new Set(mix(ids, 5)).size, 5);
});

test('what the weather must not do is found by counting, in both runs', { timeout: 120000 }, async () => {
  for (const [wrong, what, times] of [
    ['snow is drawn too often', /^each heap was drawn 9\.0 times a second, not at most 4 times$/, inBoth('falling')],
    ['snow wants the fast pace', /^the weather asked for 60 frames a second \d+ times$/, inBoth('falling')],
    ['snow stays when it is switched off', /^it was switched off, but there was still weather, (\d+) of the \1 times the log says so$/, inBoth('off') - 2],
    ['no snow stays', /^the snow should lie, but there was none, (\d+) of the \1 times the log says so$/, inBoth('lying')],
    ['it never snows', /^it was switched on, but no flake was in the air, .* \(the app has none (after 10 minutes without input, on battery saver,|on battery saver) and when its page works over 12 ms for a frame; here it worked 2\.3 ms\)$/, inBoth('falling')],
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

test('lying snow is drawn again only for who walks in it: at rest a picture of it is found, awake it is told', { timeout: 120000 }, async () => {
  const ran = await run({ wrong: 'lying snow is drawn again' }), [awake] = ran.judged.runs;
  assert.deepEqual(ran.judged.findings.map(f => f.run), TURNS.filter(kind => kind === 'lying').map(() => 'resting'), whats(ran).join('\n'));
  for (const { what } of ran.judged.findings) assert.match(what, /^\d\d pictures of the snow were drawn, though nothing changed$/);
  assert.ok(awake.turns.every(t => t.kind !== 'lying' || t.weather.pictures > 0));
});

test('snow that lies is looked at when it has settled: five minutes after the last flake', async () => {
  const { ran: { steps } } = await run(), { turns } = steps[1];
  assert.equal(TIMES.settles, 5 * MINUTE);
  turns.forEach((turn, i) => {
    if (turn.kind !== 'lying') return;
    const since = turn.touch.t - turns[i - 1].samples.at(-1).t;
    assert.ok(since >= TIMES.settles && since < TIMES.settles + 3 * MINUTE, `${since / MINUTE} min after the turn with falling snow`);
  });
});

test('snow that falls alone begins three minutes after the last touch, and the table says so', { timeout: 120000 }, async () => {
  const order = ['off', 'alone', 'off', 'falling', 'lying', 'off'], ran = await run({ turns: order, runs: ['resting'] }), [{ turns }] = ran.ran.steps;
  assert.deepEqual([ran.ran.broke, whats(ran)], [null, []]);
  assert.deepEqual(turns.map(t => [t.kind, t.alone]), [['off', false], ['falling', true], ['off', false], ['falling', false], ['lying', false], ['off', false]]);
  const wait = turns.map(t => (t.samples[0].t - t.touch.t) / MINUTE), least = TIMES.rest / MINUTE;
  assert.ok(wait[1] >= least + 3 && wait[1] < least + 5, `${wait[1]} min`); assert.ok(wait[3] < least + 2, `${wait[3]} min`);
  assert.match(ran.text, /^\| \*\*At rest\*\* \| No weather \| It falls, nobody there \| No weather \| It falls \| It lies \| No weather \|$/m);
  assert.ok(Math.abs(ran.took / MINUTE - minutesOf(order)) < 12, `${ran.took / MINUTE} min, and it says ${minutesOf(order)}`);
  assert.equal(turnsOf(order), order);
});

test('one frame that lying snow asks for is found where nothing else asks for frames', { timeout: 120000 }, async () => {
  const ran = await run({ wrong: 'lying snow keeps the frames up' });
  assert.equal(whats(ran).length, 2, whats(ran).join('\n'));
  for (const what of whats(ran)) assert.match(what, /^resting: \d frames? came because of the weather in 1[678]0 s, though the snow only lay there$/);
});

test('a snowball that is thrown wants the fast pace: awake that is told, at rest it is found', { timeout: 120000 }, async () => {
  const ran = await run({ wrong: 'snowballs are thrown' }), withSnow = TURNS.filter(kind => kind !== 'off').length;
  const fast = / asked for 60 frames a second \d+ times/;
  assert.deepEqual(ran.judged.findings.filter(f => f.run === 'awake'), [], whats(ran).join('\n'));
  assert.equal(ran.judged.notes.filter(n => /^Awake, /.test(n) && fast.test(n)).length, withSnow, ran.judged.notes.join('\n'));
  assert.equal(ran.judged.findings.filter(f => f.run === 'resting' && fast.test(f.what)).length, withSnow, whats(ran).join('\n'));
  // More frames because of lying snow than the snowballs explain are found awake too.
  const [{ entries, ...step }] = ran.ran.steps, more = entries.map(e => (e.kind === 'frames' ? { ...e, why: { ...e.why, weather: (e.why.weather ?? 0) + 20 } } : e));
  const judged = judge({ steps: [{ ...step, entries: more }], motion: null, picture: null, rates: [], system: 'macOS' });
  assert.equal(judged.findings.filter(f => /came because of the weather in 1[678]0 s, though the snow only lay there$/.test(f.what)).length, TURNS.filter(kind => kind === 'lying').length, judged.findings.map(f => f.what).join('\n'));
});

test('a weather that ends with an error, or that its switch does not begin, is found', { timeout: 120000 }, async () => {
  const ended = await run({ wrong: 'the weather ends' });
  assert.ok(whats(ended).includes('awake: an error: The weather ended: oops'), whats(ended).join('\n'));
  const still = await run({ wrong: 'its switch does nothing' });
  assert.equal(whats(still).filter(w => /but no flake was in the air/.test(w)).length, inBoth('falling'), whats(still).join('\n'));
  assert.equal(whats(still).filter(w => /the snow should lie, but there was none/.test(w)).length, inBoth('lying'));
});

test('what costs too much is a finding when it does both times, with what it took', { timeout: 120000 }, async () => {
  for (const [wrong, runs, what] of [
    ['snow costs too much', ['awake'], /^the app's share of a core: 14\.0 % without weather and 24\.\d % while it falls(, then 14\.0 % without weather and 24\.\d % while it falls){2}: over a quarter more$/],
    ['lying snow costs something', ['awake', 'resting'], /^the app's share of a core: .* % while it lies: more than turns without weather differ from each other$/],
    ['snow costs the compositor too much', ['awake'], /^the compositor's share of a core: 5\.5 % without weather and 10\.5 % while it falls, .*: over a quarter more$/],
    ['snow leaves memory behind', ['awake', 'resting'], /^the app's memory: \d+ MB without weather after the second snowfall, \d+ MB after the third: over 35 MB stayed behind$/],
  ]) {
    const ran = await run({ wrong });
    assert.deepEqual(ran.judged.findings.map(f => f.run), runs, `${wrong}: ${whats(ran).join('\n')}`);
    for (const f of ran.judged.findings) assert.match(f.what, what);
  }
  const memory = await run({ wrong: 'snow takes memory' });
  assert.deepEqual(whats(memory).map(w => w.replace(/\d+ MB/g, 'n MB')), ['awake', 'resting'].flatMap(name => ['falls', 'lies'].map(does =>
    `${name}: the app's memory: ${Array(does === 'falls' ? 3 : 2).fill(`n MB without weather and n MB while it ${does}`).join(', then ')}: over n MB more`)));
});

test('what is so only once is told, and is no finding', async () => {
  const ran = await run({ wrong: 'snow costs too much' }), [{ entries, turns, ...step }] = ran.ran.steps;
  // The second and the third time it falls it takes what it takes without weather.
  const calm = turns[3], less = i => ({ ...JSON.parse(JSON.stringify(turns[i])), samples: calm.samples.map((s, k) => ({ ...s, compositor: turns[i].samples[k].compositor })) });
  const judged = judge({ steps: [{ ...step, entries, turns: turns.with(4, less(4)).with(7, less(7)) }], motion: null, picture: null, rates: [], system: 'macOS' });
  assert.deepEqual(judged.findings, []);
  assert.equal(judged.notes.length, 1); assert.match(judged.notes[0], /^Awake, after \d min: the app's share of a core was 14\.0 % without weather and 24\.\d % while it falls, over a quarter more, but only this once\.$/);
});

const falling = ({ judged }) => judged.runs.flatMap(r => r.turns.filter(t => t.kind === 'falling').map(t => t.weather.flakes));

for (const system of ['Windows', 'macOS']) {
  test(`where ${system} shows no animations they are on while the app runs, on a machine that is lent out, and the report says so`, { timeout: 120000 }, async () => {
    const ran = await run({ wrong: 'the system shows no animations', system, lent: true });
    assert.deepEqual(ran.switched, [[true, 'before it'], [false, 'after it']]);
    assert.deepEqual([ran.ran.broke, whats(ran), ran.judged.unmeasured, falling(ran)], [null, [], [], Array(inBoth('falling')).fill(100)]);
    assert.match(ran.text, /^### Made up: nothing found$/m);
    assert.ok(ran.text.includes(`\n- ${system} showed no animations here, and then the page is told that less motion is wanted and makes only a few of the flakes. They were switched on before the app started, so it made all of them, and off again at the end.\n`), ran.text.slice(0, 900));
  });
}

test('they are never switched on a computer of somebody, or where the system refuses it: then all the flakes are not measured', { timeout: 120000 }, async () => {
  const off = 'the system shows no animations', refused = [off, 'the animations can not be switched'];
  for (const [how, why] of [
    [{ wrong: off, system: 'Windows', lent: false }, "this may be somebody's own computer, where the test changes no setting"],
    [{ wrong: off, system: 'macOS', lent: false }, "this may be somebody's own computer, where the test changes no setting"],
    [{ wrong: refused, system: 'Windows', lent: true }, 'made up'],
    [{ wrong: refused, system: 'macOS', lent: true }, 'made up'],
  ]) {
    const ran = await run(how);
    assert.deepEqual([ran.ran.broke, ran.switched, whats(ran), falling(ran)], [null, [], [], Array(inBoth('falling')).fill(37)], why);
    assert.match(ran.text, /^### Made up: nothing found, one thing not measured$/m);
    assert.ok(ran.text.includes(`\n- ⚠️ Not measured: what all the flakes cost. ${how.system} shows no animations here, so the page is told that less motion is wanted and makes only a few of the flakes, and they weren't switched on: ${why}.\n`), ran.text.slice(0, 900));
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
    assert.deepEqual([ran.ran.broke, whats(ran), falling(ran)], [null, [], [100, 100, 100, 0, 0, 0]]);
    assert.deepEqual([awake, resting].map(turns => turns.map(t => Boolean(t.unmeasured))), [TURNS.map(() => false), TURNS.map(kind => kind === 'falling')]);
    assert.match(ran.text, /^### Made up: nothing found, one thing not measured$/m);
    assert.match(ran.text, /^- ⚠️ Not measured: what falling snow costs at rest, in 3 turns\. For Windows the last input was over 10 minutes ago there, and then the app makes no flakes\.$/m);
    assert.match(ran.text, /^- The test touched the mouse before each turn\. For Windows the last input was up to 2\d\d\.\d min ago right before that, and up to 2\d\d\.\d min right after it: /m);
    assert.ok(ran.text.includes(`right after it: ${says}.\n`), ran.text.slice(0, 900));
    assert.match(ran.text, /^\| \*\*At rest\*\* \| No weather \| It falls, not measured \| It lies \| No weather \| It falls, not measured \| It lies \| No weather \| It falls, not measured \| No weather \|$/m);
  }
});

test('an app that makes no flakes though the system has nothing against them is found, and awake the time without input is no reason', { timeout: 120000 }, async () => {
  const none = await run({ wrong: 'it makes no flakes', system: 'Windows' });
  assert.deepEqual([none.judged.findings.map(f => f.run), none.judged.unmeasured], [['awake', 'awake', 'awake', 'resting', 'resting', 'resting'], []]);
  for (const { run: name, what } of none.judged.findings) assert.equal(/minutes without input/.test(what), name === 'resting', `${name}: ${what}`);
  // Where the touch doesn't count either, that explains the turns at rest, and no others.
  const both = await run({ wrong: ['it makes no flakes', 'a touch of the mouse does not count'], system: 'Windows' });
  assert.deepEqual([both.judged.findings.map(f => f.run), both.judged.unmeasured.length], [['awake', 'awake', 'awake'], 1]);
  assert.match(both.text, /^### Made up: 3 findings, one thing not measured$/m);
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
  assert.match(unknown.text, /^\| Processor time, % of a core \|( not known \|){9}$/m);
  const none = await run({ wrong: ['the compositor says nothing', 'snow costs the compositor too much'] });
  assert.deepEqual([none.ran.broke, whats(none), none.judged.notes], [null, [], ["The system's compositor can't be read here: made up."]]);
  assert.match(none.text, /^\| The system's compositor .* % of a core \|( can't be read here \|){9}$/m);
});

test('an app that says nothing of its weather ends the run at once, and one that goes is found', async () => {
  const old = await run({ wrong: 'knows nothing of weather' });
  assert.match(old.ran.broke, /^awake: its log says nothing of the weather\./);
  assert.match(old.text, /not run to the end/);
  const gone = await run({ wrong: 'it is gone with many' });
  assert.deepEqual(whats(gone).map(w => w.replace(/^.*?: /, '')), ['the app is gone (signal SIGSEGV)', 'the app is gone (signal SIGSEGV)']);
});

test('what snow may cost at most', () => {
  assert.deepEqual([LIMITS.falling, LIMITS.memory, LIMITS.left, LIMITS.pictures], [0.25, 1e7, 3.5e7, 4]);
});

// ---------- shorter series, on a computer that others need now and then ----------
const SHORT = ['off', 'falling', 'lying', 'off'], played = ({ judged }) => judged.runs.map(r => [r.run, r.start, r.turns.map(t => t.kind).join()]);
const WHOLE = SHORT.join();

test('other turns and starts than the usual: each start is a series of its own, and all of them have a name and a table', { timeout: 120000 }, async () => {
  let load = 2;
  const ran = await run({ turns: SHORT, runs: ['awake', 'awake', 'resting'], load: () => load += 0.5 });
  assert.deepEqual([ran.ran.broke, whats(ran), ran.judged.notes, ran.judged.unmeasured], [null, [], [], []]);
  assert.deepEqual(played(ran), [['awake', 1, WHOLE], ['awake', 2, WHOLE], ['resting', 1, WHOLE]]);
  assert.deepEqual(ran.starts.map(s => s.step), ['awake', 'awake-2', 'resting']);
  for (const head of ['Awake, start 1', 'Awake, start 2', 'At rest']) assert.ok(ran.text.includes(`| **${head}** | No weather | It falls | It lies | No weather |\n`), head);
  // (Asked as a turn begins to count, and again after each of its three minutes.)
  assert.match(ran.text, /^\| The computer's load \(the average of a minute\), when it begins to count and at the end \| 2\.5 → 4\.0 \| 4\.5 → 6\.0 \| 6\.5 → 8\.0 \| 8\.5 → 10\.0 \|$/m);
  assert.doesNotMatch(ran.text, /gave way|NaN|undefined|null/);
  assert.doesNotMatch((await run({ system: 'Windows' })).text, /The computer's load/);
});

test('turns that can not follow each other, and starts nobody knows, are refused', () => {
  for (const good of [TURNS, SHORT, ['off', 'falling'], ['off', 'off', 'falling', 'lying', 'lying', 'off']]) assert.equal(turnsOf(good), good);
  for (const bad of [['falling', 'off'], ['off'], ['off', 'off'], ['off', 'lying'], ['off', 'falling', 'falling'], ['off', 'falling', 'lying', 'falling'], ['off', 'snow'], ['off', 'constructor']]) assert.throws(() => turnsOf(bad), /^Error: --turns .*: they are off, falling, alone and lying\./, bad.join());
  assert.deepEqual(runsOf(['awake', 'awake', 'resting']), ['awake', 'awake', 'resting']);
  for (const bad of [['asleep'], ['awake', 'constructor']]) assert.throws(() => runsOf(bad), /^Error: --runs .*: it takes awake and resting/);
});

test('what costs too much is counted over all series: a finding when it is so in each, and told when there was only one', { timeout: 120000 }, async () => {
  const twice = await run({ wrong: 'snow costs too much', turns: SHORT, runs: ['awake', 'awake'] });
  assert.equal(whats(twice).length, 1, whats(twice).join('\n'));
  assert.match(twice.text, /^- ❌ Awake: the app's share of a core: 14\.0 % without weather and 24\.\d % while it falls, then 14\.0 % without weather and 24\.\d % while it falls: over a quarter more$/m);
  const once = await run({ wrong: 'snow costs too much', turns: SHORT, runs: ['awake'] });
  assert.deepEqual(whats(once), []);
  assert.match(once.judged.notes.join('\n'), /^Awake, after \d min: the app's share of a core was 14\.0 % without weather and 24\.\d % while it falls, over a quarter more, but it was measured only this once\.$/);
});

// While it gives way there is nothing of the test: no app and no window, and it looks every 20 s.
function awayAt(looks) {
  const later = looks.filter((l, i) => l.taken && looks[i - 1]?.taken);
  assert.ok(later.length && later.every(l => !l.app && l.windows === 0), JSON.stringify(later.find(l => l.app || l.windows)));
  // (From the look that found somebody to the next one it quits.)
  looks.forEach((l, i) => { if ([i, i - 1, i - 2].every(n => looks[n]?.taken)) about(l.at - looks[i - 1].at, 1 / 3, 1e-6, `at ${l.at} min, since the look before`); });
}

test('somebody who needs the computer before the start is waited for, with nothing on the screen', { timeout: 120000 }, async () => {
  const ran = await run({ holds: [[0, 10]], turns: SHORT, runs: ['awake', 'resting'] });
  assert.deepEqual([ran.ran.broke, whats(ran), ran.judged.unmeasured, played(ran)], [null, [], [], [['awake', 1, WHOLE], ['resting', 1, WHOLE]]]);
  assert.ok(ran.starts[0].at >= 10 && ran.starts[0].at < 11, `the app starts after ${ran.starts[0].at} min`);
  assert.ok(ran.looks.filter(l => l.taken).every(l => !l.app && l.windows === 0));
  awayAt(ran.looks);
  assert.match(ran.text, /^- It gave way to somebody else who needed the computer once, for 10\.0 min in all \(after 0 min for 10\.0 min\)\./m);
});

test('between two turns the app is quit, the series begins anew when nobody needs the computer any more, and the turns it had played count', { timeout: 120000 }, async () => {
  const ran = await run({ wrong: 'snow costs too much', holds: [[8, 23]], turns: SHORT, runs: ['awake'] });
  assert.deepEqual([ran.ran.broke, ran.judged.unmeasured, played(ran)], [null, [], [['awake', 1, 'off,falling'], ['awake', 2, WHOLE]]]);
  assert.deepEqual(ran.ran.steps.map(s => [s.cut, s.problems]), [['taken', []], [null, []]]);
  assert.ok(ran.starts[1].at >= 23 && ran.starts[1].at < 24, `it starts again after ${ran.starts[1].at} min`);
  awayAt(ran.looks);
  // (So what is too much was measured twice, once in the series that was cut short.)
  assert.deepEqual(ran.judged.findings.map(f => [f.run, f.start]), [['awake', undefined]]);
  assert.match(ran.text, /^\| \*\*Awake, start 1\*\* \| No weather \| It falls \|$/m);
  assert.match(ran.text, /^- It gave way to somebody else who needed the computer once, for 1\d\.\d min in all \(after \d+ min for 1\d\.\d min\)\. Each time the app was quit and the series of turns began anew; the turns it had played count\.$/m);
});

test('two who need the computer one after the other: it gives way twice, and a start without a turn has no table', { timeout: 120000 }, async () => {
  // (It looks every 20 s, so the app starts after 20 and a third at the latest, and its first turn is 25 s later at the earliest.)
  const ran = await run({ holds: [[8, 20], [20.4, 35]], turns: SHORT, runs: ['awake'] });
  assert.deepEqual([ran.ran.broke, whats(ran), ran.judged.unmeasured, played(ran)], [null, [], [], [['awake', 1, 'off,falling'], ['awake', 2, ''], ['awake', 3, WHOLE]]]);
  assert.equal(ran.ran.waits.length, 2);
  awayAt(ran.looks);
  assert.match(ran.text, /^- It gave way to somebody else who needed the computer 2 times, for \d\d\.\d min in all \(after \d+ min for \d+\.\d min, after \d+ min for \d+\.\d min\)\./m);
  assert.ok(ran.text.includes('**Awake, start 3**') && !ran.text.includes('**Awake, start 2**'));
  // One turn without weather alone has nothing beside it either.
  const lone = await run({ holds: [[4, 20]], turns: SHORT, runs: ['awake'] });
  assert.deepEqual(played(lone), [['awake', 1, 'off'], ['awake', 2, WHOLE]]);
  assert.ok(!lone.text.includes('**Awake, start 1**') && lone.text.includes('**Awake, start 2**'));
});

test('somebody who never stops needing the computer: after four hours it ends with what it has, or says that this is nothing', { timeout: 120000 }, async () => {
  assert.equal(TIMES.most, 4 * 60 * MINUTE);
  const some = await run({ holds: [[8, Infinity]], turns: SHORT, runs: ['awake', 'awake', 'resting'] });
  assert.ok(some.took >= 240 * MINUTE && some.took < 241 * MINUTE, `${some.took / MINUTE} min`);
  assert.deepEqual([some.ran.broke, whats(some), played(some)], [null, [], [['awake', 1, 'off,falling']]]);
  assert.match(some.text, /^### Made up: nothing found, one thing not measured$/m);
  assert.match(some.text, /^- ⚠️ Not measured: 3 of the 3 series to the end \(awake, awake, at rest\)\. After 4 hours it ends with what it has\.$/m);
  const nothing = await run({ holds: [[0, Infinity]], turns: SHORT });
  assert.ok(nothing.took >= 240 * MINUTE && nothing.took < 241 * MINUTE, `${nothing.took / MINUTE} min`);
  assert.deepEqual([nothing.starts, nothing.ran.broke], [[], 'nothing could be measured in 4 hours, as somebody else needed the computer']);
  assert.match(nothing.text, /^### Made up: not run to the end$/m);
  awayAt(some.looks); awayAt(nothing.looks);
});

test('somebody who needs the computer while a turn waits for a dry time or the last flake is not kept waiting', { timeout: 120000 }, async () => {
  // (A shower comes by itself here, so falling snow waits from the end of the first turn, after about six minutes, until it is over.)
  const ran = await run({ begins: SOON, holds: [[9, 12]], turns: SHORT, runs: ['awake'] }), from = ran.looks.find(l => l.taken).at;
  assert.ok(from < 9.5, `it noticed after ${from} min`);
  assert.deepEqual([ran.ran.broke, ran.judged.unmeasured, ran.ran.steps.at(-1).turns.map(t => t.kind).join()], [null, [], WHOLE]);
});
