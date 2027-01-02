// What a way down draws turned in one piece (drawTurned in engine/abilities/weapons.js) is made once: the same picture again sets no
// canvas to a size and builds no list of squares anew.   node --test tools/turned-once.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Counts every size a canvas is given, and keeps what is drawn from one canvas onto another.
let sizes = 0;
const images = [];
const { live } = await import('./lib/live.mjs');
const Canvas = document.createElement('canvas').constructor, Context = document.createElement('canvas').getContext('2d').constructor;
function counted(canvas) {
  for (const side of ['width', 'height']) { let n = canvas[side]; Object.defineProperty(canvas, side, { get: () => n, set: v => { n = v; sizes++; } }); }
  return canvas;
}
const drawImage = Context.prototype.drawImage;
Context.prototype.drawImage = function (image, ...to) { if (image instanceof Canvas) { counting(image); images.push([image.width, image.height, ...to]); } drawImage.call(this, image, ...to); };
const known = new WeakSet();
function counting(canvas) { if (!known.has(canvas)) { known.add(canvas); counted(canvas); } }

const { props } = await import('../engine/stage.js');
const { travelTo } = await import('../engine/travel.js');
const { FLOOR } = await import('../engine/world.js');

for (const [id, way, kind] of [['goldfish', 'bellbowl', 'airPocket'], ['ratatoskr', 'brushglide', 'brush'], ['dog', 'earflap', 'ears'], ['heinzel', 'dustride', 'duster'], ['raccoon', 'lidfloat', 'lid']]) {
  test(`${id} (${way}): the same picture again makes nothing anew`, async () => {
    const w = await live([id], { width: 1200, height: 900, size: 4, surfaces: [{ id: 'top', kind: 'edge', ownerId: 'top', x1: 300, x2: 700, y: 300 }] });
    try {
      const me = w.me(id);
      await w.until(() => me.anchor && !me.moving); await w.play(100); w.place(id, 'top', 600);
      w.runtime.commands.run(me, g => travelTo({ ledge: FLOOR, dx: 800, rest: 'stand' }, g, way));
      await w.until(() => me.y > 560);
      const prop = [...props].find(p => p.owner === me && p.kind === kind), draw = () => { prop.draw?.(w.now); prop.drawFront?.(w.now); };
      assert.ok(prop, 'it has its ' + kind);
      images.length = 0; draw();
      assert.ok(images.length, 'drawn in one piece');
      const first = images.splice(0), built = {}, real = {};
      for (const name of ['push', 'map', 'filter']) { real[name] = Array.prototype[name]; built[name] = 0; }
      const before = sizes;
      // (images.push counts too: the stand-in's own, once for each picture.)
      for (const name in real) Array.prototype[name] = function (...args) { if (this !== images) built[name]++; return real[name].apply(this, args); };
      try { for (let k = 0; k < 60; k++) draw(); } finally { Object.assign(Array.prototype, real); }
      assert.equal(sizes - before, 0, 'sizes given to a canvas');
      assert.deepEqual(built, { push: 0, map: 0, filter: 0 }, 'lists built');
      assert.deepEqual(images, Array.from({ length: 60 }, () => first).flat(), 'the same picture each time');
      assert.deepEqual(w.errors, []);
    } finally { await w.close(); }
  });
}
