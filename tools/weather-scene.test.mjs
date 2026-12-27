// Two build a snowman where there is no weather (engine/weather/scene.js), in the real runtime on a pretend screen: that it gets built, with a heap of its own; what keeps it from that and what is left then; that it goes along
// with what it stands on; and every way it ends. (That it costs nothing once it stands there: weather-scene-rest.test.mjs. What a page's script asks for: weather-scene-page.test.mjs, web/check.mjs.)
//   node --test tools/weather-scene.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { live } from './lib/live.mjs';
import { env, tick } from '../engine/core.js';
import { duelOn } from '../engine/duel.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { travelTo } from '../engine/travel.js';
import { discoverLedges } from '../engine/world.js';
import { build, standing } from '../engine/weather/scene.js';
import { ballsOf, dressOf } from '../engine/weather/manlook.js';

const S = 4, X = 800, Y = 600, SECOND = 1000;
let world = null, start = 1e6;
async function closes() {
  standing()?.ends();
  const wrong = world?.errors ?? [];
  await world?.close(); world = null;
  assert.deepEqual(wrong.map(String), []);
}
afterEach(closes);
const me = id => world.me(id), idle = (...who) => who.every(id => me(id).idle), edge = () => world.screen.surfaces.find(one => one.id === 'bar');
const theirs = () => [...props].filter(one => one.layer === -0.5), man = () => standing()?.now().men[0] ?? null;

// These on an edge (and one below it), the first two to either side of where the snowman comes.
async function stage(who = ['frog', 'fox'], { x1 = 200, x2 = 1400, room = 600, at = [X - 160, X + 160], ...more } = {}) {
  await closes();
  world = await live(who, { seed: 'scene', start: start += 1e6, surfaces: [{ id: 'bar', ownerId: 'box', kind: 'edge', x1, x2, y: Y, room }, { id: 'low', ownerId: 'other', kind: 'edge', x1: 20, x2: 1580, y: 840 }], ...more });
  await world.until(() => idle(...who));
  who.forEach((id, i) => { if (at[i] !== undefined) world.place(id, 'bar', at[i]); });
  await world.play(50);
}
// They are asked to. What comes back has the answer once it is there. The place goes along with the edge, as with a page's element.
function asks(who = ['frog', 'fox'], { x = X, ...more } = {}) {
  const ledge = discoverLedges().find(one => one.id === 'bar'), from = edge(), off = x - from.x1;
  const scene = build({ who: who.map(me), ledge, x, foot: () => (edge() ? { x: edge().x1 + off, y: edge().y } : null), run: world.runtime.commands.runGroup, ...more });
  const its = { scene, answer: undefined };
  scene?.built.then(answer => { its.answer = answer; });
  return its;
}
const answered = its => world.until(() => its.answer !== undefined, 60 * SECOND);
const whole = it => it.site === null && it.balls.length === ballsOf(it.look).length && dressOf(it.look).every(part => it.has.has(part));
// Nothing of it is there, and whoever built it is on its feet somewhere, doing nothing of it any more.
async function nothingLeft(...who) {
  await world.until(() => !standing(), 3 * SECOND);
  assert.equal(theirs().length, 0);
  await world.until(() => who.every(id => me(id).anchor && !me(id).moving && !me(id).held), 15 * SECOND);
  for (const id of who) { const { y } = me(id).anchor.ledge.geom(); assert.ok(Math.abs(me(id).y - y) < 1 && me(id).jump < 1, `${id} stands on something`); }
}

for (const [pair, size] of [[['frog', 'fox'], 'big'], [['hedgehog', 'frog'], 'small'], [['snowman', 'bit'], 'tiny'], [['clawd', 'terminal'], 'big']]) test(`two build one: ${pair.join(' and ')}, ${size}`, async () => {
  await stage(pair);
  const its = asks(pair, { size }), from = world.now;
  assert.ok(its.scene);
  await answered(its);
  assert.equal(its.answer, true);
  assert.ok(world.now - from < 25 * SECOND);
  const it = man();
  assert.ok(whole(it) && it.look.size === size && it.x === X && Math.abs(it.y - Y) <= 4 * S, 'it is whole, and stands there');
  assert.equal(world.errors.length, 0);
  await world.play(5 * SECOND);
  assert.equal(man(), it);
  assert.ok(it.y > Y - 4 * S && it.shown);
});

