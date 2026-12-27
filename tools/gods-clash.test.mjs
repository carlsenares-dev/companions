// Two gods in a duel (engine/fights.js: clashOfGods, engine/abilities/godsclash.js): once, before it's decided, the one that is going to lose lets
// its big attack loose at the other, whose own goes right through it and strikes the one that began. That one goes down on one knee.
//   node --test tools/gods-clash.test.mjs
//   node tools/gods-clash.test.mjs --pair=ares,zeus       (only those two, both ways round; --pair=none: only what isn't about a pair)
//   node tools/gods-clash.test.mjs --pair=ares,zeus --only=1      (only when the first of them wins; 2: the second)
import assert from 'node:assert/strict';
import test from 'node:test';
import { live, designs } from './lib/live.mjs';

const { duelOn } = await import('../engine/duel.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { watch, clashOnce } = await import('../engine/fights.js');
const { props } = await import('../engine/stage.js');
const { env } = await import('../engine/core.js');
const { hexToRgb } = await import('../engine/color.js');
const { breaks } = await import('../engine/abilities/skyspear.js');
await loadAbilities(designs);

const told = name => process.argv.find(one => one.startsWith(`--${name}=`))?.slice(name.length + 3);
const CAN = ['ares', 'zeus', 'poseidon', 'clawd', 'aphrodite', 'apollo', 'artemis'], asked = told('pair'), only = asked?.split(','), way = Number(told('only') ?? 0);
const attackOf = id => ability(designs[id].fight.ultra);
const PAIRS = CAN.flatMap((a, i) => CAN.slice(i + 1).map(b => [a, b]));
// (The first of each wins, so the second one goes first.)
const THESE = [...PAIRS, ...more].filter(([a, b]) => !only || (only.includes(a) && only.includes(b))).flatMap(([a, b]) => [[a, b], [b, a]].filter((_, i) => !way || way === i + 1));
const LEFT = new Set(['cracks', 'shockwave', 'ripple', 'flash', 'splash', 'scorch']);        // (marks that fade by themselves in a moment, as after every attack)
const LARGE = new Set(['storm', 'greatSpear', 'burningSpear', 'sky', 'sea', 'ultracode', 'heartquake', 'sunwheel', 'moonbow', 'moonrolls']);
const scenery = () => [...props].filter(p => LARGE.has(p.kind) && (p.moonSize ?? env.H) >= env.H / 2);
const HEADS = new Set(['thrownSpear', 'bolt', 'horse', 'giant', 'heartTip', 'flyingSun', 'silverarrow']);                               // and the head of each that answers
const TWO = [{ id: 'left', kind: 'edge', x1: 60, x2: 760, y: 330 }, { id: 'right', kind: 'edge', x1: 860, x2: 1540, y: 520 }];
const SMALL = { width: 760, height: 480, size: 3, surfaces: [{ id: 'left', kind: 'edge', x1: 30, x2: 330, y: 210 }] };

// The two in a duel that is as good as over: with so many hits left each, and time up. What their attacks know of each other is only listened to.
async function meet(a, b, { hits = [2, 1], last = null, where = ['floor', 500, 'floor', 1000], evil = null, fan = null, ...options } = {}, run = null) {
  const world = await live([a, b, ...(fan ? [fan] : [])], { surfaces: TWO, size: 4, seed: `clash:${a}:${b}`, options: { gatherings: 'never' }, alive: !!evil, ...options });   // (where nobody lives a life of its own, an evil one is itself again at once)
  const [A, B] = [a, b].map(world.me), saw = { world, A, B, D: null, touches: [], hits: [], order: [], down: false, gone: false, kneels: new Set(), steps: 0, errors: [] }, real = new Map();
  const { clash } = attackOf(a).meets, { meeting } = clash;
  clash.meeting = () => {
    Object.assign(saw, { before: saw.D.hits, hp: saw.D.f.get(A).hp });
    const M = saw.M = meeting(), { touch } = M.from, { until } = M.hold;
    M.from.touch = way => { const { x, y } = M.from, head = [...props].find(p => HEADS.has(p.kind))?.head; touch(way); saw.touches.push({ at: world.now, x, y, head, large: scenery().map(p => p.kind), counted: saw.D.hits - saw.before, over: (saw.A.y - saw.A.jump - y) / saw.A.s, tall: saw.A.shape.bh + saw.A.shape.leg }); };
    M.hold.until = (g, ...rest) => { saw.held = world.now; return until(g, ...rest); };
    return M;
  };
  for (const id of [a, b]) {
    const it = attackOf(id), { ultra, comes, through } = it;
    real.set(it, { ultra, comes, through });
    it.ultra = () => { throw new Error(`${id}: an ultra as against anybody`); };
    it.comes = (g, ...rest) => { saw.order.push(id); saw.began = world.now; return comes(g, ...rest); };
    it.through = (g, from, foe, hit) => {
      saw.order.push(id);
      return through(g, from, foe, (at, way) => { const b = foe.bbox, up = foe.y - foe.jump - foe.hit.y, on = foe.x - foe.hit.x; saw.hits.push({ at: world.now, stands: !!foe.anchor, ...at, way, box: { l: b.l + on, r: b.r + on, t: b.t + up, b: b.b + up }, foe: foe.design.id, x0: foe.x }); hit(at, way); });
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
      const before = [A, B].map(me => ({ x: me.x, y: me.y - me.jump }));
      await world.frame();
      saw.down ||= [A, B].some(me => D.f.get(me).down); saw.gone ||= !!saw.M && [A, B].some(me => me.alpha < 0.5);
      if (saw.M && !D.result) {
        const large = new Set(scenery().map(p => p.owner.design.id));
        if (large.size > 1 || (saw.M.touched && large.size)) saw.scenes ??= `${[...large]} at ${world.now - saw.began}`;
        for (const p of props) if (!p.owner && !p.ledge) saw.nobodys ??= p.kind;
        const head = saw.M.touched && !saw.M.blow && [...props].find(p => HEADS.has(p.kind))?.head;
        if (head) saw.low = Math.max(saw.low ?? -Infinity, head.y - Math.max(A.y, B.y - B.jump));
        if (saw.M.touched) [A, B].forEach((me, i) => { saw.steps = Math.max(saw.steps, Math.hypot(me.x - before[i].x, me.y - me.jump - before[i].y)); });
      }
      for (const { kind, owner, k } of props) if (kind === 'knee' && k === 1 && !owner.jump && owner.shape.leg === 0) { saw.kneels.add(owner.design.id); saw.kneltAlpha = owner.alpha; }
      const pool = saw.M?.touched && [...props].find(p => p.kind === 'pool');
      if (pool) saw.pool = { x: pool.x, y: pool.y, r: pool.r * pool.owner.s, on: pool.owner.anchor?.ledge.geom() };
      if (D.result) saw.ended ??= world.now;
      if (world.now - saw.ended < 1500 && A.pose.armL === 'up' && A.pose.armR === 'up') saw.cheers = true;
      if ([...props].some(p => p.kind === 'glow')) { saw.glowed = world.now; saw.glows = [...props].find(p => p.kind === 'glow').owner.design.id; }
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
    clash.meeting = meeting;
    for (const [it, was] of real) Object.assign(it, was);
    if (!saw.closed) await world.close();
  }
}
const PLACES = {
  'left and right on the floor': ['floor', 500, 'floor', 1000], 'the other way round': ['floor', 1100, 'floor', 420], 'side by side': ['floor', 700, 'floor', 790],
  'the one that goes first high above': ['floor', 900, 'left', 500], 'the one that answers high above': ['left', 500, 'floor', 900], 'on two windows': ['left', 300, 'right', 1200], 'both at the edge': ['floor', 60, 'floor', 190],
  'a small screen': ['floor', 200, 'floor', 520, SMALL], 'a small screen, one on a window': ['left', 200, 'floor', 430, SMALL], 'a small screen, side by side': ['floor', 700, 'floor', 640, SMALL],
};

const general = only && asked !== 'none' ? test.skip : test;                                // (what isn't about a pair, when only a pair was asked for)

test('every one of them can go first and can answer', () => { for (const id of CAN) for (const what of ['ultra', 'comes', 'through', 'meets']) assert.ok(attackOf(id)[what], `${id}: ${what}`); });

for (const [a, b] of THESE) {
  test(`${a} against ${b}, who goes first: ${b}'s attack breaks at ${a}'s, which strikes ${b}, wherever they stand`, async t => {
    const lands = [];
    for (const [said, [p, x, q, y, more]] of Object.entries(PLACES)) {
      const saw = await meet(a, b, { where: [p, x, q, y], ...more }), { D, touches: [touch], hits: [hit] } = saw, S = more?.size ?? 4;
      assert.deepEqual(saw.order, [b, a], `${said}: who goes first`);
      assert.deepEqual([saw.touches.length, saw.hits.length, D.hits - saw.before], [1, 1, 1], `${said}: one touch and one hit`);
      assert.ok(saw.hits[0].stands, `${said}: also up in the air it is over some ground, where the blow leaves its marks`);
      assert.deepEqual([touch.counted, D.f.get(saw.A).hp], [0, saw.hp], `${said}: the first one strikes nobody`);
      assert.ok(touch.head && Math.hypot(touch.head.x - touch.x, touch.head.y - touch.y) < 2 * S, `${said}: they really touch: ${JSON.stringify(touch)}`);
      assert.ok(touch.over > 0 && touch.over < touch.tall * 1.3, `${said}: right before the other one's body, ${touch.over} over its feet`);
      assert.ok(saw.low <= 0, `${said}: ${saw.low} pixels below them on its way`);
      assert.deepEqual(touch.large, [], `${said}: what was large of it goes in that same frame`);
      assert.equal(saw.scenes, undefined, `${said}: two at once, or one after they've touched`);
      assert.equal(saw.nobodys, undefined, `${said}: everything belongs to one of them`);
      assert.ok(touch.at - saw.held >= 400 && touch.at - saw.held <= 1200, `${said}: held for ${touch.at - saw.held} ms`);
      assert.ok(hit.at - touch.at >= 250, `${said}: ${hit.at - touch.at} ms between them`);
      assert.equal(hit.foe, b);
      assert.ok(hit.x >= hit.box.l && hit.x <= hit.box.r && hit.y >= hit.box.t && hit.y <= hit.box.b, `${said}: on its body: ${JSON.stringify(hit)}`);
      assert.deepEqual([D.ultra, D.result.winner, D.result.loser, saw.down, saw.gone, [...saw.kneels], saw.glows], [null, saw.A, saw.B, false, false, [b], a], said);
      assert.ok(saw.glowed - saw.began < 13000, `${said}: ${saw.glowed - saw.began} ms until the glow is over`);
      assert.ok(saw.steps < 60, `${said}: ${saw.steps} pixels in one frame`);
      lands.push(saw.held - saw.began);
      t.diagnostic(`${said}: held after ${saw.held - saw.began} ms for ${touch.at - saw.held}, hit ${hit.at - touch.at} later, over after ${saw.glowed - saw.began}`);
    }
    for (const ms of lands) assert.ok(Math.abs(ms - attackOf(b).meets.lands) < 500, `${b} says ${attackOf(b).meets.lands} ms, it was ${lands}`);
  });

  test(`${a} against ${b}: never darker than by a third, no more than three bright flashes a second, and not too much to paint`, async t => {
    const frames = [];
    await meet(a, b, { width: 1920, height: 1080 }, async saw => {
      const { ctx } = env, { fillRect, drawImage } = ctx, none = () => ({ squares: 0, pictures: 0, shine: 1, light: 0 });
      let one = none();
      ctx.drawImage = function (...at) { one.pictures++; return drawImage.apply(this, at); };
      ctx.fillRect = function (x, y, w, h) {
        one.squares++;
        if (x > 0 || y > 0 || w < env.W || h < env.H) return;                                  // (over the whole screen: what it does to a white window under it, and to a black one)
        const [red, green, blue] = hexToRgb(this.fillStyle), lum = (0.3 * red + 0.59 * green + 0.11 * blue) / 255, alpha = this.globalAlpha;
        one.shine = one.shine * (1 - alpha) + lum * alpha; one.light = one.light * (1 - alpha) + lum * alpha;
      };
      saw.world.runtime.on('drawn', () => { frames.push({ ...one, at: saw.world.now, after: saw.touches.length > 0 && saw.world.now > saw.touches[0].at }); one = none(); });
      try { await saw.done(); } finally { Object.assign(ctx, { fillRect, drawImage }); }
    });
    const most = frames.reduce((x, y) => (y.squares > x.squares ? y : x)), dark = Math.min(...frames.map(f => f.shine)), light = Math.max(...frames.map(f => f.light));
    const flashes = frames.filter((f, i) => i && f.light > 0.06 && f.light > frames[i - 1].light + 0.03).map(f => f.at);
    t.diagnostic(`at most ${most.squares} squares and ${Math.max(...frames.map(f => f.pictures))} pictures in one frame, ${Math.round(frames.reduce((n, f) => n + f.squares, 0) / frames.length)} on the average; ${((1 - dark) * 100).toFixed(0)} % darker at most, ${(light * 100).toFixed(0)} % lighter, ${flashes.length} flashes`);
    assert.ok(dark > 0.66, `${dark} of a white window's light is left`);
    assert.ok(light < 0.25, `${light} light over everything`);
    assert.ok(frames.some(f => f.after) && frames.every(f => !f.after || f.shine === 1), 'once they have touched the screen is as bright as ever');
    for (const at of flashes) assert.ok(flashes.filter(other => other >= at && other < at + 1000).length <= 3, `flashes at ${flashes}`);
    assert.ok(most.squares < 6000, `${most.squares} squares in one frame`);
  });

  // Cut off: picked up, one after the other, their window gone, one taken off the screen, the app closed. Nothing of either stays, no blow comes later, and
  // whoever is left gets nowhere in one jump.
  const cutOff = async (said, till, k) => meet(a, b, { where: ['left', 200, 'left', 620] }, async saw => {
    const { world, D } = saw;
    await till(saw);
    const mine = [...props], { result } = D, hits = saw.hits.length, high = [saw.A, saw.B].map(me => me.y - me.jump), kind = k % 5, gone = [a, b][k % 2], stays = [saw.B, saw.A][k % 2];
    if (kind === 4) {
      const over = Promise.allSettled([saw.A.running, saw.B.running]).then(() => 'over');
      await saw.close();
      assert.equal(props.size, 0, said);
      assert.equal(await Promise.race([over, new Promise(r => { setTimeout(r, 500, 'still waits'); })]), 'over', said);
      return;
    }
    if (kind < 2) { let drop = null; for (let i = 0; !drop && i < 60; i++) try { drop = world.pickUp(gone); } catch { await world.frame(); } await world.frame(); saw.drop = drop; }
    if (kind === 2) world.screen.surfaces.length = 0;
    if (kind === 3) world.runtime.setOnScreen(gone, false);
    let last = kind === 2 ? null : { x: stays.x, y: stays.y - stays.jump }, jumps = 0;
    for (const until = world.now + 1500; world.now < until;) {
      await world.frame();
      if (last && !D.result?.ko) { const at = { x: stays.x, y: stays.y - stays.jump }; jumps = Math.max(jumps, Math.hypot(at.x - last.x, at.y - last.y)); last = at; }
      if (world.now === until - 1388) assert.deepEqual(mine.filter(p => props.has(p) && !LEFT.has(p.kind)).map(p => p.kind), [], `${said}: gone at once`);
    }
    saw.drop?.();
    if (!result) assert.ok(jumps < 48, `${said}: ${Math.round(jumps)} pixels in one frame, from ${high}`);
    await world.until(() => !duelOn() && [saw.A, saw.B].every(me => me.idle || !world.runtime.inspect.cast.includes(me)), 30000);
    await world.play(3000);
    assert.deepEqual([[...props].map(p => p.kind), world.errors.map(e => e.stack ?? String(e))], [[], []], said);
    if (!result) assert.deepEqual([D.result, saw.hits.length], [{ off: true }, hits], said);
    for (const me of [saw.A, saw.B]) if (world.runtime.inspect.cast.includes(me)) assert.deepEqual([me.tint ?? null, me.jump, me.pose.grip ?? null, me.s], [null, 0, null, 4], `${said}: ${me.design.id}`);
  });
  async function untilMoment(saw, seen) {
    for (const end = saw.world.now + 40000; !seen();) {
      assert.ok(!saw.D.result && saw.world.now < end, `${a} and ${b}: missed the moment to interrupt`);
      await saw.frame();
    }
  }
  const MOMENTS = {
    'while it is held': async saw => { await untilMoment(saw, () => saw.held); await saw.world.play(200); },
    'as they touch': saw => untilMoment(saw, () => saw.touches.length),
    'right after the hit': async saw => { await untilMoment(saw, () => saw.hits.length); await saw.frame(); },
  };
  for (const [moment, till] of Object.entries(MOMENTS)) test(`${a} against ${b}: cut off ${moment}, nothing of either stays`, async () => { for (let k = 0; k < 10; k++) if (k < 5 || k % 5 < 2 || k % 5 === 3) await cutOff(`${moment}, ${k}`, till, k); });
  // (In two halves, one moment of each in turn.)
  for (const half of [0, 1]) test(`${a} against ${b}: cut off at any other moment (${half + 1} of 2)`, async () => {
    // Keep the original pairs' timings. For the new pairs take all thirty samples
    // in the clash itself. A flying god can spend seconds in an ordinary move first.
    const begin = async saw => {
      if (!FOUR.includes(a) || !FOUR.includes(b)) await saw.world.until(() => saw.began);
    };
    let length = 0;
    await meet(a, b, { where: ['left', 200, 'left', 620] }, async saw => {
      await begin(saw);
      length = await saw.world.until(() => saw.D.result);
    });
    for (let k = half; k < 30; k += 2) {
      const at = Math.round((k + 0.5) * length / 30);
      await cutOff(`after ${at} of ${length} ms`, async saw => { await begin(saw); await saw.world.play(at); }, k);
    }
  });
}

general('more hits left wins; as many, and it is whoever landed the last blow; and nobody did, and it is the first of the two', async () => {
  for (const [hits, last, winner] of [[[1, 2], 'ares', 'zeus'], [[2, 1], 'zeus', 'ares'], [[1, 1], 'zeus', 'zeus'], [[0.25, 0.25], 'ares', 'ares'], [[3, 3], null, 'ares']]) {
    const { D, kneels, order } = await meet('ares', 'zeus', { hits, last }), said = `${hits}, the last blow ${last}`, other = winner === 'ares' ? 'zeus' : 'ares';
    assert.deepEqual([D.result.winner.design.id, !!D.result.draw, [...kneels], order], [winner, false, [other], [other, winner]], said);
  }
});

general('an evil one that loses goes down on one knee, too, and then it pops and is itself again; one that wins stays as it is', async () => {
  const lost = await meet('ares', 'zeus', { evil: 'zeus' });
  assert.deepEqual([lost.D.result.winner, [...lost.kneels], lost.kneltAlpha, lost.gone, !!lost.B.evil, lost.cheers], [lost.A, ['zeus'], 1, true, false, undefined], 'and nobody cheers a second time');
  const won = await meet('ares', 'zeus', { evil: 'ares' });
  assert.deepEqual([won.D.result.winner, won.gone, [...won.kneels]], [won.A, false, ['zeus']]);
});

general('the puddle that is left of the sea lies on what Poseidon stands on, not in the air beside it', async () => {
  for (const where of [['left', 500, 'floor', 900], ['floor', 900, 'left', 700], ['left', 300, 'right', 900], ['floor', 500, 'floor', 1000]]) {
    const { pool } = await meet('ares', 'poseidon', { where });
    assert.ok(pool && pool.x - pool.r >= pool.on.x1 - 1 && pool.x + pool.r <= pool.on.x2 + 1 && Math.abs(pool.y - pool.on.y) < 2, `${where}: ${JSON.stringify(pool)}`);
  }
});

general('the great spear breaks into two pieces one can see, however little of it shows', () => {
  for (const blade of [12, 20, 30]) for (let long = 10; long < 240; long++) {
    const [mid, end] = breaks(long, blade);
    assert.ok(mid >= 5 && end - mid >= 3 && end <= long, `${long} squares, a blade of ${blade}: ${mid}, ${end}`);
  }
});

general('nobody who watches is struck', async () => {
  const { D, world, gone } = await meet('poseidon', 'ares', { fan: 'bit' });
  assert.deepEqual([D.ultra, gone, world.me('bit').alpha, world.me('bit').tint ?? null], [null, false, 1, null]);
});

general('a blow that would beat one of them, a last stand and the end of the time each bring it, once', async () => {
  let blows = 0;
  for (let seed = 0; seed < 14 + more.length; seed++) {
    const [a, b] = more[seed - 14] ?? PAIRS[seed % PAIRS.length], world = await live([a, b], { size: 4, seed: `whole:${seed}`, options: { gatherings: 'never' } });
    const { clash } = attackOf(a).meets, { meeting } = clash;
    let met = 0;
    clash.meeting = () => { met++; return meeting(); };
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
        if (lowest <= 0.01) assert.ok(D.gods.due, `${a} and ${b}, ${seed}: it is due as soon as one of them would be beaten`);
      }
      const [x, y] = left(), said = `${a} and ${b}, ${seed}: ${left()}`;
      // Cupid's ordinary arrow can make peace before either ultra begins.
      if (b === 'cupid' && D.result.peace) {
        assert.deepEqual([met, D.ultra, D.result.by, world.errors.length], [0, null, world.me(b), 0], said);
        continue;
      }
      assert.deepEqual([met, D.ultra, lowest > 0, !!D.result.clash], [1, null, true, true], said);
      if (x !== y) assert.equal(D.result.winner, D.fighters[x > y ? 0 : 1], said);
      if (lowest <= 0.01) blows++;
      assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), [], said);
    } finally { clash.meeting = meeting; await world.close(); }
  }
  assert.ok(blows > 0, 'at least one of them would have been beaten by the blow before it');
});

