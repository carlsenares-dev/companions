import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { STRINGS } from '../../ui/strings.js';
import { menuRows } from '../app/menu-rows.js';
import { APPS_OFF, APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN, PLACES, WINDOWS_OFF, createStore } from '../app/store.js';

const apps = [
  { app: 'app.one', name: 'App One' },
  { app: 'app.two', name: 'App Two', web: 'browser', engine: 'chromium' },
  { app: 'app.three', name: 'App Three', web: 'page', engine: 'chromium' },
  { app: 'app.four', name: 'App Four', web: 'page', engine: 'webkit' },
];
const lists = [WINDOWS_OFF, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF];
const choices = ['everywhere', 'windows', 'never'];

function settings(values = {}, { given = true, noInside = [], pagesOn = [] } = {}) {
  const disk = { [APPS_SEEN]: JSON.stringify(apps), ...values };
  const store = createStore({
    values: { ...disk }, pagesOn,
    send: async (key, value) => { disk[key] = value; },
    report: error => { throw error; },
  });
  return {
    disk,
    rows() {
      const { walk } = menuRows({
        text: key => STRINGS[key] ?? key, store, places: true, dock: true, noInside,
        start: { on: () => false, blocked: () => false, set: async () => {} },
        access: { given: () => given, element: null },
        isFine: () => true, icon: () => null, version: () => null, licenses: () => {},
      });
      const section = [...walk()].find(row => row?.key === 'apps');
      assert.ok(section, 'Choose apps');
      const rows = new Map([...section.rows()].map(row => [row.key, row]));
      return apps.map(({ app, name }) => {
        const row = rows.get(`window:${app}`);
        assert.equal(row?.label, name);
        return row;
      });
    },
  };
}

function members(disk, key) {
  let list;
  try { list = JSON.parse(disk[key]); } catch { return new Set(); }
  return new Set(Array.isArray(list) ? list.filter(name => typeof name === 'string').map(name => name.trim().toLowerCase()) : []);
}

const membership = (disk, app) => lists.map(key => members(disk, key).has(app));
const otherMembers = (disk, app) => lists.map(key => [...members(disk, key)].filter(name => name !== app).sort());
const valuesFor = (app, mask) => Object.fromEntries(lists.map((key, bit) => [key, JSON.stringify(mask & (1 << bit) ? [app] : [])]));
const shown = settings => settings.rows().map(row => row.now);

async function save(change) {
  await change();
  await setImmediate();
}

test('saved lists give one choice with Never first and a page that is off at Only its windows', () => {
  for (const [index, { app, web }] of apps.entries()) {
    for (const pageDefault of [false, true]) {
      for (let mask = 0; mask < 16; mask++) {
        const saved = settings(valuesFor(app, mask), { pagesOn: pageDefault ? ['chromium', 'webkit'] : [] });
        const pageOn = !(mask & 8) && (!!(mask & 4) || pageDefault);
        const expected = mask & 1 ? 'never' : (mask & 2) || (web === 'page' && !pageOn) ? 'windows' : 'everywhere';
        assert.equal(saved.rows()[index].now, expected, `${app}, list mask ${mask}, page default ${pageDefault}`);
      }
    }
  }
});

test('every advertised choice reads back for each app and leaves other apps alone', async () => {
  for (const [index, { app, web }] of apps.entries()) {
    for (let mask = 0; mask < 16; mask++) {
      for (const choice of choices) {
        const saved = settings(valuesFor(app, mask));
        const rows = saved.rows();
        const expected = rows.map(row => row.now);
        assert.deepEqual(rows[index].options.map(([value]) => value), choices);
        const before = membership(saved.disk, app);
        await save(() => rows[index].set(choice));
        expected[index] = choice;
        const where = `${app}, list mask ${mask}, choose ${choice}`;
        assert.deepEqual(shown(saved), expected, where);
        const after = membership(saved.disk, app);
        assert.equal(after[0], choice === 'never', where);
        assert.equal(after[1], choice === 'never' ? before[1] : choice === 'windows', where);
        if (web !== 'page' || choice !== 'everywhere') assert.deepEqual(after.slice(2), before.slice(2), where);
      }
    }
  }
});