test('without a size it is the largest there is room for', async () => {
  for (const [half, room, size] of [[400, 600, 'big'], [400, 29 * S, 'small'], [150, 600, 'tiny'], [110, 600, null], [400, 15 * S, null]]) {
    await stage(['frog', 'fox'], { x1: X - half, x2: X + half, room, at: [X - 60, X + 60] });
    const { scene } = asks();
    if (size) { await world.until(() => man(), 10 * SECOND); assert.equal(man().look.size, size, `${half}, ${room}`); } else { assert.equal(scene, null, `${half}, ${room}`); assert.equal(theirs().length + (standing() ? 1 : 0), 0); }
  }
});

test('its heap comes up softly, slopes to nothing at both ends, also where the edge is short, and is used up', async () => {
  for (const [x1, x2] of [[200, 1400], [X - 190, X + 230]]) {
    await stage(['frog', 'fox'], { x1, x2 });
    const its = asks(), { heap } = its.scene.now();
    let was = 0, top = 0;
    while (!man()) {
      await world.frame();
      const high = Math.max(...heap.h);
      if (man()) break;
      for (let c = 1; c < heap.n; c++) assert.ok(Math.abs(heap.h[c] - heap.h[c - 1]) <= 1, 'no step in it');
      assert.ok(heap.h[0] <= 0.5 && heap.h[heap.n - 1] <= 0.5, 'no wall at its ends');
      assert.ok(high >= was && high - was <= 1, 'it only grows, and not in one go');
      was = high; top = Math.max(top, high);
    }
    assert.ok(top >= 7.9 && top <= 8, `${top}`);
    const all = heap.h.reduce((a, b) => a + b);
    await answered(its);
    const left = heap.h.reduce((a, b) => a + b);
    assert.ok(left > 0 && left < all / 3, `${left} of ${all}`);
  }
});

test('without a heap nothing lies there, before or after', async () => {
  await stage();
  const its = asks(undefined, { heap: false }), { heap } = its.scene.now();
  while (its.answer === undefined) { await world.frame(); assert.ok(heap.h.every(units => units === 0)); }
  assert.equal(its.answer, true);
  assert.ok(whole(man()) && man().y === Y);
});

test('a throwing host callback releases the scene and its place on stage', async () => {
  await stage();
  assert.throws(() => asks(undefined, { run() { throw new Error('No group'); } }), /No group/);
  assert.equal(standing(), null);
  assert.deepEqual(theirs(), []);
  assert.ok(asks().scene);
});

test('there is one at a time, and none where there is weather', async () => {
  await stage();
  const its = asks();
  assert.ok(its.scene);
  assert.equal(asks().scene, null);
  its.scene.ends();
  hooks.weather = {};
  try { assert.equal(asks().scene, null); } finally { delete hooks.weather; }
  assert.equal(theirs().length, 0);
});

test('one of them is picked up: before the head is on nothing stays, after that it is finished; and nobody hangs in the air', async () => {
  for (const [balls, stays] of [[0, false], [1, false], [2, false], [3, true]]) for (const id of ['frog', 'fox']) {
    await stage();
    const its = asks();
    await world.until(() => (balls ? man()?.n === balls : man()?.site.rolling.length), 30 * SECOND);
    await world.play(200);
    const lets = world.pickUp(id);
    await world.play(500);
    assert.equal(its.answer, stays, `${id} with ${balls} balls`);
    lets();
    if (stays) { await world.play(3 * SECOND); assert.ok(whole(man())); standing().ends(); }
    await nothingLeft('frog', 'fox');
  }
});

test('one of them is picked up on the way there', async () => {
  await stage(['frog', 'fox'], { at: [X - 500, X + 500] });
  const its = asks();
  await world.play(1000);
  assert.ok(!man());
  const lets = world.pickUp('fox');
  await world.play(300); lets();
  await nothingLeft('frog', 'fox');
  assert.equal(its.answer, false);
});

// Each on something of its own, and in one moment the page lays one edge under both and takes theirs away.
const own = (id, x) => ({ id, ownerId: id, kind: 'edge', x1: x - 60, x2: x + 60, y: Y, room: 600 });
async function stageApart() {
  await stage();
  const shared = world.screen.surfaces;
  world.screen.surfaces = [own('left', X - 160), own('right', X + 160), ...shared.slice(1)];
  world.place('frog', 'left', X - 160); world.place('fox', 'right', X + 160);
  await world.play(50);
  return y => { world.screen.surfaces = shared.map(one => (one.id === 'bar' ? { ...one, y } : one)); };
}

