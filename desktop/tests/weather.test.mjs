// The weather's place in the app: its settings window and two overlays, the real pages with one store, against an app
// that answers as src-tauri does (fake-app.mjs). The weather itself is a stand-in that keeps what it's asked. A headless
// Chrome with a disposable profile; nothing of this computer is touched.   node --test desktop/tests/weather.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { servePages, startApp } from './fake-app.mjs';
import { nextSnow } from '../../engine/weather/showers.js';
import { SNOW_WEATHER } from '../../engine/weather/snow.js';

const MODULE = 'engine/weather/index.js';
const browser = await launchBrowser();
test.after(() => browser.close());

// The app with Bit on one monitor and Clippy on the other, both resting.
// `gates`: what the app keeps its pages waiting for from the start (fake-app.mjs).
async function start(t, text, store = {}, more = {}, gates = {}) {
  const server = await servePages({ instead: { [MODULE]: text } });
  const app = await startApp({ browser, server, frozen: true, kept: { files: new Map(), store: { ...store }, cast: ['bit', 'clippy'] }, ...more });
  Object.assign(app.gates, gates);
  t.after(async () => { await app.close(); server.close(); });
  app.cast.find(m => m.id === 'clippy').monitor = 1;
  const overlays = [await app.openOverlay(0), await app.openOverlay(1)];
  return { app, overlays, settings: await app.openSettings() };
}
const weatherOf = win => win.evaluate('__companions.runtime.getOptions().weather');
const loaded = win => win.evaluate(`performance.getEntriesByType('resource').filter(r => r.name.endsWith('/${MODULE}')).length`);
const standIn = fs.readFileSync(new URL('../../tools/lib/stand-in-weather.mjs', import.meta.url), 'utf8');
// What the page's weather was asked, without what comes with each frame.
const told = win => win.evaluate(`import('/${MODULE}').then(({ calls }) => calls.filter(([name]) => ['createWeather', 'set', 'destroy'].includes(name)).map(([name, given]) => [name, name === 'set' ? given : null]))`);
const plan = (win, script) => win.evaluate(`import('/${MODULE}').then(({ calls, plan }) => { ${script} })`);
const level = (win, wanted) => win.until(`__companions.pacer.level === '${wanted}'`, `the ${wanted} level`);

test('a choice in the settings window reaches every monitor, with the one time it began', { timeout: 120000 }, async t => {
  const { app, overlays, settings } = await start(t, standIn);
  const choose = weather => settings.evaluate(`__companions.runtime.setOptions(${JSON.stringify({ weather })})`);
  const everywhere = async wanted => {
    for (const win of overlays) await win.until(`JSON.stringify(__companions.runtime.getOptions().weather) === ${JSON.stringify(JSON.stringify(wanted))}`, `${win.label} has ${JSON.stringify(wanted)}`);
  };
  const sent = () => app.asked.filter(a => a.command === 'store_set' && a.args.key.startsWith('weather')).map(({ from, args }) => [from, args.key]);
  for (const win of [settings, ...overlays]) assert.equal(await win.evaluate('__companions.runtime.hasWeather'), true, win.label);
  for (const win of overlays) await level(win, 'still');
  for (const win of overlays) assert.equal(await loaded(win), 0, 'nothing is loaded while it is off');

  await choose({ kind: 'snow' });
  const first = await weatherOf(settings);
  assert.ok(Math.abs(first.started - Date.now()) < 10000);
  await everywhere(first);
  for (const win of overlays) {
    await level(win, 'active');
    assert.deepEqual(await told(win), [['createWeather', null], ['set', first]], win.label);
  }
  await sleep(20);
  await settings.evaluate('__companions.runtime.commands.startShower()');
  const second = await weatherOf(settings);
  assert.ok(second.started > first.started);
  await everywhere(second);
  // More snow now, twice: each page hears how much more there is of the shower that is on.
  for (const more of [1, 2]) { assert.equal(await settings.evaluate('__companions.runtime.commands.moreSnow()'), true); await everywhere({ ...second, more }); }
  assert.equal(app.kept.store['weather.more'], `${second.started}:2`);
  await choose({ often: 'often' });
  await everywhere({ ...second, more: 2, often: 'often' });
  assert.deepEqual(sent(), [['settings', 'weather.started'], ['settings', 'weather'], ['settings', 'weather.started'], ['settings', 'weather.more'], ['settings', 'weather.more'], ['settings', 'weather.often']], 'no overlay saves anything');
  assert.deepEqual({ kind: app.kept.store.weather, often: app.kept.store['weather.often'], started: Number(app.kept.store['weather.started']), ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false }, { ...second, often: 'often' });

  // The frames follow it, and it can ask whether the computer saves power.
  await plan(overlays[0], `plan.level = () => 'fast';`);
  await level(overlays[0], 'fast');
  await plan(overlays[0], `plan.level = () => 'still';`);
  await level(overlays[0], 'still');
  const saving = () => plan(overlays[0], `return calls[0][1].saving();`);
  assert.equal(await saving(), false);
  overlays[0].send({ type: 'power', mode: 'saver' });
  await overlays[0].until(`__companions.pacer.mode === 'saver'`);
  assert.equal(await saving(), true);

  // Paused, it isn't asked anything; a change meanwhile is told afterwards.
  overlays[1].send({ type: 'pause' });
  await overlays[1].until(`document.getElementById('stage').style.visibility === 'hidden'`);
  const asked = () => plan(overlays[1], 'return calls.length;'), before = await asked();
  await choose({ kind: 'off' });
  await everywhere({ ...second, more: 2, kind: 'off', often: 'often' });
  await sleep(300);
  assert.equal(await asked(), before);
  overlays[1].send({ type: 'resume', stretch: 1 });
  for (const win of overlays) {
    await win.until(`import('/${MODULE}').then(({ calls }) => calls.at(-1)[0] === 'destroy')`, 'it melts');
    await level(win, 'still');
  }
  assert.equal(await loaded(settings), 0, 'the settings window never loads it');
  assert.deepEqual(app.errors, []);
});

