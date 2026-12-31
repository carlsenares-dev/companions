// An animation with things in it while it plays (engine/scenes.js), in the real runtime: where the companion and every thing are at any moment, what is
// in front of what, how the things come and go, when the next picture is due, and that it is over when it should be.
//   node --test tools/scenes-playing.test.mjs
import { as, fileOf, idOf, nameOf, onWindow, placesOf, plainScene } from './lib/live-scenes.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { clockNow } from '../engine/clock.js';
import { sceneParts } from '../engine/scene-file.js';
import { placeAt, roundOf, stepAt, untilNext } from '../engine/scene-times.js';
import { createMotion } from '../desktop/app/pacing.js';

const BENCH = fileOf('bench'), TOWER = fileOf('tower'), BALL = fileOf('ball-plain'), FILES = { bench: BENCH, tower: TOWER, ball: BALL };
const selfIn = ({ rows }) => rows.find(({ is }) => is === 'self');
const near = (a, b, says) => assert.ok(Math.abs(a - b) < 1e-6, `${says}: ${a}, not ${b}`);

test('the files are ones that can be played', () => {
  for (const [name, scene] of Object.entries(FILES)) assert.ok(sceneParts({ format: 'companion-scene', version: 1, for: 'ares', scene }), name);
});

test('when a row shows something else: at once while it glides, else at its next border, and never again after its last', () => {
  const row = { steps: [{ ms: 100 }, { ms: 200, glide: 'even' }, { ms: 80, at: [4, 0] }] }, one = { steps: [{ ms: 90, glide: 'soft' }] };
  assert.deepEqual([0, 40, 100, 299, 300, 379, 380, 5000].map(ms => untilNext(row, ms)), [100, 60, 0, 0, 80, 1, Infinity, Infinity]);
  assert.deepEqual([untilNext(one, 0), untilNext(one, 90)], [90, Infinity], 'a glide to itself stands still');
});

// Follows one from its beginning to its end; each(ms of the round, what is there) for every frame that shows it.
async function follow(live, scene, { ms = 33, each }) {
  const { me } = live, round = roundOf(scene), all = round * scene.times;
  assert.ok(await live.begins(scene, 1500), 'it begins');
  // (Where it begins: it may have gone to a better place for it first.)
  const x = me.x - placeAt(selfIn(scene), 0).at[0] * me.s, ground = me.y;
  let frames = 0;
  for (; me.around && frames < 5000; frames++) {
    await live.step(1, ms);
    if (!live.things.some(one => one !== 'self') && !me.around) break;
    const t = live.t();
    if (t < all && me.around) each(t, t % round, { x, ground });
  }
  assert.equal(me.around, null, 'it is over');
  return { frames, x, ground, all };
}

for (const [name, scene] of Object.entries(FILES)) test(`${name}: everything lies where it belongs in every frame, at every size and on every screen`, async () => {
  for (const [size, dpr, own] of [[2, 1], [3, 2], [2.5, 2], [5, 1], [8, 2], [4, 1, 1]]) {
    await onWindow(async live => {
      const { me } = live, seen = new Set();
      const { frames, x, all } = await follow(live, scene, { ms: 37, each(t, ms, from) {
        const at = placeAt(selfIn(scene), ms), alpha = Math.min(1, t / Math.min(150, all0(scene) / 4), (all0(scene) - t) / Math.min(150, all0(scene) / 4));
        const want = placesOf(scene, ms, { ...from, s: me.s, dpr }), got = live.things.map(one => (one === 'self' ? one : { x: one.x, y: one.y, w: one.w, h: one.h }));
        assert.deepEqual(got, alpha > 0 ? want : ['self'], `${size} on ${dpr}, ${t} ms`);
        for (const one of live.things) if (one !== 'self') near(one.alpha, alpha, `how much of it shows at ${t} ms`);
        assert.deepEqual([me.view, me.pose.sit, me.moving, me.steady, me.rot, me.anchor?.rest], ['front', false, false, true, 0, 'stand']);
        seen.add(stepAt(selfIn(scene), ms) + (at.at[1] > 0 ? ' up' : ''));
      } });
      assert.ok(frames * 37 >= all && frames * 37 < all + 200, `${frames} frames for ${all} ms`);
      assert.ok(seen.size >= selfIn(scene).steps.length - 1);
      near(me.x, x + placeAt(selfIn(scene), roundOf(scene)).at[0] * me.s, 'where it is afterwards');
    }, { size, dpr, scenes: [scene], x: 503, ...(own && { windows: [{ id: 'own', z: 1, l: 100, t: 400, r: 1100, b: 700, s: own }] }) });
  }
});
const all0 = scene => roundOf(scene) * scene.times;

