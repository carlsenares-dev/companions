// What the app gives the menu to set (app/menu-rows.js): each row says what is so when it's asked for, and none is there that has
// no use at that moment. And hiding everyone, whoever does it.
import '../../tools/lib/pretend-page.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STRINGS, t } from '../../ui/strings.js';
import { createChanges } from '../../ui/menu/changes.js';
import { createHistory } from '../../ui/menu/history.js';
import { hiding, menuRows } from '../app/menu-rows.js';
import { createStore, WINDOWS_OFF, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN, KEYS, PLACES } from '../app/store.js';

const settle = () => new Promise(resolve => setTimeout(resolve, 0));
const keys = rows => rows.map(row => row.key), labels = rows => rows.map(row => row.label);
const SEEN = JSON.stringify([{ app: 'com.example.Mail', name: 'Mail' }, { app: 'com.example.web', name: 'Web', web: 'browser' }, { app: 'com.example.chat', name: 'Chat', web: 'page' }]);

// The app's rows on a Mac where everything is there; `now` is what a test changes meanwhile.
function host(values = {}, more = {}) {
  const sent = [], now = { starts: false, fine: true, given: true };
  const store = createStore({ values, send: async (...change) => { sent.push(change); } });
  const rows = menuRows({ text: t, language: () => 'en', store, dock: true, places: true, overFullScreen: true, isFine: () => now.fine, start: { on: () => now.starts, async set(on) { now.starts = on; } },
    access: { given: () => now.given, element: 'the permission' }, pictures: 'the pictures', icon: (app, name) => `icon of ${app} ${name}`,
    version: () => ({ key: 'version', label: 'the version' }), licenses: () => { now.licenses = true; }, ...more });
  const walk = key => rows.walk().find(row => row.key === key), inside = key => walk('apps').rows().find(row => row.key === key);
  return { rows, now, store, sent, walk, inside };
}

test('outside choices stay available without Accessibility or Inside apps, and Windows remembers both', () => {
  const { now, walk, inside, store } = host({ [APPS_SEEN]: SEEN, [APPS_OFF]: '["com.example.mail"]' });
  const mail = () => inside('window:com.example.mail');
  assert.equal(walk('place:windows')?.label, 'Windows');
  assert.equal(mail().rows()[0].label, 'Inside Mail');
  assert.equal(mail().rows()[0].on, false);
  now.given = false;
  assert.equal(walk('place:apps'), undefined);
  assert.deepEqual(mail().rows(), []);
  mail().set(false);
  now.given = true;
  walk('place:apps').set(false);
  assert.equal(mail().on, false);
  assert.deepEqual(inside('window:com.example.web').rows(), []);
  walk('place:windows').set(false);
  assert.deepEqual([walk('apps'), walk('place:apps')], [undefined, undefined]);
  walk('place:windows').set(true);
  assert.deepEqual([walk('place:apps').on, mail().on, store.appOn('com.example.mail')], [false, false, false]);
});

test('each switch says what is so when it is asked for, and sets that and nothing else', async () => {
  const { rows, sent, store, now } = host({ [PLACES.taskbar]: 'false' });
  const switches = () => [...rows.computer(), ...rows.walk(), ...rows.size()].filter(row => row.set);
  assert.deepEqual(switches().map(row => [row.key, row.on]), [['start', false], ['fullscreen', false], ['bigAttacks', true], ['place:icons', true], ['place:taskbar', false], ['place:windows', true], ['place:apps', true], ['place:byHand', true], ['extraSharp', false]]);
  const wrote = { start: null, fullscreen: KEYS.overFullScreen, bigAttacks: KEYS.bigAttacksOver, 'place:icons': PLACES.icons, 'place:taskbar': PLACES.taskbar, 'place:windows': PLACES.windows, 'place:apps': PLACES.apps, 'place:byHand': PLACES.byHand, extraSharp: KEYS.extraSharp };
  for (const { key } of switches()) {
    const old = switches().find(row => row.key === key), was = old.on;
    await old.set(!was);
    assert.deepEqual([switches().find(row => row.key === key).on, old.on], [!was, was], `${key}: the next one asked for says it`);
    await settle();
    assert.deepEqual(sent.splice(0), wrote[key] ? [[wrote[key], String(!was)]] : [], key);
    await switches().find(row => row.key === key).set(was);
    await settle();
    sent.length = 0;
  }
  // Switched somewhere else.
  now.starts = true;
  store.apply(KEYS.overFullScreen, 'true');
  store.apply(KEYS.bigAttacksOver, 'false');
  assert.deepEqual(rows.computer().map(row => row.on), [true, true, false]);
});

