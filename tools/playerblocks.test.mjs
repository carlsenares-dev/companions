// The player skins' blocks (engine/abilities/playerblocks.js): node --test tools/playerblocks.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };   // (the engine makes its canvases as it loads)
const { env } = await import('../engine/core.js'), { clockNow } = await import('../engine/clock.js');
const { BLOCKS, stackOf, blockWork, drawBlock } = await import('../engine/abilities/playerblocks.js'), { cushion, tumble } = await import('../engine/abilities/playerbox.js');
const { props } = await import('../engine/stage.js'), { PLANS } = await import('../engine/plans.js');

// What a stack draws, as [upper, lower] edges in its builder's pixels above the ground.
function drawnStack(rise) {
  const boxes = [];
  let y = 0, rows = [];
  env.ctx = {
    save() { rows = []; }, restore() { boxes.push([Math.max(...rows.map(r => r[0])), Math.min(...rows.map(r => r[1]))]); },
    translate(_, dy) { y = -dy; }, fillRect(_, top, w, h) { rows.push([y - top, y - top - h]); },
  };
  const work = blockWork({ s: 1, block: 'linen' }, () => ({ x: 0, y: 0 }));
  for (const { top, low } of stackOf(rise)) work.put(0, top, { low });
  work.draw(clockNow() + 1000);
  return boxes;
}

test('a stack is exactly as high as it should be, without a gap between its blocks', () => {
  for (let rise = 13; rise <= 120; rise++) {
    const boxes = drawnStack(rise);
    assert.equal(boxes.at(-1)[0], rise, `${rise} high: the top`);
    boxes.forEach(([, lower], k) => assert.equal(lower, k ? boxes[k - 1][0] : 0, `${rise} high: under block ${k}`));
  }
});

test('a block in its own colors can be drawn whatever height is left for it', () => {
  const paint = () => {};
  env.ctx = { save: paint, restore: paint, translate: paint, rotate: paint, fillRect: paint };
  const rows = ['ABBA', 'ABBA', 'AAAA', 'ABBA', 'AAAA'], look = { color: () => '#2F7D3A' };
  const design = { body: { kind: 'art', main: 'A', art: ['BBBB', ...rows], arms: { row: 1 }, palette: { A: '#2F7D3A', B: '#F2E6C8' } } };
  for (let rise = 13; rise <= 60; rise += 0.25) {             // (a window's edge is anywhere between two of its pixels)
    const work = blockWork({ s: 4, design, look }, () => ({ x: 0, y: 0 }));
    for (const { top, low } of stackOf(rise)) work.put(0, top, { low });
    assert.doesNotThrow(() => work.draw(clockNow() + 1000), `${rise} high`);
  }
});

// The colors something is drawn in.
function colorsOf(draw) {
  const paint = () => {}, colors = new Set();
  env.ctx = { save: paint, restore: paint, translate: paint, rotate: paint, fillRect() { colors.add(this.fillStyle); } };
  draw();
  return colors;
}
const LINEN = '#EFE9DD', SLEEPY = '#FFDC7E';

test('every block the plan lists has a drawing of its own', () => {
  assert.deepEqual(BLOCKS.map(b => b.id), Object.keys(PLANS.player.adds.blocks));
  const look = { color: () => '#2F7D3A' }, design = { body: { kind: 'art', main: 'A', palette: { A: '#2F7D3A' } } };
  const drawn = BLOCKS.map(({ id }) => [...colorsOf(() => drawBlock({ s: 1, design, look, block: id }, 0, 0))].join());
  assert.equal(new Set(drawn).size, BLOCKS.length);
});

test('another kind counts for the next block: what is there stays as it was made', () => {
  const look = { color: () => '#2F7D3A' }, design = { body: { kind: 'art', main: 'A', palette: { A: '#2F7D3A' } } };
  const me = { s: 1, x: 0, y: 0, design, look, block: 'linen' }, at = () => ({ x: 0, y: 0 }), work = blockWork(me, at), later = clockNow() + 1000;
  const first = work.put(0, 40);
  me.block = 'sleepy';
  assert.ok(!colorsOf(() => work.draw(later)).has(SLEEPY), 'the one that stands there');
  work.loosen(first);
  assert.ok(!colorsOf(() => work.draw(later)).has(SLEEPY), 'and as it falls');
  work.put(20, 7);
  const both = colorsOf(() => work.draw(later));
  assert.ok(both.has(LINEN) && both.has(SLEEPY), 'the next one');
  // A cushion with a place of its own (its box, its bed), and as it comes loose.
  props.clear();
  me.block = 'linen';
  const one = Object.assign(cushion(me, 0, 0, 40), { t: 1 });
  me.block = 'sleepy';
  tumble(me, at, [one]);
  const loose = colorsOf(() => { for (const p of props) p.draw?.(later); });
  assert.ok(loose.has(LINEN) && !loose.has(SLEEPY), 'a cushion');
  props.clear();
});
