import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { displays } from './lib/mode-watch.mjs';
import assert from 'node:assert/strict';
import { add, hour, problems, starved, longWaits, totals, sourceOf } from './lib/mode-table.mjs';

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

test('a long wait depends on the chances available to that companion', () => {
  const wait = p => ({ starts: 1, longestOdds: -100 * Math.log1p(-p) });
  assert.deepEqual(starved({ quiet: wait(.07), mediumOnly: wait(.07 / 4), blocked: { starts: 0, odds: 3 } }),
    ['quiet', 'blocked']);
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

test('pool complete logs and reject missing hours or a repeated seed', () => {
  const lines = [];
  for (const n of [2, 4, 6, 12]) for (const seed of [1, 2]) {
    const row = { ...totals(), ms: 2.5 * hour, awake: n * hour, expected: 20, beds: 1, snow: 10, cuts: 2 };
    row.starts.small = 20;
    lines.push('prefix MODE ' + JSON.stringify({ mode: 'ambient', n, cast: 'winter', seed, row, people: {} }));
  }
  const run = rows => spawnSync(process.execPath, ['tools/modes-sum.mjs'], {
    cwd: new URL('../', import.meta.url), input: rows.join('\n'), encoding: 'utf8',
  });
  const result = run(lines);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ambient screen h 20 awake h 48/);
  assert.match(run(lines.slice(1)).stderr, /ambient\/2 incomplete/);
  assert.match(run([...lines, lines[0]]).stderr, /duplicate ambient\/2/);
});
