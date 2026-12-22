import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { randomFrom } from '../preview/gallery/random.js';
import { ClickCanvas, bounds, distance, middle } from './lib/click-canvas.mjs';
import { art, plain } from './lib/hostile-designs.mjs';

globalThis.document = { createElement: () => new ClickCanvas() };
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;

const { createRuntime } = await import('../runtime/index.js');
const { setShape, snapShape, aboveHead } = await import('../engine/companion.js');
const { cleanDesign } = await import('../engine/design-check.js');
const { bubbleOf } = await import('../engine/speech.js');
const { attackOnce } = await import('../engine/fights.js');
const { hangUnder } = await import('../engine/abilities/liana.js');
const { arrive, travelTo } = await import('../engine/travel.js');
const { FLOOR } = await import('../engine/world.js');
const { props } = await import('../engine/stage.js');
const particles = await import('../engine/particles.js');
const read = file => JSON.parse(readFileSync(new URL(`../companions/${file}`, import.meta.url)));
const ids = read('index.json');
const own = id => read(`${id}/design.json`);
const green = '#3E8E5A';
const white = '#FFFFFF';
const feet = { x: 700.4, y: 560.4 };
const viewport = { width: 1400, height: 1100, dpr: 1 };

function drawing(id, rows, body = {}, extra = {}) {
  return plain({ id, name: id, ...extra, more: {
    art: rows, palette: { K: green, W: white, z: '#00000000', f: '#3E8E5A3F', q: '#3E8E5A40' },
    legs: { style: 'none' }, ...body,
  } });
}

function picture(w, h, patches, empty = '.') {
  const rows = Array.from({ length: h }, () => Array(w).fill(empty));
  for (const [x, y, patch] of patches) {
    for (const [dy, row] of patch.entries()) {
      for (const [dx, letter] of [...row].entries()) rows[y + dy][x + dx] = letter;
    }
  }
  return rows.map(row => row.join(''));
}

async function stage(t, designs, { size = 5, drawSize, show = Object.keys(designs) } = {}) {
  const canvas = new ClickCanvas(), callbacks = new Map(), errors = [];
  let now = 100000, serial = 0, send, regions;
  const clock = {
    now: () => now,
    requestFrame(cb) { callbacks.set(++serial, cb); return serial; },
    cancelFrame(handle) { callbacks.delete(handle); },
  };
  const step = async (count = 1) => {
    for (let i = 0; i < count; i++) {
      now += 1000 / 30;
      const batch = [...callbacks.values()];
      callbacks.clear();
      for (const cb of batch) cb(now);
      await setImmediate();
    }
  };
  const random = Math.random, log = console.error;
  Math.random = randomFrom(140813);
  console.error = (...args) => errors.push(args.join(' '));
  let rt;
  t.after(async () => {
    try {
      if (rt) {
        const done = rt.destroy();
        await step(20);
        await done;
      }
      assert.deepEqual(errors, [], 'runtime errors');
    } finally { Math.random = random; console.error = log; }
  });
  rt = await createRuntime({
    canvas, designs, clock,
    world: {
      snapshot: () => ({ viewport, floor: { y: feet.y }, surfaces: [], occluders: [] }),
      colorAt: () => white,
    },
    input: { subscribe(listener) { send = listener; return () => { send = null; }; } },
    options: {
      companions: show, size, alive: false, gatherings: 'never',
      place(me, why) {
        if (why !== 'new') return false;
        Object.assign(me, feet, { alpha: 1, anchor: null });
        if (drawSize !== undefined) me.s = drawSize;
        return true;
      },
    },
  });
  rt.on('hitRegions', list => { regions = list; });
  rt.start();
  await step(3);
  const mouse = (type, p, more = {}) => send({ type, ...p, pointerId: 71, pointerType: 'mouse', ...more });
  return {
    rt, canvas, all: rt.inspect.all, step, mouse,
    regions: () => regions,
    marks: (color, opacity = 0.25) => canvas.ctx.marks.filter(m => m.fillOpacity >= opacity && m.alpha > 0 && (!color || m.color === color)),
    hit(p) {
      const id = mouse('down', p);
      if (id) mouse('cancel', p);
      return id;
    },
  };
}

