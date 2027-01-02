// What the app's settings page hands a menu, tried from outside: the rows of Settings on each system, hiding everyone, looking for
// a newer version, and whose click opens the settings. The page is the real one in a headless Chrome, with a stand-in for the app
// (fake-app.mjs); what it hands over is caught on its way to the menu. (What is drawn of it, and clicked: menu-host.test.mjs.)
//   node --test desktop/tests/settings-rows.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { ICONS } from '../../ui/menu/icons.js';
import { settings as TEXTS } from '../../ui/menu/texts/settings.js';
import { WINDOWS_OFF, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN, CLICK_OPENS, CLICK_RULE, KEYS, PLACES } from '../app/store.js';
import { servePages, startApp } from './fake-app.mjs';

// Between the page and its menu. A path is a part of Settings and the rows on the way: ['walk', 'apps', 'window:notes'].
const BETWEEN = `
import { mountSettings as mount } from './menu/menu.js';
import { hostRows } from './menu/host-rows.js';
export const groundsOf = () => ({ light: '#ffffff', dark: '#000000' });
export const mountSettings = options => { window.given = options; return mount(options); };
const plain = row => Object.fromEntries(Object.entries(row).map(([name, is]) => [name, name === 'rows' ? is().map(plain) : is instanceof Element ? { element: is.tagName } : typeof is === 'function' ? 'a function' : is]));
window.rows = () => Object.fromEntries(Object.entries(given.settings).map(([part, list]) => [part, list().map(plain)]));
const find = ([part, ...keys]) => keys.reduce((row, key) => (Array.isArray(row) ? row : row.rows()).find(one => one.key === key), given.settings[part]());
window.turn = async (path, on) => { await find(path).set(on); };
window.press = path => find(path).go();
window.hide = on => Promise.resolve().then(() => given.everyone.hide(on)).then(() => 'done', () => 'refused');
// What the menu makes of a part with every fold open: { key, focus, on } of each row (of one with a choice what its button says), and
// what it does when one is switched there.
window.drawn = part => {
  const answers = new Map(), list = [], does = { place: { isOpen: () => true, still: () => answers }, setRow: (again, on) => again().set(on), redraw() {}, fold() {}, reveal() {} };
  const all = tree => [tree, ...(tree?.children ?? []).flatMap(all)];
  for (const tree of [hostRows(does, given.settings[part])].flat(Infinity).filter(Boolean)) {
    const control = all(tree).find(one => one?.props?.['aria-checked'] || one?.props?.['data-focus']);
    list.push({ key: tree.props['data-section'], focus: control?.props['data-focus'] ?? null, on: control?.props['aria-checked'] ?? (control?.props.class === 'value' ? control.props['aria-label'] : null) });
  }
  return list;
};
`;
const server = await servePages({ instead: { 'ui/menu.js': BETWEEN } });
const browser = await launchBrowser();
test.after(async () => { await browser.close(); server.close(); });

const SEEN = [{ app: 'com.example.notes', name: 'Notes' }, { app: 'com.example.fox', name: 'Fox', web: 'browser', engine: 'webkit' }, { app: 'com.example.chat', name: 'Chat', web: 'page', engine: 'webkit' }];
const pagesOn = ['chromium', 'webkit'];
const SYSTEMS = {
  macOS: { dock: true, places: true, overFullScreenDefault: true, accessibility: true, desktopPictures: 'allowed', fineScreen: true, pagesOn },
  Windows: { dock: false, places: true, overFullScreenDefault: null, accessibility: null, desktopPictures: null, fineScreen: false, pagesOn },
  Linux: { dock: false, places: false, overFullScreenDefault: null, accessibility: null, desktopPictures: null, fineScreen: false },
};
// The rows there are, by their keys, with the ones in "Choose apps" and under an app.
const appRow = app => `apps/window:com.example.${app}`, PAGES = `${appRow('fox')}/pages:com.example.fox`;
const APP_ROWS = ['apps', appRow('notes'), appRow('fox'), PAGES, appRow('chat')];
const ROWS = {
  macOS: { app: ['lessFlashing'], computer: ['start', 'bigAttacks'], walk: ['fullscreen', 'place:icons', 'place:taskbar', 'place:windows', 'place:apps', ...APP_ROWS, 'keepFree', 'accessibility', 'pictures'], size: ['extraSharp'], about: ['version', 'updates', 'licenses'] },
  Windows: { app: ['lessFlashing'], computer: ['start', 'bigAttacks'], walk: ['place:icons', 'place:taskbar', 'place:windows', 'place:apps', ...APP_ROWS, 'keepFree'], size: [], about: ['version', 'updates', 'licenses'] },
  Linux: { app: ['lessFlashing'], computer: ['start'], walk: [], size: [], about: ['version', 'updates', 'licenses'] },
};

