// An error in one companion never stops the others (the guard in runtime/index.js): it goes off the
// screen and is named, and they go on. node --test tools/runtime-guard.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from './live-runtime.mjs';

const { wait, tick, animate } = await import('../engine/core.js');
const { props } = await import('../engine/stage.js');
const fx = await import('../engine/particles.js');
const { later } = await import('../engine/clock.js');
const { spawnBabies } = await import('../engine/acts.js');
const sayBroken = () => { throw new Error('broken'); };

let live = null;
afterEach(async () => { await live?.stop(); live = null; });

const calm = { alive: false, gatherings: 'never' };
async function stage(ids, options = {}) {
  live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), options: { companions: ids, ...calm, ...options } });
  await live.step(60);
  return live.all;
}
const ids = () => live.cast.map(c => c.design.id);
// This one is drawn anew and does what it's told, frame after frame.
async function goesOn(me) {
  assert.ok(live.cast.includes(me), `${me.design.id} is on screen`);
  assert.ok(await live.until(() => me.idle), `${me.design.id} gets back to resting`);
  let frames = 0, done = false;
  live.runtime.commands.run(me, async g => { for (; frames < 10; frames++) await tick(g); done = true; });
  await live.step(2);
  const box = me.bbox;
  await live.step(18);
  assert.ok(done, `${me.design.id} moves`);
  assert.ok(me.bbox && me.bbox !== box, `${me.design.id} is drawn`);
}
// Only this one is gone, once, and named; and a second look finds no more errors.
async function onlyGone(id, others, text = /broken/) {
  assert.deepEqual(live.failed().map(c => c.id), [id]);
  assert.match(live.failed()[0].text, text);
  assert.deepEqual(ids(), others.map(o => o.design.id));
  assert.equal(live.errors.length, 1);
  assert.ok(![...props].some(p => p.owner?.design.id === id), 'nothing of it is left on screen');
  assert.deepEqual(live.changes.filter(c => c.type === 'onScreen'), [], 'nobody switched it off');
  assert.equal(live.saved.get('onScreen'), undefined, 'the saved list is as it was');
  for (const o of others) await goesOn(o);
  assert.equal(live.errors.length, 1, 'no error left over');
  assert.equal(live.canvas.ctx.saved, 0, 'the canvas is as it should be');
}

test('one that throws in the frame loop goes, the others stay', async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  Object.defineProperty(duck, 'nextMorph', { get: sayBroken, set() {} });
  await live.step();
  await onlyGone('duck', [bit]);
});

test('one that throws while drawn goes, the others are drawn in the same frame', async () => {
  const { bit, duck, clippy } = await stage(['duck', 'bit', 'clippy']);
  duck.pose.swap = sayBroken;
  const before = bit.bbox;
  await live.step();
  assert.notEqual(bit.bbox, before);
  assert.ok(live.painted(design('bit').body.palette.B), 'Bit is on the canvas');
  await onlyGone('duck', [bit, clippy]);
});

test('one that throws with the canvas clipped leaves it whole', async () => {
  const { bit, duck } = await stage(['duck', 'bit']);
  duck.sink = 0.5; duck.tint = sayBroken;
  await live.step();
  await onlyGone('duck', [bit]);
});

test('a baby that throws while drawn takes its parent off', async () => {
  const { bit, clawd } = await stage(['bit', 'clawd']);
  live.runtime.commands.run(clawd, spawnBabies);
  assert.ok(await live.until(() => clawd.babies.length > 1));
  clawd.babies[1].c.tint = sayBroken;
  await live.step();
  assert.equal(clawd.babies.length, 0);
  await onlyGone('clawd', [bit]);
});

test("a thing that throws while drawn goes with its owner; nobody's thing goes alone", async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  const lost = { kind: 'lost', owner: null, alpha: 1, drawFront: sayBroken };
  props.add(lost);
  await live.step();
  assert.ok(!props.has(lost));
  assert.deepEqual(ids(), ['bit', 'duck']);
  assert.equal(live.errors.splice(0).length, 1);
  props.add({ kind: 'mine', owner: duck, alpha: 1, draw: sayBroken });
  await live.step();
  await onlyGone('duck', [bit]);
});

test('an effect that throws is cleared', async () => {
  const { bit } = await stage(['bit']);
  fx.emit({ kind: 'sprite', art: null, x: 5, y: 5, life: 900, scale: 1 });
  await live.step();
  assert.equal(fx.count(), 0);
  assert.equal(live.errors.length, 1);
  await goesOn(bit);
});

