// Snow on those that keep still (engine/weather/caps.js), with the real runtime and the real weather: when it comes, on whom, where on its drawing it lies, what it
// goes along with, what shakes it off and how it melts. Where things are painted is read from a canvas that knows where on the page each square came to lie.
//   node --test tools/weather-caps.test.mjs
import test, { afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { live, ids, designs } from './lib/live.mjs';

const { env, tick, animate } = await import('../engine/core.js');
const { opaque } = await import('../engine/color.js');
const { SEEN } = await import('../engine/clickable.js');
const { hooks } = await import('../engine/hooks.js');
const { setShape, snapShape, cast } = await import('../engine/companion.js');
const { arrive, travelTo } = await import('../engine/travel.js');
const { sleep } = await import('../engine/acts.js');
const { props } = await import('../engine/stage.js');
const { itemAt } = await import('../engine/props.js');
const { discoverUndersides } = await import('../engine/world.js');
const fx = await import('../engine/particles.js');
const { nextSnow, showerAt } = await import('../engine/weather/showers.js');
const { SNOW_WEATHER } = await import('../engine/weather/snow.js');

const SECOND = 1000, MINUTE = 60 * SECOND, { caps: kind, without } = SNOW_WEATHER, { rows, comes } = kind, ROWS = [...rows], FEW = without.companions;
// A day on which it doesn't snow by itself for hours.
let DRY = Date.UTC(2026, 11, 22, 12);
while (nextSnow(DRY, DRY + 4 * 60 * MINUTE, 'rarely', 0) < DRY + 4 * 60 * MINUTE) DRY += 60 * MINUTE;

// The real runtime on a screen of the test's own: `desk` says what is on it, and may change while it runs.
let w = null, desk = null, wall = DRY, recording = false, watched = false;
afterEach(async () => {
  const wrong = w?.errors.map(e => e.stack ?? String(e)) ?? [];
  await w?.close(); w = null; recording = false; kind.rows = [...ROWS]; without.companions = FEW; mock.restoreAll();
  assert.deepEqual(wrong, []);
});

// These companions side by side on the floor (each at `every` pixels), and the clock on the wall in the test's hand.
async function winter(who, { every = 160, on = 'floor', surfaces = [], undersides = [], occluders = [], home = null } = {}) {
  wall = DRY;
  mock.method(Date, 'now', () => wall);
  desk = { viewport: { width: Math.max(1600, (who.length + 1) * every), height: 900, dpr: 1 }, floor: { y: 880 }, surfaces, undersides, occluders, home };
  w = await live(who, { width: desk.viewport.width, weather: () => import('../engine/weather/index.js'), host: { world: { snapshot: () => desk } } });
  watch(Object.getPrototypeOf(env.ctx));
  who.forEach((id, i) => { w.place(id, on, (i + 1) * every); run(id, stay); });      // (left alone they'd go and catch a flake)
  await w.frame(33);
}
async function snowNow({ bottom = true } = {}) { w.runtime.setOptions({ weather: { kind: 'snow', often: 'rarely', started: wall, bottom } }); for (let i = 0; !hooks.weather; i++) { assert.ok(i < 100, 'the weather is there'); await w.frame(33); } }
// So much time of the weather goes by in few frames; and in frames as they are.
async function pass(ms, step = 1900) { for (let left = ms; left > 0; left -= step) { wall += Math.min(step, left); await w.frame(33); } }
async function play(ms, each = 33) { for (let t = 0; t < ms; t += each) { wall += each; await w.frame(each); } }
// What lies on it: [column, row of its drawing] each; how many columns have so many rows.
const cap = id => hooks.weather.cap(w.me(id));
const high = id => { const columns = new Map(); for (const [c] of cap(id)) columns.set(c, (columns.get(c) ?? 0) + 1); return columns; };
const highest = id => Math.max(0, ...high(id).values());
const run = (id, script) => { w.runtime.commands.run(w.me(id), script); };
const stay = async g => { for (;;) await tick(g); };
// (Until it lies there: what was set off begins in the frame after.)
async function snowed(id, ms = rows[0] + comes + 2 * SECOND) { await snowNow(); await pass(ms); assert.ok(cap(id).length > 3, `${id} has snow on it by now`); }

// ---------- a canvas that knows where things came to lie ----------
// Every square painted of a companion or its snow, as { m: how its corner was turned and put, box, by: 'cap' or 'companion' }.
const same = [1, 0, 0, 1, 0, 0];
const times = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
const put = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];
const covers = ({ m: [a, b, c, d, e, f], box: [x, y, width, height], round }, [X, Y]) => {
  if (Math.abs(X - round[0]) > round[2] || Math.abs(Y - round[1]) > round[2]) return false;
  const det = a * d - b * c, dx = X - e, dy = Y - f, u = (d * dx - c * dy) / det, v = (a * dy - b * dx) / det;
  return u >= x && u < x + width && v >= y && v < y + height;
};
Error.stackTraceLimit = 30;                               // (who paints is further back than the usual ten when it goes by a spare canvas)
const whose = () => { const { stack } = new Error(); return stack.includes('/caps.js') ? 'cap' : stack.includes('drawCompanion') && 'companion'; };
function watch(context) {
  const of = ctx => (ctx.seen ??= { m: same, saved: [], all: [] });
  if (watched) return;
  watched = true;
  const on = (name, act) => { const paint = context[name]; context[name] = function (...a) { if (recording) act(of(this), a, this); return paint.apply(this, a); }; };
  on('save', it => it.saved.push(it.m)); on('restore', it => { it.m = it.saved.pop() ?? it.m; });
  on('setTransform', (it, a) => { it.m = a.length === 6 ? a : same; });
  on('translate', (it, [x, y]) => { it.m = times(it.m, [1, 0, 0, 1, x, y]); });
  on('scale', (it, [x, y]) => { it.m = times(it.m, [x, 0, 0, y, 0, 0]); });
  on('rotate', (it, [r]) => { it.m = times(it.m, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]); });
  on('clearRect', it => { it.all = []; });
  on('fillRect', (it, box, ctx) => {
    const by = ctx.globalAlpha > 0 && opaque(ctx.fillStyle) >= SEEN && whose();
    if (by) it.all.push({ m: it.m, box, by });
  });
  on('drawImage', (it, [canvas, x, y, width, height]) => {
    if (!whose()) return;                                  // (the snow that lies, a flake)
    const own = canvas.getContext('2d').seen?.all ?? [], m = times(it.m, [width / canvas.width, 0, 0, height / canvas.height, x, y]);
    for (const one of own) it.all.push({ ...one, m: times(m, one.m) });
  });
}
// What one more frame paints.
async function painted() { recording = true; env.ctx.seen = null; await play(33); recording = false; return env.ctx.seen.all; }
// Of each square of snow painted on somebody: that its middle is where nothing of anybody is, and that right under it (as it's turned) is a drawing or more snow.
// Gives how many there are.
function lies(all, name) {
  for (const one of all) { const { m, box: [x, y, width, height] } = one; one.round = [...put(m, x + width / 2, y + height / 2), Math.hypot(width, height)]; }      // (its middle, and how far from there it can be)
  const snow = all.filter(one => one.by === 'cap'), near = new Map(cast.map(me => [me, all.filter(({ round }) => Math.abs(round[0] - me.x) < 200)]));      // (what could be there at all)
  for (const { m, box: [x, y] } of snow) {
    const me = nearest(put(m, x, y)), { s } = me, there = near.get(me), middle = put(m, x + s / 2, y + s / 2), below = put(m, x + s / 2, y + s * 1.5), at = `${name}, at ${middle.map(Math.round)}`;
    assert.ok(!there.some(one => one.by === 'companion' && covers(one, middle)), `inside a drawing: ${at}`);
    assert.ok(there.some(one => covers(one, below)), `on nothing: ${at}`);
  }
  return snow.length;
}
const nearest = ([x]) => cast.reduce((a, b) => (Math.abs(a.x - x) <= Math.abs(b.x - x) ? a : b));

