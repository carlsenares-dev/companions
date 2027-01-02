// What a page's script is told of a snowman (web/directed.js, with the real scene and runtime) when no frame comes any more, or when the companions are stopped and others started: every promise is answered, and nothing of it
// is left. The page round it is a pretend one, a box for each element. (The scene itself: weather-scene.test.mjs. In a browser, with the files loaded one by one: web/check.mjs.)
//   node --test tools/weather-scene-page.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { live } from './lib/live.mjs';
import { props } from '../engine/stage.js';
import { standing } from '../engine/weather/scene.js';
import { createBuilds } from '../web/builds.js';

// An element is where its box is, for as long as that is there.
globalThis.Element = class { constructor(box) { this.box = box; } get nodeType() { return 1; } get isConnected() { return !!this.box(); } getBoundingClientRect() { return this.box() ?? { left: 0, top: 0, width: 0, height: 0 }; } };
const { goTo, snowman } = await import('../web/directed.js');

const X = 800, Y = 600, SECOND = 1000, PAIR = ['frog', 'fox'];
let world = null, start = 1e6, page = null;
async function closes() {
  const wrong = world?.errors ?? [];
  await world?.close(); world = null;
  assert.deepEqual(wrong.map(String), []);
}
afterEach(closes);

// The two on the top of a box, and what web/embed.js gives its page's part of a snowman. `page.listens`: how many are told of something just now.
async function opens() {
  await closes();
  world = await live(PAIR, { seed: 'page', start: start += 1e6, surfaces: [{ id: 'bar', ownerId: 'bar', kind: 'edge', x1: 200, x2: 1400, y: Y, room: 600 }] });
  const { runtime } = world, edge = () => world?.screen.surfaces[0], told = new Set(), listens = new Set();
  const counted = off => { listens.add(off); return () => { listens.delete(off); off(); }; };
  let motion = 'moving';
  page = {
    builds: createBuilds(),
    runtime: { ...runtime, on: (name, fn) => counted(runtime.on(name, fn)) }, regions: [], listens,
    on: (name, fn) => { told.add(fn); return counted(() => told.delete(fn)); },
    world: { startIds: () => ['bar'], idsAround: () => ['bar'] },
    dom: { getBoundingClientRect: el => el.getBoundingClientRect() },
    get motion() { return motion; },
    chooses(next) { motion = next; if (next === 'hidden') { this.builds.stop(); runtime.pause(); } else runtime.resume(); for (const fn of [...told]) fn({ type: 'options' }); },
    el: new Element(() => { const e = edge(); return e && { left: e.x1, top: e.y, width: e.x2 - e.x1, height: 10 }; }),
  };
  await world.until(() => PAIR.every(id => world.me(id).idle));
  PAIR.forEach((id, i) => world.place(id, 'bar', X + (i ? 160 : -160)));
  await world.play(50);
}
// What the promise says, once it does.
const answers = promise => { const its = { answer: undefined }; promise.then(is => { its.answer = is; }, e => { its.answer = e.message; }); return its; };
const asks = (more = {}, on = page) => answers(goTo(on, 'frog', 'snowman', { with: 'fox', place: { on: on.el, x: X - 200 }, size: 'tiny', ...more }));
const away = (on = page) => answers(snowman(on));
// What is waited for and needs no frame has come by then.
const soon = async () => { for (let i = 0; i < 5; i++) await setImmediate(); };
const answered = its => world.until(() => its.answer !== undefined, 60 * SECOND);
const man = () => standing()?.now().men[0] ?? null;
const nothing = () => !standing() && ![...props].some(one => one.layer === -0.5);

test('removal cancels a build loading its scene, and a second removal cancels the one waiting for it to sink', async () => {
  await opens();
  const first = asks(), stop = away();
  await soon();
  assert.deepEqual([first.answer, stop.answer, nothing(), page.listens.size], [false, true, true, 0]);
  await answered(asks());
  const gone = away(), next = asks();
  await world.play(300);
  assert.ok(standing().leaving && next.answer === undefined);
  page.runtime.pause();
  const again = away();
  await soon();
  assert.deepEqual([next.answer, gone.answer, again.answer], [false, undefined, undefined]);
  page.runtime.resume();
  await world.until(() => gone.answer && again.answer, 3 * SECOND);
  await soon();
  assert.ok(nothing());
  assert.equal(page.listens.size, 0);
  const last = asks();
  await answered(last);
  assert.equal(last.answer, true);
});

test('Hidden during loading cancels the build even if the page shows again before the file arrives', async () => {
  await opens();
  const first = asks();
  page.chooses('hidden');
  page.chooses('moving');
  await soon();
  assert.deepEqual([first.answer, nothing(), page.listens.size], [false, true, 0]);
});

test('reading an argument can remove the pending build or throw without keeping the next build out', async () => {
  await opens();
  const first = asks({ place: { on: page.el, get x() { away(); return X - 200; } } });
  const second = asks({ heap: { get top() { throw new Error('No color'); } } });
  await soon();
  assert.deepEqual([first.answer, second.answer, nothing(), page.listens.size], [false, 'No color', true, 0]);
  const last = asks();
  await answered(last);
  assert.equal(last.answer, true);
});