test('a move that throws in the middle', async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  live.runtime.commands.run(duck, async g => {
    props.add({ kind: 'mine', owner: duck, alpha: 1, draw() {} });
    await wait(200, g);
    throw new Error('a broken move');
  });
  await live.step(10);
  await onlyGone('duck', [bit], /a broken move/);
});

// The setup of a run (settle) reads this, and nothing that draws it does.
const breakSetup = me => Object.defineProperty(me, 'wornForNow', { configurable: true, get: sayBroken });

test('a move whose setup throws', async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  breakSetup(duck);
  live.runtime.commands.run(duck, async () => {});
  await live.step(3);
  await onlyGone('duck', [bit]);
});

test('several together: the one whose setup throws', async () => {
  const { bit, duck, clippy } = await stage(['bit', 'duck', 'clippy']);
  breakSetup(duck);
  live.runtime.commands.runGroup([bit, duck, clippy], async () => {});
  await live.step(3);
  await onlyGone('duck', [bit, clippy]);
});

for (const order of [['bit', 'duck', 'clippy'], ['duck', 'bit', 'clippy']]) {
  test(`several together, ${order[0]} asking: the one whose part throws`, async () => {
    const all = await stage(order);
    live.runtime.commands.runGroup(order.map(id => all[id]), gs => Promise.all(gs.map(async g => {
      await wait(200, g);
      if (g.me === all.duck) throw new Error('a broken part');
      await animate(5000, g, () => {});
    })));
    await live.step(12);
    await onlyGone('duck', [all.bit, all.clippy], /a broken part/);
  });
}

for (const order of [['bit', 'duck'], ['duck', 'bit']]) {
  test(`several together, ${order[0]} asking: the one that can't go back to its life after it goes, the other does`, async () => {
    const all = await stage(order);
    live.runtime.commands.runGroup(order.map(id => all[id]), async () => { Object.defineProperty(all.duck, 'x', { get: sayBroken, set() {} }); });
    await live.step(5);
    assert.deepEqual(live.failed().map(c => c.id), ['duck']);
    assert.deepEqual(ids(), ['bit']);
    await goesOn(all.bit);
  });
}

test("several together: another one's part ends in the frame one throws in, so nobody is blamed", async () => {
  const { bit, duck, clippy } = await stage(['bit', 'duck', 'clippy']);
  live.runtime.commands.runGroup([bit, duck, clippy], gs => Promise.all(gs.map(async g => {
    await wait(200, g);
    if (g.me === duck) throw new Error('a broken part');
    if (g.me === clippy) await animate(5000, g, () => {});
  })));
  await live.step(12);
  assert.deepEqual(live.failed(), []);
  assert.deepEqual(live.errors.map(String).filter(e => /a broken part/.test(e)).length, 1, 'the error is reported');
  for (const me of [bit, duck, clippy]) await goesOn(me);
});

test('several together: something new begins while it is found out whose part threw', async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  let ended = false;
  live.runtime.commands.runGroup([bit, duck], gs => Promise.all(gs.map(async g => {
    await wait(200, g);
    if (g.me === bit) { await animate(5000, g, () => {}); return; }
    // (Right after the error, while the guard is still looking.)
    Promise.resolve().then(() => null).then(() => null).then(() => null).then(() => null).then(() => null).then(() => {
      live.runtime.commands.runGroup([bit, duck], async ([a]) => { await wait(300, a); ended = true; });
    });
    throw new Error('a broken part');
  })));
  assert.ok(await live.until(() => ended, 3000), 'the new one runs to its end');
  assert.deepEqual(live.failed(), []);
  assert.deepEqual(ids(), ['bit', 'duck']);
});

test('let go before the drag began, while the move it interrupts still cleans up', async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  let cleaned;
  live.runtime.commands.run(duck, async g => {
    try { await animate(5000, g, () => {}); } finally { await new Promise(done => { cleaned = done; }); }
  });
  await live.step(5);
  const { l, r, t, b } = duck.bbox, x = (l + r) / 2, y = (t + b) / 2, at = (type, dx = 0) => live.input({ type, x: x + dx, y, pointerId: 1 });
  at('down'); at('move', 12);
  await live.step(2);
  at('move', 20); at('up', 20);
  cleaned?.();
  await live.step(30);
  assert.deepEqual(live.failed(), []);
  assert.equal(duck.held, false);
  for (const me of [bit, duck]) await goesOn(me);
});

