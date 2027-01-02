// A fall ends on what is there: a window that comes under it on the way, wherever that comes from, and what is below when its end goes.
// Ways that fall: just falling, under a parachute, and a way down of its own.   node --test tools/fall-ends.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { discoverLedges, FLOOR } from '../engine/world.js';
import { fallDown, travelTo } from '../engine/travel.js';
import { applyRest } from '../engine/companion.js';
import { ownTravel } from '../engine/catalog.js';
import { ability } from '../engine/abilities.js';

const HIGH = { id: 'high', z: 3, l: 200, t: 160, r: 800, b: 460 }, LOW = { id: 'low', z: 1, l: 100, t: 720, r: 1100, b: 790 };
const FAR = 100;                                           // px in a frame: none falls or leaps faster than that here
const seen = me => me.y - (me.jump || 0);

// How it falls. Nobody has anything else to go down by.
const FALLS = { bit: ['drip'], 'baby-dragon': ['flutter'], bat: ['flitter'], clawd: ['parachute'], dino: ['parachute', 'fall'], medusa: ['springcoil'], unicorn: ['rainbowchute'] };
function falling(id, way) {
  const one = structuredClone(design(id)), general = ['jetpack', 'hook', 'wormhole', 'skywindows', 'parachute'];
  one.moves = { ...one.moves, no: general.filter(w => w !== way) };
  if (general.includes(way) || way === 'fall') one.moves.travel = [];
  return one;
}

// One on the window HIGH, with the others below it, and what is there put in and moved with put().
async function above(id, way, below, run) {
  const windows = new Map([HIGH, ...below].map(w => [w.id, w]));
  const world = () => {
    const list = [...windows.values()].sort((a, b) => b.z - a.z);
    return { occluders: list, surfaces: list.filter(w => w.walkable !== false).map(({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t, weight: 2 })) };
  };
  const live = await startLive({ designs: { [id]: falling(id, way) }, options: { gatherings: 'never', alive: false, companions: [id] }, ...world() });
  const me = live.all[id], { runtime, screen, step, until } = live;
  const put = (window, off) => { if (off) windows.delete(window.id); else windows.set(window.id, window); Object.assign(screen, world()); };
  let drawn = null;                                        // where it was in the last picture
  runtime.on('drawn', () => { drawn = { x: me.x, y: seen(me) }; });
  // So many frames, or until it is so, each with `each(k)` before it, and none with a jump in it.
  const frames = async (n, each = () => {}, done = () => false) => {
    for (let k = 0; k < n && !done(); k++) {
      each(k);
      const { x, y } = drawn;
      await step();
      assert.ok(Math.abs(drawn.y - y) < FAR && Math.abs(drawn.x - x) < FAR, `${id}: from ${x}, ${y} to ${drawn.x}, ${drawn.y} in a frame`);
    }
  };
  const rests = () => !!me.anchor && !me.moving;
  try {
    await step(3);
    runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'high:top'), dx: 300, rest: 'stand' }, g));
    await step(2);
    assert.ok(await until(() => me.anchor?.ledge.ownerId === 'high' && rests() && me.idle), 'it gets there');
    await step(3);
    await run({ ...live, me, put, frames, rests, high: () => drawn.y, on: () => rests() && (me.anchor.ledge === FLOOR ? 'floor' : me.anchor.ledge.ownerId) });
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
}
for (const rest of ['stand', 'sit', 'lounge', 'nap', 'walk']) test(`losing a window during ${rest} takes away its places while its outline stays`, () => above('clawd', 'parachute', [LOW], async ({ me, runtime, put, until, on }) => {
  if (rest === 'nap') {
    runtime.showMe.run('clawd', 'nap');
    assert.ok(await until(() => me.sleeping));
  } else if (rest === 'walk') {
    runtime.commands.run(me, g => travelTo({ ...me.anchor, dx: 500 }, g, 'walk'));
    assert.ok(await until(() => me.along?.ownerId === HIGH.id));
  } else {
    me.anchor.rest = rest;
    applyRest(me, me.anchor);
  }
  assert.equal(me.anchor?.ledge.ownerId ?? me.along?.ownerId, HIGH.id);
  put({ ...HIGH, walkable: false });
  assert.ok(await until(() => on() === LOW.id));
  assert.ok(!me.sleeping && !me.dest);
}));