// The settings page as on that system. `store` is what is saved, `starts` whether the app starts with the computer.
async function open(t, system, { store = {}, starts = false, hidden = false, config = {} } = {}) {
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en', [APPS_SEEN]: JSON.stringify(SEEN), ...store }, cast: ['bit'] } });
  t.after(() => app.close());
  Object.assign(app, { config: { ...SYSTEMS[system], ...config }, starts, hidden });
  const win = await app.openSettings(), evaluate = win.evaluate;
  return {
    app, win, evaluate,
    rows: () => evaluate('rows()'),
    turn: (path, to) => evaluate(`turn(${JSON.stringify(path.split('/'))}, ${JSON.stringify(to)})`),
    // What is saved, the start with the computer too.
    saved: () => ({ ...app.kept.store, start: String(app.starts) }),
    // (Whom somebody has seen and used by now the menu keeps for itself, at its first drawing: ui/menu/known.js.)
    asked: command => app.asked.filter(one => one.command === command && !['panel.known', 'panel.used'].includes(one.args?.key)),
  };
}
// Every row by its path, one after the other: 'walk/apps/window:com.example.notes' and so on.
const flat = parts => Object.entries(parts).flatMap(([part, list]) => list.flatMap(row => under(part, row)));
const under = (path, row) => [[`${path}/${row.key}`, row], ...(row.rows ?? []).flatMap(one => under(`${path}/${row.key}`, one))];
const switches = parts => Object.fromEntries(flat(parts).filter(([, row]) => 'on' in row).map(([path, { on }]) => [path, on]));
const choices = parts => Object.fromEntries(flat(parts).filter(([, row]) => 'options' in row).map(([path, { now }]) => [path, now]));
const states = parts => ({ ...switches(parts), ...choices(parts) });
async function until(fits, what, ms = 4000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(10)) if (await fits()) return;
  assert.fail(`not in time: ${what}`);
}

