// Companions keep clear of each other (engine/apart.js): where they go there is room for all of them beside the others, and
// of two that rest over each other all the same one steps aside, along what it is on. Measured over hours: tools/apart.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, WINDOW } from './lib/live.mjs';
import * as acts from '../engine/acts.js';
import { freeBeside, leftFree, roomAround } from '../engine/apart.js';
import { baseOf, bodyAt, spotPoint } from '../engine/companion.js';
import { ownIdle } from '../engine/catalog.js';
import { props } from '../engine/stage.js';
import { cornerOf } from '../engine/abilities/cornernap.js';
import { createStill } from '../web/still.js';

const S = 4, LOOKED = 3000;            // ms after which two that rest over each other have been seen
// Camelia and Ferris are the two wide ones here. So far from middle to middle there is room for their feet beside each other,
// not for all of the two (the first test measures them).
const CLOSE = 84;
// At this level they rest for minutes, and nobody has things of its own to do, so what happens here is what the test sets up.
const QUIET = { activity: 'background', gatherings: 'never' };
async function screen(ids, play, { surfaces = [WINDOW], options = {}, alive = true, ...rest } = {}) {
  const world = await live(ids, { surfaces, alive, options: { ...QUIET, ...options }, ...rest });
  // The next `ms`, or until done(), with somebody at the computer (so nobody naps).
  world.awake = async (ms, done = () => false) => {
    for (const end = world.now + ms; world.now < end;) { world.send({ type: 'activity' }); await world.play(48); if (done()) return true; }
    return false;
  };
  for (const id of ids) world.runtime.setCompanion(id, { does: Object.fromEntries(ownIdle(world.me(id).design).map(id => [id, false])) });
  try { await play(world); assert.deepEqual(world.errors, []); } finally { await world.close(); }
}
const surfaceOf = me => baseOf(me.anchor ?? me.dest).id;
// In its own life, at rest.
const settled = me => me.living === me.gen && me.idle && !me.moving;
// Its body is clear of everybody else's.
const clear = me => freeBeside(me)(me.x, me.x, me.y, me.s, bodyAt(me, 0, me.y, me.s, me.anchor?.rest)).length > 0;
// All of them in their own lives, then on one place.
async function onePlace(world, ids, surface = 'window', x = 800) {
  assert.ok(await world.awake(60000, () => ids.every(id => settled(world.me(id)))));
  for (const id of ids) world.place(id, surface, x);
  return ids.map(world.me);
}
// Who went within the next `ms`, and nobody left what they were on.
async function whoWent(world, all, ms = 6000) {
  const went = new Set(), on = all.map(surfaceOf);
  await world.awake(ms, () => { for (const me of all) if (me.moving) went.add(me.design.id); });
  assert.deepEqual(all.map(surfaceOf), on);
  return [...went];
}

// ---------- where they go ----------
test('a place counts less the closer others are to it or are going to be, and never nothing', () => screen(['clawd', 'bit', 'ferris'], async world => {
  const [clawd, bit, ferris] = ['clawd', 'bit', 'ferris'].map(world.me), at = (x, y = 500) => Number(roomAround(clawd)(x, y).toFixed(3)), D = 110 * S;
  world.place('clawd', 'window', 800); world.place('bit', 'window', 800); world.place('ferris', 'floor', 100);
  const far = Math.hypot(700, ferris.y - 500);
  assert.ok(far > D, `${far} to the floor`);
  assert.deepEqual([at(800 + D), at(800 + D / 2), at(800 - D / 2), at(800, 500 - D / 2)], [1, 0.25, 0.25, 0.25], 'alike to all sides, and itself it doesn\'t mind');
  assert.equal(at(800), 0.05, 'at the least');
  // Two near it count for more than one, and one on its way counts where it is going.
  world.place('ferris', 'window', 800 + D);
  assert.equal(at(800 + D / 2), 0.063);
  ferris.dest = { ...bit.anchor, dx: 0 }; ferris.moving = true;
  assert.equal(at(800 + D / 2), 0.25);
  ferris.dest = null; ferris.moving = false;
}));

