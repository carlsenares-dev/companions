// An animation with things in it (engine/scenes.js) that is ended in the middle, in every way there is and at any moment: nothing of it stays behind, and
// the companion comes down once from where its feet were seen, never up, and stands.
//   node --test tools/scenes-over.test.mjs        MOMENTS=all: every way at every 16 ms of each file (half a minute)
import { as, design, fileOf, idOf, nameOf, onWindow, OWN, plainScene } from './lib/live-scenes.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { interrupted, WAYS } from './lib/interrupted-scenes.mjs';
import { drawnScene, turningFigures } from './lib/drawn-scenes.mjs';
import { fullScene } from './lib/made-up-scenes.mjs';
import { FLIP } from './lib/plain-scenes.mjs';
import * as weather from './lib/stand-in-weather.mjs';
import { randomFrom } from '../preview/gallery/random.js';
import { ability } from '../engine/abilities.js';
import { goHome } from '../engine/acts.js';
import { roundOf } from '../engine/scene-times.js';

const FILES = { bench: fileOf('bench'), tower: fileOf('tower'), ball: fileOf('ball'), 'ball-plain': fileOf('ball-plain'),
  'up-on-a-block': fileOf('up-on-a-block'), spear: fileOf('spear'), flip: FLIP, drawn: drawnScene(design('ares')) };
const selfIn = ({ rows }) => rows.find(({ is }) => is === 'self');
// (The weather that can hit it is a stand-in.)
const onSnow = (job, more = {}) => {
  let host = null;
  weather.plan.createWeather = given => { host = given; };
  return onWindow(async live => {
    live.runtime.setOptions({ weather: { kind: 'snow' } });
    await live.step(60);
    await job(Object.assign(live, { host, at: 500, sizes: [more.size ?? 3, 5] }));
  }, { weather: async () => weather, options: { weather: { kind: 'snow' } }, ...more }).finally(() => { delete weather.plan.createWeather; });
};

for (const [file, its] of Object.entries(FILES)) test(`${file}: whatever ends it, and whenever, it comes down once and stands, and nothing stays behind`, () => onSnow(async live => {
  const scene = as(its, 1), all = roundOf(scene) * scene.times, every = process.env.MOMENTS === 'all' ? 16 : 80, wrong = [];
  let n = 0;
  for (const [i, name] of Object.keys(WAYS).entries()) for (let ms = 16 * (1 + i % (every / 16)); ms < all - 34; ms += every) {
    n++;
    for (const what of await interrupted(live, scene, name, ms)) wrong.push(`${name}, ${ms} ms: ${what}`);
    if (WAYS[name].late) break;
  }
  assert.deepEqual(wrong.slice(0, 10), [], `${wrong.length} of ${n}`);
}, { id: file === 'up-on-a-block' ? 'gingerbread' : 'ares' }));

test('a full scene and a hundred turning companions leave nothing behind', () => onSnow(async live => {
  const ways = Object.keys(WAYS), full = fullScene().scene;
  for (const way of ways) assert.deepEqual(await interrupted(live, full, way, 10176), [], way);
  let i = 0;
  for (const { seed, scene } of turningFigures(design('ares'), 100)) {
    const way = ways[i++ % ways.length], ms = 16 + Math.floor(randomFrom(seed + 1)() * (roundOf(scene) - 50) / 16) * 16;
    assert.deepEqual(await interrupted(live, scene, way, ms), [], `${seed}, ${way} at ${ms} ms`);
  }
}, { size: 2 }));

test('made up by chance: the same for all of them', () => onSnow(async live => {
  const wrong = [], ways = Object.keys(WAYS);
  let n = 0;
  for (let seed = 1; n < 100; seed++) {
    const scene = { ...plainScene(seed), id: idOf(1) }, chance = randomFrom(seed), xs = [0, ...selfIn(scene).steps.map(({ at = [0] }) => at[0])];
    if ((Math.max(...xs) - Math.min(...xs)) * 2 > 900 || roundOf(scene) * scene.times < 100) continue;   // (its feet have no way on that window)
    n++;
    live.at = 110 - Math.min(...xs) * 2 + chance() * (900 - (Math.max(...xs) - Math.min(...xs)) * 2);
    for (let i = 0; i < 3; i++) {
      const name = ways[Math.floor(chance() * ways.length)], ms = 16 + Math.floor(chance() * Math.min(4000, roundOf(scene) * scene.times - 60) / 16) * 16;
      for (const what of await interrupted(live, scene, name, ms)) wrong.push(`${seed}, ${name}, ${ms} ms: ${what}`);
    }
  }
  assert.deepEqual(wrong.slice(0, 10), [], `${wrong.length}`);
}, { size: 2 }));

