// Behind windows (engine/cover.js): where a host's windows lie over each other (`layered`), one in front of what a companion is on is in
// front of the companion, too, and of all it has with it.   node --test tools/covered.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import * as weather from './lib/stand-in-weather.mjs';
import { snowy } from './lib/snow-hits.mjs';
import { arrive } from '../engine/companion.js';
import { tick } from '../engine/core.js';
import { boxesLeft, coveredAt, cutOff, thingBehind, without, unseen } from '../engine/cover.js';
import { discoverLedges, discoverUndersides, surfaceBelow, FLOOR } from '../engine/world.js';
import { travelTo } from '../engine/travel.js';
import { props } from '../engine/stage.js';
import { topLedge } from '../engine/abilities/ontop.js';
import { wearAWhile } from '../engine/abilities/wearawhile.js';
import { remade } from '../engine/abilities/goodasnew.js';
import { duckOff } from '../engine/abilities/playerplunge.js';
import { overSomebody } from '../engine/apart.js';
import { duelOn } from '../engine/duel.js';
import { chairBreak, findSpots, hooks, sleep } from '../engine/acts.js';
import { calls } from '../engine/pointer.js';
import { comesOut } from '../runtime/sight.js';
import * as fx from '../engine/particles.js';
import { createAhead } from '../desktop/app/ahead.js';

// A window it is on, one that covers its middle, and a floor in front of both, as on a desktop.
const OWN = { id: 'own', z: 1, l: 100, t: 400, r: 1000, b: 700 }, COVER = { id: 'cover', z: 2, l: 300, t: 200, r: 700, b: 600 };
const DESK = { x1: 0, x2: 1200, y: 790, z: 90 };
const edge = ({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t, weight: 2 });
const show = (live, ...windows) => Object.assign(live.screen, { occluders: windows, surfaces: windows.map(edge) });
const ledgeOf = id => discoverLedges().find(l => l.ownerId === id);
const meet = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.01 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.01;
const inside = (live, box) => live.canvas.ctx.marks.filter(m => meet(m, box)).length;
const outside = (live, ...boxes) => live.canvas.ctx.marks.filter(m => !boxes.some(box => meet(m, box))).length;

