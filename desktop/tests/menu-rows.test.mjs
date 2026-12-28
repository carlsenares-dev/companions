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
  const rows = menuRows({ text: t, language: () => 'en', store, dock: true, places: true, noInside: ['com.example.term'], overFullScreen: true, isFine: () => now.fine, start: { on: () => now.starts, async set(on) { now.starts = on; } },
    access: { given: () => now.given, element: 'the permission' }, pictures: 'the pictures', icon: (app, name) => `icon of ${app} ${name}`,
    version: () => ({ key: 'version', label: 'the version' }), licenses: () => { now.licenses = true; }, ...more });
  const walk = key => rows.walk().find(row => row.key === key), inside = key => walk('apps').rows().find(row => row.key === key);
  return { rows, now, store, sent, walk, inside };
}

test('an app’s choice stays without Accessibility, Inside apps or Windows, without the one for its inside, and none of them forgets it', () => {
  const { now, walk, inside } = host({ [APPS_SEEN]: SEEN, [APPS_OFF]: '["com.example.mail"]' });
  const all = () => ['mail', 'web', 'chat'].map(name => inside(`window:com.example.${name}`)).map(row => [row.options.length, row.now, row.rows().length]);
  const three = [[3, 'windows', 0], [3, 'everywhere', 1], [3, 'windows', 0]], two = Array(3).fill([2, 'windows', 0]);
  assert.deepEqual(all(), three);
  now.given = false;
  assert.deepEqual([walk('place:apps'), all()], [undefined, two]);
  now.given = true;
  for (const place of ['place:apps', 'place:windows']) {
    walk(place).set(false);
    assert.deepEqual(all(), two, place);
    walk(place).set(true);
    assert.deepEqual(all(), three, place);
  }
  walk('place:windows').set(false);
  assert.deepEqual([walk('place:apps'), walk('apps').says], [undefined, null], 'nothing is said to be on while windows are off');
  inside('window:com.example.web').set('never');
  assert.deepEqual([walk('apps').says, inside('window:com.example.web').now], ['Not in Web', 'never'], 'and never is still there to choose: it counts in full screen');
});

test('each switch says what is so when it is asked for, and sets that and nothing else', async () => {
  const { rows, sent, store, now } = host({ [PLACES.taskbar]: 'false' });
  const switches = () => [...rows.computer(), ...rows.walk(), ...rows.size()].filter(row => row.set);
  assert.deepEqual(switches().map(row => [row.key, row.on]), [['start', false], ['bigAttacks', true], ['fullscreen', false], ['place:icons', true], ['place:taskbar', false], ['place:windows', true], ['place:apps', true], ['place:byHand', true], ['extraSharp', false]]);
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
  assert.deepEqual([...rows.computer(), rows.walk()[0]].map(row => row.on), [true, false, true]);
});

test('a row that has no use at the moment is not there', () => {
  const { rows, now, store } = host();
  assert.deepEqual(keys(rows.walk()), ['fullscreen', 'place:icons', 'place:taskbar', 'place:windows', 'place:apps', 'apps', 'place:byHand', 'accessibility', 'pictures']);
  now.given = false;
  assert.deepEqual(keys(rows.walk()), ['fullscreen', 'place:icons', 'place:windows', 'apps', 'accessibility']);
  now.given = true;
  store.setPlace('icons', false);
  store.setPlace('apps', false);
  assert.deepEqual(keys(rows.walk()), ['fullscreen', 'place:icons', 'place:taskbar', 'place:windows', 'place:apps', 'apps', 'place:byHand', 'accessibility']);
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
  assert.deepEqual(labels([...rows.computer(), ...rows.walk()]), ['startMac', 'bigAttacksOver', 'overFullScreen', 'placeIconsMac', 'placeDock', 'placeWindows', 'placeApps', 'chooseApps', 'placeByHand'].map(key => STRINGS[key]).concat(undefined, undefined));
  const linux = host({}, { dock: false, access: null, pictures: null, overFullScreen: false, places: false }).rows;
  assert.deepEqual([linux.walk(), labels(linux.computer())], [[], [STRINGS.startMac]], 'nothing on Linux says “Windows”, and where no window is known, none can be in front of an attack');
  const full = host({}, { dock: false, access: null, pictures: null, places: false }).rows;
  assert.deepEqual([labels(full.walk()), labels(full.computer())], [[STRINGS.overFullScreen], [STRINGS.startMac]], 'a system with a choice about full screen and no places has that one there');
});

