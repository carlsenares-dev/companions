// An animation with things in it (engine/scenes.js) where it is easy to get wrong: right at a border of two steps, at the end of a window, with a window
// that closes while the companion is on the ground, for those who fly, while everything is paused, and with many large pictures.
//   node --test tools/scenes-corners.test.mjs
import { design, fileOf, idOf, nameOf, onWindow, OWN } from './lib/live-scenes.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { ability } from '../engine/abilities.js';
import { can } from '../engine/catalog.js';
import { sceneParts } from '../engine/scene-file.js';

const BENCH = fileOf('bench'), [SEAT] = BENCH.rows;
// The bench's file with these steps for the companion, and with these things in place of the bench.
const goes = (steps, things = [SEAT]) => sceneParts({ for: 'ares', scene: { ...BENCH, id: idOf(1), rows: [...things, { is: 'self', steps }] } }).scene;
const feet = me => me.y - me.jump;

test('it goes to the very end of its window for one, and comes down on that again', () => {
  const low = { ...SEAT, steps: [{ ms: 300, pic: 0, at: [0, -4] }] }, scene = goes([{ ms: 300 }, { ms: 900, at: [-30, 15] }, { ms: 300 }], [low]);
  return onWindow(async live => {
    const { me, runtime } = live;
    assert.ok(await live.begins(scene));
    await live.step(17);
    assert.ok(me.around && Math.abs(me.x - 400) < 0.02, `its feet are at the end: ${me.x}`);
    runtime.commands.run(me, async () => {});
    assert.ok(await live.until(() => me.anchor && me.idle, 240));
    assert.deepEqual([me.anchor.ledge.id, me.anchor.rest, me.y], ['own:top', 'stand', 400]);
  }, { x: 430, scenes: [scene], windows: [{ ...OWN, l: 400, r: 800 }] });
});

test('ended just as another step begins, it falls from where it was seen last', async () => {
  const scene = goes([{ ms: 200, at: [10, 30] }, { ms: 5000 }]), low = goes([{ ms: 200 }, { ms: 5000, at: [0, 30] }]);
  await onWindow(async live => {
    const { me, runtime } = live;
    assert.ok(await live.begins(scene));
    await live.step(7, 33);
    const { b, l } = me.bbox;
    assert.ok(live.t() < 200 && b < me.y - 80, `shown at ${live.t()} ms, its lowest at ${b}`);
    runtime.setOwn('ares', { scenes: [] });
    await live.step(1, 33);
    assert.ok(me.fall && Math.abs(me.bbox.b - b) < 5, `it falls: ${!!me.fall}, from ${b} to ${me.bbox.b}`);
    assert.ok(Math.abs(me.x - (500 + 10 * me.s)) < 1 && Math.abs(me.bbox.l - l) < 6 * me.s, `straight down: ${me.x}`);
    await live.until(() => me.anchor && me.idle, 240);
    assert.deepEqual([me.anchor.rest, me.y], ['stand', 400]);
  }, { scenes: [scene] });
  // And the other way round: it hasn't been seen up there yet, so it is still on the ground.
  await onWindow(async live => {
    const { me, runtime } = live;
    assert.ok(await live.begins(low));
    await live.step(7, 33);
    runtime.setOwn('ares', { scenes: [] });
    for (let i = 0; i < 20; i++) { await live.step(1, 33); assert.ok(!me.fall && feet(me) === 400 && me.bbox.b < 405, `${feet(me)}`); }
  }, { scenes: [low] });
});

test('one that can\'t be drawn while everything is paused: the others and the companion itself are drawn all the same', () => {
  const scene = goes([{ ms: 5000, at: [0, 15] }]);
  return onWindow(async live => {
    const { me, runtime } = live, { ctx } = live.canvas, { drawImage } = ctx;
    assert.ok(await live.begins(scene));
    await live.step(10);
    runtime.stop();
    let once = true;
    ctx.drawImage = function (canvas, ...to) { if (once && canvas.getContext('2d').colors.has('#744327')) { once = false; throw new Error('one that can\'t be drawn'); } drawImage.call(this, canvas, ...to); };
    runtime.commands.redraw();
    const painted = ctx.colors.size;
    assert.ok(!me.around && !once);
    runtime.commands.redraw();
    assert.ok(painted > 5 && painted === ctx.colors.size, `${painted} colors, and then ${ctx.colors.size}`);
  }, { scenes: [scene], designs: ['bit'], errors: 1 });
});

test('its window closes while it is on the ground: it stands on the next one, whatever it does otherwise', () => {
  const scene = goes([{ ms: 1800 }]), below = { ...OWN, id: 'below', t: 500, b: 760 };
  return onWindow(async live => {
    const { me } = live, ends = [];
    for (let i = 0; i < 12; i++) {
      live.show(OWN, below);
      await live.step(5);
      live.put('own', 500);
      await live.step(12);
      assert.ok(await live.begins(scene));
      await live.step(12);
      live.show(below);
      assert.ok(await live.until(() => me.anchor && me.idle, 200));
      ends.push(`${me.anchor.ledge.ownerId} ${me.anchor.rest}`);
    }
    assert.deepEqual(ends, Array(12).fill('below stand'));
  }, { scenes: [scene], id: 'bit' });
});

