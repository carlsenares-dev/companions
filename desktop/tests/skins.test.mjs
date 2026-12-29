// A skin somebody makes for a companion in the settings window (ui/skins-menu.js, maker/editor/skin-editor.js): what is colored there
// is kept whichever way the window goes, as for a companion itself (drawing.test.mjs, which says how the page and the app are here).
//   node --test desktop/tests/skins.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { readDraft } from '../../engine/made-file.js';
import { openColoring } from '../../maker/coloring.js';
import { createFigures } from '../../maker/editor/figure.js';
import { STRINGS } from '../../ui/strings.js';
import { servePages, startApp } from './fake-app.mjs';

const HANDS = `(() => {
  const one = selector => document.querySelector(selector), on = key => one('[data-focus="' + CSS.escape(key) + '"]');
  const at = ([c, r]) => { const paper = one('.ed-paper'), b = paper.getBoundingClientRect(), sq = parseFloat(paper.style.getPropertyValue('--sq')); return { clientX: b.left + (c + .5) * sq, clientY: b.top + (r + .5) * sq }; };
  const send = (type, square) => one('.ed-paper').dispatchEvent(new PointerEvent(type, { ...at(square), pointerId: 1, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, bubbles: true, cancelable: true }));
  window.hands = { one, on, send, click(key) { const button = on(key); if (!button) throw new Error('nothing called ' + key); button.focus(); button.click(); },
    stroke(square) { send('pointerdown', square); send('pointerup', square); }, color: hex => one('.ed-colors [data-color="' + hex + '"]').click(),
    pencil: () => one('.ed-paper').dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true, cancelable: true })),
    words: () => [...document.querySelectorAll('.notice p')].map(p => p.textContent) };
})()`;
const RED = '#e5484d', BLUE = '#3db4f5', GREEN = '#96d35f', ANY = 'my-000000000000', BIT = JSON.parse(readFileSync(new URL('../../companions/bit/design.json', import.meta.url), 'utf8'));
// The squares of Bit's jacket on the skin's grid.
const JACKET = (({ skins, ...bare }) => createFigures(bare, ANY).at('front', openColoring(bare, { id: ANY, name: 'x' }).worn()).squares.filter(({ key, letter }) => key === 'front' && letter === 'B').map(({ c, r }) => [c, r]))(BIT);