// ---------- which rows, and of what form ----------
const CAN_HAVE = ['key', 'label', 'hint', 'off', 'icon'], words = is => typeof is === 'string' && is.trim() !== '';
const KINDS = { on: ['on', 'set', 'rows', 'also', 'saved', 'restore'], now: ['now', 'options', 'set', 'rows', 'also', 'saved', 'restore'], go: ['text', 'go', 'meanwhile'], says: ['says', 'rows'] };
function fits(path, row) {
  assert.ok(words(row.key), `${path}: a key`);
  if (row.element) return assert.deepEqual(row, { key: row.key, element: { element: row.element.element } }, `${path}: only its element`);
  const kind = 'options' in row ? 'now' : 'set' in row ? 'on' : 'go' in row ? 'go' : 'says';
  assert.deepEqual(Object.keys(row).filter(name => ![...CAN_HAVE, ...KINDS[kind]].includes(name)), [], `${path}: nothing that no menu knows`);
  assert.ok(words(row.label), `${path}: its name`);
  if (kind === 'on') assert.deepEqual([typeof row.on, row.set, row.saved, row.restore], ['boolean', 'a function', ...Array(2).fill(row.saved && 'a function')], path);
  if (kind === 'now') {
    assert.deepEqual([row.set, row.saved, row.restore], ['a function', ...Array(2).fill(row.saved && 'a function')], path);
    assert.ok(row.options.length > 1 && row.options.every(([id, name, about]) => words(id) && words(name) && (about == null || words(about))), `${path}: what there is to choose`);
    assert.equal(row.options.filter(([id]) => id === row.now).length, 1, `${path}: and what is chosen`);
  }
  if (kind === 'go') assert.deepEqual([words(row.text), row.go, row.meanwhile == null || words(row.meanwhile)], [true, 'a function', true], path);
  if (kind === 'says') assert.ok(words(row.says) && Array.isArray(row.rows), `${path}: says how things stand, and opens`);
  for (const name of ['hint', 'off']) assert.ok(row[name] == null || words(row[name]), `${path}: ${name}`);
  assert.ok(row.icon == null || row.icon.element || Object.hasOwn(ICONS, row.icon), `${path}: its picture`);
}
for (const system of Object.keys(SYSTEMS)) {
  test(`${system}: the rows that can do something there, each as a menu wants it`, { timeout: 60000 }, async t => {
    const page = await open(t, system), rows = await page.rows();
    assert.deepEqual(Object.fromEntries(Object.entries(rows).map(([part, list]) => [part, flat({ x: list }).map(([path]) => path.slice(2))])), ROWS[system]);
    for (const [path, row] of flat(rows)) fits(path, row);
    const keys = flat(rows).map(([, { key }]) => key);
    assert.equal(new Set(keys).size, keys.length, 'no two rows with one key');
    // The menu draws every one of them, and each switch and choice as it stands.
    for (const [part, list] of Object.entries(rows)) {
      const want = flat({ [part]: list }).map(([, row]) => [row.key, 'on' in row ? String(row.on) : row.options ? `${row.label}: ${row.options.find(([id]) => id === row.now)[1]}` : null]);
      assert.deepEqual((await page.evaluate(`drawn('${part}')`)).map(({ key, on }) => [key, on]), want, `${part}, drawn`);
    }
    assert.match(rows.about[0].label, /0\.9\.0/, 'the version the app has');
    assert.deepEqual(page.app.errors, []);
  });
}

// ---------- each says what is saved, and saves only that ----------
const LISTS = [APPS_PAGES, APPS_PAGES_OFF], CHOICES = ['everywhere', 'windows', 'never'];
const SAVES = {
  'app/lessFlashing': [KEYS.lessFlashing], 'computer/start': ['start'], 'walk/fullscreen': [KEYS.overFullScreen], 'computer/bigAttacks': [KEYS.bigAttacksOver], 'size/extraSharp': [KEYS.extraSharp], 'about/updates': [KEYS.updatesByItself],
  'walk/place:icons': [PLACES.icons], 'walk/place:taskbar': [PLACES.taskbar], 'walk/place:windows': [PLACES.windows], 'walk/place:apps': [PLACES.apps], 'walk/keepFree': [KEYS.keepFree],
  ...Object.fromEntries(['notes', 'fox'].map(app => [`walk/${appRow(app)}`, [WINDOWS_OFF, APPS_OFF]])),
  [`walk/${appRow('chat')}`]: [WINDOWS_OFF, APPS_OFF, ...LISTS], [`walk/${PAGES}`]: LISTS,
};
// Rows that are of use only while another is on, or offer more then.
const NEEDS = { 'walk/place:windows': path => path.startsWith('walk/apps') || path === 'walk/place:apps',
  'walk/place:apps': path => path.startsWith('walk/apps/'), 'walk/place:icons': path => path === 'walk/pictures' };