async function scene(job, { id = 'bit', windows = [OWN, COVER], x = 500, rest = 'stand', layered = true, floor = DESK, others = [], ...rest2 } = {}) {
  const ids = [id, ...others];
  const live = await startLive({ designs: Object.fromEntries(ids.map(one => [one, design(one)])), options: { gatherings: 'never', alive: false, companions: ids }, ...rest2 });
  const me = live.all[id];
  try {
    Object.assign(live.screen, { layered, floor });
    show(live, ...windows);
    live.canvas.ctx.marks = [];
    await live.step(3);
    const put = (who, owner, at, how = 'stand') => live.runtime.commands.run(who, async () => { const ledge = ledgeOf(owner); arrive(who, { ledge, dx: at - ledge.geom().x1, rest: how }); });
    if (x !== null) { put(me, 'own', x, rest); await live.step(12); }
    await job({ ...live, me, put, all: live.all });
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
}

test('what is left of a box beside others that overlap: every point of it that is in none of them, once', () => {
  const box = { l: 0, t: 0, r: 20, b: 14 }, holes = [{ l: 3, t: 2, r: 9, b: 8 }, { l: 6, t: 5, r: 15, b: 20 }, { l: -5, t: 11, r: 2, b: 12 }, { l: 40, t: 0, r: 50, b: 9 }];
  const left = without(box, holes), at = (q, x, y) => x > q.l && x < q.r && y > q.t && y < q.b;
  for (let x = 0.5; x < 20; x++) for (let y = 0.5; y < 14; y++) assert.equal(left.filter(q => at(q, x, y)).length, holes.some(h => at(h, x, y)) ? 0 : 1, `${x}, ${y}`);
  assert.deepEqual(without(box, [{ l: -1, t: -1, r: 21, b: 15 }]), []);
  assert.deepEqual(without(box, []), [box]);
});

for (const id of ['bit', 'clawd']) {
  test(`${id}: the window in front of its own covers it, all of it or up to its edge`, () => scene(async ({ me, put, step, canvas, ...live }) => {
    assert.deepEqual([me.behind, unseen(me), canvas.ctx.marks.length], [['cover'], true, 0]);
    put(me, 'own', 700); await step(12);
    assert.deepEqual([me.behind, unseen(me), inside({ canvas }, COVER)], [['cover'], false, 0]);
    assert.ok(outside({ canvas }, COVER) > 5, 'the other half shows');
    assert.ok(canvas.ctx.marks.some(m => m.l === COVER.r), 'right up to the edge');
    put(me, 'own', 850); await step(12);
    assert.ok(!unseen(me) && inside({ canvas }, me.bbox) > 5);
    assert.deepEqual(live.errors, []);
  }, { id }));
}

test('a prediction at the screen edge cannot take away a real support', () => scene(async ({ me, screen, step }) => {
  const ahead = createAhead(), anchor = me.anchor;
  for (const [at, l] of [[0, 900], [16, 1000], [57, 1000], [73, 1150]]) {
    const w = { ...OWN, l, r: l + 180 }, top = edge(w);
    if (top.x2 > 1200) Object.assign(top, { to: top.x2, x2: 1200 });
    const occluders = [{ ...w, r: Math.min(w.r, 1200) }];
    Object.assign(screen, ahead({ ...screen, surfaces: [top], occluders }, at, [me]).world);
    await step();
    if (l + 90 < 1200) {
      assert.equal(me.anchor, anchor);
      assert.equal(me.x, l + 90);
    } else assert.equal(me.anchor, null);
  }
}, { windows: [{ ...OWN, l: 900, r: 1080 }], x: 990 }));

test('without `layered` it is drawn whole, whatever window is over its own', () => scene(async ({ me, canvas }) => {
  assert.deepEqual([me.behind, unseen(me)], [[], false]);
  assert.ok(inside({ canvas }, COVER) > 5);
}, { layered: false }));

test('two windows that overlap cover it as one', () => scene(async ({ me, canvas, step, put, ...live }) => {
  const left = { id: 'left', z: 2, l: 300, t: 200, r: 505, b: 600 }, right = { id: 'right', z: 3, l: 495, t: 300, r: 700, b: 650 };
  show(live, OWN, left, right); await step(2);
  assert.deepEqual([me.behind, unseen(me), canvas.ctx.marks.length], [['left', 'right'], true, 0]);
  Object.assign(right, { l: 515, r: 720 }); show(live, OWN, left, right); await step(2);
  assert.equal(unseen(me), false);
  assert.ok(canvas.ctx.marks.length > 0 && canvas.ctx.marks.every(m => m.l >= 505 && m.r <= 515), 'only what shows between them');
}));

test('no other piece or manual spot of the same excluded window takes over', () => scene(async ({ me, screen, step, until }) => {
  const top = edge(OWN), piece = { ...top, id: 'own:1:top', edge: top.id, x1: 500 };
  screen.surfaces = [{ ...top, x2: 500 }, piece, { ...top, id: 'manual', byHand: true, y: 510 }];
  const held = discoverLedges({ byHand: true }).filter(l => l.ownerId === OWN.id);
  assert.equal(held.length, 3);
  arrive(me, { ledge: held[2], dx: 450, rest: 'stand' });
  await step(3);
  assert.equal(me.anchor.ledge.id, 'manual');
  screen.surfaces = [];
  screen.occluders = [{ ...OWN, walkable: false }];
  assert.ok(await until(() => me.anchor?.ledge === FLOOR && !me.moving));
  assert.ok(held.every(l => l.geom() === null));
  assert.equal(surfaceBelow(me.x, OWN.t - 1).ledge, FLOOR);
}, { windows: [OWN] }));

test('it is seen again at once: its window is put in front, or the other one is closed or put away', () => scene(async ({ me, canvas, step, put, ...live }) => {
  const whole = () => !unseen(me) && inside({ canvas }, COVER) > 5;
  assert.ok(unseen(me));
  show(live, { ...OWN, z: 5 }, COVER); await step();
  assert.deepEqual([me.behind, whole()], [[], true]);
  show(live, OWN, COVER); await step();
  assert.ok(unseen(me) && canvas.ctx.marks.length === 0);
  show(live, OWN); await step();
  assert.deepEqual([me.behind, whole()], [[], true]);
}));

test('a window drawn across it covers it up to where that will be by the time the picture shows', () => scene(async ({ me, canvas, step, put, ...live }) => {
  const far = [];
  for (let l = 900; l > 0; l -= 40) {
    const now = { id: 'cover', z: 2, l, t: 200, r: l + 300, b: 600 }, soon = { ...now, l: l - 50 };
    show(live, OWN, { ...now, ahead: soon }); await step();
    assert.equal(inside({ canvas }, soon), 0, `at ${l}`);
    far.push(canvas.ctx.marks.length > 0);
  }
  assert.deepEqual([far[0], far.includes(false), far.at(-1)], [true, true, true]);
}));

test('what it has with it is cut the same way: its things behind and in front of it, its little ones, what flies off it', () => scene(async ({ me, all, put, canvas, step }) => {
  const paint = color => ({ l, t, r, b }) => { canvas.ctx.fillStyle = color; canvas.ctx.fillRect(l, t, r - l, b - t); };
  const wide = { l: 600, t: 380, r: 800, b: 390 }, back = paint('#010101'), front = paint('#020202');
  put(me, 'own', 700); await step(12);
  const things = [{ owner: me, draw: () => back(wide) }, { owner: me, drawFront: () => front(wide) }, { me, drawFront: () => front(wide) }, { ledge: ledgeOf('own'), dx: 0, draw: () => back(wide) }];
  for (const thing of things) {
    props.add(thing); await step();
    const its = canvas.ctx.marks.filter(m => m.t === 380 && m.b === 390);
    assert.deepEqual(its, [{ ...wide, l: COVER.r }]);
    props.delete(thing);
  }
  me.babies.push({ c: { ...all.bit, x: 690, y: 400, babies: [], anchor: null } , update() {} });
  await step(2);
  assert.equal(inside({ canvas }, COVER), 0);
  me.babies.length = 0;
  fx.clear(); fx.emit({ kind: 'square', x: 702, y: 390, vx: -400, life: 1000, color: '#030303', size: 4 });
  await step();
  assert.equal(fx.count(), 1);
  await step(4);
  assert.ok(inside({ canvas }, COVER) === 0, 'it flies in under the window');
  // One that is covered makes none, and somebody else's are theirs.
  put(me, 'own', 500); await step(12);
  fx.clear(); fx.emit({ kind: 'square', x: 500, y: 390, life: 1000, color: '#030303' });
  assert.equal(fx.count(), 0);
  fx.emit({ kind: 'square', x: 1100, y: 390, life: 1000, color: '#030303' });
  assert.equal(fx.count(), 1);
}));

test('a window switched off still hides a companion, including while its own app loses support', () => scene(async ({ me, screen, step, canvas, until }) => {
  screen.occluders = [OWN, { ...COVER, walkable: false }];
  screen.surfaces = [edge(OWN)];
  await step(3);
  assert.ok(unseen(me) && coveredAt(me, me.x, me.y - 5));
  assert.equal(inside({ canvas }, COVER), 0);
  screen.occluders = screen.occluders.map(o => ({ ...o, walkable: false }));
  screen.surfaces = [];
  await step(3);
  assert.ok(me.moving && unseen(me));
  assert.equal(inside({ canvas }, COVER), 0);
  assert.ok(await until(() => me.anchor?.ledge === FLOOR && !me.moving));
}));

test('one picked up stays in the hand, then drops past every place of the switched-off app', () => scene(async ({ me, input, screen, step, until }) => {
  screen.byHand = true;
  screen.surfaces.push({ ...edge(OWN), id: 'line', byHand: true, y: 520 });
  input({ type: 'down', x: me.x, y: me.y - 4 * me.s, pointerId: 1, button: 0 });
  input({ type: 'move', x: 550, y: 300, pointerId: 1, pressed: true });
  await step(4);
  screen.surfaces = [];
  screen.occluders = [{ ...OWN, walkable: false }];
  await step(5);
  assert.ok(me.held);
  input({ type: 'up', x: 550, y: 300, pointerId: 1 });
  assert.ok(await until(() => !me.held && !me.moving && me.anchor?.ledge === FLOOR));
}, { windows: [OWN] }));

test('switching off the window under a duel frees both fighters', () => scene(async ({ me, all, put, runtime, step, until, screen }) => {
  const pair = [me, all.clawd];
  put(all.clawd, 'own', 620);
  await step(12);
  runtime.showMe.play('bit', 'fight.duel', { with: 'clawd' });
  assert.ok(await until(() => duelOn()));
  assert.ok(pair.some(one => one.anchor?.ledge.ownerId === OWN.id));
  screen.occluders = [{ ...OWN, walkable: false }];
  screen.surfaces = [];
  assert.ok(await until(() => !duelOn() && pair.every(one => one.idle && !one.moving && one.anchor?.ledge === FLOOR)));
}, { windows: [OWN], others: ['clawd'] }));

test('a hanger lets go and turns upright when the window stays but its underside goes', () => scene(async ({ me, screen, step, until }) => {
  screen.undersides = [{ id: 'own:under', ownerId: 'own', x1: 104, x2: 996, y: OWN.b, room: DESK.y - OWN.b }];
  const [ledge] = discoverUndersides();
  arrive(me, { ledge, dx: 400, rest: 'hang' });
  assert.equal(me.rot, Math.PI);
  screen.surfaces = screen.undersides = [];
  screen.occluders = [{ ...OWN, walkable: false }];
  await step();
  assert.equal(ledge.geom(), null);
  assert.ok(await until(() => !me.moving && me.anchor?.ledge === FLOOR));
  assert.equal(me.rot, 0);
}, { windows: [OWN] }));

test('it falls down behind the window when its own is closed, and is in front of everything once it is clear of it', () => scene(async ({ me, canvas, step, until, put, ...live }) => {
  const low = { id: 'low', z: 1, l: 50, t: 700, r: 1150, b: 780 }, short = { ...COVER, b: 520 };
  show(live, OWN, low, short); await step(2);
  assert.ok(unseen(me));
  show(live, low, short);
  let behind = 0, clear = false;
  await step();
  for (let i = 0; i < 400 && me.moving; i++) {
    await step();
    if (me.moving && me.behind.length) { assert.ok(!clear, 'once it is out it stays out'); assert.equal(inside({ canvas }, short), 0, `frame ${i}`); behind++; } else if (me.moving) clear = true;
  }
  assert.ok(behind > 2 && clear, 'first behind it, then not');
  assert.equal(me.anchor.ledge.ownerId, 'low');
  await step(4);
  assert.ok(inside({ canvas }, me.bbox) > 5);
}));

test('one that comes down behind a window on what is in front of that stays behind it until it is clear, and never jumps out of it', () => scene(async ({ me, canvas, step, until, put, runtime, ...live }) => {
  const long = { ...COVER, b: 800 };
  show(live, OWN, long); await step(2);
  show(live, long);
  await step();
  me.nextVis = Infinity;                                   // (it isn't asked yet whether it has to come out)
  assert.ok(await until(() => me.anchor?.ledge === FLOOR && !me.moving, 400));
  await step(3);
  assert.deepEqual([me.behind, inside({ canvas }, long)], [['cover'], 0]);
  runtime.commands.run(me, g => travelTo({ ledge: FLOOR, dx: 900, rest: 'stand' }, g, 'walk'));
  let cut = 0;
  for (let i = 0; i < 600 && me.behind.length; i++) { await step(); if (me.behind.length) assert.equal(inside({ canvas }, long), 0); else break; cut++; }
  assert.ok(cut > 5 && me.x > long.r, 'clear of it');
  runtime.commands.run(me, g => travelTo({ ledge: FLOOR, dx: 500, rest: 'stand' }, g, 'walk'));
  await until(() => me.x < 520, 600);
  assert.ok(me.behind.length === 0 && inside({ canvas }, long) > 5, 'the floor itself is in front of the window');
}));

test('a hop off behind a window, a walk along its own and the hand', () => scene(async ({ me, canvas, step, until, put, runtime, input, ...live }) => {
  runtime.commands.run(me, g => travelTo({ ledge: ledgeOf('own'), dx: 800, rest: 'stand' }, g, 'walk'));
  while (me.x < 680) { await step(); assert.deepEqual([me.behind, inside({ canvas }, COVER)], [['cover'], 0]); }
  assert.ok(await until(() => me.idle, 600));
  // (It goes up and over it: in front of it from where it was clear on, until it is there.)
  const top = { id: 'top', z: 3, l: 200, t: 150, r: 1100, b: 190 };
  show(live, OWN, COVER, top); await step(2);
  put(me, 'own', 640); await step(12);
  runtime.commands.run(me, g => travelTo({ ledge: ledgeOf('top'), dx: 250, rest: 'stand' }, g, 'jetpack'));
  let was = true;
  while (!(me.anchor && !me.moving && me.y === 150)) { await step(); const is = me.behind.length > 0; assert.ok(was || !is || !me.moving, 'never behind it again on the way'); if (is && me.moving) assert.equal(inside({ canvas }, COVER), 0); was = is; }
  assert.deepEqual(me.behind, []);
  // Picked up where it shows, it is whole at once.
  show(live, OWN, COVER); await step(2);
  put(me, 'own', 706);
  assert.ok(await until(() => me.idle && me.x === 706, 400));
  await step(30);                                          // (the dust of where it came down first, on the window in front)
  assert.equal(inside({ canvas }, COVER), 0);
  input({ type: 'down', x: 712, y: me.y - 4 * me.s, pointerId: 1, button: 0 });
  input({ type: 'move', x: 660, y: 390, pointerId: 1, pressed: true });
  await step(4);
  assert.ok(me.held && me.behind.length === 0 && inside({ canvas }, COVER) > 5);
  input({ type: 'up', x: 660, y: 390, pointerId: 1 });
}));

test('a strip that only hides things cuts nobody, up in the air it is in front of everything, on a head behind what covers that one', () => scene(async ({ me, all, canvas, step, until, put, runtime, ...live }) => {
  show(live, OWN, { ...COVER, cuts: false }); await step(2);
  assert.ok(me.behind.length === 0 && inside({ canvas }, COVER) > 5);
  show(live, OWN, COVER); await step(2);
  runtime.commands.run(all.clawd, async () => arrive(all.clawd, { ledge: topLedge(me, 0), dx: 0, rest: 'stand' }));
  await step(12);
  assert.deepEqual([all.clawd.anchor.ledge.kind, all.clawd.behind, unseen(all.clawd)], ['top', ['cover'], true]);
  const air = { id: 'air', ownerId: null, kind: 'air', geom: () => ({ x1: 500, x2: 500, y: 390 }) };
  runtime.commands.run(all.clawd, async () => arrive(all.clawd, { ledge: air, dx: 0, rest: 'stand' }));
  all.clawd.nextVis = Infinity;                            // (over a window it wouldn't stay in the air)
  assert.ok(await until(() => all.clawd.anchor?.ledge === air, 300));
  await step();
  assert.deepEqual(all.clawd.behind, []);
}, { others: ['clawd'] }));

test('what it is on is under its feet also while a window covers it, and nobody else falls there', () => scene(async ({ me, step }) => {
  assert.equal(surfaceBelow(me.x, me.y - 1).ledge, ledgeOf('own'));
  assert.equal(surfaceBelow(me.x + 60, me.y - 1).ledge, FLOOR);
  me.held = true; await step(1);
  assert.equal(surfaceBelow(me.x, me.y - 1).ledge, FLOOR);
  me.held = false; await step(1);
}));

// What somebody was given to wear is nobody's own for a while: its owner's things go with what that one does next.
const GIVEN = {
  worn: ['clawd', (run, giver, me) => wearAWhile(giver, me, [[0, 0, '#D04040'], [1, 0, '#D04040']], 60000)],
  papercrown: ['recycle-bin', (run, giver, me) => run.runPair(giver, me, (g, o) => remade([g, o]))],
  duck: ['clawd', (run, giver) => run.run(giver, g => { const duck = { kind: 'duck', owner: giver, face: 1, at: () => ({ x: giver.x, y: giver.y - 60 }) }; props.add(duck); return duckOff(g, duck); })],
};
for (const [kind, [giver, gives]] of Object.entries(GIVEN)) test(`${kind}: what another one gave it to wear is covered with it`, () => scene(async ({ me, all, canvas, put, runtime, step, until, ...live }) => {
  put(all[giver], 'own', 440); put(me, 'own', 560); await step(12);
  const it = () => [...props].find(p => p.kind === kind && !p.owner);
  gives(runtime.commands, all[giver], me);
  assert.ok(await until(() => it(), 900));
  show(live, OWN, COVER);
  for (let i = 0; i < 20; i++) {
    await step();
    assert.deepEqual([me.behind, thingBehind(it())], [['cover'], ['cover']]);
    if (!fx.count()) assert.equal(inside({ canvas }, COVER), 0, `frame ${i}`);
  }
}, { others: [giver], x: null, windows: [OWN] }));

test('back on its window from a move by hand off it, it is behind the other one at once', () => scene(async ({ me, canvas, step, put, runtime }) => {
  put(me, 'own', 690); await step(12);
  let stop = false;
  runtime.commands.run(me, async g => { me.moving = true; while (!stop) await tick(g); me.moving = false; });
  await step(2);
  assert.deepEqual([me.behind, inside({ canvas }, COVER)], [['cover'], 0]);
  Object.assign(me, { x: 850, y: 150 }); await step(3);
  assert.deepEqual(me.behind, []);
  Object.assign(me, { x: 690, y: OWN.t }); await step(3);
  assert.deepEqual([me.moving, me.behind, inside({ canvas }, COVER), canvas.ctx.marks.length > 0], [true, ['cover'], 0, true]);
  stop = true;
}));

for (const [what, begins] of [['a deck chair', chairBreak], ['its bed', g => sleep(g, () => false, { bed: true })]]) {
  test(`in ${what} it is behind a window in front of the floor`, () => scene(async ({ me, canvas, step, until, runtime, ...live }) => {
    const front = { ...COVER, l: 20, r: 1180, b: 800 };
    show(live);
    runtime.commands.run(me, begins);
    assert.ok(await until(() => ['chair', 'bed'].includes(me.anchor?.ledge.kind) && !me.moving, 900));
    await step(20);
    assert.ok(me.behind.length === 0 && inside({ canvas }, front) > 5);
    show(live, front); await step(2);
    fx.clear(); await step();
    assert.deepEqual([me.behind, unseen(me), inside({ canvas }, front)], [['cover'], true, 0]);
  }, { id: 'clawd', windows: [], x: null, floor: { x1: 0, x2: 1200, y: 790 } }));
}

// ---------- clicks ----------
test('clicks: on what shows of it, not on the window over the rest, and none at all while all of it is covered', () => scene(async ({ me, runtime, put, step, input, ...live }) => {
  let regions = null;
  const clicked = [], click = (x, y) => { const took = input({ type: 'down', x, y, pointerId: 1, button: 0 }); input({ type: 'up', x, y, pointerId: 1 }); return took; };
  runtime.on('hitRegions', list => { regions = list; });
  runtime.on('click', ({ id }) => clicked.push(id));
  await step();
  assert.deepEqual([regions, click(me.x, me.y - 3 * me.s), clicked], [[], false, []]);
  put(me, 'own', 850); await step(12);
  const whole = regions[0];
  assert.ok(whole.parts.length > 0 && whole.parts.every(part => !part.exact));
  put(me, 'own', 702); await step(12);
  const { x, width, parts } = regions[0], right = me.x + (whole.x + whole.width - 850);
  assert.ok(x === COVER.r && Math.abs(x + width - right) < 1, 'from the window\'s edge to its own other side');
  assert.ok(parts.every(part => part.x >= COVER.r && part.exact === true), JSON.stringify(parts));
  assert.equal(click(COVER.r - 1, me.y - 3 * me.s), false);
  assert.deepEqual([click(COVER.r + 1, me.y - 3 * me.s), clicked], ['bit', ['bit']]);
  // The parts right beside a window give no margin over it either.
  put(me, 'own', 850); await step(12);
  const its = regions[0], beside = { ...COVER, l: its.x + its.width + 1, r: its.x + its.width + 200 };
  show(live, OWN, beside); await step(2);
  assert.equal(regions[0].width, its.width);
  assert.ok(regions[0].parts.some(part => part.exact) && regions[0].parts.every(part => part.exact || part.x + part.width < beside.l - 2));
}));

test('a snowball goes past where a window covers it, and past all of one that is covered', () => scene(async ({ me, put, step, runtime }) => {
  let host = null;
  weather.plan.createWeather = given => { host = given; };
  runtime.setOptions({ weather: { kind: 'snow' } });
  await step(4);
  delete weather.plan.createWeather;
  assert.deepEqual([host.hittable(me), host.strike(me, { start() {} }, () => {})], ['no', false]);
  put(me, 'own', 702); await step(12);
  assert.deepEqual([host.hittable(me), host.hittable(me, { x: 690, y: 380 }), host.hittable(me, { x: 712, y: 380 })], ['yes', 'no', 'yes']);
}, { weather: async () => weather }));

test('a thing that is no companion and says itself what it is behind (a snowball, a snowman) takes no clicks there either', () => scene(async () => {
  const box = { x: 650, y: 300, width: 100, height: 40 }, ball = { behind: ['cover'] };
  assert.deepEqual([coveredAt(ball, 660, 320), coveredAt(ball, 720, 320), coveredAt({ behind: [] }, 660, 320), coveredAt({}, 660, 320)], [true, false, false, false]);
  assert.deepEqual([boxesLeft(ball, [box]), boxesLeft({}, [box])], [[{ x: 700, y: 300, width: 50, height: 40, exact: true }], [box]]);
}));

test('a snowball that one holds out is clicked where it shows, and not on a window over it', async () => {
  const w = await snowy({ ids: ['bit'] }), { live } = w, { step, runtime, input } = live, { bit } = live.all;
  let regions = [];
  runtime.on('hitRegions', list => { regions = list.filter(one => one.id === 'snowball'); });
  const press = (x, y) => { const took = input({ type: 'down', x, y, pointerId: 1, button: 0 }); input({ type: 'cancel', x, y, pointerId: 1 }); return took?.thing; };
  try {
    Object.assign(live.screen, { layered: true, floor: DESK });
    show(live, OWN); await step(3);
    runtime.commands.run(bit, async () => arrive(bit, { ledge: ledgeOf('own'), dx: 500 - OWN.l, rest: 'stand' }));
    await step(12);
    w.holdsOut('bit', 560, 360, 5); await step(5);
    const [{ x, y, width, height }] = regions, half = { ...COVER, l: Math.round(x + width / 2) };
    show(live, OWN, half); await step(2);
    assert.deepEqual(bit.behind, ['cover']);
    assert.ok(regions[0].x === x && regions[0].x + regions[0].width === half.l, JSON.stringify(regions));
    assert.notEqual(press(half.l + 3, y + height / 2), 'snowball');
    show(live, OWN, COVER); await step(2);
    assert.deepEqual([regions, press(x + width / 2, y + height / 2)], [[], undefined]);
    show(live, OWN); await step(2);
    assert.deepEqual([regions[0].width, press(x + width / 2, y + height / 2)], [width, 'snowball']);
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
});

// ---------- what one does while windows cover it, and how it comes out ----------
const MINUTE = Math.ceil(60000 / 33);                      // frames

// Until it is off the screen nothing of it was drawn over that window; then it walks in over that side, whole.
async function comesInOver(side, { me, step, canvas }, over, most) {
  const beyond = () => (side === 'left' ? me.x < 0 : me.x > 1200);
  let frames = 0;
  while (!beyond() && frames++ < most) { await step(); if (!beyond()) assert.equal(inside({ canvas }, over), 0, `frame ${frames}`); }
  assert.ok(beyond(), `it went out of sight, in ${frames} frames of ${most}`);
  while (!(me.anchor && !me.moving) && frames++ < most + 600) await step();
  assert.deepEqual([me.anchor?.ledge, cutOff(me), canvas.ctx.marks.length > 5], [FLOOR, false, true]);
}

test('covered for two minutes in one go it comes in again over the nearer side of the screen, also with its life switched off', () => scene(async ({ me, step, canvas, put, ...live }) => {
  await step(MINUTE * 2 - 60);
  assert.deepEqual([me.x, me.anchor.ledge.ownerId, unseen(me)], [500, 'own', true]);
  // Seen in between, however shortly, it begins anew.
  show(live, OWN); await step(2); show(live, OWN, COVER);
  await step(MINUTE * 2 - 60);
  assert.deepEqual([me.x, me.anchor.ledge.ownerId, unseen(me)], [500, 'own', true]);
  me.nextVis = Infinity;
  await step(60);
  me.babies.push({});
  assert.equal(comesOut(me), false, 'with little ones it waits');
  me.babies.length = 0;
  assert.equal(comesOut(me), true);
  me.nextVis = 0;
  await comesInOver('left', { me, step, canvas }, COVER, 60);
}));

test('a covered sleeper comes back before taking another nap without any input', () => scene(async ({ me, step, runtime, canvas }) => {
  runtime.setOptions({ alive: true });
  await step(MINUTE * 2 - 60);
  assert.ok(me.napping && me.sleeping && unseen(me));
  await step(360);
  assert.ok(!unseen(me) && canvas.ctx.marks.length > 5);
}));

test('nowhere to be seen it stays, and half covered it stays anyway', () => scene(async ({ me, step, put, ...live }) => {
  const all = { id: 'all', z: 5, l: 0, t: 0, r: 1200, b: 800 };
  show(live, OWN, all); await step(MINUTE * 4 + 200);
  assert.deepEqual([me.x, me.anchor.ledge.ownerId, unseen(me)], [500, 'own', true]);
  show(live, OWN, COVER); put(me, 'own', 702); await step(MINUTE * 3);
  assert.deepEqual([me.x, me.anchor.ledge.ownerId, unseen(me), cutOff(me)], [702, 'own', false, true]);
}, { floor: { x1: 0, x2: 1200, y: 790 } }));

test('its own window closed, it falls behind the other one, out of sight, and comes in over the side at once', () => scene(async ({ me, step, canvas, put, ...live }) => {
  const right = { ...COVER, l: 600, r: 1000, b: 800 };
  put(me, 'own', 800); show(live, OWN, right); await step(12);
  assert.ok(unseen(me));
  show(live, right);
  await comesInOver('right', { me, step, canvas }, right, 200);
}));

test('one that ends up half behind a window it came from, on something in front of that, goes clear of it on foot', () => scene(async ({ me, step, until, canvas, put, ...live }) => {
  const long = { ...COVER, b: 800 };
  put(me, 'own', 694); show(live, OWN, long); await step(12);
  assert.ok(cutOff(me) && !unseen(me));
  show(live, long); await step(1);
  for (let i = 0; i < 900 && me.behind.length; i++) { assert.ok(me.x > 0 && me.x < 1200); assert.equal(inside({ canvas }, long), 0); await step(); }
  assert.ok(await until(() => me.idle && !me.moving, 600));
  assert.deepEqual([me.behind, cutOff(me), me.x > 0 && me.x < 1200], [[], false, true]);
}));

test('covered, it only does what it can do where it is, and nothing with others', () => scene(async ({ me, all, put, step, input, ...live }) => {
  const been = new Set();
  put(all.clawd, 'own', 900); await step(12);
  assert.ok(!cutOff(all.clawd));
  live.runtime.setOptions({ alive: true });
  for (let i = 0; i < MINUTE * 1.8; i++) {
    if (i % 300 === 0) input({ type: 'key' });             // (somebody is there: no nap)
    await step();
    been.add(me.anchor?.ledge.ownerId ?? me.along?.ownerId ?? me.dest?.ledge.ownerId);
    if (me.idle && all.clawd.idle && !unseen(all.clawd)) for (const start of ['playWith', 'takeAlong']) for (const [a, b] of [[me, all.clawd], [all.clawd, me]]) assert.equal(hooks[start](a, [b], async () => {}), false);
  }
  assert.deepEqual([...been], ['own']);
}, { others: ['clawd'] }));

const low = { id: 'low', z: 1, l: 200, t: 600, r: 1000, b: 790 }, high = { id: 'high', z: 2, l: 900, t: 200, r: 1190, b: 790 };
test('leaning at a window\'s side it isn\'t cut off by that window: only what is drawn of it counts', () => scene(async ({ me, step, runtime, ...live }) => {
  const spot = findSpots(me, { only: 'lean' }).map(c => c.spot).find(({ ledge }) => ledge.id.includes('high'));
  runtime.commands.run(me, async () => arrive(me, spot)); await step(40);
  assert.deepEqual([me.anchor.rest, me.behind, me.bbox.r <= high.l, cutOff(me)], ['lean', ['high'], true, false]);
  // By one that lies over half of it, it is.
  show(live, low, high, { id: 'third', z: 3, l: me.bbox.l - 100, t: 300, r: me.x, b: 790 }); await step(1);
  assert.deepEqual([me.anchor.rest, cutOff(me)], ['lean', true]);
}, { id: 'clawd', windows: [low, high], x: null }));

test('covered, the pointer beside it doesn\'t call it, it takes nobody\'s place, and makes no room', () => scene(async ({ me, all, put, step, input, ...live }) => {
  const line = { id: 'line', z: 3, l: 400, t: 400, r: 600, b: 420 };
  me.does = { pointer: true };
  show(live, OWN, COVER, line); put(all.clawd, 'line', 500); await step(40);
  const asked = async () => { input({ type: 'move', x: me.x, y: me.bbox.b + 5 * me.s, pointerId: 'one' }); await step(60); return [calls(me), overSomebody(all.clawd)]; };
  assert.deepEqual([unseen(me), cutOff(all.clawd), ...await asked()], [true, false, false, false]);
  const { x } = me;
  hooks.makeRoom([all.clawd]); await step(20);
  assert.equal(me.x, x);
  show(live, { ...OWN, z: 3 }, COVER, line); await step(2);
  assert.deepEqual([unseen(me), ...await asked()], [false, true, true]);
}, { others: ['clawd'] }));

test('a Show me brings all it needs to where they can be seen, and then begins', () => scene(async ({ me, all, put, step, until, runtime }) => {
  put(all.clawd, 'own', 440); await step(12);
  assert.ok(unseen(me) && unseen(all.clawd));
  let shown = null, thought = 0, fought = 0;
  runtime.showMe.play('clawd', 'think').then(answer => { shown = answer; });
  for (let i = 0; i < 1500 && !shown; i++) { await step(); if (all.clawd.think) { thought++; assert.equal(cutOff(all.clawd), false); } }
  assert.ok(shown?.played && thought > 5);
  put(me, 'own', 500); await step(12); shown = null;
  runtime.showMe.play('bit', 'fight.duel', { with: 'clawd' }).then(answer => { shown = answer; });
  for (let i = 0; i < 3000 && !fought; i++) { await step(); if (duelOn()) fought++; }
  assert.deepEqual([fought, me, all.clawd].map(one => (one === 1 ? 'a duel' : cutOff(one))), ['a duel', false, false], JSON.stringify(shown));
}, { others: ['clawd'] }));

test('an evil one comes out at once', () => scene(async ({ me, step, canvas, runtime, input }) => {
  runtime.setOptions({ alive: true });
  me.evil = { until: Infinity, chased: new Set(), calmDown() {} };
  await comesInOver('left', { me, step, canvas }, COVER, 120);
}));

test('covered, there is nothing about the snow for it, and as much as before once it is seen', () => scene(async ({ me, put, step, runtime }) => {
  const real = Date.now;
  let wall = Date.UTC(2030, 0, 1, 12);
  Date.now = () => wall;
  const play = async n => { for (let i = 0; i < n; i++) { wall += 33; await step(); } };
  try {
    runtime.setOptions({ weather: { kind: 'snow', often: 'rarely', started: wall, bottom: true } });
    for (let i = 0; i < 200 && !hooks.weather; i++) await play(1);
    hooks.weather.depthAt = hooks.weather.drawnAt = () => 3;
    await play(800);
    assert.deepEqual([unseen(me), hooks.weather.things(me).length, hooks.weather.notice(me)], [true, 0, null]);
    put(me, 'own', 850); await play(12);
    assert.deepEqual([unseen(me), hooks.weather.things(me).length > 0, typeof hooks.weather.notice(me)], [false, true, 'function']);
  } finally { Date.now = real; }
}, { weather: () => import('../engine/weather/index.js') }));
