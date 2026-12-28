// Snow through the script tag and the page API in web/README.md.
// node --test tools/web-snow-outside.test.mjs builds a two-companion bundle and serves a small page for it.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { launchBrowser, openTarget, serve } from '../web/test/harness.mjs';
import { buildWith } from './lib/build-with.mjs';

const HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Snow on a page</title>
  <style>
    body { margin: 0; padding-top: 420px; }
    #ledge { margin: auto; width: 1000px; height: 100px; background: #39434c; }
  </style>
  <script defer src="/c.js" data-autostart="false" data-settings-button="false"></script>
</head>
<body><div id="ledge" data-companions-surface></div></body>
</html>`;

// This function and the case it calls run as page scripts in Chrome.
async function inPage(run) {
  const C = window.Companions;
  const start = (options = {}) => C.start({
    companions: ['frog', 'fox'], size: 4, activity: 'background', gatherings: 'never',
    spots: { frog: { on: '#ledge', at: 0.38 }, fox: { on: '#ledge', at: 0.63 } },
    ...options,
  });
  const lie = async () => {
    if (await C.snow(true) !== true) throw new Error('The fixture could not get snow to lie on its ledge');
  };
  const fight = () => C.ours.play('frog', { with: 'fox', what: 'fight' });
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const ready = async () => {
    while (!['frog', 'fox'].every(id => C.regions().some(region => region.id === id && region.free))) await frame();
  };
  let timer;
  try {
    return await Promise.race([
      run({ C, start, lie, fight, frame, ready }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('The page script did not finish')), 45_000); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

test('snow on a website', async t => {
  const { parts } = buildWith(t, [], ['frog', 'fox']);
  const root = path.dirname(parts);
  writeFileSync(path.join(root, 'index.html'), HTML);
  const server = await serve({ root, csp: "default-src 'self'; style-src 'self' 'unsafe-inline'" });
  t.after(() => server.close());
  const browser = await launchBrowser();
  t.after(() => browser.close());

  async function ask(t, run) {
    const page = await openTarget(browser.cdp);
    t.after(() => page.close());
    await page.send('Page.bringToFront');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const loaded = new Promise(resolve => {
      const off = page.on(method => {
        if (method === 'Page.loadEventFired') { off(); resolve(); }
      });
    });
    const navigation = await page.send('Page.navigate', { url: `${server.base}/index.html` });
    assert.equal(navigation.errorText, undefined);
    await loaded;
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', {
      expression: `localStorage.clear(); sessionStorage.clear(); (${inPage})(${run})`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  const answers = (name, expected, run) => t.test(name, { timeout: 60_000 }, async t => {
    assert.deepEqual(await ask(t, run), expected);
  });

  await answers('stop succeeds before startup and after destroy', [true, true], async ({ C, start }) => {
    const before = await C.snow(false);
    await start();
    await C.destroy();
    return [before, await C.snow(false)];
  });

  await answers('the start example can ask again on reset', [true, true], async ({ C, start }) => {
    const answers = [];
    C.on('start', () => answers.push(C.snow()));
    await start();
    await answers[0];
    await C.reset();
    return Promise.all(answers);
  });

  await answers('snow(true) resolves false before start()', false, async ({ C }) => C.snow(true));

  await answers('snow(true) resolves true when snow lies on the page', true, async ({ C, start }) => {
    await start();
    return C.snow(true);
  });

  await answers('snow(true) resolves false in Still', false, async ({ C, start }) => {
    await start();
    await C.setOptions({ motion: 'still' });
    return C.snow(true);
  });

  await answers('snow(true) resolves false in Hidden', false, async ({ C, start }) => {
    await start();
    await C.setOptions({ motion: 'hidden' });
    return C.snow(true);
  });

  await answers('snow(true) resolves false with nobody on the page', false, async ({ C, start, frame, ready }) => {
    await start();
    await ready();
    C.setOptions({ companions: [] });            // (not start() with an empty list: then the page has named nobody, and Bit comes)
    while (C.regions().length) await frame();
    if (C.getOptions().companions.length) throw new Error('The fixture should have no companions');
    return C.snow(true);
  });

  await answers('snow(true) resolves false after destroy()', false, async ({ C, start, lie }) => {
    await start();
    await lie();
    await C.destroy();
    return C.snow(true);
  });

  await answers('a request to start snow waits through pause()', [false, true], async ({ C, start, lie, frame }) => {
    await start();
    await lie();
    await C.snow(false);
    C.pause();
    let settled = false;
    const pending = C.snow(true).then(value => { settled = true; return value; });
    await frame();
    const settledWhilePaused = settled;
    C.resume();
    return [settledWhilePaused, await pending];
  });

  await answers('two starts join the same pending snowfall', [true, true], async ({ C, start }) => {
    await start();
    C.pause();
    const first = C.snow(true);
    const second = C.snow(true);
    C.resume();
    return Promise.all([first, second]);
  });

  await answers('snow(false) replaces a pending request to start snow', false, async ({ C, start }) => {
    await start();
    C.pause();
    const pending = C.snow(true);
    const stopping = C.snow(false);
    C.resume();
    const [answer] = await Promise.all([pending, stopping]);
    return answer;
  });

  await answers('a request to start snow again resolves true while it already lies there', true, async ({ C, start, lie }) => {
    await start();
    await lie();
    return C.snow();
  });

  await answers('the two endpoints of the helpings range both allow snow', [true, true], async ({ C, start }) => {
    await start();
    const least = await C.ours.snow({ helpings: 0 });
    await C.snow(false);
    return [least, await C.ours.snow({ helpings: 8 })];
  });

  await answers('a private snow fight resolves false on a page without snow', false, async ({ start, fight, ready }) => {
    await start();
    await ready();
    return fight();
  });

  await answers('a private snow fight resolves true after two companions play in the snow', true, async ({ start, lie, fight, ready }) => {
    await start();
    await lie();
    await ready();
    return fight();
  });

  await answers('a private snow fight resolves false when its partner is off the page', false, async ({ C, start, lie, fight, ready }) => {
    await start();
    await lie();
    await ready();
    const left = new Promise(resolve => {
      const off = C.on('change', change => {
        if (change.type === 'onScreen' && change.id === 'fox' && change.on === false) {
          off();
          resolve();
        }
      });
    });
    await C.setOnScreen('fox', false);
    await left;
    return fight();
  });

  await answers('snow(false) removes the snow needed for a private snow fight', false, async ({ C, start, lie, fight, ready }) => {
    await start();
    await lie();
    await ready();
    await C.snow(false);
    return fight();
  });

  await t.test('snow does not appear in getOptions()', { timeout: 60_000 }, async t => {
    const { before, during } = await ask(t, async ({ C, start, lie }) => {
      await start();
      const before = structuredClone(C.getOptions());
      await lie();
      return { before, during: C.getOptions() };
    });
    assert.deepEqual(during, before);
    assert.equal(Object.hasOwn(during, 'snow'), false);
    assert.equal(Object.hasOwn(during, 'helpings'), false);
  });

  await t.test('snow does not save anything in either store', { timeout: 60_000 }, async t => {
    const { before, during, after } = await ask(t, async ({ C, start, lie }) => {
      const stored = () => [localStorage, sessionStorage].map(store => Object.fromEntries(Object.entries(store)));
      await start();
      const before = stored();
      await lie();
      const during = stored();
      await C.snow(false);
      return { before, during, after: stored() };
    });
    assert.deepEqual(during, before);
    assert.deepEqual(after, before);
  });
});
