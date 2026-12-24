// Every page's view of the settings store (app/store.js): the size it starts at, whose click opens
// the settings window, "Show over full-screen apps", and where companions go.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, CLICK_OPENS, KEYS, DEFAULT_SIZE, PLACES, APPS_OFF, APPS_PAGES, APPS_SEEN } from '../app/store.js';

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

function store(values = {}) {
  const sent = [];
  const s = createStore({ values, send: async (key, value) => { sent.push([key, value]); }, clickOpensByDefault: ['clawd'] });
  return { s, sent };
}

test('the size is 3 until one is chosen, and a saved size stays', () => {
  assert.equal(DEFAULT_SIZE, 3);
  assert.equal(store().s.saved().size, 3);
  assert.equal(store({ [KEYS.size]: '5' }).s.saved().size, 5, 'a saved size wins');
  assert.equal(store({ [KEYS.size]: 'big' }).s.saved().size, 3, 'a broken one falls back');
});

test('until switched, a click opens the settings only for the companions of the first start', () => {
  const { s } = store();
  assert.equal(s.opensSettings('clawd'), true);
  assert.equal(s.opensSettings('chrome'), false);
  assert.equal(s.opensSettings('__proto__'), false);
  assert.equal(createStore({ send: async () => {} }).opensSettings('clawd'), false, 'no default list: off for everyone');
});

test("switching it is saved under the companion's own key and sent once", async () => {
  const { s, sent } = store();
  s.setOpensSettings('chrome', true);
  s.setOpensSettings('clawd', false);
  s.setOpensSettings('clawd', false);
  assert.equal(s.opensSettings('chrome'), true);
  assert.equal(s.opensSettings('clawd'), false);
  await settle();
  assert.deepEqual(sent, [[CLICK_OPENS + 'chrome', 'true'], [CLICK_OPENS + 'clawd', 'false']]);
});

test('a closing window knows when every change has gone, the waiting ones too', async () => {
  const sent = [], answers = [], problems = [];
  const s = createStore({ report: e => problems.push(e.message),
    send: (key, value) => { sent.push([key, value]); return new Promise((ok, fail) => answers.push({ ok, fail })); } });
  let gone = false;
  await s.allSent();                                       // nothing on its way: at once
  s.set('activity', 'calm');
  s.set('activity', 'lively');                             // waits for the one before it
  s.set('activity', 'still');                              // (only the latest does)
  s.set('language', 'de');
  s.allSent().then(() => { gone = true; });
  await settle();
  assert.deepEqual(sent, [['activity', 'calm'], ['language', 'de']]);
  answers[1].fail(new Error('refused'));                   // a refused one is over too
  answers[0].ok();
  await settle();
  assert.deepEqual(sent.at(-1), ['activity', 'still']);
  assert.equal(gone, false, 'the last one is still on its way');
  answers[2].ok();
  await settle();
  assert.equal(gone, true);
  assert.deepEqual(problems, ['refused']);
  await s.allSent();
});

test('it knows which settings the app did not take, until their next change goes through', async () => {
  let works = false;
  const s = createStore({ report() {}, send: async () => { if (!works) throw new Error('refused'); } });
  s.set('activity', 'calm');
  s.set('language', 'de');
  assert.deepEqual((await s.allSent()).sort(), ['activity', 'language']);
  assert.deepEqual((await s.allSent()).sort(), ['activity', 'language'], 'asked again, with nothing on its way');
  works = true;
  s.set('activity', 'still');
  assert.deepEqual(await s.allSent(), ['language']);
  s.set('language', 'fr');
  assert.deepEqual(await s.allSent(), []);
});

test("the weather's settings go to the app one after the other, the kind last", async () => {
  const sent = [], answers = [], problems = [];
  const s = createStore({ report: e => problems.push(e.message),
    send: (key, value) => { sent.push([key, value]); return new Promise((ok, fail) => answers.push({ ok, fail })); } });
  const next = async (how = 'ok') => { answers.shift()[how](new Error('refused')); await settle(); return sent.splice(0); };
  s.set('weather.started', '1'); s.set('weather', 'snow');
  s.set('activity', 'calm');
  await settle();
  assert.deepEqual(sent.splice(0), [['weather.started', '1'], ['activity', 'calm']], 'the others do not wait for it');
  s.set('weather', 'off');
  s.set('weather', 'snow'); s.set('weather.bottom', 'true'); s.set('weather.balls', 'false'); s.set('weather.often', 'often'); s.set('weather.started', '2');   // off and on again meanwhile
  let gone = false;
  s.allSent().then(() => { gone = true; });
  assert.deepEqual(await next(), [['weather.started', '2']]);
  assert.deepEqual(await next(), [], "(that was the activity's answer)");
  assert.deepEqual(await next('fail'), [['weather.often', 'often']], 'one the app refuses holds up nobody');
  assert.deepEqual(await next(), [['weather.balls', 'false']]);
  assert.deepEqual(await next(), [['weather.bottom', 'true']]);
  assert.deepEqual(await next(), [['weather', 'snow']]);
  assert.equal(gone, false);
  await next();
  assert.equal(gone, true);
  assert.deepEqual(problems, ['refused']);
});