const inside = (r, p) => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
const point = p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
const covering = (region, p) => region?.parts.some(part => inside(part, p)) ?? false;
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const envelope = marks => bounds(marks.flatMap(m => m.points));
const bodyColor = (s, color) => {
  const marks = s.marks(color);
  assert.ok(marks.length, `fixture should paint ${color}, saw ${[...new Set(s.canvas.ctx.marks.map(m => m.color))]}`);
  return marks;
};
const centerOfColor = (s, color) => middle(bodyColor(s, color)[0]);
const regionFor = (s, id) => s.regions().find(r => r.id === id);
const assertPress = (s, p, id, note) => assert.equal(s.hit(p), id, `${note} at ${point(p)}`);
const standOnFloor = (me, x = feet.x) => {
  arrive(me, { ledge: FLOOR, dx: x - FLOOR.geom().x1, rest: 'stand' });
  snapShape(me);
};
const assertEntry = (s, id) => {
  const entries = s.regions().filter(r => r.id === id);
  assert.equal(entries.length, 1, id);
  const [entry] = entries;
  assert.ok(entry.parts.length > 0 && entry.parts.length <= 24, id);
  for (const part of entry.parts) {
    assert.ok(Object.values(part).every(Number.isFinite) && part.width > 0 && part.height > 0);
    assert.ok(inside(entry, part) && inside(entry, { x: part.x + part.width, y: part.y + part.height }),
      `${id}: entry must enclose each part`);
  }
  return entry;
};

function assertBody(s, id, seen, note) {
  assert.ok(seen.length, `${note}: the canvas should have paint`);
  const entry = assertEntry(s, id);
  const missed = [], notReported = [];
  for (const mark of seen) {
    const p = middle(mark);
    if (s.hit(p) !== id) missed.push(`${point(p)} ${mark.color}`);
    if (!covering(entry, p)) notReported.push(point(p));
  }
  assert.ok(!missed.length && !notReported.length,
    `${note}: ${missed.length}/${seen.length} painted centers miss (${missed.slice(0, 5).join(' / ')}), ` +
    `${notReported.length} outside reported parts (${notReported.slice(0, 5).join(' / ')})`);
}

test('the recorder keeps the opacity and only the part of a rotated rectangle inside both canvases', () => {
  const scratch = new ClickCanvas();
  scratch.width = scratch.height = 4;
  const ink = scratch.getContext('2d');
  ink.fillStyle = '#00880080';
  ink.fillRect(-2, 1, 5, 2);
  const ctx = new ClickCanvas().getContext('2d');
  ctx.rect(7, 11, 3, 5);
  ctx.clip();
  ctx.save();
  ctx.translate(10, 10);
  ctx.rotate(Math.PI / 2);
  ctx.globalAlpha = 0.5;
  ctx.drawImage(scratch, 0, 0);
  ctx.restore();
  assert.equal(ctx.globalAlpha, 1);
  assert.equal(ctx.marks.length, 1);
  assert.equal(ctx.marks[0].alpha, 64 / 255);
  assert.deepEqual(envelope(ctx.marks), { x: 7, y: 11, right: 9, bottom: 13 });
});

test('a square painted in the background color takes a press', async t => {
  const plate = drawing('plate', art(4, 4, 'W'));
  const s = await stage(t, { plate });
  assertBody(s, 'plate', bodyColor(s, white), 'white paint on white');
});

test('alpha in the drawing and alpha of the whole companion are independent', async t => {
  const rows = picture(42, 8, [[0, 1, art(4, 4)], [19, 1, art(4, 4, 'f')], [38, 1, art(4, 4, 'q')]]);
  const plate = drawing('plate', rows);
  const s = await stage(t, { plate });
  const faint = middle(s.marks('#3E8E5A3F', 0)[0]), quarter = centerOfColor(s, '#3E8E5A40');
  const solid = centerOfColor(s, green);
  assertPress(s, faint, false, '63/255 opaque');
  assertPress(s, quarter, 'plate', '64/255 opaque');
  s.all.plate.alpha = 0.5;
  await s.step();
  assert.ok(s.marks().some(m => m.alpha < 0.25 && m.fillOpacity >= 0.25), 'paint is faded by the companion too');
  assertPress(s, quarter, 'plate', 'whole companion at half opacity');
  assertPress(s, solid, 'plate', 'whole companion at half opacity');
  s.all.plate.alpha = 0.499;
  await s.step();
  assertPress(s, solid, false, 'whole companion below half opacity');
  assert.deepEqual(s.regions(), []);
});

test('an entirely transparent drawing has no press target and no region', async t => {
  const plate = drawing('plate', art(18, 12, 'z'));
  const s = await stage(t, { plate });
  assert.equal(s.marks().length, 0);
  assert.deepEqual(s.regions(), []);
  assertPress(s, { x: feet.x, y: feet.y - 20 }, false, 'inside the drawing');
});

test('going home removes the companion from hit testing', async t => {
  const plate = drawing('plate', art(8, 8));
  const s = await stage(t, { plate });
  const p = centerOfColor(s, green);
  assertPress(s, p, 'plate', 'before going home');
  s.all.plate.atHome = true;
  await s.step();
  assertPress(s, p, false, 'at home');
  assert.deepEqual(s.regions(), []);
});

