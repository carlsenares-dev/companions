// What the settings window gives a menu that draws the app's own rows itself (app/settings.js; ui/menu/README.md, What a host
// has): hiding everyone, whose click opens the window, and the rows of Settings. The real page and an overlay, against an app that
// answers as src-tauri does (fake-app.mjs), in a headless Chrome.   node --test desktop/tests/menu-host.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser } from '../../web/test/harness.mjs';
import { STRINGS } from '../../ui/strings.js';
import { CLICK_OPENS, CLICK_RULE } from '../app/store.js';
import { servePages, startApp } from './fake-app.mjs';

const browser = await launchBrowser();
test.after(() => browser.close());

async function start(t, { store = {}, config = {} } = {}) {
  const server = await servePages(), kept = { files: new Map(), store: { language: 'en', 'desktop.alive': 'false', ...store }, cast: ['bit', 'clippy'] };
  const app = await startApp({ browser, server, kept });
  t.after(async () => { await app.close(); server.close(); });
  app.config = config;
  const overlay = await app.openOverlay(0), settings = await app.openSettings();
  const asked = command => app.asked.filter(one => one.command === command).map(one => one.args);
  return { app, kept, overlay, settings, asked, host: script => settings.evaluate(`(async ({ everyone, opens, settings }) => { ${script} })(__companions)`) };
}
const notices = `[...document.querySelectorAll('.notice')].map(one => one.textContent)`;

test('a replacement overlay displays both first-start messages if the old page never drew them', { timeout: 120000 }, async t => {
  const server = await servePages();
  const kept = { files: new Map(), store: { language: 'en', 'desktop.alive': 'false' }, cast: ['bit'] };
  const app = await startApp({ browser, server, kept, hint: { click: 'Click me', tray: 'Look there' } });
  t.after(async () => { await app.close(); server.close(); });
  app.offer = { text: 'Click for icons', afterMs: 1000, part: 'accessibility' };
  const first = await app.openOverlay(0);
  await first.evaluate(`(() => {
    const commands = __companions.runtime.commands, { run } = commands;
    commands.run = me => run(me, async () => {});
  })()`);
  const messages = shown => app.asked.filter(({ command, args }) => command === 'first_start' && args.shown === shown)
    .map(({ args }) => args.kind);
  const untilLogged = async kind => {
    for (let i = 0; i < 100 && !app.logged.some(e => e.kind === kind); i++) {
      await new Promise(done => setTimeout(done, 100));
    }
    assert.ok(app.logged.some(e => e.kind === kind), kind);
  };
  await untilLogged('offer');
  assert.equal(kept.store['desktop.hinted'], undefined);
  assert.equal(app.offerShown, undefined);
  assert.deepEqual(messages(false), ['hint', 'accessibility']);
  assert.deepEqual(messages(true), []);
  await first.close();
  const replacement = await app.openOverlay(0);
  await replacement.evaluate(`window.stageCanvas = document.getElementById('stage'); stageCanvas.dispatchEvent(new Event('contextlost'))`);
  await replacement.until(`[...__companions.runtime.inspect.props].some(p => p.kind === 'speech')`, 'the replacement starts its first bubble');
  await replacement.evaluate(`new Promise(resolve => { const off = __companions.runtime.on('frame', () => { off(); resolve(true); }); })`);
  assert.deepEqual(messages(true), [], 'a bubble on a lost stage has not been shown');
  await replacement.evaluate(`stageCanvas.dispatchEvent(new Event('contextrestored'))`);
  for (let i = 0; i < 200 && !app.offerShown; i++) {
    await new Promise(done => setTimeout(done, 100));
  }
  assert.equal(kept.store['desktop.hinted'], '1');
  assert.equal(app.offerShown, true);
  assert.deepEqual(messages(true), ['hint', 'accessibility']);
});

