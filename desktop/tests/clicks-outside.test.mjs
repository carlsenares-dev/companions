import assert from 'node:assert/strict';
import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT, launchBrowser, openTarget, serve, sleep } from '../../web/test/harness.mjs';

const viewport = { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false };
const design = {
  id: 'bit', name: 'Two plates', group: 'Originals',
  body: {
    kind: 'art', art: ['GGGBGG', ...Array(11).fill('GGGGGG')].map(left => left + '............................PPPPPP'),
    palette: { G: '#3E8E5A', P: '#9628B4', B: '#111111' }, eyes: { style: 'none', at: [] }, legs: { style: 'none' },
    bob: [1, 900], blink: { letter: 'B', off: 'G', period: 700 },
  },
};

const fixture = `
  const fetchFile = window.fetch.bind(window);
  window.fetch = (url, ...args) => {
    const path = new URL(url, location.href).pathname;
    if (path.endsWith('/companions/bit/design.json')) return Promise.resolve(Response.json(${JSON.stringify(design)}));
    if (path.endsWith('/companions/catalog.json')) return Promise.resolve(Response.json([{ id: 'bit', name: 'Two plates', group: 'Originals' }]));
    if (path.endsWith('/companions/index.json')) return Promise.resolve(Response.json(['bit']));
    return fetchFile(url, ...args);
  };
  window.samplePlate = canvas => {
    const copy = document.createElement('canvas');
    copy.width = canvas.width; copy.height = canvas.height;
    const ctx = copy.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    const { data } = ctx.getImageData(0, 0, copy.width, copy.height);
    function center(red, green, blue) {
      let n = 0, x = 0, y = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] === red && data[i + 1] === green && data[i + 2] === blue && data[i + 3] === 255) {
          x += (i / 4) % copy.width + 0.5;
          y += Math.floor(i / 4 / copy.width) + 0.5;
          n++;
        }
      }
      if (!n) throw new Error('The colored plate is missing from the canvas');
      return { x: x / n, y: y / n };
    }
    const left = center(62, 142, 90), right = center(150, 40, 180);
    const hole = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
    if (ctx.getImageData(Math.floor(hole.x), Math.floor(hole.y), 1, 1).data[3]) throw new Error('Fixture hole is painted');
    return { left, right, hole };
  };
`;

const bridge = `
  let time = performance.now(), serial = 0;
  const frames = new Map(), timers = new Map();
  performance.now = () => time;
  requestAnimationFrame = cb => { frames.set(++serial, cb); return serial; };
  cancelAnimationFrame = handle => frames.delete(handle);
  setTimeout = (cb, ms = 0, ...args) => {
    timers.set(++serial, { at: time + Number(ms), fire: () => cb(...args) });
    return serial;
  };
  clearTimeout = handle => timers.delete(handle);
  window.advance = async n => {
    for (let i = 0; i < n; i++) {
      time += 1000 / 30;
      for (const [id, timer] of [...timers]) {
        if (timer.at <= time && timers.delete(id)) timer.fire();
      }
      const batch = [...frames.values()];
      frames.clear();
      for (const cb of batch) cb(time);
      await Promise.resolve();
    }
  };
  const calls = window.calls = [];
  window.__TAURI__ = { core: { Channel: class {}, invoke: async (command, args = {}) => {
    if (command === 'attach') {
      return { page: 1, stretch: 0, companions: ['bit'], made: { rev: 0, files: [] }, width: 1200, height: 800,
        debug: { log: true, freeze: true, awake: true }, store: { language: 'en' }, power: 'mains', paused: false };
    }
    calls.push({ command, args: structuredClone(args) });
    return false;
  } } };
`;

const webPage = `<!doctype html><meta charset="utf-8"><title>Click through two plates</title>
<style>body{margin:0} #under{position:fixed;inset:0;width:100%;height:100%;border:0}
#ledge{position:absolute;top:570px;left:120px;width:960px;height:20px;background:#ddd;pointer-events:none}</style>
<div id="under" data-companions-ignore>Page underneath</div><div id="ledge" data-companions-surface></div>`;