test('the transparent sheet from the lower edge takes only the green strip', async t => {
  const plate = drawing('plate', picture(48, 48, [[20, 47, ['KKKK']]], 'z'));
  const s = await stage(t, { plate });
  assertBody(s, 'plate', bodyColor(s, green), 'four squares at the bottom');
  const p = centerOfColor(s, green);
  for (const dx of [-100, 0, 100]) for (const dy of [-200, -100, -20]) {
    assertPress(s, { x: p.x + dx, y: p.y + dy }, false, 'transparent sheet');
  }
});

test('a tiny opaque look cannot link far points into a clickable sheet', async t => {
  const plate = drawing('plate', art(48, 48), {
    behind: [[-16, -16, ['W']], [63, 63, ['W']]],
    variants: { tiny: { art: ['K'] } }, cycle: { variants: ['tiny'], every: 5000 },
  });
  const s = await stage(t, { plate });
  const seen = bodyColor(s, green);
  assertBody(s, 'plate', seen, 'opaque center');
  const far = bodyColor(s, white).map(middle);
  assert.ok(far.every(p => Math.max(Math.abs(p.x - feet.x), Math.abs(p.y - feet.y)) > 160 * s.all.plate.s));
  for (const p of far) assertPress(s, p, false, 'paint beyond 160 squares');
  for (const x of [25, 350, 1050, 1375]) for (const y of [25, 250, 750, 1075]) {
    assertPress(s, { x, y }, false, 'empty screen between outliers');
  }
});

test('a transparent active look empties even its distant corners', async t => {
  const plate = drawing('plate', art(48, 48), {
    variants: { empty: { art: art(12, 12, 'z'), behind: [[-16, 0, ['z']], [27, 0, ['z']], [0, -16, ['z']], [0, 27, ['z']]] } },
    cycle: { variants: ['empty'], every: 5000 },
  });
  const s = await stage(t, { plate });
  assert.equal(s.marks().length, 0);
  assert.deepEqual(s.regions(), []);
  for (const x of [100, 450, 700, 950, 1300]) for (const y of [100, 320, 550, 750]) {
    assertPress(s, { x, y }, false, 'empty active look');
  }
});

test('a skin and a look each leave the center of their cutout to the page', async t => {
  const solid = art(42, 8);
  const hollow = picture(42, 8, [[0, 0, art(4, 8)], [38, 0, art(4, 8, 'W')]], 'z');
  const plate = drawing('plate', solid, { variants: { hollow: { art: hollow } } },
    { skins: { cutout: { label: 'Cutout', body: { art: hollow } } } });
  const s = await stage(t, { plate });
  const p = { x: feet.x, y: feet.y - 20 };
  assertPress(s, p, 'plate', 'solid before switching');
  s.rt.setCompanion('plate', { skin: 'cutout' });
  await s.step(25);
  assertBody(s, 'plate', s.marks(), 'cutout skin');
  assertPress(s, p, false, 'skin cutout');
  s.rt.setCompanion('plate', { skin: 'original' });
  s.all.plate.pose.variant = 'hollow';
  await s.step();
  assertBody(s, 'plate', s.marks(), 'cutout look');
  assertPress(s, p, false, 'look cutout');
});

test('seven missing squares close in rows and columns, while a wide empty gap passes through', async t => {
  const rows = picture(40, 36, [[0, 0, art(4, 4)], [11, 0, art(4, 4, 'W')],
    [0, 11, art(4, 4, 'q')], [36, 0, art(4, 4, 'q')]]);
  const plate = drawing('plate', rows);
  const s = await stage(t, { plate });
  const left = centerOfColor(s, green), right = centerOfColor(s, white);
  const [low, far] = bodyColor(s, '#3E8E5A40').map(middle).reduce(([low, far], p) => [
    !low || p.y > low.y ? p : low, !far || p.x > far.x ? p : far,
  ], []);
  assertPress(s, midpoint(left, right), 'plate', 'seven blank columns');
  assertPress(s, midpoint(left, low), 'plate', 'seven blank rows');
  assertPress(s, midpoint(right, far), false, 'wide blank area');
});

test('a point four pixels from an aligned painted edge still takes a click', async t => {
  const plate = drawing('plate', art(8, 8));
  const s = await stage(t, { plate });
  const { x, y, bottom } = envelope(bodyColor(s, green)), p = { x: x - 4, y: (y + bottom) / 2 };
  assertPress(s, p, 'plate', 'four pixels beside the edge');
  assertPress(s, { ...p, x: x - 4.25 }, false, 'outside the four-pixel room');
});