for (const [restriction, values, config, affected] of [
  ['Inside apps off', { [PLACES.apps]: 'false' }, {}, [0, 1, 2, 3]],
  ['Accessibility withheld', {}, { given: false }, [0, 1, 2, 3]],
  ['app has no inside surfaces', {}, { noInside: [apps[0].app] }, [0]],
]) {
  test(`${restriction} offers two choices and keeps the saved inside choice`, async () => {
    for (const [index, { app }] of apps.entries()) {
      for (const mask of [0, 2, 4, 10]) {
        const saved = settings({ ...valuesFor(app, mask), ...values }, config);
        const rows = saved.rows();
        for (const [i, row] of rows.entries()) {
          assert.deepEqual(row.options.map(([value]) => value), affected.includes(i) ? ['windows', 'never'] : choices);
        }
        if (!affected.includes(index)) continue;
        const before = membership(saved.disk, app);
        assert.equal(rows[index].now, 'windows');
        await save(() => rows[index].set('never'));
        assert.equal(saved.rows()[index].now, 'never');
        assert.deepEqual(membership(saved.disk, app), [true, ...before.slice(1)]);
        await save(() => saved.rows()[index].set('windows'));
        assert.equal(saved.rows()[index].now, 'windows');
        assert.deepEqual(membership(saved.disk, app), before);
      }
    }
  });
}

test('Undo restores every list of a page-only app after a different app changes', async () => {
  const page = apps[2].app;
  for (let mask = 0; mask < 16; mask++) {
    const saved = settings(valuesFor(page, mask));
    const row = saved.rows()[2];
    const before = membership(saved.disk, page);
    const was = row.saved();
    await save(() => row.set('everywhere'));
    await save(() => saved.rows()[0].set('never'));
    const others = otherMembers(saved.disk, page);
    await save(() => saved.rows()[2].restore(was));
    assert.deepEqual(membership(saved.disk, page), before, `list mask ${mask}`);
    assert.deepEqual(otherMembers(saved.disk, page), others, `list mask ${mask}`);
    assert.equal(saved.rows()[0].now, 'never');
    assert.equal(saved.rows()[2].now, row.now);
  }
});

function randomFrom(seed) {
  return limit => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 2 ** 32 * limit);
  };
}

function initialValues(draw, seed) {
  return Object.fromEntries(lists.map((key, index) => {
    const names = ['app.unknown', ...apps.flatMap(({ app }) => draw(2) ? [app.toUpperCase(), app] : [])];
    if ((seed + index) % 13 === 0) return [key, '[broken'];
    if ((seed + index) % 17 === 0) return [key, '{"old":true}'];
    return [key, JSON.stringify(names)];
  }));
}

test('240 saved-list stories with choices and interleaved Undo preserve each other app', async () => {
  const failures = [];
  for (let seed = 1; seed <= 240; seed++) {
    const draw = randomFrom(seed);
    const initial = initialValues(draw, seed);
    const saved = settings(initial);
    const undo = apps.map(() => []);
    const steps = [];
    try {
      for (let step = 0; step < 16; step++) {
        const index = draw(apps.length);
        const { app } = apps[index];
        const row = saved.rows()[index];
        const other = otherMembers(saved.disk, app);
        const expected = shown(saved);
        if (undo[index].length && draw(3) === 0) {
          const previous = undo[index].pop();
          steps.push(`undo ${index + 1}`);
          await save(() => row.restore(previous.saved));
          assert.deepEqual(membership(saved.disk, app), previous.membership, 'Undo restores all four lists for this app');
          expected[index] = previous.choice;
        } else {
          const choice = choices[draw(choices.length)];
          steps.push(`${index + 1}=${choice}`);
          undo[index].push({ saved: row.saved(), membership: membership(saved.disk, app), choice: row.now });
          await save(() => row.set(choice));
          expected[index] = choice;
        }
        assert.deepEqual(otherMembers(saved.disk, app), other, 'each other app keeps its membership in all four lists');
        assert.deepEqual(shown(saved), expected);
      }
    } catch (error) {
      failures.push({ seed, initial, steps: steps.join(' '), assertion: error.message.split('\n')[0], actual: error.actual, expected: error.expected });
    }
  }
  assert.equal(failures.length, 0, `${failures.length} seeds failed. First failing prefix:\n${JSON.stringify(failures[0])}`);
});