for (const system of Object.keys(SYSTEMS)) {
  test(`${system}: a switch or a choice saves what it is for and nothing else, and all the others stay as they were`, { timeout: 60000 }, async t => {
    const page = await open(t, system), start = await page.rows();
    for (const [path, was] of Object.entries(states(start))) {
      for (const on of typeof was === 'boolean' ? [!was, was] : [...CHOICES.filter(one => one !== was), was]) {
        const before = page.saved(), changed = () => { const now = page.saved(); return Object.keys({ ...before, ...now }).filter(key => before[key] !== now[key]); };
        await page.turn(path, on);
        await until(() => changed().length, `${path} ${on} is saved`);
        await sleep(30);                                        // (time for what doesn't belong there)
        assert.deepEqual(changed().filter(key => !SAVES[path].includes(key)), [], `${path} ${on}: nothing else is saved`);
        const now = await page.rows(), gone = NEEDS[path] ?? (() => false), isOther = one => one !== path && !gone(one) && !one.startsWith(path + '/');
        assert.equal(states(now)[path], on, `${path} says ${on}`);
        const others = parts => flat(parts).filter(([one]) => isOther(one)).map(([one, row]) => [one, row.on ?? row.now ?? null]);
        assert.deepEqual(others(now), others(start), `${path} ${on}: the others`);
      }
      assert.deepEqual(await page.rows(), start, `${path}, there and back: everything as at the start`);
    }
    assert.deepEqual(page.app.errors, []);
  });
}

test('what was saved the other way round is what the rows say when the page opens', { timeout: 60000 }, async t => {
  const store = {
    [KEYS.lessFlashing]: 'true', [KEYS.overFullScreen]: 'false', [KEYS.bigAttacksOver]: 'false', [KEYS.extraSharp]: 'true', [KEYS.updatesByItself]: 'false', [PLACES.icons]: 'false', [PLACES.taskbar]: 'false', [KEYS.keepFree]: 'true',
    [APPS_OFF]: '["com.example.notes"]', [APPS_PAGES_OFF]: '["com.example.chat","com.example.fox"]',
  };
  const page = await open(t, 'macOS', { store, starts: true });
  assert.deepEqual(states(await page.rows()), {
    'app/lessFlashing': true, 'computer/start': true, 'walk/fullscreen': false, 'computer/bigAttacks': false, 'walk/place:icons': false, 'walk/place:taskbar': false, 'walk/place:apps': true,
    'walk/place:windows': true, [`walk/${appRow('notes')}`]: 'windows', [`walk/${appRow('fox')}`]: 'everywhere', [`walk/${PAGES}`]: false, [`walk/${appRow('chat')}`]: 'windows',
    'walk/keepFree': true, 'size/extraSharp': true, 'about/updates': false,
  });
  assert.deepEqual(page.asked('store_set'), [], 'and looking at them saves nothing');
});

test('what another page saves is what a row says when it is asked for the next time', { timeout: 60000 }, async t => {
  const page = await open(t, 'macOS');
  for (const [path, key, value, on] of [
    ['app/lessFlashing', KEYS.lessFlashing, 'true', true], ['about/updates', KEYS.updatesByItself, 'false', false], ['walk/fullscreen', KEYS.overFullScreen, 'false', false], ['computer/bigAttacks', KEYS.bigAttacksOver, 'false', false], ['walk/place:taskbar', PLACES.taskbar, 'false', false], ['walk/place:taskbar', PLACES.taskbar, 'true', true],
    ['walk/place:windows', PLACES.windows, 'false', false], ['walk/place:windows', PLACES.windows, 'true', true], ['walk/keepFree', KEYS.keepFree, 'true', true], ['walk/keepFree', KEYS.keepFree, 'false', false],
    [`walk/${appRow('fox')}`, WINDOWS_OFF, '["com.example.fox"]', 'never'],
    [`walk/${appRow('notes')}`, APPS_OFF, '["com.example.notes"]', 'windows'], [`walk/${appRow('chat')}`, APPS_PAGES_OFF, '["com.example.chat"]', 'windows'], ['size/extraSharp', KEYS.extraSharp, 'true', true],
  ]) {
    page.win.send({ type: 'stored', key, value });
    await until(async () => states(await page.rows())[path] === on, `${path} says ${on}`);
  }
  assert.deepEqual(page.asked('store_set'), [], 'and none of it is sent back');
});