test('a skin that is colored in the settings window is kept, however it closes', { timeout: 120000 }, async t => {
  const server = await servePages(), browser = await launchBrowser();
  t.after(async () => { await browser.close(); server.close(); });
  const kept = { files: new Map(), store: { language: 'en' }, cast: ['bit'] }, app = await startApp({ browser, server, kept });
  await app.openOverlay(0);
  let settings;
  const does = code => settings.evaluate(`(() => { ${code} })()`), grid = () => settings.until(`hands.one('.ed-paper')`, 'the grid'), ready = () => settings.until(`hands.on('use') && !hands.on('use').hasAttribute('aria-disabled')`, '“Use it” can be pressed', 20000);
  const open = async key => {
    settings = app.windows.settings ?? await app.openSettings();
    await settings.evaluate(HANDS);
    await does(`__companions.panel.choose('bit')`);
    await settings.until(`hands.on('${key}')`, key);
    await does(`hands.click('${key}')`);
    await grid();
  };
  const until = async (done, what) => { for (const end = Date.now() + 10000; !done(); await sleep(20)) if (Date.now() > end) assert.fail(`never: ${what}`); };
  // What is kept of it, as one text: the unfinished one, and the skin itself.
  const draft = () => { const [text] = kept.drafts.values(); return text ? JSON.stringify(readDraft(text).source) : ''; }, file = () => [...kept.files.values()][0] ?? '';

  // A new one, closed with a stroke still held.
  await open('skins:make');
  await does(`hands.color('${RED}'); hands.stroke(${JSON.stringify(JACKET[0])}); hands.pencil(); hands.color('${BLUE}'); hands.send('pointerdown', ${JSON.stringify(JACKET[3])});`);
  assert.equal(await app.closeSettings(), true);
  assert.deepEqual([draft().includes(RED), draft().includes(BLUE), kept.files.size], [true, true, 0], draft());
  const { id } = readDraft([...kept.drafts.values()][0]).source, key = `bit:${id}`;

  // Opened again it goes on, and Bit wears it, on the overlay too.
  await open(`skin:continue:${key}`);
  await ready();
  await does(`hands.click('use')`);
  await settings.until(`!hands.one('.companion-maker') && document.activeElement.dataset.focus === 'own:${id}'`, 'its tile on Bit’s page');
  assert.deepEqual([[...kept.files.keys()], kept.drafts.size], [[id], 0]);
  await app.windows['overlay-0'].until(`__companions.runtime.getCompanion('bit').skin === '${id}' && __companions.runtime.inspect.cast.find(c => c.design.id === 'bit')?.design.skins?.['${id}']`, 'Bit wears it on the overlay');

  // Closed while "Use it" is under way: the skin is changed, and what was colored since is kept as unfinished.
  await does(`hands.click('skin:change:${key}')`);
  await grid();
  await does(`hands.pencil(); hands.color('${GREEN}'); hands.stroke(${JSON.stringify(JACKET[6])});`);
  await ready();
  // (Long enough for a busy computer, where the two saves can take longer than the app's own 0.7 s: then the window rightly stays.)
  Object.assign(app, { patience: 5000, limit: 8000 });
  app.gates.made_save = sleep(350);
  await does(`hands.click('use')`);
  await settings.until(`hands.on('use').getAttribute('aria-busy') === 'true'`, 'a busy button');
  await does(`hands.color('#ffd34e'); hands.stroke(${JSON.stringify(JACKET[8])});`);
  assert.equal(await app.closeSettings(), true);
  assert.equal(app.timeWasUp, undefined);
  delete app.gates.made_save; delete app.patience; delete app.limit;
  assert.deepEqual([file().includes(GREEN), file().includes('#ffd34e'), draft().includes('#ffd34e')], [true, false, true], file());

  // One the app refuses keeps the window open, with the editor as it was, and whose it is and why, said once. Then it's kept.
  await open(`skin:change:${key}`);
  app.fail.draft_save = true;
  await does(`hands.pencil(); hands.color('#f58f3c'); hands.stroke(${JSON.stringify(JACKET[9])}); hands.send('pointerdown', ${JSON.stringify(JACKET[10])});`);
  assert.equal(await app.closeSettings(), false);
  await settings.until(`hands.words().length`, 'why');
  const words = await does(`return hands.words()`), why = `${STRINGS['made.mySkin']}: ${STRINGS['made.draft.no.write-failed']}`;
  assert.equal(words.join(' ').split(why).length, 2, JSON.stringify(words));
  assert.ok(await does(`return !!hands.one('.companion-maker .ed-paper') && !hands.one('[inert]')`));
  app.fail.draft_save = 0;
  await until(() => draft().includes('#f58f3c'), 'the next try');
  await until(() => !app.stayed, 'the app hears that all is saved');
  await settings.until(`!hands.words().length`, 'the words to go');

  // Deleted when the app doesn't do it: its line says so. Then with its Undo.
  await does(`hands.click('back')`);
  await settings.until(`hands.on('skin:delete:${key}')`, 'Delete');
  const wrong = () => [...app.errors, ...settings.page.logs.filter(({ level }) => level === 'error').map(({ text }) => text)].filter(line => !line.includes('write-failed'));
  assert.deepEqual(wrong(), []);
  app.fail.made_delete = true;
  await does(`hands.click('skin:delete:${key}')`);
  await settings.until(`hands.one('.page .draft .draft-name').textContent.includes(${JSON.stringify(STRINGS['made.no.not-deleted'])})`, 'that it didn’t work');
  assert.ok(kept.files.has(id));
  app.fail.made_delete = 0;
  await does(`hands.click('skin:delete:${key}')`);
  await settings.until(`hands.on('skin:undo:${key}')`, 'an Undo');
  assert.deepEqual([kept.files.size, kept.drafts.size], [0, 0]);
  await does(`hands.click('skin:undo:${key}')`);
  await settings.until(`hands.on('own:${id}')?.classList.contains('on')`, 'the skin');
  await until(() => kept.files.size === 1 && kept.drafts.size === 1, 'the skin and its unfinished changes');
  assert.ok(wrong().length <= 1, JSON.stringify(wrong()));     // (the page says once that the app didn't delete it)
  await app.close();
});