// A window that offers ten lines of its inside, as an app's text: every line counts by itself, so nearly everything there is to
// choose from lies in that one window.
const LINES = Array.from({ length: 10 }, (_, i) => ({ id: `line${i}`, kind: 'edge', ownerId: 'window', x1: 330 + (i * 97) % 200, x2: 590 + (i * 97) % 200, y: 220 + 56 * i, weight: 0.8 }));
test('they spread over the screen by chance: seldom close together, and still now and then', () => screen(['clawd', 'bit', 'fox', 'robot', 'cat'], async world => {
  const all = ['clawd', 'bit', 'fox', 'robot', 'cat'].map(world.me), apart = [];
  all.forEach((me, i) => world.place(me.design.id, 'floor', 200 + 280 * i));
  for (let i = 0; i < 1500; i++) {
    const me = all[i % all.length], spot = acts.spots.near(me) || acts.spots.far(me);
    if (!spot || spot.rest === 'lean') continue;
    const { x, y } = spotPoint(me, spot);
    Object.assign(me, { anchor: spot, x, y });
    if (i >= 100) apart.push(Math.min(...all.filter(o => o !== me).map(o => Math.hypot(o.x - x, o.y - y))) / me.s);
  }
  const close = apart.filter(d => d < 60).length / apart.length;
  assert.ok(apart.length > 1000 && close < 0.35, `${(100 * close).toFixed(0)} % of ${apart.length} places are closer than 60 to somebody (81 % when it doesn't matter)`);
  assert.ok(close > 0.05, `${(100 * close).toFixed(1)} %: as if they had places of their own`);
}, { surfaces: [{ id: 'window', kind: 'edge', ownerId: 'window', x1: 300, x2: 1200, y: 160 }, ...LINES], size: 3 }));

test('a window half behind another one is as good as before with somebody on its free half: the place that shows is taken', () => screen(['clawd', 'bit'], async world => {
  const clawd = world.me('clawd'), edge = () => acts.chooseSpot(clawd, { only: 'edge' }), usual = Math.random;
  world.place('clawd', 'floor', 100); world.place('bit', 'window', 260);
  try {
    // (Near the other one, so it looks on; and all it finds after that is behind the window in front.)
    const drawn = [0.145, 0.9]; Math.random = () => drawn.shift() ?? 0.8;
    const spot = edge();
    assert.ok(spot && spotPoint(clawd, spot).x < 750, `${spot && spotPoint(clawd, spot).x}`);
  } finally { Math.random = usual; }
  let none = 0;
  for (let i = 0; i < 1000; i++) { const spot = edge(); if (!spot) none++; else assert.ok(spotPoint(clawd, spot).x < 750); }
  assert.ok(none < 40, `${none} times of 1000 it found nothing there (25 when it doesn't matter who is near)`);
}, { surfaces: [{ id: 'window', kind: 'edge', ownerId: 'window', x1: 200, x2: 1400, y: 400 }], occluders: [{ id: 'window', l: 200, r: 1400, t: 400, b: 700, z: 1 }, { id: 'front', l: 750, r: 1500, t: 200, b: 700, z: 2 }] }));

test('one on its way to a place that is nowhere minds nobody', () => screen(['clawd', 'bit'], async world => {
  const [clawd, bit] = ['clawd', 'bit'].map(world.me);
  world.place('clawd', 'floor', 100); world.place('bit', 'window', 800);
  for (const wrong of [{ x1: 0, x2: 10, y: NaN }, { x1: NaN, x2: NaN, y: 500 }]) {
    bit.dest = { ledge: { id: 'gone', geom: () => wrong }, dx: 0, rest: 'stand' }; bit.moving = true;
    assert.equal(roomAround(clawd)(300, 500), 1);
  }
  bit.dest = null; bit.moving = false;
}, { alive: false }));

