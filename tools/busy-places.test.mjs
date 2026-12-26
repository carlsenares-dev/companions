// Places a world has something of its own at (`busy`: runtime/README.md, "World provider"): nobody stays over one. One
// that is there moves on in its own way, from whatever it does by itself, but not out of a nap or a Show me.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, WINDOW } from './lib/live.mjs';
import { busyIn, visibleOn } from '../engine/world.js';
import { arrive, spotScale } from '../engine/companion.js';
import { findSpots } from '../engine/acts.js';
import { airSpot } from '../engine/wander.js';

const LOW = { id: 'low', kind: 'edge', x1: 300, x2: 1200, y: 760 };
// A world with these points, which the test can change.
const world = (surfaces = [WINDOW, LOW], floor = {}) => {
  const now = { busy: [], surfaces, floor: { x1: 0, x2: 1600, y: 880, ...floor } };
  return { now, host: { world: { snapshot: () => ({ viewport: { width: 1600, height: 900, dpr: 1 }, occluders: [], ...now }) } } };
};
// The middle of its body, however it rests there: a sitting one is four of its pixels high.
const middleOf = me => ({ x: me.x, y: me.y - 2 * me.s });
const over = (me, { x, y }) => me.anchor && !me.moving && Math.abs(me.x - x) < 9 * me.s && y < me.y && y > me.y - 8 * me.s;

