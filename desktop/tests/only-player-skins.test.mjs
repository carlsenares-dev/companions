// What somebody else made stays out, in the real pages: only a player skin (PNG) comes in (engine/from-others.js, off as it's shipped).
// The settings window against an app that answers as src-tauri does (fake-app.mjs), and the preview, in a headless Chrome with a
// disposable profile. Everything that needs no browser: tools/only-player-skins.test.mjs.
//   node --test desktop/tests/only-player-skins.test.mjs
import { SAMPLES } from '../../tools/lib/made-samples.mjs';    // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { launchBrowser, openTarget, serve, sleep } from '../../web/test/harness.mjs';
import { encodePng } from '../../maker/skin/index.js';
import { TEST_SKINS } from '../../tools/skin/test-skins.mjs';
import { STRINGS } from '../../ui/strings.js';
import { servePages, startApp } from './fake-app.mjs';

let server, preview, browser, app = null;
before(async () => { server = await servePages(); preview = await serve({ csp: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:" }); browser = await launchBrowser(); });
after(async () => { await browser?.close(); server?.close(); preview?.close(); });

const A = 'my-000000000001', B = 'my-000000000002', NO = STRINGS['made.take.no.from-others'];
const PNG = await encodePng(TEST_SKINS.gardener.draw());
// A file in the page, as `files`: something that is dragged, chosen or pasted.
const held = (name, content, type) => `const files = new DataTransfer(); files.items.add(new File([${typeof content === 'string' ? JSON.stringify(content) : `Uint8Array.from(atob('${Buffer.from(content).toString('base64')}'), ch => ch.charCodeAt(0))`}], ${JSON.stringify(name)}, { type: '${type}' }));`;
// True when the browser never opens it in the place of the page.
const drop = (page, name, content, type = 'image/png', at = 'document.documentElement') => page.evaluate(`(() => { ${held(name, content, type)}
  return ['dragenter', 'dragover', 'drop'].map(type => !(${at}).dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: files }))).every(Boolean); })()`);
const node = key => `document.querySelector('[data-focus="${key}"]')`, click = (page, key) => page.evaluate(`${node(key)}.click()`);
const rows = page => page.evaluate(`[...document.querySelectorAll('.answer')].map(row => [row.querySelector('.answer-file')?.textContent, row.textContent.includes(${JSON.stringify(NO)}), row.querySelectorAll('button:not([data-focus$=":close"])').length])`);
const answered = (page, name) => page.until(`[...document.querySelectorAll('.answer-file')].at(-1)?.textContent === ${JSON.stringify(name)}`, `the answer to ${name}`);
const writes = () => app.asked.filter(({ command }) => /^(made|drafts?)_(save|restore|remove)/.test(command)).map(({ command }) => command);

async function start(kept = {}) {
  app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'], ...kept } });
  await app.openOverlay(0);
}
const scene = (name, run) => test(name, { timeout: 90000 }, async () => { try { await run(); assert.deepEqual(app.errors, []); } finally { await app?.close(); app = null; } });

scene('dropped on the settings window: a file of any kind is refused, whatever it’s called, nothing is saved, and a player skin comes in', async () => {
  await start();
  const page = await app.openSettings();
  assert.equal(await page.evaluate(`document.querySelector('input[data-files="new"]').accept`), 'image/png,.png');
  for (const [kind, { text }] of Object.entries(SAMPLES)) for (const [name, type] of [[`${kind}.json`, 'application/json'], [`${kind}.png`, 'image/png']]) {
    assert.equal(await drop(page, name, text(A, 'Nova'), type), true, 'the browser never opens it');
    await answered(page, name);
    const [[file, isSaid]] = await rows(page);
    assert.deepEqual([file, isSaid], [name, true]);
  }
  assert.deepEqual([app.kept.files.size, writes(), app.cast.map(({ id }) => id)], [0, [], ['bit']]);
  await drop(page, 'Nova.json', PNG, 'application/json');
  await page.until(`document.querySelector('.page h1').textContent === 'Nova.json'`, 'its page');
  assert.equal(app.kept.files.size, 1);
});

scene('dropped before the menu is there: refused once it is, and nothing is saved', async () => {
  await start();
  let open;
  app.gates.settings_attach = new Promise(done => { open = done; });
  const page = await app.openSettings({ wait: false });
  for (const end = Date.now() + 5000; !app.asked.some(a => a.command === 'settings_attach'); await sleep(20)) if (Date.now() > end) assert.fail('the page never asked');
  assert.equal(await drop(page, 'Nova.png', SAMPLES.companion.text(A, 'Nova')), true);
  open();
  await answered(page, 'Nova.png');
  assert.deepEqual([(await rows(page))[0].slice(0, 2), app.kept.files.size, writes()], [['Nova.png', true], 0, []]);
});

scene('dropped, pasted or chosen in the editor, where it wants a picture: no file becomes a drawing or something unfinished', async () => {
  await start();
  const page = await app.openSettings();
  for (const key of ['makeentry', 'make:companion']) { await click(page, key); await page.until(`!!${node(key === 'makeentry' ? 'make:companion' : 'made:picture')}`); }
  assert.equal(await page.evaluate(`!!${node('make:file')}`), false);
  await click(page, 'made:picture');
  await page.until(`!!document.querySelector('.companion-editor') && !!${node('picture:choose')}`, 'the page for a picture');
  const why = `document.querySelector('.companion-editor .ed-why')?.textContent ?? ''`, PICTURE = `document.querySelector('.companion-editor')`;
  const ways = {
    dropped: (name, text) => drop(page, name, text, 'image/png', PICTURE),
    pasted: (name, text) => page.evaluate(`(() => { ${held(name, text, 'image/png')} document.body.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: files })); })()`),
    chosen: (name, text) => page.evaluate(`(() => { ${held(name, text, 'image/png')} const input = ${PICTURE}.querySelector('input[type="file"]'); input.files = files.files; input.dispatchEvent(new Event('change', { bubbles: true })); })()`),
  };
  for (const [way, gives] of Object.entries(ways)) for (const { text } of Object.values(SAMPLES)) {
    await page.evaluate(`(note => { if (note) note.textContent = ''; })(document.querySelector('.companion-editor .ed-why'))`);
    await gives('Nova.png', text(A, 'Nova'));
    await page.until(`(${why}).length > 0`, `why it can't be used, ${way}`);
    assert.deepEqual(await page.evaluate(`[!!${node('picture:go')} && ${node('picture:go')}.getAttribute('aria-disabled') !== 'true', !!${PICTURE}.querySelector('.ed-grid:not([hidden])')]`), [false, false], way);
  }
  await click(page, 'back');
  assert.deepEqual([app.kept.files.size, app.kept.drafts.size, writes()], [0, 0, []]);
});

scene('what is kept from before is there and is changed as always, and its card offers no file', async () => {
  const files = new Map(Object.values(SAMPLES).map(({ text }, i) => [`my-00000000000${i + 1}`, text(`my-00000000000${i + 1}`, 'Nova')])), was = [...files];
  await start({ files, cast: ['bit', A] });
  const page = await app.openSettings();
  assert.deepEqual([...app.kept.files], was);
  await click(page, `roster:${A}`);
  await page.until(`!!${node('kind:made')}`);
  await click(page, 'kind:made');
  await page.until(`!!${node('made:delete')}`);
  assert.equal(await page.evaluate(`!!${node('made:save')}`), false);
  await page.evaluate(`(field => { field.focus(); field.value = 'Ada'; field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); })(${node('made:name')})`);
  for (const end = Date.now() + 5000; JSON.parse(app.kept.files.get(A)).design.name !== 'Ada'; await sleep(20)) if (Date.now() > end) assert.fail('its name never came');
  assert.deepEqual([...app.kept.files].slice(1), was.slice(1));
});

test('dropped on the preview: refused there, too, and a player skin comes in', { timeout: 90000 }, async () => {
  const target = await openTarget(browser.cdp);
  const evaluate = async expression => {
    const { result, exceptionDetails: e } = await target.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (e) throw new Error(e.exception?.description ?? e.text);
    return result.value;
  };
  const page = { evaluate, until: async (expression, what = expression) => { for (const end = Date.now() + 20000; !await evaluate(expression).catch(() => false); await sleep(40)) if (Date.now() > end) assert.fail(`never: ${what}`); } };
  try {
    await target.send('Page.navigate', { url: `${preview.base}/preview/index.html?lang=en` });
    await page.until(`!!window.__companion?.made && !!document.querySelector('input[data-files="new"]')`, 'the preview starts');
    const mine = `Object.keys(__companion.runtime.inspect.all).filter(id => id.startsWith('my-')).length`;
    assert.equal(await page.evaluate(`document.querySelector('input[data-files="new"]').accept`), 'image/png,.png');
    assert.equal(await drop(page, 'Nova.png', SAMPLES.companion.text(B, 'Nova')), true);
    await answered(page, 'Nova.png');
    assert.deepEqual([(await rows(page))[0].slice(0, 2), await page.evaluate(mine)], [['Nova.png', true], 0]);
    await drop(page, 'Remy.png', PNG);
    await page.until(`${mine} === 1`, 'the player skin');
  } finally { await target.close(); }
});
