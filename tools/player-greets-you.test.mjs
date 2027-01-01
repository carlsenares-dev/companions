// A player skin crouches at the person (toYou in engine/abilities/playerbows.js, engine/greeter.js): on a click, when their pointer comes to it, and to ask for
// peace after their second snowball. In the real runtime.
//   node --test tools/player-greets-you.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { designs, live, WINDOW } from './lib/live.mjs';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { testDesign } from './skin/test-design.mjs';
import { resetPointer } from '../engine/pointer.js';
import { doing } from '../engine/records.js';
import { wait } from '../engine/core.js';
import { props } from '../engine/stage.js';
import playerbows from '../engine/abilities/playerbows.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const SKIN = 'skin-gardener', SECOND = 1000;
designs[SKIN] = testDesign('gardener');
let open = null, start = 1e6;
afterEach(async () => { const it = open; open = null; resetPointer(); await it?.close(); assert.deepEqual((it?.errors ?? []).map(String), []); });

// What it does from now on, frame by frame: how often it goes down, how high it jumps, and how often it was a pointer that it greeted. (It also says hello by itself.)
function watch(me) {
  const seen = { crouches: 0, longest: 0, jumped: 0, visits: 0, down: false, frame(now) {
    const visit = doing(me)?.id === 'greet';
    if (visit && !seen.visit) seen.visits++;
    seen.visit = visit;
    const down = me.shape.bh < me.shapes.normal.bh && me.shape.leg < me.shapes.normal.leg;
    if (down && !seen.down) { seen.crouches++; seen.since = now; }
    if (down) seen.longest = Math.max(seen.longest, now - seen.since);
    seen.down = down; seen.jumped = Math.max(seen.jumped, me.jump);
  } };
  return seen;
}
async function screen({ alive = true, id = SKIN, ...more } = {}) {
  const w = open = await live([id], { start: start += 1e6, alive: false, seed: 'b', ...more, options: { activity: 'background', gatherings: 'never', ...more.options } }), me = w.me(id);
  await w.until(() => me.idle);
  w.place(id, WINDOW.id, 800);
  await w.frame();
  if (alive) { w.runtime.setOptions({ alive: true }); await w.frame(); }
  const seen = watch(me);
  return { w, me, seen,
    async play(ms) { for (const end = w.now + ms; w.now < end;) { await w.frame(); seen.frame(w.now); } },
    // The pointer, where: on it, beside it, or past its other side.
    move: (dx, dy = 20) => w.send({ type: 'move', pointerId: 1, pointerType: 'mouse', x: me.bbox.r + dx, y: me.bbox.t + dy }),
    click() { const { l, r, t, b } = me.bbox, at = { pointerId: 1, x: (l + r) / 2, y: (t + b) / 2 }; assert.ok(w.send({ type: 'down', ...at })); w.send({ type: 'up', ...at }); } };
}

test('clicked, it crouches twice instead of hopping, and does so for every click', async () => {
  const s = await screen({ alive: false });
  for (let k = 1; k <= 3; k++) {
    s.click();
    await s.play(1.5 * SECOND);
    assert.deepEqual([s.seen.crouches, s.seen.jumped], [2 * k, 0]);
    assert.ok(!s.me.busy);
    assert.deepEqual(leftOn(s.me), []);
  }
  // Again and again without waiting: it begins anew each time.
  for (let k = 0; k < 6; k++) { s.click(); await s.play(120); }
  await s.play(1.5 * SECOND);
  assert.equal(s.seen.jumped, 0);
  assert.deepEqual(leftOn(s.me), []);
});

test('with its greeting switched off, and for everybody else, a click is a hop', async () => {
  const s = await screen({ alive: false });
  s.w.runtime.setCompanion(SKIN, { does: { playerbows: false } });
  s.click();
  await s.play(1.5 * SECOND);
  assert.deepEqual([s.seen.crouches, s.seen.jumped > 0], [0, true]);
});

