// The long way round on a pretend screen. Count the same paint calls for Ares and Hermes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { live, designs, ids } from './lib/live.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { env, Cancelled, startRun } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { duelOn } = await import('../engine/duel.js');
const { duel } = await import('../engine/fights.js');
const { cast, makeCompanion, drawCompanion, morph, arrive, snapShape, rigOf } = await import('../engine/companion.js');
const { props, drawStage, drawStageFront, clearProps } = await import('../engine/stage.js');
const { lookFor, skinsFor } = await import('../engine/skins.js');
const { OUTFITS } = await import('../engine/outfits.js');
const { parcelTop, parcelRoll } = await import('../engine/abilities/express.js');
const { FLOOR, initWorld } = await import('../engine/world.js');
const fx = await import('../engine/particles.js');
await loadAbilities(designs);

const small = [760, 480, 3], big = [1920, 1080, 5];
const places = { left: [0.2, 0.8], right: [0.8, 0.2], close: [0.45, 0.50], above: [0.4, 0.4, 'foe'], below: [0.7, 0.35, 'me'], west: [0.55, 0.02], east: [0.2, 0.98] };
const crowd = ['terminal', 'clawd', 'duck', 'cerberus', 'bit', 'ghost', 'fox', 'cat'];
const state = c => {
  const { x, y, alpha, tint, rot, rotAround, jump, bob, moving, sink, anchor, s, view, face } = c;
  return { x, y, alpha, tint, rot, rotAround, jump, bob, moving, sink, anchor, s, view, face, pose: { ...c.pose }, shape: { ...c.shape }, target: { ...c.target } };
};

let now = 0;
async function play({ who = 'hermes', screen = small, place = 'left', count = 1, cut = Infinity, remove = false, skin, reject = false, change, step = 32 }) {
  const [W, H, S] = screen, [a, b, up] = places[place], floor = H - 31, random = Math.random;
  Math.random = randomFrom(seedOf('delivery'));
  const ctx = document.createElement('canvas').getContext('2d');
  Object.assign(env, { ctx, S, W, H });
  const calls = { rects: 0, pictures: 0 }, peak = { rects: 0, pictures: 0 };
  const saved = [];
  ctx.save = () => saved.push(ctx.globalAlpha);
  ctx.restore = () => { assert.ok(saved.length); ctx.globalAlpha = saved.pop(); };
  ctx.fillRect = (...nums) => {
    assert.ok(nums.every(Number.isFinite) && ctx.globalAlpha >= 0 && ctx.globalAlpha <= 1);
    if (ctx.fillStyle === '#27386D' && now - start > 7600) signed = true;
    if (nums[2] >= W && nums[3] >= floor && who === 'hermes') assert.ok(ctx.globalAlpha <= 1 / 3);
    calls.rects++;
  };
  ctx.drawImage = (image, ...nums) => { assert.ok(image.width && image.height && nums.every(Number.isFinite)); calls.pictures++; };
  let frames = [], timers = [], over = false, error, hidden = false, signed = false;
  const late = [], lost = e => late.push(String(e)), strikes = [], lifted = new Set();
  now += 100000;
  const start = now;
  useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms = 0) => timers.push([now + ms, cb]) });
  process.on('unhandledRejection', lost);
  try {
    props.clear(); fx.clear();
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { x1: 0, x2: W, y: floor }, surfaces: [], occluders: [] }) });
    const window = { kind: 'edge', id: 'high', geom: () => ({ x1: 0, x2: W, y: Math.round(H * 0.24) }) };
    function stand(id, at, high) {
      const me = makeCompanion(designs[id], S);
      arrive(me, { ledge: high ? window : FLOOR, dx: at * W, rest: 'stand' }); snapShape(me);
      return me;
    }
    const me = stand(who, a, up === 'me'), foes = crowd.slice(0, count).map((id, i) => stand(id, i ? i / 9 : b, !i && up === 'foe'));
    if (skin) me.look = lookFor(me.design, skin);
    cast.splice(0, cast.length, me, ...foes);
    const all = [...cast], before = all.map(state);
    const strike = foe => {
      strikes.push([foes.indexOf(foe), now - start]);
      if (who === 'hermes' && !change) assert.deepEqual(state(foe), before[foes.indexOf(foe) + 1]);
      return !reject;
    };
    ability(me.design.fight.ultra).ultra(startRun(me), foes, strike).then(() => { over = true; }, e => { error = e; over = true; });
    async function frame(ms) {
      now += ms;
      for (const [at, cb] of timers.splice(0)) if (now >= at) cb(); else timers.push([at, cb]);
      for (const cb of frames.splice(0)) cb(now);
      await setImmediate();
      for (const c of cast) morph(c, now);
      change?.(now - start, foes);
      calls.rects = calls.pictures = 0;
      if (who === 'hermes') for (const p of props) assert.equal(p.owner, me);
      drawStage(now);
      for (const c of cast) drawCompanion(c, now);
      drawStageFront(now); fx.draw(now);
      assert.equal(saved.length, 0);
      if (calls.rects > peak.rects) Object.assign(peak, calls);
      hidden ||= !me.alpha;
      for (const foe of foes) if (foe.y < before[all.indexOf(foe)].y - 10) lifted.add(foe);
    }
    while (!over && now - start < Math.min(cut, 15000)) await frame(Math.min(step, cut - (now - start)));
    const duration = now - start;
    if (Number.isFinite(cut)) {
      if (remove) { cast.shift(); clearProps(me); }
      startRun(me);
      await frame(16);
      assert.ok(error instanceof Cancelled, String(error));
    } else if (error) throw error;
    assert.ok(over);
    if (who === 'hermes') {
      assert.equal(props.size, 0);
      assert.deepEqual(state(me), before[0]);
      if (!change) assert.deepEqual(all.map(state), before);
      await frame(4000);
      assert.deepEqual([props.size, fx.count(), frames.length, late], [0, 0, 0, []]);
    }
    return { duration, strikes, peak, hidden, lifted, signed };
  } finally {
    useClock(null); Math.random = random; process.off('unhandledRejection', lost);
    cast.length = 0; props.clear(); fx.clear();
  }
}