test('a size-one companion closes a small screen gap', async t => {
  const plate = drawing('plate', picture(20, 6, [[0, 0, art(4, 6)], [15, 0, art(4, 6, 'W')]]));
  const s = await stage(t, { plate }, { size: 3, drawSize: 1, show: [] });
  await s.rt.setOnScreen('plate', true);
  await s.step(2);
  assert.equal(s.all.plate.s, 1);
  const left = envelope(bodyColor(s, green)), right = envelope(bodyColor(s, white));
  const p = { x: (left.right + right.x) / 2, y: (left.y + left.bottom) / 2 };
  assert.equal(right.x - left.right, 11);
  assertPress(s, p, 'plate', 'eleven screen pixels between the plates');
});

test('moving an eight-square gap by one square changes whether it closes', async t => {
  const rows = picture(24, 26, [[0, 0, art(4, 4)], [12, 0, art(4, 4, 'W')],
    [1, 21, art(4, 4)], [13, 21, art(4, 4, 'W')]]);
  const s = await stage(t, { plate: drawing('plate', rows) });
  const left = bodyColor(s, green), right = bodyColor(s, white), outer = envelope(left);
  const centerY = (outer.y + outer.bottom) / 2;
  const results = [true, false].map(top => {
    const box = marks => envelope(marks.filter(m => (middle(m).y < centerY) === top));
    const a = box(left), b = box(right);
    assert.equal(b.x - a.right, 8 * s.all.plate.s);
    return s.hit({ x: (a.right + b.x) / 2, y: (a.y + a.bottom) / 2 });
  });
  assert.equal(results.filter(id => id === 'plate').length, 1, 'only one alignment closes');
});

test('the 24-part limit keeps the large island and leaves clear space between islands', async t => {
  const patches = Array.from({ length: 25 }, (_, i) => [11 * (i % 5), 11 * Math.floor(i / 5), i === 24 ? art(4, 4, 'W') : ['K']]);
  const raw = drawing('plate', picture(48, 48, patches));
  const { design, notes } = cleanDesign(raw, { made: true });
  assert.deepEqual(notes, [], 'sparse drawing is accepted');
  const s = await stage(t, { plate: { ...design, id: 'plate' } });
  const small = bodyColor(s, green).map(middle), big = bodyColor(s, white).map(middle);
  assert.equal(small.length, 24);
  assert.ok(big.every(p => s.hit(p) === 'plate'), 'largest island takes clicks');
  assert.equal(small.filter(p => s.hit(p) === 'plate').length, 23, 'one small island is skipped');
  assert.equal(assertEntry(s, 'plate').parts.length, 24);
  assertPress(s, midpoint(small[0], small[1]), false, 'empty space between islands');
  let ms = 0, count = 0;
  s.rt.on('frame', () => { count++; });
  const start = performance.now();
  await s.step(60);
  ms = (performance.now() - start) / count;
  assert.equal(count, 60);
  t.diagnostic(`25 islands: ${ms.toFixed(2)} ms/frame across 60 frames on the pretend clock`);
});

test('a remote dot takes clicks locally until the turn clips it', async t => {
  const plate = drawing('plate', art(12, 12), {
    behind: [[115, 0, ['q']], [122, 18, ['W']], [168, -12, ['K']]],
  });
  const s = await stage(t, { plate }, { size: 3 });
  const me = s.all.plate;
  const near = centerOfColor(s, '#3E8E5A40'), remote = centerOfColor(s, white);
  const outside = bodyColor(s, green).map(middle).reduce((a, b) => a.x > b.x ? a : b);
  assert.ok(near.x - feet.x < 112 * me.s && remote.x - feet.x > 112 * me.s && outside.x - feet.x > 160 * me.s);
  assertPress(s, near, 'plate', 'near dot');
  assertPress(s, remote, 'plate', 'dot between 112 and 160 squares');
  assertPress(s, outside, false, 'dot beyond 160 squares');
  assertPress(s, midpoint(near, remote), false, 'between two dots');

  Object.assign(me, feet, { rot: 0.27, rotAround: 'feet' });
  await s.step();
  assertPress(s, centerOfColor(s, '#3E8E5A40'), 'plate', 'near dot after turning');
  assert.equal(s.marks(white).length, 0, 'canvas clips the remote dot');
  const dx = remote.x - feet.x, dy = remote.y - feet.y;
  assertPress(s, { x: feet.x + dx * Math.cos(me.rot) - dy * Math.sin(me.rot),
    y: feet.y + dx * Math.sin(me.rot) + dy * Math.cos(me.rot) }, false, 'where the clipped dot would have turned');
});

