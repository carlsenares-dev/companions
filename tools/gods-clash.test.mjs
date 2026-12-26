// Two gods in a duel (engine/fights.js: clashOfGods, engine/abilities/godsclash.js): once, before it's decided, both let their big attacks
// loose, and these crash into each other in one frame. Then whoever has more hits left has won, and the other goes down on one knee.
//   node --test tools/gods-clash.test.mjs
//   node tools/gods-clash.test.mjs --pair=ares,zeus       (only those two; --pair=none: only what isn't about a pair)
import assert from 'node:assert/strict';
import test from 'node:test';
import { live, designs } from './lib/live.mjs';

const { duelOn } = await import('../engine/duel.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { watch, clashOnce } = await import('../engine/fights.js');
const { props } = await import('../engine/stage.js');
const { env } = await import('../engine/core.js');
const { hexToRgb } = await import('../engine/color.js');
await loadAbilities(designs);

const FOUR = ['ares', 'zeus', 'poseidon', 'clawd'], asked = process.argv.find(one => one.startsWith('--pair='))?.slice(7), only = asked?.split(',');
const PAIRS = FOUR.flatMap((a, i) => FOUR.slice(i + 1).map(b => [a, b]));
const LEFT = new Set(['cracks', 'shockwave', 'ripple']);        // (marks that fade by themselves in a moment, as after every attack)
const THESE = PAIRS.filter(([a, b]) => !only || (only.includes(a) && only.includes(b)));
const TWO = [{ id: 'left', kind: 'edge', x1: 60, x2: 760, y: 330 }, { id: 'right', kind: 'edge', x1: 860, x2: 1540, y: 520 }];
const FIELDS = new Set(['x', 'y', 's', 'jump', 'shape', 'meeting']);
const meets = id => ability(designs[id].fight.ultra).meets;

// The two in a duel that is as good as over: with so many hits left each, and time up. Each god's big attack is only looked at from outside.
async function meet(a, b, { hits = [2, 1], last = null, where = ['floor', 500, 'floor', 1000], evil = null, fan = null, ...options } = {}, run = null) {
  const world = await live([a, b, ...(fan ? [fan] : [])], { surfaces: TWO, size: 4, seed: `clash:${a}:${b}`, options: { gatherings: 'never' }, alive: !!evil, ...options });   // (where nobody lives a life of its own, an evil one is itself again at once)
  const [A, B] = [a, b].map(world.me), saw = { world, A, B, D: null, read: new Set(), struck: [], begun: {}, landed: {}, own: {}, down: false, gone: false, kneels: new Set(), steps: 0 }, real = new Map();
  for (const id of [a, b]) {
    const it = ability(designs[id].fight.ultra), ultra = it.ultra;
    real.set(it, ultra);
    it.ultra = (g, targets, strike) => {
      saw.begun[id] = world.now; saw.due = targets[0].meeting.due;
      const seen = targets.map(target => new Proxy(target, { get(o, key) { if (typeof key === 'string') saw.read.add(key); return o[key]; } }));
      return ultra.call(it, g, seen, target => { saw.struck.push([id, world.now]); saw.landed[id] = world.now - saw.begun[id]; saw.meeting ??= { x: targets[0].x, y: targets[0].y }; strike(target); });
    };
  }
  try {
    world.place(a, where[0], where[1]); world.place(b, where[2], where[3]);
    if (fan) world.place(fan, 'floor', 220);
    await world.play(200);
    if (evil) world.me(evil).evil = { until: Infinity, chased: new Set() };
    world.runtime.commands.startDuel(A, B);
    await world.until(() => duelOn()?.endAt < Infinity);
    const D = saw.D = duelOn();
    if (fan) { world.runtime.commands.run(world.me(fan), g => watch(g, D)); await world.until(() => D.watchers.has(world.me(fan))); }
    [A, B].forEach((me, i) => { D.f.get(me).hp = hits[i]; });
    if (D.gods) D.gods.last = last && world.me(last);
    D.endAt = world.now;
    saw.frame = async () => {
      // (How long its attack takes by itself, without waiting for the other one: from then on it knows when it is there.)
      for (const id of [a, b]) if (!saw.own[id] && saw.due?.has(world.me(id))) saw.own[id] = world.now - saw.begun[id] + saw.due.get(world.me(id));
      const before = [A, B].map(me => ({ x: me.x, y: me.y - me.jump, alpha: me.alpha }));
      await world.frame();
      saw.down ||= [A, B].some(me => D.f.get(me).down); saw.gone ||= [A, B].some(me => me.alpha < 0.5);
      for (const { kind, owner, k, weapon } of props) if (kind === 'knee' && k === 1 && !owner.jump && owner.shape.leg === 0 && weapon === !!owner.design.body.arms?.grip) saw.kneels.add(owner.design.id);
      // (From the crash on nobody gets anywhere in one jump. While it covers everything the attacks put them back where they stood.)
      if (saw.thrown) [A, B].forEach((me, i) => { saw.steps = Math.max(saw.steps, Math.hypot(me.x - before[i].x, me.y - me.jump - before[i].y)); });
      if ([...props].some(p => p.kind === 'crash' && p.opened)) saw.thrown = true;
      // (Until it opens the crash is in front of all there is, and so it covers how both attacks end.)
      const fronts = [...props].filter(p => p.drawFront), crash = fronts.find(p => p.kind === 'crash');
      if (crash?.burstAt < Infinity && !crash.opened && fronts.at(-1) !== crash) saw.over = fronts.at(-1).kind;
    };
    saw.done = async () => {
      for (const from = world.now; duelOn() || (!evil && ![A, B].every(me => me.idle));) { assert.ok(world.now - from < 40000, `${a} and ${b}: never over`); await saw.frame(); }
      if (evil) { for (const end = world.now + 6000; world.now < end;) await saw.frame(); return; }
      await world.play(1700);
      assert.deepEqual([[...props].map(p => p.kind), world.errors.map(e => e.stack ?? String(e))], [[], []], `${a} and ${b}`);
    };
    saw.close = async () => { if (!saw.closed) { saw.closed = true; await world.close(); } };
    if (run) await run(saw); else await saw.done();
    return saw;
  } finally {
    for (const [it, ultra] of real) it.ultra = ultra;
    if (!saw.closed) await world.close();
  }
}
const PLACES = {
  'left and right on the floor': ['floor', 500, 'floor', 1000], 'the other way round': ['floor', 1100, 'floor', 420], 'on two windows': ['left', 300, 'right', 1200],
  'one high above, one below': ['left', 500, 'floor', 700], 'side by side': ['floor', 700, 'floor', 790], 'both at the edge': ['floor', 60, 'floor', 190],
};

const general = only && asked !== 'none' ? test.skip : test;                                // (what isn't about a pair, when only a pair was asked for)

for (const [a, b] of THESE) {
  test(`${a} and ${b}: both blows are there in the same frame, wherever they stand`, async t => {
    for (const [said, where] of Object.entries(PLACES)) {
      const saw = await meet(a, b, { where }), { D } = saw;
      assert.deepEqual(saw.struck.map(([id]) => id).sort(), [a, b].sort(), `${said}: each lands once`);
      assert.equal(saw.struck[0][1], saw.struck[1][1], `${said}: in the same frame`);
      assert.deepEqual([D.ultra, D.result.winner, D.result.loser, saw.down, saw.gone], [null, saw.A, saw.B, false, false], said);
      assert.deepEqual([...saw.read].filter(key => !FIELDS.has(key)), [], `${said}: nothing else is read of the stand-in`);
      assert.deepEqual([...saw.kneels], [b], `${said}: only the loser goes down on one knee`);
      assert.equal(saw.over, undefined, `${said}: in front of the crash`);
      assert.ok(saw.steps < 60, `${said}: ${saw.steps} pixels in one frame`);
      t.diagnostic(`${said}: ${a} there after ${saw.landed[a]} ms (${saw.own[a]} by itself), ${b} after ${saw.landed[b]} ms (${saw.own[b]})`);
    }
  });

  test(`${a} and ${b}: it says itself how long it takes, so neither waits long for the other`, async () => {
    for (const where of [PLACES['left and right on the floor'], PLACES['side by side']]) {
      const saw = await meet(a, b, { where });
      for (const id of [a, b]) assert.ok(Math.abs(saw.own[id] - meets(id).lands) < 200, `${id} says ${meets(id).lands} ms, it was ${saw.own[id]} ms`);
    }
  });

  test(`${a} and ${b}: never darker than by a third in all, no more than three bright flashes a second, and not too much to paint`, async t => {
    const frames = [];
    await meet(a, b, { width: 1920, height: 1080 }, async saw => {
      const { ctx } = env, { fillRect, drawImage } = ctx;
      let one = { squares: 0, pictures: 0, shine: 1, light: 0 };
      ctx.drawImage = function (...at) { one.pictures++; return drawImage.apply(this, at); };
      ctx.fillRect = function (x, y, w, h) {
        one.squares++;
        if (x > 0 || y > 0 || w < env.W || h < env.H) return;                                  // (over the whole screen: what it does to a white window under it, and to a black one)
        const [red, green, blue] = hexToRgb(this.fillStyle), lum = (0.3 * red + 0.59 * green + 0.11 * blue) / 255, alpha = this.globalAlpha;
        one.shine = one.shine * (1 - alpha) + lum * alpha; one.light = one.light * (1 - alpha) + lum * alpha;
      };
      saw.world.runtime.on('drawn', () => { frames.push({ ...one, at: saw.world.now, crash: [...props].some(p => p.kind === 'crash' && p.burstAt < Infinity) }); one = { squares: 0, pictures: 0, shine: 1, light: 0 }; });
      try { await saw.done(); } finally { Object.assign(ctx, { fillRect, drawImage }); }
    });
    const most = frames.reduce((x, y) => (y.squares > x.squares ? y : x)), dark = Math.min(...frames.map(f => f.shine)), light = Math.max(...frames.map(f => f.light));
    const flashes = frames.filter((f, i) => i && f.light > 0.06 && f.light > frames[i - 1].light + 0.03).map(f => f.at);
    t.diagnostic(`at most ${most.squares} squares and ${Math.max(...frames.map(f => f.pictures))} pictures in one frame, ${Math.round(frames.reduce((n, f) => n + f.squares, 0) / frames.length)} on the average; ${((1 - dark) * 100).toFixed(0)} % darker at most, ${(light * 100).toFixed(0)} % lighter, ${flashes.length} flashes`);
    assert.ok(dark > 0.66, `${dark} of a white window's light is left`);
    assert.ok(light < 0.25, `${light} light over everything`);
    for (const at of flashes) assert.ok(flashes.filter(other => other >= at && other < at + 1000).length <= 3, `flashes at ${flashes}`);
    assert.ok(most.squares < 6000, `${most.squares} squares in one frame`);
  });

  // (In two halves, one moment of each in turn.)
  for (const half of [0, 1]) test(`${a} and ${b}: cut off at any moment, nothing of either stays (${half + 1} of 2)`, async () => {
    let length = 0;
    await meet(a, b, { where: ['left', 200, 'left', 620] }, async ({ world, D }) => { length = await world.until(() => D.result); });
    for (let k = 0; k < 40; k++) if ((k >> 2) % 2 === half) {
      const at = Math.round((k + 0.5) * length / 40), said = `after ${at} of ${length} ms`;
      await meet(a, b, { where: ['left', 200, 'left', 620] }, async saw => {
        const { world } = saw;
        await world.play(at);
        const mine = [...props], result = saw.D.result;
        if (k % 4 === 0) { await saw.close(); assert.equal(props.size, 0, said); return; }
        if (k % 4 === 1) { const gone = [a, b][(k >> 3) % 2]; let drop = null; for (let i = 0; !drop && i < 60; i++) try { drop = world.pickUp(gone); } catch { await world.frame(); } await world.play(60); drop(); }
        if (k % 4 === 2) world.screen.surfaces.length = 0;
        if (k % 4 === 3) world.runtime.setOnScreen([a, b][(k >> 3) % 2], false);
        await world.play(120);
        assert.deepEqual(mine.filter(p => props.has(p) && !LEFT.has(p.kind)).map(p => p.kind), [], `${said}: gone at once`);
        await world.until(() => !duelOn() && [saw.A, saw.B].every(me => me.idle || !world.runtime.inspect.cast.includes(me)), 30000);
        await world.play(4000);
        assert.deepEqual([[...props].map(p => p.kind), world.errors.map(e => e.stack ?? String(e))], [[], []], said);
        if (!result) assert.deepEqual(saw.D.result, { off: true }, said);
        for (const me of [saw.A, saw.B]) if (world.runtime.inspect.cast.includes(me)) assert.deepEqual([me.tint ?? null, me.jump, me.pose.grip ?? null, me.s], [null, 0, null, 4], `${said}: ${me.design.id}`);
      });
    }
  });
}

general('more hits left wins; as many, and it is whoever landed the last blow; and nobody did, and both bow', async () => {
  for (const [hits, last, winner] of [[[1, 2], 'ares', 'zeus'], [[2, 1], 'zeus', 'ares'], [[1, 1], 'zeus', 'zeus'], [[0.25, 0.25], 'ares', 'ares'], [[3, 3], null, null]]) {
    const { D, kneels } = await meet('ares', 'zeus', { hits, last }), said = `${hits}, the last blow ${last}`;
    assert.equal(D.result.winner?.design.id ?? null, winner, said);
    assert.equal(!!D.result.draw, !winner, said);
    assert.deepEqual([...kneels], winner ? [winner === 'ares' ? 'zeus' : 'ares'] : [], said);
  }
});

general('an evil one that loses pops and is itself again; one that wins stays as it is, and the other goes down on one knee', async () => {
  const lost = await meet('ares', 'zeus', { evil: 'zeus' });
  assert.deepEqual([lost.D.result.winner, lost.gone, !!lost.B.evil], [lost.A, true, false]);
  const won = await meet('ares', 'zeus', { evil: 'ares' });
  assert.deepEqual([won.D.result.winner, won.gone, [...won.kneels]], [won.A, false, ['zeus']]);
});

general('nobody who watches is struck', async () => {
  const { D, world, gone } = await meet('poseidon', 'ares', { fan: 'bit' });
  assert.deepEqual([D.ultra, gone, world.me('bit').alpha, world.me('bit').tint ?? null], [null, false, 1, null]);
});

general('a blow that would beat one of them, a last stand and the end of the time each bring it, once', async () => {
  let blows = 0;
  for (let seed = 0; seed < 14; seed++) {
    const [a, b] = PAIRS[seed % PAIRS.length], world = await live([a, b], { size: 4, seed: `whole:${seed}`, options: { gatherings: 'never' } });
    let burst = 0, crash = null;
    try {
      world.place(a, 'floor', 500); world.place(b, 'floor', 1000);
      await world.play(200);
      world.runtime.commands.startDuel(world.me(a), world.me(b));
      await world.until(() => duelOn());
      const D = duelOn(), left = () => D.fighters.map(me => D.f.get(me).hp);
      let lowest = Infinity;
      for (const from = world.now; !D.result && world.now - from < 60000;) {
        await world.frame();
        lowest = Math.min(lowest, ...left());
        if (lowest <= 0.01) assert.ok(D.gods.due, `${a} and ${b}, ${seed}: the crash is due as soon as one of them would be beaten`);
        const now = [...props].find(p => p.kind === 'crash');
        if (now && now !== crash) { crash = now; burst++; }
      }
      const [x, y] = left(), said = `${a} and ${b}, ${seed}: ${left()}`;
      assert.deepEqual([burst, D.ultra, lowest > 0, !!D.result.clash], [1, null, true, true], said);
      if (x !== y) assert.equal(D.result.winner, D.fighters[x > y ? 0 : 1], said);
      if (lowest <= 0.01) blows++;
      assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), [], said);
    } finally { await world.close(); }
  }
  assert.ok(blows > 0, 'at least one of them would have been beaten by the blow before it');
});

