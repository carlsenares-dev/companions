// The last weighing on a pretend desktop, including frames that never get painted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { designs, live, ids } from './lib/live.mjs';
import { scene } from './lib/ultra-bystanders.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { env, lerp, startRun, Cancelled } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { props, drawStage, drawStageFront, clearProps } = await import('../engine/stage.js');
const { cast, makeCompanion, drawCompanion, arrive, morph } = await import('../engine/companion.js');
const { initWorld, FLOOR, discoverLedges } = await import('../engine/world.js');
const { loadAbilities, ability } = await import('../engine/abilities.js');
const { duelOn } = await import('../engine/duel.js');
const { duel } = await import('../engine/fights.js');
const { lookFor, skinsFor } = await import('../engine/skins.js');
const { OUTFITS } = await import('../engine/outfits.js');
const fx = await import('../engine/particles.js');
await loadAbilities(designs);

const small = [760, 480, 3], big = [1920, 1080, 5];
const places = [[0.2, 0.74], [0.8, 0.22], [0.5, 0.51], [0.25, 0.7, 'foe'], [0.4, 0.03], [0.14, 0.98, 'god']];
const state = o => [o.s, o.alpha, o.sink, o.tint, o.rot, o.rotAround, o.jump, o.moving, o.carrier, o.pose.eyes, o.pose.armL, o.pose.armR, o.pose.legs];
const attack = id => ability(designs[id].fight.ultra);

let now = 1000;
async function weigh({ who = 'anubis', screen = small, count = 1, place = places[0], cut, remove, skin, evil,
  names, sample = () => {}, step = 32, measure = false, accept = () => true, slips } = {}) {
  const [W, H, S] = screen, [a, b, high] = place, floor = H - 37, real = Math.random;
  const shelf = { id: 'shelf', ownerId: 'win', kind: 'edge', x1: 0, x2: W, y: H * 0.25 };
  const ctx = document.createElement('canvas').getContext('2d');
  let squares = 0, most = 0, frames = [], timers = [], over = false, error, cancelled = false;
  let area = 0, peak = 0, scale = 1;
  const stack = [];
  if (measure) {
    ctx.save = () => stack.push(scale);
    ctx.restore = () => { scale = stack.pop(); };
    ctx.scale = (x, y) => { scale *= Math.abs(x * y); };
  }
  ctx.fillRect = (...box) => {
    squares++;
    assert.ok(box.every(Number.isFinite));
    area += scale * Math.abs(box[2] * box[3]);
  };
  now += 100000;
  const start = now, hits = [];
  Math.random = randomFrom(seedOf('weigh'));
  useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms) => timers.push({ cb, at: now + ms }) });
  Object.assign(env, { W, H, S, ctx });
  props.clear(); fx.clear();
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, surfaces: [shelf], floor: { x1: 0, x2: W, y: floor }, occluders: [] }) });
  function put(id, x, up) {
    const me = makeCompanion(designs[id], S);
    arrive(me, { ledge: up ? discoverLedges().find(l => l.id === shelf.id) : FLOOR, dx: x * W, rest: 'stand' });
    return me;
  }
  const me = put(who, a, high === 'god');
  const foes = Array.from({ length: names?.length ?? count }, (_, i) => put(names?.[i] ?? ['terminal', 'duck', 'clawd'][i % 3], i ? i / 9 : b, !i && high === 'foe'));
  if (skin) me.look = lookFor(me.design, skin);
  if (evil) me.evil = { until: Infinity, chased: new Set() };
  cast.splice(0, cast.length, me, ...foes);
  const old = [me, ...foes].map(state), positions = foes.map(o => [o.x, o.y, o.anchor]);
  const frame = async ms => {
    now += ms;
    for (const t of timers.filter(t => t.at <= now)) { timers.splice(timers.indexOf(t), 1); t.cb(); }
    const due = frames; frames = [];
    for (const cb of due) cb(now);
    await setImmediate();
    const scene = [...props].find(o => o.kind === 'heartscale');
    if (who === 'anubis') for (const p of props) assert.equal(p.owner, me);
    if (!over) sample(now - start, { scene, foes, me, floor });
    if (measure || !cut) {
      area = squares = 0;
      drawStage(now);
      for (const c of cast) { morph(c, now); drawCompanion(c, now); }
      drawStageFront(now); fx.draw(now);
      most = Math.max(most, squares);
      peak = Math.max(peak, area / (W * H));
    }
  };
  try {
    attack(who).ultra(startRun(me), foes, o => {
      hits.push({ index: foes.indexOf(o), at: now - start, x: o.x, y: o.y, down: !o.jump && !o.rot && !o.moving });
      return accept(o);
    }, slips).catch(e => { if (e instanceof Cancelled) cancelled = true; else error = e; }).finally(() => { over = true; });
    while (!over && now - start < (cut ?? 12000)) await frame(Math.min(step, (cut ?? 12000) - (now - start)));
    if (cut) {
      me.gen++;
      if (remove) { clearProps(me); cast.splice(cast.indexOf(me), 1); }
      await frame(16);
    }
    if (error) throw error;
    assert.ok(over);
    assert.equal(cancelled, !!cut);
    if (who === 'anubis') {
      assert.equal(props.size, 0);
      assert.deepEqual(state(me), old[0]);
      foes.forEach((o, i) => {
        if (o.gen) return; // the new run owns it
        assert.deepEqual(state(o), old[i + 1]);
        if (cut && !hits.length) assert.deepEqual([o.x, o.y, o.anchor], positions[i]);
      });
    }
    return { hits, most, peak, ms: now - start, floor };
  } finally { cast.length = 0; props.clear(); fx.clear(); useClock(null); Math.random = real; }
}

