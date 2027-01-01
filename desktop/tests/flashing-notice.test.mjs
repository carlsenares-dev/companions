// What the app says once to everybody about flashing light: after its hint about the settings, never beside it, on one screen only
// (the main one, or where somebody is), when somebody is at the computer, and until somebody has clicked it. Nothing else is remembered. The real pages against an
// app that answers as src-tauri does (fake-app.mjs), in a headless Chrome. Everything about time: notice.test.mjs.
//   node --test desktop/tests/flashing-notice.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { servePages, startApp } from './fake-app.mjs';

const TOLD = 'desktop.flashingTold', HINTED = 'desktop.hinted', hint = { click: 'Click me for settings', tray: 'Look there' };
// (As the app has it, so what is tried here is what it says.)
const notice = /const FLASHING_NOTICE: &str = "([^"]+)";/.exec(fs.readFileSync(new URL('../src-tauri/src/panel.rs', import.meta.url), 'utf8'))[1];
const MODULE = 'engine/weather/index.js', standIn = fs.readFileSync(new URL('../../tools/lib/stand-in-weather.mjs', import.meta.url), 'utf8');

const server = await servePages(), snowing = await servePages({ instead: { [MODULE]: standIn } }), browser = await launchBrowser();
test.after(async () => { await browser.close(); server.close(); snowing.close(); });

// offer: what the app has to offer besides (macOS: the permission), from the start on.
// on: the screen everybody is on, and the page that is looked at.
async function start(t, kept, { offer = null, pages = server, on = 0, ...how } = {}) {
  const app = await startApp({ browser, server: pages, kept, frozen: true, notice, ...how });
  t.after(() => app.close());
  app.offer = offer;
  for (const one of app.cast) one.monitor = on;
  const page = await app.openOverlay(on);
  // The bubbles there are, and the most of them at once in any frame; who says the notice, and where that bubble is.
  await page.evaluate(`(() => { const { runtime } = __companions; window.most = 0; window.bubbles = () => [...runtime.inspect.props].filter(p => p.kind === 'speech');
    window.noticed = () => bubbles().find(p => p.area && p.alpha === 1) ?? null;
    runtime.on('frame', () => { window.most = Math.max(window.most, bubbles().length); }); return true; })()`);
  const told = shown => app.asked.filter(({ command, args }) => command === 'first_start' && args.shown === shown).map(({ args }) => args.kind);
  const mouse = (type, { x, y }, buttons = 0) => page.page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: 1 });
  const it = {
    app, page, told, said: kind => app.logged.filter(e => e.kind === kind && e.text),
    opened: () => app.asked.filter(one => one.command === 'open_settings'),
    // Until it stands there and could be read; who says it.
    async stands(ms = 30000) { await page.until('noticed()', 'the notice', ms); await sleep(900); return page.evaluate('noticed().owner.design.id'); },
    bubbleAt: () => page.evaluate(`(() => { const { x, y, width, height } = noticed().area(); return { x: Math.round(x + width / 2), y: Math.round(y + height * 0.85) }; })()`),
    bodyAt: id => page.evaluate(`(() => { const { l, r, t, b } = __companions.runtime.inspect.all[${JSON.stringify(id)}].bbox; return { x: Math.round((l + r) / 2), y: Math.round((t + b) / 2) }; })()`),
    async click(at) { await mouse('mouseMoved', at); await mouse('mousePressed', at, 1); await mouse('mouseReleased', at); },
    // So much time goes by at once.
    later: ms => page.evaluate(`(() => { const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window); performance.now = () => now() + ${ms}; window.requestAnimationFrame = fn => raf(at => fn(at + ${ms})); return true; })()`),
  };
  return it;
}
async function soon(fits, what, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (await fits()) return;
  assert.fail(`not in time: ${what}`);
}
const before = (store = {}, cast = ['bit']) => ({ files: new Map(), store: { language: 'en', ...store }, cast });