test('asked in the very moment in which the page lays that under both, a little higher or lower or just there: they come down onto it and build', async () => {
  for (const [y, wait] of [[Y, 0], [Y + 3 * S, 0], [Y - 2 * S, 0], [Y + 10 * S, 0], [Y + 10 * S, 50]]) {
    const lays = await stageApart();
    lays(y);
    if (wait) await world.play(wait);
    const its = asks(undefined, { size: 'tiny' });
    await answered(its);
    assert.ok(its.answer && whole(man()), `${y - Y}, ${wait}`);
  }
});

test('one that the page has walk along there before the first ball is with it all the same; one that it sends somewhere else has left', async () => {
  const walks = (id, on, dx) => world.runtime.commands.run(me(id), g => travelTo({ ledge: discoverLedges().find(one => one.id === on), dx, rest: 'stand' }, g, 'walk'));
  await stage();
  const its = asks(undefined, { size: 'tiny', heap: { lies: true } });
  await world.until(() => man(), 10 * SECOND);
  assert.ok(man().n === 0 && !man().site.rolling.length);
  walks('fox', 'bar', X + 200 - edge().x1);
  await answered(its);
  assert.ok(its.answer && whole(man()));
  await stage();
  const other = asks(undefined, { size: 'tiny' });
  await world.play(300);
  walks('fox', 'low', 900);
  await world.play(SECOND);
  assert.equal(other.answer, false);
  await nothingLeft('frog', 'fox');
  // Nor do they begin again once nothing is to move here any more.
  await stage();
  let isMoving = true;
  const third = asks(undefined, { size: 'tiny', run: (...how) => isMoving && world.runtime.commands.runGroup(...how) });
  await world.play(300);
  isMoving = false;
  walks('fox', 'bar', X + 200 - edge().x1);
  await world.until(() => third.answer !== undefined, 20 * SECOND);
  assert.equal(third.answer, false);
  await nothingLeft('frog', 'fox');
});

test('a heap that lies there already is whole in the first picture, in whole squares from where the snowman comes, and has the form that web/README.md gives', async () => {
  for (const [size, wide, high] of [['big', 104, 8], ['small', 96, 7], ['tiny', 60, 4]]) for (const [x1, x2] of [[200, 1400], [X - 211, X + 233]]) {
    await stage(undefined, { x1, x2 });
    const { scene } = asks(undefined, { size, heap: { lies: true, body: '#dce8f8' } }), { heap } = scene.now();
    await world.frame();
    const { fine, light: lit, m } = heap.strip;
    assert.equal((X - heap.x0) % S, 0);
    fine.forEach((tall, k) => {
      const far = (heap.x0 + (k + 0.5) * S / m - X) / S, half = d => Math.min(wide / 2, Math.floor((d < 0 ? X - x1 : x2 - X) / S) - 1), is = d => (Math.abs(d) < half(d) ? high * Math.min(1, 1.06 * Math.cos(d / half(d) * Math.PI / 2) ** 2) : 0);
      const up = is(far), light = Math.min(0.55 * up, Math.max(0.5, 0.6 + 0.3 * up + 0.2 * (is(far + 5) - is(far - 5))));
      assert.ok(Math.abs(tall / m - up) <= 0.5 && Math.abs(lit[k] / m - light) <= 0.4, `${size} at ${far}: ${tall / m} units instead of ${up}, ${lit[k] / m} of them light instead of ${light}`);
    });
    assert.ok(Math.abs(Math.max(...fine) / m - high) < 0.25, `${Math.max(...fine) / m} units instead of ${high}`);
    // (And so it stays until the first ball takes some of it.)
    const was = fine.join();
    while (!man()?.site?.rolling.length) { assert.equal(heap.strip.fine.join(), was); await world.frame(); }
  }
});

