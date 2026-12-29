// Text and controls kept free (engine/occupied.js, engine/keep-free.js, runtime/keep-free.js): where a host's world says `keepFree`, nobody stays over a window's
// content, a desktop icon or anything else the world tells of, but where the world says it is free.   node --test tools/keep-free.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { arrive, bodyAt } from '../engine/companion.js';
import { chooseSpot, findSpots, isOver, restless } from '../engine/acts.js';
import { clear } from '../engine/keep-free.js';
import { calm } from '../engine/occupied.js';
import { busyIn, discoverLedges, FLOOR, floorFree, floorRest, floorStretches, refreshWorld, restsOnFloor } from '../engine/world.js';
import { hangSpot } from '../engine/abilities/hang.js';

const W = 1600, H = 900, FLOOR_Y = 880, FRONT = 90;                              // the floor lies in front of every window
const win = (id, z, l, t, r, b, more = {}) => ({ id, z, l, t, r, b, ...more });
const topOf = ({ id, l, t, r }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t, weight: 2 });
// A line inside a window with this much room above it, as the desktop app tells of one.
const line = (owner, name, x1, x2, y, room, more = {}) => ({ id: `${owner}:${name}:top`, ownerId: owner, kind: 'edge', x1, x2, y, weight: 1, room, ...more });
const MAX = win('max', 1, 0, 0, W, H);

// A desktop that changes only when the test shows another one: between two changes a host gives the same world.
function desk(windows = [], { places = [], icons = [], over = [], keepFree = true, tops = true, ...more } = {}) {
  const made = (list, now = {}) => ({ viewport: { width: W, height: H, dpr: 1 }, layered: true, ceiling: 24, floor: { x1: 0, x2: W, y: FLOOR_Y, z: FRONT, weight: 0.6 },
    surfaces: [...(tops ? list.filter(w => w.walkable !== false && w.t > 60).map(topOf) : []), ...(now.places ?? places)], occluders: list, over: now.over ?? over, icons: now.icons ?? icons, keepFree: now.keepFree ?? keepFree, ...more });
  const it = { world: made(windows), show(list, now) { it.world = made(list, now); } };
  return Object.assign(it, { host: { world: { snapshot: () => it.world } } });
}

// What the body of one at rest is over, looked at point by point: the frontmost thing at each that isn't in front of what it is on, or a palette.
function coveredBy(me, { occluders, icons, over }) {
  const a = me.anchor, on = a.base ?? a.ledge.base ?? a.ledge, inFront = on.id === 'floor' || ['chair', 'bed', 'air'].includes(on.kind);
  if (a.ledge.kind === 'top') return null;
  const z = inFront ? FRONT : occluders.find(w => w.id === on.ownerId)?.z ?? 0, g = inFront ? {} : on.geom(), box = bodyAt(me, me.x, me.y, me.s, a.rest);
  const within = (q, x, y) => x > q.l && x < q.r && y > q.t && y < q.b;
  for (let x = box.l + 2; x < box.r - 2; x += 2) for (let y = box.t + 2; y < box.b - 2; y += 2) {
    if (occluders.some(w => w.z > z && within(w, x, y))) continue;                 // (hidden there itself)
    const under = [...occluders, ...icons.filter(q => q.id !== on.id), ...over.map(q => ({ ...q, z: Infinity }))].filter(q => within(q, x, y));
    const free = g.room != null && x > g.x1 - 1 && x < g.x2 + 1 && y > g.y - g.room - 1 && y < g.y + 3 * me.s + 1;
    const front = under.sort((p, q) => (q.z ?? 0) - (p.z ?? 0))[0];
    if (front && !(front.id === on.ownerId && free)) return front.id ?? 'over';
  }
  return null;
}
const rests = me => !!me.anchor && !me.moving && !me.held && me.alpha === 1;
const settled = me => rests(me) && me.idle !== false;

async function scene(ids, d, job, more = {}) {
  const w = await live(ids, { host: d.host, ...more });
  try { await job(w, w.me(ids[0])); assert.deepEqual(w.errors, []); } finally { await w.close(); }
}
// How often it is seen to go or come, and how often it sets off, in this many ms.
async function watch(w, me, ms) {
  const saw = { fades: 0, back: 0, trips: 0 };
  let shown = me.alpha > 0, moving = me.moving;
  for (const end = w.now + ms; w.now < end;) {
    await w.play(16);
    if (shown && me.alpha === 0) { shown = false; saw.fades++; } else if (!shown && me.alpha > 0) { shown = true; saw.back++; }
    if (me.moving && !moving) saw.trips++;
    moving = me.moving;
  }
  return saw;
}

// ---------- what counts as occupied ----------
const BACK = win('back', 1, 200, 100, 1400, 800), SMALL = win('small', 2, 500, 400, 1100, 700);

test('a window behind the one it stands on is under it, the desktop beside it is not', () => scene(['clawd'], desk([BACK, win('small', 2, 500, 400, 1590, 700)]), async (w, me) => {
  w.place('clawd', 'small:top', 700);
  assert.equal(isOver(me), true, 'over the window behind');
  w.place('clawd', 'small:top', 1500);
  assert.equal(isOver(me), false, 'over the desktop');
  w.place('clawd', 'back:top', 700);
  assert.equal(isOver(me), false, 'on the top of the one behind');
}));

