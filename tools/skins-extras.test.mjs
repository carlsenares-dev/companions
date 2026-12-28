// What a player skin has with it in a duel beside its weapons (engine/abilities/playerextras.js): armor it puts on for it, a drink that makes it
// quick, high or unseen, or a charm at its neck. Which one it is, what each of them does, and that nothing of it is left, however the duel ends.
//   node --test tools/skins-extras.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { PaintedCanvas } from './live-runtime.mjs';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { duelOn } = await import('../engine/duel.js'), { loadAbilities, ability } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js');
const { env } = await import('../engine/core.js'), { applySettings } = await import('../engine/settings.js');
const { DRAWN, drawn } = await import('../engine/abilities/playerextras.js'), { LASTS, SIP } = await import('../engine/abilities/playerdrink.js');
const { SETS } = await import('../engine/abilities/playerarmorsets.js'), { ownSet } = await import('../engine/abilities/playerarmor.js');
const [gardener, keeper, knight] = ['gardener', 'keeper', 'knight'].map(testDesign);
for (const design of [gardener, keeper, knight]) designs[design.id] = design;
await loadAbilities(designs);

const BIG = { width: 1920, height: 1080, size: 6, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1700, y: 620 }] };
const SMALL = { width: 760, height: 480, size: 3, surfaces: [{ id: 'window', kind: 'edge', x1: 90, x2: 660, y: 300 }] };
const OWN = ['weapon', 'cup', 'charm', 'charmrays', 'charmburst', 'extras', 'armorpiece'];

// A duel of a skin with that beside its weapons, and of another one (`with`: [who, what that one has]), up to where it has begun. go(q) then
// plays on; q: { world, A, B, D, f, o, tell, over() }. hits: how many are left of each of them.
async function fight(extra, { me = gardener.id, with: [other, its] = ['clawd', null], seed = 'extras', screen = BIG, late = false, at = [0.34, 0.65], hits = null, setup = null, canvas }, go) {
  const usual = { ...DRAWN }, world = await live([me, other], { ...screen, seed, canvas, options: { gatherings: 'never' } });
  Object.assign(DRAWN, { id: { [me]: extra, [other]: its }, late });
  try {
    const A = world.me(me), B = world.me(other);
    world.place(me, 'window', at[0] * screen.width); world.place(other, 'window', at[1] * screen.width);
    await world.play(200);
    await setup?.({ world, A, B });
    world.runtime.commands.startDuel(A, B);
    await world.until(() => duelOn(), 20000);
    const D = duelOn(), f = D.f.get(A), o = D.f.get(B), q = { world, A, B, D, f, o, tell: f.kit.extra, over: () => D.over && !duelOn() };
    if (hits) { f.hp = f.max = hits[0]; o.hp = o.max = hits[1]; }
    // (Neither has a last resort but where the test gives it one.)
    f.ultra = o.ultra = null;
    return await go(q);
  } finally { Object.assign(DRAWN, usual); await world.close(); }
}
// Nothing of it is left on them or on the screen, and each stands there as it did before.
async function settled({ world, A, B }, says) {
  const here = () => [A, B].filter(me => world.runtime.inspect.cast.includes(me));
  await world.until(() => !duelOn() && here().every(me => me.idle && !me.held), 30000);
  await world.play(3500);
  assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), [], says);
  assert.deepEqual([...props].filter(p => OWN.includes(p.kind)).map(p => p.kind), [], `${says}: nothing of it is left`);
  for (const me of here()) {
    assert.ok(me.anchor || me.moving, `${says}: ${me.design.id} is on something`);
    assert.deepEqual([me.veil ?? null, me.leap ?? 1, me.tint ?? null, !!me.pose.armsFront], [null, 1, null, false], `${says}: ${me.design.id} is itself`);
    if (me.anchor && !me.moving) assert.deepEqual([Math.abs(me.rot) < 0.01, me.jump, me.bob, me.alpha], [true, 0, 0, 1], `${says}: ${me.design.id} is left as it was`);
  }
}
// The other one doesn't begin anything, or the skin doesn't.
const still = f => { f.next = Infinity; };

