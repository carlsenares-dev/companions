// The companion itself turned, larger or smaller in an animation with things in it (engine/turned-figure.js): where every square of it is seen, that it takes
// clicks there, that there is room for all of it, and that it is itself again afterwards.
//   node --test tools/scenes-figure.test.mjs
import { design as read, onWindow } from './lib/live-scenes.mjs';      // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawnView } from './lib/drawn-scenes.mjs';
import { art, plain } from './lib/hostile-designs.mjs';
import { PaintedCanvas, startLive } from './live-runtime.mjs';
import { cleanDesign } from '../engine/design-check.js';
import { sceneParts } from '../engine/scene-file.js';
import { FLIP, idOf } from './lib/plain-scenes.mjs';
import { clickBoxes, insideBoxes, takesClick } from '../engine/clickable.js';
import { randomFrom } from '../preview/gallery/random.js';
import { middleRow } from '../engine/companion.js';
import { env } from '../engine/core.js';
import { boxIn } from '../engine/plays.js';
import { heightUnder } from '../engine/play-pictures.js';
import { atScale, placeAt, pointAt, roundOf } from '../engine/scene-times.js';

const sceneOf = (steps, more = {}) => ({ id: idOf(1), name: 'Turns', as: 'idle', times: 1, rows: [{ is: 'self', ...more, steps }] });
const selfIn = ({ rows }) => rows[0], entryIn = (me, { id }) => me.design.plays.find(play => play.id === `scene-${id}`);

test('enlarging a two-piece tail through 48 widths leaves no enlarged limb pictures in the cache', async t => {
  const id = idOf(901), tail = { at: [4, 4], art: art(16, 32), angle: 125, tip: { art: art(15, 32), angle: 20 } };
  const { design } = cleanDesign(plain({ more: { side: { art: art(10, 10), eyes: [], tail } } }));
  assert.ok(design.body.side.tail.tip);
  const scene = sceneOf(Array.from({ length: 48 }, (_, i) => ({ ms: 150, side: true, size: [(33 + i) / 20, 0.25], at: [0, 12] })));
  assert.ok(sceneParts({ for: id, scene }));
  const live = await startLive({ designs: { [id]: { ...design, id } }, options: { companions: [id], size: 8, alive: false, gatherings: 'never' }, dpr: 2 });
  const { createElement } = document, seen = [];
  try {
    live.runtime.setOwn(id, { scenes: [scene] });
    live.runtime.setCompanion(id, { size: 2 });
    await live.step(60);
    const me = live.all[id];
    document.createElement = () => { const canvas = new PaintedCanvas(); seen.push(canvas); return canvas; };
    live.runtime.showMe.play(id, `${id}.scene-${scene.id}`);
    assert.ok(await live.until(() => me.around, 300));
    assert.equal(me.s, 10);
    await live.step(230);
    assert.ok(!me.around && !live.errors.length);
    const enlarged = seen.filter(({ width, height }) => height > 32 * 10 * 2 && [15, 16].some(w => width / w === height / 32));
    const pixels = enlarged.reduce((sum, c) => sum + c.width * c.height, 0);
    t.diagnostic(`${enlarged.length} enlarged pictures, ${pixels} pixels`);
    assert.equal(pixels, 0);
  } finally { document.createElement = createElement; await live.stop(); }
});

// Sample the paint itself, including the placement of the spare canvas. Clicks also reach a little beyond the painted area.
for (const [name, pose] of Object.entries({ standing: {}, wide: { size: [2, 1] }, turned: { turn: 2.4, size: [2, 1] } })) {
  test(`${name}: 200 points on the paint take clicks, points clear of it do not`, () => {
    const scene = sceneOf([{ ms: 1000, ...pose }]);
    return onWindow(async live => {
      const { me, canvas: { ctx } } = live, random = randomFrom(23);
      assert.ok(await live.begins(scene));
      await live.step(3);
      const proto = Object.getPrototypeOf(ctx), { fillRect } = proto, { drawImage, fillRect: onScreen } = ctx;
      const through = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];
      const marks = [], placed = new Map([[ctx, (x, y) => [x, y]]]);
      // The window records its own rectangles. Spare canvases use the prototype.
      ctx.fillRect = proto.fillRect = function (x, y, w, h) {
        marks.push({ on: this, at: this.at, x, y, w, h });
        (this === ctx ? onScreen : fillRect).call(this, x, y, w, h);
      };
      ctx.drawImage = (canvas, l, t, w, h) => {
        const { at } = ctx;
        placed.set(canvas.getContext('2d'), (x, y) => through(at, l + x * w / canvas.width, t + y * h / canvas.height));
        drawImage.call(ctx, canvas, l, t, w, h);
      };
      try { me.around.draw(live.t()); } finally { proto.fillRect = fillRect; ctx.fillRect = onScreen; ctx.drawImage = drawImage; }
      const paint = marks.filter(({ on }) => placed.has(on)), boxes = clickBoxes(me.hit);
      assert.ok(paint.length > 5);
      for (let i = 0; i < 200; i++) {
        const { on, at, x, y, w, h } = paint[Math.floor(random() * paint.length)];
        const [a, b] = placed.get(on)(...through(at, x + random() * w, y + random() * h));
        assert.ok(takesClick(me.hit, a, b) && insideBoxes(boxes, { x: a, y: b }), `${a}, ${b}`);
        assert.ok(!takesClick(me.hit, i % 2 ? me.bbox.l - 10 * me.s : me.bbox.r + 10 * me.s, b));
      }
    }, { id: 'bit', scenes: [scene], size: 5 });
  });
}