test('the closed line of the apps says for which less is chosen than there is', () => {
  const says = values => host(values).walk('apps').says;
  const seen = names => JSON.stringify(names.map(name => ({ app: name, name })));
  const CHAT_ON = { [APPS_SEEN]: SEEN, [APPS_PAGES]: '["com.example.chat"]' }, FIVE = { [APPS_SEEN]: seen(['A', 'B', 'C', 'D', 'E']) };
  assert.equal(says({ [APPS_SEEN]: seen(['Mail', 'Notes']) }), 'All');
  assert.equal(says({ ...CHAT_ON, [WINDOWS_OFF]: '["com.example.mail"]' }), 'Not in Mail');
  assert.equal(says({ ...CHAT_ON, [APPS_OFF]: '["com.example.mail"]' }), 'Not in Mail');
  assert.equal(says({ [APPS_SEEN]: SEEN, [APPS_OFF]: '["com.example.mail"]' }), 'Not in Mail and Chat', 'one whose page is off is one they stay out of');
  assert.equal(says({ ...CHAT_ON, [APPS_OFF]: '["com.example.mail"]', [WINDOWS_OFF]: '["com.example.mail"]' }), 'Not in Mail', 'once, whatever of it is off');
  assert.equal(says({ [APPS_SEEN]: SEEN, [APPS_OFF]: '["com.example.mail"]', [PLACES.apps]: 'false' }), 'All', 'nothing is said of what is in them while they go into none');
  assert.equal(says({ [APPS_SEEN]: seen(['com.example.Term']) }), 'All', 'one that has nothing inside has all there is');
  assert.equal(says({ ...FIVE, [WINDOWS_OFF]: '["a", "b", "c"]' }), 'Not in A, B, and C');
  assert.equal(says({ ...FIVE, [WINDOWS_OFF]: '["a", "b", "c", "d"]' }), 'Not in 4 apps');
  assert.equal(says({ ...FIVE, [WINDOWS_OFF]: '["a", "b"]', [APPS_OFF]: '["b", "c", "d"]' }), 'Not in 4 apps');
  const none = host().walk('apps');
  assert.deepEqual([none.says, none.off, none.hint, none.rows()], [null, STRINGS.windowAppsNone, STRINGS.windowAppsNone, []], 'closed until there is one, and says why');
});

// ---------- one choice for each app ----------
const MAIL = 'com.example.mail', OFFERED = ['everywhere', 'windows', 'never'];
// What the four lists say of that app: its windows are off, its inside is off, and what was chosen for its page.
const lists = ({ window = false, inside = false, page = null, web }) => ({ [APPS_SEEN]: JSON.stringify([{ app: MAIL, name: 'Mail', web }]), ...Object.fromEntries(
  [[WINDOWS_OFF, window], [APPS_OFF, inside], [APPS_PAGES, page === true], [APPS_PAGES_OFF, page === false]].map(([key, isIn]) => [key, JSON.stringify(isIn ? ['com.example.other', MAIL] : ['com.example.other'])])) });
const listed = store => {
  const has = key => JSON.parse(store.get(key)).includes(MAIL);
  return { window: has(WINDOWS_OFF), inside: has(APPS_OFF), page: has(APPS_PAGES) ? true : has(APPS_PAGES_OFF) ? false : null };
};
const SAVED = [null, 'browser', 'page'].flatMap(web => [false, true].flatMap(window => [false, true].flatMap(inside => [null, true, false].map(page => ({ web, window, inside, page })))));

test('an app’s choice is read from every list that can be saved, and goes back into them as an older version reads them', () => {
  for (const was of SAVED) for (const to of OFFERED) {
    const { store, inside } = host(lists(was)), row = () => inside(`window:${MAIL}`), { web, ...before } = was, what = JSON.stringify([was, to]);
    assert.deepEqual(row().options.map(([id, name]) => [id, name]), [['everywhere', 'Everywhere'], ['windows', 'Only its windows'], ['never', 'Never']]);
    assert.equal(row().now, was.window ? 'never' : was.inside || (web === 'page' && was.page !== true) ? 'windows' : 'everywhere', what);
    row().set(to);
    assert.equal(row().now, to, what);
    assert.deepEqual(listed(store), { everywhere: { window: false, inside: false, page: web === 'page' ? true : was.page }, windows: { window: false, inside: true, page: was.page }, never: { ...before, window: true } }[to], what);
    for (const key of [WINDOWS_OFF, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF]) assert.ok(JSON.parse(store.get(key)).includes('com.example.other'), `${what}: others stay in ${key}`);
  }
});

test('where nobody goes inside an app, it is its windows or never, and what was chosen for its inside waits', () => {
  const nowhere = { 'Inside apps off': [{ [PLACES.apps]: 'false' }], 'Windows off': [{ [PLACES.windows]: 'false' }], 'no permission': [{}, { access: { given: () => false, element: '' } }], 'nothing inside': [{}, { noInside: [MAIL] }] };
  for (const [why, [values, more]] of Object.entries(nowhere)) for (const was of SAVED) for (const to of ['windows', 'never']) {
    const { store, inside } = host({ ...lists(was), ...values }, more), row = () => inside(`window:${MAIL}`), { web, ...before } = was, what = JSON.stringify([why, was, to]);
    assert.deepEqual([row().options.map(([id, name]) => [id, name]), row().now, row().rows()], [[['windows', 'Its windows'], ['never', 'Never']], was.window ? 'never' : 'windows', []], what);
    row().set(to);
    assert.deepEqual([row().now, listed(store)], [to, { ...before, window: to === 'never' }], what);
  }
});

