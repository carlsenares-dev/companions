// The order things are drawn in while it snows: the real runtime with the real weather, on a canvas that keeps in which order what comes.
//   node --test tools/weather-order.test.mjs
import test, { afterEach, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design, PaintedCanvas } from './live-runtime.mjs';

const { props } = await import('../engine/stage.js');
const fx = await import('../engine/particles.js');
const { makeCompanion } = await import('../engine/companion.js');
const { discoverLedges } = await import('../engine/world.js');
const { SNOW_WEATHER: { colors } } = await import('../engine/weather/snow.js');

// Whose color it is. (A heap comes as a picture, the only one that is made pixel by pixel, and the row in front of their feet is cut out of the same; a chunk and the snow on somebody are the only things with a shaded pixel of their own; what is drawn from flakes.js
// is a flake.)
const THINGS = { '#010101': 'sky window', '#020202': 'chair', '#030303': 'bubble', '#040404': 'effect', [design('bit').body.palette.B]: 'companion',
  [design('duck').body.palette.Y]: 'baby', [colors.shade]: 'clumps' };
const context = Object.getPrototypeOf(new PaintedCanvas().getContext('2d'));
const START = Date.UTC(2026, 11, 22, 12);
let wall = START, live = null, order = [], snow = new Set();
beforeEach(() => {
  wall = START; order = []; snow = new Set();
  mock.method(Date, 'now', () => wall);
  const { fillRect, drawImage } = context, from = file => new Error().stack.includes(file), on = ctx => live && ctx === live.canvas.ctx;
  const seen = what => { if (what && order.at(-1) !== what) order.push(what); };
  mock.method(context, 'fillRect', function (...box) { if (on(this)) seen(this.fillStyle === colors.under && from('/flakes.js') ? 'flakes' : this.fillStyle === colors.shade && from('/caps.js') ? 'cap' : THINGS[this.fillStyle]); fillRect.apply(this, box); });
  mock.method(context, 'putImageData', function () { snow.add(this); });
  mock.method(context, 'drawImage', function (canvas, ...box) {
    if (on(this) && snow.has(canvas.getContext('2d'))) seen(from('drawFeetRow') ? 'feet' : 'heaps');
    else if (on(this)) for (const color of canvas.getContext('2d').colors) seen(THINGS[color]);
    drawImage.call(this, canvas, ...box);
  });
});
afterEach(async () => { await live?.stop(); live = null; props.clear(); mock.restoreAll(); });

// A window that is moved, and beside it one that stays, with him on its top.
const windowsAt = x => {
  const all = [['w', x, x + 500, 400], ['still', 750, 1150, 300]];
  return { surfaces: all.map(([id, x1, x2, y]) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1, x2, y })), occluders: all.map(([id, l, r, t], i) => ({ id, z: i + 1, l, t, r, b: 700 })) };
};

// What is drawn in one frame of a shower in which the window was just moved, with these things on the screen.
async function frame({ sky = false, chair = false, baby = false, bubble = true } = {}) {
  live = await startLive({ designs: { bit: design('bit') }, ...windowsAt(100), weather: () => import('../engine/weather/index.js'),
    options: { companions: ['bit'], alive: false, gatherings: 'never', initialSpots: { bit: { surfaceId: 'still:top' } } } });
  live.runtime.setOptions({ weather: { kind: 'snow' } });
  for (let s = 0; s < 60; s++) { wall += 1000; await live.step(); }
  const me = live.all.bit, box = (color, more = {}) => ({ owner: me, draw() { live.canvas.ctx.fillStyle = color; live.canvas.ctx.fillRect(0, 0, 4, 4); }, ...more });
  if (chair) props.add(box('#020202'));                    // (there before the sky window, which hangs behind it all the same)
  if (sky) props.add(box('#010101', { layer: -1 }));
  if (bubble) props.add({ owner: me, drawFront: box('#030303').draw });
  if (baby) {
    const ledge = discoverLedges().find(one => one.id === 'w:top'), c = makeCompanion(design('duck'), 2);
    Object.assign(c, { x: 400, y: 400 });
    me.babies.push({ c, ledge, dx: 300, leaveAt: Infinity });
  }
  fx.emit({ kind: 'square', x: 50, y: 50, life: 1e9, color: '#040404' });
  Object.assign(live.screen, windowsAt(130));
  await live.step(6);
  order = [];
  await live.step();
  assert.deepEqual(live.errors, []);
  return order;
}

const ALWAYS = ['heaps', 'flakes', 'companion', 'cap', 'feet', 'bubble', 'effect', 'clumps'];
test('snow lies and falls behind the companions, lies on them and with a row in front of their feet, and what falls off a window is in front of everything', async () => assert.deepEqual(await frame(), ALWAYS));
test('a sky window hangs behind the snow', async () => assert.deepEqual(await frame({ sky: true }), ['sky window', ...ALWAYS]));
test('a chair stands in front of both', async () => assert.deepEqual(await frame({ chair: true }), ['heaps', 'flakes', 'chair', ...ALWAYS.slice(2)]));
test('a little one, too', async () => assert.deepEqual(await frame({ baby: true }), ['heaps', 'flakes', 'baby', ...ALWAYS.slice(2)]));
test('all of them together', async () => assert.deepEqual(await frame({ sky: true, chair: true, baby: true }), ['sky window', 'heaps', 'flakes', 'chair', 'baby', ...ALWAYS.slice(2)]));