test('one that rests where something is moves on within half a second, on foot, and nobody comes back there', async () => {
  const { now, host } = world(), w = await live(['clawd'], { alive: true, host });
  try {
    const me = w.me('clawd');
    await w.until(() => me.anchor && me.idle);
    const spot = middleOf(me);
    now.busy = [spot];
    // The longest step anybody could see: some go away here and come out there.
    let last = null, far = 0;
    const step = () => {
      if (last && me.alpha > 0) far = Math.max(far, Math.hypot(me.x - last.x, me.y - last.y));
      last = me.alpha > 0 ? { x: me.x, y: me.y } : null;
    };
    await w.until(() => { step(); return me.moving; }, 600);
    await w.until(() => { step(); return !me.moving; }, 20000);
    assert.ok(far < 40 * me.s / 4, `no step was longer than ${far} px`);
    let there = 0;
    for (let i = 0; i < 600; i++) { await w.play(100); if (over(me, spot)) there++; }
    assert.ok(there <= 4, `${there} tenths of a second there in the next minute`);
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
});

test('one that sits with only its legs over something stands up and stays there', async () => {
  const { now, host } = world(), w = await live(['clawd'], { host });
  try {
    const me = w.me('clawd');
    await w.until(() => me.anchor && me.idle);
    arrive(me, { ...me.anchor, rest: 'sit' });
    await w.play(200);
    assert.ok(me.bbox.b > me.y, 'its legs hang over the edge');
    const { x, y } = me;
    now.busy = [{ x, y }];                               // (the first row of a button whose top it sits on)
    let away = 0;
    for (let i = 0; i < 60; i++) { await w.play(50); if (me.moving || me.alpha < 1 || Math.abs(me.x - x) > 1) away++; }
    assert.deepEqual([away, me.anchor.rest, me.y], [0, 'stand', y]);
    assert.equal(busyIn({ ...me.bbox, b: me.y }), false);
    // As long as that is known under the edge it only stands there; once it has gone, it sits again.
    arrive(me, { ...me.anchor, rest: 'sit' });
    assert.equal(me.anchor.rest, 'stand');
    now.busy = [];
    await w.play(100);
    arrive(me, { ...me.anchor, rest: 'sit' });
    assert.equal(me.anchor.rest, 'sit');
    // Over its body it has to go, however it rests.
    now.busy = [middleOf(me)];
    await w.until(() => me.moving, 1500);
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
});

test('where it had to stand up nobody sits down again, not for a nap either', async () => {
  const { now, host } = world([WINDOW], { rest: [] }), w = await live(['clawd'], { alive: true, host });
  try {
    const me = w.me('clawd');
    await w.until(() => me.anchor?.ledge.id === 'window' && me.idle, 20000);
    const { y } = me;
    now.busy = Array.from({ length: 200 }, (_, i) => ({ x: 8 * i, y: y + 2 }));     // (all along under its edge)
    let sits = 0, was = false;
    for (let i = 0; i < 2400; i++) {                                              // two minutes, naps and walks with them
      await w.play(50);
      const is = me.anchor?.ledge.id === 'window' && !me.moving && me.pose.sit;
      if (is && !was) sits++;
      was = is;
    }
    assert.ok(sits <= 1, `it sat down ${sits} times`);
    assert.ok(me.sleeping, 'and it sleeps, standing');
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
});

test('on an edge between two pixels: the pixel the edge lies in is under one that sits, not under one that stands', async () => {
  const { now, host } = world([WINDOW, { ...LOW, y: 760.5 }]), w = await live(['clawd'], { host });
  try {
    const me = w.me('clawd');
    await w.until(() => me.anchor && me.idle);
    w.place('clawd', 'low', 700);
    arrive(me, { ...me.anchor, rest: 'sit' });
    await w.play(200);
    now.busy = [{ x: 700, y: 760 }];
    let away = 0, ups = 0, sat = true;
    for (let i = 0; i < 60; i++) {
      await w.play(50);
      if (me.moving || Math.abs(me.x - 700) > 1) away++;
      if (i % 10 === 5) arrive(me, { ...me.anchor, rest: 'sit' });       // (it tries to sit down again, as for a nap)
      const sits = me.anchor.rest === 'sit';
      if (sat && !sits) ups++;
      sat = sits;
    }
    assert.deepEqual([away, ups, me.anchor.rest, me.y], [0, 1, 'stand', 760.5]);
  } finally { await w.close(); }
});

test('what it has on or holds up for a while is not its body: a nap under something goes on', async () => {
  const { now, host } = world([WINDOW], { rest: [] }), w = await live(['clawd'], { alive: true, host });
  try {
    const me = w.me('clawd');
    await w.until(() => me.anchor?.ledge.id === 'window' && me.idle, 20000);
    const standing = me.y - (me.shapes.normal.bh + me.shapes.normal.leg + 2) * me.s;
    now.busy = Array.from({ length: 200 }, (_, i) => ({ x: 8 * i, y: Math.floor(standing) - 2 }));   // (all along, just over its head)
    let naps = 0, was = false, reached = false;
    for (let i = 0; i < 1800; i++) {                                              // a minute and a half
      await w.play(50);
      if (me.napping && !was) naps++;
      was = me.napping;
      reached ||= !!me.bbox && me.bbox.t < standing - 2;
    }
    assert.ok(reached, 'something of it was up there');
    assert.deepEqual([naps, me.sleeping, me.anchor?.ledge.id], [1, true, 'window']);
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
});

test('it leaves something it does by itself, but sleeps on', async () => {
  const { now, host } = world(), w = await live(['clawd'], { alive: true, host });
  try {
    const me = w.me('clawd');
    await w.until(() => me.napping && me.sleeping, 200000);
    now.busy = [middleOf(me)];
    await w.play(3000);
    assert.ok(me.sleeping && !me.moving, 'asleep');
    me.wakeRequest = true;
    await w.until(() => !me.sleeping, 15000);      // (a nap lasts 15 seconds at least)
    await w.until(() => me.moving, 6000);
  } finally { await w.close(); }
});

test('with nowhere else to go it fades out where it is, and is back once there is a place', async () => {
  const grid = Array.from({ length: 80 * 45 }, (_, i) => ({ x: 20 * (i % 80) + 10, y: 20 * Math.floor(i / 80) + 10 }));
  const { now, host } = world(), w = await live(['clawd'], { alive: true, host });
  try {
    await w.play(1000);
    now.busy = grid;
    const me = w.me('clawd');
    await w.until(() => me.alpha === 0, 30000);
    let seen = 0;
    for (let i = 0; i < 50; i++) { await w.play(100); if (me.alpha > 0) seen++; }
    assert.equal(seen, 0, 'it stays away');
    now.busy = [];
    await w.until(() => me.alpha === 1 && me.anchor && !me.moving, 6000);
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
});

test('a wide place with something in the middle: it goes along it when there is nothing else', async () => {
  const { now, host } = world([WINDOW], { rest: [] }), w = await live(['clawd'], { alive: true, host });
  try {
    const me = w.me('clawd');
    await w.until(() => me.anchor?.ledge.id === 'window' && me.idle);
    const spot = middleOf(me);
    now.busy = [spot];
    await w.until(() => me.moving, 700);
    await w.until(() => !me.moving && me.anchor && !over(me, spot), 40000);
    assert.equal(me.anchor.ledge.id, 'window');
  } finally { await w.close(); }
});

test('the first row and column of its box are part of it, what comes after the last ones is not, nor what they only touch', async () => {
  const { now, host } = world(), w = await live(['clawd'], { host }), box = { l: 100, r: 164, t: 484, b: 508 };
  const at = async (x, y) => { now.busy = [{ x, y }]; await w.play(100); return busyIn(box); };
  try {
    assert.equal(await at(100, 484), true);
    assert.equal(await at(163, 507), true);
    assert.equal(await at(164, 490), false);
    assert.equal(await at(120, 508), false);
    box.b = 508.4;                                // (standing on a button that begins at 508.4: its first row is 508)
    assert.equal(await at(120, 508), false);
    assert.equal(await at(120, 507), true);
  } finally { await w.close(); }
});

test('one that floats with nowhere to go fades out once, too, and is back once there is a place', async () => {
  const { now, host } = world([LOW], { rest: [[0, 1600]] }), w = await live(['spark'], { alive: true, host });
  try {
    const me = w.me('spark');
    await w.until(() => me.anchor && me.idle);
    arrive(me, airSpot(me, 800, 400));
    await w.play(300);
    Object.assign(now, { busy: [{ x: Math.round(me.x), y: Math.round(me.y - 4 * me.s) }], surfaces: [], floor: { ...now.floor, rest: [] } });
    await w.until(() => me.alpha === 0, 3000);
    const { gen } = me;
    let seen = 0;
    for (let i = 0; i < 100; i++) { await w.play(100); if (me.alpha > 0) seen++; }
    assert.deepEqual([seen, me.gen], [0, gen], 'it stays away, without starting over');
    now.surfaces = [LOW]; now.busy = [];
    await w.until(() => me.alpha === 1 && me.anchor && !me.moving, 6000);
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
});

test('one that floats and may not stay there squeezes in between two others when they leave no room: it isn\'t out of sight until one of them leaves', async () => {
  const full = { id: 'full', kind: 'edge', x1: 300, x2: 620, y: 760 };
  const { now, host } = world([full], { rest: [] }), w = await live(['spark', 'clawd', 'bit'], { host });
  try {
    w.place('clawd', 'full', 400); w.place('bit', 'full', 520);
    const me = w.me('spark');
    arrive(me, airSpot(me, 800, 400));
    await w.play(300);
    now.busy = [{ x: Math.round(me.x), y: Math.round(me.y - 4 * me.s) }];
    await w.until(() => me.anchor?.ledge.id === 'full' && !me.moving && me.alpha === 1, 15000);
    for (const id of ['clawd', 'bit']) assert.ok(Math.abs(w.me(id).x - me.x) >= 8 * me.s, `${id} at ${w.me(id).x}, and it is at ${me.x}`);
    await w.play(10000);
    assert.deepEqual([me.alpha, me.anchor.ledge.id], [1, 'full']);
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
});

test('with something under one end of an edge nobody sits anywhere along it', async () => {
  const { now, host } = world(), w = await live(['clawd'], { host });
  try {
    const me = w.me('clawd');
    await w.until(() => me.anchor && me.idle);
    const { ledge } = findSpots(me, { filter: l => l.id === LOW.id })[0].spot, { x1, x2, y } = ledge.geom();
    const at = side => ({ ledge, dx: side === 'left' ? 60 : x2 - x1 - 60, rest: 'sit' });
    now.busy = [{ x: x2 - 60, y: y + 1 }];
    await w.play(100);
    for (const side of ['left', 'right']) { arrive(me, at(side)); assert.equal(me.anchor.rest, 'stand', side); }
    now.busy = [];
    await w.play(100);
    arrive(me, at('left'));
    assert.equal(me.anchor.rest, 'sit');
  } finally { await w.close(); }
});

test('a big one chooses no place where it is hidden at its own size, nor a small one leaves out one where it is not', async () => {
  const cover = { id: 'cover', z: 9, l: 0, r: 1600, t: 0, b: 0 }, { now, host } = world([{ ...LOW, z: 1 }], { rest: [] });
  now.occluders = [cover];
  const w = await live(['clawd'], { host });
  try {
    const me = w.me('clawd');
    await w.until(() => me.anchor && me.idle);
    // Its head at the usual size is just free of what hangs over the edge.
    cover.b = LOW.y - 7 * me.s - 2;
    for (const [size, some] of [[0, true], [2, false], [-1, true]]) {
      me.size = size;
      await w.play(100);
      const found = findSpots(me).filter(c => c.spot.ledge.kind === 'edge');
      assert.equal(found.length > 0, some, `size ${size}`);
      for (const c of found) assert.ok(visibleOn(c.spot.ledge, c.x, c.y, spotScale(me, c.spot)), `size ${size}`);
    }
  } finally { await w.close(); }
});