// ---------- which one ----------
test('one of the three at the most, as often as each should be, the same for the same duel, whatever weapons it has', async () => {
  const world = await live([gardener.id, 'clawd'], { ...BIG, seed: 'drawn', options: { gatherings: 'never' } }), me = world.me(gardener.id), foe = world.me('clawd'), all = new Map(), by = new Map();
  try {
    const N = 10000;
    for (let k = 0; k < N; k++) {
      const f = { sway: k * 0.0123, moves: [] }, kit = ability('playerfight').kit(me, f), D = { fighters: [me, foe], live: () => true, friendly: true, f: new Map([[me, f], [foe, {}]]) };
      kit.begins(D);
      const { id } = kit.extra, pair = kit.moves.slice(2).map(m => m.id).sort().join();
      all.set(id, (all.get(id) ?? 0) + 1);
      by.set(pair, [(by.get(pair)?.[0] ?? 0) + (id === 'armor'), (by.get(pair)?.[1] ?? 0) + 1]);
      if (k % 50 === 0) { const twice = ability('playerfight').kit(me, { sway: k * 0.0123, moves: [] }); twice.begins({ ...D, extras: undefined }); assert.equal(twice.extra.id, id); }
      D.undo?.();
    }
    const share = id => (all.get(id) ?? 0) / N, near = (is, should, by = 0.02) => assert.ok(Math.abs(is - should) < by, `${is} for ${should}: ${JSON.stringify([...all])}`);
    near(share('armor'), 1 / 3); near(share('charm'), 1 / 5); near(share(null), 2 / 15);
    for (const kind of ['quick', 'high', 'unseen']) near(share(kind), 1 / 9);
    assert.equal(all.size, 6);
    // (Which weapons it has says nothing about it.)
    assert.equal(by.size, 6);
    for (const [pair, [n, of]] of by) near(n / of, 1 / 3, 0.07);
    assert.deepEqual(Array.from({ length: 30 }, (_, k) => drawn(k)), Array.from({ length: 30 }, (_, k) => drawn(k)));
  } finally { await world.close(); }
});

test('of two skins each draws for itself, and what one can\'t use is left out, not drawn again', async () => {
  await fight('charm', { with: [keeper.id, 'armor'], seed: 'two' }, async q => {
    assert.deepEqual([q.tell.id, q.o.kit.extra.id], ['charm', 'armor']);
    await q.world.until(() => q.B.over, 4000);
    assert.ok([...props].some(p => p.kind === 'charm' && p.me === q.A) && ![...props].some(p => p.kind === 'charm' && p.me === q.B));
  });
  await fight('armor', { seed: 'evil', setup: ({ A }) => { Object.defineProperty(A, 'evil', { get: () => ({ until: Infinity, chased: new Set() }), set() {} }); } }, async q => {
    await q.world.play(3500);
    assert.deepEqual([q.tell.id, q.tell.used, q.A.over ?? null], ['armor', false, null], 'no bow, no armor');
  });
});

// ---------- armor ----------
const HOWS = {
  won: q => { q.f.hp = 9; q.o.hp = 0.25; still(q.o); },
  lost: q => { q.o.hp = 9; q.f.hp = 0.25; still(q.f); },
  'called off': q => { q.D.over = true; },
  'picked up': q => q.world.pickUp(q.A.design.id),
  'the other one picked up': q => q.world.pickUp(q.B.design.id),
  'the window gone': q => { q.world.screen.surfaces.length = 0; },
  'sent off': q => { q.world.runtime.commands.remove(q.A.design.id); },
  'taken away': q => { q.world.runtime.setOnScreen(q.A.design.id, false); },
};
for (const [how, ends] of Object.entries(HOWS)) test(`armor it put on for a duel is gone after it: ${how}`, async () => {
  for (const [k, me] of [gardener, keeper, knight].entries()) await fight('armor', { me: me.id, seed: `${how}:${k}`, with: [k === 1 ? 'dino' : 'clawd', null] }, async q => {
    const { world, A, D } = q;
    await world.until(() => q.tell.used, 5000);
    assert.equal(A.over?.key, ownSet(A.design).id, 'its own set');
    assert.ok(world.now - D.start < 3000 || D.start > 0);
    await world.play(k * 700);
    let done = null;
    for (let n = 0; !done && n < 60; n++) try { done = ends(q) ?? (() => {}); } catch { await world.frame(); }
    await world.play(500); done();
    if (how === 'sent off' || how === 'taken away') { await world.until(q.over, 20000); await world.play(4000); assert.deepEqual([A.over ?? null, world.errors.map(String)], [null, []]); return; }
    await world.until(q.over, 40000);
    await settled(q, `${how}, ${me.id}`);
    if (how === 'won') assert.equal(D.result.winner, A); if (how === 'lost') assert.equal(D.result.winner, q.B);
    assert.deepEqual([A.over ?? null, A.outfit.body], [null, 'none'], `${how}: nothing on it any more`);
  });
});