test('a different Windows startup command leaves the switch off and says why it is unavailable', { timeout: 60000 }, async t => {
  const page = await open(t, 'Windows', { config: { startBlocked: true } });
  const [row] = (await page.rows()).computer;
  assert.deepEqual([row.on, row.off, row.hint], [false, 'Can’t start with Windows', 'Can’t start with Windows']);
  page.win.send({ type: 'startWithWindows', on: true, blocked: false });
  await until(async () => !(await page.rows()).computer[0].off, 'the conflict cleared');
  assert.equal((await page.rows()).computer[0].on, true);
});

test('starting with the computer: refused by the system, the row says what is so', { timeout: 60000 }, async t => {
  for (const starts of [false, true]) {
    const page = await open(t, 'Windows', { starts });
    page.app.fail.set_start_with_windows = true;
    await page.evaluate(`turn(['computer', 'start'], ${!starts}).catch(() => {})`);
    await sleep(100);
    assert.equal(switches(await page.rows())['computer/start'], starts);
    page.app.fail.set_start_with_windows = false;
    await page.turn('computer/start', !starts);
    await until(async () => switches(await page.rows())['computer/start'] === !starts, 'the next time it works');
    assert.equal(page.app.starts, !starts);
  }
});

// ---------- rows that depend on each other ----------
const keysOf = async (page, part) => (await page.rows())[part].map(({ key }) => key);

test('"Inside apps" off leaves just the windows in "Choose apps", and on again every app is as it was', { timeout: 60000 }, async t => {
  for (const system of ['macOS', 'Windows']) {
    const page = await open(t, system, { store: { [APPS_OFF]: '["com.example.notes"]' } }), before = (await page.rows()).walk;
    await page.turn('walk/place:apps', false);
    const windows = (await page.rows()).walk.find(row => row.key === 'apps').rows;
    assert.deepEqual(windows.map(row => [row.options.map(([id]) => id), row.now, row.rows]), Array(3).fill([['windows', 'never'], 'windows', []]), system);
    await page.turn('walk/place:apps', true);
    assert.deepEqual((await page.rows()).walk, before, system);
  }
});

test('the app says which apps have nothing inside: they offer no Everywhere', { timeout: 60000 }, async t => {
  const page = await open(t, 'macOS', { config: { noInside: ['com.example.notes'] } });
  const offered = (await page.rows()).walk.find(row => row.key === 'apps').rows.map(row => [row.options.map(([id]) => id), row.now]);
  assert.deepEqual(offered, [[['windows', 'never'], 'windows'], [CHOICES, 'everywhere'], [CHOICES, 'everywhere']]);
});