// ---------- when ----------
for (const flakes of [true, false]) test(flakes ? 'it comes after its time, one column after the other, and lies higher where it is flat after a longer one' : 'the same by the clock alone, when no flakes are made', async () => {
  if (!flakes) without.companions = 0;                     // (as with too many on the page: it snows, but nobody sees any flakes)
  await winter(['bit']);
  let before = 0, most = 0, fell = false, t = 0;
  const on = async to => {
    for (; t < to; t += 500) {
      await play(500, 500);
      fell ||= hooks.weather.falling();
      const n = cap('bit').length; most = Math.max(most, n - before); assert.ok(n >= before, 'none goes'); before = n;
    }
  };
  await snowNow();
  await on(rows[0] - SECOND);
  assert.equal(before, 0, 'nothing yet');
  await on(rows[0] + comes + SECOND);
  const wide = high('bit').size;
  assert.ok(wide >= 10, `all along its top: ${wide}`); assert.equal(highest('bit'), 1);
  assert.ok(most <= wide / 3, `${most} of ${wide} at once`);
  await on(rows[1] - SECOND);
  assert.equal(before, wide, 'then no more for a long while');
  await on(rows[1] + comes + SECOND);
  const second = [...high('bit')].filter(([, n]) => n === 2).map(([c]) => c).sort((a, b) => a - b), all = [...high('bit').keys()].sort((a, b) => a - b);
  assert.ok(second.length >= 5 && second[0] > all[0] && second.at(-1) < all.at(-1), 'the second row is shorter at both ends');
  await on(4.9 * MINUTE);
  assert.equal(highest('bit'), 2, 'awake never more');
  assert.equal(fell, flakes);
});
test('on one that sleeps a third row comes', async () => {
  await winter(['bit']);
  run('bit', g => sleep(g, () => false, { bed: false }));
  await w.until(() => w.me('bit').sleeping);
  await snowNow();
  await pass(rows[2] - SECOND);
  assert.equal(highest('bit'), 2);
  await pass(comes + 2 * SECOND);
  assert.equal(highest('bit'), 3);
});

