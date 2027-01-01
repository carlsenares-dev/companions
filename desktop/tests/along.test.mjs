// Whoever stands on a window that somebody drags, in the app's real page: drawn where the window will be, at the fast rate, and on their place
// again when it stands still. A headless Chrome with a disposable profile, against an app that answers as src-tauri does (fake-app.mjs).
//   node --test desktop/tests/along.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { servePages, startApp } from './fake-app.mjs';

const browser = await launchBrowser();
test.after(() => browser.close());

test('they go along with it, ahead of where it was told to be', { timeout: 120000 }, async t => {
  const server = await servePages();
  const app = await startApp({ browser, server, frozen: true, kept: { files: new Map(), store: {}, cast: ['bit'] } });
  t.after(async () => { await app.close(); server.close(); });
  const win = await app.openOverlay(0);
  const world = l => ({ viewport: { width: 1200, height: 800 }, floor: { x1: 0, x2: 1200, y: 800, z: 9, weight: 0.4 }, occluders: [{ id: 'win:1f', z: 1, l, t: 300, r: l + 400, b: 600 }],
    surfaces: [{ id: 'win:1f:top', ownerId: 'win:1f', kind: 'edge', x1: l + 4, x2: l + 396, y: 300, weight: 2 }] });
  const show = l => win.send({ type: 'world', world: world(l) });
  await win.until(`__companions.runtime.inspect.cast.some(me => me.anchor && !me.moving)`, 'Bit is there');
  show(200);
  // 150 px from its left end, and each picture: where Bit is in it, and where the page takes the window to be.
  await win.evaluate(`Promise.all(['world', 'companion'].map(name => import('/engine/' + name + '.js'))).then(([w, c]) => {
    const me = globalThis.me = __companions.runtime.inspect.cast[0]; globalThis.pictures = [];
    c.arrive(me, { ledge: w.discoverLedges().find(l => l.id === 'win:1f:top'), dx: 146, rest: 'stand' });
    __companions.runtime.on('drawn', () => pictures.push([me.x, w.windowList()[0].l]));
  })`);
  const quick = () => win.evaluate('__companions.pacer.stats.levels.fast'), rate = () => win.evaluate('__companions.pacer.level');
  await win.until(`me.anchor?.ledge.id === 'win:1f:top' && me.x === 350`, 'Bit is on it');
  await sleep(400);
  // (A headless page gets the moves when it gets them, and a busy machine draws no picture just before the window stops: how far ahead isn't
  // the same each time, and now and then it is nothing. So it is dragged to and fro, four times at most, until it was ahead once.)
  const furthest = [];
  let l = 200;
  for (let turn = 0; turn < 4; turn++) {
    const way = turn % 2 ? -1 : 1, before = await quick();
    await win.evaluate('pictures.length = 0');
    // (On, if need be, until there are enough pictures: a slow machine draws fewer of them, however fast they may come.)
    for (let k = 0; k < 20 || (k < 50 && await quick() - before <= 8); k++) { l += 12 * way; show(l); await sleep(16); }
    assert.equal(await rate(), 'fast');
    await win.until(`me.x === ${l + 150}`, 'it is on its place again');
    const pictures = await win.evaluate('pictures');
    assert.ok(await quick() - before > 8, `${await quick() - before} of ${pictures.length} at the fast rate`);
    assert.ok(pictures.every(([x, at]) => Math.abs(x - at - 150) < 0.01), 'always on its place on the window');
    await sleep(300);
    assert.deepEqual(await win.evaluate('[me.x, __companions.runtime.inspect.cast[0].moving]'), [l + 150, false]);
    furthest.push(Math.max(...pictures.map(([, at]) => (at - l) * way)));
    if (furthest.at(-1) > 3) break;
  }
  assert.ok(furthest.at(-1) > 3, `so far ahead of where the window stopped, each time: ${furthest.map(Math.round).join(', ')} px`);
  assert.deepEqual(app.errors, []);
});