test('on the floor: a window that comes down to it is under a companion there, one that ends above its head is not', async () => {
  const d = desk([win('low', 1, 100, 200, 700, 895), win('high', 2, 900, 200, 1500, 700)]);
  await scene(['clawd'], d, async (w, me) => {
    w.place('clawd', 'floor', 400); assert.equal(isOver(me), true);
    w.place('clawd', 'floor', 1200); assert.equal(isOver(me), false);
    w.place('clawd', 'floor', 800); assert.equal(isOver(me), false, 'between them');
    assert.equal(floorRest(), null, 'what the host says of the floor itself stays what it was');
    assert.deepEqual(floorFree().map(([a, b]) => [Math.round(a), Math.round(b)]), [[0, 100], [700, W]]);
  });
});

test('inside an app only room that the world tells of is free, and only for whoever is on that place', async () => {
  const room = 100, d = desk([win('app', 1, 100, 100, 1500, 800)], { places: [line('app', 'free', 300, 900, 500, room), line('app', 'low', 300, 900, 700, 12), line('app', 'unknown', 1000, 1400, 500, undefined)] });
  await scene(['clawd'], d, async (w, me) => {
    w.place('clawd', 'app:free:top', 600); assert.equal(isOver(me), false);
    w.place('clawd', 'app:low:top', 600); assert.equal(isOver(me), true, 'its head is over what is above that');
    w.place('clawd', 'app:unknown:top', 1200); assert.equal(isOver(me), true, 'nobody knows of any room there');
    const ledge = discoverLedges().find(l => l.id === 'app:free:top'), other = discoverLedges().find(l => l.id === 'app:low:top'), body = bodyAt(me, 600, 500);
    assert.deepEqual([busyIn(body, ledge), busyIn(body, other), busyIn(body, FLOOR), busyIn(body)], [false, true, true, true]);
    const { l, r } = body;
    assert.equal(busyIn({ ...body, l: l - 400, r: r - 400 }, ledge), true, 'beside the end of the free line');
  });
});

test('one that sits hangs its legs over what is under an edge: it stands there', async () => {
  const places = more => [line('app', 'free', 300, 900, 500, 100, more)];
  for (const [more, how] of [[{}, 'sit'], [{ sit: false }, 'stand']]) {
    await scene(['clawd'], desk([win('app', 1, 100, 100, 1500, 800)], { places: places(more) }), async (w, me) => {
      const ledge = discoverLedges().find(l => l.id === 'app:free:top');
      arrive(me, { ledge, dx: 300, rest: 'sit' });
      assert.equal(me.anchor.rest, how);
      await w.play(3000);
      assert.deepEqual([isOver(me), Math.round(me.x), me.anchor.ledge.id], [false, 600, 'app:free:top']);
    });
  }
  // On the top of a window its legs are over that window.
  await scene(['clawd'], desk([SMALL]), async (w, me) => {
    const ledge = discoverLedges().find(l => l.id === 'small:top');
    arrive(me, { ledge, dx: 300, rest: 'sit' });
    await w.play(1000);
    assert.deepEqual([me.anchor.rest, isOver(me), me.anchor.ledge.id], ['stand', false, 'small:top']);
  });
});

test('icons and widgets count, also those nobody may use, but for the one it is on', async () => {
  const icon = (n, l, t) => ({ id: `desktop:${n}:top`, l, t, r: l + 80, b: t + 80 }), icons = [icon('a', 200, 400), icon('b', 200, 340), icon('c', 600, 400)];
  const places = [icons[0], icons[2]].map(q => ({ id: q.id, ownerId: 'desktop', kind: 'edge', x1: q.l, x2: q.r, y: q.t, weight: 1, room: 60 }));
  const widget = win('widget', 0, 1000, 400, 1300, 600), d = desk([widget, win('desktop', 0, 0, 0, 0, 0)], { places, icons, tops: false });
  d.world.surfaces.push(topOf(widget));
  await scene(['clawd'], d, async (w, me) => {
    w.place('clawd', 'desktop:a:top', 240); assert.equal(isOver(me), true, 'the one above it is under its body');
    w.place('clawd', 'desktop:c:top', 640); assert.equal(isOver(me), false);
    const on = id => discoverLedges().find(l => l.id === id);
    arrive(me, { ledge: on('desktop:c:top'), dx: 40, rest: 'sit' }); assert.equal(isOver(me), false, 'its legs hang over its own icon');
    arrive(me, { ledge: on('widget:top'), dx: 150, rest: 'sit' }); assert.equal(isOver(me), false, 'and over its own widget');
    assert.equal(busyIn(bodyAt(me, 1150, 500), FLOOR), true, 'a widget is under one that is on something else');
    assert.equal(busyIn({ l: 610, r: 650, t: 410, b: 440 }), true, 'and an icon under one in the air');
  });
});