test('the same value again is sent only when the app did not take it', async () => {
  let refuse = true;
  const sent = [], s = createStore({ report() {}, send: async (key, value) => { sent.push([key, value]); if (refuse) throw new Error('refused'); } });
  const thrown = async () => { s.storage.set('weather.hinted', 'true'); s.storage.set('weather.hinted', 'true'); await settle(); return sent.splice(0).length; };
  assert.equal(await thrown(), 1);
  assert.equal(s.get('weather.hinted'), 'true', 'kept here');
  refuse = false;
  assert.equal(await thrown(), 1);
  assert.equal(await thrown(), 0);
  assert.deepEqual(await s.allSent(), []);
});

test('weather from another page reaches the runtime as stored, always with its time, and is never sent back', async () => {
  const { s, sent } = store({ 'weather.often': 'rarely' });
  const told = [];
  s.bind({ getOptions: () => ({}), on() {}, setOptions: next => told.push(next) });
  s.apply('weather', 'snow');
  s.apply('weather.started', '1234');
  s.apply('weather.started', '1234');
  s.apply('weather.often', 'often');
  s.apply('weather.balls', 'false');
  s.apply('weather.bottom', 'true');
  s.apply('weather', 'off');
  assert.deepEqual(told.map(({ weather }) => weather), [
    { kind: 'snow', often: 'rarely', started: 0, balls: undefined, bottom: undefined },
    { kind: 'snow', often: 'rarely', started: 1234, balls: undefined, bottom: undefined },
    { kind: 'snow', often: 'often', started: 1234, balls: undefined, bottom: undefined },
    { kind: 'snow', often: 'often', started: 1234, balls: 'false', bottom: undefined },
    { kind: 'snow', often: 'often', started: 1234, balls: 'false', bottom: 'true' },
    { kind: 'off', often: 'often', started: 1234, balls: 'false', bottom: 'true' },
  ]);
  await settle();
  assert.deepEqual(sent, []);
});

test('saved values win over the default, and a change from another page applies at once', async () => {
  const { s, sent } = store({ [CLICK_OPENS + 'clawd']: 'false', [CLICK_OPENS + 'zeus']: 'true' });
  assert.equal(s.opensSettings('clawd'), false);
  assert.equal(s.opensSettings('zeus'), true);
  s.apply(CLICK_OPENS + 'chrome', 'true');
  s.apply(CLICK_OPENS + 'zeus', 'false');
  assert.equal(s.opensSettings('chrome'), true);
  assert.equal(s.opensSettings('zeus'), false);
  await settle();
  assert.deepEqual(sent, [], 'what another page changed is never sent back');
});

test('"Show over full-screen apps" follows the system\'s default until switched, then the saved value', async () => {
  const sent = [];
  const send = async (key, value) => { sent.push([key, value]); };
  assert.equal(createStore({ send, overFullScreenDefault: true }).overFullScreen(), true, 'macOS: on until switched');
  assert.equal(createStore({ send }).overFullScreen(), false, 'no default: off');
  const s = createStore({ values: { [KEYS.overFullScreen]: 'false' }, send, overFullScreenDefault: true });
  assert.equal(s.overFullScreen(), false, 'the saved value wins');
  s.setOverFullScreen(true);
  assert.equal(s.overFullScreen(), true);
  s.apply(KEYS.overFullScreen, 'false');
  assert.equal(s.overFullScreen(), false);
  await settle();
  assert.deepEqual(sent, [[KEYS.overFullScreen, 'true']]);
});

test('desktop icons, the taskbar search box and inside apps are on until switched off', async () => {
  const { s, sent } = store({ [PLACES.taskbar]: 'false', [PLACES.apps]: 'yes' });
  assert.equal(s.placeOn('icons'), true);
  assert.equal(s.placeOn('taskbar'), false);
  assert.equal(s.placeOn('apps'), true, "only 'false' switches it off");
  s.setPlace('icons', false);
  s.setPlace('taskbar', true);
  s.setPlace('taskbar', true);
  assert.equal(s.placeOn('icons'), false);
  assert.throws(() => s.placeOn('constructor'));
  assert.throws(() => s.setPlace('lines', false));
  await settle();
  assert.deepEqual(sent, [[PLACES.icons, 'false'], [PLACES.taskbar, 'true']]);
});

