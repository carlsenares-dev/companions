// Whoever is in the snow on a window shows nothing of itself below the edge it is on (engine/weather/heaps.js, seenDownTo): no tips of its feet on the title bar, however it stands there.
//   node --test tools/weather-feet.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { BoundsCanvas, BoundsContext } from './lib/bounds-canvas.mjs';

// Every canvas keeps how far what is painted on it reaches. (The snow's own pictures don't matter here.)
class Paper extends BoundsCanvas {
  constructor() { super(); this.ctx = new class extends BoundsContext { drawImage(...its) { if (its.length < 9) super.drawImage(...its); } }(this); this.width = this.height = 300; }
  addEventListener() {}
}
globalThis.document = { createElement: () => new Paper() };
const { open, close, bring, cast, drawCompanion, env, ids, S } = await import('./lib/snow-stage.mjs');
after(close);
const EDGE = 300, HANGS = ['arm', 'item', 'tail'];

// How far down one is drawn that is like that on the edge of the window.
function lowest(page, me, { rest = 'stand', legs = null, stride = 0, rot = 0, bob = 0, jump = 0 }) {
  const paper = new Paper(), kept = env.ctx;
  page.stand(me, 'a:top', 800, rest === 'hang' ? 'stand' : rest);
  Object.assign(me, { rot, bob: bob * me.s, jump: jump * me.s, anchor: { ...me.anchor, rest } }); Object.assign(me.pose, { sit: rest === 'sit', stride, ...(legs && { legs }) });
  env.ctx = paper.ctx;
  try { drawCompanion(me, page.now); } finally { env.ctx = kept; }
  return paper.ctx.bounds[3];
}

test('nobody in the snow shows anything below the edge it is on, however it stands, sits, rocks or bobs there', async () => {
  const some = [...new Set(['clawd', 'tux', 'fox', 'zeus', 'frog', 'cat', 'bit', 'octopus', 'santa', ...ids.filter((_, i) => i % 9 === 4)])];
  await bring(...some);
  const page = await open({ a: [100, EDGE, 1500, 700] }, { deep: 6 });
  await page.lie();
  let looked = 0;
  for (const id of some) {
    const me = page.add(id, 'a:top', 800);
    for (const how of [{}, { rest: 'sit' }, { rot: 0.2 }, { rot: -0.24 }, { bob: 1 }, { legs: 'walk', stride: 0.9 }, { legs: 'walk', stride: 2.4 }, { jump: -1.2 }]) {
      const low = lowest(page, me, how);
      // (An arm or a tail may hang down there.)
      if (me.rig.layers?.some(({ limb, of = limb }) => HANGS.includes(of?.kind)) && low > EDGE) continue;
      looked++; assert.ok(low <= EDGE && low > EDGE - 10 * S, `${id} ${JSON.stringify(how)}: ${low - EDGE} pixels below it`);
    }
    cast.splice(cast.indexOf(me), 1);
  }
  assert.ok(looked > 6 * some.length, `${looked} looks at ${some.length}`);
  assert.deepEqual(page.errors, []);
});

test('one that hangs from an edge on purpose, sits on hardly any snow or on none, shows its legs', async () => {
  await bring('tux');
  for (const [deep, how, shows] of [[6, { rest: 'sit' }, false], [1, { rest: 'sit' }, true], [0, { rest: 'sit' }, true], [6, { jump: -5 }, true], [6, { rest: 'hang', jump: -5 }, true]]) {
    const page = await open({ a: [100, EDGE, 1500, 700] }, { deep: deep || 6 });
    if (deep) await page.lie();
    assert.equal(lowest(page, page.add('tux', 'a:top', 800), how) > EDGE, shows, `${deep} units, ${JSON.stringify(how)}`);
  }
});