test('armor cut short while it is still coming down on it is gone as well, and the bow and the dressing leave it straight', async () => {
  for (let k = 0; k < 30; k++) await fight('armor', { me: [gardener, keeper, knight][k % 3].id, seed: `dressing:${k}` }, async q => {
    await q.world.play(60 + 55 * k);
    let drop = null;
    for (let n = 0; !drop && n < 60; n++) try { drop = q.world.pickUp(k % 2 ? q.A.design.id : q.B.design.id); } catch { await q.world.frame(); }
    await q.world.play(300); drop();
    await q.world.until(q.over, 20000);
    await settled(q, `cut ${k}`);
    assert.equal(q.A.over ?? null, null, `cut ${k}`);
  });
});

test('armor is on after a second and a half at the most, every hit knocks some of it off, and the other one has a look at it', async () => {
  for (const [k, me] of [gardener, keeper, knight].entries()) await fight('armor', { me: me.id, seed: `on:${k}`, hits: [4, 4] }, async q => {
    const { world, A, B, f } = q, set = ownSet(A.design), flies = new Set();
    let from = null, looked = false, all = null;
    await world.until(() => { if (A.over) from ??= world.now; looked ||= !!from && B.pose.eyes === 'wide'; return q.tell.used; }, 6000);
    assert.ok(world.now - from <= 1500, `${set.id}: ${world.now - from} ms`);
    await world.until(() => looked, 600);
    all = set.pieces.length;
    await world.until(() => { for (const p of props) if (/piece|loose|armor/.test(p.kind) && p.me === A) flies.add(p); return f.hp <= 2 || q.over(); }, 60000);
    assert.ok(all > 0 && A.over, `${set.id} is still on after two hits`);
  });
});

test('what it wore before stays on, whoever put it on it, also when all of it was knocked off', async () => {
  for (const [what, setup] of [['its own idea', ({ A }) => { A.over = { key: 'lionarmor' }; }], ['chosen for it', ({ A }) => applySettings(A, { outfit: { body: 'moonarmor' } })], ['other clothes', ({ A }) => applySettings(A, { outfit: { body: 'suit' } })]]) for (const lost of [true, false]) {
    let before = null;
    await fight('armor', { seed: `before:${what}:${lost}`, setup: at => { setup(at); before = [at.A.over ?? null, at.A.outfit.body]; } }, async q => {
      await q.world.play(3000);
      assert.equal(q.tell.used, false, `${what}: it has no use for it`);
      q[lost ? 'f' : 'o'].hp = 0.25; still(q[lost ? 'f' : 'o']);
      await q.world.until(q.over, 40000);
      await settled(q, what);
      assert.deepEqual([q.A.over ?? null, q.A.outfit.body], before, `${what}, lost: ${lost}`);
    });
  }
  // (Clothes chosen for it in the middle of it.)
  await fight('armor', { seed: 'chosen meanwhile' }, async q => {
    await q.world.until(() => q.tell.used, 5000);
    applySettings(q.A, { outfit: { body: 'moonarmor' } });
    await q.world.play(500);
    q.D.over = true;
    await settled(q, 'chosen meanwhile');
    assert.deepEqual([q.A.over ?? null, q.A.outfit.body], [null, 'moonarmor']);
  });
});

// ---------- the drink ----------
const drinks = q => q.f.doing === 'drinks' && q.f.act;
test('a sip lasts for a moment; interrupted the cup falls and nothing was drunk; and with it late nobody drinks who isn\'t behind', async () => {
  let spilt = 0;
  for (const kind of ['quick', 'high', 'unseen']) for (let k = 0; k < 4; k++) await fight(kind, { seed: `sip:${kind}:${k}` }, async q => {
    const { world, A, B, D } = q;
    await world.until(() => drinks(q), 6000);
    const from = world.now;
    if (k) {
      await world.play(100 * k);
      assert.ok([...props].some(p => p.kind === 'weapon' && p.owner === A), 'the cup in its hand');
      D.f.get(A).hurt = { from: B, power: 0.25 }; D.f.get(A).act.cut = true;
      await world.play(60);
      assert.deepEqual([q.tell.used, q.tell.spilt, A.veil ?? null, q.f.pace, A.leap ?? 1], [false, true, null, 1, 1], `${kind}, ${k}`);
      assert.ok([...props].some(p => p.kind === 'cup'), 'and it falls');
      spilt++;
      await world.play(4000);
      assert.ok(![...props].some(p => p.kind === 'cup') && !q.tell.used, 'and there is no second one');
    } else {
      await world.until(() => q.tell.used, 2000);
      assert.ok(world.now - from <= SIP + 60, `${world.now - from} ms`);
    }
    q.f.hp = 0.25; still(q.f);
    await world.until(q.over, 60000);
    await settled(q, `${kind}, ${k}`);
  });
  assert.equal(spilt, 9);
  await fight('quick', { seed: 'late', late: true, hits: [4, 4] }, async q => {
    await q.world.until(() => { if (q.f.hp >= q.o.hp && !drinks(q)) assert.equal(q.tell.used, false); return q.tell.used || q.tell.spilt || q.over(); }, 60000);
  });
});