// ---------- ways of its own ----------
// One in which it stands `up` squares high the whole time, or sits there.
const high = (up, sit) => ({ ...as(FILES.bench, 1), rows: FILES.bench.rows.map(row => (row.is === 'self' ? { ...row, steps: [{ ms: 2000, at: [0, up], ...(sit && { sit }) }] } : row)) });
async function amid(live, scene = as(FILES.tower, 1), ms = 900) {
  live.runtime.setOwn(live.me.design.id, { scenes: [scene] });
  assert.ok(await live.begins(scene), 'it begins');
  while (live.t() < ms) await live.step(1, 16);
  assert.ok(live.me.around, 'it plays');
}
const lands = async live => { assert.ok(await live.until(() => live.me.anchor && !live.me.moving), 'it comes down'); assert.equal(live.me.anchor.rest, 'stand'); };

test('from a pixel up it only stands down, and from two it falls', async () => {
  for (const [size, up, falls] of [[2, 0, 0], [2, 0.5, 0], [2, 1, 1], [3, 1, 1]]) await onWindow(async live => {
    const { me } = live, y = me.y;
    await amid(live, high(up), 400);
    live.runtime.setOwn('ares', { scenes: [] });
    let fell = 0;
    for (let i = 0; i < 40; i++) { await live.step(1, 16); fell ||= +!!me.fall; }
    assert.deepEqual([fell, me.anchor?.rest, me.y, me.jump], [falls, 'stand', y, 0], `${size * up} pixels up`);
  }, { size });
});

test('it sits on a bench, and the bench goes: its body stays where it is, its feet show under it, and it comes down', () => onWindow(async live => {
  const { me } = live, ground = me.y, body = 9 * me.s;
  await amid(live, high(9, true), 400);
  const legs = me.shapes.normal.leg * me.s;
  live.runtime.setOwn('ares', { scenes: [] });
  await live.step(1, 16);
  assert.ok(!me.pose.sit && !me.around && Math.abs(me.y - (ground - body + legs)) < 1.5, `its feet are at ${me.y}, not ${ground - body + legs}`);
  await lands(live);
  assert.equal(me.y, ground);
}));

test('taken off the screen it is gone at once, with everything around it, and falls nowhere', () => onWindow(async live => {
  const { me, runtime } = live, { y } = me;
  await amid(live);
  runtime.setOnScreen('ares', false);
  assert.ok(!me.around && !me.inLeap);
  await live.step(3);
  assert.deepEqual(live.things.filter(one => one !== 'self'), []);
  assert.ok(!me.fall && Math.abs(me.y - y) < 40 * me.s);
}));

test('sent home it comes down once, stands, and sets off then', () => onWindow(async live => {
  const { me, runtime } = live, ground = me.y;
  await amid(live, high(9), 400);
  let y = me.y, falls = 0;
  runtime.commands.run(me, g => goHome(g));
  await live.step(1, 16);
  // (It sets off in the picture after the one in which it is down.)
  for (; me.fall; falls++) { y = me.y; await live.step(1, 16); }
  assert.ok(falls > 3 && y > ground - 12 && Math.abs(me.y - ground) < 12, `${falls} pictures, to ${y}, then ${me.y}, not ${ground}`);
  assert.ok(await live.until(() => me.atHome) && !me.inLeap && !me.steady);
}, { home: { x: 1000, doorX: 1100, scale: 4 } }));