test('a palette in front of all windows counts, the strip of a Dock does not', () => scene(['clawd'], desk([win('taskbar:1', 5, 0, 800, W, H, { cuts: false })], { over: [{ l: 700, t: 820, r: 900, b: 895 }] }), async (w, me) => {
  w.place('clawd', 'floor', 300); assert.equal(isOver(me), false);
  w.place('clawd', 'floor', 800); assert.equal(isOver(me), true);
}));

test('inside an app a palette over the free room of a place is under whoever is there, what is behind the app is not', async () => {
  const app = win('app', 2, 100, 100, 1500, 800), palette = { l: 700, t: 420, r: 860, b: 496 };
  const d = desk([win('behind', 1, 200, 300, 1000, 700), app], { places: [line('app', 'free', 300, 900, 500, 100)], over: [palette] });
  await scene(['clawd'], d, async (w, me) => {
    w.place('clawd', 'app:free:top', 450); assert.equal(isOver(me), false, 'beside the palette, whatever is behind the app');
    w.place('clawd', 'app:free:top', 780); assert.equal(isOver(me), true, 'over the palette');
    await w.until(() => settled(me) && coveredBy(me, d.world) === null, 30000);
    assert.equal(me.anchor.ledge.id, 'app:free:top');
    assert.ok(bodyAt(me, me.x, me.y).r <= palette.l + 1, `it is at ${me.x}`);
    assert.equal((await watch(w, me, 5000)).trips, 0);
  });
});

test('up in the air it hovers over free desktop only', () => scene(['spark'], desk([BACK]), async () => {
  assert.equal(busyIn({ l: 700, r: 740, t: 300, b: 340 }), true);
  assert.equal(busyIn({ l: 100, r: 140, t: 300, b: 340 }), false);
}));

test('nobody hangs over what is behind the window it would hang from', async () => {
  // The lower end of one window over another, and one that has the desktop below it.
  const under = ({ id, z, l, r, b }) => ({ id: `${id}:bottom`, ownerId: id, x1: l + 4, x2: r - 4, y: b, z });
  const over = win('over', 2, 300, 100, 900, 400), behind = win('behind', 1, 200, 90, 1000, 800), alone = win('alone', 3, 1100, 100, 1500, 400);
  for (const [windows, some] of [[[over, behind], false], [[over, behind, alone], true]]) {
    await scene(['clawd'], desk(windows, { undersides: windows.filter(w => w.id !== 'behind').map(under) }), async (w, me) => {
      for (let i = 0; i < 30; i++) {
        const spot = hangSpot(me);
        assert.equal(!!spot, some);
        if (spot) assert.equal(spot.ledge.ownerId, 'alone');
      }
    });
  }
});

// ---------- where there is room ----------
test('it finds the one gap there is, and every place it takes is free', async () => {
  // Two windows down to the floor with 90 px between them, and nothing to stand on but the floor.
  const windows = [win('left', 1, 0, 30, 1000, 895, { walkable: false }), win('right', 2, 1090, 30, W, 895, { walkable: false })];
  await scene(['clawd'], desk(windows), async (w, me) => {
    for (let i = 0; i < 100; i++) {
      const spot = chooseSpot(me, { lean: false });
      assert.ok(spot, `found (${i})`);
      const x = FLOOR.geom().x1 + spot.dx, { l, r } = bodyAt(me, x, FLOOR_Y);
      assert.ok(l >= 999 && r <= 1091, `${l} to ${r}`);
    }
    const [[a, b], ...more] = clear(me, FLOOR, FLOOR_Y, me.s, 50, W - 50);
    assert.equal(more.length, 0);
    assert.ok(a > 1000 && b < 1090 && a <= b);
    refreshWorld();
    assert.ok(findSpots(me).every(c => c.x > 1000 && c.x < 1090));
  });
});

// ---------- what they do ----------
test('one over something goes to a free place, and stays there', () => scene(['clawd'], desk([BACK, SMALL]), async (w, me) => {
  w.place('clawd', 'small:top', 800);
  await w.until(() => me.moving, 1500);
  await w.until(() => settled(me), 30000);
  assert.equal(coveredBy(me, { occluders: [BACK, SMALL], icons: [], over: [] }), null);
  const { x } = me, saw = await watch(w, me, 20000);
  assert.deepEqual([saw, me.x], [{ fades: 0, back: 0, trips: 0 }, x]);
}));

test('off a window that opened behind it one walks twice as fast as on a walk of its own choice', async () => {
  const d = desk([], { tops: false });
  await scene(['clawd'], d, async (w, me) => {
    w.place('clawd', 'floor', 1500);
    await w.until(() => settled(me), 5000);
    d.show([win('right', 1, 1000, 360, W, 895)]);
    await w.until(() => me.moving, 5000);
    assert.equal(me.hurry, true);
    const x = me.x, from = w.now;
    await w.until(() => settled(me), 30000);
    const far = x - me.x, pace = far / (w.now - from) * 1000 / me.s;
    assert.ok(far > 500, `it went ${far} px`);
    assert.ok(pace > 20, `${pace.toFixed(1)} of its pixels a second, 12 at its usual walk`);
    assert.equal(me.hurry, false);
  });
});