test('in Hidden what isn\'t done is answered and gone at once, and one that stands can be taken away', async () => {
  for (const [when, had] of [[() => true], [() => standing()], [() => man()?.site?.rolling.length], [() => man()?.n === 1], [() => man() && !man().site, true]]) {
    await opens();
    const its = asks();
    await world.until(when, 60 * SECOND);
    if (had) await answered(its);
    page.chooses('hidden');
    await soon();
    assert.equal(its.answer, !!had, `${when}`);
    assert.equal(nothing(), !had, `${when}`);
    // Neither that nor the next one waits until they are shown again.
    const gone = away(), next = asks();
    await soon();
    assert.deepEqual([gone.answer, next.answer, nothing()], [true, false, true], `${when}`);
    page.chooses('moving');
    const last = asks();
    await answered(last);
    assert.equal(last.answer, true);
  }
});

test('Still in the middle of it: what isn\'t done is answered and gone at once, and both stand where they are', async () => {
  for (const when of [() => standing(), () => man()?.site?.rolling.length, () => man()?.n === 1]) {
    await opens();
    const its = asks(), who = PAIR.map(world.me), where = () => who.map(me => me.x);
    await world.until(when, 60 * SECOND);
    await world.play(100);
    page.chooses('still');
    await soon();
    assert.deepEqual([its.answer, nothing()], [false, true], `${when}`);
    await world.until(() => who.every(me => me.idle && !me.moving && me.anchor), 3 * SECOND);
    const were = where();
    await world.play(2 * SECOND);
    assert.deepEqual(where(), were, `${when}`);
    assert.ok(nothing());
  }
});

test('in Still one that stands stays, and one that is there at once is left alone, whatever else changes', async () => {
  await opens();
  await answered(asks());
  page.chooses('still');
  await world.play(100);
  assert.ok(man() && !man().site);
  const gone = away();
  await soon();
  assert.ok(gone.answer && nothing());
  await world.play(SECOND);
  PAIR.forEach((id, i) => world.place(id, 'bar', X + (i ? 160 : -160)));
  await world.play(50);
  const its = asks();
  await soon();
  assert.ok(standing() && its.answer === undefined, 'no frame has come yet');
  page.chooses('still');
  await world.play(100);
  assert.ok(its.answer === true && man());
});

test('one that sinks when Hidden comes is gone at once, for whoever waits for that', async () => {
  await opens();
  await answered(asks());
  const gone = away(), next = asks();
  await world.play(300);
  assert.ok(standing().leaving && gone.answer === undefined && next.answer === undefined);
  page.chooses('hidden');
  await soon();
  assert.deepEqual([gone.answer, next.answer, nothing()], [true, false, true]);
});

test('paused, all of it waits, and goes on where it was once they go on', async () => {
  await opens();
  const its = asks();
  await world.until(() => man()?.n === 1, 60 * SECOND);
  page.runtime.pause();
  await world.play(5 * SECOND);
  assert.ok(its.answer === undefined && man().n === 1);
  page.runtime.resume();
  await answered(its);
  assert.equal(its.answer, true);
  page.runtime.pause();
  const gone = away();
  await world.play(5 * SECOND);
  assert.ok(gone.answer === undefined && standing());
  page.runtime.resume();
  await world.until(() => gone.answer, 3 * SECOND);
  assert.ok(nothing());
});

test('stopped and started again while the last one sinks: what was asked before is false, and touches nothing of the new page', async () => {
  await opens();
  await answered(asks());
  const gone = away(), its = asks(), was = page;
  await world.play(300);
  await opens();
  const [frog] = PAIR.map(world.me), { gen } = frog;
  await world.play(300);
  assert.deepEqual([gone.answer, its.answer, nothing()], [true, false, true]);
  assert.ok(frog.gen === gen && was !== page);
  // One after the other, as if nothing had been.
  for (let i = 0; i < 2; i++) {
    const next = asks();
    await answered(next);
    assert.ok(next.answer === true && man() && !man().site);
    const its = away();
    await world.until(() => its.answer, 3 * SECOND);
  }
});

test('nobody is told of anything any more for one that has gone, or that never began', async () => {
  await opens();
  const { size } = page.listens;
  for (let i = 0; i < 3; i++) {
    await answered(asks());
    const gone = away();
    await world.until(() => gone.answer, 3 * SECOND);
    await soon();
    assert.equal(page.listens.size, size);
  }
  const none = asks({ with: 'frog' });
  await soon();
  assert.deepEqual([none.answer, page.listens.size], [false, size]);
});

test('a size or a time that can\'t be meant is the page\'s mistake, as a wrong place is', async () => {
  await opens();
  const missing = asks({ place: { x: 600 }, foot: { on: page.el, x: 600 } });
  await soon();
  assert.match(missing.answer, /^place\.on /);
  for (const after of [NaN, Infinity, -1, '5', {}]) { const its = asks({ after }); await soon(); assert.match(String(its.answer), /^after is /, String(after)); }
  for (const size of ['huge', 3, '']) { const its = asks({ size }); await soon(); assert.match(String(its.answer), /^size is /, String(size)); }
  assert.ok(nothing());
  for (const how of [{ after: 0 }, { after: null, size: null }, { after: undefined, size: undefined }]) {
    const its = asks(how);
    await answered(its);
    assert.equal(its.answer, true);
    const gone = away();
    await world.until(() => gone.answer, 3 * SECOND);
  }
});