test('weather saved from the last time begins by itself, on a page with somebody on it', { timeout: 120000 }, async t => {
  const { app, overlays } = await start(t, standIn, { weather: 'snow', 'weather.often': 'rarely', 'weather.started': '1234' });
  for (const win of overlays) {
    await level(win, 'active');
    assert.deepEqual(await told(win), [['createWeather', null], ['set', { kind: 'snow', often: 'rarely', started: 1234, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false }]]);
  }
  // (But for whom somebody has seen and used by now, which the menu keeps for itself: ui/menu/known.js.)
  assert.deepEqual(app.asked.filter(a => a.command === 'store_set' && !['panel.known', 'panel.used'].includes(a.args.key)), [], 'nothing is saved again');
});

test('on a monitor with nobody there is weather too, as long as somebody is on another one', { timeout: 120000 }, async t => {
  const { app, overlays: [, empty] } = await start(t, standIn, { weather: 'snow', 'weather.often': 'always', 'weather.started': '1234' });
  const steps = () => empty.evaluate(`import('/${MODULE}').then(({ calls }) => calls.filter(([name]) => name === 'step').length)`);
  const goes = async () => { const before = await steps(); await empty.until(`import('/${MODULE}').then(({ calls }) => calls.filter(([name]) => name === 'step').length > ${before + 5})`, 'the weather goes on'); };
  const rests = async () => { for (let before = -1, now; (now = await steps()) !== before; before = now) await sleep(400); };
  // Clippy goes, and Bit is still on the first monitor.
  const clippy = app.cast.splice(app.cast.findIndex(m => m.id === 'clippy'), 1)[0];
  empty.send({ type: 'vanish', id: 'clippy' });
  app.look();
  await empty.until('!__companions.runtime.inspect.cast.length', 'nobody is there');
  await goes();
  await level(empty, 'drift');                                   // (though the stand-in asks for more)
  // Then there is nobody at all, and then somebody again on the first monitor.
  const bit = app.cast.splice(0, 1)[0];
  app.look();
  await rests();
  app.cast.push(bit);
  app.look();
  await goes();
  app.hide(true);
  await rests();
  app.hide(false);
  await goes();
  app.cast.push(clippy);
  empty.send({ type: 'appear', id: 'clippy' });
  await level(empty, 'active');
  assert.deepEqual(app.errors, []);
});

for (const natural of [false, true]) test(`Stop snow in the menu reaches both overlays for a shower that ${natural ? 'came by itself' : 'was asked for'}`, { timeout: 120000 }, async t => {
  const { app, overlays, settings } = await start(t, standIn, { 'desktop.alive': 'true' });      // (with nobody about there would be nothing to press)
  const now = Date.now(), to = now + 200 * SNOW_WEATHER.showers.slot, wall = natural ? nextSnow(now, to, 'often', 0) + 1000 : now;
  assert.ok(wall < to);
  for (const win of [settings, ...overlays]) await win.evaluate(`Date.now = () => ${wall}`);
  const started = natural ? 0 : wall - 1000;
  await settings.evaluate(`__companions.runtime.setOptions({ weather: { kind: 'snow', often: 'often', started: ${started} } })`);
  await settings.evaluate(`document.querySelector('[data-focus="everyone"]').click()`);
  const button = `document.querySelector('[data-focus="weather.stop"]')`;
  await settings.until(`!!${button}`, 'Stop snow is on the page');
  // Each has begun with this snowfall. (The active level alone can be a companion's, and a page that hears of the stop first has nothing to clear.)
  for (const win of overlays) await win.until(`import('/${MODULE}').then(({ calls }) => calls.some(([name, choice]) => name === 'set' && choice.kind === 'snow'))`, 'it snows there');
  for (const win of overlays) await plan(win, 'plan.over = () => false;');
  await settings.evaluate(`${button}.focus(); ${button}.click()`);
  for (const win of overlays) {
    await win.until(`import('/${MODULE}').then(({ calls }) => calls.some(([name, choice]) => name === 'set' && choice.kind === 'off' && choice.ended === ${wall}))`, 'the old snowfall clears');
    assert.deepEqual(await weatherOf(win), { ...await weatherOf(settings), started, ended: wall, kind: 'snow', often: 'often' });
  }
  assert.equal(app.kept.store['weather.started'], `${started}:${wall}`);
  assert.equal(await loaded(settings), 0);
  assert.deepEqual(app.errors, []);
});

