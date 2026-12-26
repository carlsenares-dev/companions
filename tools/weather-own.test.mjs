// What a few companions do with lying snow that only they do (`snow` in an ability, "weather" in a design's moves), with the real weather on made-up windows
// and in the real runtime: each plays to its end wherever it can stand, in little snow and in much and without any, and leaves nothing behind; what it takes
// from the snow and what it puts there; and who does it how often.   node --test tools/weather-own.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { MINUTE, NOON, S, W, bring, cast, close, env, hooks, open, startRun } from './lib/snow-stage.mjs';     // (first: its canvas takes every call)
import { live, ids, designs } from './lib/live.mjs';
import { crooked } from './lib/pretend-stage.mjs';
import { ability } from '../engine/abilities.js';
import { snowUnder } from '../engine/abilities/insnow.js';
import { forecast } from '../engine/abilities/weatherfrog.js';
import { resetPose } from '../engine/companion.js';
import { wait } from '../engine/core.js';
import { lookFor } from '../engine/skins.js';
import { props } from '../engine/stage.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { playInSnow } from '../engine/weather/index.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { FLOOR } from '../engine/world.js';
import { evenDrifts, layOn } from './lib/snow-lays.mjs';

const realNow = Date.now, realRandom = Math.random;
afterEach(() => { close(); Date.now = realNow; Math.random = realRandom; });

