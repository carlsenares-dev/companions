// Behind a window, on one that moves: where the host's windows lie over each other and somebody drags one of them, as the desktop tells it, with the
// windows and their edges where they will be in a moment (desktop/app/ahead.js).   node --test tools/covered-moving.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { edgesOf } from './lib/cut-edges.mjs';
import { createAhead } from '../desktop/app/ahead.js';
import { arrive } from '../engine/companion.js';
import { discoverLedges, surfaceBelow, FLOOR } from '../engine/world.js';
import { travelTo } from '../engine/travel.js';
import { unseen } from '../engine/cover.js';

const W = 1200, H = 800, FRAME = 33;
const OWN = { id: 'own', z: 1, l: 100, t: 400, r: 1000, b: 700 }, COVER = { id: 'cover', z: 5, l: 300, t: 150, r: 700, b: 760 };
const by = (w, x, y = 0) => ({ ...w, l: w.l + x, r: w.r + x, t: w.t + y, b: w.b + y });
const clipped = w => ({ ...w, l: Math.max(0, w.l), t: Math.max(0, w.t), r: Math.min(W, w.r), b: Math.min(H, w.b) });
const meet = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.01 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.01;

// step(...windows) is a frame with these on the desk. `drawn` is told after each.
async function desk({ windows = [OWN, COVER], ids = ['bit'], notch = null, layered = true }, job) {
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), options: { gatherings: 'never', alive: false, companions: ids } });
  const ahead = createAhead(() => 1), me = live.all[ids[0]];
  let now = 0, on = [];
  const show = (...list) => {
    if (list.length) on = list;
    const world = { viewport: { width: W, height: H }, layered, floor: { x1: 0, x2: W, y: 790, z: 90 }, occluders: on.map(clipped).filter(w => w.r > w.l && w.b > w.t),
      surfaces: on.filter(w => w.t >= 0).flatMap(w => edgesOf(w, { W, notch })) };
    Object.assign(live.screen, ahead(world, now += FRAME).world);
  };
  const step = async (...list) => { show(...list); await live.step(); };
  const spotAt = (id, x) => { const ledge = discoverLedges().find(l => l.ownerId === id && x >= l.geom().x1 && x <= l.geom().x2); return { ledge, dx: x - ledge.geom().x1, rest: 'stand' }; };
  const put = (who, id, x) => live.runtime.commands.run(who, async () => arrive(who, spotAt(id, x)));
  const inside = box => live.canvas.ctx.marks.filter(m => meet(m, box)).length;
  // As it is drawn: behind these windows, and nothing of it where they are now or will be.
  const isBehind = (what, ...ids) => {
    assert.deepEqual(me.behind, ids, what);
    for (const w of live.screen.occluders) if (ids.includes(w.id)) assert.equal(inside(w.ahead ?? w), 0, `${what}: nothing of it on ${w.id}`);
  };
  try {
    live.canvas.ctx.marks = [];
    for (let i = 0; i < 4; i++) await step(...windows);
    const rest = async (who, id, x) => { put(who, id, x); for (let i = 0; i < 12; i++) await step(); assert.deepEqual([who.anchor?.ledge.ownerId, who.x], [id, x]); };
    if (windows.some(w => w.id === 'own')) await rest(me, 'own', 500);
    await job({ ...live, me, step, put, rest, spotAt, inside, isBehind });
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
}

const WAYS = { 'over the side of the screen': k => [-3 * k, 0], 'up and down': k => [0, Math.round(90 * Math.sin(k / 6))], 'to and fro and up and down, fast': k => [Math.round(90 * Math.sin(k / 3)), Math.round(120 * Math.sin(k / 4))] };
for (const [way, at] of Object.entries(WAYS)) for (const notch of [null, [440, 100, 560]]) {
  const where = `${way}${notch ? ', its edge in pieces below a camera' : ''}`;
  test(`standing on a window that is dragged ${where}, it stays behind the other one, and on its place`, () => desk({ notch }, async ({ me, step, isBehind, screen }) => {
    isBehind('before', 'cover');
    for (let k = 1; k <= 60; k++) {
      await step(by(OWN, ...at(k)), by(COVER, ...at(k)));
      const edge = screen.surfaces.find(e => e.ownerId === 'own');
      isBehind(`step ${k}`, 'cover');
      assert.ok(Math.abs(me.y - edge.y) < 0.01 && Math.abs(me.x - (edge.from ?? edge.x1) - 396) < 0.01, `step ${k}: at ${me.x}, ${me.y}`);
    }
  }));

  test(`walking along a window that is dragged ${where}, it is behind the other one all the way, and so is what it does next`, () => desk({ notch }, async ({ me, step, isBehind, runtime, spotAt }) => {
    const walks = x => runtime.commands.run(me, g => travelTo(spotAt('own', x), g, 'walk'));
    let along = 0;
    walks(640);
    for (let k = 1; k <= 90; k++) {
      if (k === 45) walks(me.x - 100);                           // (it is asked for something else on the way: it stops where it is, and doesn't fall)
      await step(by(OWN, ...at(k)), COVER);
      isBehind(`step ${k}`, 'cover');
      along += !!me.moving;
      assert.ok(!me.fall && me.y < 600, `step ${k}: still up there`);
    }
    assert.ok(along > 40, `${along} steps on its way`);
  }));
}