test('more than 64 colors: the window stays once and says what isn’t kept, and closes the next time', { timeout: 60000 }, async t => {
  const server = await servePages(), browser = await launchBrowser();
  t.after(async () => { await browser.close(); server.close(); });
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } }), settings = await app.openSettings();
  await settings.evaluate(HANDS);
  const does = code => settings.evaluate(`(async () => { ${code} })()`);
  await does(`__companions.panel.choose('bit')`);
  await settings.until(`hands.on('skins:make')`, 'the button');
  await does(`hands.click('skins:make')`);
  await settings.until(`hands.one('.ed-paper')`, 'the grid');
  // Each square of the jacket in a color of its own, as somebody picks one that isn't offered. (M: only the side that is colored.)
  await does(`hands.pencil(); hands.one('.ed-paper').dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true, cancelable: true })); for (const [i, square] of ${JSON.stringify(JACKET.slice(0, 70))}.entries()) {
    hands.one('.ed-plus').click(); const code = hands.one('.ed-code'); code.value = '#' + (0x401020 + i * 0x010203).toString(16);
    for (const type of ['input', 'change']) code.dispatchEvent(new Event(type, { bubbles: true }));
    hands.click('chooser:done'); hands.stroke(square); await new Promise(done => setTimeout(done)); }`);
  const says = STRINGS['made.skin.lostColors'].replace('{skin}', STRINGS['made.mySkin']);
  await settings.until(`hands.on('use').title.startsWith('A skin can have 64 colors')`, 'too many colors');
  assert.equal(await app.closeSettings(), false);
  await settings.until(`hands.words().length`, 'what isn’t kept');
  const words = await does(`return hands.words()`);
  assert.equal(words.join(' ').split(says).length, 2, JSON.stringify(words));
  assert.equal(await app.closeSettings(), true);
  await app.close();
});

test('the window closes while a discarded skin comes back, or can’t: the words have its name', { timeout: 60000 }, async t => {
  const server = await servePages(), browser = await launchBrowser();
  t.after(async () => { await browser.close(); server.close(); });
  const kept = { files: new Map(), store: { language: 'en' }, cast: ['bit'] }, app = await startApp({ browser, server, kept }), settings = await app.openSettings();
  await settings.evaluate(HANDS);
  const does = code => settings.evaluate(`(() => { ${code} })()`), notMine = words => !words.includes(STRINGS['made.mySkin']);
  const until = async (done, what) => { for (const end = Date.now() + 10000; !done(); await sleep(20)) if (Date.now() > end) assert.fail(`never: ${what}`); };
  await does(`__companions.panel.choose('bit')`);
  await settings.until(`hands.on('skins:make')`, 'the button');
  await does(`hands.click('skins:make')`);
  await settings.until(`hands.one('.ed-paper')`, 'the grid');
  await does(`const name = hands.one('.ed-name'); name.focus(); name.value = 'Sunset'; name.dispatchEvent(new Event('input', { bubbles: true })); name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    hands.color('${RED}'); hands.stroke(${JSON.stringify(JACKET[0])}); hands.click('back');`);
  await until(() => kept.drafts?.size === 1, 'the unfinished skin');
  const key = `bit:${readDraft([...kept.drafts.values()][0]).source.id}`, discard = async () => {
    await settings.until(`hands.on('skin:discard:${key}')`, 'Discard');
    await does(`hands.click('skin:discard:${key}')`);
    await settings.until(`hands.on('skin:undo:${key}')`, 'an Undo');
    await until(() => !kept.drafts.size, 'it to go');
  };
  const closes = async () => { assert.equal(await app.closeSettings(), false); await settings.until(`hands.words().length`, 'why'); return (await does(`return hands.words()`)).join(' '); };
  await discard();
  // (It comes back only once the window has said why it stays: that takes longer on a busy computer.)
  let comesBack; app.gates.draft_restore = new Promise(done => { comesBack = done; });
  await does(`hands.click('skin:undo:${key}')`);
  let words = await closes();
  comesBack();
  assert.ok(words.includes(`Sunset: ${STRINGS['closing.notYet']}`) && notMine(words), words);
  await until(() => kept.drafts.size === 1, 'it to come back');
  await until(() => !app.stayed, 'the app hears that all is saved');
  await discard();
  app.gates.draft_restore = sleep(300);
  app.fail.draft_restore = true;
  await does(`hands.click('skin:undo:${key}')`);
  words = await closes();
  assert.ok(words.includes('Sunset: ') && notMine(words), words);
  await app.close();
});
