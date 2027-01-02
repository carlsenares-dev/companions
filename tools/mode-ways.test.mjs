import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Count the decision separately from the animation, which has its own draws.
let rolls, plans, loops, attempts;
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (url.endsWith('/runtime/index.js')) return { ...result,
    source: result.source.toString().replace('inspect: { all, cast,', '$& run,') };
  if (!/\/(mode-trips|beeline)\.js$/.test(url)) return result;
  const source = result.source.toString()
    .replace('Math.random() < check.travel.far', 'globalThis.farDraw() < check.travel.far')
    .replace('function plan(check, spot, from, after = false) {', '$& globalThis.planned(check);')
    .replaceAll('await loop(g,', 'globalThis.looped(); await loop(g,')
    .replace('skip = best.spot;', '$& globalThis.departure(best);');
  return { ...result, source };
} });
globalThis.farDraw = () => (++rolls === 1 ? 0 : .99);
globalThis.planned = check => plans.push([check.me.anchor, check.me.dest, check.me.pose.sit]);
globalThis.looped = () => loops++;
globalThis.departure = best => attempts.push(best);

const { live, WINDOW } = await import('./lib/live.mjs');
const { trips } = await import('../engine/mode-trips.js');
const { travelTo, WAYS, upInstead, arrive } = await import('../engine/travel.js');
const { FLOOR, discoverLedges } = await import('../engine/world.js');
const { isCurrent, tick } = await import('../engine/core.js');
const { hooks } = await import('../engine/acts.js');
const { free } = await import('../engine/abilities/company.js');
const { baseOf, bodyAt } = await import('../engine/companion.js');
const { unseen } = await import('../engine/cover.js');

async function desk(t, mode = 'ambient', id = 'clawd', size = 3, pixelScale = 1) {
  rolls = loops = 0; plans = []; attempts = [];
  const w = await live([id, 'bit'], { size, surfaces: [{ ...WINDOW, ownerId: 'desk' }], options: { mode, pixelScale } });
  const a = w.me(id), b = w.me('bit'), old = { ...WAYS };
  t.after(async () => { Object.assign(WAYS, old); await w.close(); assert.deepEqual(w.errors, []); });
  await w.until(() => a.idle && b.idle);
  w.place(id, 'floor', 480);
  w.place('bit', 'floor', 1000);
  await w.frame();
  const top = { ledge: discoverLedges().find(l => l.id === 'window'), dx: 380, rest: 'stand' };
  const act = async (script, what = 'near') => {
    assert.ok(w.runtime.inspect.run(a, what, script));
    for (let i = 0; i < 800 && !a.idle; i++) await w.frame(50);
    assert.ok(a.idle);
  };
  return { w, a, b, act, top };
}
const floor = dx => ({ ledge: FLOOR, dx, rest: 'stand' });

test('an Ambient far refusal is decided in the original pose', async t => {
  const { a, act, top } = await desk(t);
  let result, original;
  await act(async g => {
    original = a.anchor; a.pose.sit = true;
    result = await travelTo(top, g, 'hop', false, 'life');
  });
  assert.equal(result, 'refused');
  assert.equal(plans.length, 1);
  const [[anchor, dest, sitting]] = plans;
  assert.equal(anchor, original);
  assert.equal(dest, null);
  assert.equal(sitting, true, 'the trip must be judged before standing up');
  assert.equal(a.anchor, original);
  assert.equal(rolls, 0);
});

test('one far roll across standing and a moving window, including a shuffle', async t => {
  const { w, a, act, top } = await desk(t, 'relaxed');
  let result;
  await act(async g => {
    a.pose.sit = true;
    const trip = travelTo(top, g, 'hop', false, 'life');
    w.screen.surfaces[0].y -= 40;
    result = await trip;
  }, 'shuffle');
  assert.equal(plans.length, 2);
  assert.equal(rolls, 1);
  assert.equal(result, 'there');
  assert.equal(a.y, 460);
});

test('a same-floor walk is local, a flight is measured even on the same floor', async t => {
  const { a, b, act } = await desk(t, 'ambient', 'spark');
  let answer;
  await act(async g => { answer = await travelTo(floor(700), g, undefined, true, 'life'); });
  assert.equal(answer, 'refused');
  assert.equal(a.x, 480);
  assert.ok(trips.friends(a, b));
  assert.equal(trips.friends(b, a), false);
});