test('put down over something, it goes by itself to what is free nearest to there', async () => {
  // Free are the tops of both windows (`near` and `far`), and nothing else.
  const near = win('near', 2, 100, 300, 700, 895), far = win('far', 1, 700, 120, W, 895), d = desk([near, far]);
  await scene(['clawd'], d, async (w, me) => {
    for (const [x, on] of [[400, 'near:top'], [1200, 'far:top']]) {
      w.place('clawd', 'floor', x === 400 ? 60 : 50);
      await w.play(100);
      const drop = w.pickUp('clawd');
      w.send({ type: 'move', pointerId: 1, x, y: 500 });
      await w.play(600);
      drop();
      await w.until(() => settled(me) && !isOver(me), 40000);
      assert.equal(me.anchor.ledge.id, on);
      const saw = await watch(w, me, 8000);
      assert.deepEqual([saw.fades, saw.trips, isOver(me)], [0, 0, false]);
    }
  });
});

test('put down where it covers nothing, it stays', () => scene(['clawd'], desk([win('low', 1, 100, 200, 700, 895)]), async (w, me) => {
  w.place('clawd', 'floor', 1000);
  await w.play(100);
  const drop = w.pickUp('clawd');
  w.send({ type: 'move', pointerId: 1, x: 1300, y: 700 });
  await w.play(600);
  drop();
  await w.until(() => settled(me), 20000);
  assert.ok(Math.abs(me.x - 1300) < 60, `it is at ${me.x}`);
  assert.equal((await watch(w, me, 5000)).trips, 0);
}));

test('nowhere to stay: it fades out once, stays one of those on screen, and is back once there is a place', async () => {
  const d = desk([SMALL]);
  await scene(['clawd', 'bit'], d, async (w, me) => {
    const other = w.me('bit');
    await w.until(() => settled(me) && settled(other), 20000);
    d.show([MAX]);
    await w.until(() => me.alpha === 0 && other.alpha === 0, 20000);
    const onScreen = () => w.runtime.getOptions().companions;
    assert.deepEqual([onScreen(), w.runtime.inspect.cast.length], [['clawd', 'bit'], 2]);
    assert.deepEqual(await watch(w, me, 30000), { fades: 0, back: 0, trips: 0 }, 'nobody sees anything of it');
    // Something else changes, and there is still no place.
    d.show([MAX, win('more', 2, 300, 300, 800, 700)]);
    assert.deepEqual(await watch(w, me, 10000), { fades: 0, back: 0, trips: 0 });
    d.show([SMALL]);
    const saw = await watch(w, me, 6000);
    assert.deepEqual([saw.fades, saw.back], [0, 1]);
    for (const who of [me, other]) assert.deepEqual([who.alpha, who.atHome, isOver(who)], [1, false, false]);
    assert.ok(Math.abs(me.x - other.x) > 8 * me.s || me.anchor.ledge.id !== other.anchor.ledge.id, 'not one over the other');
  });
});

test('one held in the only gap there is keeps it taken: once that one is somewhere else, still in the hand, or gone, whoever is out of sight comes', async () => {
  // Two windows down to the floor with 90 px between them.
  const gap = [win('left', 1, 0, 30, 1000, 895, { walkable: false }), win('right', 2, 1090, 30, W, 895, { walkable: false })];
  for (const how of ['elsewhere', 'gone']) {
    const d = desk([]);
    await scene(['clawd', 'bit'], d, async (w, me) => {
      const other = w.me('bit'), { bh, leg } = other.shapes.normal, hold = (x, y) => w.send({ type: 'move', pointerId: 1, x, y: y - (bh + leg) * other.s });
      w.place('clawd', 'floor', 400); w.place('bit', 'floor', 1045);
      await w.play(500);
      w.pickUp('bit');
      hold(1045, FLOOR_Y);
      await w.play(500);
      assert.deepEqual([other.held, Math.round(other.x), Math.round(other.y)], [true, 1045, FLOOR_Y]);
      d.show(gap);
      await w.until(() => me.alpha === 0, 10000);
      assert.deepEqual(await watch(w, me, 6000), { fades: 0, back: 0, trips: 0 }, 'no place while it is held there');
      if (how === 'gone') w.runtime.setOnScreen('bit', false); else hold(300, 300);
      await w.until(() => me.alpha === 1 && rests(me), 6000);
      assert.ok(me.x > 1000 && me.x < 1090, `it is at ${me.x}`);
      assert.equal(!!other.held, how === 'elsewhere');
    });
  }
});

test('several out of sight look for a place one after the other, not all in one frame', async () => {
  const d = desk([]), ids = ['clawd', 'bit', 'spark', 'cat'];
  await scene(ids, d, async w => {
    const all = ids.map(id => w.me(id)), came = new Map();
    ids.forEach((id, i) => w.place(id, 'floor', 200 + 350 * i));
    await w.play(500);
    d.show([MAX]);
    await w.until(() => all.every(o => o.atHome && o.alpha === 0), 20000);
    await w.play(3000);
    d.show([]);
    for (const end = w.now + 8000; w.now < end;) { await w.play(16); for (const o of all) if (!came.has(o) && o.alpha > 0) came.set(o, w.now); }
    assert.equal(came.size, ids.length, 'everybody is back');
    assert.equal(new Set(came.values()).size, ids.length, `each in a frame of its own: ${[...came.values()]}`);
  });
});