test('the companion shows each step as it says, and is itself again after every picture', () => onWindow(async live => {
  const { me } = live, seen = [];
  await follow(live, BENCH, { each(t, ms) {
    const { side, left, sit } = selfIn(BENCH).steps[stepAt(selfIn(BENCH), ms)], { pose: drawn } = { pose: me.rig };
    seen.push([!!side, !!left, !!sit].join());
    assert.ok(drawn && me.bbox);
  } });
  assert.deepEqual([...new Set(seen)], ['true,false,false', 'false,false,false', 'false,false,true']);
}, { scenes: [BENCH] }));

test('made up by chance: all of them lie where they belong, too', async () => {
  let played = 0;
  for (let seed = 0; seed < 25; seed++) {
    const scene = as(plainScene(seed), 1), its = selfIn(scene).steps.map(({ at = [0] }) => at[0] * 2);
    if (Math.max(...its) > 550 || Math.min(...its) < -390) continue;
    await onWindow(async live => {
      const { me } = live;
      await follow(live, scene, { ms: 41, each(t, ms, from) {
        const fade = Math.min(150, all0(scene) / 4), alpha = Math.min(t, all0(scene) - t) / fade, got = live.things.map(one => (one === 'self' ? one : { x: one.x, y: one.y, w: one.w, h: one.h }));
        // (Dust from where it landed on its way there is drawn over everything.)
        while (got.at(-1) === 'self' && got.indexOf('self') < got.length - 1) got.pop();
        assert.deepEqual(got, alpha > 0 ? placesOf(scene, ms, { ...from, s: me.s, dpr: 1 }) : ['self'], `${seed} at ${t} ms`);
      } });
      played++;
    }, { size: 2, scenes: [scene], windows: [{ id: 'own', z: 1, l: 0, t: 500, r: 1200, b: 700 }] });
  }
  assert.ok(played >= 15, `${played} of them`);
});

test('the window it stands on is moved: all of it goes along', () => onWindow(async live => {
  const { me } = live, x = me.x, ground = me.y;
  await live.begins(BALL);
  await live.step(20);
  live.show({ id: 'own', z: 1, l: 163, t: 377, r: 1163, b: 677 });
  await live.step(1);
  assert.deepEqual(live.things.map(one => (one === 'self' ? one : { x: one.x, y: one.y, w: one.w, h: one.h })), placesOf(BALL, live.t(), { x: x + 63, ground: ground - 23, s: me.s, dpr: 1 }));
  assert.ok(me.around);
}, { scenes: [BALL] }));

test('how long nothing changes is said, and the frames come by that, also when windows cover the companion', () => {
  // A last step of five seconds, in which the bench stays: it goes in the end all the same.
  const scene = as(BENCH, 1, { times: 1 });
  selfIn(scene).steps.at(-1).ms = 5000;
  return onWindow(async live => {
    const { me } = live, level = createMotion({ inspect: { cast: [me], props: [] }, hidden: () => hides, now: clockNow, clock: clockNow, drawnAt: clockNow });
    let hides = false;
    assert.ok(await live.begins(scene));
    for (const covers of [false, true]) {
      hides = covers;
      const all = all0(scene), start = clockNow() - live.t() - 33;
      while (live.t() < (covers ? 2600 : 1500)) { await live.step(); me.nextBlink = Infinity; level(); }   // (a blink wants a frame of its own)
      near(me.nextPicture, start + all - 150, 'when it begins to fade');
      assert.ok(Math.abs(level.due() - me.nextPicture) < 5, `it is woken for that${covers ? ', covered too' : ''}`);
    }
    while (live.t() < all0(scene) - 100) await live.step();
    level();
    assert.ok(level.due() <= clockNow() + 1 && live.things.some(({ alpha }) => alpha < 1), 'and shows every picture of it');
  }, { scenes: [scene] });
});

test('its own switch, name, skin and hat change nothing about one that plays', () => onWindow(async live => {
  const { me, runtime } = live;
  await live.begins(TOWER);
  await live.step(8);
  const { around } = me;
  runtime.setOwn('ares', { scenes: [as(TOWER, 1, { name: 'Other' })] });
  runtime.setCompanion('ares', { does: { [nameOf('ares', { id: idOf(1) })]: false } });
  runtime.setCompanion('ares', { skin: 'zeus' in me.design.skins ? 'zeus' : Object.keys(me.design.skins)[0], outfit: { head: 'tophat' } });
  await live.step(5);
  assert.equal(me.around, around);
}, { scenes: [as(TOWER, 1)] }));