// Everybody with a way of its own, and that way.
const { mounds } = SNOW_WEATHER;
const wayOf = id => designs[id].moves?.weather?.[0], WAYS = ids.filter(wayOf);
await bring(...WAYS, 'clawd', 'zeus');
const playIt = me => ability(wayOf(me.design.id)).snow;
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} instead of ${b}`);
const total = list => list.reduce((sum, h) => sum + h, 0);

// A window in the middle of the screen, `free` units under another one's lower edge if that is said. Snow lies on both it and the floor.
const HERE = [300, 400, 1300, 700];
const mine = me => [...props].filter(p => p.owner === me).map(p => p.kind);
const asBefore = (me, what) => assert.deepEqual([crooked(me), mine(me), me.alpha, me.pose.variant ?? null], [[], [], 1, null], what);

// ---------- each of them ----------
// Snow lies there, so many units high at most (all of it: as it came down).
async function lying(page, on, most = Infinity) {
  await page.lie();
  const ledge = page.surface(on);
  for (let x = S / 2; x < W; x += S) { const more = hooks.weather.depthAt(ledge, x) - most; if (more > 0) hooks.weather.take(ledge, x, more); }
}
// Its scene from its first frame to its last: how long it took, or false when there was no room for it. `during(t)`: before each frame.
async function scene(page, me, { each = 33, during = null, cut = Infinity } = {}) {
  const from = page.now, g = startRun(me);
  let end = null, failed = null;
  playIt(me)(g).then(did => { end = did === false ? false : page.now - from; }, e => { failed = e; });
  await null; await null;
  for (let t = 0; end === null && !failed; t += each) {
    if (t > 20000) throw new Error(`${me.design.id} never ends`);
    if (t >= cut) { startRun(me); await page.frame(each); return null; }
    await during?.(t);
    await page.frame(each);
  }
  hooks.weather.wades(g, 0);
  if (failed) throw failed;
  if (end === false) assert.equal(page.now, from, `${me.design.id} says there is no room before anything has moved`);
  return end;
}
// At rest where it stands, as before.
function atRest(page, me, on, what) {
  const { x1, x2, y } = page.surface(on).geom();
  asBefore(me, what);
  assert.deepEqual([me.anchor?.ledge.id, me.anchor?.rest, me.moving, page.errors], [on, 'stand', false, []], what);
  near(me.x, x1 + me.anchor.dx, 0.01, what); near(me.y, y, 0.01, what);
  assert.ok(me.x >= x1 && me.x <= x2, `${what}: past the end`);
}
const LONG = { capybara: 12500 }, WIDE = { capybara: 10 }, PASSING = ['speech', 'splash', 'ripple'], FREE = { a: HERE };

for (const id of WAYS) test(`${id}: plays to its end in little snow, in more and in all there can be, on a window and on the floor, and takes no more than lies there`, async () => {
  for (const [on, most] of [['a:top', 1], ['a:top', 3], ['a:top', Infinity], ['floor', 1], ['floor', 3], ['floor', Infinity]]) {
    const page = await open(FREE), what = `${id} on ${on}, ${most} units`;
    await lying(page, on, most);
    const me = page.add(id, on, 800), before = page.depths(on), { take, put } = hooks.weather;
    let taken = 0, offered = 0, stayed = 0;
    hooks.weather.take = (ledge, x, units) => { assert.ok(units > 0, what); const did = take(ledge, x, units); taken += did; return did; };
    hooks.weather.put = (ledge, x, units) => { assert.ok(units > 0, what); const did = put(ledge, x, units); offered += units; stayed += did; return did; };
    const ms = await scene(page, me);
    assert.ok(ms >= 2900 && ms <= (LONG[id] ?? 8600), `${what} takes ${ms} ms`);
    atRest(page, me, on, what);
    await page.play(1500);
    const after = page.depths(on);
    assert.ok(after.every(h => h >= 0 && h <= SNOW_WEATHER.heights[on === 'floor' ? 'floor' : 'window'] + 1e-6), what);
    // (What is trodden on lies lower, too: nothing else does, and none comes from nowhere.)
    const lost = total(before) - taken + stayed - total(after);
    assert.ok(lost > -1e-3 && lost < 66, `${what}: the snow's account, ${lost} too few`);
    assert.ok(offered <= taken + 1e-3, `${what}: ${offered} thrown up of ${taken}`);
  }
});
for (const id of WAYS) test(`${id}: in a high hill as they come by themselves it plays to its end, too, and stands there as before`, async () => {
  const page = await open(FREE, { deep: null });
  for (let k = 0; k < 2; k++) { page.snow(); await page.pass(5 * MINUTE, 1000); }
  const deep = page.depths('a:top'), top = deep.indexOf(Math.max(...deep)), me = page.add(id, 'a:top', (top + 0.5) * S);
  assert.ok(deep[top] > 7, `${deep[top]} units`);
  const ms = await scene(page, me);
  assert.ok(ms >= 2900 && ms <= (LONG[id] ?? 8600), `${ms} ms`);
  atRest(page, me, 'a:top', id);
  assert.ok(page.depths('a:top').every(h => h >= 0 && h <= SNOW_WEATHER.heights.window + 1e-6));
});
for (const id of WAYS) test(`${id}: at the end of an edge, small and large, in snow and without: it ends as it began, or there is no room for it and nothing has moved`, async () => {
  let played = 0;
  for (const dry of [false, true]) for (const size of [-2, 0, 2]) for (const x of [308, 340, 800, 1260, 1292]) {
    const page = await open(FREE), what = `${id}, size ${size}, at ${x}${dry ? ', dry' : ''}`;
    if (!dry) await lying(page, 'a:top');
    const me = page.add(id, 'a:top', x, { size });
    const ms = await scene(page, me, { each: 48 });
    if (ms !== false) played++;
    if (x === 800) assert.ok(ms, `${what}: there is room`);
    atRest(page, me, 'a:top', what);
    assert.ok(page.depths('a:top').every(h => h >= 0 && (!dry || h === 0)), what);
  }
  assert.ok(played >= (WIDE[id] ?? 14), `${id}: ${played} of 30`);
});
for (const id of WAYS) test(`${id}: its window is moved by 120 pixels in the middle of it, and it goes along`, async () => {
  for (const dry of [false, true]) {
    const page = await open(FREE);
    if (!dry) await lying(page, 'a:top');
    const long = await scene(page, page.add(id, 'a:top', 800), { each: 33 });
    for (const part of [0.15, 0.35, 0.55, 0.75, 0.9]) {
      const page = await open(FREE);
      if (!dry) await lying(page, 'a:top');
      const me = page.add(id, 'a:top', 800), what = `${id} at ${part}${dry ? ', dry' : ''}`, own = () => [...props].filter(p => p.owner === me && Number.isFinite(p.x));
      let moved = false, last = me.x, off = 0;
      await scene(page, me, { during: t => {
        const now = me.x - (moved ? 120 : 0);
        assert.ok(Math.abs(now - last) < 20 * me.s * 0.25, `${what}: from ${last} to ${now} in one frame`);
        near(me.y, moved ? 460 : 400, 0.01, `${what}: on its window`);
        for (const prop of own()) if (Math.abs(prop.x - me.x) > 45 * me.s) off++;
        last = now;
        if (!moved && t >= long * part) { moved = true; page.see({ a: [420, 460, 1420, 760] }); me.x += 120; me.y += 60; }
      } });
      assert.ok(moved, what);
      assert.equal(off, 0, `${what}: its things stay with it`);
      atRest(page, me, 'a:top', what);
    }
  }
});
for (const id of WAYS) test(`${id}: cut short at any moment, nothing of it is left, and it is in the snow no deeper than anybody`, async () => {
  for (const dry of [false, true]) {
    const page = await open(FREE);
    if (!dry) await lying(page, 'a:top');
    const long = await scene(page, page.add(id, 'a:top', 800));
    page.stand(cast[0], 'a:top', 800);
    for (let cut = 60; cut < long - 200; cut += dry ? 330 : 170) {
      const me = cast[0], feet = watchFeet(page);                                                                    // (what it says and a splash the runtime takes away: below)
      if (!dry) for (let x = S / 2; x < W; x += S) hooks.weather.put(page.surface('a:top'), x, 9);      // (all that fits)
      assert.equal(await scene(page, me, { cut }), null);
      assert.deepEqual([mine(me).filter(kind => !PASSING.includes(kind)), page.errors, dry || feet()?.rows <= 1], [[], [], true], `${id} after ${cut} ms${dry ? ', dry' : ''}`);
      feet.done();
      Object.assign(me, { rot: 0, jump: 0, sink: 0, bob: 0, alpha: 1, rotAround: 'feet' }); resetPose(me);
      page.stand(me, 'a:top', 800);
    }
  }
});