test('the stretches the others leave free, by how large each of them is, and where it is going', () => screen(['clawd', 'bit', 'ferris', 'camelia'], async world => {
  const [clawd, bit, ferris, camelia] = ['clawd', 'bit', 'ferris', 'camelia'].map(world.me);
  for (const id of ['clawd', 'ferris', 'camelia']) world.place(id, 'floor', 100);
  world.place('bit', 'window', 800);
  const free = freeBeside(clawd), small = bodyAt(clawd, 0, 500, S);
  assert.deepEqual(free(100, 1500, 500, S), [[100, 720], [880, 1500]], '20 of its pixels from feet to feet');
  assert.deepEqual(free(100, 1500, 500, S, small), [[100, 720], [880, 1500]], 'two small ones are clear of each other there');
  assert.deepEqual(free(100, 1500, 200, S, bodyAt(clawd, 0, 200, S)), [[100, 1500]], 'at another height it is no matter');
  assert.deepEqual([free(720, 720, 500, S), free(724, 724, 500, S)], [[[720, 720]], []], 'one place, free or not');
  // Two wide ones: until their bodies are over each other by three pixels.
  world.place('ferris', 'window', 800);
  world.place('bit', 'floor', 400);
  const wide = bodyAt(camelia, 0, 500, S), other = bodyAt(ferris, 800, 500), apart = (wide.r - wide.l + other.r - other.l) / 2 - 3 * S;
  assert.ok(CLOSE > 80 && apart > CLOSE, `${apart} from middle to middle`);
  assert.deepEqual(freeBeside(camelia)(100, 1500, 500, S, wide), [[100, 800 - apart], [800 + apart, 1500]]);
  assert.deepEqual(freeBeside(camelia)(100, 1500, 500, S), [[100, 720], [880, 1500]]);
  // On its way it takes both places.
  bit.dest = { ...ferris.anchor, dx: 300 }; bit.moving = true;
  assert.deepEqual(freeBeside(clawd, { but: [ferris] })(100, 1500, 500, S, small), [[100, 320], [480, 1500]]);
  // For whoever doesn't mind who comes past it: only where they are going, and where the others rest.
  world.place('bit', 'window', 1000);
  bit.dest = { ...ferris.anchor, dx: 300 }; bit.moving = true;
  assert.deepEqual(freeBeside(clawd, { but: [ferris] })(100, 1500, 500, S, small), [[100, 320], [480, 920], [1080, 1500]]);
  assert.deepEqual(freeBeside(clawd, { but: [ferris], passing: false })(100, 1500, 500, S, small), [[100, 320], [480, 1500]]);
  bit.dest = null; bit.moving = false;
  assert.deepEqual(freeBeside(clawd, { but: [ferris], passing: false })(100, 1500, 500, S, small), [[100, 920], [1080, 1500]]);
}, { alive: false }));
test('... and what somebody built leaves free, but for its own', () => screen(['clawd', 'bit'], async world => {
  const [clawd, bit] = ['clawd', 'bit'].map(world.me), box = { l: -20, r: 30, t: 400, b: 500 }, left = how => leftFree(clawd, 100, 1500, 500, box, how);
  world.place('clawd', 'floor', 100); world.place('bit', 'window', 800);
  const built = { kind: 'something', takes: () => ({ l: 400, r: 500, t: 490, b: 520 }) }, high = { kind: 'something', takes: () => ({ l: 1000, r: 1100, t: 300, b: 400 }) };
  const beside = left().flat();
  assert.ok(left().length === 2 && beside[1] > 700 && beside[2] < 900, `${beside}`);
  props.add(built); props.add(high); props.add({ kind: 'nothing' });
  try {
    // (Its box beside that one, a pixel between them.)
    assert.deepEqual(left({ but: [bit] }), [[100, 400 - 30 - S], [500 + 20 + S, 1500]]);
    assert.deepEqual(left({ but: [bit], own: built }), [[100, 1500]]);
    assert.deepEqual(left().flat(), [100, 366, 524, ...beside.slice(1)], 'and beside the others, as ever');
  } finally { props.clear(); }
}, { alive: false }));

test('a walk along ends where there is room, on the other side if need be', () => screen(['clawd', 'bit', 'ferris'], async world => {
  const [me, bit, ferris] = await onePlace(world, ['clawd', 'bit', 'ferris']);
  for (let i = 0; i < 25; i++) {
    world.place('bit', 'window', 800 + 24 * S); world.place('ferris', 'window', 800 - 60 * S); world.place('clawd', 'window', 800);
    world.runtime.commands.run(me, g => acts.shuffle(g));
    await world.play(100);
    assert.ok(await world.awake(20000, () => settled(me)));
    assert.ok(me.x !== 800 && clear(me), `at ${me.x}, between ${ferris.x} and ${bit.x}`);
  }
}));