for (const screen of [small, big]) test('Both sides, close, high and at the edges on ' + screen[0], async () => {
  for (const place of places) for (const count of [1, 3, 8]) {
    let onPan = false, tossed = false, impact = false;
    const heights = new Set();
    const { ms, hits, floor } = await weigh({ screen, count, place, sample(t, { scene: s, foes, floor }) {
      const q = s.plate(s.dir);
      if (t > 3000 && t < 4000) {
        assert.ok(foes.every(o => o.moving && o.carrier.has() && Math.abs(o.x - q.x) < s.half * s.u && Math.abs(o.y - q.y) < 1));
        onPan = true;
      }
      if (t > 4400 && t < 4750) {
        heights.add(Math.round(q.y));
        assert.equal(s.quill.y, s.plate(-s.dir).y);
        assert.ok(foes.every(o => Math.abs(o.y - q.y) < 0.01));
      }
      if (s.sky && foes.every(o => o.y > 0 && o.y < s.sky.y)) tossed = true;
      if (s.crash > 0 && s.crash < 0.09) {
        assert.ok(foes.every(o => Math.abs(o.x - s.loose.x) < s.half * s.loose.size && o.y === floor));
        impact = true;
      }
    } });
    assert.ok(ms >= 7000 && ms <= 11000);
    assert.ok(heights.size >= 4, 'the pans keep rocking as the plume settles');
    assert.deepEqual([onPan, tossed, impact], [true, true, true]);
    assert.deepEqual(hits.map(h => h.index), Array.from({ length: count }, (_, i) => i));
    assert.ok(hits.every(h => h.at === hits[0].at && h.at > ms * 0.6 && h.at < ms * 0.72 && h.y === floor && h.down));
  }
});

test('Passengers reach the pan in the order they stood, even coming in from opposite sides', async () => {
  let order;
  await weigh({ count: 3, sample(t, { foes }) {
    if (t <= 1200) order = [...foes].sort((a, b) => a.x - b.x);
    if (t > 1200 && t <= 1920) assert.ok(order[0].x < order[1].x && order[1].x < order[2].x);
  } });
});

test('The empty pan hits the vacated spot and springs back up, even on a window or at an edge', async () => {
  for (const place of places) {
    let at, bottom, rising;
    const { hits, ms } = await weigh({ place, step: 10, slips(foe, before) {
      assert.equal(at, undefined);
      assert.ok(before >= 470 && before <= 480);
      at = { x: foe.x, y: foe.y };
      foe.x = 340;
      return at;
    }, sample(t, { scene, foes: [foe] }) {
      if (!at) return;
      assert.equal(foe.x, 340);
      assert.ok(!scene.crash && !scene.record && !foe.carrier);
      const { x, y, size } = scene.loose;
      if (t === 1210) bottom = { x, y: y + 15 * size };
      if (t === 1340) rising = y < at.y - 80;
    } });
    assert.ok(Math.hypot(bottom.x - at.x, bottom.y - at.y) < 0.01);
    assert.ok(rising && ms < 2410);
    assert.deepEqual(hits, []);
  }
});

