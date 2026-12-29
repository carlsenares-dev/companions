import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Bound a broken promise loop so the test itself can still report a failure.
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (!url.endsWith('/runtime/index.js')) return result;
  const source = result.source.toString()
    .replace('inspect: { all, cast,', '$& run, goOn,')
    .replace('if (!alive) me.idle = true;', 'if (me.nextLife) return me.nextLife(g); $&')
    .replace('await showMe.leave(g);', 'if (!me.stopLoop?.()) await showMe.leave(g);');
  assert.ok(source.includes('me.stopLoop?.()'), 'missing visitor loop guard');
  return { ...result, source };
} });

const { live, WINDOW } = await import('./lib/live.mjs');
const { trips } = await import('../engine/mode-trips.js');
const { arrive, travelTo } = await import('../engine/travel.js');
const { FLOOR, discoverLedges } = await import('../engine/world.js');
const { isCurrent, Cancelled } = await import('../engine/core.js');
const { leaveOver, SIDES } = await import('../runtime/edges.js');
const { nap, chairBreak, sleep, stepAside, placeAside } = await import('../engine/acts.js');
const { carriedOff } = await import('../engine/thrown.js');

const floor = dx => ({ ledge: FLOOR, dx, rest: 'stand' });

async function visit(mode, refuse) {
  const w = await live(['clawd'], { options: { mode, companions: [], place(me) { arrive(me, floor(800)); return true; } } });
  const { cast } = w.runtime.inspect, me = w.me('clawd'), plan = trips.plan;
  const tries = [];
  let last, repeats = 0, stuck = false;
  me.stopLoop = () => {
    repeats = last === w.now ? repeats + 1 : 0;
    last = w.now;
    if (repeats > 3) stuck = true;
    return stuck;
  };
  if (refuse) trips.plan = (check, spot, from, after) => {
    if (from?.ledge.id !== 'window' || spot.ledge !== FLOOR) return plan(check, spot, from, after);
    tries.push(w.now);
    return false;
  };
  try {
    assert.ok(!cast.includes(me));
    let answer, arrived = false, window = false;
    w.runtime.showMe.play('clawd', 'far').then(result => { answer = result; });
    for (const end = w.now + 60000; w.now < end && !stuck; ) {
      await w.frame(50);
      if (cast.includes(me)) arrived = true;
      if (me.anchor?.ledge.id === 'window') window = true;
      if (refuse ? tries.length >= 12 : answer && !cast.includes(me)) break;
    }
    assert.ok(!stuck, 'restarted repeatedly without a frame');
    assert.ok(arrived && window);
    assert.deepEqual(answer, { played: true, reason: null });
    if (refuse) {
      assert.ok(tries.length >= 12);
      assert.equal(new Set(tries).size, tries.length);
      w.runtime.commands.remove('clawd');
      await w.frame();
      assert.ok(!cast.includes(me), 'a pending restart brought the visitor back');
      assert.equal(tries.length, 12);
    } else assert.ok(!cast.includes(me), 'visitor still here after a minute');
  } finally { trips.plan = plan; await w.close(); assert.deepEqual(w.errors, []); }
}

for (const mode of ['ambient', 'relaxed', 'lively', 'wild']) {
  test(mode + ' visitor comes for far, reaches the window and leaves', () => visit(mode, false));
}
test('permanent refusal still gives every restart a new frame', () => visit('ambient', true));

test('leaving over any edge from a window is free even inside settle', async () => {
  const w = await live(['clawd'], { options: { mode: 'ambient' } });
  const me = w.me('clawd');
  try {
    await w.until(() => me.idle);
    for (const side of SIDES) {
      w.place('clawd', 'window', 800);
      let left = false;
      assert.ok(w.runtime.inspect.run(me, 'settle', async g => {
        await leaveOver(g, side);
        left = me.alpha === 0;
        arrive(me, floor(800));
        me.alpha = 1;
      }));
      await w.until(() => me.idle, 60000);
      assert.ok(left, side);
    }
  } finally { await w.close(); assert.deepEqual(w.errors, []); }
});

test('after a fall a script catching Cancelled sees its lost run end', async () => {
  const w = await live(['clawd'], { surfaces: [], options: { mode: 'ambient' } });
  const me = w.me('clawd');
  try {
    await w.until(() => me.idle);
    w.place('clawd', 'floor', 800);
    me.anchor = null; me.y -= 300;
    let caught, fell = false;
    me.nextLife = async g => {
      delete me.nextLife;
      try { await travelTo(null, g); }
      catch (e) { caught = [e instanceof Cancelled, isCurrent(g), me.anchor?.ledge.id]; }
    };
    w.runtime.inspect.goOn(me);
    await w.until(() => { if (me.fall) fell = true; return caught; }, 20000);
    assert.ok(fell, 'the new life must begin with a fall');
    assert.deepEqual(caught, [true, false, 'floor']);
  } finally { await w.close(); assert.deepEqual(w.errors, []); }
});

test('the floor clock pauses off screen and keeps the time already spent there', async () => {
  const w = await live(['clawd'], { surfaces: [], options: { mode: 'ambient' } });
  const me = w.me('clawd');
  try {
    await w.until(() => me.idle);
    w.place('clawd', 'floor', 800);
    await w.play(5000, 100);
    w.runtime.setOnScreen('clawd', false);
    await w.frame();
    w.pass(1800000);
    assert.ok(w.runtime.commands.enter('clawd', { spot: floor(800) }));
    await w.until(() => me.idle);
    me.living = me.gen;
    await w.frame(200);
    assert.equal(trips.due(me), false, 'absence counted as floor time');
    await w.frame(1196000);
    assert.ok(trips.due(me));
  } finally { await w.close(); assert.deepEqual(w.errors, []); }
});

