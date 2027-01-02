// The real overlay and runtime, with a native bridge and controllable design fetches.
// Chrome uses a disposable profile; no desktop windows or system settings are touched.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, serve, launchBrowser, openTarget, sleep } from '../../web/test/harness.mjs';
import { companionIn, notOn, notOnScreen, notShown, showMeResult } from './live/log.mjs';

test('overlays bring designs only when their monitor needs them', { timeout: 240000 }, async t => {
  execFileSync(process.execPath, ['desktop/scripts/stage.mjs'], { cwd: ROOT });
  const server = await serve({ csp: "default-src 'self'" });
  t.after(() => server.close());
  const browser = await launchBrowser();
  t.after(() => browser.close());

  // `lost`: their design files can't be had, until the test clears bridge.lost. `debug`: more of its debug switches.
  async function overlay(companions = ['bit'], early = [], lost = [], debug = {}, number = 3, files = [], primary = true, store = { language: 'en' }) {
    const page = await openTarget(browser.cdp);
    const evaluate = async expression => {
      const result = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    };
    const until = async (expression, ms = 15000) => {
      const deadline = Date.now() + ms;
      while (Date.now() < deadline) {
        if (await evaluate(expression)) return;
        await sleep(20);
      }
      throw new Error(`Timed out: ${expression}\n${JSON.stringify(page.logs)}`);
    };
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      const bridge = window.bridge = { calls: [], requests: [], gates: new Map(), failures: new Set(), lost: new Set(${JSON.stringify(lost)}), refused: new Map() };
      bridge.block = id => { let release; const wait = new Promise(r => { release = r; }); bridge.gates.set(id, { wait, release }); };
      bridge.release = id => bridge.gates.get(id).release();
      const fetchFile = window.fetch.bind(window);
      window.fetch = async (url, ...args) => {
        const id = String(url).match(/companions\\/([^/]+)\\/design.json$/)?.[1];
        if (id) {
          bridge.requests.push(id);
          await bridge.gates.get(id)?.wait;
          if (bridge.failures.delete(id) || bridge.lost.has(id)) return new Response('', { status: 503 });
        }
        return fetchFile(url, ...args);
      };
      window.__TAURI__ = { core: {
        Channel: class {},
        invoke: async (command, args) => {
          bridge.calls.push({ command, args });
          if (bridge.refused.has(command)) throw bridge.refused.get(command);   // (the app's own words, as Tauri hands them on)
          if (command === 'attach') {
            bridge.send = event => args.events.onmessage(event);
            for (const message of ${JSON.stringify(early)}) (Array.isArray(message) ? fromApp : bridge.send)(message);
            return { label: 'overlay-3', page: ${number}, reportFirstFrame: true, stretch: 0, companions: ${JSON.stringify(companions)},
              made: ${JSON.stringify({ rev: Math.max(0, ...files.map(file => file.rev)), files })}, reportMade: ${primary}, width: 1200, height: 800,
              debug: ${JSON.stringify({ log: true, freeze: true, ...debug })}, store: ${JSON.stringify(store)}, power: 'mains', paused: false };
          }
          return false;
        }
      } };
    ` });
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });   // (the monitor's, as `attach` says)
    await page.send('Page.navigate', { url: server.base + '/desktop/dist/app/overlay.html' });
    // (Without the debug log a page has no handle: it runs once it says where it takes clicks.)
    if (debug.log === false) await until(`bridge.calls.some(c => c.command === 'set_hit_regions')`);
    else {
      await until('!!window.__companions');
      await evaluate(`window.rt = __companions.runtime; window.shows = []; rt.on('showMe', e => shows.push(e));`);
    }
    const send = event => evaluate(`bridge.send(${JSON.stringify(event)})`);
    // `but`: an error the test made itself.
    const clean = async (but = null, debugErrors = []) => {
      const others = list => list.filter(e => !but || !JSON.stringify(e).includes(but));
      assert.deepEqual(await evaluate(`bridge.calls.filter(c => c.command === 'debug_log' && c.args.entry.kind === 'error').map(c => c.args.entry)`),
        debugErrors.map(message => ({ kind: 'error', source: 'overlay', message })));
      assert.deepEqual(others(page.logs.filter(l => l.level === 'error')), []);
      await page.close();
    };
    const mouse = (type, { x, y }, buttons = 0) => page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: 1 });
    return { evaluate, until, send, clean, mouse };
  }

  await t.test('an empty monitor answers even without drawing a companion, and every answer says whether it draws', async () => {
    const p = await overlay([]);
    await p.until("bridge.calls.filter(c => c.command === 'page_alive' && c.args.page === 3).length >= 2");
    await p.until("bridge.calls.findLast(c => c.command === 'page_alive').args.draws === false");
    await p.send({ type: 'appear', id: 'bit' });
    await p.until("bridge.calls.findLast(c => c.command === 'page_alive').args.draws === true");
    await p.clean();
  });

  await t.test('losing a side or underside wakes the overlay even when no top changed', async () => {
    const p = await overlay(['bit']);
    const window = { id: 'win:1', z: 1, l: 300, t: 0, r: 900, b: 500 };
    const world = { viewport: { width: 1200, height: 800 }, surfaces: [], occluders: [window] };
    await p.send({ type: 'world', world });
    await p.evaluate(`window.boosts = []; __companions.pacer.boost = (ms, rate) => boosts.push(rate)`);
    await p.send({ type: 'world', world: { ...world, occluders: [{ ...window, walkable: false }] } });
    assert.ok(await p.evaluate("boosts.includes('fast')"));
    await p.clean();
  });

  await t.test('debug output omits program paths, companion names and drawing text', async () => {
    const id = 'my-corners00001';
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop/tests/live/corners.json'), 'utf8'));
    const file = 'SamplePrograms/PrivatePen.app', name = 'Private companion name', drawing = 'Private drawing description';
    data.design.name = name;
    data.design.description = drawing;
    const p = await overlay([id], [], [], {}, 3, [{ id, rev: 1, text: JSON.stringify(data) }], true,
      { language: 'en', 'desktop.apps.seen': JSON.stringify([{ app: 'pen', name: 'Pen', file }]) });
    const entries = `bridge.calls.filter(c => c.command === 'debug_log').map(c => c.args.entry)`;
    await p.until(`${entries}.some(e => e.kind === 'where' && e.companions.some(c => c.id === '${id}'))`);
    await p.until(`${entries}.some(e => e.kind === 'started')`);
    const logged = await p.evaluate(entries);
    assert.equal(logged.find(e => e.kind === 'started').companions, 1);
    const output = JSON.stringify(logged);
    for (const secret of [file, name, drawing]) assert.ok(!output.includes(secret), secret);
    await p.clean();
  });

  await t.test('startup loads only the local cast; an early monitor arrival waits for its moves', async () => {
    const p = await overlay(['bit'], [{ type: 'arrive', id: 'chrome', side: 'left', at: 0.4 }]);
    await p.until(`rt.inspect.cast.some(c => c.design.id === 'chrome')`);
    assert.deepEqual((await p.evaluate('bridge.requests')).sort(), ['bit', 'chrome']);
    assert.equal(await p.evaluate(`rt.isReady('chrome') && !rt.isReady('robot')`), true);
    const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'companions/index.json'), 'utf8'));
    assert.equal(await p.evaluate('rt.getCompanions().length'), all.length, 'the menu knows everyone');
    await p.clean();
  });

  await t.test('an empty monitor wakes on appearance and keeps settings for unloaded companions', async () => {
    const p = await overlay([]);
    const frames = "bridge.calls.filter(c => c.command === 'first_frame').map(c => c.args)";
    assert.deepEqual(await p.evaluate(frames), [], 'attaching alone reports no drawing');
    assert.deepEqual(await p.evaluate('bridge.requests'), []);
    await p.evaluate(`window.stageCanvas = document.getElementById('stage'); stageCanvas.dispatchEvent(new Event('contextlost'))`);
    await p.send({ type: 'stored', key: 'companion.chrome', value: JSON.stringify({ activity: 'still', size: 1 }) });
    await p.send({ type: 'appear', id: 'chrome' });
    await p.until(`rt.inspect.cast.some(c => c.design.id === 'chrome' && c.alpha > 0 && c.bbox)`);
    assert.deepEqual(await p.evaluate(frames), [], 'the lost stage cannot confirm a move');
    await p.evaluate(`stageCanvas.dispatchEvent(new Event('contextrestored'))`);
    await p.until(`${frames}.length > 0`);
    assert.deepEqual(await p.evaluate(frames), [{ page: 3 }]);
    assert.equal(await p.evaluate(`rt.getCompanion('chrome').activity`), 'still');
    assert.deepEqual(await p.evaluate('bridge.requests'), ['chrome']);
    await p.clean();
  });

  await t.test('one that has no place where text is kept free counts as drawn: a move into Applications doesn\'t wait for a gap between the windows', async () => {
    const p = await overlay([], [], [], {}, 3, [], true, { 'desktop.places.keepFree': 'true' }), frames = "bridge.calls.filter(c => c.command === 'first_frame').length";
    await p.send({ type: 'world', world: { viewport: { width: 1200, height: 800 }, surfaces: [], floor: { x1: 0, x2: 1200, y: 800, z: 9 }, occluders: [{ id: 'win:1', z: 1, l: 0, t: 0, r: 1200, b: 800 }] } });
    await p.send({ type: 'appear', id: 'bit' });
    await p.until(`${frames} === 1`);
    assert.deepEqual(await p.evaluate(`rt.inspect.cast.map(c => [c.design.id, c.alpha])`), [['bit', 0]]);
    await p.clean();
  });

  await t.test('a monitor becoming primary reports existing designs and subsequent repairs', async () => {
    const id = 'my-corners00001', files = [{ id, rev: 1, text: '{"format":"companion","version":1}' }];
    const p = await overlay([], [], [], {}, 4, files, false);
    const reports = `bridge.calls.filter(c => c.command === 'made_ready').map(c => c.args)`;
    assert.deepEqual(await p.evaluate(reports), []);
    await p.send({ type: 'firstStart', revisions: { [id]: 1 } });
    await p.until(`${reports}.length === 1`);
    assert.deepEqual(await p.evaluate(reports), [{ page: 4, files: [{ id, rev: 1, ready: false }] }]);
    const text = fs.readFileSync(path.join(ROOT, 'desktop/tests/live/corners.json'), 'utf8');
    await p.send({ type: 'madeSaved', id, rev: 2, text });
    await p.until(`${reports}.length === 2`);
    assert.deepEqual((await p.evaluate(reports))[1], { page: 4, files: [{ id, rev: 2, ready: true }] });
    await p.clean(id, ['invalid-design']);
  });

  await t.test('the overlay reports an unusable design and its usable replacement', async () => {
    const id = 'my-corners00001';
    const p = await overlay([id], [], [], {}, 3, [{ id, rev: 1, text: '{"format":"companion","version":1}' }]);
    const reports = `bridge.calls.filter(c => c.command === 'made_ready').map(c => c.args)`;
    assert.deepEqual(await p.evaluate(reports), [{ page: 3, files: [{ id, rev: 1, ready: false }] }]);
    await p.send({ type: 'vanish', id });
    await p.send({ type: 'appear', id: 'bit' });
    await p.until(`rt.inspect.cast.some(c => c.design.id === 'bit' && c.bbox)`);

    const text = fs.readFileSync(path.join(ROOT, 'desktop/tests/live/corners.json'), 'utf8');
    await p.send({ type: 'madeSaved', id, rev: 2, text });
    await p.until(`${reports}.length === 2`);
    assert.deepEqual((await p.evaluate(reports))[1], { page: 3, files: [{ id, rev: 2, ready: true }] });
    assert.deepEqual(await p.evaluate('rt.inspect.cast.map(c => c.design.id)'), ['bit']);
    await p.send({ type: 'appear', id });
    await p.until(`rt.inspect.cast.some(c => c.design.id === '${id}' && c.bbox)`);
    await p.clean(id, ['invalid-design']);
  });

  await t.test('abilities load the other designs they draw without bringing those companions on screen', async () => {
    const p = await overlay(['hades']);
    assert.ok((await p.evaluate('bridge.requests')).includes('cerberus'));
    assert.equal(await p.evaluate(`rt.isReady('cerberus')`), false, 'a drawn helper has no runtime membership or moves');
    assert.deepEqual(await p.evaluate('rt.getOptions().companions'), ['hades']);
    await p.clean();
  });

  await t.test('the host gets the parts that take clicks, when they change, and who is grabbed', async () => {
    const p = await overlay(['lisp-alien', 'bit']), sent = `bridge.calls.filter(c => c.command === 'set_hit_regions').map(c => c.args)`;
    await p.evaluate(`rt.on('hitRegions', list => { if (JSON.stringify(list) !== JSON.stringify(window.now)) window.since = performance.now(); window.now = list; }); rt.setOptions({ alive: false })`);
    // Nobody walks off before the click, and the little hop of a newcomer is over (their parts have been the same for a while).
    await p.until(`rt.inspect.cast.length === 2 && rt.inspect.cast.every(c => c.bbox && c.alpha === 1 && !c.moving && c.anchor) && window.now?.length === 2 && performance.now() - since > 500`);
    // At rest every edge is exactly where the runtime puts it.
    const { regions, now } = await p.evaluate(`({ regions: ${sent}.at(-1).regions, now })`);
    assert.equal(regions.length, now.reduce((sum, r) => sum + r.parts.length, 0));
    assert.deepEqual([...new Set(regions.map(r => r.id))].sort(), ['bit', 'lisp-alien']);
    assert.deepEqual(regions, now.flatMap(({ id, parts }) => parts.map(({ x, y, width, height }) => ({ id, x, y, width, height }))));
    // Each says which page and which stretch it is from, and counts up.
    const all = await p.evaluate(sent);
    assert.ok(all.every(({ page, stretch, seq }, i) => page === 3 && stretch === 0 && seq === i + 1));
    // In the box around the Lisp alien, between its parts: nobody is grabbed. On it: it is, by its name.
    const { on, beside } = await p.evaluate(`(() => {
      const { x, y, width, height, parts } = now.find(r => r.id === 'lisp-alien'), others = now.filter(r => r.id !== 'lisp-alien');
      const over = (q, px, py) => px >= q.x && px <= q.x + q.width && py >= q.y && py <= q.y + q.height;
      let beside = null;
      for (let py = y + 1; py < y + height; py += 2) for (let px = x + 1; px < x + width; px += 2) {
        const inside = Math.min(px - x, x + width - px, py - y, y + height - py);
        if (!parts.some(q => over(q, px, py)) && !others.some(q => over(q, px, py)) && !(beside?.inside >= inside)) beside = { x: px, y: py, inside };
      }
      const large = [...parts].sort((a, b) => b.width * b.height - a.width * a.height)[0];
      return { on: { x: large.x + large.width / 2, y: large.y + large.height / 2 }, beside };
    })()`);
    assert.ok(beside?.inside > 6, JSON.stringify(beside));
    const captures = `bridge.calls.filter(c => c.command === 'set_capture').map(({ args: { active, companion } }) => ({ active, companion }))`;
    await p.mouse('mouseMoved', beside); await p.mouse('mousePressed', beside, 1); await p.mouse('mouseReleased', beside);
    assert.deepEqual(await p.evaluate(captures), []);
    await p.mouse('mouseMoved', on); await p.mouse('mousePressed', on, 1);
    await p.until(`${captures}.length === 1`);
    await p.mouse('mouseReleased', on);
    await p.until(`${captures}.length === 2`);
    assert.deepEqual(await p.evaluate(captures), [{ active: true, companion: 'lisp-alien' }, { active: false, companion: 'lisp-alien' }]);
    await p.clean();
  });

  await t.test('losing the stage clears clicks immediately and only a new drawing restores them', async () => {
    const p = await overlay(), boxes = "bridge.calls.findLast(c => c.command === 'set_hit_regions')?.args.regions";
    await p.until(`${boxes}?.length > 0`);
    await p.evaluate(`window.stageCanvas = document.getElementById('stage'); stageCanvas.dispatchEvent(new Event('contextlost'))`);
    assert.deepEqual(await p.evaluate(boxes), []);
    await p.evaluate(`new Promise(resolve => { const off = rt.on('frame', () => { off(); resolve(true); }); })`);
    assert.deepEqual(await p.evaluate(boxes), []);
    assert.deepEqual(await p.evaluate(`stageCanvas.dispatchEvent(new Event('contextrestored')); ${boxes}`), []);
    await p.until(`${boxes}?.length > 0`);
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
    await p.until(`bridge.calls.some(c => c.command === 'shown' && c.args.ticket === 2 && !c.args.played && c.args.reason === 'paused')`);
    assert.deepEqual(await p.evaluate('rt.getOptions().companions'), []);
    await p.send({ type: 'appear', id: 'robot' });
    await p.send({ type: 'resume', stretch: 1 });
    await p.until(`rt.inspect.all.robot?.bbox`);
    await p.clean();
  });

  await t.test('a pause on the way answers at once, and only once', async () => {
    const p = await overlay(['robot']);
    const shown = `bridge.calls.filter(c => c.command === 'shown').map(c => c.args)`;
    await p.until(`rt.inspect.all.robot?.bbox`);
    await p.send({ type: 'showMe', ticket: 3, id: 'robot', key: 'far', elsewhere: [] });
    await p.until(`shows.some(e => e.playing)`);
    await p.send({ type: 'pause' });
    await p.until(`${shown}.length === 1`);
    assert.deepEqual(await p.evaluate(shown), [{ ticket: 3, played: false, reason: 'paused' }]);
    await p.send({ type: 'resume', stretch: 1 });
    await p.until(`shows.some(e => !e.playing)`, 60000);   // (the whole trip: 7 s, more on a busy computer)
    assert.equal(await p.evaluate(`${shown}.length`), 1);
    await p.clean();
  });

  // One comes in the hand from another monitor, and its design is still loading. `then`: what the app says meanwhile. held: in the
  // hand once it's here; x: where the cursor was last.
  const ON_ITS_WAY = {
    'it is in the hand where the cursor is by now': { then: [{ type: 'pointer', x: 350, y: 200, pressed: true }], held: true, x: 350 },
    'let go meanwhile, it is put down there': { then: [{ type: 'pointer', x: 300, y: 200, pressed: true }, { type: 'release', grab: 7, x: 350, y: 200 }], held: false, x: 350 },
    'paused meanwhile, it is put down': { then: [{ type: 'pause' }, { type: 'resume', stretch: 1 }], held: false, x: 100 },
    'its grab ended meanwhile, it is put down': { then: [{ type: 'cancel', grab: 7 }], held: false, x: 100 },
    'gone on meanwhile, it never shows here': { then: [{ type: 'remove', id: 'chrome', grab: 7 }], held: null },
  };
  for (const [how, { then, held, x }] of Object.entries(ON_ITS_WAY)) await t.test(`handed here while its design loads: ${how}`, async () => {
    const p = await overlay([]), hand = `(me => [rt.inspect.cast.includes(me), !!me?.held])(rt.inspect.all.chrome)`;
    await p.evaluate(`window.wasHeld = false; rt.on('frame', () => { wasHeld ||= !!rt.inspect.all.chrome?.held; }); bridge.block('chrome')`);
    await p.send({ type: 'hold', id: 'chrome', x: 100, y: 100, grab: 7, turn: 1 });
    await p.until(`bridge.requests.includes('chrome')`);
    for (const event of then) await p.send(event);
    await p.evaluate(`bridge.release('chrome')`);
    if (held === null) {
      await p.until(`bridge.calls.some(c => c.command === 'debug_log' && c.args.entry.event === 'remove')`);
      assert.deepEqual(await p.evaluate(hand), [false, false]);
    } else {
      await p.until(`rt.inspect.all.chrome?.bbox`);
      if (held) await p.until(`rt.inspect.all.chrome.held`);
      const at = await p.evaluate(`rt.inspect.all.chrome.x`);
      assert.ok(Math.abs(at - x) < 60, `${at}`);
      assert.equal(await p.evaluate('wasHeld'), held);
      if (held) await p.send({ type: 'release', grab: 7, x: 350, y: 200 });
      await p.until(`!rt.inspect.all.chrome.held && rt.inspect.all.chrome.anchor`);
    }
    assert.deepEqual(await p.evaluate(`bridge.calls.filter(c => c.command === 'set_capture')`), [], 'the app knows all of that');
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

  await t.test('Show me hears what it is to be in the snow, and nothing else is played for it', async () => {
    const p = await overlay(['bit']);
    await p.send({ type: 'showMe', ticket: 1, id: 'bit', key: 'weather', with: null, what: 'fight', elsewhere: [] });
    await p.until(`bridge.calls.some(c => c.command === 'shown')`);
    assert.deepEqual(await p.evaluate(`bridge.calls.find(c => c.command === 'shown').args`), { ticket: 1, played: false, reason: 'partner' }, 'nobody is there to fight with');
    await p.clean();
  });

  await t.test('a partner moved here by the host is a member; elsewhere companions do not visit', async () => {
    const p = await overlay(['robot']);
    await p.send({ type: 'appear', id: 'bit' });
    await p.send({ type: 'showMe', ticket: 1, id: 'robot', key: 'bitride', with: 'bit', elsewhere: ['chrome'] });
    await p.until(`shows.some(e => e.playing)`);
    assert.deepEqual(await p.evaluate('rt.getOptions().companions'), ['robot', 'bit']);
    assert.equal(await p.evaluate(`rt.isReady('chrome')`), false);
    await p.clean();
  });

  await t.test('one whose file can not be had costs only itself at the start, and can come later', async () => {
    const p = await overlay(['chrome', 'bit'], [], ['chrome']);
    await p.until(`rt.inspect.cast.length === 1 && rt.inspect.cast[0].design.id === 'bit'`);
    await p.evaluate('bridge.lost.clear()');
    await p.send({ type: 'appear', id: 'chrome' });
    await p.until(`rt.inspect.cast.some(c => c.design.id === 'chrome')`);
    await p.clean('chrome');
  });

  await t.test('an overlay whose last companion fails rests like an empty one, until someone comes', async () => {
    const p = await overlay(['bit']);
    await p.evaluate(`window.frames = 0; rt.on('frame', () => frames++)`);
    await p.until('frames > 5');
    await p.evaluate(`rt.inspect.all.bit.pose.swap = () => { throw new Error('a broken drawing'); }`);
    await p.until('!rt.inspect.cast.length');
    await p.until(`(async () => { const was = frames; await new Promise(r => setTimeout(r, 400)); return frames === was; })()`);
    await p.evaluate(`rt.inspect.all.bit.pose.swap = null; frames = 0`);
    await p.send({ type: 'appear', id: 'bit' });
    await p.until(`frames > 5 && rt.inspect.cast.length === 1`);
    await p.clean('a broken drawing');
  });

  await t.test('what is still in the air a while after the last companion left is gone from an overlay that rests', async () => {
    const p = await overlay(['bit']);
    // (A thing of nobody's that never ends.)
    await p.evaluate(`window.frames = 0; rt.on('frame', () => frames++); window.ctx = document.getElementById('stage').getContext('2d');
      rt.inspect.props.add({ kind: 'left', drawFront() { ctx.fillStyle = '#ff0000'; ctx.fillRect(40, 40, 60, 60); } }); 0`);
    const red = `[...ctx.getImageData(70 * ctx.canvas.width / innerWidth, 70 * ctx.canvas.width / innerWidth, 1, 1).data].join()`;
    await p.until(`${red} === '255,0,0,255'`);
    await p.send({ type: 'vanish', id: 'bit' });
    await p.until('!rt.inspect.cast.length');
    await p.until(`(async () => { const was = frames; await new Promise(r => setTimeout(r, 400)); return frames === was; })()`);
    assert.equal(await p.evaluate(red), '0,0,0,0');
    await p.evaluate('frames = 0');
    await p.send({ type: 'appear', id: 'bit' });
    await p.until(`frames > 5 && rt.inspect.cast.length === 1`);
    await p.clean();
  });

  // The call sent to page 2 by attach_window on macOS (overlay/mod.rs).
  const pause = fs.readFileSync(new URL('./overlay-pause.js', import.meta.url), 'utf8').trim();
  const heard = `bridge.calls.filter(c => c.command === 'debug_log' && c.args.entry.kind === 'host').map(c => c.args.entry.event)`;
  await t.test('events the app calls the page with are heard like those of the channel, in their order', async () => {
    const p = await overlay(['bit'], [], [], {}, 2);
    assert.equal(await p.evaluate(`typeof ${pause}`), 'undefined', 'and it answers nothing, which the app would be sent');
    await p.send({ type: 'resume', stretch: 1 });
    await p.evaluate(pause);
    await p.until(`${heard}.length === 3`);
    assert.deepEqual(await p.evaluate(heard), ['pause', 'resume', 'pause']);
    await p.clean();
  });

  await t.test('a reloaded page hears only its own events, even before attach answers or when an old pause comes last', async () => {
    const p = await overlay(['bit'], [[3, { type: 'pause' }], [2, { type: 'resume', stretch: 1 }], [3, { type: 'resume', stretch: 2 }], [2, { type: 'pause' }]]);
    const visible = `document.getElementById('stage').style.visibility !== 'hidden'`;
    assert.deepEqual(await p.evaluate(heard), ['pause', 'resume']);
    assert.equal(await p.evaluate(visible), true);
    await p.evaluate(pause);
    assert.equal(await p.evaluate(visible), true);
    assert.deepEqual(await p.evaluate(heard), ['pause', 'resume']);
    await p.clean();
  });

  await t.test('a grab from another monitor ends only on the cancel for this page', async () => {
    const p = await overlay([]);
    await p.evaluate('fromApp([3,{"type":"hold","id":"bit","x":80,"y":300,"grab":7,"turn":1}])');
    await p.until('rt.inspect.all.bit?.held');
    await p.evaluate('fromApp([2,{"type":"cancel","grab":7}])');
    assert.ok(await p.evaluate('!!rt.inspect.all.bit.held'));
    await p.evaluate('fromApp([3,{"type":"cancel","grab":7}])');
    await p.until('!rt.inspect.all.bit.held');
    assert.deepEqual(await p.evaluate(heard), ['hold', 'cancel']);
    await p.clean();
  });

  await t.test('what the page still says when its overlay is gone is refused, and that is no error; any other refusal is one', async () => {
    const p = await overlay(['bit']), said = `bridge.calls.filter(c => c.command === 'set_hit_regions').length`;
    const refused = async why => {
      await p.evaluate(`bridge.refused.set('set_hit_regions', ${JSON.stringify(why)}); window.said = ${said}`);
      await p.until(`${said} > window.said + 1`);
    };
    const errors = () => p.evaluate(`bridge.calls.filter(c => c.command === 'debug_log' && c.args.entry.kind === 'error').map(c => c.args.entry)`);
    await refused('overlay-3 is not an overlay');
    assert.deepEqual(await errors(), []);
    await refused('overlay-30 is not an overlay');
    assert.ok((await errors()).length > 0);
    for (const entry of await errors()) assert.deepEqual(entry, { kind: 'error', source: 'overlay' });
    // (None is refused from here on, and the last one that was has been told when two more have gone through.)
    await p.evaluate(`bridge.refused.delete('set_hit_regions'); window.said = ${said}`);
    await p.until(`${said} > window.said + 1`);
    await p.evaluate(`bridge.calls = bridge.calls.filter(c => c.command !== 'debug_log' || c.args.entry.kind !== 'error')`);
    await p.clean();
  });

  await t.test('the debug log says how many canvases the page keeps and who made them; without it nothing is counted', async () => {
    const p = await overlay(['bit']), last = `bridge.calls.findLast(c => c.command === 'debug_log' && c.args.entry.kind === 'kept')?.args.entry`;
    await p.until(`!!${last}`);
    const { counts, canvases, marker } = await p.evaluate(last);
    assert.equal(marker, 0, 'no marker thrown away yet');
    assert.deepEqual(canvases.page, { canvases: 1, bytes: 4 * await p.evaluate(`document.getElementById('stage').width * document.getElementById('stage').height`) }, 'the one everything is drawn on');
    assert.deepEqual(Object.keys(counts), ['canvases', 'canvas bytes', 'canvases made', 'things']);
    assert.ok(counts.canvases <= counts['canvases made'] && Object.values(canvases).every(x => x.canvases > 0 && x.bytes >= 0), JSON.stringify({ counts, canvases }));
    assert.equal(Object.values(canvases).reduce((n, x) => n + x.canvases, 0), counts.canvases);
    const loaded = page => page.evaluate(`performance.getEntriesByType('resource').some(e => e.name.endsWith('/kept.js'))`), own = page => page.evaluate(`Object.hasOwn(document, 'createElement')`);
    assert.deepEqual([await loaded(p), await own(p)], [true, true]);
    await p.clean();
    const plain = await overlay(['bit'], [], [], { log: false });
    assert.deepEqual([await loaded(plain), await own(plain), await plain.evaluate(`!!${last}`)], [false, false, false]);
    await plain.clean();
  });

  await t.test('a test can send a companion to a window, and the debug log says where everyone is', async () => {
    const p = await overlay(['bit']), TRIP = 60000;   // (the longest ways take over 20 s on a busy computer)
    const viewport = { width: 1200, height: 800, dpr: 1 }, floor = { x1: 0, x2: 1200, y: 760, z: 9, weight: 0.4 };
    const surface = { id: 'win:1f:top', ownerId: 'win:1f', kind: 'edge', x1: 304, x2: 896, y: 300, weight: 2 };
    const world = moved => ({ viewport, floor, surfaces: [{ ...surface, y: surface.y + moved }],
      occluders: [{ id: 'win:1f', z: 1, l: 300, t: 300 + moved, r: 900, b: 600 + moved }] });
    const log = kind => p.evaluate(`bridge.calls.filter(c => c.command === 'debug_log' && c.args.entry.kind === '${kind}').map(c => c.args.entry)`);
    const last = async () => (await log('where')).at(-1);
    const rests = async owner => { await p.until(`(e => e && !e.moving && e.owner === ${JSON.stringify(owner)})(bridge.calls.findLast(c => c.args?.entry?.kind === 'where')?.args.entry.companions[0])`, TRIP); };
    await p.send({ type: 'world', serial: 10, world: world(0) });
    await p.until("bridge.calls.some(c => c.command === 'page_alive' && c.args.page === 3 && c.args.world === 10)");
    await p.send({ type: 'go', id: 'bit', to: 'win:nothing' });
    await p.send({ type: 'go', id: 'bit', to: 'win:1f' });
    await rests('win:1f');
    assert.deepEqual((await log('go')).map(e => [e.to, e.found, e.on]), [['win:nothing', false, null], ['win:1f', true, 'win:1f:top']]);
    let line = await last();
    assert.equal(notOn(companionIn(line, 'bit'), 'win:1f'), null);
    assert.equal(notOnScreen(companionIn(line, 'bit'), line), null);
    // The window moves, and it goes along.
    await p.send({ type: 'world', world: world(50) });
    await p.until(`bridge.calls.findLast(c => c.args?.entry?.kind === 'where').args.entry.companions[0].y === 350`);
    line = await last();
    assert.equal(notOn(companionIn(line, 'bit'), 'win:1f'), null);
    // To the floor and up again its own way: the lines show the trip.
    await p.send({ type: 'go', id: 'bit', to: 'floor' });
    await rests(null);
    const from = (await log('where')).length;
    await p.send({ type: 'showMe', ticket: 3, id: 'bit', key: 'scatter', elsewhere: [] });
    await p.until(`bridge.calls.some(c => c.command === 'shown' && c.args.ticket === 3)`, TRIP);
    // (The app itself logs the question and, with its number, the page's answer.)
    const answer = await p.evaluate(`bridge.calls.find(c => c.command === 'shown').args`);
    const result = showMeResult([{ kind: 'show_me', ticket: 3, id: 'bit', key: 'scatter' }, ...(await log('where')).slice(from - 1), { kind: 'shown', ...answer }], 'bit', 'scatter');
    assert.equal(notShown(result, { rise: 15 }), null);
    assert.ok(result.rise > 350, `${result.rise} px up`);
    await p.clean();
  });

  await t.test('a world that fails while the page applies it is reported and still gets its receipt, and the next world and the end of a pause work', async () => {
    const p = await overlay(['bit']);
    const receipt = serial => `bridge.calls.some(c => c.command === 'page_alive' && c.args.page === 3 && c.args.world === ${serial})`;
    const errors = `bridge.calls.filter(c => c.command === 'debug_log' && c.args.entry.kind === 'error').map(c => c.args.entry)`;
    const broken = serial => p.evaluate(`bridge.send({ type: 'world', serial: ${serial}, world: { get viewport() { throw new Error('a broken world'); }, surfaces: [], occluders: [] } })`);
    await broken(20);
    await p.until(receipt(20));
    assert.deepEqual(await p.evaluate(errors), [{ kind: 'error', source: 'overlay' }]);
    assert.equal(await p.evaluate(receipt(21)), false, 'none for one that never came');
    await p.send({ type: 'world', serial: 21, world: { viewport: { width: 1200, height: 800, dpr: 1 }, floor: { x1: 0, x2: 1200, y: 760, z: 9, weight: 0.4 },
      surfaces: [{ id: 'win:2a:top', ownerId: 'win:2a', kind: 'edge', x1: 304, x2: 896, y: 300, weight: 2 }], occluders: [{ id: 'win:2a', z: 1, l: 300, t: 300, r: 900, b: 600 }] } });
    await p.until(receipt(21));
    await p.send({ type: 'go', id: 'bit', to: 'win:2a' });
    const went = `bridge.calls.find(c => c.command === 'debug_log' && c.args.entry.kind === 'go')?.args.entry`;
    await p.until(`!!${went}`);
    assert.equal((await p.evaluate(went)).on, 'win:2a:top');
    await p.send({ type: 'pause' });
    await broken(22);
    await p.until(receipt(22));
    const drawn = `bridge.calls.filter(c => c.command === 'set_hit_regions' && c.args.stretch === 1).length`;
    await p.send({ type: 'resume', stretch: 1 });
    await p.until(`${drawn} > 0`);
    assert.equal((await p.evaluate(errors)).length, 2);
    await p.evaluate(`bridge.calls = bridge.calls.filter(c => c.command !== 'debug_log' || c.args.entry.kind !== 'error')`);
    await p.clean();
  });

  await t.test('measured, every frame is told with what its parts took, and nothing as often as a frame comes', async () => {
    const lines = kind => `bridge.calls.filter(c => c.command === 'debug_log' && c.args.entry.kind === '${kind}').map(c => c.args.entry)`;
    const world = { viewport: { width: 1200, height: 800 }, floor: { x1: 0, x2: 1200, y: 790 }, surfaces: [], occluders: [] };
    const p = await overlay(['bit', 'chrome'], [{ type: 'world', world }], [], { measure: true });
    await p.until(`${lines('everyone')}.length === 1 && rt.inspect.all.chrome.bbox`);
    // What comes between the drawing and the click areas, 3 ms in every frame from here on, isn't drawing.
    await p.evaluate(`rt.on('drawn', () => { const end = performance.now() + 3; while (performance.now() < end); }); 0`);
    await p.send({ type: 'pointer', x: 300, y: 200, pressed: false });
    await p.evaluate(`document.getElementById('stage').dispatchEvent(new PointerEvent('pointermove', { clientX: 310, clientY: 210, bubbles: true }))`);
    await p.until(`${lines('timing')}.some(e => e.pointer.length) && ${lines('timing')}.some(e => e.at.length > 5)`);
    const told = await p.evaluate(lines('timing')), all = told.flatMap(e => e.at), sum = part => told.flatMap(e => e.ms[part]).reduce((a, b) => a + b, 0);
    for (const e of told) for (const list of Object.values(e.ms)) assert.equal(list.length, e.at.length);
    assert.equal(told.map(e => e.levels).join('').length, all.length);
    assert.equal(told.map(e => e.modes).join(''), 'm'.repeat(all.length));
    assert.ok(all.every((at, i) => !i || at > all[i - 1]) && all.at(-1) <= told.at(-1).now, 'in order, on one clock');
    for (const part of ['moving', 'drawing', 'pacing']) assert.ok(sum(part) > 0, part);
    assert.ok(sum('areas') > 10, `${sum('areas')} ms for the click areas`);
    assert.deepEqual(told.flatMap(e => e.worlds.map(([n]) => n)), [1], 'the first one it was told, as it began with none');
    assert.deepEqual(told.flatMap(e => e.pointer.map(([, x, y]) => [x, y])), [[300, 200], [310, 210]], "the app's and the browser's own");
    assert.deepEqual(await p.evaluate(lines('pointer')), []);
    assert.equal(await p.evaluate(`${lines('everyone')}.length`), 1);
    await p.clean();
    const other = await overlay();
    await other.until(`${lines('frames')}.length > 0`);
    assert.equal(await other.evaluate(`${lines('timing')}.length + ${lines('everyone')}.length`), 0, 'without the switch nothing is timed');
    await other.clean();
  });

  await t.test('failed Show me loads answer false and do not block subsequent events', async () => {
    const p = await overlay();
    await p.evaluate(`bridge.failures.add('chrome')`);
    await p.send({ type: 'showMe', ticket: 7, id: 'chrome', key: 'near', elsewhere: [] });
    await p.until(`bridge.calls.some(c => c.command === 'shown' && c.args.ticket === 7 && !c.args.played && c.args.reason === 'error')`);
    assert.equal(await p.evaluate(`bridge.calls.find(c => c.args?.entry?.kind === 'shown').args.entry.reason`), 'error');
    await p.send({ type: 'appear', id: 'chrome' });
    await p.until(`rt.inspect.cast.some(c => c.design.id === 'chrome')`);
    await p.clean(null, ['load-failed']);
  });
});