test('a row that has no use at the moment is not there', () => {
  const { rows, now, store } = host();
  assert.deepEqual(keys(rows.walk()), ['place:icons', 'place:taskbar', 'place:windows', 'place:apps', 'apps', 'place:byHand', 'accessibility', 'pictures']);
  now.given = false;
  assert.deepEqual(keys(rows.walk()), ['place:icons', 'place:windows', 'apps', 'accessibility']);
  now.given = true;
  store.setPlace('icons', false);
  store.setPlace('apps', false);
  assert.deepEqual(keys(rows.walk()), ['place:icons', 'place:taskbar', 'place:windows', 'place:apps', 'apps', 'place:byHand', 'accessibility']);
  assert.deepEqual([rows.walk().at(-1).element, rows.size().length], ['the permission', 1]);
  now.fine = false;
  assert.deepEqual(rows.size(), []);
});

test('the places nobody goes to by themselves say so: it’s where somebody puts them', () => {
  const [byHand] = host().rows.walk().filter(row => row.key === 'place:byHand');
  assert.deepEqual([byHand.label, byHand.hint], [STRINGS.placeByHand, STRINGS.placeByHandIs]);
});

test('Windows and a system without places have their own rows, in their own words', () => {
  const windows = host({}, { dock: false, access: null, pictures: null, overFullScreen: false }).rows;
  assert.deepEqual(labels([...windows.computer(), ...windows.walk()]), ['startWindows', 'bigAttacksOver', 'placeIcons', 'placeTaskbar', 'placeWindows', 'placeApps', 'chooseApps', 'placeByHand'].map(key => STRINGS[key]));
  const { rows } = host();
  assert.deepEqual(labels([...rows.computer(), ...rows.walk()]), ['startMac', 'overFullScreen', 'bigAttacksOver', 'placeIconsMac', 'placeDock', 'placeWindows', 'placeApps', 'chooseApps', 'placeByHand'].map(key => STRINGS[key]).concat(undefined, undefined));
  const linux = host({}, { dock: false, access: null, pictures: null, overFullScreen: false, places: false }).rows;
  assert.deepEqual([linux.walk(), labels(linux.computer())], [[], [STRINGS.startMac]], 'nothing on Linux says “Windows”, and where no window is known, none can be in front of an attack');
});