async function scaled(ids, size, pixelScale, script, mode = 'ambient') {
  const u = pixelScale;
  const w = await live(ids, { size, options: { mode, pixelScale }, width: 1600 * u, height: 880 * u + 20,
    surfaces: [{ ...WINDOW, x1: 100 * u, x2: 1500 * u, y: 860 * u }] });
  try {
    await w.until(() => ids.every(id => w.me(id).idle));
    const act = async (id, what, move, observe) => {
      const me = w.me(id);
      assert.ok(w.runtime.inspect.run(me, what, move));
      for (let i = 0; i < 600 && !me.idle; i++) { await w.frame(50); observe?.(me); }
      assert.ok(me.idle, id);
    };
    await script(w, act);
  } finally { await w.close(); assert.deepEqual(w.errors, []); }
}

for (const u of [1, 2, 2.5]) {
  for (const size of [3, 8]) test('120 points including both walks, size ' + size + ' scale ' + u, () =>
    scaled(['clawd', 'spark'], size, u, async (w, act) => {
      // Floor y=880, window y=860. Take off straight up at their common
      // middle x=800. Walk 50 points there and 50 or 51 back on the window.
      const window = discoverLedges().find(l => l.id === 'window');
      const results = [];
      for (const id of ['clawd', 'spark']) {
        for (const far of [false, true]) {
          w.place(id, 'floor', 750 * u);
          const spot = id === 'clawd' ? { ledge: window, dx: (far ? 649 : 650) * u, rest: 'stand' }
            : floor((far ? 871 : 870) * u);
          await act(id, 'near', async g => { results.push(await travelTo(spot, g, undefined, false, 'life')); });
        }
        w.place(id, 'floor', 300 * u);
      }
      assert.deepEqual(results, ['there', 'refused', 'there', 'refused']);
    }));

  test('wake after more than 600 points at scale ' + u, () =>
    scaled(['clawd'], 3, u, async w => {
      const me = w.me('clawd');
      w.place('clawd', 'floor', 800 * u);
      w.runtime.commands.run(me, g => nap(g, w.runtime.inspect.state, { bed: false }));
      await w.frame();
      const move = x => w.send({ type: 'move', x: x * u, y: 120 * u });
      move(90); move(690);
      assert.equal(me.napState.wakeAt, null);
      move(710);
      assert.ok(me.napState.wakeAt > 0);
    }));
}

for (const mode of ['ambient', 'relaxed']) for (const u of [1, 2, 2.5]) {
  test(mode + ' uses its own furniture from size 2 through 8 at scale ' + u, async () => {
    for (let size = 2; size <= 8; size++) await scaled(['clawd'], size, u, async (w, act) => {
      w.screen.surfaces = [];
      for (const kind of ['bed', 'chair']) {
        w.place('clawd', 'floor', 800 * u);
        let opened = false, used = false;
        const bed = g => sleep(g, () => true, { minMs: 0, bed: true });
        await act('clawd', kind === 'bed' ? 'nap' : 'chair', kind === 'bed' ? bed : chairBreak, me => {
          if (me[kind]) opened = true;
          if (me[kind] && me.anchor?.ledge.kind === kind) used = true;
        });
        assert.ok(opened && used, kind + ' at size ' + size);
        assert.equal(w.me('clawd').anchor?.ledge.id, 'floor');
      }
    }, mode);
  });
}

for (const id of ['bee', 'camelia', 'corner', 'cupid', 'docker', 'ghost', 'jellyfish', 'spark']) {
  test(id + ' steps clear at size 8 even with no walk', async () => {
    for (const u of [1, 2, 2.5]) await scaled([id, 'clawd'], 8, u, async (w, act) => {
      w.screen.surfaces = [];
      w.place('clawd', 'floor', 800 * u);
      w.place(id, 'floor', 806 * u);
      const me = w.me(id);
      assert.equal(me.design.moves.walk, 'none');
      await w.frame();
      const nearest = placeAside(me);
      assert.ok(nearest && nearest.dx >= 960 * u, 'free place beyond 120 points');
      await act(id, 'aside', stepAside);
      assert.equal(me.x, nearest.dx, 'expected the closer free side at scale ' + u);
      assert.ok(me.staysUntil > w.now);
    });
  });
}

test('even a refused step aside keeps the wait before asking again', () =>
  scaled(['bee', 'clawd'], 8, 1, async (w, act) => {
    w.screen.surfaces = [];
    w.place('clawd', 'floor', 800);
    w.place('bee', 'floor', 806);
    const plan = trips.plan, me = w.me('bee');
    let attempts = 0;
    trips.plan = () => { attempts++; return false; };
    try { await act('bee', 'aside', stepAside); } finally { trips.plan = plan; }
    assert.ok(attempts);
    assert.equal(me.x, 806);
    assert.ok(me.staysUntil > w.now, 'refusal cleared staysUntil');
  }));

for (const mode of ['ambient', 'relaxed']) test(mode + ' flies home after a shake beyond the end of a window', async () => {
  const w = await live(['bee'], { size: 5, surfaces: [{ ...WINDOW, x2: 900 }], options: { mode } });
  const me = w.me('bee');
  try {
    await w.until(() => me.idle);
    w.place('bee', 'window', 820);
    const spot = me.anchor;
    let back = false;
    assert.ok(w.runtime.inspect.run(me, 'shake', async g => {
      await carriedOff(g, { away: 30, up: 10, spot, calm: () => true });
      back = me.anchor?.ledge === spot.ledge && me.x === 820;
    }));
    await w.until(() => me.idle, 20000);
    assert.ok(back, 'lost the window after a shake');
  } finally { await w.close(); assert.deepEqual(w.errors, []); }
});