test('what it covers goes while it fades out, or the switch is put off: it is there again at once, where it was', async () => {
  for (const [what, ...now] of [['closed', []], ['off', [MAX], { keepFree: false }]]) {
    const d = desk([]);
    await scene(['clawd'], d, async (w, me) => {
      w.place('clawd', 'floor', 800);
      await w.play(1000);
      d.show([MAX]);
      await w.until(() => me.alpha < 0.6, 6000);
      assert.ok(me.alpha > 0, 'in the middle of it');
      d.show(...now);
      let away = 0;
      for (let i = 0; i < 65; i++) { await w.play(16); if (me.atHome) away++; }
      assert.deepEqual([away, me.alpha, me.x, me.anchor?.ledge.id], [0, 1, 800, 'floor'], what);
      assert.deepEqual(await watch(w, me, 3000), { fades: 0, back: 0, trips: 0 }, what);
    });
  }
});

test('one that lives its own life, too: it does nothing while there is no place', async () => {
  const d = desk([SMALL]);
  await scene(['clawd'], d, async (w, me) => {
    d.show([MAX]);
    await w.until(() => me.alpha === 0, 60000);
    assert.deepEqual(await watch(w, me, 120000), { fades: 0, back: 0, trips: 0 });
    d.show([]);
    await w.until(() => me.alpha === 1, 6000);
    assert.equal(isOver(me), false);
  }, { alive: true });
});

test('with no place at the start it is out of sight from the start', async () => {
  const d = desk([MAX]);
  await scene(['clawd'], d, async (w, me) => {
    let most = 0;
    for (let i = 0; i < 300; i++) { await w.play(16); most = Math.max(most, me.alpha); }
    assert.deepEqual([most, w.runtime.getOptions().companions], [0, ['clawd']]);
    d.show([SMALL]);
    await w.until(() => me.alpha === 1 && rests(me), 6000);
    assert.equal(isOver(me), false);
  });
});

test('the switch: with it on they go off what they are over, with it off one that is away comes back', async () => {
  const d = desk([MAX], { keepFree: false });
  await scene(['clawd'], d, async (w, me) => {
    w.place('clawd', 'floor', 800);
    assert.deepEqual([(await watch(w, me, 5000)).trips, isOver(me), me.alpha], [0, false, 1]);
    d.show([MAX], { keepFree: true });
    await w.until(() => me.alpha === 0, 4000);
    d.show([MAX], { keepFree: false });
    await w.until(() => me.alpha === 1 && rests(me), 6000);
    assert.equal(floorFree(), null);
  });
});

test('a window that is moved across it sets off nothing, and one that stays there a single trip', async () => {
  const d = desk([]);
  await scene(['clawd'], d, async (w, me) => {
    w.place('clawd', 'floor', 800);
    await w.play(1000);
    for (let l = -500; l < 1700; l += 10) {                                  // (over it for about a second of these four)
      d.show([win('low', 1, l, 300, l + 500, 895)]);
      await w.play(16);
      assert.ok(!me.moving && me.alpha === 1, `at ${l}`);
    }
    d.show([]);
    assert.equal((await watch(w, me, 3000)).trips, 0);
    d.show([win('low', 1, 500, 300, 1100, 895)]);
    const saw = await watch(w, me, 15000);
    assert.deepEqual([saw.trips > 0, saw.fades, isOver(me)], [true, 0, false]);
    assert.deepEqual(await watch(w, me, 10000), { fades: 0, back: 0, trips: 0 });
  });
});

test('a place inside an app that is gone for a moment, as while it is read again, sets off nothing', async () => {
  const app = win('app', 1, 0, 0, W, H), places = [line('app', 'free', 300, 900, 500, 100)], d = desk([app], { places });
  await scene(['clawd'], d, async (w, me) => {
    w.place('clawd', 'app:free:top', 600);
    await w.play(1000);
    for (let i = 0; i < 5; i++) {
      d.show([app], { places: [{ ...places[0], x2: 605 }] });
      await w.play(300);
      d.show([app], { places });
      await w.play(300);
      assert.ok(!me.moving && me.alpha === 1 && me.anchor?.ledge.id === 'app:free:top', `look ${i}`);
    }
    assert.equal(Math.round(me.x), 600);
  });
});

test('a place the world isn\'t sure of for a while is left after some seconds, not at once, and nobody else goes there', async () => {
  const app = win('app', 1, 0, 0, W, H), sure = line('app', 'free', 300, 900, 500, 100), unsure = { ...sure, byHand: true, weight: 0 };
  const d = desk([app], { places: [sure, line('app', 'other', 1000, 1500, 500, 100)] });
  await scene(['clawd'], d, async (w, me) => {
    const now = own => ({ places: [own, line('app', 'other', 1000, 1500, 500, 100)] });
    w.place('clawd', 'app:free:top', 600);
    await w.play(1000);
    d.show([app], now(unsure));
    assert.equal((await watch(w, me, 2000)).trips, 0);
    d.show([app], now(sure));
    assert.equal((await watch(w, me, 4000)).trips, 0);
    d.show([app], now(unsure));
    await w.until(() => me.moving, 4000);
    await w.until(() => settled(me), 30000);
    assert.equal(me.anchor.ledge.id, 'app:other:top');
    assert.ok(findSpots(me).every(c => c.spot.ledge.id !== 'app:free:top'));
  });
});