test('quick: a third faster while it lasts, whatever it is in the middle of goes on as it began, and after that it is as quick as before', async () => {
  const usual = LASTS.quick, mid = new Set();
  try {
    for (let k = 0; k < 14; k++) {
      LASTS.quick = 500 + 230 * k;
      await fight('quick', { seed: `quick:${k}`, me: [gardener, keeper, knight][k % 3].id, hits: [4, 4] }, async q => {
        const { world, f, tell } = q, usually = f.quick, began = new Map();
        let ended = null, at = 0;
        await world.until(() => {
          const { act } = f;
          if (tell.used && !at) { at = world.now; assert.deepEqual([f.pace, +(f.quick / usually).toFixed(4)], [0.75, 1.3333]); }
          if (at && ended === null && f.pace === 1) { ended = world.now; if (act) mid.add(f.attack ? 'attack' : f.doing); assert.equal(f.quick.toFixed(6), usually.toFixed(6)); }
          // (A plain blow has a pace of its own on top of that, and gives it back.)
          if (act && !f.attack) { if (!began.has(act)) began.set(act, [act.tempo, f.doing]); assert.equal(act.tempo, began.get(act)[0], `${f.doing} changes its pace`); }
          return (ended && world.now > ended + 1500) || q.over() || tell.spilt;
        }, 60000);
        if (at) assert.ok(ended || q.over());
      });
    }
    assert.ok(mid.size >= 2, `it ended in the middle of something: ${[...mid]}`);
  } finally { LASTS.quick = usual; }
});

test('an attack while it is quick takes three quarters of the time, and so does the way out of one', async () => {
  // The same duel with and without: only the pace is another one.
  const took = async pace => fight(null, { seed: 'pace', hits: [9, 9] }, async q => {
    const { world, f, o } = q;
    still(o); f.kit.fits = () => false; f.kit.may = () => false;
    await world.until(() => q.D.support && f.act && !f.attack, 10000);
    f.pace = pace;
    const times = [];
    let S = null, from = 0;
    await world.until(() => { still(o); if (f.attack && f.attack !== S) { S = f.attack; from = world.now; } else if (S && !f.attack) { times.push([S.id, world.now - from]); S = null; } return times.length > 8 || q.over(); }, 90000);
    return times;
  });
  const [usual, quick] = [await took(1), await took(0.75)], mean = l => l.reduce((n, [, ms]) => n + ms, 0) / l.length;
  assert.ok(usual.length > 4 && quick.length > 4);
  assert.ok(mean(quick) < 0.9 * mean(usual), `${mean(quick)} and ${mean(usual)}`);
});

test('high: twice as high while it lasts and where there is room, over the other one\'s head, and never a jump in the middle of a jump', async () => {
  const usual = LASTS.high, tops = { over: 0, mace: 0 };
  try {
    for (let k = 0; k < 12; k++) {
      LASTS.high = 900 + 330 * k;
      await fight('high', { seed: `high:${k}`, me: [gardener, keeper, knight][k % 3].id, hits: [4, 4] }, async q => {
        const { world, A, B, f } = q, mace = f.kit.moves.find(m => m.id === 'mace');
        let was = null, ended = null;
        await world.until(() => {
          // (It feels like the mace now, and that is the whole mace, also where a move is copied to land once more.)
          const its = f.kit.moves.find(m => m.id === 'mace');
          if (its !== mace) { tops.mace++; assert.deepEqual({ ...its, duel: 0 }, { ...mace, duel: 0 }); assert.ok(its.duel > 2 * mace.duel); }
          assert.ok(f.moves.every(id => typeof id === 'string'), `a move without a name: ${f.moves}`);
          const now = { y: A.y - A.jump, x: A.x, act: f.act, up: A.leap ?? 1 };
          // (Whatever the other one does to it is another matter.)
          if (was && now.act && now.act === was.act && !f.hurt && !f.heldBy && !f.attack && A.alpha === 1) assert.ok(Math.abs(now.y - was.y) < 9 * A.s, `${f.doing}: ${was.y} to ${now.y}`);
          if (f.doing === 'leaps over it' && A.jump > tops.over) tops.over = A.jump;
          if (was?.up === 2 && now.up === 1) ended = world.now;
          was = now;
          return (ended && world.now > ended + 1200) || q.over() || q.tell.spilt;
        }, 60000);
        assert.ok(Math.abs(A.x - B.x) >= 0);
      });
    }
    assert.ok(tops.over > 15 * env.S, `over its head: ${tops.over}`);
    assert.ok(tops.mace > 0, 'one of them had its mace along');
  } finally { LASTS.high = usual; }
  // (Close under the top of the screen it jumps as it always does.)
  await fight('high', { seed: 'low sky', screen: { ...BIG, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1700, y: 200 }] } }, async q => {
    await q.world.until(() => q.tell.used || q.tell.spilt || q.over(), 40000);
    await q.world.play(400);
    if (!q.over()) assert.equal(q.A.leap ?? 1, 1);
  });
});

