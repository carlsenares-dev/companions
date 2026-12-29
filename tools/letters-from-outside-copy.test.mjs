// A copy of one of our companions, begun with the button on its page in the menu (letters-from-outside-beginnings.test.mjs has the ways
// through the first question): each of its colors has a name, as in any drawing that begins. In a real browser without a window, on the
// preview's own page, because each host says itself how a copy is made. (The desktop app's settings do that in their own file.)
//   node --test tools/letters-from-outside-copy.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, openTarget, serve, sleep } from '../web/test/harness.mjs';
import { cleanSource } from '../engine/made-source.js';

async function menu(t) {
  const server = await serve({ csp: "default-src 'self' 'unsafe-inline' data: blob:" });
  t.after(() => server.close());
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const page = await openTarget(browser.cdp);
  const run = async js => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression: `(async () => (${js}))()`, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const until = async (js, what) => { for (const end = Date.now() + 15000; Date.now() < end; await sleep(50)) if (await run(js).catch(() => false)) return; throw new Error(`never: ${what}`); };
  const on = key => `document.querySelector('[data-focus="${key}"]')`;
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1160, height: 860, deviceScaleFactor: 1, mobile: false });
  await page.send('Page.navigate', { url: `${server.base}/preview/index.html?lang=en` });
  await until('window.__companion?.panel && document.querySelector(".companions-menu .list")', 'the menu');
  // (As large as the window, so that its list and a page are there side by side.)
  await run(`(() => { const style = document.createElement('style'); style.textContent = '#settings { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; max-height: none !important; }'; document.head.append(style); })()`);
  return { run, until, async click(key) { await until(`!!${on(key)}`, key); await run(`${on(key)}.click()`); } };
}

test('A copy that begins with the button on the page of one of ours has a name for each of its colors, and the next one has others', { timeout: 110000 }, async t => {
  const { run, until, click } = await menu(t), sources = [];
  for (const id of ['neko', 'neko', 'clawd']) {
    const before = await run('__companion.drafts.all().map(({ id }) => id)');
    await run(`window.__companion.panel.choose('${id}')`);
    await click('made:copy');
    await until('!!document.querySelector(".companion-maker .ed-paper")', 'its copy on the grid');
    // Another name is a step, so the copy is kept.
    await run('(() => { const name = document.querySelector(".companion-maker .ed-bar input"); name.focus(); name.value = "Pebble"; name.dispatchEvent(new Event("input", { bubbles: true })); name.blur(); })()');
    await run(`document.querySelector('.companion-maker [data-focus="back"]').click()`);
    await until(`!document.querySelector(".companion-maker") && __companion.drafts.all().length > ${before.length} && !__companion.drafts.unsent().length`, 'the editor is left, and the copy is kept');
    const [draft] = (await run('__companion.drafts.all().map(({ id, source }) => ({ id, source }))')).filter(one => !before.includes(one.id));
    sources.push(draft.source);
  }
  for (const source of sources) {
    assert.ok(Object.keys(source.colors).length > 1);
    assert.deepEqual(Object.keys(source.names ?? {}).toSorted(), Object.keys(source.colors).toSorted(), 'each color has a name');
    assert.deepEqual(cleanSource(source), source);
  }
  const names = sources.flatMap(({ names }) => Object.values(names));
  assert.equal(new Set(names).size, names.length, 'no name is there twice');
});