// ---------- on whom ----------
// (The floor ends at the house: it stands to the right of all of them.)
const HOUSE = { x: 2000, doorX: 2040, scale: 3 }, UNDER = { id: 'under', ownerId: null, x1: 100, x2: 900, y: 200, room: 600, scale: 4 };
// (A window far to the right, with a line of text in it.)
const ROOF = { surfaces: [{ id: 'roof:top', ownerId: 'roof', kind: 'edge', x1: 1950, x2: 2070, y: 300 }, { id: 'text', ownerId: 'roof', kind: 'text', x1: 1950, x2: 2070, y: 400 }],
  occluders: [{ id: 'roof', z: 1, l: 1950, t: 300, r: 2070, b: 700 }] };
const NOT = {
  'one that is held': ['cat', id => { w.pickUp(id); }],
  'one at home': ['duck', id => { Object.assign(w.me(id), { atHome: true, alpha: 0 }); }],
  'one that dances': ['panda', id => run(id, async g => { g.me.dancing = true; await stay(g); })],
  'one high up in the air': ['fox', id => run(id, async g => { g.me.anchor = null; g.me.y -= 300; await stay(g); })],
  'one in a jump': ['clawd', id => run(id, async g => { g.me.jump = 40; await stay(g); })],
  'one that hangs by its feet': ['bat', id => { arrive(w.me(id), { ledge: discoverUndersides()[0], dx: 200, rest: 'hang' }); }],
  'one that is only half there': ['slonik', id => run(id, async g => { g.me.alpha = 0.5; await stay(g); })],
  'one dug into the ground': ['capybara', id => run(id, async g => { g.me.sink = 0.4; await stay(g); })],
  'one leaning far over': ['zeus', id => run(id, async g => { g.me.rot = 0.6; await stay(g); })],
  'one on a line of text, with the top of its window over it': ['snail', id => { w.place(id, 'text', 2010); }],
  'one with snow of its own on its head': ['docker', id => { props.add({ owner: w.me(id), kind: 'snowcap', draw() {} }); }],
};
for (const begun of [false, true]) test(begun ? 'nor does it stay on any of them' : 'there is none on those that it couldn\'t lie on', async () => {
  const each = Object.entries(NOT), who = each.map(([, [id]]) => id);
  await winter(['bit', ...who], { undersides: [UNDER], home: HOUSE, ...ROOF });
  const all = () => { for (const [, [id, begin]] of each) begin(id); };
  if (!begun) all();
  await play(100);
  await snowNow();
  for (let t = 0; t < rows[1] + comes; t += 1900) { await pass(1900); if (!begun) for (const [what, [id]] of each) assert.equal(cap(id).length, 0, `${what}, after ${t / 1000} s`); }
  for (const [what, [id]] of each) if (begun) assert.ok(cap(id).length > 3, `on ${id}`); else assert.equal(cap(id).length, 0, what);
  if (begun) all();
  await play(200);
  for (const [what, [id]] of each) assert.equal(cap(id).length, 0, what);
  assert.ok(cap('bit').length > 10, 'but on one beside them');
});
test('it lies on whoever is in the open, also where no snow lies under them: at the bottom of the screen with that switched off, on a line of text in a window without room for any on top', async () => {
  const full = { surfaces: [{ id: 'full:top', ownerId: 'full', kind: 'edge', x1: 600, x2: 1200, y: 0 }, { id: 'text', ownerId: 'full', kind: 'text', x1: 600, x2: 1200, y: 400 }], occluders: [{ id: 'full', z: 1, l: 600, t: 0, r: 1200, b: 800 }] };
  await winter(['bit', 'snail', 'fox'], { every: 300, ...full });
  w.place('snail', 'text', 900); run('snail', stay);
  await snowNow({ bottom: false });
  await pass(rows[0] + comes + 2 * SECOND);
  for (const id of ['bit', 'snail']) { assert.equal(hooks.weather.depthAt(w.me(id).anchor.ledge, w.me(id).x), 0, `none lies under ${id}`); assert.ok(cap(id).length > 3, `on ${id}`); }
});
test('not under the top of a window that catches it, over more than half of them; in the open again it takes the whole time', async () => {
  // (Bit all of it, the fox less than half, the elephant beside it.)
  await winter(['bit', 'fox', 'slonik'], { every: 300 });
  const { l, r } = w.me('fox').bbox, at = l + 0.4 * (r - l), roof = { surfaces: [['high', 100, at], ['other', 1200, 1400]].map(([id, x1, x2]) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1, x2, y: 300 })),
    occluders: [['high', 100, at], ['other', 1200, 1400]].map(([id, l, r], i) => ({ id, z: i + 1, l, t: 300, r, b: 600 })) };
  Object.assign(desk, roof);
  await play(66);
  await snowNow();
  await pass(rows[0] + comes + 2 * SECOND);
  assert.equal(cap('bit').length, 0); for (const id of ['fox', 'slonik']) assert.ok(cap(id).length > 3, `on ${id}`);
  // (Both windows are gone at once: another Space, so nothing falls off them.)
  Object.assign(desk, { surfaces: [], occluders: [] });
  await pass(rows[0] - 2 * SECOND);
  assert.equal(cap('bit').length, 0, 'not yet');
  await pass(comes + 4 * SECOND);
  assert.ok(cap('bit').length > 3, 'then it comes');
});
test('a companion that came a moment ago gets it later than one that was there already', async () => {
  await winter(['bit', 'fox'], { every: 400 });
  await snowNow();
  await pass(rows[0] - 2 * SECOND);
  w.place('fox', 'floor', 700); run('fox', stay);
  await pass(rows[0] - SECOND);
  assert.ok(cap('bit').length > 3, `${cap('bit').length}`); assert.equal(cap('fox').length, 0);
  await pass(comes + 2 * SECOND);
  assert.ok(cap('fox').length > 3);
});

