// The settings menu through its public controls and host ports, in one headless page.
// MENU_RUNS=200 MENU_SEED=0 node --test tools/drawing-menu-outside.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { launchBrowser, openTarget, serve } from '../web/test/harness.mjs';

const runs = Number(process.env.MENU_RUNS ?? 18);
const seed = Number(process.env.MENU_SEED ?? 0);
assert.ok(Number.isSafeInteger(runs) && runs >= 0 && Number.isSafeInteger(seed) && seed >= 0);

test('coloring a companion in settings', { timeout: 50000 }, async t => {
  const server = await serve({ csp: "default-src 'self' 'unsafe-inline'" });
  t.after(() => server.close());
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const page = await openTarget(browser.cdp);
  const resources = [], exceptions = [];
  await page.send('Network.enable');
  page.on((type, event) => {
    if (type === 'Network.requestWillBeSent') resources.push(new URL(event.request.url).pathname);
    if (type === 'Runtime.exceptionThrown') {
      exceptions.push(event.exceptionDetails.exception?.description ?? event.exceptionDetails.text);
    }
  });
  const loaded = new Promise(resolve => {
    const off = page.on(type => {
      if (type === 'Page.loadEventFired') { off(); resolve(); }
    });
  });
  await page.send('Page.navigate', { url: server.base + '/companions/index.json' });
  await loaded;
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1160, height: 860, deviceScaleFactor: 1, mobile: false,
  });
  async function run(code) {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', {
      expression: code, awaitPromise: true, returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }
  const names = await run("import('/tools/lib/drawing-menu-outside.mjs').then(m => (window.cases = m.cases, Object.keys(cases)))");
  for (const [index, name] of names.entries()) {
    await t.test(name, async () => {
      await run(`cases[${JSON.stringify(name)}]()`);
      if (index === 0) {
        const optional = ['/ui/drawing.js', '/maker/plans/free.js', '/maker/editor/editor.js'];
        assert.deepEqual(resources.filter(path => optional.includes(path)), []);
      }
    });
  }
  await t.test(`model: ${runs} orders from seed ${seed}`, async () => {
    await run(`import('/tools/lib/drawing-menu-outside.mjs').then(m => m.play(${runs}, ${seed}))`);
  });
  assert.deepEqual(exceptions, []);
});