const EACH = Object.entries(FALLS).flatMap(([id, ways]) => ways.map(way => [id, way]));

for (const [id, way] of EACH) {
  test(`${id}, ${way}: a window dragged in under it from the side catches it`, () => above(id, way, [LOW], async ({ me, put, frames, rests, high, on }) => {
    const window = k => ({ id: 'mid', z: 2, l: Math.min(300, -500 + 100 * k), t: 480, r: Math.min(300, -500 + 100 * k) + 500, b: 700 });
    put(HIGH, true);
    await frames(1);
    await frames(700, k => { put(window(k)); assert.ok(high() < 482, `it is at ${high()}`); }, rests);
    assert.equal(on(), 'mid');
    assert.equal(me.y, 480);
  }));

  test(`${id}, ${way}: a window that comes up from below faster than it falls catches it and takes it up`, () => above(id, way, [LOW], async ({ me, put, frames, rests, on }) => {
    put(HIGH, true);
    await frames(300, () => {}, () => seen(me) > 330);
    const at = [], t = k => Math.max(260, 730 - 45 * k);
    await frames(40, k => { put({ id: 'mid', z: 2, l: 150, t: t(k), r: 900, b: t(k) + 300 }); at.push(me.y - t(k - 1)); });
    await frames(700, () => {}, rests);
    assert.equal(on(), 'mid');
    assert.equal(me.y, 260);
    const met = at.findIndex(d => Math.abs(d) < 1);
    assert.ok(met > 0 && at.slice(met).every(d => Math.abs(d) < 1), `it stays on the edge: ${at.slice(met - 1)}`);
  }));

  test(`${id}, ${way}: what it falls to is closed, and it falls on to what is below that`, () => above(id, way, [{ ...LOW, t: 440 }], async ({ me, put, frames, rests, on }) => {
    put(HIGH, true);
    await frames(300, () => {}, () => seen(me) > 300);
    put(LOW, true);
    await frames(700, () => {}, rests);
    assert.equal(on(), 'floor');
    assert.equal(me.y, FLOOR.geom().y);
  }));

  test(`${id}, ${way}: what it falls to is dragged down, and it comes down on it there`, () => above(id, way, [{ ...LOW, t: 440 }], async ({ me, put, frames, rests, on }) => {
    put(HIGH, true);
    await frames(1);
    await frames(700, k => put({ ...LOW, t: Math.min(640, 440 + 20 * k) }), rests);
    assert.equal(on(), 'low');
    assert.equal(me.y, 640);
  }));
}

test('unicorn, rainbowchute: its rainbow leads on past a window that came under it, but it stays on that at whatever height it is', async () => {
  for (const t of [473, 480, 490, 491]) await above('unicorn', 'rainbowchute', [LOW], async ({ me, put, frames, rests, high, on }) => {
    put(HIGH, true);
    await frames(1);
    put({ id: 'mid', z: 2, l: 100, t, r: 900, b: 700 });
    await frames(700, () => assert.ok(high() < t + 2, `it is at ${high()}, the window at ${t}`), rests);
    assert.deepEqual([on(), me.y], ['mid', t]);
  });
});
test('tux, slide: with nothing in its way it skids on for a bit once it is down', () => above('tux', 'slide', [], async ({ me, put, frames, rests, high, on }) => {
  put(HIGH, true);
  const floor = FLOOR.geom().y;
  await frames(300, () => {}, () => high() > floor - 1);
  const down = me.x;
  await frames(700, () => {}, rests);
  assert.equal(on(), 'floor');
  assert.ok(Math.abs(me.x - down) > 30, `down at ${down}, it stops at ${me.x}`);
}));

