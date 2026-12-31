// Drawings somebody still works on, in the app: what src-tauri/src/drafts.rs says of their files is what the page says
// (engine/made-file.js), and the settings window's page keeps them, uses them and closes without losing one. The page is
// the real one, in a headless Chrome with a disposable profile, against an app that answers as src-tauri does
// (fake-app.mjs).   node --test desktop/tests/drafts.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { launchBrowser, ROOT, sleep } from '../../web/test/harness.mjs';
import { KINDS, MAX_FILE, MOST_MADE, newMadeId, objectWork, readDraft, sceneWork, WORKS, writeDraft } from '../../engine/made-file.js';
import { FREE_BY } from '../../engine/made-source.js';
import { build } from '../../maker/plans/free.js';
import { STRINGS } from '../../ui/strings.js';
import { servePages, startApp } from './fake-app.mjs';

const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const bit = JSON.parse(read('tools/maker/bit.json')), LETTER = Object.keys(bit.colors)[0];
const colored = color => ({ ...bit, colors: { ...bit.colors, [LETTER]: color } });

test('a draft is the same file for the app as for the page', () => {
  const drafts = read('desktop/src-tauri/src/drafts.rs'), kept = read('desktop/src-tauri/src/kept.rs');
  const constant = (code, name) => new RegExp(`^(?:pub )?const ${name}: [^=]+ = (.+);$`, 'm').exec(code)?.[1];
  const file = JSON.parse(writeDraft({ name: 'Moss', was: null, source: bit }));
  assert.equal(JSON.parse(constant(drafts, 'FORMAT')), file.format);
  assert.equal(Number(constant(drafts, 'VERSION')), file.version);
  assert.deepEqual(JSON.parse(constant(drafts, 'FIELDS')), Object.keys(file));
  assert.equal(Number(constant(drafts, 'BY')), FREE_BY);
  // What has drafts of a version of its own (KINDS), and what beside the thing is in there.
  assert.deepEqual(JSON.parse(constant(drafts, 'APART')), WORKS.filter(plan => KINDS[`companion-${plan}`].draftVersion));
  for (const [plan, make, name] of [['object', objectWork, 'candle.object'], ['scene', sceneWork, 'up-on-a-block.scene']]) {
    const its = JSON.parse(writeDraft({ source: make(JSON.parse(read(`tools/scenes/${name}.json`))) }));
    assert.equal(Number(constant(drafts, 'APART_VERSION')), its.version);
    assert.equal(Number(constant(drafts, 'APART_BY')), its.source.by);
    assert.deepEqual([...JSON.parse(constant(drafts, 'APART_FIELDS')), plan].sort(), Object.keys(its.source).sort());
  }
  const product = constant(kept, 'MAX_FILE').split('*').map(Number);
  assert.equal(product.reduce((a, b) => a * b), MAX_FILE);
  assert.equal(Number(constant(kept, 'MAX_COUNT')), MOST_MADE);
});

test('the settings window may ask for each of its commands, and the app knows them', () => {
  const commands = ['draft_save', 'draft_delete', 'draft_restore'], allowed = JSON.parse(read('desktop/src-tauri/capabilities/settings.json')).permissions;
  for (const command of commands) {
    assert.ok(allowed.includes(`allow-${command.replaceAll('_', '-')}`), command);
    assert.ok(read('desktop/src-tauri/build.rs').includes(`"${command}"`), command);
    assert.ok(read('desktop/src-tauri/src/lib.rs').includes(`drafts::${command},`), command);
    assert.ok(read('desktop/src-tauri/src/drafts.rs').includes(`pub async fn ${command}(`), command);
  }
  assert.ok(!read('desktop/src-tauri/capabilities/overlay.json').includes('draft'), 'an overlay may not');
});

test('the settings window keeps a drawing, makes it a companion, and does not close over one that is not kept', { timeout: 120000 }, async t => {
  const server = await servePages(), browser = await launchBrowser();
  t.after(async () => { await browser.close(); server.close(); });
  const kept = { files: new Map(), store: { language: 'en' }, cast: ['bit'] }, app = await startApp({ browser, server, kept });
  await Promise.all([app.openOverlay(0), app.openOverlay(1)]);
  let settings = await app.openSettings();
  const id = newMadeId(), color = n => `#${String(n).padStart(6, '0')}`, draft = () => (kept.drafts.has(id) ? readDraft(kept.drafts.get(id)).source.colors[LETTER] : null);
  const page = async () => { settings = app.windows.settings ?? await app.openSettings(); return settings; };
  const keep = n => settings.evaluate(`void __companions.drafts.keep('${id}', ${JSON.stringify(colored(color(n)))}, 'Moss')`);
  const notice = async words => settings.until(`document.querySelector('.notices').textContent.includes(${JSON.stringify(words)})`, words);

  // Colored a moment ago: the window sends it before it closes, and has it again when it's opened.
  await keep(1);
  assert.equal(await app.closeSettings(), true);
  assert.equal(draft(), color(1));
  await page();
  const opened = await settings.evaluate(`__companions.drafts.open('${id}')`);
  assert.deepEqual([opened.name, opened.from, opened.source.colors[LETTER]], ['Moss', 'draft', color(1)]);
  assert.equal(kept.files.size, 0);

  // One the app refuses keeps the window open, says which and why, and is tried again. Then nothing is unsaved.
  app.fail.draft_save = true;
  await keep(2);
  assert.equal(await app.closeSettings(), false);
  await notice(`Moss: ${STRINGS['made.draft.no.write-failed']}`);
  app.fail.draft_save = 0;
  for (const end = Date.now() + 15000; app.stayed; await sleep(20)) if (Date.now() > end) assert.fail('the app never heard that all is saved');
  assert.equal(draft(), color(2));

  // A companion's change that is never answered doesn't hold a drawing back. It was said once, so the window goes.
  app.gates.set_on_screen = new Promise(() => {});
  await settings.evaluate(`void __companions.made.setOnScreen('bit', false)`);
  await keep(3);
  assert.equal(await app.closeSettings(), false);
  assert.equal(draft(), color(3));
  assert.equal(await app.closeSettings(), true);
  delete app.gates.set_on_screen;

  // Used: a companion of that id, on an overlay, and no draft any more. The overlays never heard of one.
  await page();
  const used = await settings.evaluate(`(async () => {
    const { drafts } = __companions, { source, name } = await drafts.open('${id}');
    return drafts.use('${id}', { design: ${JSON.stringify(build(colored(color(3)), { name: 'Moss' }).design)}, source, name });
  })()`);
  assert.deepEqual(used, { id, became: 'kept', onScreen: true });
  assert.deepEqual([[...kept.files.keys()], kept.drafts.size, kept.cast.includes(id)], [[id], 0, true]);
  await app.windows['overlay-0'].until(`__companions.runtime.inspect.cast.some(c => c.design.id === '${id}')`, 'it is on the overlay');

  // Deleted and brought back with the menu's own buttons' calls: its draft goes and comes with it.
  await keep(4);
  assert.equal((await settings.evaluate(`__companions.made.remove('${id}')`)).id, id);
  assert.deepEqual([kept.files.size, draft()], [0, null]);
  assert.equal((await settings.evaluate(`__companions.made.restore('${id}')`)).id, id);
  for (const end = Date.now() + 5000; draft() !== color(4); await sleep(20)) if (Date.now() > end) assert.fail(`the draft is ${draft()}`);
  assert.equal(kept.files.size, 1);
  assert.deepEqual(app.errors.filter(line => !line.includes('write-failed')), []);
  await app.close();
});