for (const id of WAYS) test(`${id}: in each of its own outfits, to either side`, async () => {
  for (const skin of Object.keys(designs[id].skins ?? {})) for (const face of [1, -1]) {
    const page = await open(FREE), what = `${id} in ${skin}`;
    await lying(page, 'a:top');
    const me = page.add(id, 'a:top', 800);
    Object.assign(me, { skin, look: lookFor(me.design, skin), face });
    const ms = await scene(page, me, { each: 48 });
    // (Only one that melts the snow has no such way in an outfit that isn't hot.)
    if (designs[id].body.hot && me.look.design && !me.look.design.body.hot) assert.equal(ms, false, what); else assert.ok(ms, what);
    atRest(page, me, 'a:top', what);
  }
});

// The real runtime: whatever ends it, it stands there afterwards as ever.
const TOP = { id: 'window', ownerId: 'one', kind: 'edge', x1: 100, x2: 1500, y: 500 }, BEHIND = { id: 'one', l: 100, r: 1500, t: 500, b: 800, z: 1 };
let start = 1e9;
async function winter(who, play, more = {}) {
  start += 1e8;
  const uneven = evenDrifts(SNOW_WEATHER), world = await live(who, { weather: () => import('../engine/weather/index.js'), start, surfaces: [TOP], occluders: [BEHIND], ...more }), from = world.now;
  Date.now = () => NOON + world.now - from;
  try {
    const snow = async () => {
      world.runtime.setOptions({ weather: { kind: 'snow', often: 'rarely', started: Date.now(), bottom: true } });
      await world.until(() => hooks.weather);
      await world.play(100); world.pass(4.8 * MINUTE); await world.play(100);
      for (const at of [{ ...TOP, geom: () => TOP }, FLOOR]) layOn(hooks.weather, at, env.S);      // (under the window, too)
      await world.play(100);
    };
    await play({ world, snow, me: world.me });
    assert.deepEqual(world.errors, []);
  } finally { Date.now = realNow; await world.close(); uneven(); }
}
for (const id of WAYS) test(`${id}: picked up, its window closed, the weather switched off or sent away in the middle of it, it is as before`, () => winter([id], async ({ world, snow, me }) => {
  const { runtime } = world, it = me(id), begin = () => { runtime.commands.run(it, playInSnow); };
  await snow();
  world.place(id, 'window', 800);
  begin();
  await world.play(50, 33);
  const long = await world.until(() => it.idle, 20000);
  const ENDS = {
    async picked() { const drop = world.pickUp(id); await world.play(200, 33); drop(); },
    async closed() { const { surfaces, occluders } = world.screen; world.screen.surfaces = []; world.screen.occluders = []; await world.play(900, 33); world.screen.surfaces = surfaces; world.screen.occluders = occluders; },
    async off() { runtime.setOptions({ weather: { kind: 'off' } }); await world.play(100, 33); },
    async away() { runtime.setOnScreen(id, false); await world.until(() => !runtime.inspect.cast.includes(it)); runtime.setOnScreen(id, true); await world.until(() => runtime.inspect.cast.includes(it)); },
  };
  for (const [how, ends] of Object.entries(ENDS)) for (const part of [0.1, 0.3, 0.45, 0.6, 0.75, 0.9]) {
    world.place(id, 'window', 800);
    begin();
    await world.play(long * part, 33);
    await ends();
    await world.until(() => it.idle && it.anchor && !it.moving, 40000);
    await world.play(300, 33);
    asBefore(it, `${id}, ${how} at ${part}`);
    assert.deepEqual(world.errors, [], `${id}, ${how} at ${part}`);
    if (how === 'off') { await world.play(500, 33); await snow(); }
  }
}));