test('the window in front is dragged: it is cut off there up to where that will be, and in front of nothing else', () => desk({}, async ({ me, step, isBehind, inside }) => {
  const seen = [];
  for (let k = 1; k <= 40; k++) { await step(OWN, by(COVER, 14 * k)); isBehind(`step ${k}`, 'cover'); seen.push(!unseen(me)); }
  assert.deepEqual([seen[0], seen.at(-1)], [false, true]);
  assert.ok(inside({ l: 0, t: 0, r: W, b: H }) > 5);
}));

test('its window is dragged off the top of the screen: it comes out behind the other one, never over it before it was clear of it', () => desk({}, async ({ me, step, isBehind }) => {
  let clear = false;
  for (let k = 1; k <= 400 && !(k > 30 && me.anchor && !me.moving); k++) {
    await step(by(OWN, 0, Math.max(-420, -30 * k)), COVER);
    if (me.behind.length) { assert.ok(!clear, `step ${k}: not behind it again`); isBehind(`step ${k}`, 'cover'); } else clear = true;
  }
  assert.ok(clear && !me.moving && !unseen(me), 'it can be seen where it is now');
  assert.notEqual(me.anchor.ledge.ownerId, 'own');
}));

test('its window is closed while somebody drags it: it falls down behind the other one', () => desk({ windows: [OWN, { ...COVER, b: 560 }] }, async ({ me, step, isBehind }) => {
  const cover = { ...COVER, b: 560 };
  for (let k = 1; k <= 8; k++) await step(by(OWN, 5 * k, 8 * k), cover);
  await step(cover);
  let behind = 0, clear = false;
  for (let k = 0; k < 300 && !(me.anchor && !me.moving); k++) {
    if (me.behind.length) { assert.ok(!clear); isBehind(`fall ${k}`, 'cover'); behind++; } else clear = true;
    await step(cover);
  }
  assert.ok(behind > 2 && clear && me.anchor.ledge === FLOOR);
}));

test('falling behind a window, one that comes under it catches it where it shows there, and not where a window covers that', () => desk({ windows: [OWN, { ...COVER, b: 700 }] }, async ({ me, step, isBehind }) => {
  const cover = { ...COVER, b: 700 };
  await step(cover);
  let fell = 0;
  // (`mid` lies behind the window as well: its edge isn't seen there.)
  for (let k = 0; k < 300 && !(me.anchor && !me.moving); k++) { await step(cover, { id: 'mid', z: 2, l: Math.min(200, -900 + 200 * k), t: 600, r: Math.min(1100, 200 * k), b: 780 }); fell = Math.max(fell, me.y); if (me.behind.length) isBehind(`fall ${k}`, 'cover'); }
  assert.ok(me.anchor.ledge === FLOOR && fell > 780, `it is on ${me.anchor.ledge.ownerId ?? 'the floor'}`);
}));

test('nor does it where a window is in front of that, but one that shows there does, and it stays behind the others until it is clear of them', () => desk({ windows: [OWN, { ...COVER, b: 700 }] }, async ({ me, step, isBehind }) => {
  const cover = { ...COVER, b: 700 };
  await step(cover);
  for (let k = 0; k < 300 && !(me.anchor && !me.moving); k++) { await step(cover, { id: 'mid', z: 7, l: Math.min(200, -900 + 200 * k), t: 600, r: Math.min(1100, 200 * k), b: 780 }); if (me.behind.length) isBehind(`fall ${k}`, 'cover'); }
  assert.deepEqual([me.anchor.ledge.ownerId, me.y], ['mid', 600]);
  isBehind('on it', 'cover');
}));

test('a covered place catches nobody, also where somebody is in it', () => desk({ ids: ['bit', 'clawd'] }, async ({ me, all, step, rest }) => {
  const { clawd } = all, front = { id: 'front', z: 9, l: 350, t: 300, r: 650, b: 340 };
  await step(OWN, COVER, front); await step();
  await rest(clawd, 'front', me.x);
  assert.equal(surfaceBelow(me.x, me.y - 1).ledge.ownerId, 'own');
  for (let k = 0; k < 300 && !(k && clawd.anchor && !clawd.moving); k++) await step(OWN, COVER);
  assert.ok(clawd.anchor.ledge === FLOOR && clawd.x === me.x, 'it goes past it, down to the floor');
  assert.ok(me.anchor.ledge.ownerId === 'own' && unseen(me));
}));