general('one is picked up while the other is high up in the air: that one comes down, and is nowhere else from one frame to the next', async () => {
  const thrown = A => [...props].some(p => p.kind === 'crash' && p.opened) && A.jump > 50;
  for (const [a, b, high] of [['ares', 'zeus', A => A.jump > 60], ['clawd', 'poseidon', A => A.jump > 60 && A.s === 4], ['zeus', 'ares', thrown], ['poseidon', 'zeus', thrown]]) await meet(a, b, {}, async ({ world, A, D }) => {
    const ground = A.y, ways = [];
    let drop = null;
    for (let i = 0; !drop && i < 1200; i++) { await world.frame(); if (high(A)) try { drop = world.pickUp(b); } catch { /* it can't be reached in this frame */ } }
    let last = A.y - A.jump;
    const up = ground - last;
    assert.ok(drop && up > 50, `${a}: up in the air, ${up}`);
    for (const until = world.now + 4000; world.now < until;) { await world.frame(); ways.push(Math.abs(A.y - A.jump - last)); last = A.y - A.jump; }
    drop();
    assert.deepEqual([D.result, last], [{ off: true }, ground], `${a}: down on the ground`);
    assert.ok(Math.max(...ways) < Math.min(45, up - 1), `${a}: ${Math.round(Math.max(...ways))} pixels in one frame, of ${Math.round(up)}`);
    await world.until(() => !duelOn() && A.idle, 30000);
  });
});

