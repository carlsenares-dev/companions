import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { displays } from './lib/mode-watch.mjs';
import assert from 'node:assert/strict';
import { add, meeting, startClocks, gameTime, expectedGames, hour, problems, starved, longWaits, totals, sourceOf } from './lib/mode-table.mjs';

test('Ambient excludes only requested effects and travel, including nested steps', () => {
  const trip = { id: 'walk' }, trips = new Set([trip]);
  const row = { ...totals(), expected: 1 };
  row.starts.small = 1;
  for (const record of [{ asked: true, id: 'alarm' }, { outer: trip }, { outer: { id: 'pickUp' }, asked: true }])
    row.sounds[sourceOf(record, trips)]++;
  assert.deepEqual(row.sounds, { automatic: 0, hand: 1, show: 1, trip: 1 });
  assert.deepEqual(problems('ambient', 2, row), []);
  row.flashes[sourceOf(null, trips)]++;
  assert.deepEqual(problems('ambient', 2, row), ['unrequested sound or flash']);
});

test('seed totals add hours, reasons and meetings but keep the longest quiet interval', () => {
  const part = totals();
  part.awake = 3 * hour;
  part.ms = hour;
  part.no.turn = 17;
  part.longest = 3400;
  part.starts.small = 34;
  part.friends.medium = 3;
  const combined = add(add(totals(), part), part);
  assert.deepEqual([combined.awake, combined.ms, combined.no.turn, combined.longest, combined.starts.small, combined.friends.medium],
    [6 * hour, 2 * hour, 34, 3400, 68, 6]);
});

test('frequency samples start inside recurring intervals and keep the first party', () => {
  const minute = 60000;
  const clocks = ['party', 'duel', 'evil'].map((kind, i) => ({ kind, interval: [5, 30, 15][i] * minute, elapsed: 0 }));
  const draws = [5 / 12, .75, .5];
  startClocks(clocks, { party: { every: [20, 30] }, duel: { every: [30, 60] }, evil: { every: 15 } }, () => draws.shift());
  assert.deepEqual(clocks.map(c => [c.interval / minute, c.elapsed / minute]), [[5, 0], [45, 33.75], [15, 7.5]]);
});

test('only ready time after the deadline and inside the gap reduces the expectation', () => {
  const minute = 60000;
  const sample = { mean: 8, eligible: 0, held: 0, due: 0, longest: 0 };
  const timer = { elapsed: 0, interval: 8 * minute };
  // A party ends at minute five. The ball comes due at eight. The
  // catcher is still busy for half a minute, then only the gap holds it.
  for (const [at, ready] of [[5, true], [8.5, false], [9, true], [10.5, true]]) {
    const dt = at * minute - timer.elapsed;
    timer.elapsed += dt;
    gameTime(sample, timer, dt, (10 - at) * minute, () => ready);
  }
  assert.equal(sample.due, 2.5 * minute);
  assert.equal(sample.held, 1.5 * minute);
  assert.equal(expectedGames(sample), 9 / 8);
  assert.equal(add(add({}, sample), { longest: 4000 }).longest, 2.5 * minute);
});

test('the 15 percent bound uses beginnings, not draws or replacements from a separate draw', () => {
  const row = { ...totals(), ms: 5 * hour, expected: 100, draws: 120, fallbacks: 4 };
  row.starts.small = 89;
  row.friends.medium = 10;
  assert.deepEqual(problems('relaxed', 4, row), []);
  for (const count of [88, 120]) {
    row.starts.small = count;
    assert.deepEqual(problems('relaxed', 4, row), ['starts outside 15%']);
  }
  row.starts.small = 104;
  row.friends.medium--;
  assert.deepEqual(problems('relaxed', 4, row), ['under two meetings per hour']);
  row.repeats++;
  assert.deepEqual(problems('ambient', 4, row), ['Ambient repeat']);
});

test('one still eligible waits three times as long as its peers', () => {
  const p = longest => ({ eligible: 500, longest });
  const people = { a: p(60), b: p(15), c: p(25), d: { eligible: 0, longest: 0 } };
  assert.deepEqual(longWaits(people), ['a']);
  people.a.longest--;
  assert.deepEqual(longWaits(people), []);
});

