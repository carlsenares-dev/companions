// The weather's place in the app: its settings window and two overlays, the real pages with one store, against an app
// that answers as src-tauri does (fake-app.mjs). The weather itself is a stand-in that keeps what it's asked. A headless
// Chrome with a disposable profile; nothing of this computer is touched.   node --test desktop/tests/weather.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { servePages, startApp } from './fake-app.mjs';

const MODULE = 'engine/weather/index.js';
const browser = await launchBrowser();
test.after(() => browser.close());

// The app with Bit on one monitor and Clippy on the other, both resting.
async function start(t, text, store = {}) {
  const server = await servePages({ instead: { [MODULE]: text } });
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { 'desktop.alive': 'false', ...store }, cast: ['bit', 'clippy'] } });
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
  await choose({ often: 'often' });
  await everywhere({ ...second, often: 'often' });
  assert.deepEqual(sent(), [['settings', 'weather.started'], ['settings', 'weather'], ['settings', 'weather.started'], ['settings', 'weather.often']], 'no overlay saves anything');
  assert.deepEqual({ kind: app.kept.store.weather, often: app.kept.store['weather.often'], started: Number(app.kept.store['weather.started']) }, { ...second, often: 'often' });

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
  await everywhere({ ...second, kind: 'off', often: 'often' });
  await sleep(300);
  assert.equal(await asked(), before);
  overlays[1].send({ type: 'resume' });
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
    assert.deepEqual(await told(win), [['createWeather', null], ['set', { kind: 'snow', often: 'rarely', started: 1234 }]]);
  }
  assert.deepEqual(app.asked.filter(a => a.command === 'store_set'), [], 'nothing is saved again');
});

test('a weather that can not be loaded costs nobody anything', { timeout: 120000 }, async t => {
  const { app, overlays } = await start(t, `throw new Error('no weather today');`, { weather: 'snow' });
  for (const win of overlays) {
    const about = () => win.page.logs.filter(l => JSON.stringify(l).includes('no weather today')).length;
    for (const end = Date.now() + 5000; Date.now() < end && !about(); await sleep(20)) { /* it's on its way */ }
    await win.evaluate(`new Promise(done => { let frames = 0; const off = __companions.runtime.on('frame', () => { if (++frames === 5) { off(); done(); } }); __companions.pacer.boost(500); })`);
    assert.equal(about(), 1, `${win.label}: reported once`);
    assert.equal(app.logged.filter(e => e.overlay === win.label && e.kind === 'error' && e.message.startsWith('The weather ended: ')).length, 1, 'the log says it');
    assert.ok(await win.evaluate('__companions.runtime.inspect.cast.length === 1 && __companions.runtime.inspect.cast.every(c => c.bbox)'));
    await level(win, 'still');
  }
  assert.deepEqual(app.asked.filter(a => a.command === 'failed'), []);
});
