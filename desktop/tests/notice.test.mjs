// The notice that stays until somebody has clicked it (app/notice.js), with the real runtime on a pretend clock: how long it stands
// there, which clicks count, what cuts it short, and who waits for it. In the app's own pages: flashing-notice.test.mjs.
//   node --test desktop/tests/notice.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { live, WINDOW } from '../../tools/lib/live.mjs';
import { createNotice, HOLDS_FOR } from '../app/notice.js';
import { cutOff } from '../../engine/cover.js';
import { hooks } from '../../engine/hooks.js';

const TEXT = 'Some animations contain flashing light. You can turn that down in Settings.', HOUR = 3600000, MINUTE = 60000;
// A screen with these companions, and the notice as the overlay makes it. `app`: what the app would say and has heard.
async function start(t, cast = ['bit', 'duck'], { begins = true, ...how } = {}) {
  const world = await live(cast, how), { runtime } = world, app = { wanted: true, asked: 0, read: 0, clicks: [], waits: false, regions: [] };
  t.after(async () => { await world.close(); assert.deepEqual([...world.errors, ...failed], []); });
  const failed = [], bubbles = () => [...runtime.inspect.props].filter(p => p.kind === 'speech');
  runtime.on('click', ({ id }) => { app.clicks.push(id); });
  runtime.on('hitRegions', list => { app.regions = list.filter(r => r.id === 'notice'); });
  const notice = createNotice({ runtime, text: TEXT, report: e => { failed.push(e); },
    free: () => runtime.inspect.cast.filter(me => !me.held && !me.sleeping && me.bbox && !cutOff(me)),
    waits: () => app.waits, wanted: async () => { app.asked++; return app.wanted && !app.read; }, read: () => { app.read++; } });
  if (begins) notice.begin();
  const middle = ({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 });
  return Object.assign(world, { app, notice, bubbles, middle,
    bubble: () => bubbles()[0] ?? null,
    stands: async (most = 20000) => { await world.until(() => notice.by && bubbles()[0]?.alpha === 1, most); return notice.by; },
    seen: async () => { await world.stands(); await world.play(1000); return notice.by; },
    press: pt => world.send({ type: 'down', pointerId: 1, button: 0, ...pt }),
    lift: pt => world.send({ type: 'up', pointerId: 1, ...pt }),
    click(pt) { world.send({ type: 'move', pointerId: 1, ...pt }); const took = world.press(pt); world.lift(pt); return took; },
  });
}
const body = me => ({ x: (me.bbox.l + me.bbox.r) / 2, y: (me.bbox.t + me.bbox.b) / 2 });

test('it stays for hours, and nothing but a click is remembered', async t => {
  const world = await start(t), me = await world.seen(), { x, y } = me;
  await world.play(3 * HOUR, 1000);
  assert.deepEqual([world.notice.by, world.bubbles().length, me.x, me.y, world.app.read], [me, 1, x, y, 0]);
  world.click(world.middle(world.bubble().area()));
  assert.equal(world.app.read, 1, 'at the click, not when the bubble is gone');
  await world.until(() => !world.bubbles().length, 2000);
  await world.play(MINUTE);
  assert.deepEqual([world.app.read, world.bubbles().length, world.notice.by, world.notice.holds()], [1, 0, null, false]);
  world.notice.begin();
  await world.play(20000);
  assert.deepEqual([world.app.read, world.bubbles().length], [1, 0], 'and it never comes again');
});

test('a click anywhere on the bubble counts, one beside it goes to what is there', async t => {
  for (const [dx, dy, counts] of [[0.5, 0.9, true], [0.02, 0.05, true], [0.98, 0.95, true], [-0.03, 0.5, false], [1.03, 0.5, false], [0.5, -0.05, false]]) {
    const world = await start(t, ['bit']);
    await world.seen();
    const { x, y, width, height } = world.bubble().area(), [region] = world.app.regions;
    assert.ok(region.exact && region.x >= x && region.y >= y && region.x + region.width <= x + width && region.y + region.height <= y + height);
    const took = world.click({ x: x + dx * width, y: y + dy * height });
    assert.deepEqual([!!took, world.app.read], [counts, counts ? 1 : 0], `${dx}, ${dy}`);
    await world.close();
  }
});

test('a press that is let go beside it is no click, and the button looks pressed only while the pointer is on it', async t => {
  const world = await start(t), at = world.middle((await world.seen(), world.bubble().area())), down = () => world.bubble().isDown;
  world.press(at);
  assert.equal(down(), true);
  world.send({ type: 'move', pointerId: 1, x: 5, y: 5 });
  assert.equal(down(), false);
  world.lift({ x: 5, y: 5 });
  assert.deepEqual([world.app.read, down(), world.bubbles().length], [0, false, 1]);
  world.click(at);
  assert.deepEqual([world.app.read, down()], [1, true]);
});

