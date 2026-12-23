// What the live test does in the settings window (app/by-hand.js), on the real pages in a headless Chrome against an
// app that answers as src-tauri does (fake-app.mjs): it does what a person's hand does, and nothing a person couldn't.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { STRINGS } from '../../ui/strings.js';
import { servePages, startApp } from './fake-app.mjs';
import { notAsMade } from './live/log.mjs';
import { allDesigns, writeSkin } from './live/cast.mjs';
import { dayOf } from './live/day.mjs';

const server = await servePages(), browser = await launchBrowser();
test.after(async () => { await browser.close(); server.close(); });

// The first of the pages' log lines from `from` on that is `ok`.
async function line(app, ok, from = 0) {
  for (const end = Date.now() + 12000; Date.now() < end; await sleep(20)) { const found = app.logged.slice(from).find(ok); if (found) return found; }
  throw new Error(`no such line: ${JSON.stringify(app.logged.slice(-4))}`);
}
async function byHand(app, hand) {
  const from = app.logged.length;
  app.windows.settings.send({ type: 'byHand', ...hand });
  return line(app, e => e.kind === 'settings_did', from);
}

test('a skin is dropped, its companion is renamed, deleted and brought back, and the log says what came of it', { timeout: 60000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'by-hand-'));
  t.after(() => fs.rmSync(folder, { recursive: true }));
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } }), skin = await writeSkin(folder);
  await Promise.all([app.openOverlay(0), app.openOverlay(1)]);
  const settings = await app.openSettings();
  assert.deepEqual(await byHand(app, { does: 'look' }), { overlay: 'settings', kind: 'settings_did', does: 'look', done: true, title: 'Bit', notices: [], hidden: false });

  const dropped = await byHand(app, { does: 'drop', name: 'Nova.png', bytes: [...fs.readFileSync(skin.file)] });
  assert.deepEqual([dropped.done, dropped.on], [true, 'Nova.png'], dropped.why);
  await settings.until(`document.querySelector('.main h1').textContent === 'Nova'`, 'its page');
  const [id] = app.kept.files.keys(), there = as => e => e.kind === 'where' && !notAsMade(e.companions.find(c => c.id === id), as);
  await line(app, there(skin));

  // What can't be clicked: nothing by that name, and what something else covers.
  assert.deepEqual((({ done, why }) => [done, why])(await byHand(app, { does: 'press', on: 'made:nothing' })), [false, 'there is no made:nothing']);
  await settings.evaluate(`document.body.append(Object.assign(document.createElement('div'), { id: 'cover', style: 'position:fixed;inset:0;z-index:99999' }))`);
  assert.match((await byHand(app, { does: 'press', on: 'made:delete' })).why, /out of reach/);
  await settings.evaluate(`document.getElementById('cover').remove()`);
  assert.ok(app.kept.files.has(id), 'nothing was deleted');

  // Typed, and not kept before the person leaves the field: here the window closes.
  assert.equal((await byHand(app, { does: 'type', into: 'made:name', text: 'Ada' })).done, true);
  await sleep(100);
  assert.match(app.kept.files.get(id), /"name":"Nova"/);
  assert.equal(await app.closeSettings(), true);
  assert.match(app.kept.files.get(id), /"name":"Ada"/);
  await line(app, there({ ...skin, name: 'Ada' }));

  await app.openSettings();
  app.windows.settings.send({ type: 'paused', on: true });
  assert.ok([STRINGS.pausedMac, STRINGS.pausedWindows].includes((await byHand(app, { does: 'look' })).notices[0]));
  app.windows.settings.send({ type: 'paused', on: false });
  assert.deepEqual((await byHand(app, { does: 'look' })).notices, []);

  const from = app.logged.length;
  for (const on of [`roster:${id}`, 'made:delete']) { const did = await byHand(app, { does: 'press', on }); assert.equal(did.done, true, did.why); }
  await app.windows.settings.until(`!!document.querySelector('[data-focus="undo:${id}"]')`, 'its Undo');
  assert.equal(app.kept.files.size, 0);
  await line(app, e => e.kind === 'where' && e.overlay === 'overlay-0' && !e.companions.some(c => c.id === id), from);
  const undone = await byHand(app, { does: 'press', on: `undo:${id}` });
  assert.equal(undone.done, true, undone.why);
  await line(app, there({ ...skin, name: 'Ada' }), app.logged.length);
  assert.ok(app.kept.files.has(id));
  assert.deepEqual(app.errors, []);
  await app.close();
});

// A window nobody can see: the browser draws nothing in it and tells its page so, as the system does with a covered or
// a minimized one. (The headless Chrome minimizes its window too.)
test('what changes while nobody can see the window is in the first picture its page draws afterwards', { timeout: 60000 }, async () => {
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } });
  const { page } = await app.openSettings(), { windowId } = await page.send('Browser.getWindowForTarget');
  const put = windowState => page.send('Browser.setWindowBounds', { windowId, bounds: { windowState } }), drawn = () => app.logged.filter(e => e.drawn);
  await byHand(app, { does: 'look', drawn: true });
  assert.equal(drawn().length, 1, 'a window that can be seen is drawn');
  await put('minimized');
  for (const end = Date.now() + 12000; !(await byHand(app, { does: 'look' })).hidden; await sleep(50)) assert.ok(Date.now() < end, 'the page is not hidden');

  app.windows.settings.send({ type: 'byHand', does: 'look', drawn: true });
  app.windows.settings.send({ type: 'paused', on: true });
  const said = [STRINGS.pausedMac, STRINGS.pausedWindows], { notices } = await byHand(app, { does: 'look' });
  assert.ok(said.includes(notices[0]), 'it is in the page at once');
  await sleep(300);
  assert.equal(drawn().length, 1, 'nothing is drawn, so nothing is said about it');
  await put('normal');
  const first = await line(app, e => e.drawn, app.logged.indexOf(drawn()[0]) + 1);
  assert.deepEqual([first.done, first.hidden, first.notices], [true, false, notices]);
  await app.close();
});

test('companions are switched off and others on in the list, as the long run does it (live/day.mjs)', { timeout: 60000 }, async () => {
  const { cast } = dayOf({ seed: 1, rounds: 1, designs: allDesigns(), work: { x: 0, y: 25, width: 1200, height: 755 } }), [first, second] = cast.regulars.slice(1);
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: cast.regulars } });
  await app.openOverlay(0);
  await app.openSettings();
  const there = ids => e => e.kind === 'where' && e.overlay === 'overlay-0' && e.companions.map(c => c.id).sort().join() === [...ids].sort().join();
  await line(app, there(cast.regulars));
  let now = cast.regulars;
  for (const [id, on] of [[first, false], [cast.visitors[0], true], [second, false], [cast.visitors[1], true], [cast.visitors[0], false], [cast.visitors[1], false], [first, true], [second, true]]) {
    const from = app.logged.length, did = await byHand(app, { does: 'press', on: `onscreen:${id}` });
    assert.equal(did.done, true, did.why);
    now = on ? [...now, id] : now.filter(x => x !== id);
    await line(app, there(now), from);
  }
  assert.deepEqual(app.errors, []);
  await app.close();
});