// On a trip.
const GOAL = { id: 'goal', z: 1, l: 60, t: 700, r: 460, b: 790 }, UNDER = { id: 'under', z: 2, l: 150, t: 460, r: 900, b: 690 };
for (const [phase, reached] of Object.entries({
  falling: me => me.y > 190 && !me.chute,
  opening: me => me.chute > 0 && me.chute < 1,
  floating: me => me.chute === 1 && me.y > 450,
  landing: me => me.y === GOAL.t && me.chute === 1,
  folding: me => me.y === GOAL.t && me.chute > 0 && me.chute < 1,
})) test(`closing the parachute goal while ${phase} ends the trip safely`, () => above('clawd', 'parachute', [GOAL], async ({ me, runtime, put, until, on }) => {
  const ledge = discoverLedges().find(l => l.id === 'goal:top');
  let continued = false;
  runtime.commands.run(me, async g => {
    await travelTo({ ledge, dx: 150, rest: 'stand' }, g, 'parachute');
    continued = ledge.geom().x1;
  });
  assert.ok(await until(() => reached(me)));
  put(GOAL, true);
  assert.ok(await until(() => me.idle && on() === 'floor'));
  assert.ok(runtime.inspect.cast.includes(me));
  assert.equal(continued, false);
}));

async function trip(id, way, before, run) {
  await above(id, way, [GOAL, ...before], async live => {
    const { me, runtime } = live;
    runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'goal:top'), dx: 150, rest: 'stand' }, g, way));
    await live.frames(3);
    await run(live);
  });
}
for (const [id, way] of EACH.filter(([, way]) => way !== 'fall' && (way === 'parachute' || way === 'drip' || way === 'flutter'))) {
  test(`${id}, on a trip down by ${way}: a window that comes under it catches it, one that was there doesn't`, async () => {
    await trip(id, way, [], async ({ me, put, frames, rests, on }) => {
      put(UNDER);
      await frames(900, () => {}, rests);
      assert.equal(on(), 'under');
      assert.equal(me.y, UNDER.t);
    });
    await trip(id, way, [UNDER], async ({ frames, rests, on }) => {
      await frames(900, () => {}, rests);
      assert.equal(on(), 'goal');
    });
  });
}
test('santa, on a trip down by chimney: he goes past a window unseen, and comes out where the second one stands', () => trip('santa', 'chimney', [], async ({ put, until, rests, on }) => {
  put(UNDER);
  assert.ok(await until(rests, 900));
  assert.equal(on(), 'goal');
}));
test('one that flies over with its jetpack goes where it wants to, whatever comes under it', () => trip('clawd', 'jetpack', [], async ({ put, frames, rests, on }) => {
  put(UNDER);
  await frames(900, () => {}, rests);
  assert.equal(on(), 'goal');
}));

// (Planning the way there has the world look anew, so the place can be gone from one line to the next.)
for (const [id, way] of EACH.filter(([, way]) => way !== 'fall')) test(`${id}, ${way}: the place it sets out for is closed just as it does: it falls from where it is`, async () => {
  for (const looks of [0, 1, 2, 3]) for (const how of [undefined, way]) await above(id, way, [GOAL], async ({ me, runtime, screen, step, until, rests, on }) => {
    const goal = discoverLedges().find(l => l.id === 'goal:top'), all = screen.surfaces, seen = me.y;
    let left = Infinity;
    Object.defineProperty(screen, 'surfaces', { enumerable: true, configurable: true, get: () => (left-- > 0 ? all : all.filter(s => s.ownerId !== 'goal')) });
    runtime.commands.run(me, g => { left = looks; return travelTo({ ledge: goal, dx: 150, rest: 'stand' }, g, how); });
    for (let k = 0; k < 900 && !(k > 5 && rests()); k++) { await step(); assert.ok(Number.isFinite(me.x) && Number.isFinite(me.y) && me.y >= seen - FAR, `after ${looks} looks: at ${me.x}, ${me.y}`); }
    assert.ok(rests() && ['high', 'floor'].includes(on()) && me.alpha === 1, `after ${looks} looks: on ${on()}`);
  });
});

// (A slide glides on sideways through the air to what is there now, and that needn't reach as far as where it is by then.)
test('snowman, sled: the window he slides down to is closed on his way there: he comes down on what is below', async () => {
  for (let gone = 35; gone < 100; gone += 4) await above('snowman', 'sled', [{ ...GOAL, l: 850, t: 520, r: 1180, b: 700 }, { id: 'below', z: 1, l: 60, t: 700, r: 840, b: 790 }], async ({ me, runtime, put, frames, rests, on }) => {
    runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'goal:top'), dx: 200, rest: 'stand' }, g, 'sled'));
    await frames(gone);
    put(GOAL, true);
    await frames(5);
    await frames(900, () => {}, rests);
    assert.ok(rests() && ['high', 'below', 'floor'].includes(on()) && me.alpha === 1 && runtime.inspect.cast.includes(me), `closed after ${gone} frames: on ${on()}`);
  });
});