general('one of the two attacks fails: the duel is over, and the other one waits for nothing', async () => {
  for (const what of ['comes', 'through']) {
    const id = what === 'comes' ? 'zeus' : 'ares', it = attackOf(id);
    await meet('ares', 'zeus', {}, async saw => {
      it[what] = async () => { throw new Error('broken'); };
      await saw.world.until(() => !duelOn(), 30000);
      await saw.world.until(() => [saw.A, saw.B].every(me => me.idle || !saw.world.runtime.inspect.cast.includes(me)), 30000);
      assert.deepEqual([[...props].map(p => p.kind).filter(kind => !LEFT.has(kind)), saw.world.errors.map(e => e.message)], [[], ['broken']], what);
    });
  }
});

general('one is picked up while the other is high up in the air: that one comes down, and is nowhere else from one frame to the next', async () => {
  // (A is the one that goes first, up in its storm and knocked back.)
  for (const [a, b, high] of [['ares', 'zeus', A => A.jump > 60], ['zeus', 'ares', (A, saw) => saw.hits.length && A.jump > 35], ['poseidon', 'zeus', (A, saw) => saw.hits.length && A.jump > 35]]) await meet(a, b, { hits: [1, 2] }, async saw => {
    const { world, A, D } = saw;
    const ground = A.y, ways = [];
    let drop = null;
    for (let i = 0; !drop && i < 1200; i++) { await world.frame(); if (high(A, saw)) try { drop = world.pickUp(b); } catch { /* it can't be reached in this frame */ } }
    let last = A.y - A.jump;
    const up = ground - last;
    assert.ok(drop && up > 35, `${a}: up in the air, ${up}`);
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

general('by itself it is only the two attacks and how it ends', async () => {
  const world = await live(['zeus', 'poseidon'], { size: 4, seed: 'alone' });
  try {
    world.place('zeus', 'floor', 500); world.place('poseidon', 'floor', 1000);
    await world.play(200);
    let D = null;
    world.runtime.commands.runPair(world.me('zeus'), world.me('poseidon'), async (gA, gB) => { D = await clashOnce(gA, gB); });
    const ms = await world.until(() => D, 30000);
    assert.equal(D.result.winner, world.me('zeus'));
    assert.ok(ms > 8000 && ms < 15000, `${ms} ms`);
  } finally { await world.close(); }
});