// ---------- how often ----------
test('of its own accord it does something in the snow as often as anybody, two times in three what only it does and else a ball; Dino and Nugget never a ball', async () => {
  const never = [], offers = me => hooks.weather.things(me).map(([what, share, , rest]) => [what, share, rest]);
  let page = null;
  const lie = async () => { page = await open(FREE); await page.lie(); };
  for (const id of WAYS) {
    await lie();
    const clawd = page.add('clawd', 'a:top', 500);
    assert.ok(offers(clawd).length);
    const me = page.add(id, 'a:top', 1000), way = ability(wayOf(id)), { snow } = way, TIMES = 400;
    let own = 0, room = true;
    // By itself, some minutes after the last time: what it does for the next `ms`, and what is seen of it.
    const next = async ms => {
      startRun(me);
      Object.assign(me, { rot: 0, jump: 0 });
      await page.frame(5 * MINUTE, 33);
      const seen = new Set();
      hooks.weather.things(me)[0][2](startRun(me)).catch(() => {});
      for (let t = 0; t < ms; t += 50) { await page.frame(50); for (const kind of mine(me)) seen.add(kind); }
      return seen;
    };
    way.snow = async () => { if (!room) return false; own++; };
    try {
      assert.deepEqual(offers(me), offers(clawd), `${id}: as often as one without a way of its own`);
      for (let n = 0; n < TIMES; n++) await next(0);
      if (own === TIMES) never.push(id); else near(own / TIMES, 2 / 3, 0.1, `${id}: how often`);
      assert.deepEqual(hooks.weather.things(me), [], `${id}: and then nothing for a while`);
      // Where there is no room for it, it is the ball, or a look around.
      room = false;
      assert.equal((await next(3000)).has('snowball'), !never.includes(id), `${id}: without room`);
    } finally { way.snow = snow; startRun(me); }
  }
  assert.deepEqual(never.sort(), ['baby-dragon', 'dino']);
  await lie();
  const nugget = page.add('baby-dragon', 'a:top', 1000), ball = [...Array(12)];
  nugget.look = lookFor(nugget.design, 'frost');
  for (const n of ball.keys()) { await page.frame(5 * MINUTE, 33); hooks.weather.things(nugget)[0][2](startRun(nugget)).catch(() => {}); let seen = false; for (let t = 0; t < 2500; t += 50) { await page.frame(50); seen ||= mine(nugget).includes('snowball'); } ball[n] = seen; }
  assert.deepEqual(ball, ball.map(() => true), 'but in its icy outfit always one');
  startRun(nugget);
});
test('it is offered nothing on dry ground, hanging, leaning, up in the air, in a chair or in bed', () => winter(['fox', 'dino'], async ({ world, snow, me }) => {
  for (const id of ['fox', 'dino']) world.place(id, 'window', id === 'fox' ? 500 : 1100);
  await snow();
  await world.play(300);
  for (const id of ['fox', 'dino']) {
    const it = me(id), offers = () => hooks.weather.things(it).filter(([, , act]) => !['goes', 'withFriend'].includes(act.name)).length, { rest } = it.anchor;      // (Going up into it is something else: weather-goingup.test.mjs.)
    assert.ok(offers() > 0, id);
    for (const other of ['lean', 'hang', 'chair', 'bed', 'air']) { it.anchor.rest = other; assert.equal(offers(), 0, `${id}, ${other}`); }
    it.anchor.rest = rest;
    const { ledge } = it.anchor;
    for (let x = it.x - 10 * S; x < it.x + 10 * S; x += S / 2) hooks.weather.take(ledge, x, 9);
    assert.equal(offers(), 0, `${id}, where none lies`);
  }
}));
// What these three do of their own, on a page where they live as they like: how often each did. (One that finds no room for it does something else.)
const THREE = ['fox', 'coffee', 'dino'];
async function ownScenes(seed, setting, during) {
  const ways = THREE.map(id => ability(wayOf(id))), snows = ways.map(way => way.snow), did = Object.fromEntries(THREE.map(id => [id, 0]));
  ways.forEach((way, i) => { way.snow = async g => { did[THREE[i]]++; const done = await snows[i](g); if (done === false) did[THREE[i]]--; return done; }; });
  try {
    await winter(THREE, async ({ world, snow }) => {
      for (const id of THREE) world.runtime.setCompanion(id, setting);
      await during(world, snow);
    }, { alive: true, seed });
  } finally { ways.forEach((way, i) => { way.snow = snows[i]; }); }
  return did;
}
// So long, with somebody at the computer.
async function lives(world, minutes) { for (let k = 0; k < minutes * 6; k++) { world.touch(); await world.play(10000, 50); } }
// (A fight, a snowman or a throw takes the turn of it now and then, so a single snowfall says little: four whole ones do, each with the five minutes after it.)
test('in whole snowfalls each of them does what only it does, and not hardly ever', async () => {
  const all = [];
  for (const seed of [1, 2, 3, 4]) all.push(await ownScenes(seed, {}, async world => {
    world.runtime.setOptions({ weather: { kind: 'snow', often: 'rarely', started: Date.now(), bottom: true } });
    await lives(world, SNOW_WEATHER.showers.asked / MINUTE + 5);
  }));
  const times = THREE.map(id => all.reduce((sum, did) => sum + did[id], 0)), seen = `${THREE.join(', ')}: ${times.join(', ')} times`;
  assert.ok(times.every(n => n >= 1), seen);
  assert.ok(total(times) >= 6, seen);
});
for (const [what, setting] of [['with the switch off', { does: { weather: false } }], ['at Still', { activity: 'still' }]]) {
  test(`${what} they never do what only they do in the snow`, async () => {
    const did = await ownScenes('live', setting, async (world, snow) => { await snow(); await lives(world, 4); });
    assert.deepEqual(Object.values(did), [0, 0, 0]);
  });
}

