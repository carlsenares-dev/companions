// The sand of the hourglass is counted: a grain that gets lost or comes twice is something nobody would see. And it makes things
// happen backwards: whoever that happens to has to be back where it began, for good.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, loadAbilities, ability, props } from './lib/pretend-stage.mjs';
import { live } from './lib/live.mjs';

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
const { applySettings } = await import('../engine/settings.js');
const { attackOnce } = await import('../engine/fights.js');
const { TIMES } = await import('../engine/fight-times.js');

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

test('as long as nothing changes, nothing is worked out for it', async () => staged(async (stage, me) => {
  const real = JSON.stringify;
  for (const [up, view] of [[1, null], [14, null], [9, { runs: 0, lies: 1 }]]) {
    setGrains(me, up);
    showing({ me, n: me.gen }, view);
    await stage.play(40);
    const first = me.pose.patch();
    let put = 0;
    JSON.stringify = (...what) => { put++; return real(...what); };
    // (A move may say what it shows in every frame.)
    try { for (let k = 0; k < 61; k++) { if (view) showing({ me, n: me.gen }, { ...view }); assert.equal(me.pose.patch(), first); } } finally { JSON.stringify = real; }
    assert.equal(put, 0, `${up} above: put into text ${put} times`);
    // ... and it's seen at once when something does.
    if (view) showing({ me, n: me.gen }, { ...view, lies: -1 }); else setGrains(me, up + 1);
    assert.notDeepEqual(me.pose.patch().rows, first.rows);
  }
}));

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
  assert.equal(grains(me), 11);
  assert.equal(me.anchor.ledge.id, 'up');
}, { windows: [{ id: 'up', x1: 110, x2: 200, rise: 40 }] }));

test('what comes together again at the end of the stream is what stands there afterwards', async () => {
  // (Setting off takes a moment: a grain may still go in that.)
  for (const stood of [0, 7000, 9200, 9700, 9990]) await staged(async (stage, me) => {
    setGrains(me, 11);
    await stage.play(stood);
    stage.run(me, g => travelTo({ ledge: stage.ledge('up'), dx: 90, rest: 'stand' }, g, 'sandstream'));
    const shown = [];
    await stage.play(9000, () => { const view = sandOf(me).view?.view; if (view && shown.at(-1) !== view.up) shown.push(view.up); return !me.busy; });
    assert.equal(me.anchor.ledge.id, 'up');
    assert.deepEqual(shown, [grains(me)], `${stood} ms after the last grain`);
  }, { windows: [{ id: 'up', x1: 110, x2: 200, rise: 40 }] });
});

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

// The window goes 80 screen pixels to the right while it is in the air.
const carried = (stage, me) => { let left = 27; return () => { if (me.jump > 0 && left > 0) { const q = stage.wins[0], d = Math.min(3, left); q.x1 += d; q.x2 += d; left -= d; } return left; }; };
test('it comes down on the bug, also when the window they are on is moved meanwhile', async () => staged(async (stage, me) => {
  stage.stand(me, { ledge: stage.ledge('w'), dx: 90, rest: 'stand' });
  let pest, last = null, off = null;
  const moves = carried(stage, me);
  stage.run(me, async g => { pest = spawnPest(g, me.anchor, 'bug'); await pestAppears(g, pest); await ability('quicksand').attack(g, pest); });
  await stage.play(20000, () => { moves(); if (pest?.alive) last = pest.x; else if (pest) off ??= me.x - last; return !me.busy; });
  assert.equal(moves(), 0);
  assert.equal(pest.alive, false);
  assert.ok(Math.abs(off) < 2 * me.s, `${off} px beside it`);
}, { windows: [{ id: 'w', x1: 10, x2: 170, rise: 30 }] }));