// ---------- what it goes along with ----------
const FIDGETS = {
  'a blink': g => { g.me.nextBlink = 0; },
  'a breath': g => { g.me.pose.breath = !g.me.pose.breath; },
  'a look aside': g => { g.me.pose.eyes = 'left'; },
  'closed eyes': g => { g.me.pose.eyes = 'sleep'; },
};
test('it stays through a blink, a breath and a look aside', async () => {
  const who = ['bit', 'zeus', 'fox', 'slonik'];
  await winter(who, { every: 300 });
  await snowNow(); await pass(rows[1] + comes + 2 * SECOND);
  const were = who.map(id => cap(id).length);
  for (const [what, act] of Object.entries(FIDGETS)) {
    who.forEach(id => run(id, async g => { await tick(g); act(g); await stay(g); }));
    for (let i = 0; i < 8; i++) { await play(33); who.forEach((id, k) => assert.equal(cap(id).length, were[k], `${what}: ${id}, frame ${i}`)); }
  }
});
test('it is where the drawing is while that bobs and turns a little', async () => {
  const who = ['bit', 'zeus', 'fox', 'slonik', 'snail', 'docker'];
  await winter(who, { every: 250 });
  await snowNow(); await pass(rows[1] + comes + 2 * SECOND);
  const were = who.map(id => cap(id).length);
  who.forEach(id => run(id, async g => { const { me } = g; await animate(2000, g, t => { me.bob = Math.sin(t * 9) * 1.5 * me.s; me.rot = Math.sin(t * 7) * (kind.turns - 0.01); }); }));
  const spots = new Set();
  for (let i = 0; i < 40; i++) {
    const all = await painted(), n = lies(all, `frame ${i}`);
    who.forEach((id, k) => { assert.ok(cap(id).length >= were[k], `${id} keeps all of it, frame ${i}`); });
    assert.equal(n, who.reduce((sum, id) => sum + cap(id).length, 0), `all of it is painted, frame ${i}`);
    const { m, box: [x, y] } = all.find(one => one.by === 'cap'); spots.add(put(m, x, y).map(Math.round).join());
  }
  assert.ok(spots.size > 20, 'and that moved');
});
test('somebody in front of it is in front of its snow, too', async () => {
  await winter(['slonik', 'bit'], { every: 400 });
  await snowNow(); await pass(rows[1] + comes + 2 * SECOND);
  const alone = lies(await painted(), 'side by side');
  run('bit', async g => { g.me.anchor = null; g.me.x = w.me('slonik').x + 14; g.me.y -= 40; await stay(g); });      // (its middle in front of the other's back)
  await play(66);
  const n = cap('slonik').length, shown = lies(await painted(), 'one before the other');
  assert.ok(n > 10 && shown > 0 && shown < n, `${shown} of ${n} (${alone} of both before)`);
});
test('none lies on arms held up, on what is in a hand, nor on a thin thing that sticks up', async () => {
  const armed = ['hermit-crab', 'tardigrade', 'tux'], holding = ['cursor', 'pegasus', 'docker', 'clawd'], who = [...armed, ...holding, 'snail'];
  await winter(who, { every: 300 });
  for (const id of armed) run(id, async g => { Object.assign(g.me.pose, { armL: 'up', armR: 'up' }); await stay(g); });
  for (const id of holding) run(id, async g => { Object.assign(g.me.pose, { hold: 'drink' }); await stay(g); });
  await play(66);
  await snowNow(); await pass(rows[1] + comes + 2 * SECOND);
  // (In which columns something of these squares is the highest of all.)
  const topmost = (id, some, all = w.me(id).rig.px) => new Set(some.filter(([c, r]) => !all.some(([k, row]) => k === c && row < r)).map(([c]) => c));
  const bare = (id, columns, what) => { assert.ok(columns.size > 0, `${id}: ${what}`); for (const [c] of cap(id)) assert.ok(!columns.has(c), `${id}: on ${what}, column ${c}`); assert.ok(cap(id).length > 3, id); };
  for (const id of armed) bare(id, topmost(id, w.me(id).rig.layers.flatMap(({ of, px }) => (of?.kind === 'arm' ? px : []))), 'an arm');
  for (const id of holding) { const { rig, pose } = w.me(id), held = itemAt(pose.hold, rig.hand.R, 1); bare(id, topmost(id, held, [...rig.px, ...held]), 'what it holds'); }
  const { px } = w.me('snail').rig, highest = Math.min(...px.map(([, r]) => r));
  bare('snail', topmost('snail', px.filter(([, r]) => r <= highest + 1)), 'an eye');
});
test('where a part of the drawing goes up or away, only the snow of that part falls', async () => {
  await winter(['slonik']);
  await snowed('slonik', rows[1] - SECOND);
  const before = cap('slonik'), were = fx.count();
  w.me('slonik').outfit = { head: 'party', body: 'none' };
  await play(33);
  const after = cap('slonik'), columns = new Set(before.map(([c]) => c)), left = new Set(before.map(String));
  assert.ok(after.length > 0 && after.length < before.length, `${after.length} of ${before.length}`);
  assert.ok(after.every(([c]) => columns.has(c)), 'nothing new'); assert.ok(after.filter(one => left.has(String(one))).length > before.length / 3, 'most of the rest lies where it lay');
  assert.ok(fx.count() > were);
  lies(await painted(), 'with a hat');
});