// Snow lies on one window and behind another. A frame that comes late, at the pace of a page where all rest, shows it in front of that one.
test('while windows move, the frames come at the fast rate if snow can be seen, and as before if none can', { timeout: 120000 }, async t => {
  const { app, overlays: [win] } = await start(t, standIn, { weather: 'snow' });
  const world = l => ({ viewport: { width: 1200, height: 800 }, floor: { x1: 0, x2: 1200, y: 790 }, surfaces: [], occluders: [{ id: 'win:1f', z: 1, l, t: 300, r: l + 400, b: 600 }] });
  const quick = () => win.evaluate('__companions.pacer.stats.levels.fast'), seen = () => win.evaluate('__companions.runtime.inspect.weatherLevel()');
  await plan(win, `plan.level = () => 'still';`);
  win.send({ type: 'world', world: world(300) });
  // (Bit comes down to that floor first.)
  await sleep(300);
  await win.until(`__companions.runtime.inspect.cast.every(me => !me.moving)`, 'Bit stands');
  await sleep(300);
  await level(win, 'still');
  for (const [heaps, more] of [[0, false], [1, true]]) {
    await plan(win, `plan.counts = () => ({ heaps: ${heaps} });`);
    const before = await quick();
    // (With snow to be seen it moves until enough of them came: a busy computer draws only a few in the same time.)
    let at = 300 + 200 * heaps, came = 0;
    const moves = async times => { for (let i = 0; i < times; i++) { at = at >= 780 ? at - 400 : at + 10; win.send({ type: 'world', world: world(at) }); await sleep(16); } };
    for (const end = Date.now() + 5000; ;) {
      await moves(12);
      await sleep(250);
      came = await quick() - before;
      if (!more || came >= 5 || Date.now() > end) break;
    }
    assert.ok(more ? came >= 5 : came === 0, `${came} at the fast rate with ${heaps} to be seen`);
    // One that is told again as it is, with a line of text in it say, is no move.
    const then = await quick();
    win.send({ type: 'world', world: world(at) });
    await sleep(200);
    assert.equal(await quick() - then, 0);
  }
  await level(win, 'still');
  assert.equal(await seen(), 'still');
  // Where it will be in a moment goes along while it moves, and is gone when it stands still, though the app tells nothing more.
  await win.evaluate(`import('/engine/world.js').then(w => { globalThis.were = []; __companions.runtime.on('frame', () => were.push(w.windowList()[0]?.ahead?.r ?? null)); })`);
  for (const l of [600, 620, 640]) { win.send({ type: 'world', world: world(l) }); await sleep(20); }
  await win.until(`import('/engine/world.js').then(w => { w.refreshWorld(); return w.windowList()[0].l === 640 && !w.windowList()[0].ahead; })`, 'it stands still');
  assert.ok((await win.evaluate('were')).some(r => r > 1040), 'further on for a while');
  assert.deepEqual(app.errors, []);
});

// Asks the page's weather host.
const ask = (win, what) => plan(win, `return calls.find(([name]) => name === 'createWeather')[1].${what}();`);
const saves = (app, key) => app.asked.filter(a => a.command === 'store_set' && a.args.key === key).map(({ from, args }) => [from, args.value]);