test('a hundred companions share the false alarm allowance', () => {
  const people = Object.fromEntries(Array.from({ length: 100 }, (_, i) =>
    [i, { starts: 0, expected: i % 2 ? 3.17 : 3.05 }]));
  assert.deepEqual(starved(people, 100), []);
  // Even the first rejected no-start count must be unlikely across all
  // comparisons, with half the allowance reserved for rare starts.
  people[0].expected = 12.5;
  assert.deepEqual(starved(people, 100), []);
  assert.ok(2 * 100 * Math.exp(-12.5) < .001);
  people[0].expected = 13;
  people[1] = { starts: 1, expected: 30 };
  assert.deepEqual(starved(people, 100), ['0', '1']);
});

test('one flash can last several frames on a prop already there', () => {
  const props = new Set(), kinds = [];
  const restore = displays(props, kind => kinds.push(kind));
  const camera = { kind: 'finder', flash: 0 };
  props.add(camera);
  for (const value of [1, .6, .2, 0, 1, 0]) camera.flash = value;
  restore();
  assert.deepEqual(kinds, ['finder', 'flash', 'flash']);
  assert.equal(camera.flash, 0);
});

const run = rows => spawnSync(process.execPath, ['tools/modes-sum.mjs'], {
  cwd: new URL('../', import.meta.url), input: rows.join('\n'), encoding: 'utf8',
});

test('the game summary takes a maximum across seeds and rejects missing measurements', () => {
  const lines = [4, 6, 12].map(n => {
    const row = { ...totals(), ms: 400 * 60000, expected: 1 };
    row.starts.small = 1;
    const ball = { eligible: row.ms, due: 300000, held: 240000, longest: 10000 * n, starts: 50, expected: 49.5, tries: 50, noRoom: 0 };
    return 'MODE ' + JSON.stringify({ mode: 'lively', n, cast: 'games', seed: 1, row, people: {}, games: { ball } });
  });
  const result = run(lines);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /gap alone ms 720000 expected 148.50 max wait ms 120000/);
  assert.match(run(lines.map(line => line.replace('"longest":40000', '"longest":null'))).stderr, /invalid clock/);
  assert.match(run(lines.map(line => line.replace('"starts":50', '"starts":42'))).stderr, /ball frequency/);
});

test('pool all casts and sizes within a mode to catch a companion that never gets a turn', () => {
  const lines = [];
  for (const mode of ['ambient', 'wild']) for (const n of [2, 4, 6, 12]) for (const seed of [1, 2]) {
    const row = { ...totals(), ms: 2.5 * hour, awake: n * hour, expected: 20, beds: 1, snow: 10, cuts: 2 };
    row.starts.small = 20;
    row.far = 10;
    row.trips.small = 1311;
    const person = (starts, expected) => ({ starts, expected, odds: expected, longestOdds: expected, longest: 1000, eligible: 1000 });
    const people = { bit: person(mode === 'wild' ? 2 : 0, 2) };
    if (n === 12) people.dino = person(0, 3.05 / 2);
    lines.push('MODE ' + JSON.stringify({ mode, n, cast: seed === 1 ? 'desk' : 'winter', seed, row, people }));
  }
  const result = run(lines);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /WAIT ambient bit seconds 1 starts 0 expected 16.00/);
  assert.match(result.stdout, /WAIT ambient dino seconds 1 starts 0 expected 3.05/);
  assert.match(result.stderr, /Error: ambient long wait for bit\n/);
});

