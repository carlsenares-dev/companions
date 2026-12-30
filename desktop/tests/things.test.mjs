// A thing a person can grab (runtime/README.md) on an overlay: what the app is sent for it, and that what is in the hand is
// let go of once, however it ends. The real page with a stand-in for the weather, which brings the thing, against an app
// that answers as src-tauri does (fake-app.mjs). A headless Chrome with a disposable profile; nothing of this computer is
// touched.   node --test desktop/tests/things.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { launchBrowser } from '../../web/test/harness.mjs';
import { servePages, startApp } from './fake-app.mjs';

const MODULE = 'engine/weather/index.js';
const lib = name => fs.readFileSync(new URL(`../../tools/lib/${name}.mjs`, import.meta.url), 'utf8');
const BALL = `${lib('stand-in-weather')}\n${lib('stand-in-thing')}
export const ball = standInThing('ball', { at: { x: 300.4, y: 200.2, width: 40, height: 20.5 } });
plan.createWeather = host => host.things.add(ball);`;
const browser = await launchBrowser();
test.after(() => browser.close());

test('its box goes to the app inside its own, a grab names nobody, and every end lets go once', { timeout: 120000 }, async t => {
  const server = await servePages({ instead: { [MODULE]: BALL } });
  const app = await startApp({ browser, server, frozen: true, kept: { files: new Map(), store: { weather: 'snow' }, cast: ['bit'] } });
  t.after(async () => { await app.close(); server.close(); });
  const win = await app.openOverlay(0);
  const mouse = (type, { x, y }, buttons = 0) => win.page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: 1 });
  const ball = script => win.evaluate(`import('/${MODULE}').then(({ ball }) => ${script})`);
  const sent = command => app.asked.filter(a => a.command === command).map(a => a.args);
  const regions = () => sent('set_hit_regions').at(-1).regions;
  // What was told of grabs since `seen`: [begun, whose] each. Their numbers: one for both ends, and never one from before.
  const captures = () => {
    const list = sent('set_capture').splice(seen), before = sent('set_capture').slice(0, seen).map(g => g.grab);
    assert.ok(new Set(list.map(g => g.grab)).size <= 1 && list.every(g => g.page === 1 && g.turn === 0 && !before.includes(g.grab)), JSON.stringify(list));
    return list.map(g => [g.active, g.companion]);
  };
  let seen = 0;
  // (What the page asked arrives here a moment later: it answers this one after it.)
  const settle = () => win.evaluate('new Promise(done => setTimeout(done, 100))');
  const HERE = { x: 320, y: 210 }, AWAY = { x: 600, y: 100 };
  const given = () => win.until(`import('/${MODULE}').then(({ ball, calls }) => calls.find(([name]) => name === 'createWeather')?.[1].things.open(ball))`, 'the ball has its box');

  await given();
  await settle();
  assert.deepEqual(regions().filter(r => r.id === 'ball'), [{ id: 'ball', x: 301, y: 201, width: 39, height: 19, exact: true }]);
  assert.ok(regions().some(r => r.id === 'bit') && regions().every(r => r.id === 'ball' || Object.keys(r).join() === 'id,x,y,width,height'));

  const press = async () => {
    await mouse('mouseMoved', AWAY);
    await given();
    await settle();
    seen = sent('set_capture').length;
    await mouse('mouseMoved', HERE); await mouse('mousePressed', HERE, 1);
    await settle();
    assert.deepEqual(captures(), [[true, null]], 'nobody it could hand to another screen');
  };
  const letGo = [[true, null], [false, null]];
  const ends = () => ball('ball.ends()');

  // The person lets go.
  await press();
  await mouse('mouseReleased', HERE);
  await settle();
  assert.deepEqual([captures(), await ends()], [letGo, [1, 0]]);

  // The weather is switched off, in the settings window say.
  await press();
  await win.evaluate(`__companions.runtime.setOptions({ weather: { kind: 'off' } })`);
  await settle();
  assert.deepEqual([captures(), await ends()], [letGo, [1, 1]], 'before the button is up');
  assert.ok(!regions().some(r => r.id === 'ball'));
  await mouse('mouseReleased', HERE);
  await settle();
  assert.deepEqual([captures(), await ends()], [letGo, [1, 1]], 'the late release changes nothing');
  await win.until(`import('/${MODULE}').then(({ calls }) => calls.at(-1)[0] === 'destroy')`, 'it is over');
  await win.evaluate(`import('/${MODULE}').then(({ calls }) => { calls.length = 0; __companions.runtime.setOptions({ weather: { kind: 'snow' } }); })`);
  await win.until(`import('/${MODULE}').then(({ calls }) => calls.some(([name]) => name === 'createWeather'))`, 'it snows again');

  // The app pauses the page: the tray, a locked screen, full screen.
  await press();
  win.send({ type: 'pause' });
  await settle();
  assert.deepEqual([captures(), await ends()], [letGo, [1, 2]]);
  const { length } = sent('set_hit_regions');
  await mouse('mouseReleased', HERE);
  await win.evaluate('new Promise(done => setTimeout(done, 900))');
  assert.equal(sent('set_hit_regions').length, length, 'paused it tells nothing');
  win.send({ type: 'resume', stretch: 1 });
  for (const end = Date.now() + 30000; sent('set_hit_regions').length === length && Date.now() < end;) await settle();
  await settle();
  assert.deepEqual(captures(), letGo);
  const first = sent('set_hit_regions')[length];
  assert.ok(first.stretch === 1 && first.regions.some(r => r.id === 'bit'), 'the first message brings the boxes back');

  // The button goes up on another monitor: only the app sees it, and says so.
  await press();
  await mouse('mouseMoved', { x: 420, y: 300 }, 1);
  win.send({ type: 'release', grab: sent('set_capture').at(-1).grab, x: 1500, y: 300 });
  await settle();
  assert.deepEqual([captures(), await ends(), await ball('ball.points.at(-1)')], [[[true, null]], [2, 2], { x: 1500, y: 300 }]);
  await press();
  await mouse('mouseReleased', HERE);
  await settle();
  assert.deepEqual([captures(), await ends()], [letGo, [3, 2]], 'and the next press works');

  // At rest, and with every frame late, it says at least once a second that its boxes still stand.
  const quiet = async () => { const from = sent('set_hit_regions').length; await win.evaluate('new Promise(done => setTimeout(done, 2500))'); return sent('set_hit_regions').slice(from); };
  const again = await quiet();
  assert.ok(again.length >= 2 && again.every(({ page, stretch, seq, regions: list }, i) => page === 1 && stretch === 1 && list.length && (!i || seq > again[i - 1].seq)), `${again.length}`);

  // None of that was work: only what the app says of the whole computer once a second, and it only guesses at `active`.
  const resting = () => win.evaluate(`import('/${MODULE}').then(({ calls }) => calls.find(([name]) => name === 'createWeather')[1].resting())`);
  win.send({ type: 'idle', ms: 0, active: true, worked: 60000 });
  const rested = await resting();
  assert.ok(rested > 700, `${rested} ms`);                     // (since the page opened)
  win.send({ type: 'idle', ms: 0, active: false, worked: 400 });
  const worked = await resting();
  assert.ok(worked >= 400 && worked < rested, `${worked} ms, ${rested} before`);

  // And the next press is a companion's, by its name.
  const { x, y, width, height } = regions().find(r => r.id === 'bit'), onBit = { x: x + width / 2, y: y + height / 2 };
  seen = sent('set_capture').length;
  const before = Date.now();
  await mouse('mouseMoved', onBit); await mouse('mousePressed', onBit, 1); await mouse('mouseReleased', onBit);
  await settle();
  assert.deepEqual(captures(), [[true, 'bit'], [false, 'bit']]);
  // (Without it the rest would be 400 ms longer than the time since `before`, however slow the computer is.)
  const rest = await resting(), since = Date.now() - before;
  assert.ok(rest <= since, `that was work: at rest for ${rest} ms, pressed at most ${since} ms ago`);
  assert.deepEqual([await ends(), app.errors], [[3, 2], []]);
});