test('a click on whoever says it counts, and nothing else comes of it, nor of a second one right after', async t => {
  const world = await start(t, ['bit']), me = await world.seen(), at = body(me);
  world.click(at);
  assert.equal(world.app.read, 1);
  await world.play(150);
  world.click(at);
  for (let k = 0; k < 40; k++) { await world.frame(); assert.equal(me.jump, 0); }
  assert.deepEqual([world.app.read, world.app.clicks], [1, []]);
  await world.until(() => !world.notice.by);
  await world.play(1000);
  world.click(body(me));
  assert.deepEqual(world.app.clicks, ['bit'], 'afterwards a click is a click again');
});

test('a click that was on its way when it came up was meant for something else', async t => {
  const world = await start(t), me = await world.stands();
  world.click(body(me));
  assert.deepEqual([world.app.read, world.app.clicks, world.bubbles().length], [0, [], 1]);
  await world.play(1000);
  assert.ok(world.click(world.middle(world.bubble().area())));
  assert.equal(world.app.read, 1);
});

test('a press that began before it came up is no click on it, however late it is let go', async t => {
  const world = await start(t, ['bit'], { begins: false });
  await world.play(1000);
  const at = body(world.me('bit'));
  assert.equal(world.press(at), 'bit');
  world.notice.begin();
  await world.seen();
  world.lift(at);
  assert.deepEqual([world.app.read, world.app.clicks, world.bubbles().length], [0, [], 1]);
  world.click(at);
  assert.equal(world.app.read, 1, 'the next one is');
});

test('one that comes up under the pointer takes the click there once it could be read', async t => {
  const world = await start(t, ['bit']), me = world.me('bit'), at = { x: me.x, y: me.y - 120 };
  world.send({ type: 'move', pointerId: 1, ...at });
  await world.stands();
  const { x, y, width, height } = world.bubble().area();
  assert.ok(at.x > x && at.x < x + width && at.y > y && at.y < y + height, 'it came up under the pointer');
  await world.play(300);
  assert.deepEqual([!!world.press(at), world.app.regions], [false, []], 'too soon: the click is for what was there');
  await world.play(700);
  assert.ok(world.press(at));
  world.lift(at);
  assert.equal(world.app.read, 1);
});

test('picked up, it is not read, and somebody who is free says it', async t => {
  const world = await start(t), me = await world.seen(), drop = world.pickUp(me.design.id);
  await world.until(() => world.notice.by && world.notice.by !== me && world.bubble()?.alpha === 1, 10000);
  assert.deepEqual([world.app.read, world.bubbles().length], [0, 1]);
  drop();
  await world.play(5000);
  assert.deepEqual([world.app.read, world.bubbles().length], [0, 1], 'put down again it doesn’t say it as well');
});

test('alone it says it again where it is put down', async t => {
  const world = await start(t, ['bit']), me = await world.seen(), drop = world.pickUp('bit');
  await world.play(30000);
  assert.deepEqual([world.bubbles().length, world.app.read], [0, 0], 'nobody is free');
  drop();
  assert.equal(await world.stands(), me);
  assert.equal(world.app.read, 0);
});

test('its window goes away under it: it says it again where it lands', async t => {
  const world = await start(t);
  world.place('bit', 'window', 800); world.place('duck', 'floor', 200);
  await world.until(() => world.notice.by && world.bubble()?.alpha === 1);
  const me = world.notice.by;
  world.place(me.design.id, 'window', 800);
  await world.play(500);
  world.screen.surfaces = [];
  await world.until(() => !world.notice.by, 2000);
  assert.equal(await world.stands(), me, 'the same one');
  assert.ok(me.y > WINDOW.y + 100, 'from the floor');
  assert.equal(world.app.read, 0);
});

test('taken off the screen it is not read; the next one says it, and with nobody there the next that comes', async t => {
  const world = await start(t), me = await world.seen(), { runtime } = world;
  runtime.setOnScreen(me.design.id, false);
  const next = await world.stands();
  assert.notEqual(next, me);
  runtime.setOnScreen(next.design.id, false);
  await world.play(20000);
  assert.deepEqual([world.bubbles().length, world.app.read, world.notice.by], [0, 0, null]);
  runtime.setOnScreen(me.design.id, true);
  assert.equal(await world.stands(), me);
  assert.equal(world.app.read, 0);
});

test('a pause is no click: it stands there again afterwards', async t => {
  const world = await start(t), me = await world.seen();
  world.runtime.pause();
  world.pass(HOUR);
  assert.equal(world.app.read, 0);
  world.runtime.resume(); world.notice.back();
  await world.play(200);
  const at = world.middle(world.bubble().area());
  world.click(at); world.click(body(me));
  assert.deepEqual([world.app.read, world.app.clicks], [0, []], 'what was clicked as the screen came back was something else');
  await world.play(5000);
  assert.deepEqual([world.notice.by, world.bubbles().length, world.app.read], [me, 1, 0]);
  world.click(at);
  assert.equal(world.app.read, 1);
});