test('picked up it is in the hand, and dropped it falls as any other', () => onWindow(async live => {
  const { me, runtime } = live;
  await amid(live);
  assert.ok(runtime.commands.hold('ares', { x: me.x, y: me.y - 60, pointerId: 1 }));
  assert.ok(!me.around && me.held);
  await live.step(4);
  assert.deepEqual([me.fall ?? null, live.things.filter(one => one !== 'self').length], [null, 0]);
  runtime.commands.drop('ares', { x: me.x, y: me.y - 60 });
  assert.ok(await live.until(() => me.anchor && !me.moving) && !me.inLeap?.out, 'it comes down');   // (and may sit down, as any other)
}));

test('something with a friend takes it out of there: it comes down first', () => onWindow(async live => {
  const { me, runtime } = live, ground = me.y, other = live.all.bit;
  await amid(live, high(9), 400);
  let began = null;
  runtime.commands.runPair(me, other, async () => { began = [me.around, me.anchor?.rest, me.y, me.jump]; });
  await live.until(() => began, 200);
  assert.deepEqual(began, [null, 'stand', ground, 0]);
  await lands(live);
}, { designs: ['bit'] }));

test('a mode in which there is no such thing ends it: it goes down from where its feet were, never up, and stands', () => onWindow(async live => {
  const { me, runtime } = live, ground = me.y;
  runtime.setOwn('ares', { scenes: [high(9)] });
  await live.step(2);
  // (Of its own accord, not asked for: only that is ended.)
  assert.ok(await live.until(() => me.around, 40000), 'it plays it by itself');
  await live.step(20, 16);
  assert.ok(me.around);
  let y = me.y - me.jump;
  runtime.commands.setMode('ambient');
  for (let i = 0; i < 150; i++) { await live.step(1, 16); assert.ok(me.y - me.jump >= y - 0.01, `${me.y - me.jump} after ${y}`); y = me.y - me.jump; }
  assert.deepEqual([me.around, me.anchor?.rest, me.y, me.jump, me.inLeap, me.steady], [null, 'stand', ground, 0, null, false]);
}, { options: { mode: 'lively', alive: true } }));

test('its design is another one: that one comes down from where the other was', () => onWindow(async live => {
  const { me, runtime } = live, { y } = me;
  await amid(live, high(9), 400);
  await runtime.replaceDesign('ares', { ...design('ares'), name: 'Other' });
  const now = runtime.inspect.cast.find(one => one.id === me.id);
  assert.ok(now && now !== me && !me.around && !now.around);
  assert.ok(now.y < y - 5 * me.s, `from ${now.y}`);
  assert.ok(await live.until(() => now.anchor && !now.moving) && now.anchor.rest === 'stand' && now.y === y);
}));

test('the surface it is on gets another scale: it is over before the next picture', () => onWindow(async live => {
  const { me, screen } = live;
  await amid(live, high(9), 400);
  screen.surfaces = screen.surfaces.map(one => ({ ...one, scale: 0.5 }));
  await live.step(1, 16);
  assert.ok(!me.around && live.things.every(one => one === 'self'));
  await lands(live);
}));

test('one for whom there is another size while everything is paused is drawn at one scale', () => onWindow(async live => {
  const { me, runtime } = live;
  await amid(live);
  runtime.stop();
  runtime.setOptions({ size: 5 });
  runtime.commands.redraw();
  assert.ok(!me.around && live.things.every(one => one === 'self'), 'what is drawn again is the companion alone');
  runtime.start();
  await lands(live);
  assert.equal(me.s, 5);
}));

test('a window that covers it, but not the bench: that fades and goes in time', () => onWindow(async live => {
  const { me } = live, scene = as(FILES.bench, 1);
  await amid(live, scene, 400);
  live.show(OWN, { id: 'over', z: 5, l: me.x - 12 * me.s, t: me.y - 40 * me.s, r: me.x + 12 * me.s, b: me.y + 5 });
  const end = roundOf(scene) * scene.times;
  while (me.around) { const { things } = live, t = live.t(); if (t > end - 100) assert.ok(things.some(({ alpha }) => alpha < 1), `${t}`); await live.step(1, 16); assert.ok(live.t() < end + 100); }
  await live.step(1, 16);
  assert.ok(live.things.every(one => one === 'self'));
}));