test('unicorn, rainbowchute: the window it slides down to is closed: it never leaps aside to what is there now', async () => {
  for (let gone = 50; gone < 76; gone += 2) await above('unicorn', 'rainbowchute', [{ ...GOAL, l: 850, t: 520, r: 1180, b: 700 }, { id: 'below', z: 1, l: 60, t: 700, r: 840, b: 790 }], async ({ me, runtime, put, frames, rests, on }) => {
    runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'goal:top'), dx: 200, rest: 'stand' }, g, 'rainbowchute'));
    await frames(gone);
    put(GOAL, true);
    await frames(5);
    await frames(900, () => {}, rests);
    assert.ok(['high', 'below', 'floor'].includes(on()) && me.alpha === 1, `closed after ${gone} frames: on ${on()}`);
  });
});

// Getting up takes a moment, and its window may be dragged off just then.
for (const rest of ['sit', 'lounge']) test(`clawd, at rest (${rest}), sets out just as its window is dragged: it goes along while it gets up`, () => above('clawd', 'parachute', [], async ({ me, runtime, put, step, rests }) => {
  Object.assign(me.anchor, { rest }); applyRest(me, me.anchor);
  await step(9);
  const off = me.x - HIGH.l;
  runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'high:top'), dx: off + 50, rest: 'stand' }, g, 'walk'));
  for (let k = 1; k <= 5; k++) {
    put({ ...HIGH, l: HIGH.l + 14 * k, r: HIGH.r + 14 * k, t: HIGH.t + 6 * k, b: HIGH.b + 6 * k });
    await step();
    assert.ok(me.moving && Math.abs(me.x - HIGH.l - 14 * k - off) <= 1 && me.y === HIGH.t + 6 * k, `in frame ${k} it is ${me.x - HIGH.l - 14 * k - off}, ${me.y - HIGH.t - 6 * k} off`);
  }
  await step(200);
  assert.ok(rests() && me.y === HIGH.t + 30);
}));

// A bar that hides itself (a Dock, a taskbar), as a host sees it on its way up and down: every third frame or so.
const FLOOR_Y = 798, bar = t => ({ surfaces: t ? [{ id: 'dock:top', ownerId: 'dock', kind: 'bar', x1: 300, x2: 900, y: t, weight: 0 }] : [], occluders: t ? [{ id: 'dock', z: 9, l: 300, t, r: 900, b: 800 }] : [] });
const UP = [785, 770, 755, 740], DOWN = [752, 768, 784, null];
async function withBar(id, way, run) {
  const live = await startLive({ designs: { [id]: falling(id, way) }, options: { gatherings: 'never', alive: false, companions: [id] } });
  const me = live.all[id], { screen, step } = live, floor = { x1: 0, x2: 1200, y: FLOOR_Y, z: 10, weight: 0.4 };
  const put = t => Object.assign(screen, bar(t), { floor });
  // The bar at each of these heights for three frames, and some more. The heights the companion was at.
  const slide = async (tops, after = 20) => {
    const at = [];
    for (const [k, t] of tops.entries()) for (let n = 0; n < (k === tops.length - 1 ? 3 + after : 3); n++) { put(t); await step(); at.push(seen(me)); }
    return at;
  };
  try { put(null); await step(3); await run({ ...live, me, put, slide }); assert.deepEqual(live.errors, []); } finally { await live.stop(); }
}
for (const [id, way] of [['bit', 'drip'], ['clawd', 'parachute'], ['dino', 'fall'], ['bat', 'flitter']]) {
  test(`${id}: a bar that comes up takes up who stands on the floor there, and brings them down again`, () => withBar(id, way, async ({ me, runtime, until, slide }) => {
    for (const x of [600, 150]) {
      runtime.commands.run(me, g => travelTo({ ledge: FLOOR, dx: x, rest: 'stand' }, g));
      assert.ok(await until(() => me.anchor?.ledge === FLOOR && !me.moving && Math.abs(me.x - x) < 1), 'it gets there');
      const { gen } = me, up = await slide(UP), top = x === 600 ? 740 : FLOOR_Y;
      assert.deepEqual([me.y, me.x, me.anchor.ledge === FLOOR], [top, x, top === FLOOR_Y]);
      const down = await slide(DOWN);
      assert.deepEqual([me.y, me.x, me.anchor.ledge === FLOOR, me.gen], [FLOOR_Y, x, true, gen], 'it is back where it was, and nothing else began for it');
      for (const [at, way] of [[up, -1], [down, 1]]) at.slice(1).forEach((y, k) => assert.ok((y - at[k]) * way >= 0 && Math.abs(y - at[k]) < 15, `${at}`));
    }
  }));

  test(`${id}, ${way}: a bar that comes up catches one that falls`, () => withBar(id, way, async ({ me, runtime, put, until, step }) => {
    put(null);
    runtime.commands.run(me, async g => { Object.assign(me, { x: 600, y: 420 }); await fallDown(g); });
    assert.ok(await until(() => seen(me) > 640, 400));
    for (const t of UP) { put(t); await step(3); }
    assert.ok(await until(() => me.anchor && !me.moving, 400));
    await step(20);
    assert.deepEqual([me.anchor.ledge.id, me.y], ['dock:top', 740]);
  }));
}