function compareHost(s, id, note, turned) {
  const seen = s.marks(), { x, y, right, bottom } = envelope(seen), entry = assertEntry(s, id);
  const onlyRuntime = [], onlyHost = [];
  for (let py = y - 10.37; py <= bottom + 10; py += 3) {
    for (let px = x - 10.37; px <= right + 10; px += 3) {
      const p = { x: px, y: py }, runtime = s.hit(p) === id, host = covering(entry, p);
      if (runtime && !host) onlyRuntime.push(point(p));
      if (host && !runtime) onlyHost.push(point(p));
    }
  }
  assert.deepEqual(onlyRuntime.slice(0, 6), [], `${note}: ${onlyRuntime.length} presses outside host parts`);
  if (!turned) assert.deepEqual(onlyHost.slice(0, 6), [], `${note}: ${onlyHost.length} host points pass through the runtime`);
  return onlyHost.length;
}

test('the host parts cover actual runtime presses, for upright and turned bodies', async t => {
  const plate = drawing('plate', picture(32, 18, [[0, 0, art(5, 5)], [25, 12, art(7, 6, 'W')]]));
  const s = await stage(t, { plate });
  const me = s.all.plate;
  compareHost(s, 'plate', 'upright', false);
  let extra = 0;
  for (const [rot, rotAround] of [[0.38, 'feet'], [-0.62, 'center'], [0.75, 'top']]) {
    Object.assign(me, feet, { rot, rotAround });
    await s.step();
    assert.ok(s.marks().some(({ points }) => Math.abs(points[1].y - points[0].y) > 0.1), 'canvas really turned');
    assertBody(s, 'plate', s.marks(), `turned about ${rotAround}`);
    extra += compareHost(s, 'plate', `turned about ${rotAround}`, true);
  }
  assert.ok(extra, 'turned host boxes can include additional points');
});

test('the part of a sunken drawing that is cut off passes clicks through', async t => {
  const plate = drawing('plate', art(10, 20));
  const s = await stage(t, { plate });
  const me = s.all.plate;
  me.sink = 0.65;
  await s.step();
  const seen = bodyColor(s, green), { x, right, bottom } = envelope(seen);
  assert.ok(bottom <= Math.round(feet.y) + 1, `the recording shows the ground clip at ${bottom}`);
  assertBody(s, 'plate', seen, 'visible above ground');
  assertPress(s, { x: (x + right) / 2, y: bottom + 2 * me.s + 5 }, false, 'below the ground clip');
});

test('a visible front companion wins, while its hole picks the one behind it', async t => {
  const back = drawing('back', art(42, 12, 'W'));
  const front = drawing('front', picture(42, 12, [[0, 0, art(5, 12)], [37, 0, art(5, 12)]]));
  const s = await stage(t, { back, front });
  const overlap = centerOfColor(s, green);
  const hole = { x: feet.x, y: overlap.y };
  const backPaint = bodyColor(s, white), frontPaint = bodyColor(s, green);
  assert.ok(backPaint.some(m => distance(m, overlap) < 0.01));
  assert.equal(s.marks().filter(m => distance(m, overlap) < 0.01).at(-1).color, green, 'the colored plate was painted on top');
  assert.ok(backPaint.some(m => distance(m, hole) < 0.01));
  assert.ok(frontPaint.every(m => distance(m, hole) > 25));
  assertEntry(s, 'back');
  assertEntry(s, 'front');
  assertPress(s, overlap, 'front', 'both bodies painted');
  assertPress(s, hole, 'back', 'through the front opening');
});

test('a grab stays with its companion while its parts disappear and reappear', async t => {
  const back = drawing('back', art(42, 12, 'W'));
  const front = drawing('front', art(10, 12), { variants: { empty: { art: art(10, 12, 'z') } } });
  const s = await stage(t, { back, front });
  const start = centerOfColor(s, green), next = { x: start.x + 55, y: start.y - 70 };
  assert.equal(s.mouse('down', start), 'front');
  s.mouse('move', next, { pressed: true });
  await s.step();
  const held = s.all.front;
  assert.ok(held.held);
  held.pose.variant = 'empty';
  await s.step();
  assert.ok(!regionFor(s, 'front'));
  const then = { x: next.x - 90, y: next.y - 40 }, old = held.x;
  s.mouse('move', then, { pressed: true });
  await s.step();
  assert.ok(held.held && !s.all.back.held && held.x < old - 50, 'same companion follows the pointer without any parts');
  held.pose.variant = null;
  await s.step();
  assert.ok(regionFor(s, 'front'));
  s.mouse('up', then);
  await s.step();
  assert.equal(held.held, false);
});

test('the second press of a double click picks the new companion under the same point', async t => {
  const back = drawing('back', art(42, 12, 'W'));
  const front = drawing('front', art(10, 12));
  const s = await stage(t, { back, front });
  const p = centerOfColor(s, green);
  assert.ok(bodyColor(s, white).some(m => distance(m, p) < 0.01));
  assert.equal(s.mouse('down', p, { detail: 1 }), 'front');
  s.mouse('up', p, { detail: 1 });
  Object.assign(s.all.front, { x: s.all.front.x + 160, anchor: null, moving: true });
  await s.step(3);
  assert.ok(bodyColor(s, green).every(m => distance(m, p) > 50));
  assert.equal(s.mouse('down', p, { detail: 2 }), 'back');
  s.mouse('up', p, { detail: 2 });
});