test('a short vertical gap includes the approach and the walk from the landing', async t => {
  const { w, a, b, act } = await desk(t);
  w.screen.surfaces[0].y = 850;
  w.place('bit', 'window', 480);
  await w.frame();
  const answers = [];
  await act(async () => {
    answers.push(free(a, b));
    w.place('clawd', 'floor', 800);
    w.place('bit', 'window', 800);
    answers.push(free(a, b));
  }, 'watch');
  assert.deepEqual(answers, [false, true]);
  w.place('bit', 'window', 420);
  a.mode = 'relaxed';
  assert.equal(trips.friends(a, b), false);
  b.mode = 'relaxed';
  assert.equal(trips.friends(a, b), true);
});

test('an Ambient sender cannot start a bystander', async t => {
  const { a, b } = await desk(t);
  const gen = b.gen;
  hooks.makeRoom([a], 800);
  assert.equal(b.gen, gen);
});

test('a small action ends on a far trip, a medium action has no distance roll', async t => {
  const { a, act, top } = await desk(t, 'relaxed');
  const results = [];
  for (const size of ['small', 'medium']) await act(async g => {
    try { results.push(await travelTo(top, g, 'hop')); }
    finally { results.push(isCurrent(g)); }
  }, { id: 'watch', size });
  assert.deepEqual(results, [false, 'there', true]);
  assert.equal(a.y, 500);
  assert.equal(rolls, 0);
});

test('upInstead cannot launch a jetpack inside a small move', async t => {
  const { a, act } = await desk(t);
  a.design = { ...a.design, moves: { ...a.design.moves, travel: [] } };
  const ways = [];
  WAYS.jetpack = async () => { ways.push('jetpack'); };
  WAYS.hop = async () => { ways.push('hop'); };
  await act(async g => {
    const trip = travelTo(floor(530), g, 'walk');
    await upInstead(floor(530), g, FLOOR);
    await trip;
  });
  assert.deepEqual(ways, ['hop']);
  assert.equal(a.x, 530);
});

test('the bee bumbles all the way at a small scale', async t => {
  const { a, act } = await desk(t, 'ambient', 'bee', 2);
  let result;
  await act(async g => { result = await travelTo(floor(590), g, undefined, false, 'life'); });
  assert.equal(result, 'there');
  assert.equal(a.x, 590);
  assert.equal(loops, 0);
});

for (const u of [1, 2, 2.5]) test('an asked bee loops only on the long way at scale ' + u, async t => {
  const { a, act } = await desk(t, 'ambient', 'bee', 2, u);
  const counts = [];
  await act(async g => {
    for (const distance of [120, -121]) {
      await travelTo(floor(a.x + distance * u), g, 'beeline');
      counts.push(loops);
    }
  }, { id: 'scene', asked: true });
  assert.deepEqual(counts, [0, 2]);
});

test('Corner has one change available for the whole trip', async t => {
  const { a, act } = await desk(t, 'ambient', 'corner', 2);
  const { nextColor } = await import('../engine/abilities/edgecolors.js');
  let changes;
  await act(async g => {
    const trip = travelTo(floor(595), g, undefined, false, 'life');
    const first = a.edge || 0;
    nextColor(a); nextColor(a);
    await trip;
    changes = a.edge - first;
  });
  assert.equal(changes, 1);
  assert.equal(a.x, 595);
});

test('rescues compare all classes, honor a switch and retry once on loss', async t => {
  const { a, act, w } = await desk(t);
  w.screen.surfaces.push({ ...WINDOW, id: 'other', y: 200 });
  a.does = { ...a.does, wormhole: false };
  a.design = { ...a.design, moves: { ...a.design.moves, travel: [] } };      // (who has ways of its own takes none of these)
  const { best, choices } = trips.compare(a, 'back');
  assert.equal(best.name, 'jetpack');
  assert.ok(choices.some(c => c.rank === 4));
  assert.ok(!choices.some(c => c.name === 'wormhole'));
  let starts = 0;
  WAYS.jetpack = async (spot, g) => { starts++; await tick(g); a.x += 8; a.y = spot.ledge.geom().y; };
  let result, live;
  await act(async g => { result = await trips.rescue(g, 'back'); live = isCurrent(g); });
  assert.equal(attempts.length, 2);
  assert.equal(starts, 2, 'a rescue was refused');
  assert.equal(attempts[0].spot.ledge.id, 'window');
  assert.equal(attempts[1].spot.ledge.id, 'other');
  assert.ok(live && result === 'refused' && a.anchor);
});