test('without room on either side it stays and looks around', () => screen(['clawd', 'bit', 'duck'], async world => {
  const [me] = await onePlace(world, ['clawd', 'bit', 'duck']);
  for (let i = 0; i < 10; i++) {
    world.place('bit', 'window', 800 - 25 * S); world.place('duck', 'window', 800 + 25 * S); world.place('clawd', 'window', 800);
    let moved = false;
    world.runtime.commands.run(me, g => acts.shuffle(g));
    await world.play(100);
    assert.ok(await world.awake(20000, () => { moved ||= me.moving; return settled(me); }));
    assert.deepEqual([me.x, moved], [800, false]);
  }
}));

for (const [what, id, size, other] of [['a wide one', 'camelia', 0, 'ferris'], ['a big one', 'clawd', 2, 'ferris']]) test(`${what} goes where there is room for all of it`, () => screen([id, other], async world => {
  const me = world.me(id);
  if (size) world.runtime.setCompanion(id, { size });
  await world.play(32);
  world.place(other, 'window', 800);
  const at = bodyAt(world.me(other), 800, 500);
  for (let i = 0; i < 300; i++) for (const { spot, x, y, tight } of acts.findSpots(me, { only: 'edge' })) {
    const mine = bodyAt(me, x, y);
    assert.ok(!tight && spot.ledge.id === 'window');
    assert.ok(Math.min(mine.r, at.r) - Math.max(mine.l, at.l) <= 3 * S + 0.01, `at ${x}`);
  }
}, { alive: false }));

// (A small hop apart. On the second one there is room beside Ferris for the feet of the other, not for all of it.)
const FIRST = { id: 'first', kind: 'edge', x1: 100, x2: 500, y: 700 }, NEXT = { id: 'next', kind: 'edge', x1: 300, x2: 360 + CLOSE + 9 * S, y: 760 }, FAR = { id: 'far', kind: 'edge', x1: 900, x2: 1500, y: 200 };
test('where there is no room for all of it in reach it goes farther, and close to another one only when there is no other place', () => screen(['camelia', 'ferris'], async world => {
  const me = world.me('camelia'), reach = () => [...new Set(Array.from({ length: 60 }, () => acts.spots.near(me)?.ledge.id))];
  world.place('camelia', 'first', 300); world.place('ferris', 'next', 360);
  assert.deepEqual(reach(), ['far']);
  assert.deepEqual(acts.findSpots(me, { only: 'edge' }).map(c => [c.spot.ledge.id, c.tight]).sort(), [['far', false], ['first', false], ['next', true]]);
  world.screen.surfaces = world.screen.surfaces.filter(s => s.id !== 'far');
  await world.play(32);
  assert.deepEqual(reach(), ['next'], 'as close as ever');
}, { surfaces: [FIRST, NEXT, FAR], floor: { rest: [] }, alive: false }));

test('one that can’t stay where it is goes close to another one rather than out of sight', () => screen(['ferris', 'camelia'], async world => {
  const [ferris, me] = ['ferris', 'camelia'].map(world.me);
  world.runtime.setCompanion('ferris', { activity: 'still' });
  world.place('ferris', 'next', 360); world.place('camelia', 'floor', 700);
  let hidden = false;
  assert.ok(await world.awake(60000, () => { hidden ||= !me.alpha && !me.moving; return surfaceOf(me) === 'next' && settled(me); }));
  await world.awake(20000, () => { hidden ||= !me.alpha; return false; });
  assert.deepEqual([hidden, surfaceOf(me), surfaceOf(ferris), ferris.x], [false, 'next', 'next', 360]);
}, { surfaces: [NEXT], floor: { rest: [] } }));

test('a Show me of a trip goes where there is room for all of it as well', () => screen(['camelia', 'ferris'], async world => {
  const me = world.me('camelia');
  for (let i = 0; i < 12; i++) {
    world.place('camelia', 'far', 1200); world.place('ferris', 'next', 360);
    let shown = null;
    world.runtime.showMe.play('camelia', 'far').then(result => { shown = result; });
    await world.until(() => shown);
    assert.deepEqual(shown, { played: true, reason: null });
    assert.ok(surfaceOf(me) !== 'next', `trip ${i}`);
  }
}, { surfaces: [FIRST, NEXT, FAR], floor: { rest: [] }, alive: false }));

