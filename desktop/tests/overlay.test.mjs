// The real overlay and runtime, with a native bridge and controllable design fetches.
// Chrome uses a disposable profile; no desktop windows or system settings are touched.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { ROOT, serve, launchBrowser, openTarget, sleep } from '../../web/test/harness.mjs';

test('overlays bring designs only when their monitor needs them', { timeout: 90000 }, async t => {
  execFileSync(process.execPath, ['desktop/scripts/stage.mjs'], { cwd: ROOT });
  const server = await serve({ csp: "default-src 'self'" });
  t.after(() => server.close());
  const browser = await launchBrowser();
  t.after(() => browser.close());

  async function overlay(companions = ['bit'], early = []) {
    const page = await openTarget(browser.cdp);
    const evaluate = async expression => {
      const result = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    };
    const until = async expression => {
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline) {
        if (await evaluate(expression)) return;
        await sleep(20);
      }
      throw new Error(`Timed out: ${expression}\n${JSON.stringify(page.logs)}`);
    };
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      const bridge = window.bridge = { calls: [], requests: [], gates: new Map(), failures: new Set() };
      bridge.block = id => { let release; const wait = new Promise(r => { release = r; }); bridge.gates.set(id, { wait, release }); };
      bridge.release = id => bridge.gates.get(id).release();
      const fetchFile = window.fetch.bind(window);
      window.fetch = async (url, ...args) => {
        const id = String(url).match(/companions\\/([^/]+)\\/design.json$/)?.[1];
        if (id) {
          bridge.requests.push(id);
          await bridge.gates.get(id)?.wait;
          if (bridge.failures.delete(id)) return new Response('', { status: 503 });
        }
        return fetchFile(url, ...args);
      };
      window.__TAURI__ = { core: {
        Channel: class {},
        invoke: async (command, args) => {
          bridge.calls.push({ command, args });
          if (command === 'attach') {
            bridge.send = event => args.events.onmessage(event);
            for (const event of ${JSON.stringify(early)}) bridge.send(event);
            return { companions: ${JSON.stringify(companions)}, width: 1200, height: 800,
              debug: { log: true, freeze: true }, store: { language: 'en' }, power: 'mains', paused: false };
          }
          return false;
        }
      } };
    ` });
    await page.send('Page.navigate', { url: server.base + '/desktop/dist/app/overlay.html' });
    await until('!!window.__companions');
    await evaluate(`window.rt = __companions.runtime; window.shows = []; rt.on('showMe', e => shows.push(e));`);
    const send = event => evaluate(`bridge.send(${JSON.stringify(event)})`);
    const clean = async () => {
      assert.deepEqual(await evaluate(`bridge.calls.filter(c => c.command === 'debug_log' && c.args.entry.kind === 'error')`), []);
      assert.deepEqual(page.logs.filter(l => l.level === 'error'), []);
      await page.close();
    };
    return { evaluate, until, send, clean };
  }

  await t.test('startup loads only the local cast; an early monitor arrival waits for its moves', async () => {
    const p = await overlay(['bit'], [{ type: 'arrive', id: 'chrome', side: 'left', at: 0.4 }]);
    await p.until(`rt.inspect.cast.some(c => c.design.id === 'chrome')`);
    assert.deepEqual((await p.evaluate('bridge.requests')).sort(), ['bit', 'chrome']);
    assert.equal(await p.evaluate(`rt.isReady('chrome') && !rt.isReady('robot')`), true);
    assert.ok(await p.evaluate('rt.getCompanions().length > 100'));
    await p.clean();
  });

  await t.test('an empty monitor wakes on appearance and keeps settings for unloaded companions', async () => {
    const p = await overlay([]);
    assert.deepEqual(await p.evaluate('bridge.requests'), []);
    await p.send({ type: 'stored', key: 'companion.chrome', value: JSON.stringify({ activity: 'still', size: 1 }) });
    await p.send({ type: 'appear', id: 'chrome' });
    await p.until(`rt.inspect.cast.some(c => c.design.id === 'chrome' && c.bbox)`);
    assert.equal(await p.evaluate(`rt.getCompanion('chrome').activity`), 'still');
    assert.deepEqual(await p.evaluate('bridge.requests'), ['chrome']);
    await p.clean();
  });

  await t.test('abilities load the other designs they draw without bringing those companions on screen', async () => {
    const p = await overlay(['hades']);
    assert.ok((await p.evaluate('bridge.requests')).includes('cerberus'));
    assert.equal(await p.evaluate(`rt.isReady('cerberus')`), false, 'a drawn helper has no runtime membership or moves');
    assert.deepEqual(await p.evaluate('rt.getOptions().companions'), ['hades']);
    await p.clean();
  });

  await t.test('an arrival holds later removal in order', async () => {
    const p = await overlay();
    await p.evaluate(`bridge.block('chrome')`);
    await p.send({ type: 'arrive', id: 'chrome', side: 'right' });
    await p.until(`bridge.requests.includes('chrome')`);
    assert.equal(await p.evaluate(`rt.isReady('chrome')`), false);
    await p.send({ type: 'remove', id: 'chrome' });
    await p.evaluate(`bridge.release('chrome')`);
    await p.until(`bridge.calls.some(c => c.command === 'debug_log' && c.args.entry.event === 'remove')`);
    assert.deepEqual(await p.evaluate('rt.getOptions().companions'), ['bit']);
    // Removing one that never arrived must not load it or throw.
    await p.send({ type: 'vanish', id: 'robot' });
    await p.clean();
  });

  await t.test('a paused empty overlay rejects Show me, then an appearance can resume normally', async () => {
    const p = await overlay([]);
    await p.send({ type: 'pause' });
    await p.send({ type: 'showMe', ticket: 2, id: 'robot', key: 'bitride', with: 'bit', elsewhere: [] });
    await p.until(`bridge.calls.some(c => c.command === 'shown' && c.args.ticket === 2 && !c.args.played)`);
    assert.deepEqual(await p.evaluate('rt.getOptions().companions'), []);
    await p.send({ type: 'appear', id: 'robot' });
    await p.send({ type: 'resume' });
    await p.until(`rt.inspect.all.robot?.bbox`);
    await p.clean();
  });

  await t.test('drag handoff replays movement and release after the design arrives', async () => {
    const p = await overlay([]);
    await p.evaluate(`bridge.block('chrome')`);
    await p.send({ type: 'hold', id: 'chrome', x: 100, y: 100 });
    await p.until(`bridge.requests.includes('chrome')`);
    await p.send({ type: 'pointer', x: 350, y: 200, pressed: true });
    await p.send({ type: 'pointerUp', x: 350, y: 200 });
    await p.evaluate(`bridge.release('chrome')`);
    await p.until(`rt.inspect.all.chrome?.bbox && !rt.inspect.all.chrome.held`);
    assert.equal(await p.evaluate(`rt.inspect.cast.length`), 1);
    await p.clean();
  });

  for (const [id, key, partner] of [['clawd', 'fight.duel', 'ferris'], ['robot', 'bitride', 'bit']]) {
    await t.test(`Show me ${key} brings an off-screen partner with its moves`, async () => {
      const p = await overlay([id]);
      await p.evaluate(`bridge.block('${partner}')`);
      await p.send({ type: 'showMe', ticket: 1, id, key, with: partner, elsewhere: [] });
      await p.until(`bridge.requests.includes('${partner}')`);
      assert.equal(await p.evaluate(`rt.isReady('${partner}') || shows.length > 0`), false);
      await p.evaluate(`bridge.release('${partner}')`);
      await p.until(`shows.some(e => e.playing)`);
      assert.equal(await p.evaluate(`rt.isReady('${partner}') && rt.inspect.cast.some(c => c.design.id === '${partner}')`), true);
      assert.deepEqual(await p.evaluate('rt.getOptions().companions'), [id], 'partner is only visiting');
      await p.clean();
    });
  }

  await t.test('a partner moved here by the host is a member; elsewhere companions do not visit', async () => {
    const p = await overlay(['robot']);
    await p.send({ type: 'appear', id: 'bit' });
    await p.send({ type: 'showMe', ticket: 1, id: 'robot', key: 'bitride', with: 'bit', elsewhere: ['chrome'] });
    await p.until(`shows.some(e => e.playing)`);
    assert.deepEqual(await p.evaluate('rt.getOptions().companions'), ['robot', 'bit']);
    assert.equal(await p.evaluate(`rt.isReady('chrome')`), false);
    await p.clean();
  });

  await t.test('failed Show me loads answer false and do not block subsequent events', async () => {
    const p = await overlay();
    await p.evaluate(`bridge.failures.add('chrome')`);
    await p.send({ type: 'showMe', ticket: 7, id: 'chrome', key: 'near', elsewhere: [] });
    await p.until(`bridge.calls.some(c => c.command === 'shown' && c.args.ticket === 7 && !c.args.played)`);
    await p.send({ type: 'appear', id: 'chrome' });
    await p.until(`rt.inspect.cast.some(c => c.design.id === 'chrome')`);
    assert.equal(await p.evaluate(`bridge.calls.filter(c => c.command === 'debug_log' && c.args.entry.kind === 'error').length`), 1);
    await p.evaluate(`bridge.calls = bridge.calls.filter(c => c.command !== 'debug_log' || c.args.entry.kind !== 'error')`);
    await p.clean();
  });
});
