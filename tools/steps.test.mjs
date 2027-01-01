// The way to a place far away in steps (engine/steps.js): plain numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inSteps } from '../engine/steps.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const FLOOR = { id: 'floor', x1: 0, x2: 1600, y: 880 }, MARGIN = 40;
const gaps = (surfaces, from, legs) => {
  const at = { ...from }, all = [];
  for (const leg of legs) {
    const a = surfaces.find(q => q.id === at.id), b = surfaces.find(q => q.id === leg.id);
    if (leg.by === 'walk') assert.equal(leg.id, at.id, 'a walk stays on its surface');
    else all.push(Math.hypot(leg.x - at.x, b.y - a.y));
    assert.ok(leg.x >= b.x1 && leg.x <= b.x2, 'on the surface');
    Object.assign(at, { id: leg.id, x: leg.x });
  }
  return { at, all };
};

test('over the windows that lie between, each trip a short one', () => {
  const surfaces = [FLOOR, { id: 'low', x1: 260, x2: 690, y: 700 }, { id: 'middle', x1: 560, x2: 1060, y: 520 }, { id: 'high', x1: 980, x2: 1520, y: 350 }];
  const legs = inSteps(surfaces, { id: 'floor', x: 60 }, { id: 'high', x: 1300 }, MARGIN);
  assert.deepEqual(legs.filter(l => l.by === 'trip').map(l => l.id), ['low', 'middle', 'high']);
  const { at, all } = gaps(surfaces, { id: 'floor', x: 60 }, legs);
  assert.deepEqual(at, { id: 'high', x: 1300 });
  assert.ok(all.every(far => far <= 200), all.join(' '));
  assert.ok(legs.every(l => !l.long));
});

test('the long way around over short trips rather than one long one', () => {
  // (Only the far end of the middle one is near the high one, so it has to go along it: where it lands says what comes next.)
  const surfaces = [FLOOR, { id: 'middle', x1: 100, x2: 1500, y: 720 }, { id: 'high', x1: 1400, x2: 1560, y: 560 }];
  const legs = inSteps(surfaces, { id: 'floor', x: 1300 }, { id: 'high', x: 1480 }, MARGIN);
  assert.ok(gaps(surfaces, { id: 'floor', x: 1300 }, legs).all.every(far => far <= 200), JSON.stringify(legs));
});

test('one long trip where nothing lies between, beside the window; no way without the surface', () => {
  const surfaces = [FLOOR, { id: 'high', x1: 700, x2: 1400, y: 300 }];
  const legs = inSteps(surfaces, { id: 'floor', x: 60 }, { id: 'high', x: 1200 }, MARGIN);
  assert.deepEqual(legs.filter(l => l.by === 'trip'), [{ id: 'high', x: 740, by: 'trip', long: true }]);
  assert.equal(legs[legs.findIndex(l => l.by === 'trip') - 1].x, 660);
  assert.equal(inSteps(surfaces, { id: 'floor', x: 60 }, { id: 'gone', x: 1 }, MARGIN), null);
});

test('many made-up screens: it arrives, and goes far in one trip only where no chain of short ones is there', () => {
  const random = randomFrom(seedOf('steps'));
  for (let n = 0; n < 300; n++) {
    const unit = [1, 2][n % 2], surfaces = [{ ...FLOOR }, ...Array.from({ length: 1 + Math.floor(random() * 8) }, (_, i) => {
      const x1 = random() * 1300; return { id: 'w' + i, x1, x2: x1 + 60 + random() * 600, y: 60 + random() * 780 };
    })].map(q => ({ id: q.id, x1: q.x1 * unit, x2: q.x2 * unit, y: q.y * unit }));
    const to = surfaces[1 + Math.floor(random() * (surfaces.length - 1))], from = { id: 'floor', x: 800 * unit }, goal = { id: to.id, x: (to.x1 + to.x2) / 2 };
    const legs = inSteps(surfaces, from, goal, MARGIN * unit, unit), { at, all } = gaps(surfaces, from, legs);
    assert.equal(at.id, goal.id); assert.ok(Math.abs(at.x - goal.x) < 9 * unit);
    assert.ok(legs.length <= 40);
    // Anywhere along the surfaces, without any costs: whether there is a chain of trips that are all clearly short.
    const near = (a, b) => Math.hypot(Math.max(0, a.x1 - b.x2, b.x1 - a.x2) + 2 * MARGIN * unit, a.y - b.y) <= 190 * unit, seen = new Set(['floor']);
    for (const list = [surfaces[0]]; list.length;) {
      const a = list.pop();
      for (const b of surfaces) if (!seen.has(b.id) && near(a, b)) { seen.add(b.id); list.push(b); }
    }
    if (seen.has(goal.id)) assert.ok(all.every(far => far <= 200.5 * unit), n + ': ' + all.map(Math.round));
  }
});