// (The second one ends where the first begins, at one height. One of them stands in the middle of the first.)
const LEFT = { id: 'left', kind: 'edge', x1: 300, x2: 430, y: 760 }, RIGHT = { id: 'right', kind: 'edge', x1: 365 + CLOSE - 9 * S, x2: 540, y: 760 };
test('where a host has one begin: the first of the surfaces with room for all of it, else as close as ever', async () => {
  for (const [list, on] of [[['right', 'far'], 'far'], [['right'], 'right']]) await screen(['ferris', 'camelia'], async world => {
    assert.deepEqual([surfaceOf(world.me('ferris')), surfaceOf(world.me('camelia'))], ['left', on]);
  }, { surfaces: [LEFT, RIGHT, FAR], alive: false, options: { checkInitialSpots: true, initialSpots: { ferris: { surfaceId: 'left' }, camelia: { surfaceId: list, at: 0 } } } });
});

test('a nap in a corner: not where a wide one lies next to it', () => screen(['ferris', 'camelia'], async world => {
  world.place('ferris', 'window', 500); world.place('camelia', 'floor', 800);
  assert.equal(cornerOf(world.me('ferris'))?.dx, 9 * S);
  world.place('camelia', 'window', 100 + 9 * S + CLOSE);
  assert.equal(cornerOf(world.me('ferris')), null, 'and the other corner is too far off');
}, { alive: false }));

// ---------- stepping aside ----------
test('of two that rest over each other exactly one goes, soon, to where it is clear, on what it was on', () => screen(['clawd', 'bit'], async world => {
  const [a, b] = await onePlace(world, ['clawd', 'bit']);
  assert.deepEqual(await whoWent(world, [a, b]), ['bit'], 'the one that was there first stays');
  assert.ok(settled(b) && clear(b));
  assert.deepEqual(await whoWent(world, [a, b], 20000), [], 'and that was it');
}));

test('one that finds no place leaves it to the other', () => screen(['clawd', 'bit'], async world => {
  // (Bit has no room on a window on its own beside Clawd's: two surfaces at one height, over each other.)
  const [a, b] = await onePlace(world, ['clawd', 'bit'], 'window', 440);
  world.place('bit', 'short', 440);
  assert.deepEqual(await whoWent(world, [a, b]), ['clawd']);
  assert.ok(clear(a) && clear(b));
}, { surfaces: [WINDOW, { id: 'short', kind: 'edge', x1: 404, x2: 476, y: 502 }] }));

test('the rest that was broken off for that goes on, it does not begin anew', () => screen(['clawd', 'bit'], async world => {
  const [, me] = await onePlace(world, ['clawd', 'bit']);
  // (At this level a rest takes 225 seconds at most. Asked again and again, it still comes to an end: its life goes round
  // once more than it was asked to go.)
  let turns = 0, asked = 0, next = world.now;
  const state = { alive: () => ++turns, chatOpen: () => false, idleFor: () => 0, wakeUp: () => false };
  world.runtime.commands.run(me, g => acts.aliveLoop(g, state));
  assert.ok(await world.awake(400000, () => {
    if (settled(me) && !me.aside && world.now >= next) {
      next = world.now + 25000; me.staysUntil = 0; world.place('clawd', surfaceOf(me), me.x);
      world.runtime.commands.run(world.me('clawd'), async () => {});
      asked++;
    }
    return turns > asked + 1;
  }), `${asked} times asked, ${turns} turns`);
  assert.ok(asked >= 3);
}));

