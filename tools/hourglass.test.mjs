// The sand of the hourglass is counted: a grain that gets lost or comes twice is something nobody would see. And it makes things
// happen backwards: whoever that happens to has to be back where it began, for good.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, loadAbilities, ability, props } from './lib/pretend-stage.mjs';

const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const glass = read('hourglass'), rabbit = read('white-rabbit'), bit = read('bit');
await loadAbilities([glass, rabbit, bit]);
const { ALL, grains, inBows, inLayers, sandOf, setGrains, showing, turnOver } = await import('../engine/abilities/runningsand.js');
const { turned } = await import('../engine/abilities/runsout.js');
const { early } = await import('../engine/abilities/earlyforonce.js');
const { stepsFor } = await import('../engine/abilities/endoverend.js');
const { clicked, hooks, sleep } = await import('../engine/acts.js');
const { travelTo } = await import('../engine/travel.js');
const { rigOf } = await import('../engine/companion.js');
const { spawnPest, pestAppears } = await import('../engine/pestkinds.js');

const staged = async (fn, more = {}) => {
  const stage = makeStage({ s: 3, fps: 30, w: 220, h: 96, ...more }), me = stage.add(glass, 'floor', 60);
  try { await fn(stage, me); assert.deepEqual(stage.errors, []); } finally { stage.done(); }
};
// The squares of sand in its drawing (and of what has another color for a while): above the neck, in it and below it.
function squares(stage, me) {
  const { px, top } = rigOf(me, stage.now()), seen = new Map(px.map(([x, y, tag]) => [`${x},${y - top}`, [y - top, tag]])), n = { above: 0, neck: 0, below: 0 };
  for (const [r, tag] of seen.values()) if (/^@[tSs1-6]$/.test(tag)) n[r < 7 ? 'above' : r > 7 ? 'below' : 'neck']++;
  return n;
}

test('as many grains are drawn as there are, above and below', async () => staged(async (stage, me) => {
  for (let up = 0; up <= ALL; up++) for (const view of [{}, { lies: 1 }, { lies: -1 }, { over: true }]) {
    setGrains(me, up);
    // (The other way up it's always without its face, as atAngle has it.)
    me.pose.variant = view.over ? 'bare' : null;
    showing({ me, n: me.gen }, { runs: 0, ...view });
    await stage.play(40);
    const { above, neck, below } = squares(stage, me), [one, other] = view.over ? [below, above] : [above, below];
    assert.equal(neck, 0);
    // (Its face is in front of seven of them at most: the lower half of its eyes, its mouth and its cheeks.)
    assert.equal(other, ALL - up, `${up} above, ${JSON.stringify(view)}`);
    assert.ok(one <= up && one >= up - (view.over ? 0 : 7), `${one} of ${up} above, ${JSON.stringify(view)}`);
  }
}));

test('what was below is above once it is turned over, and nothing else turns it', async () => staged(async (stage, me) => {
  setGrains(me, 9);
  stage.run(me, g => turnOver(g));
  await stage.play(3000, () => !me.busy);
  assert.equal(grains(me), ALL - 9);
  // Cut short halfway it's as it was.
  stage.run(me, g => turnOver(g));
  await stage.play(350);
  stage.run(me, async () => {});
  await stage.play(200);
  assert.deepEqual([grains(me), me.rot, me.pose.variant], [ALL - 9, 0, null]);
  // A click turns it over once for every jump for joy.
  setGrains(me, 9);
  stage.run(me, clicked);
  let turns = 0, was = 9;
  await stage.play(6000, () => { const now = grains(me); if (Math.abs(now - was) > 2) turns++; was = now; return !me.busy; });
  assert.ok(turns > 0);
  assert.equal(grains(me), turns % 2 ? ALL - 9 : 9);
}));

test('left alone, the sand runs down to the last grain, and that one stays', async () => staged(async (stage, me) => {
  setGrains(me, 6);
  const seen = [];
  await stage.play(160000, () => { const n = grains(me); if (seen.at(-1) !== n) seen.push(n); return false; });
  assert.deepEqual(seen, [6, 5, 4, 3, 2, 1]);
}, { fps: 5 }));

// (A host that draws only what changes would draw all the time otherwise.)
test('while it only stands there, what is laid over its drawing changes when a grain goes, and the glint in the thread is its own cycle', async () => staged(async (stage, me) => {
  setGrains(me, 14);
  const said = new Set(), shown = new Set();
  let last = null, changes = 0;
  await stage.play(29000, () => {
    const now = JSON.stringify(me.pose.patch().rows);
    if (last !== null && now !== last) changes++;
    last = now; said.add(now);
    shown.add(rigOf(me, stage.now()).px.filter(([, , tag]) => tag === '@t').join());
    return false;
  });
  assert.equal(grains(me), 12);
  assert.deepEqual([changes, said.size], [2, 3]);
  assert.ok(shown.size > 3, 'and it runs all the same');
  // Down to the last one, which hangs there: nothing changes any more.
  setGrains(me, 2);
  await stage.play(17000);
  const still = JSON.stringify(me.pose.patch().rows);
  await stage.play(20000, () => { assert.equal(JSON.stringify(me.pose.patch().rows), still); return false; });
}));

