// Companions behind windows on the app's own page: one that is covered asks for no frames, and shows at once when it is seen again.
// The real overlay in a headless Chrome with a disposable profile, against an app that answers as src-tauri does (fake-app.mjs).
//   node --test desktop/tests/covered.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { servePages, startApp } from './fake-app.mjs';

const browser = await launchBrowser(), server = await servePages();
test.after(async () => { await browser.close(); server.close(); });

const OWN = { id: 'win:1', z: 1, l: 100, t: 400, r: 1000, b: 700 }, COVER = { id: 'win:2', z: 2, l: 300, t: 200, r: 700, b: 600 }, STRIP = { id: 'taskbar:b0', z: 90, l: 0, t: 790, r: 1200, b: 800 };
const world = (...windows) => ({ type: 'world', world: { viewport: { width: 1200, height: 800 }, floor: { x1: 0, x2: 1200, y: 790, z: 90 }, occluders: [...windows, STRIP],
  surfaces: windows.map(({ id, l, t, r }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t })) } });

// Bit on its window, where the other one can cover it. `shows()`: whether anything is painted where it is.
async function start(t, more = {}) {
  const app = await startApp({ browser, server, frozen: true, kept: { files: new Map(), store: {}, cast: ['bit'] }, ...more });
  t.after(() => app.close());
  const win = await app.openOverlay(0);
  win.send(world(OWN));
  await win.evaluate(`Promise.all(['world', 'companion', 'core'].map(name => import('/engine/' + name + '.js'))).then(([world, companion, core]) => {
    const { runtime, pacer } = __companions, me = runtime.inspect.cast[0];
    Object.assign(globalThis, { runtime, pacer, me, tick: core.tick, shows: () => core.env.ctx.getImageData(me.x - 20, me.y - 40, 40, 38).data.some(v => v > 0) });
    globalThis.put = (owner, x) => runtime.commands.run(me, async () => { const ledge = world.discoverLedges().find(l => l.ownerId === owner); companion.arrive(me, { ledge, dx: x - ledge.geom().x1, rest: 'stand' }); });
  })`);
  await win.until(`import('/engine/world.js').then(w => w.discoverLedges().some(l => l.ownerId === 'win:1'))`, 'the window is known');
  await win.evaluate(`put('win:1', 500)`);
  await win.until(`me.anchor?.ledge.ownerId === 'win:1' && me.idle && shows()`, 'it stands on its window');
  const frames = async ms => { const before = await win.evaluate('pacer.stats.frames'); await sleep(ms); return await win.evaluate('pacer.stats.frames') - before; };
  return { app, win, frames };
}

test('both monitors lose the bottom and top of an excluded window, even with supplied undersides', { timeout: 60000 }, async t => {
  const { app, win } = await start(t), other = await app.openOverlay(1);
  const event = world(OWN);
  event.world.surfaces = [];
  event.world.occluders[0] = { ...OWN, walkable: false };
  for (const screen of [win, other]) {
    screen.send(world(OWN));
    await screen.evaluate(`import('/engine/world.js').then(w => { globalThis.places = w; })`);
    await screen.until(`!!(globalThis.under = places.discoverUndersides().find(u => u.ownerId === 'win:1'))`);
    if (screen === other) event.world.undersides = [await screen.evaluate('under.geom()')];
    screen.send(event);
    await screen.until(`!places.discoverLedges({ byHand: true }).some(l => l.ownerId === 'win:1') && places.windowOf('win:1')?.walkable === false`);
    assert.deepEqual(await screen.evaluate(`[under.geom(), places.discoverUndersides().some(u => u.ownerId === 'win:1')]`), [null, false]);
  }
  await win.until("me.anchor?.ledge.id === 'floor' && !me.moving", 'Bit falls to the floor');
  assert.deepEqual(app.errors, []);
});

