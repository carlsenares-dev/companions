// Text and controls kept free on the app's own page: the saved switch and each change of it reach the engine, with the windows, the icons
// and what lies in front as the app tells of them. What companions do then is in tools/keep-free.test.mjs.
// The real overlay in a headless Chrome with a disposable profile, against an app that answers as src-tauri does (fake-app.mjs).
//   node --test desktop/tests/keep-free.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { servePages, startApp } from './fake-app.mjs';

const browser = await launchBrowser(), server = await servePages();
test.after(async () => { await browser.close(); server.close(); });

const KEY = 'desktop.places.keepFree';
const OWN = { id: 'win:2', z: 2, l: 100, t: 400, r: 700, b: 700 }, BEHIND = { id: 'win:1', z: 1, l: 50, t: 60, r: 800, b: 780 }, ALL = { id: 'win:3', z: 3, l: 0, t: 0, r: 1200, b: 800 };
const STRIP = { id: 'taskbar:b0', z: 90, l: 0, t: 700, r: 1200, b: 800 };
const world = (windows, more = {}) => ({ type: 'world', world: { viewport: { width: 1200, height: 800 }, floor: { x1: 0, x2: 1200, y: 790, z: 90 }, occluders: [...windows, STRIP],
  surfaces: windows.filter(w => w.t > 0).map(({ id, l, t, r }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t })), ...more } });

async function start(t, saved, windows = [OWN]) {
  const kept = { files: new Map(), store: { 'desktop.alive': 'false', ...(saved && { [KEY]: saved }) }, cast: ['bit'] }, app = await startApp({ browser, server, frozen: true, kept });
  t.after(() => app.close());
  const win = await app.openOverlay(0);
  win.send(world(windows));
  await win.evaluate(`Promise.all(['world', 'companion', 'occupied', 'acts'].map(name => import('/engine/' + name + '.js'))).then(([world, companion, occupied, acts]) => {
    const { runtime, pacer } = __companions, me = runtime.inspect.cast[0];
    Object.assign(globalThis, { runtime, pacer, me, isOver: () => acts.isOver(me), keepsFree: occupied.keepsFree, covers: world.busyIn, knows: id => world.discoverLedges().some(l => l.ownerId === id) });
    globalThis.put = (owner, x) => runtime.commands.run(me, async () => { const ledge = world.discoverLedges().find(l => l.ownerId === owner); companion.arrive(me, { ledge, dx: x - ledge.geom().x1, rest: 'stand' }); });
  })`);
  return { app, win, kept };
}

test('off, as it is by itself, it stays on a window over another one; switched on it goes to a free place, once', { timeout: 120000 }, async t => {
  const { app, win } = await start(t, null, [BEHIND, OWN]);
  await win.until(`knows('win:2')`);
  await win.evaluate(`put('win:2', 400)`);
  await win.until(`me.anchor?.ledge.ownerId === 'win:2' && me.idle`);
  await sleep(1500);
  assert.deepEqual(await win.evaluate(`[keepsFree(), me.anchor.ledge.ownerId, Math.round(me.x), isOver()]`), [false, 'win:2', 400, false]);
  win.send({ type: 'stored', key: KEY, value: 'true' });
  await win.until(`keepsFree() && me.moving`, 'it sets off');
  await win.until(`!me.moving && me.idle && !isOver()`, 'it is somewhere free');
  const { gen, x } = await win.evaluate(`({ gen: me.gen, x: me.x })`);
  await sleep(2500);
  assert.deepEqual(await win.evaluate(`[me.gen, me.x, me.alpha]`), [gen, x, 1], 'and stays there');
  win.send({ type: 'stored', key: KEY, value: 'false' });
  await win.until(`!keepsFree()`);
  assert.deepEqual(app.errors, []);
});

test('saved as on: with a window over everything it is out of sight without being gone, asks for no more frames than one at rest, and is back once there is room', { timeout: 120000 }, async t => {
  const { app, win, kept } = await start(t, 'true');
  assert.equal(await win.evaluate('keepsFree()'), true);
  await win.until(`me.alpha === 1 && me.idle && !isOver()`);
  win.send(world([OWN, ALL]));
  await win.until(`me.alpha === 0 && me.atHome`, 'it fades out');
  await win.until(`pacer.level === 'still'`);
  await sleep(2000);
  const before = await win.evaluate('pacer.stats.frames');
  await sleep(2000);
  const frames = await win.evaluate('pacer.stats.frames') - before;
  assert.ok(frames <= 10, `${frames} frames in two seconds`);
  assert.deepEqual([await win.evaluate(`[me.alpha, runtime.getOptions().companions]`), kept.cast], [[0, ['bit']], ['bit']], 'one of those on screen still');
  win.send(world([OWN]));
  await win.until(`me.alpha === 1 && me.idle && !isOver()`, 'back');
  assert.deepEqual(app.errors, []);
});

test('the desktop\'s icons and what lies in front of all windows count, the strip of a taskbar does not', { timeout: 120000 }, async t => {
  const { app, win } = await start(t, 'true', []);
  win.send(world([], { icons: [{ id: 'desktop:1:top', l: 900, t: 300, r: 980, b: 380 }], over: [{ l: 200, t: 300, r: 300, b: 400 }] }));
  await win.until(`covers({ l: 920, t: 320, r: 940, b: 340 })`);
  assert.deepEqual(await win.evaluate(`[covers({ l: 220, t: 320, r: 240, b: 340 }), covers({ l: 500, t: 320, r: 520, b: 340 }), covers({ l: 500, t: 740, r: 520, b: 780 })]`), [true, false, false]);
  assert.deepEqual(app.errors, []);
});