test('in a duel it comes down on the other one, and back where it stood, also when their window is moved meanwhile', async () => {
  for (const when of [0, 1]) await staged(async (stage, me) => {
    stage.stand(me, { ledge: stage.ledge('w'), dx: 90, rest: 'stand' });
    const F = stage.add(bit, 'w', 75), place = () => me.x - stage.ledge('w').geom().x1, was = place(), moves = carried(stage, me);
    const mite = { foe: F, alive: true, hit: 0, s: F.s, back: 12, tall: 12, ledge: F.anchor.ledge, get x() { return F.x; }, get y() { return F.y; }, die() {} };
    let off = null;
    stage.run(me, g => ability('quicksand').attack(g, mite));
    // (On its way there, or on its way back.)
    await stage.play(8000, () => { if (!mite.alive) off ??= me.x - F.x; if (when === 0 || !mite.alive) moves(); return !me.busy; });
    assert.equal(moves(), 0);
    assert.ok(Math.abs(off) < 2 * me.s, `${off} px beside the other`);
    assert.ok(Math.abs(place() - was) < 1, `${place() - was} px from where it stood`);
  }, { windows: [{ id: 'w', x1: 10, x2: 170, rise: 30 }] });
});

// (A duel plans with them: how soon the other has to answer, and from how far away it can begin.)
test('how long its attack takes in a duel, and that it goes over to the other by itself, is known', async () => {
  const [first, all, how = ''] = TIMES.quicksand ?? [900, 2000];
  for (const gap of [3, 30]) {
    const world = await live(['hourglass', 'bit'], { surfaces: [{ id: 'w', kind: 'edge', x1: 100, x2: 1820, y: 700 }], width: 1920, height: 1080, size: 6, seed: 'quicksand' });
    try {
      world.place('hourglass', 'w', 800); await world.play(100);
      const [A, B] = ['hourglass', 'bit'].map(world.me);
      world.place('bit', 'w', 800 + ((A.shapes.normal.bw + B.shapes.normal.bw) / 2 + gap) * 6); await world.play(100);
      let blow = null, over = false, end = null;
      world.runtime.commands.runPair(A, B, async (gA, gB) => { try { await attackOnce(gA, gB, { began: q => { blow ??= q; } }); } finally { over = true; } });
      for (const from = world.now; !over && world.now - from < 15000;) { await world.frame(); if (blow?.S.done) end ??= world.now; }
      assert.deepEqual(world.errors, []);
      assert.ok(blow.S.connected, `it hits from ${gap} away`);
      const took = [blow.S.firstAt, end].map(t => (t - blow.at) / blow.tempo);
      [first, all].forEach((ms, i) => assert.ok(Math.abs(took[i] - ms) < 80, `${Math.round(took[i])} ms, not ${ms}`));
    } finally { await world.close(); }
  }
  assert.ok(how.includes('g') && how.includes('l'), 'over to the other, and down on it');
});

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

test('alone, the last grain hangs over all the others, and all of them are there', async () => staged(async (stage, me) => {
  setGrains(me, 17);
  stage.run(me, g => ability('runsout').idle(g));
  let still = 0, last = null, turned = false, lean = 0;
  const seen = new Set();
  await stage.play(30000, () => {
    const ball = [...props].find(o => o.kind === 'runball');
    turned ||= ball?.t === last && me.rot !== lean;
    if (ball && ball.t === last && !turned) { still++; seen.add(JSON.stringify(squares(stage, me))); }
    last = ball?.t; lean = me.rot;
    return !me.busy;
  });
  assert.ok(still > 50, `${still} frames`);
  assert.deepEqual([...seen].map(q => JSON.parse(q)), [{ above: 1, neck: 0, below: ALL - 1 }]);
  assert.ok(grains(me) >= ALL - 1, `${grains(me)}`);
}));

test('a leaf comes down on its head only when there is no hat on it', async () => {
  for (const head of ['none', 'tophat']) await staged(async (stage, me) => {
    applySettings(me, { outfit: { head } });
    assert.equal(me.outfit.head, head);
    stage.run(me, g => ability('earlyforonce').idle(g));
    let lies = null;
    await stage.play(30000, () => { const o = [...props].find(q => q.kind === 'leaf'); if (o) lies = { ...o.pos }; return !me.busy; });
    assert.deepEqual([Math.round(Math.abs(lies.x)), Math.round(lies.y)], head === 'none' ? [1, -17] : [11, -2], head);
    assert.equal(me.outfit.head, head);
  });
});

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