test('Warp, whose terminal nobody can read, is offered with its windows alone: by the list the app hands the page', { timeout: 60000 }, async t => {
  const rust = file => readFileSync(new URL(`../src-tauri/src/${file}.rs`, import.meta.url), 'utf8');
  assert.match(rust('panel'), /^ +no_inside: crate::places::NO_INSIDE,$/m, 'what the page gets');
  const noInside = rust('places').match(/^pub const NO_INSIDE: &\[&str\] = &\[(.*?)\];$/ms)[1].match(/[^",\s]+/g) ?? [];
  const apps = ['dev.warp.Warp-Stable', 'dev.warp.Warp', 'com.example.notes'], seen = JSON.stringify(apps.map(app => ({ app, name: app })));
  const page = await open(t, 'macOS', { config: { noInside }, store: { [APPS_SEEN]: seen } });
  const offered = (await page.rows()).walk.find(row => row.key === 'apps').rows.map(row => [row.label, row.options.map(([id]) => id), row.now]);
  assert.deepEqual(offered, [[apps[0], ['windows', 'never'], 'windows'], [apps[1], ['windows', 'never'], 'windows'], [apps[2], CHOICES, 'everywhere']]);
});

test('"Choose apps" says how the choices in it stand', { timeout: 60000 }, async t => {
  const page = await open(t, 'Windows', { config: { pagesOn } }), says = async () => (await page.rows()).walk.find(({ key }) => key === 'apps').says;
  const all = await says();
  await page.turn(`walk/${appRow('notes')}`, 'never');
  assert.match(await says(), /^1\b/);
  await page.turn(`walk/${appRow('fox')}`, 'windows');
  await page.turn(`walk/${appRow('chat')}`, 'never');
  assert.match(await says(), /^3\b/);
  for (const app of ['notes', 'fox', 'chat']) await page.turn(`walk/${appRow(app)}`, 'everywhere');
  assert.equal(await says(), all);
});

test('while no app was seen there is nothing to choose, and the row says so or is not there', { timeout: 60000 }, async t => {
  const page = await open(t, 'Windows', { store: { [APPS_SEEN]: '[]' } }), row = (await page.rows()).walk.find(({ key }) => key === 'apps');
  assert.ok(!row || row.rows.length || words(row.off), JSON.stringify(row));
  page.win.send({ type: 'stored', key: APPS_SEEN, value: JSON.stringify(SEEN) });
  await until(async () => (await keysOf(page, 'walk')).includes('apps'), 'it comes with the first app');
});

test('macOS: with the permission taken away the icons, windows and permission stay, and with it they come back', { timeout: 60000 }, async t => {
  const page = await open(t, 'macOS'), all = await keysOf(page, 'walk');
  // (A row is asked about the permission only while it can be seen.)
  await page.evaluate(`__companions.panel.openApp('places') && 0`);
  page.app.config.accessibility = false;
  await until(async () => (await keysOf(page, 'walk')).length < all.length, 'the page hears of it');
  assert.deepEqual(await keysOf(page, 'walk'), ['fullscreen', 'place:icons', 'place:windows', 'apps', 'keepFree', 'accessibility']);
  page.app.config.accessibility = true;
  await until(async () => (await keysOf(page, 'walk')).length === all.length, 'and that it is given again');
  assert.deepEqual(await keysOf(page, 'walk'), all);
});

test('macOS: the row for the pictures on the desktop is there only with the icons', { timeout: 60000 }, async t => {
  const page = await open(t, 'macOS', { store: { [PLACES.icons]: 'false' } });
  assert.ok(!(await keysOf(page, 'walk')).includes('pictures'));
  await page.turn('walk/place:icons', true);
  assert.ok((await keysOf(page, 'walk')).includes('pictures'));
});

// ---------- hiding everyone ----------
const isHidden = page => page.evaluate('given.everyone.hidden()');
// The start of a request that waits in the app. `open()` lets it through.
function hold(page, command) {
  let through;
  page.app.gates[command] = new Promise(done => { through = done; });
  return { open() { delete page.app.gates[command]; through(); } };
}

test('everyone is hidden and shown from the page, and it follows the tray too', { timeout: 60000 }, async t => {
  const page = await open(t, 'macOS');
  assert.equal(await isHidden(page), false);
  for (const on of [true, false]) {
    assert.equal(await page.evaluate(`hide(${on})`), 'done');
    assert.deepEqual([await isHidden(page), page.app.hidden], [on, on]);
  }
  assert.deepEqual(page.asked('set_hidden').map(({ from, args }) => [from, args]), [['settings', { on: true }], ['settings', { on: false }]]);
  for (const on of [true, false, true]) {
    page.app.hide(on);
    await until(async () => await isHidden(page) === on, `the tray: ${on}`);
  }
  assert.equal(page.asked('set_hidden').length, 2, 'and asks for nothing then');
});

test('a page that opens while everyone is hidden knows it', { timeout: 60000 }, async t => {
  assert.equal(await isHidden(await open(t, 'macOS', { hidden: true })), true);
});

test('the same twice changes nothing', { timeout: 60000 }, async t => {
  for (const on of [true, false]) {
    const page = await open(t, 'macOS', { hidden: on });
    assert.deepEqual(await page.evaluate(`Promise.all([hide(${on}), hide(${on})])`), ['done', 'done']);
    assert.deepEqual([await isHidden(page), page.app.hidden], [on, on]);
    assert.equal(await page.evaluate(`hide(${!on}).then(() => hide(${!on}))`), 'done');
    assert.deepEqual([await isHidden(page), page.app.hidden], [!on, !on]);
  }
});

test('refused, everyone is as before', { timeout: 60000 }, async t => {
  for (const was of [false, true]) {
    const page = await open(t, 'macOS', { hidden: was });
    page.app.fail.set_hidden = 1;
    assert.equal(await page.evaluate(`hide(${!was})`), 'refused');
    assert.deepEqual([await isHidden(page), page.app.hidden], [was, was]);
    assert.equal(await page.evaluate(`hide(${!was})`), 'done', 'and the next time it works');
    assert.equal(await isHidden(page), !was);
  }
});

test('refused while the tray did it meanwhile: what the app said last counts', { timeout: 60000 }, async t => {
  for (const was of [false, true]) {
    const page = await open(t, 'macOS', { hidden: was }), gate = hold(page, 'set_hidden');
    page.app.fail.set_hidden = 1;
    await page.evaluate(`{ window.answer = hide(${!was}); 0; }`);
    await until(() => page.asked('set_hidden').length === 1, 'the page has asked');
    page.app.hide(!was);
    await sleep(50);
    gate.open();
    assert.equal(await page.evaluate('answer'), 'refused');
    assert.deepEqual([page.app.hidden, await isHidden(page)], [!was, !was]);
  }
});

test('the page, the tray and refusals in any order: in the end the page says what the app says', { timeout: 60000 }, async t => {
  let seed = 7;
  const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const page = await open(t, 'macOS');
  for (let round = 1; round <= 40; round++) {
    const did = [], gate = next() < 0.5 ? hold(page, 'set_hidden') : null;
    page.app.eventsLate = next() < 0.3;
    page.app.fail.set_hidden = next() < 0.5 ? 1 + Math.floor(next() * 2) : 0;
    did.push(`${gate ? 'answers wait, ' : ''}${page.app.eventsLate ? 'events late, ' : ''}${page.app.fail.set_hidden} refused, ${page.app.hidden} before`);
    await page.evaluate('{ window.answers = []; }');
    for (let step = 1 + Math.floor(next() * 4); step > 0; step--) {
      const on = next() < 0.5;
      if (next() < 0.6) { did.push(`page ${on}`); await page.evaluate(`{ answers.push(hide(${on})); }`); }
      else { did.push(`tray ${on}`); page.app.hide(on); }
      if (next() < 0.4) await sleep(20);
    }
    gate?.open();
    await page.evaluate('Promise.all(answers).then(() => 0)');
    await sleep(page.app.eventsLate ? 100 : 25);
    page.app.fail.set_hidden = 0;
    assert.equal(await isHidden(page), page.app.hidden, `round ${round}: ${did.join(', ')}`);
  }
});

// ---------- looking for a newer version ----------
const look = page => page.evaluate(`press(['about', 'version'])`);
// Which unrecognized answers of the app are shown as an unknown answer.
async function wrongly(page, answers) {
  const wrong = {};
  for (const answer of answers) {
    page.app.newer = answer;
    const says = await look(page);
    if (says !== TEXTS['settings.unknown']) wrong[JSON.stringify(answer)] = says ?? null;
  }
  return wrong;
}

test('Settings answers regularly with the current page number even while idle', { timeout: 60000 }, async t => {
  const page = await open(t, 'Windows');
  const answers = () => page.asked('page_alive').map(call => call.args);
  await until(() => answers().length >= 2, 'two answers');
  assert.deepEqual(answers().slice(0, 2), Array(2).fill({ page: 1, world: null }));
  await page.win.close();
  await page.app.openSettings();
  await until(() => answers().some(answer => answer.page === 2), 'the new page answers');
});

test('the answers about a newer version come through, and nothing but the question goes to the app', { timeout: 60000 }, async t => {
  const page = await open(t, 'macOS');
  await sleep(100);
  const { length } = page.app.asked;
  const answers = [
    ['newest', TEXTS['settings.newest']],
    ['newer', TEXTS['settings.newer']],
    ['system', 'The update needs a newer system'],
    ['computer', 'The update isn’t for this computer'],
    ['unknown', TEXTS['settings.unknown']],
    ['newest', TEXTS['settings.newest']],
  ];
  for (const [answer, says] of answers) {
    page.app.newer = answer;
    assert.equal(await look(page), says);
  }
  const asked = page.app.asked.slice(length).filter(({ command }) => !/_state$/.test(command) && command !== 'page_alive');
  assert.deepEqual(asked.map(({ from, command, args }) => [from, command, args]), Array(answers.length).fill(['settings', 'check_for_updates', {}]));
});

test("anything else, or an error, is \"couldn't check\"", { timeout: 60000 }, async t => {
  const page = await open(t, 'macOS');
  assert.deepEqual(await wrongly(page, ['', null, 0, 1, true, false, 'Newest', 'newer ', 'up to date', {}, { newer: true }, [], 'newer'.repeat(5000)]), {});
  page.app.newer = 'newer';
  page.app.fail.check_for_updates = 1;
  assert.equal(await look(page), TEXTS['settings.unknown'], 'refused');
  assert.equal(await look(page), TEXTS['settings.newer'], 'and the next time it hears the answer');
});

test('an unrecognized word or a wrapped answer is unknown', { timeout: 60000 }, async t => {
  assert.deepEqual(await wrongly(await open(t, 'macOS'), ['constructor', 'toString', '__proto__', ['newer']]), {});
});

test('two questions at once both get an answer, however late it comes', { timeout: 60000 }, async t => {
  const page = await open(t, 'macOS'), gate = hold(page, 'check_for_updates');
  await page.evaluate(`{ window.both = Promise.all([press(['about', 'version']), press(['about', 'version'])]); 0; }`);
  await sleep(1200);
  page.app.newer = 'newer';
  gate.open();
  assert.deepEqual(await page.evaluate('both'), Array(2).fill(TEXTS['settings.newer']));
});

// ---------- whose click opens the settings, in the page ----------
test("whose click opens the settings: the page knows who is there, and the app has every choice", { timeout: 60000 }, async t => {
  const page = await open(t, 'macOS', { store: { [CLICK_OPENS + 'clippy']: 'true', [CLICK_OPENS + 'my-000000000001']: 'true', [CLICK_OPENS + '__proto__']: 'true' } });
  const opens = what => page.evaluate(`given.opens.${what}`), before = await page.evaluate('window.before = given.opens.saved()');
  assert.deepEqual([before.rule, await opens('saved().own.clippy'), await opens(`saved().own['my-000000000001']`)], ['', true, true], 'also of one that is deleted for the moment');
  assert.deepEqual([await opens(`of('bit')`), await opens(`of('clippy')`), await opens(`of('tux')`)], [true, true, false]);
  await opens('all(false)');
  await until(() => page.app.kept.store[CLICK_RULE] === 'none' && page.app.kept.store[CLICK_OPENS + 'clippy'] === '', 'the app has it');
  assert.deepEqual([await opens(`of('bit')`), await opens(`of('clippy')`)], [false, false]);
  await page.evaluate('given.opens.restore(before)');
  assert.deepEqual([await opens('saved()'), await opens(`of('bit')`), await opens(`of('clippy')`), await opens(`of('my-000000000001')`)], [before, true, true, true]);
  await until(() => page.app.kept.store[CLICK_RULE] === '' && page.app.kept.store[CLICK_OPENS + 'clippy'] === 'true', 'and what was put back');
  page.win.send({ type: 'stored', key: CLICK_RULE, value: 'all' });
  await until(() => opens(`of('tux')`), 'another page chose it for all');
});