test('it is taken away, in the middle or when it stands, sinks within two seconds, and then there can be another', async () => {
  await stage();
  const first = asks(undefined, { size: 'tiny' });
  await world.until(() => man()?.n === 1, 30 * SECOND);
  let gone = false, from = world.now;
  first.scene.takeAway().then(() => { gone = true; });
  await world.until(() => gone, 2 * SECOND);
  assert.equal(first.answer, false);
  await nothingLeft('frog', 'fox');
  const second = asks(undefined, { size: 'tiny' });
  await answered(second);
  assert.equal(second.answer, true);
  await world.play(3 * SECOND);
  gone = false; from = world.now;
  const { heap } = second.scene.now(), high = [];
  second.scene.takeAway().then(() => { gone = true; });
  while (!gone) { await world.frame(); if (man()) high.push(Math.max(...heap.h)); }
  assert.ok(world.now - from > SECOND && world.now - from < 2 * SECOND, `${world.now - from}`);
  assert.ok(high.every((h, i) => !i || h <= high[i - 1]) && high.length > 20, 'its snow goes down with it, bit by bit');
  assert.equal(second.answer, true);
  await nothingLeft('frog', 'fox');
  const third = asks(undefined, { size: 'tiny', after: 2 * SECOND });
  await answered(third);
  from = world.now;
  await world.until(() => !standing(), 5 * SECOND);
  assert.ok(world.now - from > 3 * SECOND && world.now - from < 4 * SECOND, `${world.now - from}`);
});

test('all of it goes along while the page scrolls and the element moves, from the first ball to the snowman that stands', async () => {
  await stage(['frog', 'fox'], { x1: 200, x2: 1400 });
  const its = asks(), who = ['frog', 'fox'].map(me);
  let n = 0;
  const moves = () => { n++; const dx = Math.round(3 * Math.sin(n / 20)), dy = n % 160 < 80 ? 2 : -2; world.screen.surfaces = world.screen.surfaces.map(one => (one.id === 'bar' ? { ...one, x1: one.x1 + dx, x2: one.x2 + dx, y: one.y + dy } : one)); };
  while (its.answer === undefined) {
    moves(); await world.frame();
    const it = man(), { heap } = standing().now();
    assert.ok(Math.abs(heap.y - edge().y) < 1e-6);
    if (!it) continue;
    // (Within a frame of where it is now.)
    assert.ok(Math.abs(it.x - (X + edge().x1 - 200)) <= 4 && it.y <= edge().y + 1 && it.y > edge().y - 12 * S, `its place on the edge is the same: ${it.x - (X + edge().x1 - 200)}, ${edge().y - it.y}`);
    for (const one of it.site?.rolling ?? []) {
      if (one.held) assert.ok(who.some(o => Math.abs(o.x - one.x) < 16 * S && one.y < o.y), 'a ball that is carried is with one of them');
      else assert.ok(Math.abs(one.y + one.tall / 2 * it.s - edge().y) < 9 * S, 'one on the ground is on the ground');
    }
  }
  assert.equal(its.answer, true);
  for (let k = 0; k < 200; k++) { moves(); await world.frame(); }
  await world.frame();
  const it = man(), at = it.x - edge().x1;
  assert.ok(whole(it) && at === X - 200 && edge().y - it.y === it.units * S, 'at the end it stands just there on it');
});

test('what it stands on goes away: it comes down, and nothing stays; also in the middle of building', async () => {
  for (const middle of [false, true]) {
    await stage();
    const its = asks(undefined, { size: 'small' });
    if (middle) await world.until(() => man()?.n === 1, 30 * SECOND); else { await answered(its); await world.play(2 * SECOND); }
    world.screen.surfaces = world.screen.surfaces.filter(one => one.id !== 'bar');
    await world.play(100);
    assert.equal(its.answer, !middle);
    await world.until(() => !standing(), 8 * SECOND);
    await nothingLeft('frog', 'fox');
  }
});

test('whoever stands in the way goes aside first, but not one that takes part in nothing', async () => {
  await stage(['frog', 'fox', 'bit'], { at: [X - 300, X + 300, X + 10] });
  const its = asks(undefined, { size: 'big' });
  await answered(its);
  assert.equal(its.answer, true);
  assert.ok(Math.abs(me('bit').x - X) > 30 * S || Math.abs(me('bit').y - Y) > 8 * S);
  await stage(['frog', 'fox', 'bit'], { at: [X - 300, X + 300, X + 10] });
  world.runtime.setCompanion('bit', { activity: 'still' });
  await world.play(50);
  assert.equal(asks().scene, null);
  assert.equal(theirs().length, 0);
});