test('each app has its icon, a browser everywhere a switch for its pages, and what a page costs stands where it is chosen', async () => {
  const { walk, inside, store, sent } = host({ [APPS_SEEN]: SEEN });
  assert.deepEqual(walk('apps').rows().map(({ key, label, icon, now, hint }) => [key, label, icon, now, hint]), [
    ['window:com.example.mail', 'Mail', 'icon of com.example.Mail Mail', 'everywhere', undefined],
    ['window:com.example.web', 'Web', 'icon of com.example.web Web', 'everywhere', undefined],
    ['window:com.example.chat', 'Chat', 'icon of com.example.chat Chat', 'windows', undefined],
  ]);
  const costs = ['mail', 'web', 'chat'].map(name => inside(`window:com.example.${name}`).options.map(([, , cost]) => cost ?? null));
  assert.deepEqual(costs, [[null, null, null], [null, null, null], [STRINGS.costPage, null, null]]);
  const web = () => inside('window:com.example.web'), pages = () => web().rows();
  assert.deepEqual(pages().map(({ key, label, hint, on }) => [key, label, hint, on]), [['pages:com.example.web', STRINGS.itsPages, STRINGS.costBrowser, false]]);
  pages()[0].set(true);
  inside('window:com.example.mail').set('windows');
  assert.deepEqual([pages()[0].on, store.pageOn('com.example.web'), store.appOn('com.example.mail'), inside('window:com.example.mail').rows()], [true, true, false, []]);
  await store.allSent();
  assert.deepEqual(sent.splice(0), [[APPS_PAGES, '["com.example.web"]'], [APPS_OFF, '["com.example.mail"]']], 'one list for one choice');
  for (const to of ['windows', 'never']) {
    web().set(to);
    assert.deepEqual([pages(), store.pageOn('com.example.web')], [[], true], `${to}: its pages wait`);
  }
});

// The menu's Undo with these rows. What an app is can turn out between a press and its Undo.
function undoing(store, rows) {
  const history = createHistory(), said = [];
  const runtime = { inspect: { all: {} } }, does = createChanges({ runtime, around: { everyone: {} }, history, say: text => said.push(text), redraw: () => history.observe() });
  const all = list => list.flatMap(row => [row, ...(row.rows ? all(row.rows()) : [])]), row = key => all(rows.walk()).find(one => one.key === key);
  const is = web => store.set(APPS_SEEN, JSON.stringify(web === 'gone' ? [] : [{ app: MAIL, name: 'Mail', web }]));
  return { ...does, said, row, is, press: async (key, to = !row(key).on) => { await does.setRow(() => row(key), to); return listed(store); } };
}
test('Undo puts back what every list said of the app, whatever it has turned out to be since, and its row stays for that', async () => {
  for (const was of SAVED) for (const to of OFFERED) for (const later of [null, 'browser', 'page', 'gone']) {
    const { store, rows } = host(lists(was)), menu = undoing(store, rows), { web, ...before } = was, what = JSON.stringify([was, to, later]);
    if (menu.row(`window:${MAIL}`).now === to) continue;
    const after = await menu.press(`window:${MAIL}`, to);
    menu.is(later);
    assert.ok(menu.row(`window:${MAIL}`), `${what}: its row is there`);
    await menu.undo();
    assert.deepEqual(listed(store), before, `${what}: as it was`);
    await menu.redo();
    assert.deepEqual([listed(store), menu.said], [after, [t('frame.undone', { what: 'Mail' }), t('frame.redone', { what: 'Mail' })]], `${what}: and again`);
  }
});
test('a browser’s pages are an Undo step of their own, also where its choice takes their row away', async () => {
  const { store, rows } = host(lists({ web: 'browser', inside: true })), menu = undoing(store, rows), APP = `window:${MAIL}`, PAGES = `pages:${MAIL}`;
  const states = [listed(store)];
  for (const [key, to] of [[APP, 'everywhere'], [PAGES, true], [PAGES, false], [APP, 'never']]) states.push(await menu.press(key, to));
  assert.equal(menu.row(PAGES), undefined);
  assert.deepEqual(states.map(({ window, inside, page }) => [window, inside, page]), [[false, true, null], [false, false, null], [false, false, true], [false, false, false], [true, false, false]]);
  for (const want of states.slice(0, -1).toReversed()) { await menu.undo(); assert.deepEqual(listed(store), want); }
  for (const want of states.slice(1)) { await menu.redo(); assert.deepEqual(listed(store), want); }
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