test('its window closes while it is up there: nobody goes up before it comes down, however it gets about', async () => {
  const scene = goes([{ ms: 1500, at: [0, 15] }]), wrong = [], ids = readdirSync(new URL('../companions/', import.meta.url)).filter(id => { try { return design(id); } catch { return false; } });
  for (const id of ids) await onWindow(async live => {
    const { me } = live;
    assert.ok(await live.begins(scene), id);
    await live.step(10);
    const from = feet(me);
    let highest = from;
    live.show();
    for (let i = 0; i < 470 && !(me.idle && me.anchor); i++) { await live.step(1, 33); highest = Math.min(highest, feet(me)); }
    if (highest < from - 1) wrong.push(`${id}: ${Math.round(from - highest)} pixels up`);
    if (me.anchor?.rest !== 'stand') wrong.push(`${id}: ${me.anchor?.rest}`);
  }, { scenes: [scene], id, size: 5 });
  assert.ok(ids.length > 100);
  assert.deepEqual(wrong, []);
});

test('on its way back to the first step it is measured, too: no legs hang into a place where room is given', () => {
  const scene = goes([{ ms: 300 }, { ms: 300, at: [0, 12], sit: true, glide: 'even' }], [{ ...SEAT, steps: [{ ms: 1500, pic: 0 }] }]);
  return onWindow(async live => {
    const { me, screen } = live, is = () => ability(nameOf('ares', scene)).room(me);
    assert.equal(is(), true, 'over the edge of a window they may');
    screen.surfaces[0].room = 200;
    await live.step(3);
    assert.equal(is(), false);
  }, { scenes: [scene] });
});

// Follows a scene of large pictures at the largest scale: how many squares of the screen all canvases of its things have at most, and how many were made.
async function canvases(scene, frames) {
  let most = 0;
  const all = [], made = new Set(), { createElement } = document;
  await onWindow(async live => {
    live.runtime.setOptions({ size: 8 });
    await live.step(2);
    document.createElement = () => { const canvas = createElement(); all.push(canvas); return canvas; };
    try {
      assert.ok(await live.begins(scene));
      for (let i = 0; i < frames; i++) { await live.step(); const its = all.filter(({ ctx }) => ctx.colors.has('#abc456')); its.forEach(one => made.add(one)); most = Math.max(most, its.reduce((n, { width, height }) => n + width * height, 0)); }
      assert.ok(live.me.around);
    } finally { document.createElement = createElement; }
  }, { scenes: [scene], size: 8, dpr: 2 });
  return { most, made: made.size };
}
const large = (rows, count) => {
  const pictures = Array.from({ length: count }, () => ({ art: Array(48).fill('a'.repeat(48)) })), round = pictures.length * 100;
  return goes([{ ms: 5000 }], Array.from({ length: rows }, (_, i) => ({ is: 'thing', name: 'P', colors: { a: '#abc456' }, pictures,
    steps: [...(i > 1 ? [{ gone: true, ms: round }] : []), ...pictures.map((_, pic) => ({ ms: 100, pic })), ...(i < 2 && rows > 2 ? [{ gone: true, ms: round }] : [])] })));
};

test('however many large pictures there are, only so many are kept, and those of a row that goes round in a few are drawn once', async () => {
  const many = await canvases(large(4, 24), 146), few = await canvases(large(2, 3), 146);
  assert.ok(many.made > 80 && many.most <= 16e6, `${many.made} canvases, ${Math.round(many.most / 1e5) / 10} million pixels at once`);
  assert.equal(few.made, 6);
});

test('switched off in its file it is off after a restart, too, and no setting has its name', async () => {
  const scene = { ...goes([{ ms: 900 }]), off: true }, name = nameOf('ares', scene);
  let saved = null;
  await onWindow(async live => {
    assert.equal(can(live.me, name), false);
    // (Something else is chosen, so there is something to keep.)
    live.runtime.setCompanion('ares', { does: { babies: false } });
    await live.step(2);
    saved = Object.fromEntries(live.saved);
    assert.ok(Object.keys(saved).length && !JSON.stringify(saved).includes('scene-'), 'nothing of it is kept in the settings');
  }, { scenes: [scene] });
  await onWindow(async live => {
    assert.equal(can(live.me, name), false);
    live.runtime.setOwn('ares', { scenes: [{ ...scene, off: undefined }] });
    assert.equal(can(live.me, name), true, 'and on once the file says so');
  }, { scenes: [scene], saved });
});
