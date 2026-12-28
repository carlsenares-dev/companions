// What is drawn in every frame while somebody sleeps for hours goes down in few pieces: a pond, a glow, a thread. (Each was hundreds
// of single squares once.) And none of it is missing: node --test tools/few-pieces.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import './lib/pretend-stage.mjs';

const { env } = await import('../engine/core.js'), { props } = await import('../engine/stage.js');
const { pond } = await import('../engine/abilities/pond.js'), { glowProp } = await import('../engine/abilities/headglow.js'), { strand } = await import('../engine/abilities/webthread.js');

// What draw() paints: how many pieces, and every pixel of them with its last color (and how often it was painted see-through).
function painted(draw) {
  const was = env.ctx, px = new Map(); let pieces = 0;
  env.ctx = { globalAlpha: 1, fillStyle: '', fillRect(x, y, w, h) {
    pieces++;
    assert.ok([x, y, w, h].every(Number.isInteger));
    for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) {
      const k = `${i},${j}`, on = this.globalAlpha < 1 ? px.get(k) : null;
      px.set(k, { color: this.fillStyle, a: this.globalAlpha, times: on?.a < 1 ? on.times + 1 : 1 });
    }
  } };
  try { draw(); } finally { env.ctx = was; props.clear(); }
  return { pieces, px };
}
const still = { geom: () => ({ x1: 0, x2: 2000, y: 600 }) };
const drawn = (look, built, fill = 0) => painted(() => {
  const p = Object.assign(pond({ s: 4, y: 600 }, still, 500, { look }), { built, fill, nextSteam: Infinity });
  p.draw(1000); p.drawFront(1000);
});

for (const look of ['spring', 'pond']) test(`a pond (${look}): its stones look the same laid one by one and when it is done, in far fewer pieces`, () => {
  const almost = drawn(look, 0.9999), done = drawn(look, 1), water = drawn(look, 1, 1);
  let stones = 0;
  // (The reeds stand in front of some of the far ones, and the floor of the water in front of none.)
  for (const [k, { color }] of almost.px) if (done.px.get(k)?.color === color) stones++; else assert.ok(look === 'pond' && done.px.has(k), k);
  assert.ok(stones > 0.95 * almost.px.size);
  assert.ok(done.pieces < 150, `${done.pieces}`);
  assert.ok(water.pieces < 240, `${water.pieces}`);
  assert.deepEqual([...water.px.keys()].filter(k => !done.px.has(k) && look !== 'spring'), []);
});

test('a glow: round, without a gap, no square of it twice', () => {
  const { pieces, px } = painted(() => glowProp({ s: 4 }, { power: 1, r: 18, pulse: 0, at: () => ({ x: 400, y: 400 }), colors: ['#ffffff', '#ffdd77'] }).draw(0));
  assert.ok(pieces < 250, `${pieces}`);
  assert.ok([...px.values()].every(({ times }) => times === 1));
  for (const [x, y] of [[0, 0], [40, 0], [0, -40], [-28, 28]]) assert.ok(px.has(`${400 + x},${400 + y}`), `${x},${y}`);
  const at = (x, y) => px.get(`${400 + x},${400 + y}`)?.a ?? 0;
  assert.ok(at(0, 0) > at(24, 0) && at(24, 0) > at(44, 0) && at(24, 0) === at(-24, 0));
  assert.equal(px.get('400,400').color, '#ffffff'); assert.equal(px.get('440,400').color, '#ffdd77');
});

test('a thread goes from one end to the other without a gap, level, upright and sagging', () => {
  for (const [name, a, b, sag, most] of [['level', [100, 100], [500, 100], 0, 4], ['upright', [100, 100], [100, 700], 0, 4], ['sagging', [100, 100], [500, 100], 30, 240], ['slanted', [500, 100], [100, 340], 12, 800]]) {
    const { pieces, px } = painted(() => strand(4, { x: a[0], y: a[1] }, { x: b[0], y: b[1] }, sag));
    assert.ok(pieces <= most, `${name}: ${pieces}`);
    assert.ok(px.has(`${a}`) && px.has(`${b}`), name);
    // Every pixel of it hangs together with the first.
    const seen = new Set([`${a}`]), go = [a];
    while (go.length) { const [x, y] = go.pop(); for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) { const k = `${x + dx},${y + dy}`; if (px.has(k) && !seen.has(k)) { seen.add(k); go.push([x + dx, y + dy]); } } }
    assert.equal(seen.size, px.size, name);
  }
});