// The switches that are on or off: whether there are snowballs (until it's switched off), whether snow lies at the bottom of the screen, and whether it falls in front of full-screen windows (each once it's switched on).
for (const [name, what, first] of [['balls', 'the snowballs', true], ['bottom', 'snow at the bottom of the screen', false], ['overFull', 'snow over full-screen windows', false]]) {
  test(`${what}, switched in the settings window, is so on every monitor, and what it knows of it stays`, { timeout: 120000 }, async t => {
    const key = `weather.${name}`, { app, overlays, settings } = await start(t, standIn, { weather: 'snow', [key]: 'few', 'weather.started': '1234' });
    const choose = on => settings.evaluate(`__companions.runtime.setOptions({ weather: { ${name}: ${on} } })`);
    for (const win of overlays) { await level(win, 'active'); assert.equal((await weatherOf(win))[name], first, "a newer version's value"); }
    assert.deepEqual(saves(app, key), []);
    for (const on of [!first, first]) {
      await choose(on);
      for (const win of overlays) {
        await win.until(`import('/${MODULE}').then(({ calls }) => calls.filter(([name]) => name === 'set').at(-1)[1].${name} === ${on})`, `${win.label}: ${name} ${on}`);
        assert.deepEqual(await weatherOf(win), { kind: 'snow', often: 'sometimes', started: 1234, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false, [name]: on });
      }
    }
    assert.deepEqual(saves(app, key), [['settings', String(!first)], ['settings', String(first)]]);
    assert.deepEqual(app.errors, []);
  });
}

test('thrown on one monitor, the hint is due on none; one that can not be saved is tried again at the next throw', { timeout: 120000 }, async t => {
  const { app, overlays: [here, there] } = await start(t, standIn, { weather: 'snow' });
  for (const win of [here, there]) { await level(win, 'active'); assert.equal(await ask(win, 'hintDue'), true, win.label); }
  const answered = async n => { for (const end = Date.now() + 5000; saves(app, 'weather.hinted').length < n && Date.now() < end;) await sleep(20); await sleep(100); assert.equal(saves(app, 'weather.hinted').length, n); };
  app.fail.store_set = 1;
  await ask(here, 'hintDone');
  await answered(1);
  assert.equal(app.kept.store['weather.hinted'], undefined);
  assert.deepEqual([await ask(here, 'hintDue'), await ask(there, 'hintDue')], [false, true]);
  await ask(here, 'hintDone');
  await answered(2);
  assert.equal(app.kept.store['weather.hinted'], 'true');
  assert.deepEqual([await ask(here, 'hintDue'), await ask(there, 'hintDue')], [false, false]);
  await ask(here, 'hintDone'); await ask(there, 'hintDone');
  await answered(2);
});

test("the app's own hint goes first: until it was said, or can not be said any more", { timeout: 120000 }, async t => {
  for (const cut of [false, true]) {
    // (It is said once the app has answered, a few seconds after the start: that waits here until all is looked at, however slow the computer is.)
    let answers;
    const { app, overlays: [here, there] } = await start(t, standIn, { weather: 'snow' }, { hint: { click: 'Click me!', tray: 'Up there!' } }, { first_start: new Promise(done => { answers = done; }) });
    for (const win of [here, there]) await level(win, 'active');
    // (cut: something else begins for that companion in the moment it's asked to say it)
    if (cut) await here.evaluate(`(() => { const { commands } = __companions.runtime, { run } = commands; commands.run = (me, action) => { commands.run = run; run(me, action); queueMicrotask(() => run(me, async () => {})); }; })()`);
    assert.deepEqual([await ask(here, 'hintDue'), await ask(there, 'hintDue')], [false, true]);
    answers();
    const said = () => app.logged.some(e => e.kind === 'hint');
    for (const end = Date.now() + 8000; !said() && Date.now() < end;) await sleep(20);
    assert.ok(said());
    if (!cut) {
      assert.equal(await ask(here, 'hintDue'), false, 'while it is being said');
      await here.evaluate(`(() => { const { runtime } = __companions; runtime.commands.run(runtime.inspect.cast[0], async () => {}); })()`);
    }
    await here.until(`import('/${MODULE}').then(({ calls }) => calls.find(([name]) => name === 'createWeather')[1].hintDue())`, 'it is due');
  }
});

test('a weather that can not be loaded costs nobody anything', { timeout: 120000 }, async t => {
  // (with-big.js, which the app loads, takes createWeather from it: without one it would fail before a line of it runs, with the browser's own words.)
  const { app, overlays } = await start(t, `export const createWeather = null;\nthrow new Error('no weather today');`, { weather: 'snow' });
  for (const win of overlays) {
    const about = () => win.page.logs.filter(l => JSON.stringify(l).includes('no weather today')).length;
    for (const end = Date.now() + 5000; Date.now() < end && !about(); await sleep(20)) { /* it's on its way */ }
    await win.evaluate(`new Promise(done => { let frames = 0; const off = __companions.runtime.on('frame', () => { if (++frames === 5) { off(); done(); } }); __companions.pacer.boost(500); })`);
    assert.equal(about(), 1, `${win.label}: reported once`);
    assert.equal(app.logged.filter(e => e.overlay === win.label && e.kind === 'error' && e.source === 'weather').length, 1, 'the log says it');
    assert.ok(await win.evaluate('__companions.runtime.inspect.cast.length === 1 && __companions.runtime.inspect.cast.every(c => c.bbox)'));
    await level(win, 'still');
  }
  assert.deepEqual(app.asked.filter(a => a.command === 'failed'), []);
});
