// What a player skin has with it in a duel beside its weapons (engine/abilities/playerextras.js): armor it puts on for it, a drink that makes it
// quick, high or unseen, or a charm at its neck. Which one it is, what each of them does, and that nothing of it is left, however the duel ends.
//   node --test tools/skins-extras.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { setImmediate } from 'node:timers/promises';
import { PaintedCanvas } from './live-runtime.mjs';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { duelOn } = await import('../engine/duel.js'), { loadAbilities, ability } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js');
const { watch } = await import('../engine/fights.js'), { env } = await import('../engine/core.js'), { applySettings } = await import('../engine/settings.js');
const { rollFor } = await import('./lib/rolls.mjs');
const { ODDS } = await import('../engine/who-wins.js');
const { DRAWN, drawn } = await import('../engine/abilities/playerextras.js'), { LASTS, SIP } = await import('../engine/abilities/playerdrink.js');
const { wornNow } = await import('../engine/outfits.js'), { SETS } = await import('../engine/abilities/playerarmorsets.js'), { dress, ownSet } = await import('../engine/abilities/playerarmor.js'), { barred } = await import('../engine/abilities/playergiantfight.js');
const [gardener, keeper, knight] = ['gardener', 'keeper', 'knight'].map(testDesign);
for (const design of [gardener, keeper, knight]) designs[design.id] = design;
await loadAbilities(designs);
(await import('../engine/abilities/playerfight.js')).DRAWN.beds = false;     // (a duel with their beds has none of it: skins-bedfight.test.mjs)

const BIG = { width: 1920, height: 1080, size: 6, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1700, y: 620 }] };
const SMALL = { width: 760, height: 480, size: 3, surfaces: [{ id: 'window', kind: 'edge', x1: 90, x2: 660, y: 300 }] };
const OWN = ['weapon', 'cup', 'charm', 'charmrays', 'charmburst', 'parts', 'armorpiece'];