test('a window that never stops moving keeps it over text for some seconds, not for good', async () => {
  const d = desk([]);
  await scene(['clawd'], d, async (w, me) => {
    w.place('clawd', 'floor', 800);
    await w.play(500);
    const from = w.now;
    for (let i = 0; !me.moving && w.now - from < 20000; i++) { d.show([win('low', 1, 500 + (i % 9), 300, 1100, 895)]); await w.play(50); assert.equal(calm(), false); }
    assert.ok(w.now - from > 8000 && w.now - from < 13000, `after ${w.now - from} ms`);
  });
});

test('a nap goes on over what comes under it, and it goes once it is awake, whether anybody is at the computer or not', async () => {
  const d = desk([]);
  await scene(['clawd'], d, async (w, me) => {
    const asleep = () => me.napping && me.sleeping;
    // A window comes under it in its sleep, and later something wakes it.
    const wokenOver = async () => {
      const { x } = me;
      d.show([win('low', 1, Math.max(0, x - 300), 300, Math.min(W, x + 300), 895, { walkable: false })]);
      await w.play(4000);
      assert.ok(me.sleeping && !me.moving && me.x === x && me.alpha === 1 && isOver(me), 'asleep');
      me.wakeRequest = true;
      await w.until(() => !me.sleeping, 20000);
    };
    await w.until(asleep, 300000);
    // Nobody is there (snow wakes it, say): it goes off the window first, and naps on where it is free.
    await wokenOver();
    await w.until(asleep, 60000);
    assert.deepEqual([isOver(me), me.alpha], [false, 1], 'it naps again, beside the window');
    // Somebody is, and nobody naps for a while.
    await wokenOver();
    w.touch();
    await w.until(() => settled(me) && !isOver(me), 40000);
    assert.equal(me.alpha, 1);
  }, { alive: true });
});

test('a Show me goes on where it is, and brings out one that is away', async () => {
  const d = desk([]);
  await scene(['clawd'], d, async (w, me) => {
    w.place('clawd', 'floor', 800);
    await w.play(300);
    const show = w.runtime.showMe.run('clawd', 'dance.wave');
    await w.play(1500);
    d.show([MAX]);
    let gone = 0, over = false;
    show.finally(() => { over = true; });
    while (!over) { await w.play(16); if (me.alpha < 1) gone++; }
    assert.ok(gone < 3, `all through it: ${gone} pictures without it`);
    await w.until(() => me.alpha === 0, 6000);
    over = false;
    w.runtime.showMe.run('clawd', 'dance.wave').finally(() => { over = true; });
    await w.until(() => me.alpha === 1, 4000);
    while (!over) await w.play(16);
    await w.until(() => me.alpha === 0, 6000);
    assert.deepEqual(await watch(w, me, 10000), { fades: 0, back: 0, trips: 0 });
  });
});

test('the inside of a window it came down in is no place: it goes on from there', async () => {
  // Its window closes under it, and below is a window that reaches down to the floor.
  const upper = win('upper', 2, 300, 200, 900, 400), lower = win('lower', 1, 200, 500, 1200, 895), d = desk([upper, lower]);
  await scene(['clawd'], d, async (w, me) => {
    w.place('clawd', 'upper:top', 600);
    await w.play(300);
    d.show([win('lower', 1, 200, 450, 1200, 895, { walkable: false })]);
    await w.until(() => me.anchor?.ledge === FLOOR && !me.moving, 6000);
    assert.equal(coveredBy(me, d.world), 'lower', 'it came down in it');
    await w.until(() => settled(me) && coveredBy(me, d.world) === null, 30000);
    assert.equal((await watch(w, me, 5000)).trips, 0);
  });
});

test('one that has no place throws no party, so nobody waits for its turn: the others play file basketball', async () => {
  // All there is to stand on is a line with 34 px above it: too few for a huge Clawd, who throws the parties, and enough for two tiny ones.
  const d = desk([]);
  await scene(['clawd', 'terminal', 'explorer'], d, async (w, me) => {
    const { clocks } = w.runtime.inspect, others = ['terminal', 'explorer'].map(id => w.me(id));
    Object.assign(clocks, { fightDue: Infinity, evilDue: Infinity, playDue: Infinity });
    w.runtime.setCompanion('clawd', { size: 2 });
    for (const id of ['terminal', 'explorer']) w.runtime.setCompanion(id, { size: -2 });
    d.show([MAX], { places: [line('max', 'low', 100, 1500, 500, 34)] });
    w.touch();
    await w.until(() => me.atHome && me.alpha === 0 && others.every(o => settled(o) && !isOver(o)), 60000);
    w.touch();
    Object.assign(clocks, { played: null, play: 0, playDue: 0 });
    await w.until(() => clocks.played === 'ball', 40000);
    assert.equal(me.alpha, 0, 'and it is still away');
  }, { alive: true });
});

