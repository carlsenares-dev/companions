// The first plan, from made-up process counters, watches, and evidence. No app or system readings.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LIMITS, MEASURES, PLANS, ROWS, SAVING_TAKES, TIMES, busy, compared, differs,
  judged, numbersOf, readingsOf, spent, tableOf,
} from './live/figures-table.mjs';

const MB = 1000000, WALL = 1800000000000;
const plan = PLANS.first, block = plan.blocks[0];
const order = ['Z', '5', '20', '20', '5', 'Z'];
const { from, counted } = TIMES, to = from + counted, until = 180000;
const setup = {
  system: 'Windows', release: 'test', arch: 'x64', chip: 'Made-up chip', cores: 4, memory: 16e9,
  screens: [{ width: 1920, height: 1080, scale: 1 }], power: { ac: true }, animations: true, times: TIMES,
  app: { commit: 'a'.repeat(40), sha256: 'b'.repeat(64) },
};

const proc = (key, kind, seconds, memory = 0, set = 0) => ({ key, kind, seconds, cycles: null, memory, set });

// Cumulative counters start well above zero. The memory reading is separate from all five CPU readings.
function turnAt(place, { cpu = 30, computer = 70, compositor = 10, memory = 123.6 * MB, cores = 4 } = {}) {
  const row = order[place - 1], ids = ROWS[row].screens?.[0];
  const app = (work, bytes = 0) => ids ? [
    proc('101 10', 'app', 110 + work / 4, bytes / 4, bytes / 8),
    proc('102 10', 'page', 210 + work * 3 / 4, bytes * 3 / 4, bytes * 3 / 8),
  ] : [];
  const readings = Array.from({ length: 5 }, (_, i) => {
    const ms = counted * i / 4, seconds = ms / 1000;
    return {
      t: from + ms, wall: WALL + from + ms, app: app(cpu * seconds / 100),
      compositor: proc('201 10', 'compositor', 310 + compositor * seconds / 100),
      machine: { all: 2000 + cores * seconds, idle: 1000 + (cores - computer / 100) * seconds },
    };
  });
  const looks = Array.from({ length: (until - from) / 1000 + 1 }, (_, i) => ({
    t: from + i * 1000, wall: WALL + from + i * 1000, idle: 1e6,
    front: true, display: true, screens: setup.screens, power: setup.power,
  }));
  const log = ids ? {
    pages: [{ ever: ids, always: ids, asleep: [], awake: ids, paused: false, lines: 121,
      silence: 1000, frames: 3600, still: 33, power: ['mains'], covered: false }],
    modes: ['lively'], restarts: 0, failed: [], errors: 0, screens: false, session: [],
  } : null;
  return { place, row, cores, from, to, until, readings, looks, log, problems: [],
    memory: ids ? { to: until, processes: app(0, memory) } : null };
}

const judge = turns => judged(turns, { setup, times: TIMES, power: 'mains' });
const marksOf = turn => judge([turn])[0].marks.map(m => m.name);
const turnsOf = options => order.map((_, i) => turnAt(i + 1, options?.[i]));
const table = (turns, host = setup) => tableOf({ setup: host, blocks: { [block.id]: { turns } } }, plan);
const cells = (text, row) => {
  const line = text.split('\n').find(l => l.startsWith(`| ${row} | `));
  assert.ok(line, `missing table row ${row}`);
  return line.split('|').slice(2, -1).map(c => c.trim());
};
const near = (actual, expected) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-8,
  `expected ${expected}, got ${actual}`);

test('the first block has two clean readings of every row in mirrored order', () => {
  assert.deepEqual(block.turns, order);
  const runs = judge(turnsOf());
  assert.deepEqual(runs.map(r => r.marks), order.map(() => []));
  assert.deepEqual(readingsOf(block, runs).map(r => [r.id, r.readings.map(a => a.turn.place)]),
    [['Z', [1, 6]], ['5', [2, 5]], ['20', [3, 4]]]);
});