test('a duel ends when one side fails, and the other goes on', async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  // It breaks when it has to run at the other, which it does in most duels.
  Object.defineProperty(duck, 'hurry', { get: () => false, set: v => { if (v) sayBroken(); } });
  for (let i = 0; i < 9 && !live.failed().length; i++) {
    live.runtime.commands.startDuel(bit, duck);
    await live.step(10);
    assert.ok(await live.until(() => live.failed().length || (bit.idle && duck.idle), 3000));
  }
  await onlyGone('duck', [bit]);
});

test('a duel asked for after the end is none', async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  await live.stop();
  const { gen } = bit;
  live.runtime.commands.startDuel(bit, duck);
  assert.equal(bit.gen, gen);
});

test('a run that is only cut short is no failure', async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  const { run, runPair } = live.runtime.commands;
  let ended = 0;
  const long = async g => { try { await wait(60000, g); } finally { ended++; } };
  run(duck, long); await live.step(5);
  run(duck, long); await live.step(5);                                      // something else begins
  runPair(duck, bit, (gA, gB) => Promise.all([long(gA), long(gB)])); await live.step(5);
  run(bit, long); await live.step(5);                                       // one of two is called away
  assert.ok(await live.until(() => duck.idle), 'the other goes back to its life');
  live.runtime.setOnScreen('duck', false); await live.step(5);              // off the screen
  live.runtime.setOnScreen('duck', true); await live.step(60);
  assert.ok(ended >= 4);
  assert.deepEqual(live.failed(), []);
  assert.deepEqual(live.errors, []);
  assert.deepEqual(ids().sort(), ['bit', 'duck']);
  await goesOn(duck);
});

test('an error in the cleanup of a run that was cut short is reported, no more', async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  live.runtime.commands.run(duck, async g => { try { await wait(60000, g); } finally { sayBroken(); } });
  await live.step(5);
  live.runtime.commands.run(duck, async () => {});
  await live.step(5);
  assert.equal(live.errors.length, 1);
  assert.deepEqual(live.failed(), []);
  await goesOn(duck); await goesOn(bit);
});

test('only a part of a move called off: it goes back to its life', async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  live.runtime.commands.run(duck, async g => { await wait(100, g); live.runtime.commands.run(bit, async () => {}); await tick({ me: bit, n: -1 }); });
  await live.step(12);
  assert.deepEqual(live.failed(), []);
  await goesOn(duck);
});

test('after three failures it stays off', async () => {
  const { bit, duck } = await stage(['bit', 'duck']);
  const { runtime } = live;
  for (let i = 0; i < 3; i++) {
    if (i) { runtime.setOnScreen('duck', true); await live.step(60); }
    assert.ok(live.cast.includes(duck), `back after ${i}`);
    runtime.commands.run(duck, async () => sayBroken());
    await live.step(3);
  }
  assert.equal(live.failed().length, 3);
  runtime.setOnScreen('duck', true);
  await live.step(3);
  assert.deepEqual(ids(), ['bit']);
  const failed = { type: 'failed', id: 'duck', text: 'broken' };
  assert.deepEqual(live.failed(), [failed, failed, { ...failed, last: true }, { ...failed, last: true }]);
  assert.equal(await runtime.showMe.run('duck', 'nap'), false);
  assert.deepEqual(await runtime.showMe.play('duck', 'nap'), { played: false, reason: 'failed' });
  assert.equal(runtime.commands.enter('duck', 'left'), false);
  assert.equal(runtime.commands.hold('duck', { x: 300, y: 300 }), false);
  assert.deepEqual(ids(), ['bit']);
  assert.equal(await runtime.showMe.run('bit', 'fight.duel', { with: 'duck' }), false, 'it is no partner either');
  assert.ok(!live.cast.includes(duck));
  await goesOn(bit);
});

for (const [who, stays] of [['duck', 'bit'], ['bit', 'duck']]) {
  test(`a Show me of two ends when ${who} fails`, async () => {
    const all = await stage(['bit', 'duck']);
    const playing = [];
    live.runtime.on('showMe', e => playing.push(e.playing));
    const played = live.runtime.showMe.play('bit', 'fight.duel', { with: 'duck' });
    await live.step(100);
    assert.deepEqual(playing, [true]);
    all[who].pose.swap = sayBroken;
    await live.step(10);
    assert.deepEqual(playing, [true, false]);
    assert.deepEqual(await played, { played: false, reason: 'failed' }, 'it did not play');
    await onlyGone(who, [all[stays]]);
  });
}