// The same bar with an icon on it, a little below its top, that a host tells of as long as it is on the screen.
const ICON = 7, withIcon = (t, x1 = 555) => { const { surfaces, occluders } = bar(t); return { occluders, surfaces: t && t + ICON < 800 ? [...surfaces, { id: 'dock:icon:top', ownerId: 'dock', kind: 'edge', x1, x2: x1 + 90, y: t + ICON, weight: 0 }] : surfaces }; };
async function onIt(on, run) {
  const live = await startLive({ designs: { bit: falling('bit', 'drip') }, options: { gatherings: 'never', alive: false, companions: ['bit'] } });
  const me = live.all.bit, { screen, step, runtime, until } = live, floor = { x1: 0, x2: 1200, y: FLOOR_Y, z: 10, weight: 0.4 };
  const put = world => Object.assign(screen, world, { floor });
  try {
    put(on === 'floor' ? withIcon(null) : withIcon(740)); await step(3);
    const ledge = on === 'floor' ? FLOOR : discoverLedges().find(l => l.id === on);
    runtime.commands.run(me, g => travelTo({ ledge, dx: 600 - ledge.geom().x1, rest: on === 'dock:icon:top' ? 'sit' : 'stand' }, g));
    assert.ok(await until(() => me.anchor?.ledge === ledge && !me.moving && Math.abs(me.x - 600) < 1, 900), 'it gets there');
    await step(5);
    const { gen } = me;
    // What it is told, a world every so many frames; how high its feet were in each picture, and nothing else began for it meanwhile.
    const show = async (worlds, frames = 3, after = 20) => {
      const at = [me.y];
      for (const [k, world] of worlds.entries()) { put(world); for (let n = 0; n < frames + (k === worlds.length - 1 ? after : 0); n++) { await step(); at.push(seen(me)); } }
      assert.equal(me.gen, gen, 'nothing else began for it');
      assert.ok(at.slice(1).every((y, k) => Math.abs(y - at[k]) < 15), `no jump: ${at.map(Math.round)}`);
      return at;
    };
    await run({ ...live, me, put, show });
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
}

test('who sits on an icon of a bar that hides itself goes down with it, all the way to the floor', () => onIt('dock:icon:top', async ({ me, show }) => {
  const at = await show(DOWN.map(t => withIcon(t)));
  assert.ok(at.slice(1).every((y, k) => y >= at[k]), 'only down');
  assert.deepEqual([me.x, me.y, me.anchor.ledge === FLOOR], [600, FLOOR_Y, true]);
}));

test('an icon that goes while its bar stays (an app was closed): who sat on it is on the bar then', () => onIt('dock:icon:top', async ({ me, show }) => {
  await show([bar(740)]);
  assert.deepEqual([me.x, me.y, me.anchor.ledge.id], [600, 740, 'dock:top']);
}));

for (const on of ['floor', 'dock:top', 'dock:icon:top']) {
  // A frame here is 16 ms, and the bar is told of every 50.
  test(`a bar that changes its mind halfway, seen from ${on}: along with it both ways, without a jump`, () => onIt(on, async ({ me, show }) => {
    const [first, back] = on === 'floor' ? [[785, 770, 755], [770, 785, null]] : [[752, 768, 784, null], [784, 768, 752, 740]];
    await show([...first, ...back].map(t => withIcon(t)));
    const [ledge, y] = on === 'floor' ? ['floor', FLOOR_Y] : ['dock:top', 740];
    assert.deepEqual([me.x, me.y, me.anchor.ledge.id], [600, y, ledge]);
    if (on === 'floor') return;
    // Not all the way: it never left what it is on, or is on the bar.
    await show([752, 762, 762, 752, 740].map(t => withIcon(t)));
    assert.equal(me.y, 740);
  }));
}

// A host that knows where the bar is in every picture says so (desktop/app/slide.js).
const inStep = world => ({ ...world, surfaces: world.surfaces.map(g => ({ ...g, inStep: true })) });
for (const on of ['floor', 'dock:top', 'dock:icon:top']) {
  test(`a bar that is where it will be in every picture, seen from ${on}: right on it, not after it`, () => onIt(on, async ({ me, put, step }) => {
    const off = on === 'dock:icon:top' ? ICON : 0, up = on === 'floor', way = up ? [790, 775, 760, 748, 741, 740] : [743, 752, 765, 778, 788];
    const { gen } = me;
    for (const t of way) { put(inStep(withIcon(t))); await step(); assert.equal(me.y, t + off, `the bar at ${t}`); }
    put(withIcon(up ? 740 : null)); await step(20);
    assert.deepEqual([me.x, me.y, me.anchor.ledge.id, me.gen], [600, up ? 740 : FLOOR_Y, up ? 'dock:top' : 'floor', gen]);
  }));
}

test('an icon that never goes away in between keeps who sits on it', () => onIt('dock:icon:top', async ({ me, show }) => {
  await show([752, 762, 762, 752, 740].map(t => withIcon(t)));
  assert.deepEqual([me.x, me.y, me.anchor.ledge.id], [600, 740 + ICON, 'dock:icon:top']);
}));

test('a bar that gets wider and narrower under the pointer: who stands on it stays where it is, and who sits on an icon goes with that', async () => {
  const wide = (by, off) => { const w = withIcon(740, 555 + off); return { ...w, surfaces: w.surfaces.map(g => (g.kind === 'bar' ? { ...g, x1: g.x1 - by, x2: g.x2 + by } : g)) }; };
  await onIt('dock:top', async ({ me, show }) => {
    for (const [by, off] of [[20, -5], [60, -12], [30, 4], [0, 0]]) { await show([wide(by, off)], 1, 0); assert.deepEqual([me.x, me.y, me.anchor.ledge.id], [600, 740, 'dock:top']); }
    // Narrower than where it stands: at the end that is left.
    await show([{ ...bar(740), surfaces: [{ ...bar(740).surfaces[0], x1: 650, x2: 900 }] }], 3);
    assert.deepEqual([me.x, me.anchor.ledge.id], [650, 'dock:top']);
  });
  await onIt('dock:icon:top', async ({ me, show }) => {
    for (const [by, off] of [[20, -5], [60, -12], [30, 4], [0, 0]]) { await show([wide(by, off)], 1, 0); assert.deepEqual([me.x, me.anchor.ledge.id], [600 + off, 'dock:icon:top']); }
  });
});

test('every way down of its own that is tried here is one', () => {
  for (const [id, [way]] of Object.entries(FALLS)) if (!['fall', 'parachute'].includes(way)) assert.ok(ownTravel(design(id)).includes(way) && (ability(way)?.down || ability(way)?.travel), way);
});

// Whose own way down begins at the end of what it stands on, when that is gone all at once.
for (const [id, way] of [['bit', 'drip'], ['byte', 'bitcascade'], ['robot', 'propeller'], ['gingerbread', 'flipdown']]) {
  test(`${id}, ${way}: its window goes, and from there on it only comes down and never goes up in the air again`, () => above(id, way, [LOW], async ({ put, frames, rests, high, on }) => {
    const from = high();
    put(HIGH, true);
    let low = from;
    await frames(2);                                       // (until it is looked at, it rests there)
    await frames(700, () => { assert.ok(high() > low - 2, `it was at ${low} and is at ${high()}`); low = Math.max(low, high()); }, rests);
    assert.ok(low > from + 400);
    assert.equal(on(), 'low');
  }));
}