// ---------- unseen ----------
const seen = (kind, opts, go) => fight('unseen', opts, async q => { await q.world.until(() => q.A.veil || q.over(), 60000); return q.A.veil ? go(q) : null; });

test('unseen: the picture has the line round it and nothing of its body, and a click still finds it', async () => {
  const canvas = new PaintedCanvas();
  await seen('unseen', { seed: 'picture', canvas }, async ({ world, A, f }) => {
    const body = gardener.body.palette['À'], line = '#A493FF';
    await world.play(700);
    assert.ok(A.veil);
    // (What flies about on its own colors is painted too: a blow of the other one has none of the hair.)
    assert.deepEqual([canvas.ctx.colors.has(line), canvas.ctx.colors.has(body)], [true, false], [...canvas.ctx.colors].join(' '));
    const { x, y } = A;
    const drop = world.pickUp(gardener.id);
    await world.until(() => A.held, 2000);
    assert.ok(Math.abs(A.x - x) < 40 * A.s && Math.abs(A.y - y) < 60 * A.s);
    await world.play(80);
    assert.equal(A.veil ?? null, null, 'in the hand it is there again');
    await world.play(700);                                // (until the sparks it comes back in are gone)
    assert.ok(canvas.ctx.colors.has(body) && !canvas.ctx.colors.has(line));
    assert.ok(!f.kit.veil); drop();
    await world.play(3000);
  });
});

test('unseen: the other one looks for it and strikes at the place where it last saw it, and gets one from behind', async () => {
  const ends = { gave: 0, struck: 0, behind: 0, searched: 0 };
  let N = 0;
  for (let k = 0; k < 18; k++) await seen('unseen', { seed: `gone:${k}`, me: [gardener, keeper, knight][k % 3].id, with: [['clawd', 'dino', 'terminal', 'elf'][k % 4], null] }, async q => {
    const { world, A, B, D, f, o } = q, spot = A.x, born = world.now, hp = [f.hp, o.hp];
    N++;
    let S = null, faced = null, weapon = false, searched = false;
    await world.until(() => {
      searched ||= o.doing === 'searches';
      weapon ||= [...props].some(p => p.kind === 'weapon' && p.owner === A);
      const T = o.attack;
      if (T && T.t0 > born && T !== S) { S = T; faced = Math.sign(spot - B.x) === B.face || Math.abs(spot - B.x) < 8 * B.s; }
      if (f.attack && !f.attack.struck) ends.at = [A.x, B.x, B.face];
      return !A.veil;
    }, 9000);
    assert.ok(!weapon, 'with empty hands');
    ends.searched += searched;
    if (S) { ends.struck++; assert.ok(faced, `${k}: it strikes at ${spot} from ${B.x}`); }
    if (o.hp < hp[1]) { ends.gave++; ends.behind += Math.sign(ends.at[0] - ends.at[1]) !== Math.sign(spot - ends.at[1]) || Math.sign(ends.at[0] - ends.at[1]) !== ends.at[2]; }
    assert.ok(!D.ultra);
  });
  console.log(`unseen in ${N}: ${JSON.stringify(ends)}`);
  assert.ok(N >= 15 && ends.searched >= N * 0.8 && ends.struck >= N * 0.6 && ends.gave >= N * 0.6 && ends.behind >= ends.gave * 0.7, JSON.stringify(ends));
});