// Windows in front of everything, [from, to] each, down to the floor.
function covering(w, ...list) {
  w.screen.occluders = list.map(([l, r, t = 300], i) => ({ id: 'front' + i, l, r, t, b: 899, z: 5 + i }));
}
const roomBeside = (me, spot, w) => {
  const g = spot.ledge.geom(), { l, r } = bodyAt(me, g.x1 + spot.dx, g.y);
  return Math.min(...w.screen.occluders.map(o => Math.max(o.l - r, l - o.r)));
};
const SHELF = { ...WINDOW, id: 'shelf', y: 200 };

// (`fox`: wider than what decides whether somebody shows at all.)
for (const [id, keepFree] of [['clawd', false], ['clawd', true], ['fox', false], ['fox', true]]) test(`under a window it walks the few steps to the free floor beside it, and no farther than that: ${id}${keepFree ? ', text kept free' : ''}`, async t => {
  const { a, w } = await desk(t, 'ambient', id);
  w.screen.keepFree = keepFree;
  w.place('bit', 'window', 1100);
  w.screen.surfaces.push(SHELF);
  for (const [from, to, side] of [[300, 1500, -1], [0, 620, 1]]) {
    covering(w, [from, to]); await w.frame();
    const { name, spot, direct } = trips.compare(a, 'moveOn').best, room = roomBeside(a, spot, w);
    assert.deepEqual([name, baseOf(spot)], ['walk', FLOOR]);
    assert.equal(Math.sign(spot.dx - a.x), side);
    assert.ok(room >= 3 && room < 4, `all of it has room, and three points: ${room}`);
    assert.ok(direct <= 300);
  }
  // Both sides are too far to walk in front of that window: up to the close shelf.
  covering(w, [0, 1350]); await w.frame();
  const { best, choices } = trips.compare(a, 'moveOn');
  assert.equal(best.spot.ledge.id, 'shelf');
  if (id === 'clawd') assert.deepEqual([best.name, best.size], ['hop', 'small']);     // (the other one has a way of its own)
  assert.equal(choices.some(c => c.name === 'walk'), keepFree);
  const { surfaces } = w.screen;
  w.place('bit', 'floor', 100);
  w.screen.surfaces = []; await w.frame();
  assert.equal(trips.compare(a, 'moveOn').best?.name, keepFree ? 'walk' : undefined, 'farther only where there is nothing else');
  w.screen.surfaces = surfaces;
  w.place('bit', 'window', 1100);
  // Between two windows, and between one and the end of the screen, where only some of it would fit: not there either.
  const wide = 2 * bodyAt(a, 0, 880).r;
  for (const gap of [[[0, 300], [300 + wide + 4, 1350]], [[wide + 1, 1350, 300]]]) {
    w.place(id, 'floor', Math.min(480, gap.at(-1)[0] + 120));
    covering(w, ...gap); await w.frame();
    assert.notEqual(trips.compare(a, 'moveOn').best.spot.ledge, FLOOR, JSON.stringify(gap));
  }
  w.place(id, 'floor', 480);
  covering(w, [0, 300], [300 + wide + 7, 1350]); await w.frame();
  assert.equal(trips.compare(a, 'moveOn').best.spot.ledge, FLOOR, 'and there as soon as all of it has room');
});

for (const u of [1, 2]) test(`a window over only a point or two of it: a short step away from that, at scale ${u}`, async t => {
  const { a, w } = await desk(t, 'ambient', 'clawd', 3, u);
  w.place('bit', 'window', 1100);
  w.screen.surfaces.push(SHELF);
  for (const [over, side] of [[0.5, 1], [1, 1], [2, 1], [1, -1], [2, -1]]) {
    const at = a.x + side * (8 * a.s - over * u);
    covering(w, side > 0 ? [at, 1500] : [0, at]); await w.frame();
    const { name, spot, direct } = trips.compare(a, 'moveOn').best, room = roomBeside(a, spot, w) / u;
    assert.deepEqual([name, baseOf(spot), Math.sign(spot.dx - a.x)], ['walk', FLOOR, -side], `${over} ${side}`);
    assert.ok(room >= 3 && room < 4 && direct > 2 && direct < 30, `${over} ${side}: ${room}, ${direct}`);
  }
});