// ---------- being in the snow ----------
// How high over the edge the snow is laid over somebody, at its middle, in units, and from where to where on the page: along that line the picture of the snow is cut out. (In this file nobody has more than one unit of it in front
// of it for being there: what is more was asked for.)
Object.assign(mounds, { hides: 0, bowl: 0 });
function watchFeet(page) {
  const seen = [], { ctx } = env, { moveTo, lineTo, clip } = ctx, before = { moveTo, lineTo, clip }, { drawFeet } = page.weather;
  page.weather.drawFeet = now => {
    let line = [];
    seen.length = 0;
    Object.assign(ctx, { moveTo: (x, y) => { line = [[x, y - Math.ceil(mounds.over * S)]]; }, lineTo: (x, y) => { line.push([x, y]); } });      // (it begins below the edge, as far down as the picture goes)
    ctx.clip = () => { seen.push({ rows: (line[0][1] - line[line.length >> 1][1]) / S, from: line[0][0], to: line.at(-1)[0] }); };
    try { drawFeet(now); } finally { Object.assign(ctx, before); }
  };
  const feet = () => seen[0] ?? { rows: 0 };
  feet.done = () => { page.weather.drawFeet = drawFeet; };
  return feet;
}
test('wades: so many rows of the snow in front of it, never more than can lie there, until it says 0 or its run ends', async () => {
  const page = await open({ a: HERE });
  await page.lie();
  const clawd = page.add('clawd', 'a:top', 800), feet = watchFeet(page), rows = async () => { await page.frame(); return feet().rows; };
  assert.equal(await rows(), 1);
  const g = startRun(clawd);
  hooks.weather.wades(g, 4);
  assert.equal(await rows(), 4);
  const { from, to } = feet();
  near(from, clawd.bbox.l, S, 'as wide as it is'); near(to, clawd.bbox.r, S, 'as wide as it is');
  hooks.weather.wades(g, 40);
  near(await rows(), SNOW_WEATHER.heights.window, 0.75, 'all there is on a window');
  hooks.weather.wades(g, 0);
  assert.equal(await rows(), 1, 'it says 0');
  hooks.weather.wades(g, 3);
  assert.equal(await rows(), 3);
  startRun(clawd);
  assert.equal(await rows(), 1, 'gone in the frame in which something else begins');
  hooks.weather.wades(g, 3);
  assert.equal(await rows(), 1, 'and an old run says nothing any more');
});
test('wades: lying across, it is in the snow over all its length', async () => {
  const page = await open({ a: HERE });
  await page.lie();
  const zeus = page.add('zeus', 'a:top', 800), feet = watchFeet(page), g = startRun(zeus);
  hooks.weather.wades(g, 3);
  await page.frame();
  const upright = feet().to - feet().from;
  zeus.rot = Math.PI / 2;
  await page.frame();
  near(feet().to - feet().from, zeus.bbox.b - zeus.bbox.t, 3 * S, 'as wide as it is high');
  assert.ok(feet().to - feet().from > upright);
});
test('wades: also while the snow of a switched off weather still melts', async () => {
  const page = await open({ a: HERE });
  await page.lie();
  const clawd = page.add('clawd', 'a:top', 800), feet = watchFeet(page), g = startRun(clawd);
  hooks.weather.wades(g, 4);
  await page.frame();
  page.off();
  await page.play(2000);
  assert.equal(hooks.weather.depthAt(clawd.anchor.ledge, clawd.x), 0);
  near(feet().rows, 4, 0.3, 'as deep as before');
});
test('what is taken or put shows in the very next frame', async () => {
  const page = await open({ a: HERE });
  await page.lie();
  const redrawn = async () => { const before = made; await page.frame(); return made - before; };
  let made = 0;
  const { createElement } = document, count = canvas => { const ctx = canvas.getContext('2d'), { putImageData } = ctx; ctx.putImageData = (...at) => { made++; putImageData(...at); }; return canvas; };
  document.createElement = tag => count(createElement(tag));
  try {
    page.see({ a: HERE, b: [310, 100, 1290, 200] });        // (a new window gets a picture that is counted)
    page.snow(); await page.pass(MINUTE); await page.play(3000);
    const over = page.surface('b:top');
    await page.pass(6 * MINUTE); await page.play(20000);
    assert.equal(await redrawn(), 0, 'nothing happens');
    for (const what of [() => hooks.weather.take(over, 700, 1), () => hooks.weather.put(over, 700, 1), () => hooks.weather.take(over, 720, 1)]) {
      assert.ok(what() > 0);
      assert.ok(await redrawn() > 0);
    }
  } finally { document.createElement = createElement; }
});