general('one that stands on the ground when the other is picked up stays there, whatever it was in the middle of', async () => {
  for (let k = 0; k < 24; k++) {
    const [a, b] = PAIRS[k % PAIRS.length], world = await live([a, b], { size: 4, seed: `left:${k}`, surfaces: TWO, options: { gatherings: 'never' } });
    try {
      world.place(a, 'left', 300); world.place(b, 'floor', 800);
      await world.play(200);
      world.runtime.commands.startDuel(world.me(a), world.me(b));
      await world.until(() => duelOn());
      await world.play(1500 + 610 * k);
      const A = world.me(a);
      let drop = null;
      for (let i = 0; !drop && i < 120; i++) { await world.frame(); try { drop = world.pickUp(b); } catch { /* not in this frame */ } }
      assert.ok(drop, `${b}, ${k}: picked up`);
      let last = A.y - A.jump, most = 0;
      for (const until = world.now + 3000; world.now < until;) { await world.frame(); if (A.alpha >= 0.5) { most = Math.max(most, last - (A.y - A.jump)); last = A.y - A.jump; } }
      drop();
      assert.ok(most < 45, `${a} and ${b}, ${k}: ${Math.round(most)} pixels up in one frame`);
      await world.until(() => !duelOn(), 30000);
      await world.until(() => A.idle, 30000);
      assert.equal(A.jump, 0, `${a}, ${k}: on the ground`);
      assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), []);
    } finally { await world.close(); }
  }
});

general('the app closes in the middle of it: nothing goes on waiting', async () => {
  for (const at of [500, 4000, 6000]) await meet('ares', 'zeus', {}, async ({ world, A, B, close }) => {
    await world.play(at);
    const over = Promise.allSettled([A.running, B.running]).then(() => 'over');
    await close();
    assert.equal(await Promise.race([over, new Promise(r => { setTimeout(r, 500, 'still waits'); })]), 'over', `closed after ${at} ms`);
  });
});

general('by itself it is only the crash and how it ends', async () => {
  const world = await live(['zeus', 'poseidon'], { size: 4, seed: 'alone' });
  try {
    world.place('zeus', 'floor', 500); world.place('poseidon', 'floor', 1000);
    await world.play(200);
    let D = null;
    world.runtime.commands.runPair(world.me('zeus'), world.me('poseidon'), async (gA, gB) => { D = await clashOnce(gA, gB); });
    const ms = await world.until(() => D, 30000);
    assert.equal(D.result.winner, world.me('zeus'));
    assert.ok(ms > 9000 && ms < 16000, `${ms} ms`);
  } finally { await world.close(); }
});