// ---------- what shakes it off ----------
const OFF = {
  'walking off': ['slonik', async g => { await travelTo({ ledge: g.me.anchor.ledge, dx: g.me.x + 40, rest: 'stand' }, g, 'walk'); }],
  'setting off without getting anywhere yet': ['byte', async g => { const { me } = g; me.along = me.anchor.ledge; me.anchor = null; me.moving = true; await animate(500, g, () => {}); }],
  'a jump': ['fox', g => animate(500, g, t => { g.me.jump = Math.sin(Math.PI * t) * 12 * g.me.s; })],
  'a hop': ['capybara', g => animate(500, g, t => { g.me.jump = Math.sin(Math.PI * t) * 3.5 * g.me.s; })],
  'a dance': ['panda', async g => { g.me.dancing = true; await animate(500, g, () => {}); g.me.dancing = false; }],
  'turning further': ['snail', async g => { await animate(300, g, t => { g.me.rot = 0.25 * Math.sin(Math.PI * t); }); g.me.rot = 0; }],
  'turning to the side': ['clawd', async g => { setShape(g.me, 'side', 'side', 1); }],
  'lying down': ['duck', async g => { setShape(g.me, 'lie'); await animate(500, g, () => {}); setShape(g.me, 'normal'); }],
};
test('it falls off with whatever takes them from their place or changes them, and comes again only after the whole time', async () => {
  const each = Object.entries(OFF), who = ['cat', ...each.map(([, [id]]) => id)];
  await winter(['bit', ...who], { every: 250 });
  await snowNow(); await pass(rows[1] + comes + 2 * SECOND);
  const quiet = cap('bit').length;
  let first = null;                                        // (when the first of them lost it)
  for (const [what, id, script] of [['being picked up', 'cat'], ...each.map(([what, [id, script]]) => [what, id, script])]) {
    assert.ok(cap(id).length > 3, `on ${id}`);
    await play(2 * SECOND, 200);                           // (what fell from the one before is gone)
    const were = fx.count();
    let drop = null;
    if (script) run(id, async g => { await tick(g); await script(g); await stay(g); }); else drop = w.pickUp(id);
    let t = 0;
    while (cap(id).length) { await play(33); assert.ok((t += 33) < 240, `${what}: ${cap(id).length} left after ${t} ms`); }
    first ??= wall;
    const fell = fx.count() - were;
    assert.ok(fell >= 5 && fell <= 40, `${what}: ${fell} pieces`);
    drop?.();
  }
  await play(2 * SECOND);
  who.forEach(id => run(id, stay));
  await play(66);
  assert.equal(cap('bit').length, quiet, 'the one that kept still keeps it');
  await pass(rows[0] - SECOND - (wall - first));
  for (const id of who) assert.equal(cap(id).length, 0, `${id}: not yet`);
  await pass(rows[0] + comes);
  for (const id of who) assert.ok(cap(id).length > 3, `${id}: again`);
});
const windowsAt = (x, y = 500) => ({ surfaces: [{ id: 'low:top', ownerId: 'low', kind: 'edge', x1: x, x2: x + 1200, y }], occluders: [{ id: 'low', z: 1, l: x, t: y, r: x + 1200, b: 800 }] });
for (const [what, next] of [['being moved aside', windowsAt(130)], ['being moved up', windowsAt(100, 470)], ['closing', { surfaces: [], occluders: [] }]]) test(`it falls off with their window ${what}`, async () => {
  await winter(['slonik', 'bit'], { every: 400, on: 'low:top', ...windowsAt(100) });
  await snowed('slonik'); await snowed('bit');
  Object.assign(desk, next);
  await play(66);
  assert.equal(cap('slonik').length + cap('bit').length, 0);
});
test('it falls off one that is hit by snow, also when that one does nothing about it', async () => {
  // (The higher one reaches over less than half of the elephant: that one is in the open.)
  const roof = { ...windowsAt(100), surfaces: [...windowsAt(100).surfaces, { id: 'high:top', ownerId: 'high', kind: 'edge', x1: 200, x2: 396, y: 200 }], occluders: [...windowsAt(100).occluders, { id: 'high', z: 2, l: 200, t: 200, r: 396, b: 300 }] };
  await winter(['slonik', 'bit'], { every: 400, on: 'low:top', ...roof });
  await snowed('slonik', rows[1] + comes);
  w.runtime.commands.setBusy('slonik', true);              // (it has something with others, so it does nothing about it)
  const { x, y } = w.me('slonik'), quiet = cap('bit').length;
  Object.assign(desk, windowsAt(100));                     // (the higher window closes: its snow comes down)
  for (let t = 0; cap('slonik').length; t += 33) { assert.ok(t < 8 * SECOND, 'nothing came down on it'); assert.ok(Math.abs(w.me('slonik').x - x) + Math.abs(w.me('slonik').y - y) < 1); await play(33); }
  assert.equal(cap('bit').length, quiet);
});

