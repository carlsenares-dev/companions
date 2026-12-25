// Companions step aside for each other (engine/apart.js, hooks.makeRoom), but nobody who is in the middle of something in the snow: building, throwing, holding out a ball, reacting to a hit. In the real runtime with the
// real snow. (One that is hit on its way aside: weather-hits.test.mjs.)   node --test tools/weather-aside.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';
import { baseOf } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const S = 4, SECOND = 1000, MINUTE = 60 * SECOND, { throws, teases, building } = SNOW_WEATHER, HAD = { throws: { ...throws }, teases: { ...teases } };
const WINDOWS = [[80, 760, 460, 760], [900, 1540, 320, 640]];
building.late = 0;
let desk = null, living = false, start = 3e11;
afterEach(async () => {
  const wrong = desk?.errors ?? [];
  await desk?.close(); desk = null; only();
  Object.assign(throws, HAD.throws); Object.assign(teases, HAD.teases);
  assert.deepEqual(wrong.map(String), []);
});
// They stand there, each { id: [on, x] }. `alive`: they live their own lives, and the runtime parts those who stand over each other; else only what a test asks of them.
async function page(who, { snowed = 3 * MINUTE, alive = false, ...more } = {}) {
  await desk?.close(); desk = null; living = alive;
  Object.assign(throws, HAD.throws, { again: [300, 300], turns: 0, free: 500, more: [0, 0], looksFor: 100, middle: 0, back: 0 }); Object.assign(teases, HAD.teases, { most: 0 });
  desk = await snowballDesk(Object.keys(who), { every: 32, windows: WINDOWS, snow: false, start: start += 1e8, alive, options: { activity: 'background', gatherings: 'normal' }, ...more, host: { idle: () => Infinity, ...more.host } });
  await desk.until(() => Object.keys(who).every(id => me(id).idle && me(id).anchor));
  desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - snowed, bottom: true });
  for (const [id, [on, x]] of Object.entries(who)) desk.world.place(id, on, x);
  desk.mouse.out(); await desk.until(() => hooks.weather?.depthAt); await desk.play(200); await desk.lie();
}
const me = id => desk.me(id), men = () => hooks.weather.snowmen().men, seen = () => hooks.weather.throws();
const on = one => baseOf(one.anchor ?? one.dest ?? { ledge: one.along }).id;
const run = (id, script) => { const its = { over: false }; desk.runtime.commands.run(me(id), async g => { its.g = g; try { await script(g); } finally { its.over = true; } }); return its; };
// What anybody who rests is asked in every frame, until it is at that. (One that lives its own life is asked by itself.)
async function begins(id, isAt) {
  let its = null;
  await desk.until(() => {
    const script = !living && me(id).idle && (!its || its.over) ? hooks.weather.notice(me(id)) : null;
    if (script) its = run(id, script);
    return isAt();
  }, 120 * SECOND);
}
// As long as isOn(): others want the place of each of these, in every frame, and somebody stands right over it. How many frames that was, and each goes on with what it does, on what it is on.
async function wanted(ids, isOn, most = 60 * SECOND) {
  const runs = ids.map(id => me(id).gen), at = ids.map(id => on(me(id)));
  let frames = 0;
  for (const end = desk.world.now + most; isOn(); frames++) {
    assert.ok(desk.world.now < end, 'it never ends');
    for (const one of ids.map(me)) hooks.makeRoom([{ x: one.x + 1, y: one.y }], 60 * S);
    await desk.play(32);
    if (isOn()) assert.deepEqual([ids.map(id => me(id).gen), ids.map(id => me(id).aside), ids.map(id => on(me(id)))], [runs, ids.map(() => false), at], `after ${frames} frames`);
  }
  return frames;
}

// (With `alive` the runtime itself looks who stands over whom; the other one is at Still and wouldn't go.)
for (const alive of [false, true]) {
  const how = alive ? 'by itself' : 'for others who want its place', still = id => { if (alive) desk.runtime.setCompanion(id, { activity: 'still' }); };
  test(`nobody who builds a snowman is sent aside in the middle of it, alone or with a friend: ${how}`, async () => {
    for (const friend of [null, 'tux']) {
      await page({ bit: ['w0:top', 300], ...(friend && { tux: ['w0:top', 500] }), duck: ['w1:top', 1000] }, { alive });
      only('small'); still('duck');
      const script = hooks.weather.builds(me('bit'), friend && me(friend), 'any');
      const its = run('bit', script), both = ['bit', ...(friend ? [friend] : [])];
      await desk.until(() => men().some(man => man.site));
      desk.world.place('duck', 'w0:top', me('bit').x);
      assert.ok(await wanted(both, () => men().some(man => man.site)) > 100, both.join());
      assert.equal(men().length, 1);
      await desk.until(() => its.over || both.every(id => me(id).idle));
    }
  });

  test(`nobody who throws a snowball at somebody, or reacts to one, is sent aside in the middle of it: ${how}`, async () => {
    await page({ clawd: ['w0:top', 660], chrome: ['w1:top', 960], duck: ['w0:top', 300] }, { alive });
    still('duck');
    await begins('clawd', () => hooks.weather.thrower() === me('clawd'));
    desk.world.place('duck', 'w0:top', me('clawd').x);
    const it = me('chrome'), before = it.gen, { hits } = seen();      // (the other one may have thrown one first)
    assert.ok(await wanted(['clawd'], () => hooks.weather.midst(me('clawd')) && seen().hits === hits) > 30);
    assert.deepEqual([seen().hits - hits, it.gen !== before], [1, true]);
    const { gen } = it;
    desk.world.place('duck', 'w1:top', it.x);
    assert.ok(await wanted(['chrome'], () => it.gen === gen && !it.idle) > 20);
    await desk.until(() => me('clawd').idle && it.idle);
    if (!alive) for (const id of ['clawd', 'chrome']) assert.deepEqual(leftOn(me(id)), [], id);      // (in its own life it soon has something of its own)
  });

  test(`nobody who makes a ball for the person or holds it out is sent aside in the middle of it: ${how}`, async () => {
    await page({ bit: ['w0:top', 400], duck: ['w1:top', 1000] }, { alive, host: { idle: () => 0 } });
    still('duck');
    const { r, t, b } = me('bit').bbox;
    desk.mouse.to({ x: r + 30, y: (t + b) / 2 });
    await begins('bit', () => hooks.weather.midst(me('bit')));
    desk.world.place('duck', 'w0:top', me('bit').x);
    assert.ok(await wanted(['bit'], () => hooks.weather.midst(me('bit'))) > 60);
  });
}