test('only activity nobody chose follows reduced motion at startup and when it changes', { timeout: 120000 }, async t => {
  const server = await servePages();
  const kept = { files: new Map(), store: { language: 'en', 'companion.clippy': '{"activity":"calm"}' }, cast: ['bit', 'clippy'] };
  const app = await startApp({ browser, server, kept });
  t.after(async () => { await app.close(); server.close(); });
  app.reducedMotion = true;
  const overlay = await app.openOverlay(0), levels = `['bit', 'clippy'].map(id => __companions.runtime.inspect.all[id].activity)`;
  const motion = value => overlay.page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  assert.deepEqual(await overlay.evaluate(levels), ['still', 'calm']);
  await motion('no-preference');
  await overlay.until(`${levels}[0] === null`, 'Bit follows the new system setting');
  assert.deepEqual(await overlay.evaluate(levels), [null, 'calm']);
  await motion('reduce');
  await overlay.until(`${levels}[0] === 'still'`, 'Bit follows reduced motion again');
  assert.deepEqual(kept.store, { language: 'en', 'companion.clippy': '{"activity":"calm"}' });
  const settings = await app.openSettings();
  await settings.evaluate(`__companions.runtime.setOptions({ activity: 'normal' })`);
  await overlay.until(`${levels}[0] === null`, 'an explicit Normal also overrides reduced motion');
  await overlay.close();
  const reopened = await app.openOverlay(0);
  assert.deepEqual(await reopened.evaluate(levels), [null, 'calm']);
});

test('everyone is hidden and shown again from the menu and from the tray, and both know how it is', { timeout: 120000 }, async t => {
  const { app, settings, asked, host } = await start(t, { config: { dock: true } });
  assert.equal(await host('return everyone.hidden()'), false);
  assert.equal(await host('await everyone.hide(true); return everyone.hidden()'), true);
  assert.deepEqual([asked('set_hidden'), app.hidden], [[{ on: true }], true]);
  await settings.until(`${notices}.join().includes(${JSON.stringify(STRINGS.pausedMac)})`, 'it says where they come back');
  app.hide(false);
  await settings.until('!__companions.everyone.hidden()', 'the tray showed them again');
  assert.ok(!(await settings.evaluate(notices)).join().includes(STRINGS.pausedMac));
  // An app that can't: it is as it was, and whoever asked hears it.
  app.fail.set_hidden = 1;
  assert.deepEqual(await host('try { await everyone.hide(true); } catch { return [everyone.hidden()]; }'), [false]);
  // One that was opened while they are hidden.
  app.hide(true);
  await app.closeSettings();
  assert.equal(await (await app.openSettings()).evaluate('__companions.everyone.hidden()'), true);
});

test('whose click opens the window is chosen for all at once, holds on every overlay, and can be taken back', { timeout: 120000 }, async t => {
  const own = CLICK_OPENS + 'zeus', { kept, overlay, host } = await start(t, { store: { [own]: 'true' } });
  const there = ids => overlay.evaluate(`${JSON.stringify(ids)}.map(__companions.store.opensSettings)`), WHO = ['bit', 'clippy', 'zeus'];
  assert.deepEqual(await there(WHO), [true, false, true]);
  const was = await host('return opens.saved()');
  assert.deepEqual(was, { rule: '', own: { zeus: true } });
  await host('opens.all(false)');
  await overlay.until(`!__companions.store.opensSettings('zeus')`, 'the overlay heard it');
  assert.deepEqual([await there(WHO), kept.store[CLICK_RULE], kept.store[own]], [[false, false, false], 'none', '']);
  await host(`opens.set('clippy', true)`);
  await overlay.until(`__companions.store.opensSettings('clippy')`, 'and one of its own');
  await host(`opens.restore(${JSON.stringify(was)})`);
  await overlay.until(`!__companions.store.opensSettings('clippy') && __companions.store.opensSettings('zeus')`, 'as it was');
  assert.deepEqual([await there(WHO), await host('return opens.saved()')], [[true, false, true], was]);
});

test("the rows of Settings are the app's own, and the computer's answer is what a switch says", { timeout: 120000 }, async t => {
  const { app, settings, asked, host } = await start(t, { config: { places: true, accessibility: true, desktopPictures: 'unasked', overFullScreenDefault: true, pagesOn: [] } });
  const keys = which => host(`return settings.${which}().map(row => row.key)`);
  assert.deepEqual([await keys('computer'), await keys('walk'), await keys('about')], [['start', 'fullscreen'], ['place:icons', 'place:taskbar', 'place:apps', 'apps', 'place:byHand', 'accessibility', 'pictures'], ['version', 'licenses']]);
  assert.deepEqual(await host(`return settings.walk().slice(-2).map(row => !!row.element.querySelector('button'))`), [true, true]);
  assert.deepEqual(await host('return settings.computer().map(row => row.on)'), [false, true]);
  await host('await settings.computer()[0].set(true)');
  assert.deepEqual([await host('return settings.computer()[0].on'), asked('set_start_with_windows')], [true, [{ on: true }]]);
  // The Mac doesn't let it: the switch says what is so.
  app.fail.set_start_with_windows = 1;
  assert.equal(await host('await settings.computer()[0].set(false); return settings.computer()[0].on'), true);
  app.errors.length = 0;                                       // (it was reported, too)
  // A click in today's menu, and the row says it.
  await settings.evaluate(`__companions.panel.openApp() && 0`);
  await settings.evaluate(`document.querySelector('[data-focus="place:taskbar"]').click()`);
  assert.equal(await host(`return settings.walk().find(row => row.key === 'place:taskbar').on`), false);
});