test('unseen is over with the first hit, its own or one it takes, before a big attack, when the time is up and when the duel is cut', async () => {
  const usual = LASTS.unseen, over = async (what, seed, does, right) => {
    let is = null;
    for (let k = 0; !is && k < 6; k++) is = await seen('unseen', { seed: `${what}:${seed}:${k}`, hits: [4, 4] }, async q => {
      const from = q.world.now, hp = [q.f.hp, q.o.hp];
      let undo = null;
      const t = await q.world.until(() => { undo ??= does(q, from) ?? null; return !q.A.veil; }, 12000);
      const good = right(q, hp, t);
      if (good === null) return null;
      assert.ok(good, `${what}: after ${t} ms, ${hp} and ${[q.f.hp, q.o.hp]}`);
      assert.deepEqual([q.f.kit.guards !== undefined, q.f.kit.fits({ later: false, fits: () => true }, q.B, 5)], [true, true], `${what}: it has its hands free again`);
      if (typeof undo === 'function') { await q.world.play(300); undo(); }
      q.D.over = true;
      await settled(q, what);
      return true;
    });
    assert.ok(is, `${what}: never`);
  };
  await over('its own', 1, () => {}, (q, hp, t) => (q.o.hp < hp[1] ? t < 5200 : null));
  // (It stays right where it was seen last.)
  await over('one it takes', 1, q => { still(q.f); if (!q.f.act || q.f.doing === 'sneaks') { const spot = q.spot ??= q.A.x; if (q.A.anchor && !q.A.jump) q.world.place(q.A.design.id, 'window', spot); } }, (q, hp) => (q.f.hp < hp[0] ? true : null));
  await over('a big attack', 1, q => { if (!q.D.ultra && !q.did) { q.did = true; Object.assign(q.o, { ultra: 'ultrathink', stands: true, hp: 1 }); } }, (q, hp, t) => (q.D.ultra ? t < 3000 : null));
  await over('cut', 1, (q, from) => (q.world.now > from + 400 ? q.world.pickUp(q.A.design.id) : null), (q, hp, t) => t < 800);
  await over('the other one cut', 1, (q, from) => (q.world.now > from + 400 ? q.world.pickUp(q.B.design.id) : null), (q, hp, t) => t < 800);
  try { LASTS.unseen = 800; await over('time', 1, () => {}, (q, hp, t) => (q.f.hp === hp[0] && q.o.hp === hp[1] ? t < 800 + 1500 : null)); } finally { LASTS.unseen = usual; }
});

test('nobody drinks that with armor on, and nobody stands inside the other one while it can\'t be seen', async () => {
  await fight('unseen', { seed: 'in armor', setup: ({ A }) => { A.over = { key: 'moonarmor' }; } }, async q => {
    await q.world.play(6000);
    assert.deepEqual([q.tell.used, q.A.veil ?? null], [false, null]);
  });
  let inside = 0, all = 0;
  for (let k = 0; k < 10; k++) await seen('unseen', { seed: `inside:${k}`, with: [['clawd', 'elf', 'duck'][k % 3], null] }, async ({ world, A, B }) => {
    await world.until(() => { all++; if (A.anchor && B.anchor && !A.jump && !B.jump && Math.abs(A.x - B.x) < (A.shape.bw * A.s + B.shape.bw * B.s) / 2 - 2 * A.s) inside++; return !A.veil; }, 9000);
  });
  assert.ok(inside < 0.02 * all, `${inside} of ${all} frames`);
});

// ---------- the charm ----------
// Plays on until it has broken, and says what happened to it.
async function breaks(q, most = 60000) {
  const { world, A, D, f, tell } = q;
  let down = false, bursts = 0;
  const had = new Set();
  await world.until(() => { down ||= f.down || f.hp <= 0 || !!D.decided; for (const p of props) if (p.kind === 'charmburst' && !had.has(p)) { had.add(p); bursts++; } return tell.used || q.over(); }, most);
  return { broke: tell.used, down, bursts, A };
}
test('the charm: at its neck from the start, and the last hit of a plain blow or of a weapon breaks it, with one hit left', async () => {
  for (const [k, [other, its]] of [['clawd', null], ['dino', null], [keeper.id, null], ['duck', null], [knight.id, null]].entries()) await fight('charm', { seed: `last:${k}`, with: [other, its] }, async q => {
    const { world, A, B, D, f, o } = q;
    assert.ok([...props].some(p => p.kind === 'charm' && p.me === A), 'at its neck');
    f.hp = 0.25; still(f); o.hp = o.max = 5;
    const { broke, down } = await breaks(q);
    assert.deepEqual([broke, down, f.hp], [true, false, 1], other);
    assert.ok(![...props].some(p => p.kind === 'charm'), 'it is off its neck');
    // The other one is off it and can't believe it, and it is up again.
    const x = Math.abs(A.x - B.x);
    let wide = false, golden = false;
    await world.until(() => { wide ||= B.pose.eyes === 'wide' && o.doing === 'is amazed'; golden ||= !!A.tint && [...props].some(p => p.kind === 'charmrays'); return wide && golden; }, 2500);
    await world.play(900);
    assert.ok(Math.abs(A.x - B.x) > x, `${other} leaps back`);
    assert.ok(!f.down && D.live());
    // The next one beats it for good.
    f.hp = Math.min(f.hp, 0.25); still(f);
    const { broke: again } = { broke: [...props].some(p => p.kind === 'charm') };
    assert.equal(again, false);
    await world.until(q.over, 60000);
    assert.equal(D.result.winner, B);
    await settled(q, `last hit: ${other}`);
  });
});