// ---------- how it goes by itself ----------
test('after the shower it lies a while longer and then melts, one column after the other', async () => {
  const { lies: after, melts } = kind;
  await winter(['nota-bot']);                              // (broad, so that there is much to melt)
  await snowNow();
  await pass(showerAt(wall, 'rarely', wall).end - wall);
  const all = cap('nota-bot').length, were = fx.count(), clock = wall;
  assert.ok(all > 20);
  while (cap('nota-bot').length === all) { await pass(SECOND); assert.ok(wall - clock <= after + melts / 2); }
  assert.ok(wall - clock >= after, `after ${(wall - clock) / 1000} s`);
  let most = 0, before = all;
  for (const began = wall; cap('nota-bot').length;) { await pass(SECOND); assert.ok(wall - began <= melts + SECOND, 'all of it has melted'); const n = cap('nota-bot').length; assert.ok(n <= before); most = Math.max(most, before - n); before = n; }
  assert.ok(most <= all / 4, `${most} of ${all} at once`);
  assert.equal(fx.count(), were, 'nothing falls');
});
test('when it snows again while it melts, nothing comes back at once, and it lies as long after that', async () => {
  await winter(['slonik']);
  await snowNow();
  await pass(showerAt(wall, 'rarely', wall).end - wall);
  const all = cap('slonik').length;
  await pass(kind.lies);
  while (cap('slonik').length > all / 2) await pass(SECOND);
  const left = cap('slonik').length;
  await snowNow();
  for (let ms = 0; ms < rows[0] - SECOND; ms += SECOND) { await pass(SECOND); assert.equal(cap('slonik').length, left, `${ms} ms after it began to snow again`); }
  await pass(showerAt(wall, 'rarely', wall).end - wall);
  const more = cap('slonik').length;
  assert.ok(more > left, 'then more comes');
  await pass(kind.lies - 2 * SECOND);
  assert.equal(cap('slonik').length, more, 'and lies as long as the first');
});
test('one that was gone from the screen comes back without its snow, and none falls where it was', async () => {
  await winter(['bit', 'slonik']);
  await snowed('bit');
  const quiet = cap('slonik').length;
  w.runtime.setOnScreen('bit', false);
  await w.until(() => !cast.some(me => me.design.id === 'bit'));
  await play(2 * SECOND, 200);
  w.runtime.setOnScreen('bit', true);
  await w.until(() => cast.some(me => me.design.id === 'bit'));
  w.place('bit', 'floor', 1200); run('bit', stay);
  const were = fx.count();
  await play(66);
  assert.equal(cap('bit').length, 0); assert.ok(fx.count() <= were, 'nothing falls'); assert.ok(cap('slonik').length >= quiet);
  await pass(rows[0] + comes + 2 * SECOND);
  assert.ok(cap('bit').length > 3, 'it gets some again');
});
test('where a part of the drawing can\'t be seen any more, its snow is gone soon', async () => {
  await winter(['slonik']);
  await snowed('slonik');
  const me = w.me('slonik'), { look } = me, top = Math.min(...cap('slonik').map(([, r]) => r)) + 1;
  me.look = Object.assign(Object.create(look), { color: (tag, c, r, now) => (r <= top ? '#00000000' : look.color(tag, c, r, now)) });
  await play(kind.looks + 66);
  const tops = new Map();
  for (const [c, r] of me.rig.px) if (r > top) tops.set(c, Math.min(tops.get(c) ?? 0, r));
  for (const [c, r] of cap('slonik')) assert.ok(r >= tops.get(c) - highest('slonik'), `in the air at ${c}, ${r}`);
  me.look = look;
});
test('a glow that says neither where nor how fast is all over it, and stops nothing', async () => {
  const { body } = designs.bit, { aura } = body;
  body.aura = [{ colors: ['#FFFFFF'], every: 300 }];
  try {
    await winter(['bit', 'slonik']);
    await snowed('slonik');
    assert.equal(cap('bit').length, 0, 'as hot as one that says so');
  } finally { body.aura = aura; }
});
test('with the weather off it is gone, and with it on again it begins anew', async () => {
  await winter(['slonik']);
  await snowed('slonik');
  const were = fx.count();
  w.runtime.setOptions({ weather: { kind: 'off' } });
  await play(33);
  assert.equal(cap('slonik').length, 0); assert.equal(fx.count(), were, 'nothing falls');
  await pass(10 * MINUTE);                                 // (the time it was off doesn't count)
  await snowNow();
  await pass(rows[0] - SECOND);
  assert.equal(cap('slonik').length, 0);
  await pass(comes + 3 * SECOND);
  assert.ok(cap('slonik').length > 3);
});
test('on a screen of another size it begins anew', async () => {
  await winter(['slonik']);
  await snowed('slonik');
  desk = { ...desk, viewport: { ...desk.viewport, width: 1500 } };
  await play(33);
  assert.equal(cap('slonik').length, 0);
});
test('nothing asks for a frame because of it: the weather asks for the same with it and without', async () => {
  const levels = [], had = [];
  for (const with_ of [true, false]) {
    kind.rows = with_ ? [...ROWS] : ROWS.map(() => Infinity);
    await winter(['slonik', 'bit', 'fox'], { every: 300 });
    await snowNow();
    const all = [];
    let lay = 0;
    for (let i = 0; i < 260; i++) {                         // (eight minutes, the shower's end among them)
      if (i === 70) run('fox', async g => { await travelTo({ ledge: g.me.anchor.ledge, dx: 1000, rest: 'stand' }, g, 'walk'); await stay(g); });
      await play(1900, 1900);
      all.push(w.runtime.inspect.weatherLevel()); lay = Math.max(lay, cap('bit').length);
    }
    levels.push(all.join()); had.push(lay);
    await w.close(); mock.restoreAll();
  }
  w = null;
  assert.ok(had[0] > 10 && had[1] === 0, `${had}`); assert.ok(new Set(levels[0].split(',')).size > 1, levels[0]);
  assert.equal(levels[0], levels[1]);
});