test('settings controls and Back are reachable after the open window narrows', { timeout: 120000 }, async t => {
  const { settings } = await start(t, { config: { places: true } });
  await settings.evaluate('__companions.panel.openApp() && 0');
  await settings.page.send('Emulation.setDeviceMetricsOverride', { width: 608, height: 280, deviceScaleFactor: 2, mobile: false });
  await settings.until(`getComputedStyle(document.querySelector('.companion-settings .back')).display === 'flex'`, 'the narrow layout is active');
  const reachable = selector => settings.evaluate(`(() => {
    const control = document.querySelector(${JSON.stringify(selector)});
    control.scrollIntoView({ block: 'center' });
    const box = control.getBoundingClientRect();
    const over = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return control.contains(over);
  })()`);
  assert.ok(await reachable('[data-focus="place:byHand"]'));
  assert.ok(await reachable('.companion-settings .back'));
  await settings.evaluate(`document.querySelector('.companion-settings .back').click()`);
  assert.ok(await reachable('[data-focus="app"]'));
});

test('a desktop switch has a visible border, thumb and keyboard state in forced colors', { timeout: 120000 }, async t => {
  const { settings } = await start(t, { config: { places: true } });
  const key = '[data-focus="place:taskbar"]';
  await settings.evaluate('__companions.panel.openApp() && 0');
  for (const scheme of ['light', 'dark']) {
    await settings.page.send('Emulation.setEmulatedMedia', { features: [
      { name: 'forced-colors', value: 'active' }, { name: 'prefers-color-scheme', value: scheme },
    ] });
    const read = () => settings.evaluate(`(() => {
      const button = document.querySelector(${JSON.stringify(key)}), thumb = button.firstElementChild;
      const track = getComputedStyle(button), knob = getComputedStyle(thumb), bounds = button.getBoundingClientRect();
      return { checked: button.getAttribute('aria-checked'), border: track.borderTopWidth,
        edge: track.borderTopColor, track: track.backgroundColor, thumb: knob.backgroundColor,
        right: thumb.getBoundingClientRect().left - bounds.left > bounds.width / 3 };
    })()`);
    const start = await read();
    assert.equal(start.border, '1px');
    assert.notEqual(start.edge, start.track);
    assert.notEqual(start.thumb, start.track);
    assert.equal(start.right, start.checked === 'true');
    await settings.evaluate(`document.querySelector(${JSON.stringify(key)}).focus()`);
    for (const type of ['keyDown', 'keyUp']) {
      await settings.page.send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
    }
    await settings.until(`document.querySelector(${JSON.stringify(key)}).getAttribute('aria-checked') !== '${start.checked}'`, 'Space toggled the switch');
    const changed = await read();
    assert.equal(changed.border, '1px');
    assert.notEqual(changed.thumb, changed.track);
    assert.equal(changed.right, !start.right);
  }
});

test('the version is the app\'s, and its button asks the app once, which only looks', { timeout: 120000 }, async t => {
  const { app, asked, host } = await start(t), says = new Set();
  assert.match(await host('return settings.about()[0].label'), /0\.9\.0/);
  assert.deepEqual(asked('check_for_updates'), []);
  for (app.newer of ['newest', 'newer', 'unknown']) says.add(await host('return settings.about()[0].go()'));
  assert.deepEqual([says.size, asked('check_for_updates')], [3, [{}, {}, {}]], 'three answers, in words of their own');
  app.fail.check_for_updates = 1;
  assert.equal(await host('return settings.about()[0].go()'), [...says][2], 'no answer is that it could not look');
});