test('app, page, compositor and other work stay on their own sides as the number of cores changes', () => {
  for (const cores of [1, 2, 4, 8, 24]) {
    const points = { cpu: 36, compositor: 12, computer: 75, cores };
    const turn = turnAt(2, points), n = numbersOf(turn);
    near(n.processor, 36);
    assert.deepEqual(Object.keys(n.kinds).sort(), ['app', 'page']);
    near(n.kinds.app, 9);
    near(n.kinds.page, 27);
    near(n.compositor, 12);
    near(n.computer, 75);
    near(n.others, 27);
    near(numbersOf(turnAt(1, points)).others, 63);
    assert.deepEqual([n.memory, n.set, n.memories],
      [123.6 * MB, 61.8 * MB, { app: 30.9 * MB, page: 92.7 * MB }]);
    const line = cells(table([turn], { ...setup, cores }), '5 companions');
    assert.deepEqual(line.slice(2, 4), ['36.0 %', `${(36 / cores).toFixed(1)} %`]);
  }
});

test('Windows cycle counters are differenced per process before converting them to points', () => {
  const turn = turnAt(2, { cpu: 36, compositor: 12, computer: 75 });
  const hz = 1024;
  turn.rates = [{ hz }, { hz }];
  const cycles = p => ({ ...p, seconds: null, cycles: 2 ** 51 + Math.round(p.seconds * hz) });
  turn.readings = turn.readings.map(r => ({ ...r, app: r.app.map(cycles), compositor: cycles(r.compositor) }));
  const n = numbersOf(turn);
  // Round the synthetic endpoints to cycles; 36, 12 and 27 points still round to the same tenth.
  assert.deepEqual([n.hz, n.processor, n.compositor, n.others].map(v => Number(v.toFixed(1))), [hz, 36, 12, 27]);
  assert.deepEqual(marksOf(turn), []);
});

test('a process that appears, ends, reuses a PID or runs its counter backwards cannot quietly change the total', () => {
  const change = {
    appears: r => ({ ...r, app: [...r.app, proc('103 20', 'other', 25)] }),
    ends: r => ({ ...r, app: r.app.slice(0, 1) }),
    'reuses a PID': r => ({ ...r, app: [r.app[0], proc('102 20', 'page', 1)] }),
    'runs backwards': r => ({ ...r, app: [r.app[0], { ...r.app[1], seconds: 1 }] }),
  };
  const expected = { appears: 'strange', ends: 'ended', 'reuses a PID': 'ended', 'runs backwards': 'strange' };
  const found = {};
  for (const [name, alter] of Object.entries(change)) {
    const turn = turnAt(2);
    // Keep both outer samples unchanged so an endpoint-only check misses the event.
    turn.readings[2] = alter(turn.readings[2]);
    found[name] = marksOf(turn).includes(expected[name]);
    assert.doesNotMatch(cells(table([turn]), '5 companions')[2], /^\d/, name);
  }
  assert.deepEqual(found, Object.fromEntries(Object.keys(change).map(name => [name, true])));
});

test('the same process instance cannot supply memory or processor time twice or to two kinds', () => {
  const base = turnAt(2), wanted = numbersOf(base), found = {};
  for (const [name, duplicate] of [
    ['same kind', p => ({ ...p })],
    ['other kind in the process list', p => ({ ...p, kind: 'page' })],
  ]) {
    const turn = turnAt(2);
    turn.readings = turn.readings.map(r => ({ ...r, app: [...r.app, duplicate(r.app[0])] }));
    turn.memory.processes.push(duplicate(turn.memory.processes[0]));
    const n = numbersOf(turn);
    found[name] = marksOf(turn).length > 0 ||
      (n.memory === wanted.memory && n.set === wanted.set && n.processor === wanted.processor &&
        n.kinds.app === wanted.kinds.app && n.kinds.page === wanted.kinds.page);
  }
  const both = turnAt(2);
  both.readings = both.readings.map(r => ({ ...r, compositor: { ...r.app[0], kind: 'compositor' } }));
  const n = numbersOf(both);
  found['app and compositor'] = marksOf(both).length > 0 || n.processor === null || n.compositor === null;
  assert.deepEqual(found, { 'same kind': true, 'other kind in the process list': true, 'app and compositor': true });
});