test('apps are switched off one by one under one key, compared without case', async () => {
  const { s, sent } = store();
  assert.equal(s.appOn('notepad.exe'), true);
  s.setAppOn('Notepad.exe', false);
  s.setAppOn('chrome.exe', false);
  s.setAppOn('NOTEPAD.EXE', false);
  assert.equal(s.appOn('notepad.EXE'), false);
  s.setAppOn('chrome.exe', true);
  assert.equal(s.appOn('chrome.exe'), true);
  await settle();
  // One change of a key at a time: the first goes out, the latest of those waiting follows.
  assert.deepEqual(sent, [[APPS_OFF, '["notepad.exe"]'], [APPS_OFF, '["notepad.exe"]']]);
  // A list that can't be read switches nothing off.
  assert.equal(store({ [APPS_OFF]: 'notepad.exe' }).s.appOn('notepad.exe'), true);
  assert.equal(store({ [APPS_OFF]: '["notepad.exe", 3, null]' }).s.appOn('notepad.exe'), false);
});

test('the list shows the apps seen, most recent first, then any switched off it no longer has', () => {
  const seen = JSON.stringify([
    { app: 'chrome.exe', name: 'Google Chrome', file: 'C:\\Apps\\chrome.exe' },
    { app: 'Notepad.exe', name: ' Notepad ' },
    { app: 'notepad.exe', name: 'twice' },
    { app: 'odd.exe' },
    { name: 'no app' },
    7,
  ]);
  const { s } = store({ [APPS_SEEN]: seen, [APPS_OFF]: '["notepad.exe", "gone.exe"]' });
  const plain = { web: null, page: false };
  assert.deepEqual(s.apps(), [
    { app: 'chrome.exe', name: 'Google Chrome', on: true, ...plain },
    { app: 'Notepad.exe', name: 'Notepad', on: false, ...plain },
    { app: 'odd.exe', name: 'odd.exe', on: true, ...plain },
    { app: 'gone.exe', name: 'gone.exe', on: false, ...plain },
  ]);
  // The app's update of the list arrives like any other change.
  s.apply(APPS_SEEN, JSON.stringify([{ app: 'explorer.exe', name: 'Windows Explorer' }]));
  assert.deepEqual(s.apps().map(a => a.app), ['explorer.exe', 'notepad.exe', 'gone.exe']);
  assert.deepEqual(store({ [APPS_SEEN]: '{bad' }).s.apps(), []);
});

test("an app's web page is off until switched on, under one key of its own", async () => {
  const seen = JSON.stringify([
    { app: 'Discord.exe', name: 'Discord', web: 'page' },
    { app: 'chrome.exe', name: 'Google Chrome', web: 'browser' },
    { app: 'notepad.exe', name: 'Notepad' },
    { app: 'odd.exe', name: 'Odd', web: 'hologram' },
  ]);
  const { s, sent } = store({ [APPS_SEEN]: seen });
  assert.deepEqual(s.apps().map(a => [a.app, a.web, a.on, a.page]), [
    ['Discord.exe', 'page', true, false],
    ['chrome.exe', 'browser', true, false],
    ['notepad.exe', null, true, false],
    ['odd.exe', null, true, false],
  ]);
  s.setPageOn('DISCORD.EXE', true);
  s.setPageOn('chrome.exe', true);
  s.setPageOn('chrome.exe', false);
  assert.equal(s.pageOn('discord.exe'), true);
  assert.equal(s.pageOn('chrome.exe'), false);
  // Its own key, apart from the apps switched off.
  assert.equal(s.appOn('chrome.exe'), true);
  await settle();
  assert.deepEqual(sent, [[APPS_PAGES, '["discord.exe"]'], [APPS_PAGES, '["discord.exe"]']]);
  // A page switched on that the list no longer has still shows, so it can be switched off.
  const left = store({ [APPS_PAGES]: '["slack.exe", 4]' }).s;
  assert.deepEqual(left.apps(), [{ app: 'slack.exe', name: 'slack.exe', on: true, web: 'page', page: true }]);
  // A list that can't be read switches no page on.
  assert.equal(store({ [APPS_PAGES]: 'discord.exe' }).s.pageOn('discord.exe'), false);
  // From another page (the settings window), applied without being sent back.
  s.apply(APPS_PAGES, '[]');
  assert.equal(s.pageOn('discord.exe'), false);
});

test("a language or a companion's Still chosen in the settings window reaches this page's runtime, and isn't sent back", async () => {
  const { s, sent } = store();
  const options = [], companions = [];
  const runtime = {
    getOptions: () => ({ size: 3, alive: true }),
    getCompanions: () => ['clawd'],
    isReady: () => true,
    setOptions: next => options.push(next),
    setCompanion: (id, settings) => companions.push([id, settings]),
    on: () => () => {},
  };
  s.bind(runtime);
  s.apply('language', 'de');
  s.apply('companion.clawd', JSON.stringify({ activity: 'still' }));
  assert.deepEqual(options, [{ language: 'de' }]);
  assert.deepEqual(companions, [['clawd', { activity: 'still' }]]);
  assert.equal(s.get('language'), 'de');
  await settle();
  assert.deepEqual(sent, [], 'what another page changed is never sent back');
});