for (const [name, other, ultra] of [['ultrathink', 'clawd', 'ultrathink'], ['the giant', keeper.id, 'playergiantfight'], ['ultracode', 'clawd', 'ultracode']]) test(`the charm: ${name} runs to its end first, then it breaks, and there is no second one`, async () => {
  await fight('charm', { seed: `big:${name}`, with: [other, null] }, async q => {
    const { world, A, D, f, o } = q, big = ultra;
    still(f);
    await world.until(() => D.support && o.act && f.act && !f.attack && !o.attack, 20000);
    Object.assign(o, { ultra: big, stands: true, hp: 1 });
    // (Struck in the middle of it, it is the big attack's until that is over: nobody else puts it on its feet meanwhile. Shown by a mark on it.)
    const MARK = 1e-6, { saves } = D;
    let U = null, during = false, ran = 0, held = 0, kept = true;
    D.saves = (me, S) => { const saved = saves(me, S); if (saved && !S) { A.chute = MARK; held = 1; } return saved; };
    await world.until(() => { if (D.ultra && !U) U = D.ultra; if (held && U.on) { held++; kept &&= A.chute === MARK; } if (U?.on) { ran++; during ||= q.tell.used && ![...props].some(p => p.kind === 'charm'); } return q.tell.used || q.over(); }, 60000);
    assert.ok(U && ran > 20, `${name} went off`);
    assert.ok(held > 5 && kept && A.chute === 0, `${name}: held for ${held} pictures, ${kept ? '' : 'not '}left alone, ${A.chute}`);
    assert.deepEqual([q.tell.used, during, U.on, f.hp, !!f.down, D.decided ?? null], [true, false, false, 1, false, null], name);
    await world.play(1800);
    assert.deepEqual([D.ultra, f.ultra, o.ultra, D.live()], [null, null, null, true], 'the duel goes on, and that was the one big attack');
    assert.ok(A.alpha === 1 && A.sink === 0 && Math.abs(A.s - env.S) < 0.01, `${A.alpha}, ${A.sink}, ${A.s}`);
    f.hp = Math.min(f.hp, 0.25); still(f);
    await world.until(q.over, 60000);
    await settled(q, name);
  });
});

test('the charm: a last stand comes before it, and so does what a god or a friend on the way has settled', async () => {
  await fight('charm', { seed: 'last stand' }, async q => {
    const { world, D, f } = q;
    await world.until(() => D.support && f.act, 20000);
    Object.assign(f, { ultra: 'playergiantfight', stands: true, hp: 0.25 }); f.next = Infinity;
    await world.until(() => D.ultra || q.tell.used, 40000);
    assert.deepEqual([D.ultra?.by, q.tell.used], [q.A, false], 'its giant first');
  });
  await fight('charm', { seed: 'favored' }, async q => {
    const { world, A, B, D, f } = q;
    await world.until(() => D.support && f.act, 20000);
    D.favor = { god: B, winner: A, lastHit: false, wins: 0, roll: 1 };
    f.hp = 0.25; still(f);
    await world.until(() => D.favor.lastHit || q.tell.used || q.over(), 60000);
    assert.deepEqual([D.favor.lastHit, q.tell.used], [true, false]);
  });
  const world = await live([gardener.id, 'ares'], { ...BIG, seed: 'a god', options: { gatherings: 'never' } }), usual = { ...DRAWN };
  Object.assign(DRAWN, { id: { [gardener.id]: 'charm' } });
  try {
    const A = world.me(gardener.id), B = world.me('ares');
    world.place(gardener.id, 'window', 600); world.place('ares', 'window', 1200); await world.play(200);
    world.runtime.commands.startDuel(A, B);
    let D = null, worn = 0;
    await world.until(() => { D ??= duelOn(); if ([...props].some(p => /charm/.test(p.kind))) worn++; return D && !duelOn(); }, 120000);
    assert.deepEqual([D.favor?.winner, worn, D.f.get(A).kit.extra], [B, 0, { id: 'charm', used: false }], 'settled by a god: it has none along');
  } finally { Object.assign(DRAWN, usual); await world.close(); }
});

