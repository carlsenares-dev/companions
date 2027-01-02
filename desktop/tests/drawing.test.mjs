// Coloring a companion in the settings window (ui/drawing.js, maker/editor/): what somebody colors there is kept
// whichever way the window goes, also with a stroke that is still held, or while "Use it" is under way. The page is the
// real one, in a headless Chrome with a disposable profile and under the app's own rules for its pages, against an app
// that answers as src-tauri does (fake-app.mjs).   node --test desktop/tests/drawing.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { readDraft, readMade } from '../../engine/made-file.js';
import { STRINGS } from '../../ui/strings.js';
import { servePages, startApp } from './fake-app.mjs';

// What a person does, in the page.
const HANDS = `(() => {
  const one = selector => document.querySelector(selector), on = key => one('[data-focus="' + CSS.escape(key) + '"]');
  const at = ([c, r]) => { const paper = one('.ed-paper'), b = paper.getBoundingClientRect(), sq = parseFloat(paper.style.getPropertyValue('--sq')); return { clientX: b.left + (c + .5) * sq, clientY: b.top + (r + .5) * sq }; };
  const send = (type, square) => one('.ed-paper').dispatchEvent(new PointerEvent(type, { ...at(square), pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, bubbles: true, cancelable: true }));
  window.hands = { one, on, send, click(key) { const button = on(key); if (!button) throw new Error('nothing called ' + key); button.focus(); button.click(); },
    stroke(...squares) { send('pointerdown', squares[0]); for (const square of squares.slice(1)) send('pointermove', square); send('pointerup', squares.at(-1)); },
    words: () => [...document.querySelectorAll('.notice p')].map(p => p.textContent) };
})()`;
const has = (art, [c, r]) => (art?.[r]?.[c] ?? '.') !== '.';