// ---------- between two screens ----------
test('one that has no place goes to another screen out of sight, and one that comes to a screen without any is not seen there', async () => {
  const d = desk([MAX]);
  await scene(['clawd', 'bit'], d, async (w, me) => {
    await w.play(500);
    let left;
    w.runtime.commands.leave('clawd', 'left').then(at => { left = at; });
    await w.play(100);
    assert.deepEqual([typeof left?.x, w.runtime.inspect.cast.map(c => c.design.id)], ['number', ['bit']]);
    assert.equal(w.runtime.commands.enter('clawd', { side: 'left' }), true);
    let most = 0;
    for (let i = 0; i < 300; i++) { await w.play(16); most = Math.max(most, me.alpha); }
    assert.equal(most, 0);
    d.show([SMALL]);
    await w.until(() => me.alpha === 1 && rests(me), 6000);
  });
});

test('one that comes in over what lies at the edge goes on to a free place', async () => {
  const d = desk([win('low', 1, 0, 300, 700, 895)]);
  await scene(['clawd', 'bit'], d, async (w, me) => {
    await w.play(500);
    w.runtime.commands.leave('clawd', 'left');
    await w.until(() => !w.runtime.inspect.cast.includes(me), 30000);
    w.runtime.commands.enter('clawd', { side: 'left' });
    let still = 0;
    await w.until(() => { if (rests(me) && isOver(me)) still++; return settled(me) && !isOver(me); }, 40000);
    assert.ok(still < 5, `it stood there for ${still} frames`);
  });
});

// ---------- whatever the desktop looks like ----------
const dice = seed => { const random = randomFrom(seedOf(seed)); return { between: (a, b) => Math.round(a + random() * (b - a)), chance: p => random() < p }; };
function anyDesk({ between, chance }) {
  const windows = Array.from({ length: between(0, 5) }, (_, i) => {
    const l = between(-200, 1300), t = between(24, 700), wide = between(200, 1300), high = between(120, 800);
    return win(`w${i}`, i + 1, Math.max(0, l), t, Math.min(W, l + wide), Math.min(H, t + high), chance(0.15) ? { walkable: false } : {});
  });
  const places = windows.filter(q => q.walkable !== false && chance(0.6)).flatMap(q => Array.from({ length: between(1, 3) }, (_, i) => {
    const x1 = between(q.l, q.r - 60), room = between(0, 160), y = between(q.t + 40, q.b);
    return line(q.id, `p${i}`, x1, between(x1 + 50, q.r), y, Math.min(room, y - q.t), chance(0.3) ? { sit: false } : {});
  }));
  const icons = Array.from({ length: between(0, 12) }, (_, i) => ({ id: `desktop:i${i}:top`, l: 1480, t: 60 + 90 * i, r: 1560, b: 130 + 90 * i })).filter(q => q.b < 850);
  return [windows, { places, icons }];
}
for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
  test(`on any desktop nobody rests over something for longer than a moment, nor goes to and fro (${seed})`, async () => {
    const some = dice(seed), d = desk(...anyDesk(some));
    await scene(['clawd', 'bit', 'spark', 'dino'], d, async w => {
      const cast = w.runtime.inspect.cast, since = new Map(), changed = { at: w.now };
      let fades = 0;
      const shown = new Map(cast.map(me => [me, me.alpha > 0]));
      for (let i = 0; i < 1500; i++) {                                         // two and a half minutes, each desktop for half a minute
        if (i % 300 === 299) { d.show(...anyDesk(some)); changed.at = w.now; fades = 0; }
        await w.play(100);
        for (const me of cast) {
          const id = rests(me) && !me.sleeping && !me.dancing && me.idle ? coveredBy(me, d.world) : null;
          if (id === null) since.delete(me); else if (!since.has(me)) since.set(me, w.now);
          assert.ok(!since.has(me) || w.now - since.get(me) < 2000, `${me.design.id} over ${id} on ${me.anchor?.ledge.id} at ${Math.round(me.x)}, ${Math.round(me.y)}`);
          if (shown.get(me) && me.alpha === 0 && me.atHome) fades++;
          shown.set(me, me.alpha > 0);
        }
        assert.ok(fades <= cast.length, `${fades} times one went out of sight on the same desktop`);
      }
    }, { alive: true, seed });
  });
}

// ---------- off ----------
test('without `keepFree` it makes no difference whether the world tells of icons and says that it is off, or neither', async () => {
  const some = dice('off'), [windows, more] = anyDesk(some), paths = [];
  for (const icons of [undefined, more.icons]) {
    const d = desk(windows, { places: more.places, keepFree: false });
    if (icons) d.world.icons = icons; else { delete d.world.icons; delete d.world.keepFree; }
    await scene(['clawd', 'bit', 'spark'], d, async w => {
      const path = [];
      for (let i = 0; i < 600; i++) { await w.play(100); path.push(w.runtime.inspect.cast.map(me => [me.x, me.y, me.alpha, me.anchor?.ledge.id ?? null, me.anchor?.rest ?? null])); }
      paths.push(path);
      assert.deepEqual([busyIn({ l: 0, t: 0, r: W, b: H }), floorFree(), clear(w.me('bit'), FLOOR, FLOOR_Y, 4, 10, 90)], [false, null, [[10, 90]]]);
    }, { alive: true, seed: 'same' });
  }
  assert.deepEqual(paths[0], paths[1]);
});