async function open(t, browser, url, inject, ready) {
  const page = await openTarget(browser.cdp);
  t.after(() => page.close());
  const evaluate = async expression => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  const until = async expression => {
    const end = Date.now() + 12000;
    do {
      if (await evaluate(expression)) return;
      await sleep(20);
    } while (Date.now() < end);
    throw new Error(`Timed out waiting for ${expression}: ${JSON.stringify(page.logs.slice(-5))}`);
  };
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: inject });
  await page.send('Emulation.setDeviceMetricsOverride', viewport);
  await page.send('Page.navigate', { url });
  await until(ready);
  return {
    evaluate, until,
    mouse: (type, p, buttons = 0, clickCount = 1) => page.send('Input.dispatchMouseEvent', {
      type, ...p, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount,
    }),
  };
}

const inside = (r, p) => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
const fields = ['asleep', 'at', 'free', 'height', 'held', 'id', 'onHold', 'width', 'x', 'y'];
const desktopReady = 'window.advance && advance(1).then(() => !!window.__companions)';

test('desktop and website click hosts in headless Chrome', { timeout: 50000 }, async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'companions-click-pages-'));
  let server, browser;
  t.after(async () => {
    try { await browser?.close(); }
    finally {
      server?.close();
      await rm(root, { force: true, recursive: true });
    }
  });
  for (const name of ['runtime', 'engine', 'companions', 'web', 'i18n', 'maker', 'ui', 'preview']) {
    await symlink(path.join(ROOT, name), path.join(root, name), 'junction');
  }
  await symlink(path.join(ROOT, 'desktop/app'), path.join(root, 'app'), 'junction');
  server = await serve({ root, csp: "default-src 'self'; style-src 'self' 'unsafe-inline'",
    rewrite: pathname => pathname === '/web/test/source.html' ? webPage : null });
  browser = await launchBrowser();

  await t.test('the desktop page sends a flat list, says the same one again at rest, and reports a move', async t => {
    const p = await open(t, browser, server.base + '/app/overlay.html', fixture + bridge, desktopReady);
    await p.evaluate(`window.rt = __companions.runtime;
      window.sent = () => calls.filter(c => c.command === 'set_hit_regions').map(c => c.args.regions);
      window.drawn = 0;
      rt.on('frame', () => drawn++);
      advance(120)`);
    const at = await p.evaluate(`samplePlate(document.querySelector('#stage'))`);
    const initial = await p.evaluate('sent().at(-1)');
    assert.ok(initial.length >= 2 && initial.every(r => r.id === 'bit'));
    assert.ok(initial.every(r => [r.x, r.y, r.width, r.height].every(Number.isInteger)));
    assert.ok(initial.some(r => inside(r, at.left)));
    assert.ok(initial.some(r => inside(r, at.right)));
    assert.ok(initial.every(r => !inside(r, at.hole)));
    const still = await p.evaluate(`(async () => {
      const before = sent().length, frames = drawn;
      await advance(600);
      const reports = sent().slice(before - 1).map(list => JSON.stringify(list));
      return { reports: reports.length - 1, different: new Set(reports).size, frames: drawn - frames };
    })()`);
    assert.ok(still.frames > 40, `the page drew only ${still.frames} frames across 20 seconds of rest`);
    const moving = await p.evaluate(`(async () => {
      const me = rt.inspect.all.bit;
      const before = sent().length, frames = drawn;
      Object.assign(me, { anchor: null, moving: true });
      const step = me.x < innerWidth / 2 ? 8 : -8;             // (toward the middle: both plates stay on the canvas)
      for (let i = 0; i < 6; i++) { me.x += step; await advance(4); }
      return { reports: sent().length - before, frames: drawn - frames };
    })()`);
    assert.ok(moving.reports >= 2, JSON.stringify(moving));
    const moved = await p.evaluate(`samplePlate(document.querySelector('#stage'))`);
    const all = await p.evaluate('sent()');
    assert.ok(all.at(-1).some(r => inside(r, moved.left)) && all.at(-1).every(r => !inside(r, at.left)));
    t.diagnostic(`desktop reports over ${still.frames} resting frames: ${still.reports}, over ${moving.frames} moving frames: ${moving.reports}`);
    assert.equal(still.different, 1, 'a resting companion has nothing new to say');
    assert.ok(still.reports >= 19 && still.reports <= 35, `${still.reports} times in 20 seconds that it still stands`);
    // The timer queue keeps running, but no more display frames arrive.
    const stopped = await p.evaluate(`(async () => {
      requestAnimationFrame = () => 0;
      await advance(5);
      const before = sent().length;
      await advance(150);
      return sent().length - before;
    })()`);
    assert.equal(stopped, 0, 'no renewal in five seconds without drawing');
  });

  await t.test('the desktop bridge keeps capture after the parts have moved', async t => {
    const p = await open(t, browser, server.base + '/app/overlay.html', fixture + bridge, desktopReady);
    await p.evaluate('advance(120)');
    const { left, hole } = await p.evaluate(`samplePlate(document.querySelector('#stage'))`);
    const captures = `calls.filter(c => c.command === 'set_capture').map(({ args: { active, companion } }) => ({ active, companion }))`;
    await p.mouse('mousePressed', hole, 1);
    await p.mouse('mouseReleased', hole);
    assert.deepEqual(await p.evaluate(captures), []);
    await p.mouse('mousePressed', left, 1);
    assert.deepEqual(await p.evaluate(captures), [{ active: true, companion: 'bit' }]);
    const away = { x: 120, y: 120 };
    await p.mouse('mouseMoved', away, 1);
    await p.evaluate('advance(10)');
    const moved = await p.evaluate(`samplePlate(document.querySelector('#stage')).left`);
    assert.ok(Math.hypot(moved.x - left.x, moved.y - left.y) > 50, 'the painted plate followed the held pointer');
    assert.deepEqual(await p.evaluate(captures), [{ active: true, companion: 'bit' }]);
    await p.mouse('mouseReleased', away);
    await p.until(`${captures}.length === 2`);
    assert.deepEqual(await p.evaluate(captures), [{ active: true, companion: 'bit' }, { active: false, companion: 'bit' }]);
  });

  await t.test('the website exposes the old fields and sends a click in the hole to the page', async t => {
    const p = await open(t, browser, server.base + '/web/test/source.html', fixture, '!!document.querySelector("#under")');
    await p.evaluate(`(async () => {
      const { default: api } = await import('/web/embed.js');
      window.api = api; window.report = []; window.pageClicks = []; window.ownClicks = [];
      document.querySelector('#under').addEventListener('click', e => pageClicks.push([e.clientX, e.clientY]));
      api.on('hitRegions', list => { if (list.length) report = list; });
      api.on('click', e => ownClicks.push(e.id));
      await api.start({ companions: ['bit'], motion: 'still', size: 5, spots: { bit: { on: '#ledge' } }, settingsButton: false });
    })()`);
    await p.until('report.length === 1');
    const { left, hole } = await p.evaluate(`samplePlate(document.querySelector('companions-overlay').shadowRoot.querySelector('canvas'))`);
    const [regions, report] = await p.evaluate('[api.regions(), report]');
    for (const list of [regions, report]) {
      assert.equal(list.length, 1);
      assert.equal(list[0].id, 'bit');
      assert.deepEqual(Object.keys(list[0]).sort(), fields);
      assert.ok(inside(list[0], left) && inside(list[0], hole));
    }
    await p.mouse('mousePressed', hole, 1);
    await p.mouse('mouseReleased', hole);
    assert.deepEqual(await p.evaluate('[pageClicks.length, ownClicks.length]'), [1, 0], 'the empty center reaches the page');
    await p.mouse('mousePressed', left, 1);
    await p.mouse('mouseReleased', left);
    assert.deepEqual(await p.evaluate('[pageClicks.length, ownClicks]'), [1, ['bit']], 'the painted plate reaches the companion');
  });
});