test('at the very first start: the hint, then the notice until it is clicked, then never again', { timeout: 120000 }, async t => {
  const kept = before(), first = await start(t, kept, { hint });
  await first.app.close();
  assert.equal(kept.store[TOLD], undefined, 'closed before anything was on the screen: nothing is remembered');

  const { app, page, told, said, stands, opened } = await start(t, kept, { hint });
  await soon(() => kept.store[HINTED], 'the hint');
  assert.deepEqual([kept.store[TOLD], told(false)], [undefined, ['hint']], 'the notice waits for its turn, and nobody has asked for it');
  await stands();
  assert.deepEqual(said('flashing').map(e => e.text), [notice]);
  assert.deepEqual([await page.evaluate('bubbles().length'), await page.evaluate('most')], [1, 1], 'one bubble at a time, from the first to the last');
  await sleep(13000);                                          // (longer than any other bubble stays)
  assert.deepEqual([await page.evaluate('bubbles().length'), kept.store[TOLD], told(true)], [1, undefined, ['hint']], 'it stays, and is not remembered');
  await app.close();

  const again = await start(t, kept, { hint });
  await again.stands();
  await again.click(await again.bubbleAt());
  await soon(() => kept.store[TOLD], 'the click is remembered');
  await again.page.until('bubbles().length === 0', 'then it goes');
  assert.deepEqual([again.told(true), again.opened(), opened()], [['flashing'], [], []], 'no window opens');
  await again.app.close();

  const last = await start(t, kept, { hint });
  await sleep(6000);
  assert.deepEqual([last.told(false), await last.page.evaluate('most')], [[], 0]);
});

test('a click on whoever says it counts and opens nothing, also where a click opens the settings; the other screen says nothing', { timeout: 120000 }, async t => {
  const kept = before({ [HINTED]: '1', 'desktop.size': '4' }), { app, page, told, stands, bodyAt, click, opened } = await start(t, kept, { hint });
  const other = await app.openOverlay(1);
  const id = await stands(), at = await bodyAt(id);
  assert.equal(await page.evaluate(`__companions.store.opensSettings(${JSON.stringify(id)})`), true);
  await click(at); await click(at);
  await soon(() => kept.store[TOLD], 'it is remembered');
  await page.until('bubbles().length === 0', 'it goes');
  assert.deepEqual([told(true), opened(), app.logged.filter(e => e.kind === 'click')], [['flashing'], [], []]);
  assert.equal(await other.evaluate(`[...__companions.runtime.inspect.props].some(p => p.kind === 'speech')`), false);
  // Afterwards a click does what it always does.
  await sleep(600);
  await click(await bodyAt(id));
  await soon(() => opened().length === 1, 'the settings');
  // A page that starts anew meanwhile doesn't say it again.
  await page.close();
  const next = await start(t, kept, { hint });
  await sleep(5000);
  assert.deepEqual(next.told(false), []);
});

test('the only companion is on the other screen: it says it there, and one click settles it for both', { timeout: 120000 }, async t => {
  const kept = before({ [HINTED]: '1' }), { app, page, told, stands, bubbleAt, click } = await start(t, kept, { on: 1 });
  const main = await app.openOverlay(0), speaks = `[...__companions.runtime.inspect.props].some(p => p.kind === 'speech')`;
  const move = (from, to, monitor) => { app.cast[0].monitor = monitor; from.send({ type: 'vanish', id: 'bit' }); to.send({ type: 'appear', id: 'bit' }); app.look(); };
  await stands();
  assert.equal(await main.evaluate(speaks), false);
  // Somebody puts it on the main screen, and the notice comes along. Nobody is left to say it here.
  move(page, main, 0);
  await main.until(`[...__companions.runtime.inspect.props].some(p => p.kind === 'speech' && p.area && p.alpha === 1)`, 'the notice on the main screen');
  assert.deepEqual([await page.evaluate('bubbles().length'), kept.store[TOLD]], [0, undefined]);
  // And back. There it is clicked.
  move(main, page, 1);
  await stands();
  await click(await bubbleAt());
  await soon(() => kept.store[TOLD], 'the click is remembered');
  await page.until('bubbles().length === 0', 'then it goes');
  app.look();
  await sleep(5000);
  assert.deepEqual([await main.evaluate(speaks), await page.evaluate('bubbles().length'), told(true)], [false, 0, ['flashing']]);
});