// Where windows hide who is behind them (`layered`): on the floor, and on a window's edge with another one in front of it.
for (const mode of ['ambient', 'relaxed', 'lively']) for (const on of ['floor', 'window']) {
  test(`two minutes behind a window in ${mode}, on the ${on}: ${mode === 'lively' ? 'in over the side of the screen' : 'out beside it on foot'}`, async t => {
    const { a, b, w } = await desk(t, mode);
    Object.assign(w.screen, { layered: true });
    w.screen.surfaces.push(SHELF);
    w.place('bit', 'shelf', 1400);
    covering(w, [300, 1400]);
    w.screen.occluders[0].t = 330;
    if (on === 'window') w.screen.occluders.push({ id: 'desk', l: 96, r: 1504, t: 500, b: 899, z: 1 });
    w.place('clawd', on, 480);
    await w.frame();
    assert.ok(unseen(a));
    const ledge = baseOf(a.anchor), { y } = a, been = [];
    await w.play(119000, 50);
    assert.deepEqual([a.x, unseen(a)], [480, true], 'not earlier');
    await w.until(() => { been.push([a.x, a.y]); return !unseen(a) && a.idle; }, 20000);
    const beyond = been.some(([x]) => x < 0);
    if (mode === 'lively') { assert.ok(beyond); return; }
    assert.ok(!beyond);
    assert.equal(baseOf(a.anchor), ledge);
    assert.ok(been.every(([, at]) => at === y), 'it stayed on what it was on');
    const room = 300 - bodyAt(a, a.x, a.y).r;
    assert.ok(room >= 3 && room < 4, `${room}`);
    assert.ok(b.anchor);
  });
}

test('out of sight it goes elsewhere where the free part of its surface is too far or too small', async t => {
  const { a, w } = await desk(t);
  Object.assign(w.screen, { layered: true });
  w.screen.surfaces.push(SHELF);
  w.place('bit', 'window', 1550);
  const wide = 2 * bodyAt(a, 0, 880).r;
  for (const windows of [[[0, 1350]], [[0, 300], [300 + wide + 4, 1350]]]) {
    covering(w, ...windows); await w.frame();
    assert.ok(unseen(a));
    assert.equal(trips.compare(a, 'sight').best.spot.ledge.id, 'shelf');
  }
});

test('looking beside the windows asks the world for nothing more', async t => {
  const { a, w } = await desk(t);
  let looks = 0;
  const { surfaces } = w.screen;
  Object.defineProperty(w.screen, 'surfaces', { get: () => { looks++; return surfaces; } });
  for (const layered of [false, true]) for (const reason of ['moveOn', 'sight']) {
    w.screen.layered = layered;
    covering(w, [300, 900]); await w.frame();
    looks = 0;
    assert.equal(trips.compare(a, reason).best.name, 'walk');
    assert.equal(looks, 1);
  }
});

test('awake floor time survives walks, skips sleep and has one oldest claim', async t => {
  const { a, b, w } = await desk(t);
  a.living = a.gen; b.living = b.gen;
  const now = w.now;
  b.sleeping = true;
  trips.floorTime(b, now + 50000);
  b.sleeping = false;
  a.along = FLOOR; a.anchor = null;
  trips.floorTime(a, now + 600000);
  a.along = null; arrive(a, floor(510));
  for (const me of [a, b]) trips.floorTime(me, now + 1200001);
  assert.ok(trips.due(a) && !trips.due(b));
  // Both clocks must see the same last minute. Otherwise b gains 60 s
  // against a after skipping just 50 s asleep.
  for (const me of [a, b]) trips.floorTime(me, now + 1260000);
  assert.ok(trips.due(a) && !trips.due(b));
  w.pass(1260000);
  w.screen.surfaces = [];
  await trips.back({ me: a, n: a.gen });
  assert.ok(!trips.due(a) && trips.due(b));
  trips.floorTime(a, w.now + 119999);
  assert.ok(!trips.due(a));
});