test('ended at once, nobody goes on for it: neither the two nor whoever was on the way out of theirs', async () => {
  const who = ['frog', 'fox', 'bit'], where = () => who.map(id => me(id).x);
  await stage(who, { at: [X - 300, X + 300, X + 10] });
  const its = asks(undefined, { size: 'big' });
  await world.until(() => me('bit').moving, SECOND);
  await world.play(100);
  its.scene.ends();
  // (Its whole way takes more than two seconds.)
  await world.until(() => idle(...who) && who.every(id => !me(id).moving), 1500);
  const were = where();
  await world.play(2 * SECOND);
  assert.deepEqual([where(), its.answer, standing()], [were, false, null]);
});

test('whoever comes to rest in their way while they build goes on again', async () => {
  for (const off of [-34, -20, 25, 38]) {
    await stage(['frog', 'fox', 'bit'], { at: [X - 160, X + 160, X + 560] });
    const its = asks(undefined, { size: 'big' });
    await world.until(() => man()?.site?.rolling.length, 20 * SECOND);
    world.place('bit', 'bar', X + off * S);
    const far = () => Math.abs(me('bit').x - X) / S;
    await world.until(() => far() > 44 || me('bit').anchor?.ledge.id !== 'bar', 4 * SECOND);
    let near = 0;
    while (its.answer === undefined) { await world.frame(); if (me('bit').anchor?.ledge.id === 'bar' && !me('bit').moving && far() < 40) near++; }
    assert.ok(its.answer && whole(man()) && near < 1.2 * SECOND / 16, `${off}: ${near} frames`);
  }
  // On a line of its own there it goes along that.
  await stage(['frog', 'fox', 'bit'], { at: [X - 160, X + 160] });
  world.screen.surfaces.push({ id: 'next', ownerId: 'next', kind: 'edge', x1: X + 80, x2: X + 420, y: Y, room: 600 });
  await world.play(50);
  world.place('bit', 'next', X + 380);
  const its = asks(undefined, { size: 'big' });
  await world.until(() => man()?.site?.rolling.length, 20 * SECOND);
  world.place('bit', 'next', X + 30 * S);
  await world.until(() => me('bit').x > X + 44 * S && me('bit').anchor, 5 * SECOND);
  assert.ok(me('bit').anchor.ledge.id === 'next' && Math.abs(me('bit').y - Y) < 1);
  await answered(its);
  assert.ok(its.answer);
});

// The page has it do something, or keeps it there (Companions.hold): a run of the page's own.
const keeps = (id, ms = Infinity) => { const from = world.now; world.runtime.commands.run(me(id), async g => { while (world.now - from < ms) await tick(g); }); };
test('one that the page keeps there, or has do something, is left alone, at the start and while they build', async () => {
  const bit = () => me('bit'), stays = one => one === bit();
  await stage(['frog', 'fox', 'bit'], { at: [X - 160, X + 160, X + 60 * S] });
  keeps('bit'); await world.play(50);
  const { gen, x } = bit(), its = asks(undefined, { size: 'big', stays });
  await world.until(() => man()?.site?.rolling.length, 20 * SECOND);
  assert.ok(bit().gen === gen && bit().x === x, 'beside them it stays');
  world.place('bit', 'bar', X + 38 * S);
  await answered(its);
  assert.ok(its.answer && bit().gen === gen && bit().x === X + 38 * S, 'nobody sends it on');
  // Right where the snowman comes there is no room then. Whoever only does something near by, as waving, goes on once it has done that, not before.
  await stage(['frog', 'fox', 'bit'], { at: [X - 300, X + 300, X + 10] });
  keeps('bit');
  await world.play(50);
  assert.equal(asks(undefined, { stays }).scene, null);
  await stage(['frog', 'fox', 'bit'], { at: [X - 200, X + 160] });
  world.place('bit', 'bar', X - 55 * S);
  keeps('bit', SECOND);
  await world.play(50);
  const was = bit().gen;
  asks(undefined, { size: 'big' });
  await world.play(500);
  assert.equal(bit().gen, was);
  world.place('bit', 'bar', X - 45 * S);
  await world.until(() => !bit().moving && bit().x < X - 60 * S, 6 * SECOND);
  await world.until(() => man()?.site, 10 * SECOND);
});