test('the closed line of the apps says of which they are left out, by their windows or by what is in them, the latter only while they go inside apps', () => {
  const says = values => host(values).walk('apps').says;
  const seen = names => JSON.stringify(names.map(name => ({ app: name, name })));
  assert.equal(says({ [APPS_SEEN]: seen(['Mail', 'Notes']) }), 'All');
  assert.equal(says({ [APPS_SEEN]: SEEN, [WINDOWS_OFF]: '["com.example.mail"]', [APPS_PAGES]: '["com.example.chat"]' }), 'Not in Mail');
  assert.equal(says({ [APPS_SEEN]: SEEN, [APPS_OFF]: '["com.example.mail"]', [APPS_PAGES]: '["com.example.chat"]' }), 'Not in Mail');
  assert.equal(says({ [APPS_SEEN]: SEEN, [APPS_OFF]: '["com.example.mail"]' }), 'Not in Mail and Chat', 'one whose page is off is one they stay out of');
  assert.equal(says({ [APPS_SEEN]: SEEN, [APPS_OFF]: '["com.example.mail"]', [WINDOWS_OFF]: '["com.example.mail"]', [APPS_PAGES]: '["com.example.chat"]' }), 'Not in Mail', 'once, whatever of it is off');
  assert.equal(says({ [APPS_SEEN]: SEEN, [APPS_OFF]: '["com.example.mail"]', [PLACES.apps]: 'false' }), 'All', 'nothing is said of what is in them while they go into none');
  assert.equal(says({ [APPS_SEEN]: seen(['A', 'B', 'C', 'D', 'E']), [WINDOWS_OFF]: '["a", "b", "c", "d"]' }), '1 of 5 on');
  assert.equal(says({ [APPS_SEEN]: seen(['A', 'B', 'C', 'D', 'E']), [WINDOWS_OFF]: '["a", "b"]', [APPS_OFF]: '["b", "c", "d"]' }), '1 of 5 on');
  const none = host().walk('apps');
  assert.deepEqual([none.says, none.off, none.hint, none.rows()], [null, STRINGS.windowAppsNone, STRINGS.windowAppsNone, []], 'closed until there is one, and says why');
});

test('each app has its icon and its switch, a browser one more for its pages, and what reading costs stands where it is chosen', async () => {
  const { walk, inside: outside, store, sent } = host({ [APPS_SEEN]: SEEN });
  const list = () => walk('apps').rows(), inside = key => outside(key.replace('app:', 'window:')).rows()[0];
  assert.deepEqual(list().map(({ key, label, icon, on, hint }) => [key, label, icon, on, hint]), [
    ['window:com.example.mail', 'Mail', 'icon of com.example.Mail Mail', true, undefined],
    ['window:com.example.web', 'Web', 'icon of com.example.web Web', true, undefined],
    ['window:com.example.chat', 'Chat', 'icon of com.example.chat Chat', true, undefined],
  ]);
  assert.equal(inside('app:com.example.chat').hint, STRINGS.costPage);
  const pages = () => inside('app:com.example.web').rows()[0];
  assert.deepEqual([list().map(row => typeof row.rows()[0].rows), pages().key, pages().label, pages().hint, pages().on], [['undefined', 'function', 'undefined'], 'pages:com.example.web', STRINGS.itsPages, STRINGS.costBrowser, false]);
  pages().set(true);
  inside('app:com.example.mail').set(false);
  assert.deepEqual([pages().on, store.pageOn('com.example.web'), inside('app:com.example.mail').on, store.appOn('com.example.mail')], [true, true, false, false]);
  await store.allSent();
  assert.deepEqual(sent.splice(0), [[APPS_PAGES, '["com.example.web"]'], [APPS_OFF, '["com.example.mail"]']]);
  // Letting them onto the page of an app that is off lets them into the app. Keeping them off the page leaves the app as it is.
  store.setAppOn('com.example.chat', false);
  inside('app:com.example.chat').set(true);
  assert.deepEqual([inside('app:com.example.chat').on, store.appOn('com.example.chat'), store.pageOn('com.example.chat')], [true, true, true]);
  inside('app:com.example.chat').set(false);
  assert.deepEqual([inside('app:com.example.chat').on, store.appOn('com.example.chat'), store.get(APPS_PAGES_OFF)], [false, true, '["com.example.chat"]']);
});