for (const [where, dx] of [['on it', -20], ['beside it', 50]]) test(`a pointer that comes ${where} and stays is greeted once`, async () => {
  const s = await screen();
  s.move(500);
  await s.play(3 * SECOND);
  assert.deepEqual([s.seen.visits, s.seen.crouches], [0, 0]);
  s.move(dx);
  await s.play(5 * SECOND);
  assert.equal(s.seen.visits, 1);
  assert.ok(s.seen.crouches >= 1 && s.seen.crouches <= 8, `${s.seen.crouches} times`);
  // It lies there from then on.
  await s.play(40 * SECOND);
  assert.equal(s.seen.visits, 1, 'once a visit');
  // Gone for a while, and back.
  s.move(600);
  await s.play(12 * SECOND);
  s.move(dx);
  await s.play(5 * SECOND);
  assert.equal(s.seen.visits, 2, 'the next visit');
});

test('passing by quickly, being busy or lying there for long is no visit', async () => {
  const s = await screen();
  for (let round = 0; round < 6; round++) {
    for (let dx = 500; dx > -600; dx -= 60) { s.move(dx); await s.play(16); }
    await s.play(1.5 * SECOND);
  }
  assert.equal(s.seen.visits, 0, 'passing by');
  s.move(40);
  for (let k = 0; k < 20; k++) { s.w.send({ type: 'key' }); await s.play(400); }
  assert.equal(s.seen.visits, 0, 'typing');
  await s.play(20 * SECOND);
  assert.equal(s.seen.visits, 0, 'left lying there');
});

test('in Ambient it bends its knees once, slowly', async () => {
  const s = await screen({ options: { mode: 'ambient' } });
  s.move(500);
  await s.play(3 * SECOND);
  s.move(50);
  await s.play(5 * SECOND);
  assert.deepEqual([s.seen.visits, s.seen.crouches], [1, 1]);
  assert.ok(s.seen.longest > 250, `${s.seen.longest} ms down`);
  // And not again within a minute, however often the pointer comes by; after that it does.
  const from = s.w.now, visit = async () => { s.move(600); await s.play(4 * SECOND); s.move(50); await s.play(4 * SECOND); };
  while (s.w.now - from < 44 * SECOND) await visit();
  assert.equal(s.seen.visits, 1, 'within the minute');
  while (s.seen.visits < 2 && s.w.now - from < 150 * SECOND) await visit();
  assert.equal(s.seen.visits, 2, 'after it');
});

// ---------- with its sword ----------
const swords = () => [...props].filter(o => o.owner?.design.id === SKIN);
test('a hello to the pointer and peace are crouches with its sword, which cuts the air for the one and goes up for the other; a click is none of that', async () => {
  for (const [why, kind] of [['near', 'cut'], ['peace', 'up']]) {
    const s = await screen({ alive: false }), { shapes } = s.me, seen = { both: 0, cut: 0, up: 0 };
    s.w.runtime.commands.run(s.me, g => playerbows.toYou.greets(g, why, true));
    for (let k = 0; k < 20 || s.me.busy || !s.me.idle; k++) {
      assert.ok(k < 600, `${why}: it never ends`);
      await s.play(16);
      const [sword] = swords(), { armR, armsFront } = s.me.pose;
      if (!sword) continue;
      // (A cut goes from far out to across it, a raise never that far out.)
      const cuts = armR > 1.5, up = !!armsFront && armR < -0.5;
      if (cuts) seen.cut++;
      if (up) seen.up++;
      // (It carries it at 0.6 to 0.9.)
      if ((armR > 1 || armR < 0.5) && s.me.shape.leg < shapes.normal.leg) seen.both++;
    }
    assert.ok(seen.both > 4 && (kind === 'cut' ? seen.cut > 2 : seen.up > 2 && !seen.cut), `${why}: ${JSON.stringify(seen)}`);
    assert.ok(s.seen.crouches >= 4, `${s.seen.crouches} times`);
    assert.deepEqual([swords().length, leftOn(s.me)], [0, []], why);
    await open.close(); open = null;
  }
  const s = await screen({ alive: false });
  s.click();
  for (let k = 0; k < 90; k++) { await s.play(16); assert.equal(swords().length, 0); }
});