test('something small in front of the place: they try again now and then, not in every frame, and give up', async () => {
  const box = { id: 'box', l: 200, r: 1400, t: Y, b: Y + 12, z: 1 };
  await stage(undefined, { occluders: [box] });
  const its = asks(undefined, { size: 'big' }), from = world.now, seen = new Set();
  await world.play(300);
  world.screen.occluders = [box, { id: 'small', l: X - 6, r: X + 6, t: Y - 60, b: Y - 48, z: 3 }];
  while (its.answer === undefined && world.now - from < 20 * SECOND) { await world.frame(); if (man()) seen.add(man()); }
  assert.ok(its.answer === false && world.now - from < 9 * SECOND && seen.size > 0 && seen.size < 8, `${its.answer} after ${world.now - from} ms, begun ${seen.size} times`);
  await nothingLeft('frog', 'fox');
});

test('a duel comes over one of them before the first ball: they have left', async () => {
  for (const other of ['bit', 'frog']) {
    await stage(['frog', 'fox', 'bit'], { at: [X - 160, X + 160, X + 560], alive: true });
    const its = asks(undefined, { size: 'big' });
    await world.play(300);
    world.runtime.commands.startDuel(me('fox'), me(other));
    await world.until(() => duelOn(), 2 * SECOND);
    await world.play(2 * SECOND);
    assert.equal(its.answer, false, other);
    await world.until(() => !standing(), 3 * SECOND);
  }
});

test('one that has gone isn\'t kept until the time after which it would have', async () => {
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc');
  await stage();
  const refs = await (async () => {
    const its = asks(undefined, { still: true, after: 1e6 });
    await world.play(100);
    const all = [new WeakRef(its.scene), new WeakRef(its.scene.now().heap), new WeakRef(man())];
    assert.equal(its.answer, true);
    its.scene.takeAway();
    return all;
  })();
  await world.play(100);
  for (let i = 0; i < 4; i++) { gc(); await world.frame(); }
  assert.deepEqual(refs.map(ref => ref.deref() === undefined), [true, true, true]);
});

test('one who stands on something else, near or far, comes over for it', async () => {
  for (const x of [700, 1300]) {
    await stage();
    world.place('fox', 'low', x);
    await world.play(100);
    const its = asks(undefined, { size: 'tiny' });
    await answered(its);
    assert.equal(its.answer, true);
  }
});

test('one who stands on the next thing, just as high, only walks over', async () => {
  await stage(['frog', 'fox'], { x2: X + 200 });
  world.screen.surfaces.push({ id: 'next', ownerId: 'next', kind: 'edge', x1: X + 201, x2: X + 600, y: Y });
  await world.play(50);
  world.place('fox', 'next', X + 260);
  await world.play(50);
  const its = asks(undefined, { size: 'tiny' }), fox = me('fox');
  let high = 0;
  while (its.answer === undefined && !man()) { await world.frame(); high = Math.max(high, Math.abs(fox.y - Y)); }
  await answered(its);
  assert.ok(its.answer && high < 1 && fox.anchor.ledge.id === 'bar');
});

test('what the page puts in front of it covers it, and what lies behind does not', async () => {
  const front = { id: 'front', l: X - 40, r: X + 40, t: Y - 60, b: Y - 20, z: 3 }, box = { id: 'box', l: 200, r: 1400, t: Y, b: Y + 12, z: 1 };
  await stage(undefined, { occluders: [box] });
  const its = asks(undefined, { still: true });
  await world.play(100);
  assert.equal(its.answer, true);
  const { ctx } = env, holes = [];
  ctx.rect = (x, y, w, h) => { if (w < 1000) holes.push([x, y, w, h].join()); };
  try {
    await world.play(100);
    assert.deepEqual(holes, []);
    world.screen.occluders = [box, front];
    await world.play(100);
    assert.deepEqual([...new Set(holes)], [[X - 40, Y - 60, 80, 40].join()]);
    holes.length = 0; world.screen.occluders = [box, { ...front, z: 0 }];
    await world.play(100);
    assert.deepEqual(holes, []);
  } finally { delete ctx.rect; }
});

