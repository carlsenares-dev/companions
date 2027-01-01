// What the app says once to everybody about flashing light: after its hint about the settings, never beside it, on the main screen
// only, when somebody is at the computer, and remembered once it has been on the screen. The real pages against an app that answers as
// src-tauri does (fake-app.mjs), in a headless Chrome.   node --test desktop/tests/flashing-notice.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { servePages, startApp } from './fake-app.mjs';

const TOLD = 'desktop.flashingTold', HINTED = 'desktop.hinted', hint = { click: 'Click me for settings', tray: 'Look there' };
// (As the app has it, so what is tried here is what it says.)
const notice = /const FLASHING_NOTICE: &str = "([^"]+)";/.exec(fs.readFileSync(new URL('../src-tauri/src/panel.rs', import.meta.url), 'utf8'))[1];

const server = await servePages(), browser = await launchBrowser();
test.after(async () => { await browser.close(); server.close(); });

async function start(t, kept, how = {}) {
  const app = await startApp({ browser, server, kept, frozen: true, notice, ...how });
  t.after(() => app.close());
  const page = await app.openOverlay(0);
  // How many bubbles there are in a frame, as often as that changes; and the most of them at once.
  await page.evaluate(`(() => { const { runtime } = __companions; window.most = 0; window.bubbles = () => [...runtime.inspect.props].filter(p => p.kind === 'speech');
    runtime.on('frame', () => { window.most = Math.max(window.most, bubbles().length); }); return true; })()`);
  const told = shown => app.asked.filter(({ command, args }) => command === 'first_start' && args.shown === shown).map(({ args }) => args.kind);
  return { app, page, told, said: kind => app.logged.filter(e => e.kind === kind) };
}
async function soon(fits, what, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (await fits()) return;
  assert.fail(`not in time: ${what}`);
}
const before = (store = {}) => ({ files: new Map(), store: { language: 'en', ...store }, cast: ['bit'] });

test('at the very first start: the hint, then the notice, then never again', { timeout: 120000 }, async t => {
  const kept = before(), first = await start(t, kept, { hint });
  await first.app.close();
  assert.equal(kept.store[TOLD], undefined, 'closed before anything was on the screen: nothing is remembered');

  const { app, page, told, said } = await start(t, kept, { hint });
  await soon(() => kept.store[HINTED], 'the hint');
  assert.equal(kept.store[TOLD], undefined, 'the notice waits for its turn');
  assert.deepEqual(told(false), ['hint'], 'and nobody has asked for it');
  await soon(() => kept.store[TOLD], 'the notice', 30000);
  assert.deepEqual([told(false), told(true)], [['hint', 'flashing'], ['hint', 'flashing']]);
  assert.deepEqual(said('flashing').map(e => e.text), [notice]);
  assert.equal(await page.evaluate('bubbles().length'), 1);
  assert.equal(await page.evaluate('most'), 1, 'one bubble at a time, from the first to the last');
  assert.deepEqual(app.asked.filter(one => one.command === 'open_settings'), [], 'no window opens by itself');
  await page.until('bubbles().length === 0', 'it goes away by itself');
  await app.close();

  const again = await start(t, kept, { hint });
  await sleep(6000);
  assert.deepEqual([again.told(false), await again.page.evaluate('most')], [[], 0]);
});

test('who has had the app for long gets it once, too, and the other screen says nothing', { timeout: 120000 }, async t => {
  const kept = before({ [HINTED]: '1', 'desktop.size': '4' }), { app, page, told } = await start(t, kept, { hint });
  const other = await app.openOverlay(1);
  await soon(() => kept.store[TOLD], 'the notice');
  assert.deepEqual([told(false), told(true)], [['flashing'], ['flashing']]);
  assert.equal(await other.evaluate(`[...__companions.runtime.inspect.props].some(p => p.kind === 'speech')`), false);
  // A page that starts anew meanwhile doesn't say it again.
  await page.close();
  const next = await start(t, kept, { hint });
  await sleep(5000);
  assert.deepEqual(next.told(false), []);
});

test('it waits until somebody is at the computer, and until a companion is free to say it', { timeout: 120000 }, async t => {
  const kept = before({ [HINTED]: '1' }), { page, told } = await start(t, kept);
  page.send({ type: 'idle', ms: 120000, active: false, worked: 0 });
  await sleep(5500);
  assert.deepEqual([told(false), kept.store[TOLD]], [[], undefined]);
  page.send({ type: 'idle', ms: 500, active: true, worked: 0 });
  await soon(() => kept.store[TOLD], 'the notice, once somebody is back');
});

test('the offer waits for it', { timeout: 120000 }, async t => {
  const kept = before({ [HINTED]: '1' }), app = await startApp({ browser, server, kept, frozen: true, notice });
  t.after(() => app.close());
  app.offer = { text: 'Click for icons', afterMs: 1000, part: 'accessibility' };
  await app.openOverlay(0);
  await soon(() => app.offerShown, 'the offer', 40000);
  const asked = app.asked.filter(one => one.command === 'first_start' && one.args.shown).map(one => one.args.kind);
  assert.deepEqual(asked, ['flashing', 'accessibility']);
});