const OFF = { keepFree: false }, floorWith = rest => ({ x1: 0, x2: W, y: FLOOR_Y, z: FRONT, weight: 0.6, ...(rest && { rest }) });
// The surface and the x it chooses closest to a point, and whether it is over something and goes because of that, at once.
const chosen = (me, x, y) => { const { ledge, dx } = chooseSpot(me, { lean: false, near: { x, y } }); return [ledge.id, Math.round(ledge.geom().x1 + dx)]; };
const goes = me => [isOver(me), restless(me)];

test('without `keepFree` windows, icons and palettes under it are nothing to a companion', async () => {
  const d = desk([win('back', 1, 200, 100, 1400, 800), win('low', 2, 500, 400, 1100, 895)], { ...OFF, icons: [{ id: 'desktop:a:top', l: 100, t: 820, r: 180, b: 900 }], over: [{ l: 1200, t: 820, r: 1500, b: 895 }] });
  await scene(['clawd'], d, async (w, me) => {
    for (const x of [140, 800, 1350]) { w.place('clawd', 'floor', x); assert.deepEqual([...goes(me), busyIn(bodyAt(me, x, FLOOR_Y))], [false, false, false], `at ${x}`); }
    assert.deepEqual([floorFree(), floorStretches(0, W, 0, 16), restsOnFloor(700, 900)], [null, [[0, W]], true]);
    assert.deepEqual([chosen(me, 800, FLOOR_Y), chosen(me, 800, 400)], [['floor', 800], ['low:top', 800]]);
    w.place('clawd', 'floor', 800);
    assert.deepEqual([await watch(w, me, 5000), me.x, me.alpha], [{ fades: 0, back: 0, trips: 0 }, 800, 1]);
  });
});

test('without `keepFree` a `busy` point counts as ever: in its body, at once, and then all of the floor is left out for a place right there', async () => {
  const d = desk([win('back', 1, 200, 100, 1400, 800), win('low', 2, 500, 400, 1100, 895)], OFF);
  await scene(['clawd'], d, async (w, me) => {
    await w.play(500);
    d.world = { ...d.world, busy: [{ x: 800, y: 870 }] };
    refreshWorld();
    w.place('clawd', 'floor', 880); assert.deepEqual([...goes(me), busyIn(bodyAt(me, 880, FLOOR_Y))], [false, false, false]);
    w.place('clawd', 'floor', 800); assert.deepEqual([...goes(me), busyIn(bodyAt(me, 800, FLOOR_Y))], [true, true, true]);
    assert.deepEqual([chosen(me, 800, FLOOR_Y), chosen(me, 1000, FLOOR_Y)], [['low:top', 800], ['floor', 1000]]);
    await w.until(() => me.moving, 400);
  });
});

test('without `keepFree` the floor\'s own `rest` counts as ever, and with nowhere to go one fades out where it is, not as one that is at home', async () => {
  const d = desk([], { ...OFF, floor: floorWith([[0, 300], [700, W]]) });
  await scene(['clawd'], d, async (w, me) => {
    assert.deepEqual(floorFree(), [[0, 300], [700, W]]);
    assert.deepEqual([floorStretches(100, 900, 150), floorStretches(100, 900, 250), floorStretches(100, 900, 0, 16)], [[[100, 300], [700, 900]], [], [[100, 300], [700, 900]]]);
    assert.deepEqual([restsOnFloor(650, 750), restsOnFloor(710, 800)], [false, true]);
    assert.deepEqual([chosen(me, 450, FLOOR_Y), chosen(me, 520, FLOOR_Y)], [['floor', 264], ['floor', 736]]);
    w.place('clawd', 'floor', 500); assert.deepEqual(goes(me), [true, true]);
    w.place('clawd', 'floor', 900); assert.deepEqual(goes(me), [false, false]);
    d.world = { ...d.world, floor: floorWith([]) };
    await w.until(() => me.alpha === 0, 10000);
    assert.deepEqual([me.atHome, me.anchor?.ledge.id], [false, 'floor']);
    d.world = { ...d.world, floor: floorWith() };
    await w.until(() => me.alpha === 1 && rests(me), 6000);
  });
});

test('without `keepFree` one is there from the start in front of a window as large as the screen, and stays where it is let go', async () => {
  await scene(['clawd'], desk([MAX], OFF), async (w, me) => {
    await w.play(100);
    assert.deepEqual([me.alpha, me.atHome], [1, false]);
    await w.until(() => settled(me), 5000);
    w.place('clawd', 'floor', 800);
    await w.play(100);
    const drop = w.pickUp('clawd');
    w.send({ type: 'move', pointerId: 1, x: 1000, y: 700 });
    await w.play(600);
    drop();
    await w.until(() => settled(me), 20000);
    assert.ok(Math.abs(me.x - 1000) < 60, `it is at ${me.x}`);
    assert.equal((await watch(w, me, 5000)).trips, 0);
  });
});