for (const screen of [small, big]) for (const place of Object.keys(places)) {
  test(`${screen[0]} wide, ${place}: all deliveries at once and everyone back on their feet`, async () => {
    for (const count of [1, 3, 8]) {
      const { duration, strikes, hidden, lifted } = await play({ screen, count, place });
      assert.ok(hidden && duration >= 7000 && duration <= 11000);
      assert.equal(lifted.size, count);
      assert.ok(strikes[0][1] / duration > 0.60 && strikes[0][1] / duration < 0.73);
      assert.deepEqual(strikes, Array.from({ length: count }, (_, i) => [i, strikes[0][1]]));
    }
  });
}

test('cut short, including removal before the next frame and both sides of each change', async () => {
  const edges = [280, 920, 960, 1400, 3100, 3300, 3450, 3560, 4030, 4850, 5310, 5390, 5830, 6000, 6410, 6860, 7490, 7800, 9050];
  const times = [...Array.from({ length: 60 }, (_, i) => Math.round(9200 * (i + 0.5) / 60)), ...edges.flatMap(t => [t - 1, t, t + 1])];
  for (const [i, cut] of times.entries()) {
    const { strikes } = await play({ count: 3, cut, remove: !!(i % 2), step: 97 });
    assert.equal(strikes.length, cut < 6410 ? 0 : 3, `at ${cut}`);
  }
});

test('only an accepted delivery leaves a signature after the knockout', async () => {
  for (const reject of [false, true]) {
    const { signed } = await play({ reject, change(ms, [foe]) { if (ms > 7000) foe.alpha = 0; } });
    assert.equal(signed, !reject);
  }
});

test('a bystander leaving in midair', async () => {
  for (const at of [2400, 5300, 6180, 6900]) {
    let own;
    const { strikes } = await play({ count: 3, change(ms, [, foe]) {
      if (ms < at) return;
      if (!own) {
        startRun(foe);
        Object.assign(foe, { x: 118, y: 170, rot: 0.2, jump: 3, moving: false, tint: () => '#123456' });
        foe.pose.eyes = 'left'; own = state(foe);
      }
      assert.deepEqual(state(foe), own);
    } });
    assert.equal(strikes.length, 3);
  }
});

test('the herald changes colors, and can even have an empty round', async () => {
  await play({ count: 0 });
  for (const skin of Object.keys(designs.hermes.skins)) await play({ skin, step: 64 });
});

test('the parcel stops above the highest row, including crests, hats and ears', t => {
  let count = 0;
  for (const id of ids) {
    const design = designs[id], foe = makeCompanion(design, 4);
    Object.assign(foe, { y: 430, jump: 14, bob: 1 });
    const check = () => {
      foe.rig = rigOf(foe, now);
      const top = parcelTop(foe);
      assert.ok(Number.isFinite(top) && foe.rig.px.every(([, r]) => top <= 417 + r * foe.s), id);
      count++;
    };
    for (const head of Object.keys(OUTFITS.head)) for (const body of Object.keys(OUTFITS.body)) {
      foe.outfit = { head, body }; check();
    }
    foe.outfit = { head: 'none', body: 'none' };
    for (const skin of skinsFor(design)) {
      foe.look = lookFor(design, typeof skin === 'string' ? skin : skin.id ?? skin.key);
      check();
    }
  }
  t.diagnostic(`${count} looks`);
});

test('the answering parcel clears the floor and rolls under a high sill', () => {
  for (const dir of [-1, 1]) for (const size of [8, 19]) {
    const floor = 56 * size;
    for (let y = size; y <= floor; y++) {
      const tilt = parcelRoll(y, size, dir);
      for (const x of [-24, 0]) for (const row of [-23, 0]) {
        const height = y + size * (dir * x * Math.sin(tilt) + row * Math.cos(tilt));
        assert.ok(height >= 0 && height <= floor);
      }
    }
  }
});

test('peak screen calls for the same cast and clock', async t => {
  for (const count of [1, 8]) for (const who of ['hermes', 'ares']) {
    const { peak } = await play({ who, count, screen: big, step: 16 });
    t.diagnostic(`${who} against ${count}: ${peak.rects} fillRect and ${peak.pictures} drawImage at peak`);
    if (who === 'hermes') assert.ok(peak.rects < 6000);
  }
});

test('the duel favors Hermes against an ordinary opponent', async () => {
  const world = await live(['hermes', 'bit']);
  try {
    const god = world.me('hermes'), other = world.me('bit');
    world.place('hermes', 'floor', 350); world.place('bit', 'floor', 910);
    await world.play(200);
    world.runtime.commands.runPair(god, other, (a, b) => {
      const random = Math.random;
      Math.random = () => 0.5;
      try { return duel(a, b); } finally { Math.random = random; }
    });
    await world.until(() => !!duelOn(), 2000);
    assert.equal(duelOn().favor?.god, god);
    assert.equal(duelOn().favor.winner, god);
  } finally { await world.close(); }
});
