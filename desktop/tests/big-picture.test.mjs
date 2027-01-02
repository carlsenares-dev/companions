// The menu's big picture in the app: a frame in the settings window with a page of its own (maker/scene.html). It lives under the
// rules the app has for its pages, reaches nothing but the app's own files, and isn't drawn while nobody sees it. The real page in a
// headless Chrome, against an app that answers as src-tauri does (fake-app.mjs), which puts its functions into every frame as the app
// does on Windows.   node --test desktop/tests/big-picture.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, serve } from '../../web/test/harness.mjs';
import { servePages, startApp } from './fake-app.mjs';
import { handsOn } from './window-hands.mjs';

const server = await servePages(), browser = await launchBrowser();
test.after(async () => { await browser.close(); server.close(); });

const FRAME = `document.querySelector('.little-live iframe')`, INSIDE = `${FRAME}.contentWindow`;
const LIVES = `!!${FRAME} && !document.querySelector('.little').matches('.away, .changing, [data-still]')`;

async function start(t) {
  const app = await startApp({ browser, server, frozen: true, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit', 'clippy'] } });
  t.after(() => app.close());
  const settings = await app.openSettings();
  // What the window's rules turned down, from here on.
  await settings.evaluate(`window.refused = []; document.addEventListener('securitypolicyviolation', event => refused.push(event.effectiveDirective + ' ' + event.blockedURI)); 0`);
  await settings.until(LIVES, 'the picture lives', 40000);
  return { app, settings, hand: await handsOn(settings), wrong: () => settings.page.logs.filter(({ level }) => level === 'error') };
}
// How often it's drawn in half a second.
const drawn = settings => settings.evaluate(`new Promise(done => { const its = ${INSIDE}, ask = its.requestAnimationFrame; let n = 0;
  its.requestAnimationFrame = next => ask.call(its, time => { n++; next(time); });
  setTimeout(() => { its.requestAnimationFrame = ask; done(n); }, 500); })`);
const stands = async (settings, what) => { await settings.until(`new Promise(done => setTimeout(done, 200)).then(() => true)`); assert.ok(await drawn(settings) <= 1, `${what}: nothing is drawn`); };
const goesOn = async (settings, what) => { await settings.until(LIVES, `${what}: it lives`, 40000); assert.ok(await drawn(settings) >= 3, `${what}: it's drawn`); };

test('it lives in the settings window, with everybody who is on the screen, and nothing it needs is turned down', { timeout: 120000 }, async t => {
  const { app, settings, hand, wrong } = await start(t);
  assert.equal(await settings.evaluate(`new URL(${FRAME}.src).pathname`), '/maker/scene.html');
  const painted = `(canvas => canvas.width > 0 && canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some(part => part > 0))(${INSIDE}.document.getElementById('canvas'))`;
  await settings.until(painted, 'somebody is to be seen');
  await hand.press('roster:bit');
  await goesOn(settings, 'Bit alone');
  await hand.press('tab:moves');
  await goesOn(settings, 'its moves');
  assert.deepEqual([await settings.evaluate('refused'), wrong(), app.errors], [[], [], []]);
});

test('the frame has nothing of the app’s, and reaches nothing but the app’s own files', { timeout: 120000 }, async t => {
  const elsewhere = await serve({ csp: "default-src 'self'" }), { app, settings } = await start(t), { length } = app.asked;
  t.after(() => elsewhere.close());
  assert.equal(await settings.evaluate(`typeof window.__TAURI__`), 'object', 'the window itself has the app’s functions');
  assert.equal(await settings.evaluate(`typeof ${INSIDE}.__TAURI__`), 'undefined');
  assert.deepEqual(await settings.evaluate(`[...new Set(${INSIDE}.performance.getEntriesByType('resource').map(({ name }) => new URL(name).origin))]`), [server.base]);
  // The way the app is asked, and any other address: from inside neither gets out. The rule of its page that turned an address down, else
  // how the request itself went: 'there', or the name of its error. (Where nobody answers it fails as well.)
  const reaches = (its, address) => settings.evaluate(`new Promise(done => {
    const its = ${its}, address = ${JSON.stringify(address)};
    its.document.addEventListener('securitypolicyviolation', event => { if (address.startsWith(event.blockedURI)) done(event.effectiveDirective); });
    its.fetch(address, { mode: 'no-cors' }).then(() => done('there'), error => setTimeout(() => done(error.name), 1000));
  })`);
  for (const address of ['http://ipc.localhost/set_hidden', 'https://ipc.localhost/set_hidden', 'ipc://localhost/set_hidden', `${elsewhere.base}/README.md`]) assert.equal(await reaches(INSIDE, address), 'connect-src', address);
  assert.equal(await reaches('window', 'https://ipc.localhost/set_hidden'), 'TypeError', 'the window itself may ask there, and here nobody answers');
  assert.equal(await reaches(INSIDE, `${server.base}/maker/scene.html`), 'there');
  assert.deepEqual(app.asked.slice(length).filter(({ command }) => command === 'set_hidden'), []);
});

test('no page from anywhere else gets into a frame of the window', { timeout: 120000 }, async t => {
  const elsewhere = await serve({ csp: "default-src 'self'" }), { settings } = await start(t);
  t.after(() => elsewhere.close());
  for (const address of [`${elsewhere.base}/maker/scene.html`, 'data:text/html,hello']) {
    await settings.evaluate(`refused.length = 0; document.body.append(Object.assign(document.createElement('iframe'), { id: 'other', src: ${JSON.stringify(address)} })); 0`);
    await settings.until(`refused.some(one => one.startsWith('frame-src'))`, `${address.slice(0, 30)} is turned down`);
    await settings.evaluate(`document.getElementById('other').remove()`);
  }
});

test('it rests while nobody sees the window, while an editor lies over it and on a page without it, and goes on afterwards', { timeout: 180000 }, async t => {
  const { settings, hand } = await start(t);
  await goesOn(settings, 'at first');
  // (What the system tells the page of a window that is covered, minimized or closed to the tray.)
  const hidden = on => settings.evaluate(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => ${on} }); document.dispatchEvent(new Event('visibilitychange')); 0`);
  await hidden(true);
  await stands(settings, 'nobody sees the window');
  await hidden(false);
  await goesOn(settings, 'seen again');
  await hand.press('appentry');
  await stands(settings, 'Settings has no picture');
  await hand.press('roster:bit');
  await goesOn(settings, 'Bit’s page');
  await hand.press('skins:make');
  await settings.until(`!!document.querySelector('.companion-maker .ed-paper')`, 'the editor');
  await stands(settings, 'an editor lies over it');
  await hand.press('.companion-maker [data-focus="back"]');
  await goesOn(settings, 'the editor is closed');
});