test('one callback that throws does not stop the next ones', async () => {
  const { bit } = await stage(['bit']);
  let ran = false;
  later(sayBroken, 20); later(() => { ran = true; }, 20);
  await live.step(2);
  assert.ok(ran);
  assert.equal(live.errors.length, 1);
  await goesOn(bit);
});

test('taking one off can not fail: whatever reading it throws, the others are drawn', async () => {
  const { bit, duck, clippy } = await stage(['duck', 'bit', 'clippy']);
  Object.defineProperty(duck, 'x', { get: sayBroken, set() {} });
  const before = bit.bbox;
  await live.step();
  assert.deepEqual(live.failed().map(c => c.id), ['duck']);
  assert.deepEqual(ids(), ['bit', 'clippy']);
  assert.notEqual(bit.bbox, before);
  assert.ok(![...props].some(p => p.owner === duck));
  await goesOn(bit); await goesOn(clippy);
});

test('an error that can not be put into words is one like the others', async () => {
  const { bit, duck, clippy } = await stage(['bit', 'duck', 'clippy']);
  const speechless = new Error('broken');
  Object.defineProperty(speechless, 'message', { get: sayBroken });
  live.runtime.commands.runGroup([bit, duck, clippy], ([, g]) => wait(100, g).then(() => { throw speechless; }));
  await live.step(8);
  await onlyGone('duck', [bit, clippy], /^An error without words$/);
});

// What a next start would show, from what this one saved.
const nextStart = async () => {
  const saved = Object.fromEntries(live.saved);
  await live.stop();
  live = await startLive({ designs: Object.fromEntries(['bit', 'duck', 'clippy'].map(id => [id, design(id)])), saved, options: calm });
  return ids();
};
const broke = async me => { live.runtime.commands.run(me, async () => sayBroken()); await live.step(3); };

test('one that failed is back at the next start, in its place', async () => {
  const { duck } = await stage(['bit', 'duck', 'clippy']);
  for (const id of ['clippy', 'clippy']) { live.runtime.setOnScreen(id, !ids().includes(id)); await live.step(2); }
  const list = live.saved.get('onScreen');
  assert.equal(list, '["bit","duck","clippy"]');
  await broke(duck);
  assert.equal(live.saved.get('onScreen'), list);
  assert.deepEqual(live.runtime.getOptions().companions, ['bit', 'clippy']);
  live.runtime.setOnScreen('clippy', false);                                // a save for another reason
  assert.equal(live.saved.get('onScreen'), '["bit","duck"]');
  live.runtime.setOnScreen('clippy', true);
  assert.deepEqual(await nextStart(), ['bit', 'duck', 'clippy']);
});

test('also after its third failure; put on again before, it is there as usual', async () => {
  const { duck } = await stage(['bit', 'duck', 'clippy']);
  for (let i = 0; i < 3; i++) {
    live.runtime.setOnScreen('duck', true); await live.step(3);
    assert.ok(live.cast.includes(duck));
    await broke(duck);
  }
  live.runtime.setOnScreen('duck', true);
  assert.deepEqual(ids(), ['bit', 'clippy']);
  assert.deepEqual((await nextStart()).sort(), ['bit', 'clippy', 'duck']);
});

test('a person can take off one that failed', async () => {
  for (const off of [() => live.runtime.setOnScreen('duck', false), () => live.runtime.setOptions({ companions: ['bit', 'clippy'] })]) {
    const { duck } = await stage(['bit', 'duck', 'clippy']);
    await broke(duck);
    off();
    assert.deepEqual(JSON.parse(live.saved.get('onScreen')), ['bit', 'clippy']);
    await live.stop(); live = null;
  }
});

test('a visitor that failed ends its visit and was never in the list', async () => {
  live = await startLive({ designs: { bit: design('bit'), duck: design('duck') }, options: { companions: ['bit'], ...calm } });
  await live.step(60);
  const played = live.runtime.showMe.run('bit', 'fight.duel', { with: 'duck' });
  await live.step(60);
  assert.ok(live.cast.includes(live.all.duck));
  live.all.duck.pose.swap = sayBroken;
  await live.step(5);
  assert.equal(await played, false);
  assert.deepEqual(live.changes.map(c => c.type), ['visit', 'visit', 'failed']);
  live.runtime.setOnScreen('bit', false);
  assert.equal(live.saved.get('onScreen'), '[]');
});