// How many of nine by nine points on somebody lie under the pan.
function covered({ half, loose: { x, y, size, angle = 0 } }, { l, r, t, b }) {
  const c = Math.cos(angle), s = Math.sin(angle);
  let n = 0;
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    const dx = (lerp(l, r, i / 8) - x) / size, dy = (lerp(t, b, j / 8) - y) / size, v = dy * c - dx * s;
    if (v >= 0 && v < 15 && Math.abs(dx * c + dy * s) <= half * Math.sqrt(1 - (v / 15) ** 2)) n++;
  }
  return n;
}

test('A god who leaps aside on a window is never behind the falling pan', async () => {
  const [width, height, size] = [1600, 900, 4];
  for (const id of ['ares', 'aphrodite']) for (const [y, narrow] of [[0.2], [0.3], [0.45], [0.45, true], [0.6]]) {
    const surfaces = [{ id: 'shelf', kind: 'edge', x1: width * (narrow ? 0.5 : 0.06), x2: width * 0.94, y: y * height }];
    const world = await live(['anubis', id], { width, height, size, surfaces, options: { gatherings: 'never' } });
    try {
      const [a, z] = ['anubis', id].map(world.me);
      const stand = () => { world.place('anubis', narrow ? 'floor' : 'shelf', 0.35 * width); world.place(id, 'shelf', 0.65 * width); };
      stand();
      await world.play(250);
      world.runtime.commands.startDuel(a, z);
      await world.until(() => duelOn()?.endAt < Infinity);
      const D = duelOn();
      for (const f of D.f.values()) f.calm = true;
      await world.until(() => [...D.f.values()].every(o => !o.attack && !o.hurt && !o.heldBy && o.me.anchor && !o.me.moving));
      stand();
      D.f.get(a).hp = 2;
      D.f.get(z).hp = 3;
      D.gods.tries = true;
      D.endAt = world.now;
      let falls = 0, behind = 0;
      await world.until(() => {
        const s = [...props].find(o => o.kind === 'heartscale');
        if (!s?.loose || !D.ultra.claimed.has(z)) return falls && !s;
        // The wide picture is the pan's. Here it's only looked for in front of the companions.
        const { ctx } = env;
        let front = false;
        env.ctx = document.createElement('canvas').getContext('2d');
        env.ctx.drawImage = pic => { front ||= pic.width === 2 * s.half + 1; };
        try { s.drawFront(); } finally { env.ctx = ctx; }
        if (!front) { behind++; return false; }
        falls++;
        const n = covered(s, z.bbox);
        assert.ok(n <= 4, `${id} at ${y}: ${n} of 81 under the pan ${Math.round(s.t - 1210)} ms from the blow`);
        return false;
      }, 40000);
      assert.ok(falls > 20 && behind > 5, 'up behind everybody, down in front');
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('A blow that is turned away springs the pan off over the head and out of sight', async () => {
  for (const screen of [small, big]) for (const place of places) {
    let first, last, high = Infinity;
    const { hits, ms } = await weigh({ screen, place, step: 16, accept: () => false, sample(t, { scene, foes: [foe] }) {
      if (t < 6100) return;
      assert.ok(!scene.crash && !scene.record && !scene.shadow);
      assert.ok(scene.loose, 'the pan is still there after the blow');
      const { x, y, size, angle } = scene.loose, side = scene.half * size * Math.abs(Math.sin(angle));
      first ??= { x: x - foe.x, bottom: y + 15 * size, head: foe.y - (foe.shape.bh + foe.shape.leg) * foe.s };
      assert.ok(y <= high, 'only ever up');
      high = y;
      last = y + side + 15 * size * Math.max(0, Math.cos(angle));
    } });
    assert.equal(hits.length, 1);
    assert.ok(first.bottom <= first.head && first.bottom > first.head - 40 && Math.abs(first.x) < 1, JSON.stringify(first));
    assert.ok(last < 0 && ms < 6620, JSON.stringify({ last, ms }));
  }
});

test('The scales and feather follow the active canvas when it changes between frames', async () => {
  let back = 0, front = 0;
  await weigh({ sample(ms, { scene }) {
    if (ms !== 3200) return;
    const previous = env.ctx;
    try {
      env.ctx = document.createElement('canvas').getContext('2d');
      env.ctx.drawImage = () => back++;
      scene.draw();
      env.ctx.drawImage = () => front++;
      scene.drawFront();
    } finally { env.ctx = previous; }
  } });
  assert.ok(back >= 7 && front >= 1);
});

test('At sixty cuts and on either side of taking, letting go and landing, even if his props go first', async () => {
  const cuts = Array.from({ length: 60 }, (_, i) => 16 + i * 160);
  for (const at of [1210, 5100, 5130, 5970, 6100, 7350, 7450]) cuts.push(at - 1, at, at + 1);
  for (const [i, cut] of cuts.entries()) {
    const { hits } = await weigh({ count: [1, 3, 8][i % 3], cut, remove: i % 2, place: places[i % places.length] });
    assert.equal(hits.length, cut < 6100 ? 0 : [1, 3, 8][i % 3]);
  }
});

test('In a duel all the passengers take the blow together without stepping or walking away first', async () => {
  await scene('anubis', async ({ world, D, B, C, E }) => {
    const looks = new Set(), turns = new Set();
    await world.until(() => {
      const s = [...props].find(o => o.kind === 'heartscale');
      if (s?.t >= 1210 && s.t < 6100) {
        for (const o of [B, C, E]) assert.ok(D.ultra.claimed.has(o), o.design.id + ' still in awe');
      }
      if (s?.t > 2700 && s.t < 4600) {
        const eye = s.quill.y < B.y - 0.18 * s.H ? 'up' : s.dir > 0 ? 'left' : 'right';
        looks.add(eye);
        for (const o of [B, C, E]) {
          assert.ok(o.carrier?.has() && !o.anchor && !o.jump);
          assert.deepEqual([o.pose.eyes, o.pose.armL, o.pose.armR], [eye, 'side', 'side']);
        }
      }
      for (const o of [B, C, E]) if (Math.abs(o.rot) > 5) turns.add(o);
      return D.ultra.struck.size === 3;
    }, 7000);
    assert.equal(looks.size, 2);
    assert.equal(turns.size, 3);
    const x = B.x;
    // The duel starts its own knockback after the first 140 ms.
    await world.play(80);
    assert.ok(Math.abs(B.x - x) < B.s);
    await world.play(970);
    for (const spectator of [C, E]) assert.equal(spectator.alpha, 0, spectator.design.id);
  });
});

test('Bit and Byte land before sitting and Byte leaps back to help Bit up', async () => {
  const world = await live(['anubis', 'bit', 'byte'], { storage: new Map([['gods.wins', '4']]), options: { gatherings: 'never' } });
  try {
    const [god, bit, byte] = ['anubis', 'bit', 'byte'].map(world.me);
    world.place('anubis', 'floor', 740);
    world.place('bit', 'floor', 930);
    world.place('byte', 'floor', 310);
    await world.play(250);
    world.runtime.commands.startDuel(god, bit);
    await world.until(duelOn);
    const D = duelOn(), seated = new Set();
    Object.assign(D.favor, { pair: null, help: true, big: true });
    await world.until(() => Number.isFinite(D.endAt));
    D.endAt = world.now;
    let leapt = false;
    await world.until(() => {
      if (!D.ultra?.struck.has(byte)) return false;
      for (const o of [bit, byte]) if (o.pose.sit) {
        assert.ok(o.anchor && !o.jump);
        seated.add(o);
      }
      leapt ||= !D.ultra.on && byte.jump > 40;
      return D.help.up;
    }, 30000);
    assert.equal(seated.size, 2);
    assert.ok(leapt && bit.anchor && byte.anchor && Math.abs(byte.x - bit.x) < 110);
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
});

test('The wings and verdict follow an accepted blow, even if it is only the last passenger', async () => {
  for (const yes of [false, true]) {
    let asked = 0, wings = false, verdict = false;
    const { hits } = await weigh({ count: 3, accept(o) {
      const s = [...props].find(o => o.kind === 'heartscale');
      assert.ok(!o.carrier && !s.crash && !s.record);
      return ++asked === 3 && yes;
    }, sample(t, { scene }) {
      wings ||= !!scene.crash;
      verdict ||= !!scene.record;
    } });
    assert.deepEqual([hits.map(h => h.index), wings, verdict], [[0, 1, 2], yes, yes]);
  }
});

for (const evil of [null, 'anubis', 'zeus']) test('No knockout while the pan carries Zeus, evil ' + evil, async () => {
  const world = await live(['anubis', 'zeus'], { alive: !!evil, surfaces: [], options: { gatherings: 'never' } });
  try {
    const [a, z] = ['anubis', 'zeus'].map(world.me);
    world.place('anubis', 'floor', 520);
    world.place('zeus', 'floor', 970);
    await world.play(250);
    if (evil) world.me(evil).evil = { until: Infinity, chased: new Set() };
    world.runtime.commands.startDuel(a, z);
    await world.until(() => duelOn()?.endAt < Infinity);
    const D = duelOn(), f = D.f.get(z);
    for (const fighter of D.f.values()) fighter.calm = true;
    await world.until(() => [...D.f.values()].every(o => !o.attack && !o.hurt && !o.heldBy && o.me.anchor && !o.me.moving));
    D.f.get(a).hp = 3;
    f.hp = 2;
    D.gods.tries = false;
    D.endAt = world.now;
    let carried = 0, sat = false, popped = false;
    await world.until(() => {
      if (D.ultra?.by === a && z.carrier?.has()) {
        carried++;
        assert.ok(!D.ultra.struck.has(z) && !f.down && !z.pose.sit && z.alpha === 1);
      }
      sat ||= !!(z.pose.sit && z.anchor && f.down);
      popped ||= !!D.result && z.alpha === 0;
      return D.result && !duelOn();
    }, 35000);
    assert.ok(carried > 200 && D.result.winner === a);
    assert.deepEqual([sat, popped], [evil !== 'zeus', evil === 'zeus']);
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
});

test('A spectator with another run is never moved again, even if the duel declines its strike', async () => {
  for (const leaves of [800, 1400, 3550, 5550, 6000]) {
    let gone;
    const { hits } = await weigh({ count: 3, accept: o => o !== gone, sample(t, { foes }) {
      if (t < leaves) return;
      if (!gone) {
        gone = foes[1]; startRun(gone);
        Object.assign(gone, { x: 93, y: 170, moving: false, rot: 0.7, alpha: 0.8 });
        gone.pose.eyes = 'closed';
      }
      assert.deepEqual([gone.x, gone.y, gone.moving, gone.rot, gone.alpha, gone.pose.eyes], [93, 170, false, 0.7, 0.8, 'closed']);
    } });
    assert.equal(hits.length, 3);
  }
});

test('The plume launches every shape through the night door with hats and crests', async t => {
  let tried = 0;
  for (let i = 0; i < ids.length; i += 8) {
    await weigh({ names: ids.slice(i, i + 8), step: 160, sample(ms, { foes, scene }) {
      if (ms !== 5440) return;
      for (const o of foes) {
        const { look, outfit } = o;
        const check = () => {
          drawCompanion(o, now);
          const { sky, half, u } = scene, w = (half + 8) * u;
          assert.ok(o.bbox.b < sky.y && o.bbox.l > sky.x - w && o.bbox.r < sky.x + w, o.design.id + ' still visible');
          tried++;
        };
        for (const head of Object.keys(OUTFITS.head)) for (const body of Object.keys(OUTFITS.body)) {
          o.outfit = { head, body }; check();
        }
        o.outfit = outfit;
        for (const skin of skinsFor(o.design)) {
          o.look = lookFor(o.design, typeof skin === 'string' ? skin : skin.id ?? skin.key); check();
        }
        o.look = look;
      }
    } });
  }
  assert.ok(tried > ids.length);
  t.diagnostic(tried + ' looks');
});

test('Its cost beside the storm, with one and eight, and his other looks', async t => {
  for (const options of [{ count: 0 }, { evil: true }, ...Object.keys(designs.anubis.skins).map(skin => ({ skin }))]) await weigh(options);
  for (const count of [1, 8]) for (const who of ['anubis', 'ares']) {
    const { most, peak } = await weigh({ who, count, screen: [1920, 1080, 4], step: 16, measure: true });
    t.diagnostic(who + ' vs ' + count + ', at most ' + most + ' fillRect calls, area ' + peak.toFixed(2) + ' screens');
    if (who === 'anubis') assert.ok(most < 4000 && peak < 3);
  }
});

test('Against an ordinary opponent the last exchange is for Anubis to end, on any roll', async () => {
  for (const roll of [0.05, 0.5, 0.95]) {
    const w = await live(['anubis', 'bit'], { options: { gatherings: 'never' } });
    try {
      w.place('anubis', 'floor', 520); w.place('bit', 'floor', 920);
      await w.play(200);
      const god = w.me('anubis'), other = w.me('bit');
      w.runtime.commands.runPair(god, other, (a, b) => {
        const real = Math.random;
        Math.random = () => roll;
        try { return duel(a, b); } finally { Math.random = real; }
      });
      await w.until(duelOn);
      const D = duelOn();
      assert.equal(D.favor?.god, god);
      assert.equal(D.favor.winner, god);
      assert.equal(D.f.get(god).ultra, 'heartscale');
    } finally { await w.close(); }
  }
});