test('with a window over part of whoever says it all of it can still be read and clicked; behind one it is for somebody else to say', async t => {
  const own = { id: 'own', z: 1, l: 100, t: 400, r: 1400, b: 700 }, top = { id: 'own:top', ownerId: 'own', kind: 'edge', x1: 104, x2: 1396, y: 400 };
  const world = await start(t, ['bit', 'duck'], { layered: true, surfaces: [top], occluders: [own], floor: { x1: 0, x2: 1600, y: 880, z: 90 }, begins: false });
  const me = world.me('bit'), other = world.me('duck');
  world.place('bit', 'own:top', 700);
  other.held = true;                                          // (so that it's the first one's to say)
  world.notice.begin();
  assert.equal(await world.seen(), me);
  other.held = false;
  world.place('duck', 'floor', 200);
  const { l, r, t: head, b } = me.bbox, cover = { id: 'cover', z: 2, t: head - 300, b: b + 50 };
  world.screen.occluders = [own, { ...cover, l: (l + r) / 2, r: r + 400 }];
  await world.play(5000);
  assert.deepEqual([cutOff(me), world.notice.by, world.bubbles().length], [true, me, 1]);
  const { x, y, width, height } = world.bubble().area(), [region] = world.app.regions;
  assert.ok(region.width >= width - 2 && region.height >= height - 2, 'its clicks are its own over that window, too');
  world.screen.occluders = [own, { ...cover, l: l - 300, r: r + 400 }];
  await world.until(() => world.notice.by === other && world.bubbles().length === 1, 6000);
  assert.equal(world.app.read, 0, `it was at ${x}, ${y}`);
});

test('while it stands there nobody takes whoever says it along or sends it aside', async t => {
  const world = await start(t, ['bit', 'duck', 'cat']), me = await world.seen(), { runtime } = world, [asker] = runtime.inspect.cast.filter(one => one !== me), { x } = me;
  world.place(asker.design.id, 'floor', 300); world.place(me.design.id, 'floor', 320);
  const said = world.bubble(), did = [];
  runtime.commands.run(asker, async g => {
    did.push(hooks.playWith(asker, [me], async () => {}), hooks.takeAlong(asker, [me], async () => {}));
    hooks.makeRoom([asker], 500);
  });
  await world.play(3000);
  assert.deepEqual([did, world.notice.by, world.bubble() === said, me.x], [[false, false], me, true, 320], `it was at ${x}`);
});

test('what else there is to say waits for it a minute at most, and then while it is read', async t => {
  const world = await start(t);
  assert.equal(world.notice.holds(), true, 'from the start on');
  await world.stands();
  await world.play(HOLDS_FOR - 2000, 100);
  assert.equal(world.notice.holds(), true);
  await world.play(4000, 100);
  assert.deepEqual([world.notice.holds(), !!world.notice.by], [false, true]);
  await world.play(HOUR, 1000);
  assert.equal(world.notice.holds(), false);
  // Said again by another one: the minute is over for good.
  world.pickUp(world.notice.by.design.id)();
  await world.play(500);
  await world.stands();
  assert.equal(world.notice.holds(), false);
  await world.play(1000);
  world.click(world.middle(world.bubble().area()));
  assert.equal(world.notice.holds(), true, 'its bubble is still there');
  await world.until(() => !world.notice.by);
  assert.equal(world.notice.holds(), false);
});

test('it waits for what comes first', async t => {
  const world = await start(t, ['bit'], { begins: false });
  world.app.waits = true;
  world.notice.begin();
  await world.play(30000);
  assert.deepEqual([world.app.asked, world.bubbles().length], [0, 0]);
  world.app.waits = false;
  await world.stands();
});

test('nobody waits longer than a minute for one that nobody can say', async t => {
  const world = await start(t, ['bit'], { begins: false });
  world.app.waits = true;
  world.notice.begin();
  await world.play(HOLDS_FOR - 2000, 100);
  assert.equal(world.notice.holds(), true);
  await world.play(4000, 100);
  assert.deepEqual([world.notice.by, world.app.read, world.notice.holds()], [null, 0, false]);
  // Once it is said after all, the others wait for that for a minute again.
  world.app.waits = false;
  await world.stands();
  assert.equal(world.notice.holds(), true);
});

test('when it is for another page to say, or read there, it goes by itself and unread, until this page is asked again', async t => {
  const world = await start(t);
  await world.seen();
  world.app.wanted = false;
  await world.until(() => !world.bubbles().length, 3400);          // (before another page would begin)
  const { asked } = world.app;
  await world.play(MINUTE, 50);
  assert.deepEqual([world.app.read, world.app.asked, world.bubbles().length, world.notice.holds()], [0, asked, 0, false]);
  world.app.wanted = true;
  world.notice.begin();
  await world.stands();
  await world.play(1000);
  world.click(world.middle(world.bubble().area()));
  assert.equal(world.app.read, 1);
});

test('who has it remembered hears nothing', async t => {
  const world = await start(t, ['bit'], { begins: false });
  world.app.wanted = false;
  world.notice.begin();
  await world.play(MINUTE, 50);
  assert.deepEqual([world.app.asked, world.bubbles().length, world.app.read], [1, 0, 0]);
});