test('a failure inside a turned picture restores the canvas, scale, pose and design', () => {
  const scene = sceneOf([{ ms: 1000, side: true, left: true, pic: 0, turn: 1, size: 2 }], { side: drawnView(read('ares'), 'side') });
  return onWindow(async live => {
    const { me } = live;
    assert.ok(await live.begins(scene));
    await live.step(3);
    const { ctx } = env, { design, look, shape, s, view, face, veil, hit, bbox } = me, pose = { ...me.pose };
    me.veil = () => { assert.notEqual(env.ctx, ctx); assert.notEqual(me.design, design); throw new Error('interrupted paint'); };
    try { assert.throws(() => me.around.draw(live.t()), /interrupted paint/); } finally { me.veil = veil; }
    assert.ok(env.ctx === ctx && me.design === design && me.look === look && me.shape === shape);
    assert.ok(me.hit === hit && me.bbox === bbox);
    assert.deepEqual([me.s, me.view, me.face, me.pose], [s, view, face, pose]);
  }, { scenes: [scene] });
});

// What is painted of it in the last frame, as rectangles turned as they are: its spare canvas is put down as one picture, and where that is says where each square is.
async function follow(live, scene, { dpr = 1, ms = 29, each }) {
  const { me } = live;
  assert.ok(await live.begins(scene, 1500), 'it begins');
  const x = me.x, ground = me.y;
  for (let frames = 0; me.around && frames < 3000; frames++) {
    await live.step(1, ms);
    const t = live.t();
    if (me.around && t < roundOf(scene)) { const { rows: [row] } = atScale(scene, me.s, dpr), place = placeAt(row, t); each({ t, step: row.steps[place.step], place, x, ground }); }
  }
  assert.equal(me.around, null);
}

test('it takes clicks where each of its squares is seen, turned and in any size, and nothing of it is outside the room asked for', async () => {
  for (const id of ['ares', 'gingerbread', 'clawd', 'ghost']) for (const [size, dpr] of [[3, 1], [2.5, 2]]) await onWindow(async live => {
    const { me } = live, box = boxIn(me, entryIn(me, FLIP)), { s, design, look } = me;
    let turned = 0;
    await follow(live, FLIP, { dpr, each({ t, step, place, x, ground }) {
      const middle = -middleRow(me.rig), says = `${id}, ${size} on ${dpr}, ${t} ms`;
      if (place.turn) turned++;
      // (Its squares as they were painted, looking the way they do: only the turn and the size are still to come.)
      for (const [c, r] of me.rig.px) {
        const [right, up] = pointAt(c + 0.5, -r - 0.5, { ...place, w: 0, h: 2 * middle, by: step.by, self: true }), [a, b] = [x + right * s, ground - up * s];
        assert.ok(takesClick(me.hit, a, b), `${says}: square ${c}, ${r}`);
        assert.ok(right <= box.right && -right <= box.left && up <= box.up && -up <= box.legs, `${says}: ${right}, ${up} in ${JSON.stringify(box)}`);
        assert.ok(a >= me.bbox.l - 1 && a <= me.bbox.r + 1 && b >= me.bbox.t - 1 && b <= me.bbox.b + 1, says);
      }
      assert.deepEqual([me.s, me.rot, me.design === design, me.look === look, me.pose.variant, me.view], [s, 0, true, true, null, 'front']);
      assert.equal(env.ctx, live.canvas.ctx, says);
    } });
    assert.ok(turned > 10);
  }, { id, size, dpr, scenes: [FLIP], x: 503 });
});