// The menu's Undo with these rows. What an app is can turn out between a press and its Undo.
function undoing(store, rows) {
  const history = createHistory(), said = [];
  const runtime = { inspect: { all: {} } }, does = createChanges({ runtime, around: { everyone: {} }, history, say: text => said.push(text), redraw: () => history.observe() });
  const all = list => list.flatMap(row => [row, ...(row.rows ? all(row.rows()) : [])]), row = key => all(rows.walk()).find(one => one.key === key);
  const chosen = () => [APPS_OFF, APPS_PAGES, APPS_PAGES_OFF].map(key => JSON.parse(store.get(key) || '[]')), is = web => store.set(APPS_SEEN, JSON.stringify([{ app: 'com.example.mail', name: 'Mail', web }]));
  return { ...does, said, row, chosen, is, press: async key => { await does.setRow(() => row(key), !row(key).on); return chosen(); } };
}
test('Undo of “Inside” puts back what was chosen for the app and for its pages, whatever the app has turned out to be since', async () => {
  const MAIL = 'com.example.mail', APP = `app:${MAIL}`, PAGES = `pages:${MAIL}`;
  for (const [first, later] of [[null, 'page'], [null, 'browser'], ['page', null], ['page', 'browser'], ['browser', 'page'], ['page', 'page']]) for (const off of [[MAIL], []]) for (const page of [null, false, true]) {
    const what = JSON.stringify([first, later, off, page]);
    const { store, rows } = host({ [APPS_OFF]: JSON.stringify(off), [APPS_PAGES]: JSON.stringify(page === true ? [MAIL] : []), [APPS_PAGES_OFF]: JSON.stringify(page === false ? [MAIL] : []) });
    const menu = undoing(store, rows);
    menu.is(first);
    const before = menu.chosen(), after = await menu.press(APP);
    menu.is(later);
    await menu.undo();
    assert.deepEqual(menu.chosen(), before, `${what}: as it was`);
    await menu.redo();
    assert.deepEqual([menu.chosen(), menu.said], [after, [t('frame.undone', { what: 'Inside Mail' }), t('frame.redone', { what: 'Inside Mail' })]], `${what}: and again`);
  }
  // Its pages are a switch of their own in a browser, and go back to what its engine says.
  const { store, rows } = host({ [APPS_OFF]: JSON.stringify([MAIL]) }), menu = undoing(store, rows);
  menu.is('browser');
  const states = [menu.chosen()];
  for (const key of [APP, PAGES, PAGES]) states.push(await menu.press(key));
  assert.deepEqual(states, [[[MAIL], [], []], [[], [], []], [[], [MAIL], []], [[], [], [MAIL]]]);
  for (const want of states.slice(0, -1).toReversed()) { await menu.undo(); assert.deepEqual(menu.chosen(), want); }
  for (const want of states.slice(1)) { await menu.redo(); assert.deepEqual(menu.chosen(), want); }
});

test('about the app: the version as the menu says it, and the licenses', async () => {
  const { rows, now } = host(), [version, licenses] = rows.about();
  assert.deepEqual([version, licenses.key, licenses.label, licenses.text, licenses.hint], [{ key: 'version', label: 'the version' }, 'licenses', STRINGS.licenses, STRINGS['settings.open'], STRINGS.licensesHint]);
  assert.equal(now.licenses, undefined, 'shown when it is pressed');
  await licenses.go();
  assert.equal(now.licenses, true);
});

test('hidden is what was asked for as soon as it is sent, and what the app says after that', async () => {
  const asked = [], answers = [];
  const everyone = hiding({ isNow: false, ask: on => { asked.push(on); return new Promise((ok, fail) => answers.push({ ok, fail })); } });
  const first = everyone.hide(true), second = everyone.hide(false);
  await settle();
  assert.deepEqual([asked, everyone.hidden()], [[true], true], 'one after the other');
  everyone.heard(true);
  answers[0].ok();
  await first;
  await settle();
  assert.deepEqual([asked, everyone.hidden()], [[true, false], false]);
  everyone.heard(false);
  answers[1].ok();
  await second;
  everyone.heard(true);
  assert.equal(everyone.hidden(), true, 'from the tray');
});

test('an app that could not hide them says so, and it is as it was', async () => {
  let works = false;
  const everyone = hiding({ isNow: false, async ask() { if (!works) throw new Error('refused'); } });
  await assert.rejects(everyone.hide(true), /refused/);
  assert.equal(everyone.hidden(), false);
  works = true;
  await everyone.hide(true);
  assert.equal(everyone.hidden(), true, 'and the next one is asked for all the same');
  await everyone.settled();
});