function changingEdge(walks = false) {
  const core = [[16, 16, art(4, 4)]];
  const tucked = picture(36, 24, core);
  return drawing('plate', picture(36, 24, [...core, [24, 15, art(3, 3, 'W')], [0, 0, art(3, 3, 'q')]]), {
    variants: { tucked: { art: tucked } }, side: { art: tucked },
    ...(walks ? { legs: { cols: [16, 19], color: green, length: 3 } } : {}),
  }, { skins: { tucked: { label: 'Tucked', body: { art: tucked } } } });
}

for (const asleep of [false, true]) {
  test(`a nearby recently visible edge is retained while ${asleep ? 'asleep' : 'awake'}`, async t => {
    const s = await stage(t, { plate: changingEdge() });
    const me = s.all.plate;
    standOnFloor(me);
    me.sleeping = asleep;
    await s.step(8);
    const near = centerOfColor(s, white), far = centerOfColor(s, '#3E8E5A40');
    const at = point(me);
    assert.ok(covering(regionFor(s, 'plate'), near) && covering(regionFor(s, 'plate'), far));
    me.pose.variant = 'tucked';
    await s.step();
    assert.equal(s.marks(white).length, 0, 'edge is no longer painted');
    assert.equal(s.marks('#3E8E5A40').length, 0, 'distant part is no longer painted');
    assert.ok(!covering(regionFor(s, 'plate'), far), 'too far from remaining paint for history');
    await s.step(asleep ? 116 : 13);
    assert.equal(s.marks(white).length, 0);
    assert.equal(point(me), at, 'feet have stayed put');
    assert.equal(Boolean(me.sleeping), asleep);
    const toPaint = Math.min(...bodyColor(s, green).map(mark => distance(mark, near)));
    assert.ok(toPaint > 4 && toPaint < 8 * me.s, `old point is ${toPaint} pixels from visible paint`);
    assertPress(s, near, 'plate', asleep ? 'about 3.9 seconds after the last paint' : 'about 0.47 seconds after the last paint');
    me.pose.variant = 'tucked';
    await s.step(300);
    assert.equal(s.marks(white).length, 0);
    assertPress(s, near, false, 'history expires');
  });
}

for (const change of ['walk', 'turn']) {
  test(`history disappears on the first frame that leaves the old spot during a ${change}`, async t => {
    const s = await stage(t, { plate: changingEdge(change === 'walk') });
    const me = s.all.plate;
    standOnFloor(me);
    await s.step(8);
    const near = bodyColor(s, white).map(middle).reduce((a, b) => a.x > b.x ? a : b);
    me.pose.variant = 'tucked';
    // The walk changes poses, so keep the edge tucked into the skin as well.
    if (change === 'walk') s.rt.setCompanion('plate', { skin: 'tucked' });
    await s.step();
    assert.ok(covering(regionFor(s, 'plate'), near), 'old spot is retained while stationary');
    let detail = '';
    if (change === 'walk') {
      const before = me.x, painted = envelope(bodyColor(s, green)).right;
      const stepTo = { ledge: FLOOR, dx: before - 150 - FLOOR.geom().x1, rest: 'stand' };
      s.rt.commands.run(me, g => travelTo(stepTo, g, 'walk'));
      const moved = () => Math.abs(me.x - before) >= 1 && Math.abs(envelope(bodyColor(s, green)).right - painted) >= 1;
      for (let i = 0; i < 10 && !moved(); i++) await s.step();
      assert.ok(moved(), `the real walk moved the painted body by at least one pixel (feet: ${before} to ${me.x}, paint: ${painted} to ${envelope(bodyColor(s, green)).right})`);
      const clear = near.x - envelope(s.marks()).right;
      assert.ok(clear > me.s + 4, `the old spot is ${clear} px beyond all current paint`);
      detail = ` after a ${Math.abs(me.x - before).toFixed(2)} px step, ${clear} px beyond paint`;
    } else {
      me.rot = -0.35;
      await s.step();
    }
    assert.ok(s.marks().every(m => distance(m, near) > 8), 'current paint is away from the previous spot');
    assertPress(s, near, false, `old spot on the first changed frame${detail} (host covers it: ${covering(regionFor(s, 'plate'), near)})`);
  });
}