test('what is painted lies where its squares belong: on its own canvas first, and with that on the screen', async () => {
  for (const [size, dpr] of [[1, 1], [3, 1], [2.5, 2], [8, 2]]) await onWindow(async live => {
    const { me } = live, { ctx } = live.canvas, every = Object.getPrototypeOf(ctx), { fillRect } = every, { drawImage } = ctx, painted = new Map(), { s } = me;
    const through = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];
    let seen = [], checked = 0;
    // (The middle of every rectangle, where it is on the canvas it is painted on.)
    every.fillRect = function (x, y, w, h) { if (this !== ctx) painted.set(this, [...painted.get(this) ?? [], through(this.at, x + w / 2, y + h / 2)]); return fillRect.call(this, x, y, w, h); };
    ctx.drawImage = (canvas, ...to) => {
      const [l, t, w, h] = to, its = painted.get(canvas.getContext('2d')) ?? [];
      seen.push(...its.map(([x, y]) => through(ctx.at, l + x / canvas.width * w, t + y / canvas.height * h).map(v => v / dpr)));
      painted.delete(canvas.getContext('2d'));
      drawImage.call(ctx, canvas, ...to);
    };
    try {
      await follow(live, FLIP, { dpr, each({ t, step, place, x, ground }) {
        const now = seen;
        seen = [];
        if (!place.turn && place.size.every(n => n === 1)) return;
        const middle = -middleRow(me.rig), { layers } = me.rig, squares = layers.flatMap(({ px }) => px ?? []);
        assert.ok(now.length > 5, `${t} ms: painted`);
        // Each middle, taken back to where it is in the drawing, lies in the middle of a stretch of squares there: at a half or a whole number across, a half one up.
        const cos = Math.cos(place.turn), sin = Math.sin(place.turn), pivot = step.by === 'feet' ? 0 : middle * place.size[1], there = new Set(squares.map(([c, r]) => `${c} ${r}`)), off = 1.1 / s / Math.min(...place.size);
        for (const [a, b] of now) {
          const dx = (a - x) / s - place.at[0], dy = (ground - b) / s - place.at[1] - pivot, c = (dx * cos - dy * sin) / place.size[0], up = (dx * sin + dy * cos + pivot) / place.size[1], r = -up - 0.5;
          assert.ok(Math.abs(2 * c - Math.round(2 * c)) / 2 <= off && Math.abs(r - Math.round(r)) <= off, `${size} on ${dpr}, ${t} ms: ${c}, ${r}`);
          assert.ok([-0.5, 0, 0.5, 1, -1].some(more => there.has(`${Math.floor(c + more * 0.9)} ${Math.round(r)}`)), `${size} on ${dpr}, ${t} ms: nothing of it is at ${c}, ${r}`);
          checked++;
        }
      } });
    } finally { every.fillRect = fillRect; ctx.drawImage = drawImage; }
    assert.ok(checked > 200, `${checked}`);
  }, { id: 'bit', size, dpr, scenes: [FLIP], x: 503 });
});

test('a picture somebody drew of it turns about its own middle', () => {
  const design = read('gingerbread'), view = drawnView(design, 'front'), scene = sceneOf([{ ms: 200 }, { ms: 400, pic: 2, glide: 'even' }, { ms: 200, pic: 2, turn: 3, at: [2, 6] }, { ms: 200 }], { front: view }), { art } = view.pictures[2];
  return onWindow(async live => {
    const { me } = live, { s } = me;
    await follow(live, scene, { each({ t, step, place, x, ground }) {
      if (step.pic === undefined) return;
      const w = art[0].length, h = art.length, under = heightUnder(design, 'front');
      art.forEach((row, r) => [...row].forEach((ch, c) => {
        if (ch === '.') return;
        const [right, up] = pointAt(c + 0.5, h - r - 0.5, { ...place, w, h, under, self: true });
        assert.ok(takesClick(me.hit, x + right * s, ground - up * s), `${t} ms, ${c}, ${r}`);
      }));
    } });
  }, { id: 'gingerbread', scenes: [scene] });
});

test('a press between removal and the next frame still reaches the visible upside-down head', () => {
  const scene = sceneOf([{ ms: 2000, turn: Math.PI, by: 'feet', size: 2, at: [0, 40] }]);
  return onWindow(async live => {
    const { me, runtime } = live;
    assert.ok(await live.begins(scene));
    await live.step(5);
    const x = me.x, y = me.y - me.jump + 60;
    assert.ok(takesClick(me.hit, x, y));
    runtime.setOwn('ares', { scenes: [] });
    assert.ok(!me.around);
    const at = { x, y, button: 0, pointerId: 3 }, pressed = live.input({ type: 'down', ...at });
    if (pressed) live.input({ type: 'cancel', ...at });
    assert.equal(pressed, 'ares');
    await live.step(1);
    assert.equal(me.hit.rot, 0);
  }, { scenes: [scene] });
});

test('ended while it is upside down it is upright at once, and takes clicks as it did before', () => onWindow(async live => {
  const { me } = live;
  await live.begins(FLIP);
  while (live.t() < 650) await live.step(1, 16);
  assert.ok(Math.cos(me.hit.rot) < 0);
  live.runtime.commands.run(me, async () => {});
  await live.step(1, 16);
  assert.deepEqual([me.around, me.rot, me.hit.rot], [null, 0, 0]);
  await live.until(() => me.idle && me.anchor, 200);
  await live.step(20, 16);
  for (const [c, r] of me.rig.px) assert.ok(takesClick(me.hit, me.x + (c + 0.5) * me.s, me.y + (r + 0.5) * me.s));
}, { scenes: [FLIP] }));
