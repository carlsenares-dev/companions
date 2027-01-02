// Which places are in reach by small hops (engine/world.js): one search from where somebody stands finds the same as asking for a
// way to each place, in the time one of those takes. A desktop full of icons has hundreds of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverLedges, initWorld, inHops, planRoute } from '../engine/world.js';
import { env } from '../engine/core.js';

let seed = 7;
const roll = (lo, hi) => { seed = (seed * 48271) % 2147483647; return lo + (hi - lo) * seed / 2147483647; };
Object.assign(env, { W: 1600, H: 1000, S: 3 });

// Windows in front of each other, short edges and lines of text in them, and a bar.
function screen(edges) {
  const windows = Array.from({ length: 4 }, (_, k) => { const l = roll(0, 900), t = roll(40, 500); return { id: `w${k}`, z: 4 - k, l, t, r: l + roll(300, 700), b: t + roll(200, 480) }; });
  const surfaces = windows.map(w => ({ id: `${w.id}:top`, ownerId: w.id, kind: 'edge', x1: w.l, x2: w.r, y: w.t }));
  for (let i = 0; i < edges; i++) {
    const w = windows[i % 4], x1 = roll(w.l, w.r - 60), text = i % 5 === 0;
    surfaces.push({ id: `e${i}`, ownerId: w.id, kind: text ? 'text' : 'edge', x1, x2: x1 + roll(40, 200), y: roll(w.t + 20, w.b) });
  }
  surfaces.push({ id: 'bar:inR', ownerId: 'w0', kind: 'pill', x1: 700, x2: 800, y: 600 });
  initWorld({ snapshot: () => ({ surfaces, occluders: windows, floor: { x1: 0, x2: 1600, y: 990 } }) });
}

test('one search finds what a way to each place finds', () => {
  let found = 0, not = 0;
  for (let round = 0; round < 40; round++) {
    screen(40);
    const ledges = discoverLedges(), from = ledges[round % ledges.length];
    for (const hops of [1, 3]) {
      const there = inHops(from, ledges, env.S, hops);
      for (const to of ledges) {
        const way = planRoute(from, to, env.S, hops);
        assert.equal(there.has(to.id), way !== null, `${from.id} to ${to.id} in ${hops}`);
        if (way) { found++; assert.ok(way.length <= hops); } else not++;
      }
    }
  }
  assert.ok(found > 200 && not > 200, `${found} and ${not}: both happen`);
});

test('the world is asked once, however many places there are', () => {
  screen(300);
  const ledges = discoverLedges(), snapshot = { surfaces: ledges.filter(l => l.id !== 'floor'), occluders: [] };
  let asked = 0;
  initWorld({ snapshot() { asked++; return snapshot; } });
  asked = 0;
  inHops(discoverLedges()[0], discoverLedges(), env.S, 3);
  assert.equal(asked, 3);                                    // (twice by this line itself)
});