test('non-finite process counters and impossible machine counter changes never become valid loads', () => {
  const bad = turnAt(2), readings = bad.readings;
  readings[2].app[1].seconds = NaN;
  const n = numbersOf(bad);
  const spentApp = spent(readings, r => r.app, p => p.seconds);
  assert.ok(!Object.values(spentApp.kinds).some(Number.isNaN) || n.processor === null || marksOf(bad).length,
    'an invalid counter should be flagged or the processor reading withheld');
  const a = { t: 0, machine: { all: 100, idle: 40 } };
  const cases = { 'idle went backwards': [104, 39], 'total went backwards': [99, 40],
    'idle exceeded all time': [104, 45], 'total stood still': [100, 40], 'idle was NaN': [104, NaN] };
  const found = Object.fromEntries(Object.entries(cases).map(([name, [all, idle]]) =>
    [name, busy(a, { t: 1000, machine: { all, idle } }, 4)]));
  assert.deepEqual(found, Object.fromEntries(Object.keys(cases).map(name => [name, null])));
  assert.equal(busy(a, { t: 1000, machine: { all: 104, idle: 44 } }, 4), 0);
});

test('a late or early end is marked at the limit and a clock jump spoils a watched turn', () => {
  assert.equal(LIMITS.short, 2000);
  for (const place of [1, 2]) {
    for (const delta of [-2001, -1999, 1999, 2001]) {
      const turn = turnAt(place);
      turn.to += delta;
      turn.readings.at(-1).t += delta;
      turn.readings.at(-1).wall += delta;
      assert.equal(marksOf(turn).includes('short'), Math.abs(delta) > 2000, `place ${place}, ${delta} ms`);
    }
  }
  const found = [-60000, 60000].map(jump => {
    const turn = turnAt(2);
    for (const look of turn.looks.slice(30)) look.wall += jump;
    return [jump, marksOf(turn).length > 0];
  });
  assert.deepEqual(found, [[-60000, true], [60000, true]], 'clock jumps during an otherwise continuous watch');
});

test('the actual counter interval must fit both the plan and the whole computer counter', () => {
  const found = {};
  for (const [label, alter] of [
    ['app and compositor sampled four seconds late', (r, i) => ({ ...r, t: r.t + i * 1000, wall: r.wall + i * 1000 })],
    ['app and compositor sampled four seconds early', (r, i) => ({ ...r, t: r.t - i * 1000, wall: r.wall - i * 1000 })],
    ['whole computer counted twice as long', (r, i) => ({ ...r,
      machine: { all: 2000 + 240 * i, idle: 1000 + 198 * i } })],
    ['the middle counter timestamp went backwards', (r, i) => i === 2 ? { ...r, t: from } : r],
  ]) {
    const turn = turnAt(2);
    turn.readings = turn.readings.map(alter);
    const n = numbersOf(turn);
    found[label] = marksOf(turn).length > 0 || [n.processor, n.compositor, n.computer].some(v => v === null);
  }
  assert.deepEqual(found, {
    'app and compositor sampled four seconds late': true, 'app and compositor sampled four seconds early': true,
    'whole computer counted twice as long': true,
    'the middle counter timestamp went backwards': true,
  });
});

test('mirrored turns cancel linear drift and a difference must exceed either row’s spread', () => {
  const measure = MEASURES.find(m => m.id === 'processor');
  const readings = values => values.map(processor => ({ numbers: { processor }, marks: [] }));
  for (const slope of [-4, -1, 0, 1, 4]) {
    for (const gain of [-30, -10, -5, 0, 5, 10, 30]) {
      const values = order.map((row, i) => 50 + slope * i + (row === '20' ? gain : 0));
      for (const [left, right] of [[[2, 3], [1, 4]], [[2, 3], [0, 5]]]) {
        const spread = Math.max(left[1] - left[0], right[1] - right[0]) * Math.abs(slope);
        const result = compared(measure, readings(left.map(i => values[i])), readings(right.map(i => values[i])));
        assert.equal(result.by, Math.abs(gain) > spread ? gain : undefined, `slope ${slope}, difference ${gain}, spread ${spread}`);
      }
    }
  }
  for (const value of [null, NaN, Infinity, undefined]) {
    assert.equal(compared(measure, readings([50, value]), readings([1, 1])).by, undefined);
  }
  assert.equal(compared(measure, readings([0, 0]), readings([3, 3])).by, -3);
});

