// Snow that is touched: taken up, put down and trodden on (engine/weather/field.js, index.js), the prints that companions leave in it (prints.js) and
// what all that costs. With real companions on a made-up desktop (tools/lib/snow-stage.mjs). node --test tools/weather-touch.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { open, close, bring, runsOf, hooks, world, env, cast, startRun, S, W, H, FLOOR_Y, SECOND, MINUTE } from './lib/snow-stage.mjs';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { createField, grow, melt, sync, heapOn, depthAt, ageAt, press, take, put } from '../engine/weather/field.js';
import { drawHeaps } from '../engine/weather/heaps.js';
import { scoop } from '../engine/abilities/snowball.js';
import { travelTo } from '../engine/travel.js';

const { prints: { deep, wide, apart, filled }, melting: { lies, melts }, heights } = SNOW_WEATHER;
await bring('tux', 'fox', 'zeus', 'cow', 'snowman', 'snail', 'chrome', 'ghost', 'terminal', 'duck');
after(close);

const sum = list => list.reduce((a, b) => a + b, 0), near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what ?? ''} ${a} is not ${b}`);
const middle = c => (c + 0.5) * S, reach = me => 16 * me.s;              // (no foot is further from its middle)
const A = [100, 300, 700, 700], ON = 'a:top';

// ---------- the field alone ----------
// Its heaps full of snow that fell last at `T0`, and these windows.
const T0 = Date.UTC(2026, 11, 22);
function lying(windows, surfaces = []) {
  close();
  let boxes = windows;
  world.initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, ceiling: 0, floor: { x1: 0, x2: W, y: FLOOR_Y, z: 99 },
    occluders: Object.entries(boxes).map(([id, [l, t, r, b]], i) => ({ id, z: i + 1, l, t, r, b })),
    surfaces: [...Object.entries(boxes).map(([id, [l, t, r]]) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t })), ...surfaces] }) });
  Object.assign(env, { S, W, H });
  let now = 100;
  const field = createField(SNOW_WEATHER, S, W, H, T0), look = () => { world.refreshWorld(); return sync(field, world, now += 16); };
  look(); grow(field, T0 - 60 * MINUTE, T0);
  return { field, heap: id => field.heaps.get(id), to(next) { boxes = next; look(); }, wait(ms) { now += ms; look(); }, ledge: id => world.discoverLedges().find(one => one.id === id) };
}

test('taking gives what is there and no more, putting as much as the column can hold, and a foot leaves one unit', () => {
  const { field, heap } = lying({ a: A }), a = heap('a'), x = a.x0 + 60.5 * S, full = a.h[60];
  assert.ok(full > 2.5, `${full}`);
  near(take(field, a, x, 1), 1); near(depthAt(field, a, x), full - 1);
  near(take(field, a, x, 99), full - 1); assert.equal(depthAt(field, a, x), 0);
  assert.equal(take(field, a, x, 1), 0);
  near(put(field, a, x, 0.5, T0), 0.5); near(put(field, a, x, 99, T0), full - 0.5); near(depthAt(field, a, x), a.cap[60]);
  assert.equal(put(field, a, x, 1, T0), 0);
  press(field, a, x); assert.equal(depthAt(field, a, x), deep);
  take(field, a, x, 0.6); press(field, a, x); near(depthAt(field, a, x), 0.4, 'a foot brings no snow:');
  for (const beside of [a.x0 - 1, a.x0 + a.n * S + 1]) { assert.equal(take(field, a, beside, 1), 0); assert.equal(put(field, a, beside, 1, T0), 0); assert.equal(depthAt(field, a, beside), 0); }
});

test('no amount but a real one changes anything', () => {
  const { field, heap } = lying({ a: A }), a = heap('a'), before = [...a.h];
  for (const units of [0, -1, NaN, undefined]) for (const c of [3, 60]) { assert.equal(take(field, a, a.x0 + middle(c), units), 0); assert.equal(put(field, a, a.x0 + middle(c), units, T0), 0); }
  assert.deepEqual([...a.h], before);
});

test('what counts is how much a column can hold, not how much of it is drawn in front of a window that reaches down to the floor', () => {
  const { field, heap } = lying({ a: [100, 300, 700, FLOOR_Y] }), floor = heap('floor'), c = Array.from(floor.cap.keys()).find(i => i > 30 && i < 170 && floor.cap[i] > heights.under + 1);
  assert.equal(floor.limit[c], heights.under);
  const all = take(field, floor, middle(c), 99);
  near(all, floor.cap[c]); near(put(field, floor, middle(c), 99, T0), floor.cap[c]);
});

test('only what shows is touched, and what a window covers keeps its snow and its prints', () => {
  const p = lying({ a: A }), a = p.heap('a'), x = a.x0 + 60.5 * S, other = x + 5 * S;
  press(p.field, a, x);
  p.to({ a: A, c: [x - 100, 250, x + 100, 600] });
  assert.equal(depthAt(p.field, a, x), 0); assert.equal(take(p.field, a, other, 1), 0); assert.equal(put(p.field, a, x, 1, T0), 0);
  press(p.field, a, other);
  p.to({ a: A });
  assert.equal(depthAt(p.field, a, x), deep); assert.equal(a.trod[60], 1);
  assert.ok(depthAt(p.field, a, other) > 2 && !a.trod[65]);
});

test('a print goes along with its window, and stays where it is on the screen when only the width changes', () => {
  const p = lying({ a: A }), a = p.heap('a'), x = a.x0 + 60.5 * S;
  a.movedAt = 1; a.shaken = true;                            // (it has shaken off already what it can)
  press(p.field, a, x);
  p.to({ a: [140, 330, 740, 730] }); assert.equal(depthAt(p.field, a, x + 40), deep); assert.ok(depthAt(p.field, a, x) > deep);
  p.to({ a: [40, 330, 740, 730] }); assert.equal(depthAt(p.field, a, x + 40), deep); assert.ok(a.trod[a.first < 0 ? 60 - a.first : 60]);
  p.to({ a: [40, 330, 600, 730] }); assert.equal(depthAt(p.field, a, x + 40), deep);
  assert.equal(sum(a.trod), 1);
});

test('taking and treading leave the snow as old as it is, and what is put down brings its age only to a bare column', () => {
  const { field, heap } = lying({ a: A }), a = heap('a'), at = c => a.x0 + middle(c), later = T0 + 30 * MINUTE;
  field.at = later;
  take(field, a, at(50), 1); press(field, a, at(51)); put(field, a, at(50), 1, later);
  assert.deepEqual([a.got[50], a.got[51], ageAt(field, a, at(50))], [T0, T0, T0]);
  take(field, a, at(52), 99); assert.equal(ageAt(field, a, at(52)), 0);
  put(field, a, at(52), 1, T0 - MINUTE); assert.equal(ageAt(field, a, at(52)), T0 - MINUTE);
  take(field, a, at(53), 99); put(field, a, at(53), 1, later + MINUTE); assert.equal(ageAt(field, a, at(53)), later, 'nothing is from tomorrow:');
  melt(field, T0, T0 + lies + melts);
  assert.equal(sum(a.h.filter((_, c) => c !== 53)), 0);
});

test('a line of text, a taskbar and a window that is gone have no snow, and the floor has its own', () => {
  const spots = [{ id: 'line', ownerId: 'a', kind: 'text', x1: 150, x2: 400, y: 420 }, { id: 'bar', ownerId: 'a', kind: 'edge', x1: 150, x2: 400, y: 340 }];
  const p = lying({ a: A, b: [800, 300, 1300, 700] }, spots);
  assert.equal(heapOn(p.field, p.ledge('line')), null); assert.equal(heapOn(p.field, p.ledge('bar')), null);
  assert.equal(heapOn(p.field, p.ledge(ON)), p.heap('a')); assert.equal(heapOn(p.field, world.FLOOR), p.heap('floor'));
  const ledge = p.ledge(ON);
  p.to({ b: [800, 300, 1300, 700] });
  assert.equal(heapOn(p.field, ledge), null, 'it hangs in the air:');
});

// ---------- hooks.weather ----------
test('whoever touches the snow between two of its steps finds what lies there at that moment', async () => {
  const page = await open({ a: A });
  page.snow(); await page.pass(3 * SECOND);
  const ledge = page.surface(ON), { weather } = hooks, x = middle(90), early = weather.depthAt(ledge, x);
  page.wall += 60 * SECOND;                                  // (nobody drew a frame)
  const got = weather.take(ledge, x, 99);
  assert.ok(got > early + 1.5, `${early} at the last step, ${got} a minute later`);
  assert.equal(weather.depthAt(ledge, x), 0);
  await page.frame(33, 33); assert.ok(weather.depthAt(ledge, x) < 0.1, 'the minute does not count again:');
  page.wall += 3 * 60 * MINUTE;                              // (long melted)
  assert.equal(weather.take(ledge, middle(95), 99), 0);
});

test('without snow, on what has none and when it is switched off nothing is there to be touched', async () => {
  const page = await open({ a: A }, { surfaces: [{ id: 'line', ownerId: 'a', kind: 'text', x1: 150, x2: 400, y: 420 }] }), { weather } = hooks, x = middle(60), all = on => { const ledge = page.surface(on); return [weather.depthAt(ledge, x), weather.take(ledge, x, 1), weather.put(ledge, x, 1)]; };
  assert.deepEqual(all(ON), [0, 0, 0]);
  await page.lie();
  assert.deepEqual(all('line'), [0, 0, 0]);
  assert.ok(all(ON)[0] > 2);
  page.off();
  assert.deepEqual(all(ON), [0, 0, 0]);
});

test('nobody keeps old snow or makes new: with somebody at it every ten seconds it is gone when it would be', async () => {
  const page = await open({ a: A }), { weather } = hooks;
  page.add('fox', ON, 400); page.add('zeus', 'floor', 500, { size: 2 });
  await page.lie();
  const total = () => sum(page.depths(ON)) + sum(page.depths('floor')), until = page.wall + lies + melts;
  let before = total(), held = 0;
  assert.ok(before > 500, `${before}`);
  for (let i = 0; page.wall < until; i++) {
    const [from, to] = i % 2 ? [ON, 'floor'] : ['floor', ON];
    for (let k = 0; k < 6; k++) held += weather.take(page.surface(from), middle(30 + (i * 7 + k * 13) % 130), 1);
    for (let k = 0; k < 6; k++) held -= weather.put(page.surface(to), middle(30 + (i * 11 + k * 17) % 130), Math.min(1, held));
    await page.pass(10 * SECOND, 5000);
    const after = total() + held;
    assert.ok(after <= before + 1e-6, `${before} became ${after}`);
    before = after;
  }
  assert.equal(total(), 0);
});

// ---------- footprints ----------
// One companion's way on fresh snow: the columns it pressed down on its way from x1 to x2.
async function trail(id, { on = 'floor', size = 0, from = 200, to = 1000, each = 33, back = false } = {}) {
  const page = await open({ a: [100, 300, 1200, 700] });
  await page.lie();
  const before = page.depths(on), me = page.add(id, on, from, { size });
  await page.play(300); await page.walk(me, to, each);
  if (back) { await page.walk(me, from, each); await page.walk(me, to, each); }
  return { page, me, columns: page.pressed(on, before), before };
}

test('a walker leaves a row of prints, on a window and on the floor, a small one and a huge one', async () => {
  for (const [id, size] of [['fox', 0], ['zeus', -2], ['zeus', 2], ['cow', 2], ['terminal', 0], ['tux', 0]]) for (const on of ['floor', ON]) {
    const { columns, before, me } = await trail(id, { on, size }), what = `${id} ${size} on ${on}`;
    const all = runsOf(columns);
    for (let i = 1; i < all.length; i++) assert.ok(all[i][0] - all[i - 1][1] > wide || before.slice(all[i - 1][1], all[i][0]).some(h => h <= deep + 0.3), `${what}: a thin ridge at ${all[i][0]}`);
    const runs = all.filter(([a, b]) => middle(a) > 200 + reach(me) && middle(b) < 1000 - reach(me) && before.slice(a - 1, b + 1).every(h => h > 2));
    assert.ok(runs.length >= 8, `${what}: ${runs.length} prints`);
    for (const [a, b] of runs) assert.ok(b - a >= wide && b - a <= 6, `${what}: a print of ${b - a}`);
    for (let i = 1; i < runs.length; i++) assert.ok(runs[i][0] - runs[i - 1][1] >= apart, `${what}: ${runs[i][0] - runs[i - 1][1]} columns between two`);
    assert.ok(sum(runs.map(([a, b]) => b - a)) < 0.55 * (runs.at(-1)[1] - runs[0][0]), `${what}: more is trodden than is left`);
  }
});

test('a big one leaves bigger prints further apart than a small one', async () => {
  const [small, big] = [await trail('zeus', { size: -2 }), await trail('zeus', { size: 2 })].map(({ columns }) => runsOf(columns).filter(([a]) => a > 100 && a < 200));
  const width = runs => sum(runs.map(([a, b]) => b - a)) / runs.length;
  assert.ok(width(big) > 1.5 * width(small) && small.length > 1.5 * big.length, `${width(small)} and ${width(big)}, ${small.length} and ${big.length}`);
});

test('one without feet leaves a groove, and one that rolls a narrower one than it is wide', async () => {
  for (const id of ['snowman', 'snail', 'chrome', 'duck']) {
    const { columns, me } = await trail(id), runs = runsOf(columns);
    assert.equal(runs.length, 1, id);
    assert.ok(middle(runs[0][0]) < 200 + reach(me) && middle(runs[0][1]) > 1000 - S, id);
  }
  const { page, me } = await trail('chrome'), before = page.depths(ON);
  page.stand(me, ON, 500); Object.assign(me, { moving: true, rotAround: 'center', rot: 1 });
  await page.play(100);
  const [[a, b]] = runsOf(page.pressed(ON, before));
  assert.ok((b - a) * S < 0.6 * me.shape.bw * me.s, `${b - a} columns`);
});

test('prints lie where they do however long the frames are, and the snow with them', async () => {
  let first = null;
  for (const each of [16, 33, 66, 100, [16, 90, 33, 200]]) for (const id of ['fox', 'zeus', 'snowman']) {
    if (id === 'snowman' && Array.isArray(each)) continue;   // (it hops, and is on the ground for no more than 110 ms between two hops)
    const { page, columns } = await trail(id, { each, size: id === 'zeus' ? 2 : 0 }), now = { columns, depths: page.depths('floor').map(h => Math.round(h * 1e6)) };
    first ??= {};
    if (!first[id]) first[id] = now; else assert.deepEqual(now, first[id], `${id} with frames of ${each} ms`);
  }
});

test('a path that is used a lot is still a row of prints', async () => {
  const once = await trail('fox', { from: 200, to: 1000 }), often = await trail('fox', { from: 200, to: 1000, back: true });
  const inside = ({ columns }) => columns.filter(c => middle(c) > 260 && middle(c) < 940);
  assert.deepEqual(inside(often), inside(once));
});

test('whoever is not on its feet leaves none: floating, hanging, sitting, carried, in the air, hardly there', async () => {
  const undersides = [{ id: 'under', ownerId: 'a', kind: 'under', x1: 104, x2: 1196, y: 700 }];
  const cases = { floats: ['ghost', () => {}], sits: ['fox', me => { me.pose.sit = 1; }], carried: ['fox', me => { me.held = true; }], jumps: ['fox', me => { me.jump = 30; }],
    fades: ['fox', me => { me.alpha = 0.3; }], hangs: ['fox', me => { me.rot = Math.PI; }], 'at home': ['fox', me => { me.atHome = true; }], dug: ['fox', me => { me.sink = 5; }] };
  for (const [what, [id, change]] of Object.entries(cases)) {
    const page = await open({ a: [100, 300, 1200, 700] }, { undersides });
    await page.lie();
    const me = page.add(id, 'floor', 300), before = page.depths('floor');
    me.moving = true;
    for (let i = 0; i < 60; i++) { me.x += 5; change(me); await page.frame(); }
    assert.deepEqual(page.pressed('floor', before), [], what);
  }
});

test('one that lands leaves the prints of its feet, and none on its way through the air', async () => {
  const page = await open({ a: A }), me = page.add('fox', ON, 200);
  await page.lie();
  const before = page.depths('floor');
  me.moving = true; me.y = 500; me.x = 900; await page.frame();
  me.y = FLOOR_Y; await page.frame(); me.moving = false; me.held = false; page.stand(me, 'floor', 900); await page.frame();
  const runs = runsOf(page.pressed('floor', before));
  assert.ok(runs.length === 2 && runs.every(([a, b]) => Math.abs(middle((a + b) / 2) - 900) < reach(me)), JSON.stringify(runs));
});

test('no trail where nobody walked: a window that is moved takes its companion along, and one that is put elsewhere was not in between', async () => {
  const page = await open({ a: [100, 300, 900, 700] }), me = page.add('fox', ON, 400);
  await page.lie();
  const trodden = () => sum(page.depths(ON).map(h => (Math.abs(h - deep) < 1e-6 ? 1 : 0)));
  const before = trodden();
  for (let i = 1; i <= 20; i++) { page.see({ a: [100 + 9 * i, 300, 900 + 9 * i, 700] }); await page.frame(); }
  assert.ok(trodden() <= before + 1, `${before} columns, and ${trodden()} after it was moved`);
  const lying = page.depths('floor');
  page.stand(me, 'floor', 300); await page.play(200); page.stand(me, 'floor', 1300); await page.play(200);
  assert.deepEqual(page.pressed('floor', lying).filter(c => middle(c) > 400 && middle(c) < 1200), []);
});

test('whoever stands there while it snows stands in one print, with nothing thin left between its feet', async () => {
  for (const size of [0, 2]) {
    const page = await open({}), me = page.add('zeus', 'floor', 600, { size });
    await page.lie();
    const depths = page.depths('floor'), runs = runsOf(depths.flatMap((h, c) => (h <= deep + 1e-6 && Math.abs(middle(c) - 600) < reach(me) ? [c] : [])));
    assert.ok(runs.length === 1 && runs[0][1] - runs[0][0] >= 10, `${size}: ${JSON.stringify(runs)}`);
  }
});

test('little ones leave prints of their own', async () => {
  const page = await open({ a: A }), duck = page.add('duck', 'floor', 300), little = page.add('duck', 'floor', 900, { size: -2 });
  await page.frame(); cast.pop(); duck.babies.push({ c: little });      // (as spawnBabies does it: they aren't in the cast)
  await page.lie();
  assert.ok(page.depths('floor').some((h, c) => h === deep && Math.abs(middle(c) - 900) < reach(little)));
});

test('new snow fills the prints, and what is as high as that again is no print any more', async () => {
  const { page, before, columns, me } = await trail('fox');
  page.stand(me, ON, 300);
  assert.ok(columns.length > 30);
  page.snow(); await page.pass(4 * MINUTE);
  page.depths('floor').forEach((h, c) => assert.ok(h >= Math.min(filled, before[c]) - 1e-6, `${h} at ${c}`));
  const { field, heap } = lying({ a: A }), a = heap('a');
  for (const c of [40, 41, 60]) press(field, a, a.x0 + middle(c));
  put(field, a, a.x0 + middle(40), filled - deep - 0.1, T0); assert.equal(a.trod[40], 1);
  put(field, a, a.x0 + middle(40), 0.2, T0); assert.equal(a.trod[40], a.h[40] < filled ? 1 : 0);
  grow(field, T0, T0 + 5 * MINUTE); assert.equal(sum(a.trod), 0);
  press(field, a, a.x0 + middle(41)); take(field, a, a.x0 + middle(41), 99); assert.equal(a.trod[41], 0, 'the bare edge is no print:');
});

test('a print is seen: lower than the snow on both sides of it, which stays as high as it was and has no single column standing up', () => {
  const p = lying({ a: A }), { field } = p, a = p.heap('a'), painted = new Map(), { colors } = SNOW_WEATHER;
  a.seed = 3; field.mark = -1; p.wait(16); grow(field, T0, T0 + 30 * MINUTE);
  env.ctx = { save() {}, restore() {}, drawImage() {}, fillRect() {} };
  drawHeaps(field, 0, 0);
  const { strip } = a, was = [...strip.tall], fill = strip.ctx.fillRect;
  strip.ctx.fillRect = (x, y, w) => { for (let c = x; c < x + w; c++) painted.set(`${c},${a.max - y}`, strip.ctx.fillStyle); };
  for (let c = 20; c < 120; c += 10) for (const k of [0, 1]) press(field, a, a.x0 + middle(c + k));
  drawHeaps(field, 100, 100); assert.deepEqual([...strip.tall], was, 'a tenth of a second later it is the old picture still:');
  drawHeaps(field, 300, 300);
  let seen = 0;
  for (let c = 20; c < 120; c += 10) {
    const { tall } = strip, beside = Math.min(was[c - 1], was[c + 2]);
    if (beside < 3) continue;
    seen++;
    assert.ok(Math.max(tall[c], tall[c + 1]) <= beside - 2 && Math.min(tall[c], tall[c + 1]) >= deep, `${tall[c]} and ${tall[c + 1]} beside ${beside}`);
    for (const k of [c, c + 1]) assert.equal(painted.get(`${k},${tall[k]}`), colors.print);
    if (beside > 3) assert.ok(Math.max(tall[c], tall[c + 1]) > deep, `a small foot goes down to the ground at ${c}`);
    for (const k of [c - 1, c + 2]) assert.ok(Math.abs(tall[k] - was[k]) <= 1, `${tall[k]} instead of ${was[k]}`);
    assert.ok(tall[c - 1] <= tall[c - 2] && tall[c + 2] <= tall[c + 3], `an edge stands up at ${c}`);
  }
  assert.ok(seen >= 5, `${seen}`);
  const beside = tall => sum([...tall].filter((_, c) => !a.trod[c]));
  assert.ok(beside(strip.tall) >= 0.97 * beside(was), `${beside(was)} units of it were beside the prints, now ${beside(strip.tall)}`);
  strip.ctx.fillRect = fill;
});

// ---------- what it costs ----------
test('however many walk on a heap, its picture is made anew at most four times a second, and not at all while they stand', async () => {
  const page = await open({}), walkers = Array.from({ length: 8 }, (_, i) => page.add(['fox', 'zeus', 'cow', 'terminal'][i % 4], 'floor', 100 + 180 * i, { size: i % 3 - 1 }));
  await page.lie();
  // (The floor's picture is the only one of its width. How often it was wiped to be made anew is counted on it.)
  const strips = new Set(), { ctx } = env;
  ctx.drawImage = from => { if (from.width === W / S) strips.add(from); };
  await page.frame();
  assert.equal(strips.size, 1);
  const [strip] = strips, before = page.depths('floor'), counts = [];
  let going = walkers.length;
  for (const me of walkers) travelTo({ ledge: world.FLOOR, dx: me.x + 160, rest: 'stand' }, startRun(me), 'walk').then(() => { going--; });
  for (; going; counts.push(strip.redrawn)) await page.frame(16);
  const second = Math.round(SECOND / 16), most = Math.max(...counts.map((n, i) => n - counts[Math.max(0, i - second)]));
  if (process.env.SAY) console.log(`${counts.at(-1) - counts[0]} pictures in ${(counts.length * 0.016).toFixed(1)} s with 8 walkers, ${most} in the busiest second`);
  assert.ok(page.pressed('floor', before).length > 60);
  assert.ok(most >= 3 && most <= 4, `${most} in a second`);
  await page.play(SECOND);                                   // (the last touch may have waited)
  const rests = strip.redrawn;
  await page.play(20 * SECOND);
  assert.equal(strip.redrawn, rests);
});

test('while snow only lies and companions stand in it nothing is made that has to be cleaned up', async () => {
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc'), page = await open({ a: A });
  page.add('fox', ON, 200); page.add('zeus', 'floor', 300, { size: 2 }); page.add('ghost', 'floor', 700); page.add('snowman', 'floor', 900); page.add('chrome', ON, 500);
  await page.lie();
  assert.equal(page.weather.level(), 'still');
  Object.assign(env.ctx, { save() {}, restore() {}, fillRect() {}, drawImage() {} });
  const { weather } = page, at = page.now, quiet = frames => { for (let i = 0; i < frames; i++) { weather.step(at); weather.drawBehind(at); weather.drawFeet(at); weather.drawFront(at); } };
  quiet(20000);
  let each = Infinity;
  for (let i = 0; i < 40 && each >= 120; i++) { gc(); const before = process.memoryUsage().heapUsed; quiet(2000); each = Math.min(each, (process.memoryUsage().heapUsed - before) / 2000); }
  if (process.env.SAY) console.log(`${each.toFixed(1)} bytes a frame`);
  assert.ok(each < 120, `${each.toFixed(0)} bytes a frame`);
});

// ---------- a snowball ----------
test('a snowball takes a unit of the snow it is made of, and is made as ever where there is none', async () => {
  const took = [];
  for (const snow of [true, false]) {
    const page = await open({ a: A }), me = page.add('fox', ON, 302);
    if (snow) await page.lie(); else await page.play(300);
    const ledge = page.surface(ON), lies = () => hooks.weather.depthAt(ledge, me.x);
    hooks.weather.take(ledge, me.x, 99); hooks.weather.put(ledge, me.x, 2.5);
    const before = lies(), from = page.now;
    let ball = null;
    me.moving = true; me.jump = 0;
    await page.act(me, async g => { ball = await scoop(g); });
    took.push({ less: before - lies(), ms: page.now - from, ball: ball?.held ?? Boolean(ball) });
  }
  assert.ok(Math.abs(took[0].less - 1) < 1e-6, `${took[0].less}`); assert.equal(took[1].less, 0);
  assert.equal(took[0].ms, took[1].ms); assert.ok(took[1].ball);
});

test('without any weather a snowball is made as ever', async () => {
  const page = await open({ a: A }), me = page.add('fox', ON, 302), { weather } = hooks;
  delete hooks.weather;
  try { let ball = null; await page.act(me, async g => { ball = await scoop(g); }); assert.ok(ball); } finally { hooks.weather = weather; }
});