test('covered it asks for no frames, whatever it does there, and shows at once when the window goes', { timeout: 120000 }, async t => {
  const { app, win, frames } = await start(t);
  await win.evaluate(`runtime.commands.run(me, async g => { for (let i = 0; ; i++) { me.pose.eyes = i % 2 ? 'left' : 'right'; await tick(g); } })`);
  await sleep(300);
  const seen = await frames(1500);
  win.send(world(OWN, COVER));
  await win.until(`!shows() && me.behind.length === 1`, 'it is covered');
  await sleep(400);
  const covered = await frames(1500);
  assert.ok(seen >= 20 && covered <= 8, `${seen} frames in 1.5 seconds while it is seen, ${covered} while it is covered`);
  // The cursor over the window in front of it changes nothing.
  for (let i = 0; i < 30; i++) { win.send({ type: 'pointer', x: 480 + i, y: 380 }); await sleep(16); }
  assert.ok(await frames(0) <= 2 && await win.evaluate(`pacer.level`) === 'still');
  // Several times, as a frame could happen to be due just then.
  for (let i = 0; i < 4; i++) {
    const took = await win.evaluate(`new Promise(ok => { const t0 = performance.now(), off = runtime.on('drawn', () => { off(); ok([performance.now() - t0, shows()]); }); bridge.send(${JSON.stringify(world(OWN))}); })`);
    assert.ok(took[0] < 150 && took[1], `seen again after ${Math.round(took[0])} ms: ${took[1]}`);
    const gone = await win.evaluate(`new Promise(ok => { const t0 = performance.now(), off = runtime.on('drawn', () => { off(); ok([performance.now() - t0, shows()]); }); bridge.send(${JSON.stringify(world(OWN, COVER))}); })`);
    assert.ok(gone[0] < 150 && !gone[1], `covered after ${Math.round(gone[0])} ms: ${!gone[1]}`);
    await sleep(400);
  }
  assert.deepEqual(app.errors, []);
});

test('on its way it has its frames, also covered, and a window that is drawn across it gets the quick ones', { timeout: 120000 }, async t => {
  const { app, win } = await start(t);
  win.send(world(OWN, COVER));
  await win.until(`me.behind.length === 1`);
  await sleep(400);
  await win.evaluate(`import('/engine/travel.js').then(({ travelTo }) => { runtime.commands.run(me, g => travelTo({ ...me.anchor, dx: me.anchor.dx + 60 }, g, 'walk')); })`);
  await win.until(`me.moving`);
  await win.until(`pacer.level === 'active'`, 'active on its way');
  await win.until(`me.idle && pacer.level === 'still'`, 'it stands there');
  const quick = () => win.evaluate('pacer.stats.levels.fast');
  let before = await quick();
  for (let i = 0; i < 12; i++) { win.send(world(OWN, { ...COVER, l: 300 + 10 * i, r: 700 + 10 * i })); await sleep(16); }
  await sleep(250);
  assert.ok(await quick() - before >= 5, 'somebody is behind it');
  // One that moves with nobody behind it doesn't.
  await win.evaluate(`put('win:1', 900)`); win.send(world(OWN, COVER)); await sleep(600);
  before = await quick();
  for (let i = 0; i < 12; i++) { win.send(world(OWN, { ...COVER, l: 300 - 5 * i, r: 700 - 5 * i })); await sleep(16); }
  await sleep(250);
  assert.equal(await quick() - before, 0);
  // The strip of a taskbar or a Dock hides what is under it, and cuts nobody.
  win.send({ ...world(OWN), world: { ...world(OWN).world, occluders: [OWN, { ...STRIP, l: 800, t: 300, r: 1100 }] } });
  await sleep(100);
  assert.deepEqual(await win.evaluate(`[me.behind.length, runtime.inspect.behind(), shows()]`), [0, false, true]);
  assert.deepEqual(app.errors, []);
});

test('whether big attacks are in front of the windows: as it was saved, and as soon as it is switched', { timeout: 120000 }, async t => {
  const { app, win } = await start(t, { kept: { files: new Map(), store: { 'desktop.alive': 'false', 'desktop.bigAttacksOver': 'false' }, cast: ['bit'] } });
  await win.evaluate(`import('/engine/world.js').then(w => { globalThis.inFront = w.attacksInFront; })`);
  assert.equal(await win.evaluate('inFront()'), false);
  for (const on of [true, false, true]) {
    win.send({ type: 'stored', key: 'desktop.bigAttacksOver', value: String(on) });
    await win.until(`inFront() === ${on}`, `switched to ${on}`);
  }
  win.send(world(OWN, COVER));
  await win.until(`me.behind.length === 1 && inFront()`, 'the next windows change nothing about it');
  assert.deepEqual(app.errors, []);
});

test('what the first start has to say comes from one that shows whole', { timeout: 120000 }, async t => {
  const { app, win } = await start(t, { hint: { click: 'Click me', tray: 'Look there' } });
  win.send(world(OWN, COVER));
  await sleep(4500);
  assert.deepEqual(app.logged.filter(({ kind }) => kind === 'hint'), []);
  win.send(world(OWN));
  for (let i = 0; i < 100 && !app.logged.some(({ kind }) => kind === 'hint'); i++) await sleep(20);
  assert.equal(app.logged.filter(({ kind }) => kind === 'hint').length, 1);
  assert.deepEqual(app.errors, []);
});