test('a still pointer at any sampled resting edge switches at most once in 20 seconds', async t => {
  const plate = drawing('plate', picture(28, 16, [[10, 7, art(8, 8)], [19, 3, art(4, 4, 'W')]]), {
    bob: [1, 850],
    variants: { tucked: { art: picture(28, 16, [[10, 7, art(8, 8)]]) } },
    cycle: { variants: ['', 'tucked'], every: 550 },
  });
  const s = await stage(t, { plate });
  const me = s.all.plate, positions = new Set(), colors = new Set();
  standOnFloor(me);
  await s.step(120);
  const { x, y, right, bottom } = envelope(s.marks()), probes = [];
  for (let py = y - 25.25; py < bottom + 25; py += 3) {
    for (let px = x - 25.25; px < right + 25; px += 3) probes.push({ x: px, y: py, changes: 0 });
  }
  for (let frame = 0; frame <= 600; frame++) {
    const entry = regionFor(s, 'plate');
    for (const p of probes) {
      const over = covering(entry, p);
      if (p.over !== undefined && p.over !== over) p.changes++;
      p.over = over;
    }
    positions.add(point(me));
    colors.add(s.marks(white).length);
    await s.step();
  }
  assert.equal(positions.size, 1, 'feet stayed in one place');
  assert.ok(colors.size > 1, 'the idle changed what was painted');
  const switches = probes.filter(p => p.changes > 1);
  assert.deepEqual(switches.slice(0, 5).map(p => [point(p), p.changes]), [], `${switches.length} cursor positions flickered`);
});

test('a hanging companion, turned from its hands, takes presses on its actual drawing', async t => {
  const id = 'sloth', s = await stage(t, { [id]: own(id) }, { size: 8 });
  const me = s.all[id];
  hangUnder(me);
  me.rot = 0.51;
  await s.step();
  assert.equal(me.rotAround, 'top');
  assert.ok(s.marks().some(({ points }) => Math.abs(points[1].y - points[0].y) > 0.1));
  assertBody(s, id, s.marks(), 'hanging and swinging from the hands');
});

test('bbox and speech still follow the body drawing, including a transparent extension', async t => {
  const behind = ch => [[-14, -14, art(4, 4, ch)]];
  const plate = drawing('plate', art(10, 12), { behind: behind('W'), head: { cols: [2, 7], top: 0 } },
    { skins: { invisible: { label: 'Invisible extension', body: { behind: behind('z') } } } });
  const s = await stage(t, { plate });
  const me = s.all.plate, full = envelope(s.marks());
  const { l, t: top, r, b } = me.bbox;
  const relativeGeometry = () => {
    const body = envelope(bodyColor(s, green)), head = aboveHead(me);
    return [me.bbox.l - body.x, me.bbox.t - body.y, me.bbox.r - body.right, me.bbox.b - body.bottom,
      head.x - body.x, head.y - body.y];
  };
  const before = relativeGeometry();
  assert.ok([l - full.x, top - full.y, r - full.right, b - full.bottom].every(n => Math.abs(n) <= 1),
    'body bounds still enclose the complete drawing, allowing for pixel rounding');
  s.rt.setCompanion('plate', { skin: 'invisible' });
  await s.step();
  assert.equal(s.marks(white).length, 0, 'the extension is no longer visible');
  assert.ok(relativeGeometry().every((n, i) => Math.abs(n - before[i]) <= 1),
    'body bounds and above-head point keep the same offsets from the visible core');
  const entry = assertEntry(s, 'plate');
  assert.ok(entry.y > me.bbox.t + 20, 'click box starts well inside the old body bounds');
  assert.ok(aboveHead(me).y < envelope(bodyColor(s, green)).y);
  const bubble = bubbleOf(me, 'Hello');
  bubble.alpha = 1;
  props.add(bubble);
  try {
    await s.step();
    const speech = s.marks().filter(m => m.color !== green);
    const speechBox = envelope(speech);
    assert.ok(speech.length && speechBox.bottom < me.bbox.t, 'bubble is painted above the body');
    assert.ok(Math.abs((speechBox.x + speechBox.right) / 2 - (me.bbox.l + me.bbox.r) / 2) <= 2);
    assertPress(s, middle(speech[0]), false, 'speech bubble itself');
  } finally { props.delete(bubble); }
});

test('a fight still lands when the target is painted in transparent colors', async t => {
  const attacker = own('clawd');
  const target = drawing('plate', art(10, 12, 'z'));
  const s = await stage(t, { clawd: attacker, plate: target });
  const a = s.all.clawd, b = s.all.plate;
  standOnFloor(a, feet.x - 22 * a.s);
  standOnFloor(b);
  await s.step();
  assert.ok(b.bbox && !regionFor(s, 'plate'));
  const before = { ...b.bbox };
  let tinted = false;
  s.rt.commands.runPair(a, b, (g, other) => attackOnce(g, other, { ledges: () => [FLOOR] }));
  for (let i = 0; i < 120 && !tinted; i++) {
    await s.step();
    tinted = Boolean(b.tint);
  }
  assert.ok(tinted, `attack lands at a body with bounds ${JSON.stringify(before)}`);
});