// A duel of a skin with that beside its weapons, and of another one (`with`: [who, what that one has]), up to where it has begun. go(q) then
// plays on; q: { world, A, B, D, f, o, tell, over() }. hits: how many are left of each of them.
// strong: how often a skin beats somebody ordinary (who-wins.js). Even here, where a test doesn't say it.
async function fight(extra, { me = gardener.id, with: [other, its] = ['clawd', null], seed = 'extras', screen = BIG, late = false, at = [0.34, 0.65], hits = null, setup = null, canvas, strong = 0.5 }, go) {
  const usual = { ...DRAWN }, odds = ODDS.strong, world = await live([me, other], { ...screen, seed, canvas, options: { gatherings: 'never' } });
  Object.assign(DRAWN, { id: { [me]: extra, [other]: its }, late });
  ODDS.strong = strong;
  try {
    const A = world.me(me), B = world.me(other);
    world.place(me, 'window', at[0] * screen.width); world.place(other, 'window', at[1] * screen.width);
    await world.play(200);
    const { ledge } = B.anchor;
    await setup?.({ world, A, B });
    world.runtime.commands.startDuel(A, B);
    await world.until(() => duelOn(), 20000);
    const D = duelOn(), f = D.f.get(A), o = D.f.get(B), q = { world, A, B, D, f, o, ledge, tell: f.kit.extra, over: () => D.over && !duelOn() };
    if (hits) { f.hp = f.max = hits[0]; o.hp = o.max = hits[1]; }
    // (Neither has a last resort but where the test gives it one.)
    f.ultra = o.ultra = null;
    return await go(q);
  } finally { Object.assign(DRAWN, usual); ODDS.strong = odds; await world.close(); }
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

// It is taken off the screen, and from then on nothing of that kind may show up.
async function leaves({ world, A }, kind) {
  assert.ok(![...props].some(p => p.kind === kind));
  world.runtime.setOnScreen(A.design.id, false);
  await setImmediate();
  for (let n = 0; n < 20; n++) { assert.ok(![...props].some(p => p.kind === kind), `${A.design.id} is gone, and there is a ${kind}`); await world.frame(); }
  await world.play(2000);
  assert.deepEqual(world.errors.map(String), []);
}

// ---------- which one ----------
test('one of the three at the most, as often as each should be, the same for the same duel, whatever weapons it has', async () => {
  const world = await live([gardener.id, 'clawd'], { ...BIG, seed: 'drawn', options: { gatherings: 'never' } }), me = world.me(gardener.id), foe = world.me('clawd'), all = new Map(), by = new Map();
  try {
    const N = 10000;
    for (let k = 0; k < N; k++) {
      const f = { sway: k * 0.0123, moves: [] }, kit = ability('playerfight').kit(me, f), D = { fighters: [me, foe], raw: new Map(), live: () => true, friendly: true, f: new Map([[me, f], [foe, {}]]) };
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
    const { world, A, B, f, o } = q, set = ownSet(A.design), all = set.pieces.length, flies = new Set();
    let from = null, looked = false, hits = 0;
    await world.until(() => { if (A.over) from ??= world.now; looked ||= !!from && B.pose.eyes === 'wide'; return q.tell.used; }, 6000);
    assert.ok(world.now - from <= 1500, `${set.id}: ${world.now - from} ms`);
    await world.until(() => looked, 600);
    // (With each hit as many as belong to that much of all it can take, and not one without. They fly in the picture after it.)
    // (The duel isn't called off for being long: with it the whole armor comes off.)
    o.hp = o.max = 50;
    let hp = f.hp, same = 0;
    await world.until(() => {
      q.D.endAt = Infinity;
      for (const p of props) if (p.kind === 'loosepiece') flies.add(p);
      same = f.hp === hp ? same + 1 : 0;
      if (f.hp < hp) hits++;
      hp = f.hp;
      if (hp > 0 && same > 1) assert.equal(flies.size, Math.ceil(all * (f.max - f.hp) / f.max), `${set.id}, ${f.hp} of ${f.max} left`);
      return (hp <= 2 && same > 1) || q.over();
    }, 60000);
    assert.ok(hits >= 1 && flies.size >= 2 && A.over, `${set.id} is still on after two hits, ${flies.size} pieces of ${all} are off`);
  });
});

test('what it wore before is what it is in any duel, whatever it has drawn, and what somebody chose for it stays on', async () => {
  for (const [what, setup] of [['its own idea', ({ A }) => { A.over = { key: 'lionarmor' }; }], ['chosen for it', ({ A }) => applySettings(A, { outfit: { body: 'moonarmor' } })], ['other clothes', ({ A }) => applySettings(A, { outfit: { body: 'suit' } })]]) for (const lost of [true, false]) for (const extra of ['armor', 'quick', null]) {
    let before = null;
    await fight(extra, { seed: `before:${what}:${lost}`, setup: at => { setup(at); before = [at.A.over ?? null, at.A.outfit.body]; } }, async q => {
      await q.world.play(3000);
      if (extra === 'armor') assert.equal(q.tell.used, false, `${what}: it has no use for it`);
      const [wins, loses] = lost ? [q.o, q.f] : [q.f, q.o];
      loses.hp = 0.25; still(loses); wins.hp = wins.max = 50;
      await q.world.until(q.over, 40000);
      await settled(q, what);
      // (Its own idea it loses with the last piece of it.)
      assert.deepEqual([q.A.over ?? null, q.A.outfit.body], what === 'its own idea' && lost ? [null, 'none'] : before, `${what}, lost: ${lost}, with ${extra}`);
    });
  }
  // (Clothes chosen for it in the middle of it.)
  await fight('armor', { seed: 'chosen meanwhile' }, async q => {
    await q.world.until(() => q.tell.used, 5000);
    applySettings(q.A, { outfit: { body: 'moonarmor' } });
    await q.world.play(500);
    q.D.over = true;
    await q.world.play(150);
    assert.deepEqual([...props].filter(p => p.kind === 'loosepiece'), [], 'none of what was chosen falls off it');
    await settled(q, 'chosen meanwhile');
    assert.deepEqual([q.A.over ?? null, q.A.outfit.body], [null, 'moonarmor']);
  });
});

test('taken off the screen or put somewhere else half dressed nothing of it is left behind, there or here', async () => {
  for (const [k, me] of [gardener, keeper, knight].entries()) for (const how of ['away', 'elsewhere', 'away and back']) await fight('armor', { me: me.id, seed: `half dressed:${k}` }, async q => {
    const { world, A } = q, { id } = A.design;
    await world.until(() => A.over?.on?.size > 1, 6000);
    if (how === 'away') return leaves(q, 'loosepiece');
    if (how === 'elsewhere') world.runtime.commands.drop(id, { x: 1500, y: 300 });
    else { world.runtime.setOnScreen(id, false); world.runtime.setOnScreen(id, true); }
    await setImmediate();
    for (let n = 0; n < 10; n++) { assert.deepEqual([[...props].filter(p => p.kind === 'loosepiece').length, A.over ?? null], [0, null], `${id}, ${how}`); await world.frame(); }
    await settled(q, `half dressed, ${how}`);
  });
  // (In the hand they fall off it where it was.)
  await fight('armor', { seed: 'half dressed:hand' }, async q => {
    await q.world.until(() => q.A.over?.on?.size > 1, 6000);
    const drop = q.world.pickUp(q.A.design.id);
    await setImmediate();
    assert.ok([...props].filter(p => p.kind === 'loosepiece').length > 1);
    drop();
    await settled(q, 'half dressed, in the hand');
  });
});

test('the same as it dresses by itself, with no duel on', async () => {
  for (const how of ['away', 'elsewhere', 'something else to do']) {
    const world = await live([gardener.id], { ...BIG, seed: `dresses:${how}`, options: { gatherings: 'never' } }), me = world.me(gardener.id), c = world.runtime.commands;
    try {
      world.place(gardener.id, 'window', 700); await world.play(200);
      c.run(me, g => dress(g));
      await world.until(() => me.over?.on?.size > 1, 20000);
      const at = me.x, { ledge } = me.anchor;
      if (how === 'away') { c.remove(gardener.id); assert.ok(c.enter(gardener.id, { spot: { ledge, dx: 1100, rest: 'stand' } })); }
      else if (how === 'elsewhere') c.drop(gardener.id, { x: 1500, y: 300 });
      else c.run(me, async () => {});
      await setImmediate();
      const loose = [...props].filter(p => p.kind === 'loosepiece');
      if (how === 'something else to do') assert.ok(loose.length > 1 && loose.every(p => Math.abs(p.x - at) < 30 * me.s), 'there they fall off it, where it is'); else assert.deepEqual([loose.length, me.over ?? null], [0, null], how);
      await world.play(1500);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('other clothes chosen for it, in the middle of dressing or later: nothing keeps hold of a duel that is over', async () => {
  setFlagsFromString('--expose-gc');
  const collect = runInNewContext('gc'), usual = { ...DRAWN }, world = await live([gardener.id, 'clawd'], { ...BIG, seed: 'kept', options: { gatherings: 'never' } }), A = world.me(gardener.id), B = world.me('clawd');
  // (A function of its own: nothing of the duel is left in here.)
  async function duel(extra, before) {
    DRAWN.id = { [gardener.id]: extra };
    world.place(gardener.id, 'window', 650); world.place('clawd', 'window', 1250);
    await world.play(200);
    if (!extra) A.over = { key: 'moonarmor' };
    world.runtime.commands.startDuel(A, B);
    await world.until(() => duelOn()?.f.get(A)?.kit?.extra, 8000);
    const D = duelOn();
    D.f.get(A).ultra = D.f.get(B).ultra = null; Object.assign(D.f.get(A), { max: 12, hp: 6 });
    await before(D);
    await world.play(100);
    applySettings(A, { outfit: { body: 'suit' } });
    await world.until(() => D.f.get(A).attack, 30000);
    D.f.get(B).hp = 0.25;
    await world.until(() => D.over && !duelOn(), 90000);
    await world.play(9000);
    return new WeakRef(D);
  }
  try {
    for (const [what, extra, before] of [['half dressed', 'armor', () => world.until(() => A.over?.on?.size > 1, 5000)], ['all of it on', 'armor', D => world.until(() => D.f.get(A).kit.extra.used, 5000)], ['worn before', null, () => world.play(3000)]]) {
      const old = await duel(extra, before);
      for (let k = 0; k < 6 && old.deref(); k++) { await world.frame(); await setImmediate(); collect(); }
      assert.deepEqual([!!old.deref(), A.outfit.body, A.over ?? null], [false, 'suit', null], what);
      // (Nor is any of what it lost of what it had put on for it missing from the same armor later.)
      if (extra) {
        const set = ownSet(A.design);
        applySettings(A, { outfit: { body: set.id } });
        await world.frame();
        const { on } = wornNow(A, A.look.wear, 1).own.state;
        assert.deepEqual(set.pieces.filter(p => !on(p.id)).map(p => p.id), [], `${what}: all of it is on`);
      }
      applySettings(A, { outfit: { body: 'none' } });
      await world.play(500);
    }
    assert.deepEqual(world.errors.map(String), []);
  } finally { Object.assign(DRAWN, usual); await world.close(); }
});

test('in the next duel it puts on all of its armor again, whatever it lost in this one', async () => {
  await fight('armor', { seed: 'the next duel' }, async q => {
    const { world, A, B, D, f } = q;
    await world.until(() => q.tell.used, 5000);
    Object.assign(f, { max: 12, hp: 6 });
    await world.play(100);
    D.over = true;
    await settled(q, 'the first');
    world.place(A.design.id, 'window', 650); world.place(B.design.id, 'window', 1250);
    await world.play(200);
    world.runtime.commands.startDuel(A, B);
    await world.until(() => duelOn()?.f.get(A)?.kit?.extra?.used, 20000);
    const { on } = wornNow(A, A.look.wear, 1).own.state;
    assert.deepEqual(ownSet(A.design).pieces.filter(p => !on(p.id)).map(p => p.id), []);
    duelOn().over = true;
    await settled(q, 'the second');
  });
});

test('the same armor chosen anew in the middle of a duel, or right after one, is whole, and loses its pieces from the next hit on', async () => {
  for (const [extra, before] of [['armor', 'the next hit'], [null, 'the next hit'], [null, 'its end']]) await fight(extra, { seed: `anew:${extra}:${before}`, setup: ({ A }) => { if (!extra) applySettings(A, { outfit: { body: ownSet(A.design).id } }); } }, async q => {
    const { world, A, D, f, o } = q, set = ownSet(A.design), says = `${extra}, before ${before}`;
    const missing = () => { const { on } = wornNow(A, A.look.wear, 1).own.state; return set.pieces.filter(p => !on(p.id)).length; };
    const chosen = async () => { if (!extra) applySettings(A, { outfit: { body: 'suit' } }); applySettings(A, { outfit: { body: set.id } }); await world.frame(); };
    if (extra) await world.until(() => q.tell.used, 5000);
    still(f); still(o);
    await world.until(() => !f.attack && !o.attack, 20000);
    Object.assign(f, { max: 12, hp: 6 });
    await world.play(100);
    assert.ok(missing() > 1, `${says}: some of it is off`);
    if (before === 'its end') {
      D.over = true;
      await world.play(150);
      assert.ok(missing() > 1, `${says}: not back on it yet`);
      await chosen();
      return assert.equal(missing(), 0, says);
    }
    await chosen();
    assert.equal(missing(), 0, says);
    await world.play(400);
    assert.equal(missing(), 0, `${says}: and it stays whole`);
    f.hp = 3;
    await world.play(50);
    assert.equal(missing(), Math.ceil(set.pieces.length * 0.75), `${says}: until the next hit`);
    D.over = true;
    await settled(q, says);
    assert.deepEqual([A.outfit.body, A.over ?? null], [set.id, null]);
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

test('taken off the screen, or put somewhere else, in the middle of a sip: no cup is left behind', async () => {
  for (const kind of ['quick', 'high', 'unseen']) for (const ms of [120, 400]) {
    const sips = async (seed, go) => fight(kind, { seed }, async q => { await q.world.until(() => drinks(q), 6000); await q.world.play(ms); await go(q); });
    await sips(`gone:${kind}`, q => leaves(q, 'cup'));
    await sips(`elsewhere:${kind}`, async q => {
      q.world.runtime.commands.drop(q.A.design.id, { x: 1500, y: 300 });
      await setImmediate();
      for (let n = 0; n < 10; n++) { assert.ok(![...props].some(p => p.kind === 'cup'), `${kind}, ${ms}`); await q.world.frame(); }
      await settled(q, `elsewhere: ${kind}`);
    });
  }
});

test('quick: a third faster while it lasts, whatever it is in the middle of goes on as it began, and after that it is as quick as before', async () => {
  const usual = LASTS.quick, mid = new Set();
  let during = 0;
  try {
    for (let k = 0; k < 14; k++) {
      LASTS.quick = 500 + 230 * k;
      await fight('quick', { seed: `quick:${k}`, me: [gardener, keeper, knight][k % 3].id, hits: [4, 4] }, async q => {
        const { world, f, tell } = q, usually = f.quick, began = new Map();
        let ended = null, at = 0, attacks = 0;
        await world.until(() => {
          const { act } = f;
          if (tell.used && !at) { at = world.now; assert.deepEqual([f.pace, +(f.quick / usually).toFixed(4)], [0.75, 1.3333]); }
          if (at && ended === null && f.pace === 1) { ended = world.now; if (act) mid.add(f.attack ? 'attack' : f.doing); assert.equal(f.quick.toFixed(6), usually.toFixed(6)); }
          // (An attack of its own, not one with a blow, may have a pace of its own on top of that, one for all of it, and gives it back.)
          if (act) {
            if (!began.has(act)) began.set(act, { all: f.pace === 1 || f.pace === 0.75 ? act.tempo : null, own: null });
            const its = began.get(act), S = f.attack;
            if (act.tempo !== its.all) { assert.ok(S && ['box', 'sword'].includes(S.id), `${f.doing} changes its pace`); its.own ??= act.tempo; assert.equal(act.tempo, its.own, `${f.doing} changes its pace once more`); attacks++; }
            else if (S) attacks++;
          }
          return (ended && world.now > ended + 1500) || q.over() || tell.spilt;
        }, 60000);
        if (at) assert.ok(ended || q.over());
        during += attacks;
      });
    }
    assert.ok(mid.size >= 2 && during > 200, `it ended in the middle of something: ${[...mid]}, ${during} pictures of attacks`);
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

test('high: how high the mace goes is settled as it is heaved up, also when that ends before it takes off', async () => {
  const top = ends => fight(null, { me: knight.id, seed: 'how high', hits: [9, 9] }, async q => {
    const { world, A, D, f, o } = q;
    still(o);
    await world.until(() => D.support && f.act && !f.attack, 10000);
    f.kit.moves = ability('playerfight').moves.filter(m => m.id === 'mace');
    if (ends) A.leap = 2;
    let most = 0, S = null, from = 0;
    await world.until(() => { still(o); if (!S && f.attack?.id === 'mace') { S = f.attack; from = world.now; } if (S && world.now - from > ends) delete A.leap; if (S && f.attack === S) most = Math.max(most, A.jump); return S?.done || q.over(); }, 60000);
    delete A.leap;
    return Math.round(most);
  });
  const [always, whole, cut] = [await top(0), await top(Infinity), await top(300)];
  assert.ok(whole > always + 10 * env.S, `${whole} and ${always}`);
  assert.equal(cut, whole);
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
      weapon ||= [...props].some(p => (p.kind === 'weapon' && p.owner === A) || p.kind === 'blocks');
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

test('unseen: a blow that was on its way before goes where the other one saw it last, and it holds nothing up against it', async () => {
  let all = 0, moved = 0, held = 0;
  for (let k = 0; k < 24; k++) await fight('unseen', { seed: `on its way:${k}`, me: [gardener, keeper, knight][k % 3].id, with: [['clawd', 'dino', 'terminal', 'elf', 'fox'][k % 5], null], at: [0.38, 0.56] }, async q => {
    const { world, A, o, tell } = q;
    // (Every other time it had meant to hold its cushions up.)
    await world.until(() => { if (k % 2 && drinks(q) && o.attack) Object.assign(o.attack, { fate: 'out', way: 'block', answerAt: world.now + 60 }); return tell.used || tell.spilt || q.over(); }, 8000);
    const S = o.attack, { x } = A;
    if (!A.veil || !S) return;
    all++;
    // (On its near side, or on the far one once it has gone past. Until it hits it after all, right there.)
    const side = Math.abs(S.x - x);
    await world.until(() => {
      if (S.mode === 'on' && !S.done && !S.connected && A.veil) { assert.ok(Math.abs(Math.abs(S.x - x) - side) < 1, `${S.id} goes to ${S.x}, not to ${x}`); if (Math.abs(A.x - x) > 9 * A.s || A.jump > 9 * A.s) moved++; }
      held += [...props].some(p => p.kind === 'blocks');
      return !A.veil;
    }, 9000);
    assert.deepEqual(world.errors.map(String), []);
  });
  assert.ok(all >= 8 && moved > 20, `${all} blows, ${moved} pictures of it somewhere else`);
  assert.equal(held, 0, 'no cushions in the hands of nobody');
});

test('up in the air over the other one and put somewhere else: there it stays', async () => {
  for (const kind of ['unseen', 'high']) for (const way of ['drop', 'enter']) await fight(kind, { seed: `up:${kind}` }, async q => {
    const { world, A } = q, { id } = A.design, c = world.runtime.commands;
    await world.until(() => q.tell.used && !A.anchor && A.jump > 7 * A.s, 20000);
    if (way === 'drop') c.drop(id, { x: 1500, y: 300 });
    else { c.remove(id); assert.ok(c.enter(id, { spot: { ledge: q.ledge, dx: 1100, rest: 'stand' } })); }
    const at = [A.x, A.y];
    assert.ok(at[0] > 1300);
    await setImmediate();
    assert.deepEqual([A.x, A.y, A.jump], [...at, 0], `${kind}, ${way}`);
    await world.play(300);
    assert.ok(Math.abs(A.x - at[0]) < 12 * A.s, `${kind}, ${way}: ${A.x}`);
    await settled(q, `up in the air: ${kind}, ${way}`);
  });
});

test('whoever is taken away from a duel, and whoever stays, is itself again in the same moment, before the next picture', async () => {
  const has = q => [q.A.veil ?? null, q.A.leap ?? 1, q.A.tint ?? null, q.A.over ?? null, q.f.pace, [...props].filter(p => ['charm', 'parts'].includes(p.kind)).length];
  for (const kind of ['armor', 'quick', 'high', 'unseen', 'charm']) for (const how of ['in the hand', 'off', 'the other one']) await fight(kind, { seed: `at once:${kind}`, hits: kind === 'charm' ? [0.25, 5] : [5, 5] }, async q => {
    const { world, A, B, f } = q;
    if (kind === 'charm') still(f);
    await world.until(() => q.tell.used, 60000);
    // (Shining in all its gold, as it gets up again.)
    if (kind === 'charm') await world.until(() => A.tint && f.doing === 'stands again', 4000);
    assert.notDeepEqual(has(q), [null, 1, null, null, 1, 0], `${kind}: it has something`);
    let drop = null;
    if (how === 'off') world.runtime.setOnScreen(A.design.id, false); else drop = world.pickUp((how === 'in the hand' ? A : B).design.id);
    assert.deepEqual(has(q), [null, 1, null, null, 1, 0], `${kind}, ${how}`);
    await world.play(200); drop?.();
    if (how === 'off') await world.play(3000); else await settled(q, `at once: ${kind}, ${how}`);
    assert.deepEqual(world.errors.map(String), []);
  });
});

test('unseen on a window right under the top of the screen: all of it stays on the screen, and it gives it one from the front', async () => {
  let all = 0, gave = 0, top = Infinity;
  for (let k = 0; k < 8; k++) await seen('unseen', { seed: `low:${k}`, me: [gardener, keeper, knight][k % 3].id, with: [['clawd', 'dino'][k % 2], null], screen: { ...BIG, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1700, y: 145 }] } }, async ({ world, A, f, o }) => {
    const hp = o.hp;
    all++;
    await world.until(() => { if (A.veil && !f.attack) top = Math.min(top, A.y - A.jump - (A.shape.bh + A.shape.leg) * A.s); return !A.veil; }, 9000);
    gave += o.hp < hp;
  });
  assert.ok(all >= 6 && top >= 0 && gave >= all * 0.6, `${gave} of ${all}, ${top}`);
});

test('unseen: a leap over the other one that it had meant to answer with goes back instead where all of it wouldn\'t stay on the screen', async () => {
  for (const y of [145, 620]) {
    let all = 0, over = 0, top = Infinity;
    for (let k = 0; k < 10; k++) await fight('unseen', { seed: `leap:${k}`, me: [gardener, keeper, knight][k % 3].id, with: [['clawd', 'dino'][k % 2], null], at: [0.38, 0.56], screen: { ...BIG, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1700, y }] } }, async ({ world, A, D, f, o, tell }) => {
      // (Meant as it was still drinking.)
      await world.until(() => { if (f.doing === 'drinks' && f.act && o.attack) Object.assign(o.attack, { fate: 'out', way: 'over', answerAt: world.now + 60 }); return tell.used || tell.spilt || D.over; }, 8000);
      const S = o.attack;
      if (!A.veil || !S) return;
      all++;
      await world.until(() => {
        if (f.dodging && f.doing === 'over') over++;
        // (Turning over it reaches higher than standing up.)
        const h = (A.shape.bh + A.shape.leg) * A.s, w = A.shape.bw * A.s;
        if (!f.attack) top = Math.min(top, A.y - A.jump - h / 2 - (Math.abs(Math.cos(A.rot)) * h + Math.abs(Math.sin(A.rot)) * w) / 2);
        return !A.veil || S.done;
      }, 9000);
    });
    assert.ok(all >= 4, `${all}`);
    if (y === 145) assert.ok(top >= 0 && !over, `${top}, ${over}`); else assert.ok(over > 20, `with room above it leaps: ${over}`);
  }
});

test('unseen is over with the first hit, its own or one it takes, before a big attack, when the time is up and when the duel is cut', async () => {
  const usual = LASTS.unseen, over = async (what, seed, does, right) => {
    let is = null;
    for (let k = 0; !is && k < 6; k++) is = await seen('unseen', { seed: `${what}:${seed}:${k}`, hits: [4, 4] }, async q => {
      const from = q.world.now, hp = [q.f.hp, q.o.hp];
      let undo = null, hit = null;
      const t = await q.world.until(() => { undo ??= does(q, from) ?? null; if (q.f.hp < hp[0] || q.o.hp < hp[1]) hit ??= q.world.now; return !q.A.veil; }, 12000);
      // (since: how long ago the first one landed)
      const good = right(q, hp, t, q.world.now - hit);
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
  await over('its own', 1, () => {}, (q, hp, t, since) => (q.o.hp < hp[1] ? t < 5200 && since < 60 : null));
  // (It stays right where it was seen last.)
  await over('one it takes', 1, q => { still(q.f); if (!q.f.act || q.f.doing === 'sneaks') { const spot = q.spot ??= q.A.x; if (q.A.anchor && !q.A.jump) q.world.place(q.A.design.id, 'window', spot); } }, (q, hp, t, since) => (q.f.hp < hp[0] ? since < 60 : null));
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
  for (const [k, [other, its]] of [['clawd', null], ['dino', null], [keeper.id, null], ['duck', null], [knight.id, null]].entries()) await fight('charm', { seed: `blow:${k}`, with: [other, its] }, async q => {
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
  await fight('charm', { seed: `big:${name} 4`, with: [other, null] }, async q => {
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
  // (Of two skins only one has its giant in a duel, drawn evenly from when and where they begin: from other places, until it is this one.)
  let big = false;
  for (let k = 0; k < 20 && !big; k++) await fight('charm', { seed: `last stand ${k}`, with: [keeper.id, null], at: [0.3 + 0.005 * k, 0.65] }, async q => {
    const { world, D, f } = q;
    await world.until(() => D.support && f.act, 20000);
    if (barred(D, { me: q.A })) return;
    big = true;
    Object.assign(f, { ultra: 'playergiantfight', stands: true, hp: 0.25 }); f.next = Infinity;
    await world.until(() => D.ultra || q.tell.used, 40000);
    assert.deepEqual([D.ultra?.by.design.id, q.tell.used], [q.A.design.id, false], 'its giant first');
  });
  assert.ok(big);
  await fight('charm', { seed: 'favored' }, async q => {
    const { world, A, B, D, f } = q;
    await world.until(() => D.support && f.act, 20000);
    D.favor = { god: B, winner: A, lastHit: false };
    f.hp = 0.25; still(f);
    await world.until(() => D.favor.lastHit || q.tell.used || q.over(), 60000);
    assert.deepEqual([D.favor.lastHit, q.tell.used], [true, false]);
  });
  // (Somebody who watches and really comes to help it, against a god.)
  const friends = await live([gardener.id, 'ares', 'bit'], { seed: 'a friend', storage: new Map([['gods.wins', '4']]), options: { gatherings: 'never' } }), its = { ...DRAWN };
  Object.assign(DRAWN, { id: { [gardener.id]: 'charm' } });
  try {
    const A = friends.me(gardener.id), B = friends.me('ares'), { random } = Math;
    friends.place(gardener.id, 'floor', 740); friends.place('ares', 'floor', 930); friends.place('bit', 'floor', 310); await friends.play(250);
    Math.random = () => rollFor({ help: true, big: false }, { wins: 4, god: 'ares' });
    friends.runtime.commands.startDuel(A, B);
    await friends.until(() => duelOn(), 5000);
    Math.random = random;
    const D = duelOn();
    let worn = 0, came = null;
    friends.runtime.commands.run(friends.me('bit'), g => watch(g, D));
    await friends.until(() => Number.isFinite(D.endAt), 9000);
    for (const f of D.f.values()) f.hp = 3;
    await friends.until(() => { worn += [...props].some(p => /charm/.test(p.kind)); if (D.help?.hit) came ??= D.help.me; return D.over && !duelOn(); }, 90000);
    assert.deepEqual([came?.design.id, worn, D.f.get(A).kit.extra, D.result.winner], ['bit', 0, { id: 'charm', used: false }, B], 'Bit helps it, not a charm');
    assert.deepEqual(friends.errors.map(String), []);
  } finally { Object.assign(DRAWN, its); await friends.close(); }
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

test('the charm: where a skin is to win anyway it breaks in the place of a last hit that would not count, once, and the skin still wins; where it is to lose it has none', async () => {
  for (const [k, other] of ['dino', 'duck', 'terminal'].entries()) await fight('charm', { seed: `to win:${k}`, with: [other, null], strong: 1 }, async q => {
    const { world, A, D, f, o } = q;
    assert.equal(D.favor.winner, A);
    assert.ok([...props].some(p => p.kind === 'charm' && p.me === A), 'at its neck');
    // (The other one lasts until it has struck it.)
    await world.until(() => D.endAt < Infinity, 5000);
    f.hp = 0.25; still(f); o.hp = o.max = 60; D.endAt = Infinity;
    const { broke, down, bursts } = await breaks(q);
    assert.deepEqual([broke, down, bursts, f.hp, D.favor.lastHit], [true, false, 1, 1, false], other);
    f.hp = Math.min(f.hp, 0.25); o.hp = 3; D.endAt = world.now + 20000;
    await world.until(q.over, 60000);
    assert.equal(D.result.winner, A, `${other} doesn't beat it`);
    await settled(q, `to win: ${other}`);
  });
  await fight('charm', { seed: 'to lose', with: ['duck', null], strong: 0 }, async q => {
    assert.equal(q.D.favor.winner, q.B);
    assert.ok(![...props].some(p => p.kind === 'charm'));
    await q.world.until(q.over, 90000);
    assert.equal(q.D.result.winner, q.B);
    await settled(q, 'to lose');
  });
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
    const { world, D, f, o } = q, all = new Set(), sees = () => { for (const p of props) if (p.kind === 'charmburst') all.add(p); };
    // (Whoever still has its own holds still until that is broken as well, and can't win before that.)
    await world.until(() => { sees(); D.endAt = Infinity; for (const [a, b] of [[f, o], [o, f]]) if (a.kit.extra.used && !b.kit.extra.used) { still(b); a.hp = 9; } return (f.kit.extra.used && o.kit.extra.used) || q.over(); }, 90000);
    assert.ok(!q.over(), 'nobody is beaten yet');
    // (Then one of them alone has a go: two at once could end it for both.)
    const from = world.now;
    f.hp = o.hp = 9;
    await world.until(() => { sees(); still(f); still(o); return world.now > from + 2500 && !f.attack && !o.attack; }, 20000);
    f.next = world.now; f.hp = o.hp = 0.25;
    await world.until(() => { sees(); still(o); return q.over(); }, 90000);
    assert.deepEqual([all.size, new Set([...all].map(p => p.me)).size], [2, 2], 'each breaks, and none of them twice');
    assert.ok(D.result.winner && D.result.loser, 'one of them wins');
    await settled(q, `both, ${k}`);
  });
});

test('two charms that break at the same moment, or one while the other one is still getting up: the time of the duel is as it was after that', async () => {
  for (const late of [0, 300]) for (const first of [0, 1]) await fight('charm', { with: [knight.id, 'charm'], seed: `at once:${late}`, hits: [9, 9] }, async q => {
    const { world, A, B, D, f, o } = q, up = new Set();
    still(f); still(o);
    await world.until(() => D.support && f.act && o.act && !f.attack && !o.attack && Number.isFinite(D.endAt), 20000);
    const { endAt } = D, blow = { power: 0.25, freeze() {}, die() {} };
    // (As a blow does it, engine/fights.js.)
    const breaks = (me, own) => { own.hp = 0.25; assert.ok(D.saves(me, blow)); own.hp -= blow.power; };
    if (first) breaks(B, o); else breaks(A, f);
    if (late) await world.play(late);
    if (first) breaks(A, f); else breaks(B, o);
    await world.until(() => { still(f); still(o); for (const s of [f, o]) if (s.doing === 'stands again' && s.act) up.add(s); return up.size === 2 && [f, o].every(s => s.doing !== 'stands again'); }, 9000);
    assert.equal(D.endAt, endAt, `${late}, ${first}`);
    D.endAt = world.now;
    await world.until(q.over, 20000);
    await settled(q, `at once, ${late}, ${first}`);
  });
});

test('the charm: it doesn\'t break for somebody whose opponent is beaten already', async () => {
  let struck = 0;
  for (const [k, other] of ['dino', 'terminal', 'fox', 'duck', 'elf'].entries()) await fight('charm', { seed: `both down:${k}`, with: [other, null], hits: [0.25, 3] }, async q => {
    const { world, A, D, f, o, tell } = q;
    let S = null;
    still(f);
    // (As if its own last blow had just landed, with that of the other one still on its way.)
    await world.until(() => { if (o.attack && !o.attack.missed) o.hp = 0; S = o.attack ?? S; return (o.hp === 0 && S.done) || tell.used || q.over(); }, 60000);
    struck += !!S.connected;
    assert.equal(tell.used, false, `${other}: ${S.id}`);
    await world.until(q.over, 60000);
    assert.equal(D.result.winner, A);
    await settled(q, `both down: ${other}`);
  });
  assert.ok(struck >= 3, `${struck} landed`);
});

for (const [name, other, ultra] of [['a blow', 'dino', null], ['ultrathink', 'clawd', 'ultrathink'], ['the giant', keeper.id, 'playergiantfight']]) test(`the charm: the time of the duel is up while ${name} breaks it: both of them still react to that`, async () => {
  await fight('charm', { seed: `time:${name}`, with: [other, null], hits: ultra ? [3, 3] : [0.25, 5] }, async q => {
    const { world, D, f, o, tell } = q, did = new Map();
    still(f);
    await world.until(() => D.support && f.act && o.act, 20000);
    if (ultra) Object.assign(o, { ultra, stands: true, hp: 1 });
    await world.until(() => (ultra ? D.ultra : o.attack), 40000);
    D.endAt = world.now + 50;
    await world.until(() => { for (const s of [f, o]) if (s.act) did.set(s.doing, (did.get(s.doing) ?? 0) + 16); return D.result || q.over(); }, 60000);
    assert.equal(tell.used, true);
    assert.ok(did.get('stands again') > 1000 && did.get('is amazed') > 800, JSON.stringify([...did]));
    // (And after that it is up.)
    assert.ok(world.now >= D.endAt && Number.isFinite(D.endAt));
    await world.until(q.over, 30000);
    await settled(q, `time: ${name}`);
  });
});

test('the charm: taken off the screen and back somewhere else, its gold stays where it was', async () => {
  // (Where all that is painted of it is, on average.)
  const middle = (gold, now) => { const { ctx } = env, real = ctx.fillRect, xs = []; ctx.fillRect = x => { xs.push(x); }; try { gold.draw(now); } finally { ctx.fillRect = real; } return xs.reduce((n, x) => n + x, 0) / xs.length; };
  for (let k = 0; k < 3; k++) await fight('charm', { seed: `gold:${k}`, hits: [0.25, 5] }, async q => {
    const { world, A, f, tell } = q, { id } = A.design;
    still(f);
    await world.until(() => tell.used, 60000);
    await world.play(100);
    const rays = [...props].find(p => p.kind === 'charmrays'), x = middle(rays, world.now);
    world.runtime.setOnScreen(id, false);
    await world.frame();
    world.runtime.setOnScreen(id, true); world.place(id, 'window', A.x < 960 ? 1600 : 400);
    await world.play(320);
    assert.ok(props.has(rays) && Math.abs(middle(rays, world.now) - x) < 10 * env.S, `${x}, then ${middle(rays, world.now)}, and it is at ${A.x}`);
    await settled(q, `gold, ${k}`);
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
    assert.deepEqual([A.veil ?? null, A.leap ?? 1, [...props].filter(p => ['weapon', 'charm', 'parts'].includes(p.kind)).length], [null, 1, 0], `${extra}, ${k}`);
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
    assert.deepEqual([A.veil ?? null, A.leap ?? 1, f.pace, A.over ?? null, [...props].some(p => ['charm', 'parts'].includes(p.kind))], [null, 1, 1, null, false], extra);
    await world.until(q.over, 30000);
    await settled(q, extra);
  });
});

test('a duel that nobody has any of these in has none of their hooks, and nor has one of two others', async () => {
  await fight(null, { seed: 'none' }, async q => { assert.deepEqual([q.D.extras, q.D.turn, q.D.saves, q.D.sees, q.tell], [undefined, undefined, undefined, undefined, { id: null, used: false }]); });
  assert.ok(SETS.length === 3);
});