test('a window that moved brings the next frames soon while a thing that gives way has a box, and only then', { timeout: 120000 }, async t => {
  const server = await servePages({ instead: { [MODULE]: `${BALL}\nplan.level = () => 'still';` } });
  const app = await startApp({ browser, server, frozen: true, kept: { files: new Map(), store: { weather: 'snow' }, cast: ['bit'] } });
  t.after(async () => { await app.close(); server.close(); });
  const win = await app.openOverlay(0);
  const ball = script => win.evaluate(`import('/${MODULE}').then(({ ball, calls }) => { const things = calls.find(([name]) => name === 'createWeather')?.[1].things; return ${script}; })`);
  const quick = () => win.evaluate('__companions.pacer.stats.levels.active + __companions.pacer.stats.levels.fast');
  const pause = ms => win.evaluate(`new Promise(done => setTimeout(done, ${ms}))`);
  // At rest nothing asks for quick frames: a few a second come, and those are slow ones.
  const rests = async () => { for (let before = await quick(), end = Date.now() + 20000; ;) { await pause(700); const now = await quick(); if (now === before) return; assert.ok(Date.now() < end, 'it comes to rest'); before = now; } };
  let y = 300, line = 500, over = [];
  const changed = async () => {
    await rests();
    const before = await quick();
    win.send({ type: 'world', world: { viewport: { width: 1200, height: 800 }, floor: { x1: 0, x2: 1200, y: 790 }, surfaces: [{ id: 'win:1f:field:1', ownerId: 'win:1f', kind: 'text', z: 1, x1: 320, x2: line, y: y + 100 }], over, occluders: [{ id: 'win:1f', z: 1, l: 300, t: y, r: 900, b: y + 300 }] } });
    await pause(500);
    return await quick() - before;
  };
  const moved = () => { y += 10; return changed(); }, typed = () => { line += 10; return changed(); };
  const boxes = () => app.asked.filter(a => a.command === 'set_hit_regions').at(-1).args.regions.filter(r => r.id === 'ball');
  await win.until(`import('/${MODULE}').then(({ ball, calls }) => calls.find(([name]) => name === 'createWeather')?.[1].things.open(ball))`, 'the ball has its box');
  await moved();                                              // (everyone finds their place on this floor)
  assert.equal(await moved(), 0, 'one that gives no way');
  await ball('(ball.lets = true)');
  const frames = await moved();
  // (For 150 ms, WORLD_BOOST in app/overlay.js, 60 a second at most: 9 of them, or 10 with one at both ends. A computer with
  // too much to do manages only one of them, and one is more than there are at rest.)
  assert.ok(frames >= 1 && frames <= 10, `${frames} frames for one that does, and then it rests again`);
  assert.equal(await typed(), 0, 'a line of text grew, and the windows stand where they stood');
  over = [{ l: 280, t: 190, r: 380, b: 260 }];
  assert.ok(await changed() >= 1, 'something came to lie over the windows');
  assert.deepEqual(boxes(), [{ id: 'ball', x: 301, y: 201, width: 39, height: 19, exact: true }], 'the app is told no more than of any other');
  await ball('things.lets(ball)');
  assert.deepEqual(boxes(), []);
  assert.equal(await moved(), 0, 'it gave way, and has none now');
  assert.deepEqual(app.errors, []);
});