test('each replay replaces only its own place, and the two selected Z readings bound the comparison', () => {
  const numbers = [70, 75, 80, 80, 75, 74];
  const turns = turnsOf(numbers.map(computer => ({ computer })));
  turns.splice(0, 0, touched(turnAt(1, { computer: 65 })));
  turns.splice(2, 0, touched(turnAt(2, { computer: 68 })));
  turns.splice(turns.length - 1, 0, touched(turnAt(6, { computer: 66 })));
  const rows = readingsOf(block, judge(turns));
  const selected = rows.map(r => r.readings.map(({ turn, tries, numbers, marks }) =>
    [turn.place, tries, Math.round(numbers.computer), marks.map(m => m.name)]));
  assert.deepEqual(selected, [[[1, 2, 70, []], [6, 2, 74, []]],
    [[2, 2, 75, []], [5, 1, 75, []]], [[3, 1, 80, []], [4, 1, 80, []]]]);
  const text = table(turns);
  assert.equal(cells(text, 'Without the app')[5], '70.0 % · 74.0 %');
  assert.match(cells(text, '5 companions − without the app')[5], /too small to tell/i);
  assert.equal(cells(text, '20 companions − without the app')[5], '+8.0 %');
});

function touched(turn) {
  turn.looks[20].idle = 0;
  return turn;
}

test('a touched Z with little activity does not make its clean replay look noisy', () => {
  const first = touched(turnAt(1, { computer: 44 })), replay = turnAt(1, { computer: 70 });
  assert.ok(marksOf(first).includes('touched'));
  assert.deepEqual(marksOf(replay), []);
  const [, next] = judge([first, replay]);
  assert.deepEqual(next.marks.map(m => m.name), []);
});

test('disturbed and unproven readings are bracketed, and a missing reading is identified', () => {
  for (const problem of ['disturbed twice', 'not proven', 'missing']) {
    const turns = turnsOf([{}, { cpu: 70 }, { cpu: 5 }, { cpu: 5 }, { cpu: 65 }, {}]);
    const good = turns[1];
    if (problem === 'disturbed twice') {
      good.looks[20].idle = 0;
      const again = turnAt(2, { cpu: 73 });
      again.looks[20].idle = 0;
      turns.splice(2, 0, again);
    } else if (problem === 'not proven') {
      good.log.pages = [];
    } else {
      turns.splice(1, 1);
    }
    const text = table(turns), row = cells(text, '5 companions')[2];
    assert.match(row, /65\.0 %/);
    assert.doesNotMatch(cells(text, '20 companions − 5 companions')[2], /\d/);
    assert.doesNotMatch(cells(text, '5 companions − without the app')[5], /\d/);
    if (problem === 'missing') assert.ok(row.includes('–') || /5 companions[^\n]*(?:missing|not there)/i.test(text), row);
    else assert.match(row, problem === 'not proven' ? /\(70\.0 %\)/ : /\(73\.0 %\)/);
  }
});

test('the table rounds decimal MB and processor shares, keeps minus signs and prints both readings', () => {
  const turns = turnsOf([{}, { cpu: 30, memory: 123.6 * MB }, { cpu: 0, memory: 105.1 * MB },
    { cpu: 0, memory: 105.1 * MB }, { cpu: 32, memory: 124.6 * MB }, {}]);
  turns[1].memory.processes[0].set = null;
  const text = table(turns);
  assert.match(text, /Processor, % of one core.*Processor, % of the whole computer/);
  assert.deepEqual(cells(text, '5 companions').slice(0, 4),
    ['124 MB · 125 MB', '– · 62 MB', '30.0 % · 32.0 %', '7.5 % · 8.0 %']);
  assert.deepEqual(cells(text, '20 companions').slice(2, 4), ['0.0 % · 0.0 %', '0.0 % · 0.0 %']);
  const diff = cells(text, '20 companions − 5 companions');
  assert.deepEqual([diff[0], ...diff.slice(2, 4)], ['−19.0 MB', '−31.0 %', '−7.8 %']);
  assert.match(diff[1], /^(?:–|not read)$/);
  assert.doesNotMatch(text, /\b(?:NaN|undefined|null|Infinity)\b|[+−]0\.0 %/);
  assert.doesNotMatch(table(turns, { ...setup, system: 'macOS' }), /private working set/i);
});