test('what is colored in the settings window is kept, however it closes', { timeout: 120000 }, async t => {
  const server = await servePages(), browser = await launchBrowser();
  t.after(async () => { await browser.close(); server.close(); });
  const kept = { files: new Map(), store: { language: 'en' }, cast: ['bit'] }, app = await startApp({ browser, server, kept });
  await app.openOverlay(0);
  let settings;
  const open = async () => { settings = app.windows.settings ?? await app.openSettings(); await settings.evaluate(HANDS); };
  const does = code => settings.evaluate(`(() => { ${code} })()`), grid = () => settings.until(`hands.one('.ed-paper')`, 'the grid'), ready = () => settings.until(`hands.on('use') && !hands.on('use').hasAttribute('aria-disabled')`, '“Use it” can be pressed', 20000);
  const draft = id => (kept.drafts.has(id) ? readDraft(kept.drafts.get(id)).source.front.art : null), companion = id => (kept.files.has(id) ? readMade(kept.files.get(id), { id, source: true }).source.front.art : null);
  const until = async (done, what) => { for (const end = Date.now() + 10000; !done(); await sleep(20)) if (Date.now() > end) assert.fail(`never: ${what}`); };

  // A new one, closed with the last stroke still held.
  await open();
  await does(`hands.click('makeentry')`);
  await settings.until(`hands.on('make:companion')`, 'Make your own');
  await does(`hands.click('make:companion')`);
  await settings.until(`hands.on('made:color')`, 'what to begin with');
  await does(`hands.click('made:color'); hands.click('start:empty');`);
  await grid(); await does(`hands.click('kind:noLegs');`);
  await does(`for (let r = 5; r < 11; r++) hands.stroke([5, r], [7, r]); hands.send('pointerdown', [2, 2]); hands.send('pointermove', [4, 2]);`);
  assert.equal(await app.closeSettings(), true);
  const [id] = kept.drafts.keys();
  assert.ok(has(draft(id), [5, 5]) && has(draft(id), [4, 2]), `kept: ${draft(id)}`);

  // Opened again it goes on, and becomes a companion on the screen.
  await open();
  await does(`hands.click('makeentry')`);
  await settings.until(`hands.on('continue:${id}')`, 'Continue');
  await does(`hands.click('continue:${id}')`);
  await grid(); await ready();
  await does(`hands.click('use')`);
  await settings.until(`!hands.one('.companion-maker') && hands.on('made:edit')`, 'its page');
  assert.deepEqual([[...kept.files.keys()], kept.drafts.size, kept.cast.includes(id)], [[id], 0, true]);
  await app.windows['overlay-0'].until(`__companions.runtime.inspect.cast.some(c => c.design.id === '${id}')`, 'it is on the overlay');

  // Closed while "Use it" is under way: the companion is changed, and what was colored since is its draft.
  await does(`hands.click('made:edit')`);
  await grid(); await ready();
  await does(`hands.stroke([1, 13])`);
  await ready();
  // (Long enough for a busy computer, where the two saves can take longer than the app's own 0.7 s: then the window rightly stays.)
  Object.assign(app, { patience: 5000, limit: 8000 });
  app.gates.made_save = sleep(350);
  await does(`hands.click('use')`);
  await settings.until(`hands.on('use').getAttribute('aria-busy') === 'true'`, 'a busy button');
  await does(`hands.stroke([2, 14])`);
  assert.equal(await app.closeSettings(), true);
  assert.equal(app.timeWasUp, undefined);
  delete app.gates.made_save; delete app.patience; delete app.limit;
  assert.ok(has(companion(id), [1, 13]) && !has(companion(id), [2, 14]), `the companion: ${companion(id)}`);
  assert.ok(has(draft(id), [2, 14]), `its draft: ${draft(id)}`);

  // One the app refuses keeps the window open, with the editor as it was and the reason said once. Then it's kept.
  await open();
  await does(`__companions.panel.choose('${id}')`);
  await settings.until(`hands.on('continue:${id}')`, 'Continue');
  await does(`hands.click('continue:${id}')`);
  await grid();
  app.fail.draft_save = true;
  await does(`hands.stroke([3, 14]); hands.send('pointerdown', [4, 14]);`);
  assert.equal(await app.closeSettings(), false);
  await settings.until(`hands.words().length`, 'why');
  const why = STRINGS['made.draft.no.write-failed'], words = await does(`return hands.words()`);
  assert.equal(words.filter(text => text.includes(why)).length, 1, JSON.stringify(words));
  assert.ok(await does(`return !!hands.one('.companion-maker .ed-paper') && !hands.one('[inert]')`));
  app.fail.draft_save = 0;
  await until(() => has(draft(id), [4, 14]), 'the next try');
  await settings.until(`hands.one('.ed-state').textContent === ${JSON.stringify(STRINGS['editor.kept'])}`, '“Draft kept”');
  await until(() => !app.stayed, 'the app hears that all is saved');

  // Discarded, when the app doesn't do it: it says so and the drawing is still there. Then with its Undo.
  await does(`hands.click('back')`);
  await settings.until(`hands.on('discard:${id}')`, 'Discard');
  app.fail.draft_delete = true;
  await does(`hands.click('discard:${id}')`);
  await settings.until(`hands.one('.page .notes .note').textContent.includes(${JSON.stringify(STRINGS['made.no.not-deleted'])})`, 'that it didn’t work');
  assert.ok(draft(id));
  app.fail.draft_delete = 0;
  await does(`hands.click('discard:${id}')`);
  await settings.until(`hands.on('undo:draft:${id}')`, 'an Undo');
  assert.equal(draft(id), null);
  await does(`hands.click('undo:draft:${id}')`);
  await settings.until(`hands.on('continue:${id}')`, 'Continue');
  assert.ok(has(draft(id), [4, 14]));
  assert.deepEqual(app.errors.filter(line => !line.includes('write-failed')), []);
  assert.deepEqual(settings.page.logs.filter(({ level, text }) => level === 'error' && !text.includes('write-failed')), []);
  await app.close();
});