// Drags one from where it is and lets go of it with its feet about there.
async function putDown(world, id, x, y) {
  const me = world.me(id), { l, r, t, b } = me.bbox, at = { x: (l + r) / 2, y: (t + b) / 2 }, by = { x: x - me.x, y: y - me.y };
  assert.equal(world.send({ type: 'down', pointerId: 1, ...at }), id);
  world.send({ type: 'move', pointerId: 1, x: at.x + by.x / 2, y: at.y + by.y - 80 });
  await world.play(300);
  world.send({ type: 'move', pointerId: 1, x: at.x + by.x, y: at.y + by.y - 40 });
  await world.play(1500);
  world.send({ type: 'up', pointerId: 1, x: at.x + by.x, y: at.y + by.y - 40 });
  assert.ok(await world.awake(5000, () => me.anchor && !me.moving && !me.held));
}
test('the one a person put down stays, the other one goes', () => screen(['clawd', 'bit'], async world => {
  const [a, b] = await onePlace(world, ['clawd', 'bit']);
  world.place('bit', 'window', 400);
  await world.play(32);
  await putDown(world, 'bit', 800, 500);
  assert.ok(Math.abs(b.x - 800) < 6 * S, `put down at ${b.x}`);
  const { x } = b;
  assert.deepEqual(await whoWent(world, [a, b]), ['clawd']);
  assert.ok(clear(a));
  assert.deepEqual(await whoWent(world, [a, b], 15000), []);
  assert.equal(b.x, x);
}));

test('picked up while it steps aside, it lives on where it is let go', () => screen(['clawd', 'bit'], async world => {
  const [a, b] = await onePlace(world, ['clawd', 'bit']);
  assert.ok(await world.awake(6000, () => b.moving));
  await world.play(200);
  await putDown(world, 'bit', 400, 500);
  assert.ok(await world.awake(5000, () => settled(b)));
  assert.equal(b.aside, false);
  assert.deepEqual(await whoWent(world, [a, b], 10000), []);
  assert.ok(clear(b));
}));

// Has it do a thing of its own now, as it does while it rests.
async function ownThing(world, me, id) {
  const { random } = Math, state = { alive: () => true, chatOpen: () => false, idleFor: () => 0, wakeUp: () => false };
  world.runtime.setCompanion(me.design.id, { does: { [id]: true } });
  Math.random = () => 0.53;
  world.runtime.commands.run(me, g => acts.aliveLoop(g, state));
  try { assert.ok(await world.awake(1000, () => me.atIt === me.gen)); } finally { Math.random = random; }
}
test('one that does a thing of its own is not cut short: the other goes, or it goes after that', () => screen(['bit', 'clawd'], async world => {
  const [bit, clawd] = await onePlace(world, ['bit', 'clawd']);
  await ownThing(world, clawd, 'headfull');
  assert.deepEqual(await whoWent(world, [bit, clawd], 4000), ['bit'], 'the one that can go at once, though the other came later');
  // Next to one that stays where it is.
  world.runtime.setCompanion('bit', { activity: 'still' });
  await world.awake(8000, () => settled(clawd));
  world.place('bit', 'window', 400); world.place('clawd', 'window', 400);
  await ownThing(world, clawd, 'headfull');
  const { gen } = clawd;
  let asked = 0;
  assert.ok(await world.awake(15000, () => { if (clawd.atIt && clawd.aside) asked++; return !clawd.atIt; }));
  assert.ok(asked > 20 && clawd.gen === gen && Math.abs(clawd.x - 400) < S, 'it is asked in the middle of it, and finishes');
  assert.ok(await world.awake(3000, () => clawd.moving));
}));

// (An attack that carries it along ends where the pest was, whoever stands there.)
test('one whose attack on a pest ended on somebody goes beside them at once', () => screen(['frog', 'fox'], async world => {
  const all = await onePlace(world, ['frog', 'fox']), [frog, fox] = all;
  world.place('frog', 'floor', 200);
  world.runtime.commands.run(fox, g => acts.pestFight(g, fox.anchor, 'bug'));
  assert.ok(await world.awake(20000, () => fox.moving));
  assert.ok(await world.awake(20000, () => !fox.moving));
  assert.ok(Math.abs(fox.x - 800) > 5 * S);
  world.place('frog', 'window', fox.x);
  assert.ok(await world.awake(1000, () => fox.moving));
  assert.ok(await world.awake(8000, () => all.every(settled)));
  assert.ok(all.every(clear) && surfaceOf(fox) === 'window' && Math.abs(frog.x - fox.x) < 40 * S);
}));
test('one whose attack ended on nobody stays where it is, also a wide one over the end of what it stands on', () => screen(['camelia'], async world => {
  const [me] = await onePlace(world, ['camelia'], 'window', WINDOW.x1 + 6 * S), { x } = me;
  let ended = false;
  world.runtime.commands.run(me, async g => { await acts.pestFight(g, me.anchor, 'bug'); ended = true; });
  assert.ok(await world.awake(20000, () => ended));
  assert.equal(me.x, x);
}));