// ---------- where there is room ----------
// Everything it brings along that is as wide as it says: a ball (r), a drift or what it pushes along (w), as [from, to] on the page.
const wideOf = me => [...props].filter(p => p.owner === me && Number.isFinite(p.x)).flatMap(p => { const half = p.kind === 'pond' ? p.r + 1 : p.r ?? (p.w >= 3 ? p.w / 2 : 0); return half > 0 ? [{ kind: p.kind, x: p.x, y: p.y, from: p.x - half * me.s, to: p.x + half * me.s }] : []; });
test('what Dino and the dog push along stays on their window, wherever they begin', async () => {
  for (const [id, kind] of [['dino', 'bigSnowball'], ['dog', 'load']]) for (const face of [1, -1]) {
    let played = 0;
    for (let off = 10; off <= 260; off += 10) {
      const page = await open(FREE);
      await lying(page, 'a:top');
      const { x1, x2 } = page.surface('a:top').geom(), me = page.add(id, 'a:top', face > 0 ? x2 - off : x1 + off), what = `${id}, ${off} before the end`;
      me.face = face;
      let seen = 0, out = 0;
      const ms = await scene(page, me, { each: 48, during: () => { for (const it of wideOf(me)) if (it.kind === kind && it.y > me.y - 6 * S) { seen++; out = Math.max(out, x1 - it.from, it.to - x2); } } });
      if (ms !== false) { played++; assert.ok(seen > 5, what); }
      assert.ok(out <= S, `${what}: ${out} past it`);
    }
    assert.ok(played >= 20, `${id}: ${played} of 26`);
  }
});
test('the capybara gets into its spring where it stands, or not at all', async () => {
  let none = 0;
  for (let x = 308; x <= 508; x += 20) {
    const page = await open(FREE);
    await lying(page, 'a:top');
    const me = page.add('capybara', 'a:top', x), off = new Set();
    const ms = await scene(page, me, { each: 48, during: () => { for (const it of wideOf(me)) if (it.kind === 'pond') off.add(Math.round(it.x - x)); } });
    if (ms === false) none++; else assert.deepEqual([...off], [0], `at ${x}`);
  }
  assert.ok(none >= 2 && none <= 9, `${none} of 11`);
});
// How far one could go to the right and to the left, its pixels: `half` of them to either side of it have to have room.
const roomOf = (me, half) => [1, -1].map(dir => snowUnder(startRun(me)).room(dir, 60 * me.s, half) / me.s);
test('how far it can go: to the end of its ground, a window in front, the edge of the screen and the castle', async () => {
  const at = async (windows, on, x, more = {}, half = 10) => { const page = await open(windows, more), me = page.add('clawd', on, x); return roomOf(me, half); };
  assert.deepEqual(await at(FREE, 'a:top', 800), [60, 60], 'nothing in its way');
  near((await at(FREE, 'a:top', 1156))[0], 25, 1, 'the end of its window');
  const [right, left] = await at({ a: HERE, b: [960, 300, 1200, 860] }, 'a:top', 800);
  assert.ok(right > 20 && right <= 40, `up to a window in front: ${right}`);
  assert.equal(left, 60);
  for (const half of [10, 25]) {
    near((await at({ a: [900, 400, 1900, 700] }, 'a:top', 1460, {}, half))[0], 35 - half, 1, 'the right edge of the screen');
    near((await at({ a: [-300, 400, 700, 700] }, 'a:top', 140, {}, half))[1], 35 - half, 1, 'the left one');
  }
  near((await at({}, 'floor', 1460))[0], 25, 1, 'also on the floor');
  near((await at({}, 'floor', 800, { home: { x: 1000, scale: 4, doorX: 1100 } }))[0], 40, 1, 'the castle');
});
test('what lies on the snow lies on what is drawn of it: on the floor in front of a window that reaches down to it, lower', async () => {
  const over = async (windows, on, x) => { const page = await open(windows, { deep: 7 }); await page.lie(); const me = page.add('clawd', on, x), snow = snowUnder(startRun(me)); return [snow.deep(x) > 6, snow.above(x) / S]; };
  const [deep, high] = await over({ a: HERE }, 'floor', 1000);
  assert.deepEqual([deep, high], [true, 6], 'on the free floor');
  const [there, low] = await over({ a: [300, 400, 1300, 840] }, 'floor', 1000);
  assert.deepEqual([there, low], [true, 2], 'in front of a window');
  const page = await open({ a: [300, 400, 1300, 840] });
  await page.lie();
  const dog = page.add('dog', 'floor', 880);
  let highest = 0;
  assert.ok(await scene(page, dog, { during: () => { for (const it of wideOf(dog)) if (it.kind === 'load') highest = Math.max(highest, dog.y - it.y); } }));
  assert.equal(highest, 2 * S, 'and so does what the dog pushes along');
  const dry = await open({ a: HERE }), me = dry.add('clawd', 'a:top', 800);
  assert.equal(snowUnder(startRun(me)).above(800), 0, 'without any');
});
test('under the top of the screen the frog climbs only as high as the weather still fits in over it, in the snow and without', async () => {
  for (const snowy of [true, false]) {
    const highest = [];
    for (const top of [400, 150]) {
      const page = await open({ a: [300, top, 1300, 700] });
      if (snowy) await lying(page, 'a:top');
      const me = page.add('frog', 'a:top', 800);
      let up = 0;
      const during = () => { up = Math.max(up, me.jump / me.s); };
      if (snowy) await scene(page, me, { during });
      else { let done = false; const g = startRun(me); forecast(g, 'sun', 'sun').then(() => { done = true; }); while (!done) { during(); await page.frame(); } }
      highest.push(up);
    }
    // (All of its ladder is three rungs of four squares.)
    assert.ok(highest[0] >= 12, `high enough otherwise: ${highest[0]}`);
    assert.ok(highest[1] < 12, `${snowy ? 'in the snow' : 'without'}: ${highest[1]}`);
  }
});