// ---------- everybody ----------
// Awake and asleep each in the way of its own, from the front and from the side: wherever it lies, it lies on them.
// (Hot by their glow, and those whose design says it.)
const says = ids.filter(id => designs[id].body.hot), hot = new Set(['hades', 'cerberus', ...says]);
const some = (n, of) => ids.filter((_, i) => i % of === n), OF = 3;
for (let n = 0; n < OF; n++) test(`it lies on everybody's drawing or on more snow, never in it or beside it (${n + 1} of ${OF})`, async () => {
  const who = some(n, OF), looks = async what => { for (let i = 0; i < 3; i++) { lies(await painted(), what); await play(400, 100); } };
  await winter(who, { every: 220 });
  await snowNow();
  await pass(rows[1] + comes);
  await looks('from the front');
  for (const id of who) {
    const columns = high(id), tops = new Map(), squares = new Set();
    for (const [c, r] of w.me(id).rig.px) squares.add(`${c} ${r}`);
    for (const [c, r] of w.me(id).rig.px) tops.set(c, Math.min(tops.get(c) ?? 0, r));
    for (const [c, n] of columns) {
      assert.ok(columns.get(c - 1) >= n || columns.get(c + 1) >= n, `${id}: a single square, the ${n}. at ${c}`);
      let l = c, r = c;
      for (const low = tops.get(c) + 2; tops.get(l - 1) <= low || tops.get(l - 2) <= low;) l--;
      for (const low = tops.get(c) + 2; tops.get(r + 1) <= low || tops.get(r + 2) <= low;) r++;
      assert.ok(r - l >= 3 && squares.has(`${c} ${tops.get(c) + 1}`), `${id}: on a thin thing, at ${c}`);
    }
  }
  const bare = who.filter(id => !cap(id).length);
  for (const id of who) if (hot.has(id)) assert.ok(bare.includes(id), `${id} is hot`);
  assert.ok(bare.filter(id => !says.includes(id)).length <= who.length / 8, `none on ${bare}`);
  for (const id of who) { setShape(w.me(id), 'side', 'side', 1); snapShape(w.me(id)); }
  await pass(rows[1] + comes);
  await looks('from the side');
  assert.ok(who.filter(id => cap(id).length).length >= who.length * 0.8);
  for (const id of who) run(id, g => sleep(g, () => false, { bed: false }));
  await play(14 * SECOND, 100);
  await snowNow();
  await pass(rows[2] + comes);
  await looks('asleep');
  const asleep = who.filter(id => cap(id).length);
  assert.ok(asleep.length >= who.length / 2, `asleep only on ${asleep}`);
  for (const id of who) if ([...props].some(prop => prop.owner === w.me(id) && ['snowcap', 'snowcover', 'octoJar', 'cookieJar', 'tapecase', 'egg'].includes(prop.kind))) assert.equal(cap(id).length, 0, `${id} has something over it already`);
});