test('a sleeper stays and the one that is awake goes, two sleepers both stay', () => screen(['clawd', 'bit'], async world => {
  const [a, b] = await onePlace(world, ['clawd', 'bit']), sleep = me => world.runtime.commands.run(me, g => acts.sleep(g, () => false));
  world.place('clawd', 'window', 400);
  sleep(b);
  assert.ok(await world.awake(30000, () => b.sleeping));
  world.place('clawd', surfaceOf(b), b.x);
  assert.deepEqual(await whoWent(world, [a, b]), ['clawd']);
  sleep(a);
  assert.ok(await world.awake(30000, () => a.sleeping));
  world.place('clawd', surfaceOf(b), b.x);
  assert.deepEqual(await whoWent(world, [a, b], 15000), []);
}));

test('one that sleeps at a friend’s feet on purpose: neither goes, until that nap is over', () => screen(['clawd', 'loose-shadow'], async world => {
  const [friend, dusk] = await onePlace(world, ['clawd', 'loose-shadow']);
  world.place('loose-shadow', 'window', 1000);
  let wake = false;
  world.runtime.commands.run(dusk, g => acts.sleep(g, () => wake));
  assert.ok(await world.awake(30000, () => dusk.sleeping && dusk.beneath === friend));
  assert.ok(Math.abs(friend.x - dusk.x) < 8 * S);
  assert.deepEqual(await whoWent(world, [friend, dusk], 15000), []);
  wake = true;
  assert.ok(await world.awake(10000, () => settled(dusk)));
  assert.equal(dusk.beneath, null);
  assert.equal((await whoWent(world, [friend, dusk], 12000)).length, 1, 'then one of them does');
  // When the friend leaves, or the nap is cut short, they don't belong together any more.
  await world.awake(5000);
  wake = false;
  world.runtime.commands.run(dusk, g => acts.sleep(g, () => wake));
  assert.ok(await world.awake(30000, () => dusk.beneath === friend));
  world.runtime.commands.run(dusk, async () => {});
  await world.awake(500);
  assert.equal(dusk.beneath, null);
}));

test('nobody goes at Still, while Alive is off, or as a visitor', async () => {
  await screen(['clawd', 'bit'], async world => {
    for (const id of ['clawd', 'bit']) world.runtime.setCompanion(id, { activity: 'still' });
    await world.awake(2000);
    for (const id of ['clawd', 'bit']) world.place(id, 'window', 800);
    assert.deepEqual(await whoWent(world, ['clawd', 'bit'].map(world.me), 15000), []);
  });
  await screen(['clawd', 'bit'], async world => {
    await world.awake(2000);
    for (const id of ['clawd', 'bit']) world.place(id, 'window', 800);
    assert.deepEqual(await whoWent(world, ['clawd', 'bit'].map(world.me), 15000), []);
  }, { alive: false });
  // (Here for a Show me, on top of one at Still.)
  await screen(['bit', 'clawd'], async world => {
    world.runtime.setCompanion('bit', { activity: 'still' });
    await world.awake(2000);
    const [bit, clawd] = ['bit', 'clawd'].map(world.me), show = world.runtime.showMe.run('clawd', 'headfull');
    let over = 0, asked = false;
    assert.ok(await world.awake(60000, () => {
      if (clawd.anchor && !clawd.moving && world.runtime.inspect.cast.includes(clawd)) { over++; world.place('bit', surfaceOf(clawd), clawd.x); }
      asked ||= clawd.aside || bit.aside;
      return over && !world.runtime.inspect.cast.includes(clawd);
    }));
    assert.ok(over > 60 && !asked, `${over} looks`);
    assert.equal(await show, true);
  }, { options: { companions: ['bit'] } });
});

test('asked just as it is time for a nap: first it goes, then it naps, clear of the other', () => screen(['clawd', 'bit'], async world => {
  const [, b] = await onePlace(world, ['clawd', 'bit']), state = { alive: () => true, chatOpen: () => false, wakeUp: () => false };
  // (From the frame on in which it is asked.)
  let due = false;
  world.runtime.on('draw', () => { due ||= b.aside; });
  world.runtime.commands.run(b, g => acts.aliveLoop(g, { ...state, idleFor: () => (due ? 60000 : 0) }));
  assert.ok(await world.awake(60000, () => b.sleeping));
  assert.ok(b.x !== 800 && clear(b), `it sleeps at ${b.x}`);
}));