// ---------- in it, and out of it again ----------
test('what is hot leaves a little of the snow, and takes it down to that', async () => {
  for (const id of ['coffee', 'phoenix', 'jack-o-lantern', 'baby-dragon']) {
    const page = await open(FREE);
    await lying(page, 'a:top');
    const me = page.add(id, 'a:top', 800), least = () => Math.min(...page.depths('a:top').slice(190, 211));
    assert.ok(least() > 3, id);
    let low = Infinity;
    await scene(page, me, { during: () => { low = Math.min(low, least()); } });
    assert.ok(low >= 1 && low <= 1.6, `${id}: ${low}`);
  }
});
test('the fox is in the snow with its nose, and out of it at the end', async () => {
  const page = await open(FREE);
  await lying(page, 'a:top');
  const fox = page.add('fox', 'a:top', 800), feet = watchFeet(page), rows = [];
  await scene(page, fox, { during: () => { rows.push(feet()?.rows ?? 0); } });
  assert.deepEqual([Math.max(...rows), rows[0] <= 1, rows.at(-1) <= 1], [3, true, true]);
});
test('after its scene nobody is in the snow any deeper than others, also when the scene forgot to say so', async () => {
  const way = ability(wayOf('fox')), { snow } = way, page = await open(FREE);
  await page.lie();
  const fox = page.add('fox', 'a:top', 800), feet = watchFeet(page);
  way.snow = async g => { hooks.weather.wades(g, 4); await wait(300, g); };
  try {
    fox.idle = false;
    const g = startRun(fox), rows = [];
    let done = false;
    playInSnow(g).then(() => { done = true; });
    while (!done) { await page.frame(); rows.push(feet().rows); }
    await page.frame();
    assert.deepEqual([Math.max(...rows), feet().rows], [4, 1]);
  } finally { way.snow = snow; }
});

// ---------- as large as they are ----------
// A drawing for each of its outfits: [name, body].
const bodiesOf = id => [[id, designs[id].body], ...Object.keys(designs[id].skins ?? {}).map(skin => [`${id} in ${skin}`, lookFor(designs[id], skin).design?.body]).filter(([, body]) => body)];
test('the Snowman gets rounder with every pat: wider and hardly taller, on the ground, his head as it is and his arms on him, in every outfit', () => {
  const wide = row => row.replaceAll('.', '').length;
  assert.ok(bodiesOf('snowman').length >= 4);
  for (const [name, body] of bodiesOf('snowman')) {
    const looks = [{ eyes: body.eyes.at, head: body.head, hat: body.hat, nose: body.nose, art: body.art }, ...[1, 2, 3].map(k => body.variants[`round${k}`])], { row: neck, at } = body.arms;
    for (const [k, look] of looks.entries()) {
      const { art } = look, what = `${name}, ${k} times as round`, W = art[0].length, off = (W - body.art[0].length) / 2;
      assert.ok(art.every(row => row.length === W), what);
      assert.ok(wide(art.at(-1)) >= wide(body.art.at(-1)), `${what}: he sits on the ground`);
      assert.ok([at, W - 1 - at].every(c => art[neck][c] !== '.'), `${what}: his arms begin on him`);
      assert.deepEqual(art.slice(0, neck), body.art.slice(0, neck).map(row => '.'.repeat(off) + row + '.'.repeat(off)), `${what}: his head`);
      const moved = ([c, r]) => [c + off, r];
      assert.deepEqual([look.eyes, look.nose, look.head.cols, look.head.top], [body.eyes.at.map(moved), moved(body.nose), body.head.cols.map(c => c + off), body.head.top], `${what}: his face`);
      if (body.hat) assert.deepEqual(look.hat.head, { cols: body.hat.head.cols.map(c => c + off), top: body.hat.head.top }, `${what}: another hat sits where his own does`);
      if (!k) continue;
      const before = looks[k - 1].art;
      assert.ok(W > before[0].length && W <= before[0].length + 2, `${what}: wider`);
      assert.ok(art.length >= before.length && art.length <= before.length + 1, `${what}: no taller by a jump`);
      // (From the ground up: nowhere narrower than he was.)
      for (let up = 1; up <= before.length - neck; up++) assert.ok(wide(art.at(-up)) >= wide(before.at(-up)), `${what}: ${up} from the ground`);
    }
  }
});
test('what slides off the Snowman comes from under his shoulder, never from over his face, and he rocks on the ground, not in it', async () => {
  const page = await open(FREE);
  await lying(page, 'a:top');
  const me = page.add('snowman', 'a:top', 800), { ctx } = env, { row } = me.design.body.arms, tops = [], lifts = [];
  await scene(page, me, { each: 16, during: () => {
    const clump = [...props].find(p => p.owner === me && p.kind === 'snowOn');
    if (me.rot) lifts.push(me.jump / me.s - Math.abs(Math.sin(me.rot)) * (me.shape.bw / 2 - 2));
    if (!clump) return;
    const { fillRect } = ctx;
    let top = Infinity;
    ctx.fillRect = (x, y) => { top = Math.min(top, y); };
    try { clump.drawFront(page.now); } finally { ctx.fillRect = fillRect; }
    tops.push((me.y - top) / me.s - (me.shape.bh - row));
  } });
  assert.ok(tops.length > 30 && lifts.length > 30);
  assert.ok(Math.max(...tops) <= 0.5, `${Math.max(...tops)} over his shoulder`);
  assert.ok(Math.min(...lifts) > -0.01, `${-Math.min(...lifts)} in the ground`);
});
test('the snow in the goldfish bowl is in it: it falls in at the opening, whirls and sinks where one can see it, and lies on something under water', async () => {
  for (const skin of ['original', ...Object.keys(designs.goldfish.skins)]) {
    const page = await open(FREE);
    await lying(page, 'a:top');
    const me = page.add('goldfish', 'a:top', 800);
    Object.assign(me, { skin, look: lookFor(me.design, skin) });
    const { art } = (me.look.design || me.design).body.variants.low, W = art[0].length, H = art.length, water = art.findIndex(row => row.includes('s')), free = (c, r) => 'awsivx'.includes(art[r]?.[c] ?? '.');
    const seen = [], fell = new Set(), rested = new Set();
    // (Where they whirl is chance, and how many can be seen is counted: the same ones each time.)
    Math.random = randomFrom(seedOf(`bowl ${skin}`));
    await scene(page, me, { during: () => {
      const { flakes } = [...props].find(p => p.owner === me && p.kind === 'flurry') ?? { flakes: [] };
      if (flakes.length <= 3) for (const f of flakes) if (!fell.has(f)) { fell.add(f); assert.equal(art[Math.round(f.y)]?.[Math.round(f.x)], 'a', `${skin}: in at the opening`); }
      for (const f of flakes) {
        assert.ok(f.x >= 0 && f.x <= W - 1 && f.y >= 0 && f.y <= H - 1, `${skin}: ${f.x}, ${f.y} of ${W} x ${H}`);
        if (!f.lies) continue;
        rested.add(f);
        assert.ok(free(f.x, f.y) && f.y >= water, `${skin}: under water, on something: ${f.x}, ${f.y}`);
      }
      if (flakes.length > 10) seen.push(new Set(flakes.map(f => [Math.round(f.x), Math.round(f.y)]).filter(([c, r]) => free(c, r)).map(String)).size);
    } });
    assert.equal(fell.size, 3, skin);
    seen.sort((a, b) => a - b);
    assert.ok(seen.length > 100 && seen[Math.floor(seen.length / 10)] >= 7, `${skin}: ${seen[Math.floor(seen.length / 10)]} of it can be seen nearly all the time`);
    assert.ok(rested.size > 10, `${skin}: ${rested.size} come to lie`);
  }
});