test('a tiny rounded difference cannot be printed as signed zero', () => {
  const turns = turnsOf([{}, { cpu: 30 }, { cpu: 29.97 }, { cpu: 29.97 }, { cpu: 30 }, {}]);
  const text = table(turns);
  assert.doesNotMatch(cells(text, '20 companions − 5 companions').slice(2, 4).join(' '), /[+−]0\.0 %/);
});

test('a row difference in one or two blocks does not establish a saving', () => {
  assert.equal(SAVING_TAKES, 3);
  const turns = turnsOf([{}, { cpu: 30 }, { cpu: 10 }, { cpu: 10 }, { cpu: 30 }, {}]);
  for (const count of [1, 2]) {
    const blocks = Array.from({ length: count }, (_, i) => ({ ...block, id: String(i) }));
    const text = tableOf({ setup, blocks: Object.fromEntries(blocks.map(b => [b.id, { turns }])) }, { ...plan, blocks });
    assert.match(text, /−20\.0 %/);
    assert.match(text, /sav\w* something takes 3 blocks/i);
    const claims = text.split('\n').filter(line => /\bsav(?:es|ed|ing)\b/i.test(line) && !/takes 3 blocks/i.test(line));
    assert.deepEqual(claims, []);
  }
});

test('a run on another computer or app is refused before its numbers can share a table', () => {
  assert.deepEqual(differs(setup, structuredClone(setup)), []);
  for (const change of [
    { cores: 8 }, { chip: 'Another chip' }, { system: 'macOS' },
    { app: { ...setup.app, sha256: 'c'.repeat(64) } }, { app: { ...setup.app, commit: 'd'.repeat(40) } },
    { screens: [{ width: 3840, height: 2160, scale: 2 }] }, { power: { ac: false } },
    { times: { ...TIMES, counted: 20000 } },
  ]) assert.ok(differs(setup, { ...setup, ...change }).length, `incompatible setup: ${Object.keys(change)}`);
});

test('an unfinished block cannot borrow the remaining turns from the next day', () => {
  const turns = turnsOf([{}, { cpu: 20 }, { cpu: 40 }, { cpu: 40 }, { cpu: 20 }, {}]);
  const moveWall = (turn, by) => {
    for (const reading of [...turn.readings, ...turn.looks]) reading.wall += by;
  };
  turns.forEach((turn, i) => moveWall(turn, i * 200000));
  const key = '20 companions − 5 companions';
  assert.equal(cells(table(turns), key)[2], '+20.0 %');
  for (const turn of turns.slice(3)) moveWall(turn, 86400000);
  assert.doesNotMatch(cells(table(turns), key)[2], /\d/, 'the two halves were played a day apart');
});

test('program names, window titles, paths and raw log lines stay out of the table', () => {
  const turn = turnAt(2);
  turn.problems = [
    'could not read "/Users/me/HushOwner/Secret Folder/hidden.txt"',
    'could not read "C:\\Users\\HushWindows\\Private Folder\\hidden.txt"',
    'UnlistedEditor.exe owns PrivateWindowTitle\nRAW-PAGE-LINE with text from that window',
  ];
  const text = table([turn]);
  assert.match(text, /disturbed/i);
  const privateText = /UnlistedEditor|PrivateWindowTitle|HushOwner|HushWindows|Secret Folder|Private Folder|RAW-PAGE-LINE/g;
  assert.deepEqual(text.match(privateText) ?? [], []);
});