test('two on a line without room beside each other both stay', () => screen(['clawd', 'bit'], async world => {
  const all = await onePlace(world, ['clawd', 'bit'], 'line', 820);
  assert.deepEqual(await whoWent(world, all, 80000), []);
  assert.ok(all.every(me => me.x === 820 && me.alpha === 1));
}, { surfaces: [WINDOW, { id: 'line', kind: 'edge', x1: 780, x2: 860, y: 300 }] }));

test('one that falls onto a taken place steps aside there, on a seat for one both stay', () => screen(['clawd', 'bit'], async world => {
  const [a, b] = await onePlace(world, ['clawd', 'bit'], 'window', 800);
  world.place('clawd', 'floor', 800);
  world.screen.surfaces = [];
  assert.ok(await world.awake(5000, () => surfaceOf(b) === 'floor' && b.anchor && !b.moving));
  assert.ok(!clear(b), 'it falls onto the other one');
  assert.ok(await world.awake(20000, () => settled(b) && clear(b)));
  world.screen.surfaces = [{ id: 'seat', kind: 'edge', x1: 500, x2: 900, y: 500, at: 'x2' }];
  await world.play(32);
  for (const id of ['clawd', 'bit']) world.place(id, 'seat', 860);
  for (const me of [a, b]) me.staysUntil = 0;
  assert.deepEqual(await whoWent(world, [a, b], 10000), []);
}));

test('on a full screen nobody vanishes, and nobody walks to and fro', async () => {
  const ids = ['clawd', 'bit', 'duck', 'ferris', 'spider', 'anansi', 'chrome', 'santa'];
  await screen(ids, async world => {
    const all = await onePlace(world, ids, 'floor', 240), walks = new Map(ids.map(id => [id, 0])), was = new Map(), seen = new Map(ids.map(id => [id, world.now]));
    await world.awake(600000, () => {
      for (const me of all) {
        if (me.moving && !was.get(me)) walks.set(me.design.id, walks.get(me.design.id) + 1);
        was.set(me, me.moving);
        if (me.alpha > 0) seen.set(me.design.id, world.now);     // (some ways to travel take it out of sight)
        assert.ok(world.runtime.inspect.cast.includes(me) && world.now - seen.get(me.design.id) < 8000, `${me.design.id} is gone`);
      }
    });
    // (A rest here takes from 100 to 225 seconds, so there are a few trips.)
    assert.ok(Math.max(...walks.values()) <= 5, JSON.stringify([...walks]));
  }, { width: 480, height: 400, surfaces: [{ id: 'window', kind: 'edge', x1: 100, x2: 300, y: 200 }] });
});

// ---------- while the page is paused ----------
test('while a page is paused one of the two is beside the other at once, or both stay where there is no room', async () => {
  const still = createStill({ on: () => true });
  await screen(['clawd', 'bit'], async world => {
    still.attach(world.runtime);
    const all = ['clawd', 'bit'].map(world.me);
    await world.play(500);
    for (const id of ['clawd', 'bit']) world.place(id, 'window', 800);
    assert.deepEqual(await whoWent(world, all, LOOKED), [], 'nobody walks');
    assert.deepEqual([all[0].x, all[1].x !== 800, clear(all[1]), surfaceOf(all[1]), all[1].alpha], [800, true, true, 'window', 1]);
    for (const [surface, x] of [['line', 820], ['seat', 864]]) {
      for (const me of all) me.staysUntil = 0;
      for (const id of ['clawd', 'bit']) world.place(id, surface, x);
      await world.play(8000);
      assert.deepEqual(all.map(me => [me.x, surfaceOf(me), me.alpha]), [[x, surface, 1], [x, surface, 1]]);
    }
  }, { alive: false, options: { place: still.place }, surfaces: [WINDOW, { id: 'line', kind: 'edge', x1: 780, x2: 860, y: 300 }, { id: 'seat', kind: 'edge', x1: 500, x2: 900, y: 700, at: 'x2' }] });
});