// ---------- the hot ones ----------
test('no snow stays on one that is hot, awake or asleep, but on its icy outfit', async () => {
  const HOT = ids.filter(id => designs[id].body.hot);
  assert.deepEqual(HOT.sort(), ['baby-dragon', 'coffee', 'jack-o-lantern', 'phoenix']);
  await bring(...HOT);
  const page = await open({ a: [100, 400, 1500, 700] });
  const all = HOT.map((id, i) => page.add(id, 'a:top', 250 + 250 * i)), other = page.add('clawd', 'a:top', 1350);
  page.snow();
  await page.pass(4 * MINUTE);
  assert.ok(hooks.weather.cap(other).length > 3, 'on another one it lies');
  assert.deepEqual(all.map(me => hooks.weather.cap(me).length), [0, 0, 0, 0]);
  const nugget = all[HOT.indexOf('baby-dragon')];
  nugget.look = lookFor(nugget.design, 'frost');
  page.snow();
  await page.pass(4 * MINUTE);
  assert.ok(hooks.weather.cap(nugget).length > 3);
});

// ---------- no other weather while there is snow ----------
test('no sun comes out over the Snowman and the frog foretells nothing of its own accord while flakes fall or snow lies under them; asked to, they do', async () => {
  await bring('snowman', 'frog');
  for (const [id, name, sign] of [['snowman', 'melt', 'sun'], ['frog', 'weatherfrog', 'ladder']]) {
    const page = await open({ a: HERE }), me = page.add(id, 'a:top', 800);
    const comes = async (byItself, stop = 5000) => {
      let seen = false;
      const g = startRun(me);
      me.idle = byItself;
      ability(name).idle(g).catch(() => {});
      for (let t = 0; t < stop && !seen; t += 50) { await page.frame(50); seen = mine(me).includes(sign); }
      startRun(me);
      await page.play(200);
      return seen;
    };
    assert.equal(await comes(true), true, `${id} on dry ground`);
    me.forecastAt = -Infinity;
    page.snow();
    await page.play(500);
    assert.deepEqual([hooks.weather.falling(), await comes(true), await comes(false)], [true, false, true], `${id} while it falls`);
    me.forecastAt = -Infinity;
    await page.lie();
    assert.deepEqual([hooks.weather.falling(), await comes(true), await comes(false)], [false, false, true], `${id} while it lies`);
  }
});