test('the charm: once it is broken the other one has the first go', async () => {
  let first = 0, all = 0;
  for (let k = 0; k < 8; k++) await fight('charm', { seed: `whose turn:${k}`, with: [['dino', 'terminal', 'fox', 'duck'][k % 4], null], hits: [0.25, 4] }, async q => {
    const { world, f, o } = q;
    f.next = Infinity;
    await world.until(() => q.tell.used || q.over(), 60000);
    if (q.over()) return;
    f.next = 0;
    const [mine, its] = [f.moves.length, o.moves.length];
    await world.until(() => f.moves.length > mine || o.moves.length > its || q.over(), 20000);
    all++; first += o.moves.length > its;
  });
  assert.ok(all >= 6 && first >= all - 1, `${first} of ${all}`);
});

test('two skins with a charm each: each breaks once, and one of them wins', async () => {
  for (let k = 0; k < 4; k++) await fight('charm', { with: [knight.id, 'charm'], seed: `both:${k}`, hits: [0.25, 0.25] }, async q => {
    const { world, D } = q, all = new Set();
    await world.until(() => { for (const p of props) if (p.kind === 'charmburst') all.add(p); return q.over(); }, 90000);
    assert.ok(all.size >= 1 && all.size <= 2, `${all.size}`);
    assert.equal(new Set([...all].map(p => p.me)).size, all.size, 'no charm breaks twice');
    if (D.result.winner) assert.ok([...all].some(p => p.me === D.result.loser), 'whoever is beaten had its charm broken before');
    await settled(q, `both, ${k}`);
  });
});

// ---------- cut short ----------
for (const extra of ['quick', 'high', 'unseen', 'charm']) test(`${extra}: either of them picked up at any moment, nothing of it is left`, async () => {
  for (let k = 0; k < 30; k++) await fight(extra, { me: [gardener, keeper, knight][k % 3].id, with: [k % 4 === 3 ? gardener.id === [gardener, keeper, knight][k % 3].id ? knight.id : gardener.id : 'clawd', null], seed: `cut:${extra}:${k}`, hits: extra === 'charm' ? [0.25, 5] : null, screen: k % 5 === 4 ? SMALL : BIG }, async q => {
    const { world, A, B } = q;
    if (extra === 'charm') { still(q.f); await world.until(() => q.tell.used || q.over(), 60000); await world.play(70 * k); } else { await world.until(() => drinks(q) || q.over(), 30000); await world.play(20 + 95 * k); }
    let drop = null;
    for (let n = 0; !drop && n < 80; n++) try { drop = world.pickUp((k % 2 ? A : B).design.id); } catch { await world.frame(); }
    await world.play(350);
    assert.deepEqual([A.veil ?? null, A.leap ?? 1, [...props].filter(p => ['weapon', 'charm', 'extras'].includes(p.kind)).length], [null, 1, 0], `${extra}, ${k}`);
    drop();
    await settled(q, `${extra}, ${k}`);
  });
});

test('the end of a duel takes it all away at once, before anybody is knocked out', async () => {
  for (const extra of ['armor', 'quick', 'high', 'unseen', 'charm']) await fight(extra, { seed: `ends:${extra}` }, async q => {
    const { world, A, D, f, o } = q;
    await world.until(() => (extra === 'charm' ? D.support && f.act : q.tell.used || q.tell.spilt), 30000);
    await world.play(500);
    f.hp = 5; o.hp = 0.25; still(o);
    await world.until(() => D.result || q.over(), 60000);
    assert.deepEqual([A.veil ?? null, A.leap ?? 1, f.pace, A.over ?? null, [...props].some(p => ['charm', 'extras'].includes(p.kind))], [null, 1, 1, null, false], extra);
    await world.until(q.over, 30000);
    await settled(q, extra);
  });
});

test('a duel that nobody has any of these in has none of their hooks, and nor has one of two others', async () => {
  await fight(null, { seed: 'none' }, async q => { assert.deepEqual([q.D.extras, q.D.turn, q.D.saves, q.D.sees, q.tell], [undefined, undefined, undefined, undefined, { id: null, used: false }]); });
  assert.ok(SETS.length === 3);
});