test('every shipped companion takes clicks on its painted squares in sampled poses and sizes', async t => {
  const poseNames = ['walking right', 'mirrored left', 'turned on its side', 'upside down', 'partly sunk'];
  const poses = [
    me => { setShape(me, 'side', 'side', 1); Object.assign(me.pose, { legs: 'walk', stride: 1.7 }); },
    me => { setShape(me, 'side', 'side', -1); },
    me => { Object.assign(me, { rot: 0.48, rotAround: 'center' }); },
    me => { Object.assign(me, { rot: Math.PI, rotAround: 'feet' }); },
    me => { me.sink = 0.38; },
  ];
  const random = randomFrom(894411), aiming = { upright: [0, 0, 0], turned: [0, 0, 0] };
  for (let size = 1; size <= 8; size++) {
    await t.test(`art pixel size ${size}`, async t => {
      const sample = ids.map((id, i) => [id, i]).filter(([, i]) => i % 8 === size - 1);
      assert.ok(sample.length);
      const designs = Object.fromEntries(sample.map(([id]) => {
        const design = own(id);
        delete design.body.aura; // Separate particles are outside the body click contract.
        return [id, design];
      }));
      const s = await stage(t, designs, { size: Math.max(3, size), drawSize: size, show: [] });
      const misses = [];
      for (const [id, i] of sample) {
        particles.clear();
        await s.rt.setOnScreen(id, true);
        await s.step(2);
        const me = s.all[id];
        assert.equal(me.s, size, id);
        const pose = i % poses.length;
        for (const scene of ['rest', poseNames[pose]]) {
          if (scene !== 'rest') {
            Object.assign(me, feet, { moving: true, anchor: null });
            poses[pose](me);
            snapShape(me);
            particles.clear();
            await s.step();
          }
          const seen = s.marks(), label = `${id}, ${scene}, size ${size}`;
          const box = me.bbox;
          try { assertBody(s, id, seen, label); }
          catch (failure) { misses.push(failure.message); }
          if (!box || !seen.length) continue;
          const stats = aiming[me.rot ? 'turned' : 'upright'];
          for (let j = 0; j < 40; j++) {
            const p = middle(seen[Math.floor(random() * seen.length)]);
            const angle = random() * Math.PI * 2, radius = Math.sqrt(random()) * 8;
            p.x += radius * Math.cos(angle); p.y += radius * Math.sin(angle);
            stats[0]++;
            stats[1] += Number(p.x >= box.l - 4 && p.x <= box.r + 4 && p.y >= box.t - 4 && p.y <= box.b + 4);
            stats[2] += Number(s.hit(p) === id);
          }
        }
        s.rt.commands.remove(id);
        await s.step();
      }
      assert.ok(!misses.length, misses.join('\n'));
    });
  }
  for (const [pose, [n, oldBox, actual]] of Object.entries(aiming)) {
    if (n) t.diagnostic(`${pose}: ${actual}/${n} real presses landed within 8 px of painted centers, ${oldBox}/${n} inside bbox plus 4 px`);
  }
});

// CLICKS_DRAWINGS controls the number of reproducible drawings in this case.
test('seeded drawings leave a wide empty channel between painted groups', async t => {
  const total = Number(process.env.CLICKS_DRAWINGS ?? 12);
  assert.ok(Number.isSafeInteger(total) && total > 0, 'CLICKS_DRAWINGS must be a positive integer');
  const make = seed => {
    const random = randomFrom(seed), choose = n => Math.floor(random() * n);
    const patches = [];
    for (const y of [0, 34]) for (const x of [0, 16, 34]) {
      patches.push([x + choose(6), y + choose(6), art(1 + choose(6), 1 + choose(6), choose(2) ? 'K' : 'q')]);
    }
    return drawing('plate', picture(46, 46, patches, 'z'));
  };
  const s = await stage(t, { plate: make(0) });
  for (let seed = 0; seed < total; seed++) {
    if (seed) {
      await s.rt.replaceDesign('plate', make(seed));
      await s.step(3);
    }
    const note = `seed ${seed}`;
    const seen = s.marks();
    assertBody(s, 'plate', seen, note);
    const level = envelope(seen), mid = (level.y + level.bottom) / 2;
    for (let x = level.x; x <= level.right; x += 8) {
      const p = { x, y: mid };
      assert.ok(seen.every(m => distance(m, p) >= 20), `${note}: the channel in the fixture is unpainted`);
      assertPress(s, p, false, note);
    }
  }
});