test('no time goes by while it sleeps', async () => staged(async (stage, me) => {
  const colors = inLayers(['1', '2', '3', '4', '5']);
  setGrains(me, 8, colors);
  stage.run(me, g => sleep(g, () => true, { minMs: 30000, bed: false }));
  let asleep = false;
  await stage.play(60000, () => { asleep ||= me.sleeping; return asleep && !me.sleeping; });
  await stage.play(4000, () => !me.busy);
  assert.ok(asleep && grains(me) >= 7, `${grains(me)}`);
  assert.equal(sandOf(me).tints, colors);
  // ... nor when it's picked up in its sleep.
  setGrains(me, 8);
  stage.run(me, g => sleep(g, () => true, { minMs: 30000, bed: false }));
  await stage.play(20000);
  assert.ok(me.sleeping);
  stage.run(me, async () => {});
  await stage.play(200);
  assert.ok(grains(me) >= 7);
  assert.deepEqual([...props].filter(o => o.kind === 'timeoffzs'), []);
}));

test('on its way as a stream it loses nothing', async () => staged(async (stage, me) => {
  setGrains(me, 11);
  stage.run(me, g => travelTo({ ledge: stage.ledge('up'), dx: 90, rest: 'stand' }, g, 'sandstream'));
  let gone = 0;
  await stage.play(9000, () => { const n = squares(stage, me); if (n.above + n.below === 0) gone++; return !me.busy; });
  assert.ok(gone > 5, 'for a moment there is only the stream');
  assert.ok(grains(me) >= 10 && grains(me) <= 11);
  assert.equal(me.anchor.ledge.id, 'up');
}, { windows: [{ id: 'up', x1: 110, x2: 200, rise: 40 }] }));

test('a bug comes out in layers, each of one color, and is gone for good', async () => staged(async (stage, me) => {
  let pest;
  stage.run(me, async g => { pest = spawnPest(g, me.anchor, 'bug'); await pestAppears(g, pest); await ability('quicksand').attack(g, pest); });
  await stage.play(20000, () => !me.busy);
  assert.equal(pest.alive, false);
  assert.ok(![...props].includes(pest));
  const { px, top } = rigOf(me, stage.now()), rows = new Map();
  for (const [x, y, tag] of new Map(px.map(q => [`${q[0]},${q[1]}`, q])).values()) if (/^@[1-6]$/.test(tag)) rows.set(y - top, new Set([...(rows.get(y - top) || []), tag]));
  assert.ok(rows.size >= 3);
  for (const [r, tags] of rows) assert.equal(tags.size, 1, `row ${r}`);
  assert.equal(new Set([...rows.values()].map(tags => [...tags][0])).size, rows.size);
}));

test('the bows of the small rainbow lie one under the other', () => {
  const heap = inBows(ALL, ['1', '2', '3', '4', '5', '6']);
  assert.equal(heap.length, ALL);
  assert.ok(new Set(heap).size >= 4);
  assert.equal(heap.filter(k => k === '6').length, 9, 'the last one lies on top of every column');
  assert.ok(inBows(ALL, []).every(k => k === null));
});

test('a friend turns it over, and its ball is put away', async () => staged(async (stage, me) => {
  const F = stage.add(bit, 'floor', 20), x = me.x;
  assert.ok(hooks.playWith(me, [F], turned));
  let stood = 0;
  await stage.play(30000, () => { if (me.jump > 0 && squares(stage, me).above <= 1) stood++; return !me.busy && !F.busy; });
  assert.ok(stood > 20, 'it hangs there for a while');
  assert.deepEqual([me.x, me.jump, me.rot, F.rot], [x, 0, 0, 0]);
  assert.deepEqual([...props].filter(o => o.kind === 'runball'), []);
  assert.ok(grains(me) >= ALL - 1, `${grains(me)}`);
}));

test('the White Rabbit is back where he was late, and that is his place', async () => staged(async (stage, me) => {
  const R = stage.add(rabbit, 'floor', 80);
  assert.ok(hooks.playWith(me, [R], early));
  // Late where he stands as his watch comes out, then away, and then he stands there again for a good while.
  let start = null, far = 0, stood = 0;
  const places = new Set();
  await stage.play(60000, () => {
    if (start === null && [...props].some(o => o.kind === 'bigwatch')) start = R.x;
    if (start !== null) far = Math.max(far, Math.abs(R.x - start));
    if (far > 30 && !R.moving && Math.abs(R.x - start) < 1.5) { stood++; places.add(Math.round(R.anchor.ledge.geom().x1 + R.anchor.dx - start)); }
    return !me.busy && !R.busy;
  });
  assert.ok(far > 30, `${far}`);
  assert.ok(stood > 120, `${stood} frames`);
  assert.deepEqual([...places], [0], 'his place is where he stands');
  assert.deepEqual([R.jump, R.rot, R.pose.variant, R.pose.grip], [0, 0, null, null]);
  assert.deepEqual([...props].filter(o => o.kind === 'bigwatch'), []);
}));

test('every way is walked to its end: whole steps, and the rest of it rocking', () => {
  for (let far = 1; far <= 400; far++) {
    const { n, rest, each } = stepsFor(far);
    assert.ok(Math.abs(n * each + rest - far) < 1e-9 && rest >= 0 && rest < 28, `${far}`);
  }
});
