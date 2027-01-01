// "Less flashing" in the app: its settings window and two overlays, the real pages, against an app that answers as src-tauri does
// (fake-app.mjs). And a file that somebody opens there: the question before it, and that its animation rests on every monitor then.
//   node --test desktop/tests/less-flashing.test.mjs
import { moved } from '../../tools/lib/play-windows.mjs';      // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { writeAnimation } from '../../engine/own-file.js';
import { KEYS } from '../app/store.js';
import { servePages, startApp } from './fake-app.mjs';
import { handsOn } from './window-hands.mjs';

const server = await servePages(), browser = await launchBrowser();
test.after(async () => { await browser.close(); server.close(); });

async function soon(fits, what, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (await fits()) return;
  assert.fail(`not in time: ${what}`);
}
const flashing = win => win.evaluate(`import('/engine/less-flashing.js').then(m => m.lessFlashing())`);

test('one switch for every monitor and the settings window: off at first, followed at once, and on after a restart', { timeout: 120000 }, async t => {
  const kept = { files: new Map(), store: { language: 'en' }, cast: ['bit'] };
  let app = await startApp({ browser, server, kept });
  t.after(() => app.close());
  const windows = async () => [await app.openOverlay(0), await app.openOverlay(1), await app.openSettings()], all = async open => Promise.all(open.map(flashing));
  let open = await windows();
  assert.deepEqual(await all(open), [false, false, false]);
  let hand = await handsOn(open[2]);
  await hand.press('appentry');
  assert.equal(await hand.isOn('lessFlashing'), false);
  await hand.press('lessFlashing');
  await hand.turned('lessFlashing', true);
  await soon(async () => (await all(open)).every(Boolean), 'all of them have it');
  assert.equal(kept.store[KEYS.lessFlashing], 'true');
  await app.close();
  app = await startApp({ browser, server, kept });
  open = await windows();
  assert.deepEqual(await all(open), [true, true, true], 'as soon as there is anybody');
  hand = await handsOn(open[2]);
  await hand.press('appentry');
  assert.equal(await hand.isOn('lessFlashing'), true);
  await hand.press('lessFlashing');
  await hand.turned('lessFlashing', false);
  await soon(async () => !(await all(open)).some(Boolean), 'and off again');
  await hand.undo();
  await soon(async () => (await all(open)).every(Boolean), 'and Undo');
  assert.deepEqual(app.errors, []);
});

// A file is dropped on the window, as the browser tells of it.
const drop = (win, name, text) => win.evaluate(`(() => {
  const dataTransfer = new DataTransfer();
  dataTransfer.items.add(new File([${JSON.stringify(text)}], ${JSON.stringify(name)}, { type: 'application/json' }));
  for (const type of ['dragenter', 'dragover', 'drop']) document.documentElement.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));
})()`);
const QUESTION = '.ask [role="checkbox"]', OPEN = '.ask [data-focus$=":first"]';

test('a file somebody opens: asked first, and with Less flashing on its animation rests on every monitor while their own plays', { timeout: 120000 }, async t => {
  const OWN = 'my-000000000050', THEIRS = 'my-000000000051', NEXT = 'my-000000000052', file = (n, id, name) => writeAnimation({ for: 'bit', ...moved(n, id, 'idle', name) });
  const kept = { files: new Map([[OWN, file(1, OWN, 'Mine')]]), store: { language: 'en', [KEYS.lessFlashing]: 'true' }, cast: ['bit'] };
  let app = await startApp({ browser, server, kept });
  t.after(() => app.close());
  // Which of the two plays for Bit, on the first monitor.
  const playing = win => win.evaluate(`import('/engine/play-pictures.js').then(({ playOf }) => { const me = __companions.runtime.inspect.cast.find(c => c.design.id === 'bit'); return [${JSON.stringify(OWN)}, ${JSON.stringify(THEIRS)}].filter(id => playOf(me, 'bit.' + id)); })`);
  const there = async (win, ...ids) => soon(async () => (await playing(win)).join() === ids.join(), `${ids.join(' and ')} on the first monitor`);
  let overlay = await app.openOverlay(0), settings = await app.openSettings(), hand = await handsOn(settings);
  await there(overlay, OWN);
  await drop(settings, 'given.json', file(2, THEIRS, 'Theirs'));
  await hand.sees(QUESTION);
  assert.deepEqual([[...kept.files.keys()], kept.store['files.opened'], await settings.evaluate(`document.body.textContent.includes('Theirs')`)], [[OWN], undefined, false], 'nothing is kept or shown of it yet');
  await new Promise(done => setTimeout(done, 450));            // (a click that comes right after the question was meant for something else)
  await hand.press(QUESTION, OPEN);
  await soon(() => kept.files.has(THEIRS), 'its file');
  assert.deepEqual([kept.store['files.opened'], kept.store['files.ask']], [JSON.stringify([THEIRS]), 'false']);
  const asked = app.asked.filter(({ command, args }) => command === 'made_save' || args?.key === 'files.opened').map(({ command }) => command);
  assert.deepEqual(asked, ['store_set', 'made_save'], 'the list goes to the app before the file does, so the app can be closed at any moment');
  await soon(() => overlay.evaluate(`__companions.runtime.inspect.cast.find(c => c.design.id === 'bit').design.plays?.length === 2`), 'the first monitor has both');
  await there(overlay, OWN);
  await hand.press('appentry', 'lessFlashing');
  await there(overlay, OWN, THEIRS);
  await hand.press('lessFlashing');
  await there(overlay, OWN);
  await app.close();

  app = await startApp({ browser, server, kept });
  overlay = await app.openOverlay(0); settings = await app.openSettings(); hand = await handsOn(settings);
  await soon(() => overlay.evaluate(`__companions.runtime.inspect.cast.find(c => c.design.id === 'bit')?.design.plays?.length === 2`), 'both are there after a restart');
  await there(overlay, OWN);
  await drop(settings, 'next.json', file(3, NEXT, 'Another'));
  await soon(() => kept.files.has(NEXT), 'opened without a question, as they said before the restart');
  assert.deepEqual(app.errors, []);
});