test('pool complete logs and reject missing hours or a repeated seed', () => {
  const lines = [];
  for (const n of [2, 4, 6, 12]) for (const seed of [1, 2]) {
    const row = { ...totals(), ms: 2.5 * hour, awake: n * hour, expected: 20, beds: 1, snow: 10, cuts: 2 };
    row.starts.small = 20;
    row.ownTrips['bit/some'] = { starts: 3, refused: 1 };
    row.ownTrips['bit/few'] = { starts: 4, refused: 1 };
    lines.push('prefix MODE ' + JSON.stringify({ mode: 'ambient', n, cast: 'winter', seed, row, people: {} }));
  }
  const result = run(lines);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ambient screen h 20 awake h 48/);
  const extra = lines.slice(-2).map((line, i) => line.replace(/"seed":\d+/, '"seed":' + (17 + i)));
  const extended = run([...lines, ...extra]);
  assert.equal(extended.status, 0, extended.stderr);
  assert.match(extended.stdout, /extra seeds starts 40 expected 40.00/);
  assert.match(run([...lines, ...extra.map(s => s.replace('"small":20', '"small":27'))]).stderr, /ambient\/12 starts outside 15%/);
  assert.match(run([...lines, ...extra.slice(0, 1)]).stderr, /ambient\/12 incomplete/);
  assert.match(result.stdout, /REFUSED ambient bit\/some 8 of 24/);
  assert.doesNotMatch(result.stdout, /REFUSED ambient bit\/few/);
  const withFault = (field, n) => run(lines.map(line => line.replace('"' + field + '":0', '"' + field + '":' + n)));
  assert.match(withFault('overTrip', 1).stderr, /trip outside limits/);
  assert.match(withFault('allowedFar', 1).stderr, /ambient far draws/);
  assert.match(run(lines.slice(1)).stderr, /ambient\/2 incomplete/);
  assert.match(run([...lines, lines[0]]).stderr, /duplicate ambient\/2/);
});

test('twice as many awake hours in Wild allow twice the trips at the same rate', () => {
  const rows = trips => [2, 4, 6, 12].map(n => {
    const row = { ...totals(), ms: 5 * hour, awake: 2 * 53.41 * hour / 4, expected: 20, beds: 1, snow: 10, cuts: 2 };
    row.starts.small = 20;
    row.trips.small = trips;
    return 'MODE ' + JSON.stringify({ mode: 'wild', n, cast: 'winter', seed: 1, row, people: {} });
  });
  const result = run(rows(5245));
  assert.equal(result.status, 0, result.stderr);
  assert.match(run(rows(6100)).stderr, /wild trip count outside 15%/);
});

test('one refusal per attempt until a group starts, including retries at a new spot', () => {
  const { meetings } = totals(), first = {}, second = {};
  meeting(meetings, first, false);
  meeting(meetings, first, false);
  assert.deepEqual(meetings, { begun: 0, noRoom: 1 });
  meeting(meetings, first, true);
  meeting(meetings, first, true);
  meeting(meetings, first, false);
  assert.deepEqual(meetings, { begun: 1, noRoom: 0 });
  meeting(meetings, second, false);
  assert.deepEqual(meetings, { begun: 1, noRoom: 1 });
});

test('a day has eight hours at each size and keeps mixed clocks apart', () => {
  const rows = [];
  for (const n of [4, 6, 12]) for (let seed = 0; seed < 6; seed++) {
    const row = { ...totals(), ms: 80 * 60000, awake: n * hour, expected: 20, snow: 100, repeats: 1 };
    row.starts.small = 20;
    row.meetings = { begun: n, noRoom: 1 };
    rows.push('MODE ' + JSON.stringify({ mode: 'ambient', n, cast: 'games', seed, row, people: {}, games: {},
      looks: { bit: { mode: 'relaxed' } }, arrival: { side: 'top', at: .5 } }));
  }
  const result = run(rows);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ambient screen h 24/);
  assert.match(result.stdout, /meetings begun 72 refused for room 6/);
  assert.match(run(rows.slice(1)).stderr, /ambient\/4 incomplete/);
  assert.match(run(rows.map(s => s.replace('"snow":100', '"snow":0'))).stderr, /incomplete sample/);
});

test('a short sample receives a traveller and counts the full mixed cast in snow', () => {
  const part = spawnSync(process.execPath, ['tools/modes-count.mjs', 'relaxed', '4', '1', 'games', '21', '--day'], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8', timeout: 30000,
  });
  assert.ifError(part.error);
  assert.equal(part.status, 0, part.stdout + part.stderr);
  const line = part.stdout.split('\n').find(line => line.startsWith('MODE '));
  const { row, people, arrival, looks } = JSON.parse(line.slice(5));
  assert.equal(arrival.side, 'top');
  assert.ok(arrival.at > 0 && arrival.at < 1);
  assert.equal(looks.cat.mode, 'ambient');
  assert.equal(Object.keys(people).length, 4);
  assert.equal(row.ms, 60000);
  assert.ok(row.snow && row.chances);
  assert.equal(row.errors, 0);
});