test('cut short at any moment it leaves neither its sword nor a bent knee', async () => {
  for (const why of ['near', 'peace']) for (let at = 60; at < 4000; at += 260) {
    const s = await screen({ alive: false });
    s.w.runtime.commands.run(s.me, g => playerbows.toYou.greets(g, why, true));
    await s.play(at);
    s.w.runtime.commands.run(s.me, async g => { await wait(300, g); });
    await s.play(500);
    assert.deepEqual([swords().length, leftOn(s.me)], [0, []], `${why} after ${at} ms`);
    await open.close(); open = null;
  }
});

test('it has no sword in Ambient, and none without the arm for it, neither for a hello nor for peace', async () => {
  for (const [what, options, arms] of [['in Ambient', { mode: 'ambient' }], ['with only its left arm', {}, { only: 'left' }]]) for (const why of ['near', 'peace']) {
    const s = await screen({ alive: false, options }), { design } = s.me;
    if (arms) s.me.design = { ...design, body: { ...design.body, arms: { ...design.body.arms, ...arms } } };
    s.w.runtime.commands.run(s.me, g => playerbows.toYou.greets(g, why, true));
    for (let k = 0; k < 20 || s.me.busy || !s.me.idle; k++) { assert.ok(k < 600); await s.play(16); assert.equal(swords().length, 0, `${what}, ${why}`); }
    assert.ok(s.seen.crouches > 0, `${what}, ${why}`);
    await open.close(); open = null;
  }
});

test('by itself it has its sword for that often, not always, and never in Ambient', async () => {
  const seen = new Set();
  for (let run = 0; run < 14; run++) for (const mode of run < 10 ? [null] : ['ambient']) {
    const s = await screen({ seed: `sword ${run}`, options: mode ? { mode } : {} });
    s.move(500); await s.play(3 * SECOND); s.move(50);
    let armed = false;
    for (let k = 0; k < 250; k++) { await s.play(16); armed ||= doing(s.me)?.id === 'greet' && swords().length > 0; }
    assert.equal(s.seen.visits, 1);
    if (mode) assert.ok(!armed, 'in Ambient'); else seen.add(armed);
    await open.close(); open = null;
  }
  assert.deepEqual([...seen].sort(), [false, true]);
});

// ---------- the snowball ----------
async function snow(id = SKIN) {
  const desk = await snowballDesk([id], { every: 50, start: start += 1e6, options: { activity: 'background', gatherings: 'never' } });
  open = { close: () => desk.close(), get errors() { return desk.errors; } };
  desk.world.place(id, 'w0:top', 1000);
  const me = desk.me(id), seen = watch(me);
  const hit = async () => {
    await desk.aBall();
    desk.every = 16;
    assert.deepEqual(await desk.grab(), { thing: 'snowball' });
    await desk.throwsAt(id);
    await desk.until(() => !desk.ball(), 8 * SECOND);
    const from = { crouches: seen.crouches };
    await desk.until(() => { seen.frame(desk.world.now); return me.idle || desk.ball(); }, 30 * SECOND);
    return { crouches: seen.crouches - from.crouches, threw: !!desk.ball() };
  };
  return { desk, me, hit };
}
test('the first snowball comes back, after the second it asks for peace, and then it ducks', async () => {
  const { desk, me, hit } = await snow(), { hits, back } = SNOW_WEATHER;
  assert.ok(3 * 8 * SECOND < hits.within && hits.many === 3 && back.again < hits.within);
  assert.deepEqual(await hit(), { crouches: 0, threw: true });
  await desk.until(() => desk.ball()?.state === 'lying');
  assert.deepEqual(await hit(), { crouches: 5, threw: false });
  assert.deepEqual(leftOn(me), []);
  assert.deepEqual(await hit(), { crouches: 0, threw: false }, 'enough of it');
});
test('at Still, or with its greeting switched off, it asks for nothing', async () => {
  for (const settings of [{ activity: 'still' }, { does: { playerbows: false } }]) {
    const { desk, hit } = await snow();
    desk.runtime.setCompanion(SKIN, settings);
    await hit();
    await desk.play(4 * SECOND);
    assert.equal((await hit()).crouches, 0, JSON.stringify(settings));
    await open.close(); open = null;
  }
});
test('anybody else asks for nothing', async () => {
  const { hit } = await snow('clawd');
  await hit();
  assert.equal((await hit()).crouches, 0);
});