test('the clicks of its bubble come to it, and those beside it go where they went', { timeout: 120000 }, async t => {
  const { app, page, stands } = await start(t, before({ [HINTED]: '1' }));
  await stands();
  const regions = app.asked.filter(one => one.command === 'set_hit_regions').at(-1).args.regions.filter(r => r.id === 'notice');
  const { x, y, width, height } = await page.evaluate('noticed().area()');
  assert.deepEqual(regions, [{ id: 'notice', x: Math.ceil(x), y: Math.ceil(y), width: Math.floor(x + width) - Math.ceil(x), height: Math.floor(y + height) - Math.ceil(y), exact: true }]);
  assert.ok(x >= 0 && y >= 0 && x + width <= await page.evaluate('innerWidth') && y + height <= await page.evaluate('innerHeight'));
});

for (const [what, on, off] of [['paused (a locked screen, full screen in front)', it => it.page.send({ type: 'pause' }), it => it.page.send({ type: 'resume', stretch: 1 })],
  ['everyone hidden', it => it.app.hide(true), it => it.app.hide(false)]]) {
  test(`${what}: that is no click, and it stands there again afterwards`, { timeout: 120000 }, async t => {
    const kept = before({ [HINTED]: '1' }), it = await start(t, kept);
    await it.stands();
    on(it);
    await sleep(1500);
    assert.equal(kept.store[TOLD], undefined);
    off(it);
    await sleep(500);
    await it.stands();
    await it.click(await it.bubbleAt());
    await soon(() => kept.store[TOLD], 'the click');
  });
}

test('it waits until somebody is at the computer', { timeout: 120000 }, async t => {
  const kept = before({ [HINTED]: '1' }), { page, told, stands } = await start(t, kept);
  page.send({ type: 'idle', ms: 120000, active: false, worked: 0 });
  await sleep(5500);
  assert.deepEqual([told(false), await page.evaluate('most')], [[], 0]);
  page.send({ type: 'idle', ms: 500, active: true, worked: 0 });
  await stands();
});

const OFFER = { text: 'Click for icons', afterMs: 1000, part: 'accessibility' };
const snowHint = page => page.evaluate(`import('/${MODULE}').then(({ calls }) => calls.find(([name]) => name === 'createWeather')[1].hintDue())`);
const saysOffer = page => page.evaluate(`bubbles().find(p => !p.area)?.owner.design.id ?? null`);

test('the offer and the hint of the snow wait a minute for it, and come from another one then, while it stands there', { timeout: 120000 }, async t => {
  const kept = before({ [HINTED]: '1', weather: 'snow' }, ['bit', 'duck']), it = await start(t, kept, { offer: OFFER, pages: snowing });
  await it.page.until(`import('/${MODULE}').then(({ calls }) => calls.some(([name]) => name === 'createWeather'))`, 'it snows');
  assert.equal(await snowHint(it.page), false, 'before it has been said');
  const by = await it.stands();
  await sleep(3000);
  assert.deepEqual([await snowHint(it.page), it.app.offerShown, it.told(false).includes('accessibility')], [false, undefined, false]);
  await it.later(3600000);
  await soon(() => it.app.offerShown, 'the offer');
  assert.equal(await snowHint(it.page), true);
  const other = await saysOffer(it.page);
  assert.ok(other && other !== by, `${other} beside ${by}`);
  assert.deepEqual([await it.page.evaluate('noticed().owner.design.id'), kept.store[TOLD]], [by, undefined], 'and it still stands there');
  // A click on each does what it says.
  await it.click(await it.bubbleAt());
  await soon(() => kept.store[TOLD], 'the notice');
  await it.click(await it.bodyAt(other));
  await soon(() => it.opened().length, 'the settings');
  assert.deepEqual(it.opened().map(({ args }) => args), [{ id: other, part: 'accessibility' }]);
});

test('with one companion alone the offer comes after the click', { timeout: 120000 }, async t => {
  const kept = before({ [HINTED]: '1' }), it = await start(t, kept, { offer: OFFER });
  await it.stands();
  await it.later(3600000);
  await sleep(3000);
  assert.deepEqual([it.app.offerShown, await it.page.evaluate('most')], [undefined, 1]);
  await it.click(await it.bubbleAt());
  await soon(() => it.app.offerShown, 'the offer');
  assert.deepEqual([it.told(true), await it.page.evaluate('most')], [['flashing', 'accessibility'], 1]);
});