test('once it stands on something else, it is in front of all that is in, whatever number the page gives each box by then', async () => {
  const box = (id, z, more = {}) => ({ id, l: 100, r: 1500, t: 200, b: 800, z, ...more }), line = z => box('box', z, { l: 200, r: 1400, t: Y, b: Y + 12 }), over = { l: X - 40, r: X + 40, t: Y - 60, b: Y - 20 };
  // (`pool`: something the mark isn't in, which lay behind it all along.)
  const pool = z => box('pool', z, { l: X - 100, r: X + 100, t: Y - 30 }), was = [box('card', 4), pool(5), line(6)];
  const holes = async () => { const all = new Set(), { ctx } = env; ctx.rect = (x, y, w, h) => { if (w < 1600) all.add([x, y, w, h].join()); }; try { await world.play(60); } finally { delete ctx.rect; } return [...all]; };
  for (const isApart of [true, false]) {
    let its = null;
    await stage(undefined, { occluders: was });
    asks(undefined, { still: true, within: () => its });
    await world.play(100);
    assert.ok(man());
    if (isApart) its = ['mark', 'card', 'page'];
    // (With the line and without; the numbers are other ones each time.)
    for (const last of [[], [line(20)]]) {
      if (!isApart && !last.length) continue;
      for (const [boxes, cut] of [[[box('card', 4), pool(5)], []], [[box('low 1', 1, { t: 820, b: 860 }), box('low 2', 2, { t: 870, b: 890 }), box('card', 8), pool(9)], []], [[box('page', 1, { l: 0, r: 1600, t: 0, b: 900 }), box('card', 11), pool(12)], []],
        [[box('card', 14), pool(15), box('high', 19, { t: 20, b: 90 })], []], [[box('card', 1), pool(2), box('dialog', 40, over)], [[X - 40, Y - 60, 80, 40].join()]], [[pool(3)], []], [[box('card', 4)], []]]) {
        world.screen.occluders = [...boxes, ...last];
        assert.deepEqual(await holes(), cut, `${isApart}, ${boxes.map(({ id, z }) => `${id} ${z}`)}, ${last.length}`);
      }
    }
  }
});

test('where he stands lower than the edge he was built on, that one stays behind him', async () => {
  let isBuilt = false;
  const line = { id: 'box', l: 200, r: 1400, t: Y, b: Y + 14, z: 6 }, holes = [];
  await stage(undefined, { occluders: [{ id: 'card', l: 100, r: 1500, t: 200, b: 800, z: 4 }, line] });
  const its = asks(undefined, { still: true, foot: () => ({ x: X, y: isBuilt ? Y + 8 : Y }), within: () => (isBuilt ? ['mark', 'card'] : null) });
  await world.play(100);
  assert.equal(its.answer, true);
  isBuilt = true;
  const { ctx } = env;
  ctx.rect = (x, y, w, h) => { if (w < 1600) holes.push([x, y, w, h].join()); };
  try { await world.play(100); } finally { delete ctx.rect; }
  assert.deepEqual(holes, []);
});

test('whatever takes it off the stage, none is left behind that keeps the next one away', async () => {
  for (const isBroken of [true, false]) {
    await stage();
    const its = asks(undefined, { size: 'tiny' });
    await world.until(() => man(), 10 * SECOND);
    const { ctx } = env;
    let gone = false;
    its.scene.gone?.then(() => { gone = true; });
    if (isBroken) { ctx.drawImage = () => { delete ctx.drawImage; throw new Error('no picture'); }; await world.play(100); assert.deepEqual(world.errors.splice(0).map(e => e.message), ['no picture']); } else props.delete(theirs()[0]);
    assert.equal(standing(), null);
    await world.play(3 * SECOND);
    const next = asks(undefined, { size: 'tiny' });
    await answered(next);
    assert.ok(next.answer && whole(man()) && its.answer === false && gone);
  }
});

test('where nothing moves it is there at once, whole, with its snow round its foot, and nobody goes anywhere', async () => {
  await stage();
  const where = ['frog', 'fox'].map(id => me(id).x), its = asks(undefined, { still: true });
  await world.play(100);
  assert.equal(its.answer, true);
  const it = man();
  assert.ok(whole(it) && it.look.size === 'big' && it.shown && it.x === X && it.y <= Y && it.y >= Y - 4 * S, 'it stands on the edge');
  assert.ok(Math.max(...standing().now().heap.h) > 2);
  assert.deepEqual(['frog', 'fox'].map(id => me(id).x), where);
  its.scene.takeAway();
  assert.equal(standing(), null);
  world.place('frog', 'bar', X + 8);
  assert.equal(asks(undefined, { still: true }).scene, null);     // (somebody stands right there)
});

test('squares of another size end it', async () => {
  await stage();
  const its = asks();
  await world.until(() => man()?.n === 1, 30 * SECOND);
  world.runtime.setOptions({ size: 3 });
  await world.until(() => env.S === 3);
  await world.play(100);
  assert.equal(its.answer, false);
  await nothingLeft('frog', 'fox');
});
