import assert from 'node:assert/strict';
import test from 'node:test';
import { live, designs } from './lib/live.mjs';
import { cleanDesign } from '../engine/design-check.js';

const { registerAbilities } = await import('../engine/abilities.js');
const { clockNow, tick, wait } = await import('../engine/core.js');
const { duelOn } = await import('../engine/duel.js');
const { duel, watch } = await import('../engine/fights.js');
const { props } = await import('../engine/stage.js');
const { knockFlying } = await import('../engine/abilities/knockback.js');
const { default: shieldbash } = await import('../engine/abilities/shieldbash.js');

const GOD = 'test-god', OTHER = 'test-challenger', STRONG = 'test-strong', FAN = 'bit', SHOT = 'test-shot', ULTRA = 'test-ultra';
const aimed = new WeakSet(), release = new WeakMap();
const omitImpact = new WeakSet();
registerAbilities({
  [SHOT]: { range: 'far', moves: ['one', 'two', 'three', 'four'].map(id => ({ id, power: 2, move: {
    label: 'Test shot',
    async attack(g, S) {
      aimed.add(S);
      while (!release.has(S)) await tick(g);
      await release.get(S)(S, g);
    },
  } })) },
  [ULTRA]: { async ultra(g, [foe, ...fans], strike) {
    const prop = { kind: ULTRA, owner: g.me, draw() {} };
    props.add(prop);
    try {
      await wait(320, g);
      if (!omitImpact.has(g.me)) strike(foe);
      await wait(320, g);
      fans.forEach(strike);
      await wait(320, g);
    } finally { props.delete(prop); }
  } },
});

designs[GOD] = { ...designs.zeus, id: GOD, moves: { ...designs.zeus.moves, attack: SHOT }, fight: { ...designs.ares.fight, ultra: ULTRA } };
designs[OTHER] = { ...designs.artemis, id: OTHER, moves: { ...designs.artemis.moves, attack: SHOT }, fight: {} };
// (Strong, with a big attack, and no god: it fights ordinary duels.)
designs[STRONG] = { ...designs.ares, id: STRONG, fight: { ...designs.ares.fight, god: false } };

// How the god ends it, and whether somebody comes to help (plan: atTheBow in engine/who-wins.js).
const BIG = { big: true, together: false, help: false }, BLOW = { ...BIG, big: false }, HELPED = { ...BIG, help: true };

async function inFight({ roll = 0.8, plan = BIG, hits = [3, 3], fan = false, evil = null, opponent = OTHER, shown = false, wins = 0, first = GOD, extra = FAN }, run) {
  const world = await live(fan ? [first, opponent, extra] : [first, opponent], { seed: 'last exchange', options: { gatherings: 'never' } });
  try {
    world.place(first, 'floor', 600);
    world.place(opponent, 'floor', 890);
    if (fan) world.place(extra, 'floor', 245);
    await world.play(200);
    const god = world.me(first), other = world.me(opponent), watcher = world.me(extra);
    if (evil) world.me(evil).evil = { until: Infinity, chased: new Set() };
    world.runtime.commands.runPair(god, other, (a, b) => {
      const random = Math.random;
      Math.random = () => roll;
      try { return duel(a, b, { hits, shown, wins, plan, runHelper: world.runtime.commands.run,
        onGodResult: won => { assert.equal(world.recorded, undefined, 'only once'); world.recorded = won; } }); }
      finally { Math.random = random; }
    });
    await world.until(() => duelOn()?.endAt < Infinity);
    const D = duelOn(), f = D.f.get(god), o = D.f.get(other);
    // Keep the mock opponents' aim steady. The test releases each shot on the frame it needs.
    Math.random = () => 0.95;
    D.calm = 0;
    f.next = o.next = Infinity;
    if (fan) {
      world.runtime.commands.run(watcher, g => watch(g, D));
      await world.until(() => D.watchers.has(watcher));
    }
    const shot = async by => {
      const from = D.f.get(by), to = by === god ? o : f, { hp } = to;
      // (A god doesn't begin what would be its last blow as long as something else is to end it. So the other one has enough left as this one begins.)
      if (by === god && D.favor?.god) to.hp = 9;
      from.next = clockNow();
      await world.until(() => from.attack, 4500);
      to.hp = hp;
      const S = to.seen = from.attack;
      S.both = true;
      await world.until(() => aimed.has(S), 2200);
      return S;
    };
    const end = async () => {
      await world.until(() => !duelOn() && (!watcher || watcher.idle), 25000);
      assert.deepEqual(world.errors.map(String), []);
      assert.equal(props.size, 0);
      return D.result;
    };
    await run({ world, D, god, other, watcher, f, o, shot, end });
  } finally { await world.close(); }
}

const hit = S => { S.hit = 1; };

for (const how of ['hold', 'same frame', 'past time']) for (const big of [true, false]) {
  test(`somebody who comes to help is asked once through a finishing shot, and the god ends it with ${big ? 'its big attack' : 'a blow'}: ${how}`, async () => {
    await inFight({ plan: { ...HELPED, big }, fan: true, wins: 4, hits: [1, 1] }, async ({ world, god, other, D, watcher, shot, end }) => {
      const first = await shot(other), second = how === 'same frame' && await shot(god);
      if (how === 'past time') { D.endAt = world.now; await world.play(180); }
      release.set(first, S => {
        if (how === 'hold') S.x = S.x;
        hit(S);
        if (second) { hit(second); release.set(second, () => {}); }
      });
      await world.until(() => first.done);
      assert.ok(D.help?.me === watcher && D.favor.lastHit);
      assert.ok([...D.f.values()].every(f => f.hp > 0));
      const saved = D.help;
      const { winner, loser } = await end();
      assert.deepEqual([winner, loser], [god, other]);
      assert.ok(D.help === saved && saved.hit && saved.lifted);
      assert.equal(D.ultra?.by ?? null, big ? god : null);
      assert.equal(D.f.get(other).hp, 0);
      assert.equal(world.recorded, true);
    });
  });
}

for (const first of [OTHER, 'zeus']) for (const asleep of [false, true]) {
  test('Aphrodite against ' + first + ' with Ares ' + (asleep ? 'asleep' : 'watching'), async () => {
    const original = designs[first];
    designs[first] = { ...original, moves: { ...original.moves, attack: SHOT }, fight: { ...original.fight, ultra: undefined } };
    try {
      // (Zeus has no big attack here, so the two of them have an ordinary duel. Against somebody else she can't be beaten by that shot anyway,
      // and he comes even so. What he turns isn't counted.)
      await inFight({ first, hits: [3, 1], opponent: 'aphrodite', fan: true, extra: 'ares' }, async ({ world, god, other, watcher, D, shot, end }) => {
        const S = await shot(god);
        watcher.sleeping = asleep;
        release.set(S, hit);
        assert.equal((await end()).winner, asleep && first !== OTHER ? god : other);
        assert.equal(D.help?.me === watcher && D.help.rescue, !asleep);
        assert.equal(world.recorded, first === OTHER && asleep ? true : undefined);
      });
    } finally { designs[first] = original; }
  });
}

// Whoever strikes the last blow: none takes the god's last hit, and the other one's only the god's does, where nothing else is to end it.
for (const by of ['challenger', 'god']) {
  test(`a two-hit blow of the ${by} on the last frame of a hold leaves the other one up for the big attack`, async () => {
    await inFight({ hits: by === 'god' ? [3, 1] : [1, 3], evil: by === 'god' ? OTHER : null }, async ({ world, D, god, other, f, o, shot, end }) => {
      const kept = by === 'god' ? o : f, S = await shot(by === 'god' ? god : other);
      release.set(S, target => { target.x = target.x; assert.equal(kept.heldBy, S); hit(target); });
      await world.until(() => S.done);
      assert.equal(S.power, 2);
      assert.ok(kept.hp > 0 && kept.hp <= 1);
      await world.until(() => D.ultra);
      assert.ok(!kept.heldBy && !kept.back && kept.me.anchor);
      assert.equal((await end()).winner, god);
      assert.equal(D.ultra.by, god);
      assert.equal(other.evil, null);
      assert.equal(world.recorded, true);
    });
  });

  for (const plan of [BIG, BLOW]) {
    test(`both shots would finish in the same frame, the ${by}'s first, and the god ends it with ${plan.big ? 'its big attack' : 'a blow'}`, async () => {
      await inFight({ plan, hits: [1, 1] }, async ({ world, D, god, other, f, o, shot, end }) => {
        const first = await shot(by === 'god' ? god : other), second = await shot(by === 'god' ? other : god);
        release.set(first, S => { hit(S); hit(second); });
        await world.until(() => first.done);
        assert.ok(f.hp > 0);
        assert.equal(o.hp > 0, by !== 'god' || plan.big);
        assert.equal((await end()).winner, god);
        assert.equal(D.ultra?.by ?? null, plan.big ? god : null);
        assert.deepEqual([o.hp, world.recorded], [0, true]);
      });
    });

    test(`a shot of the ${by} in flight at the deadline still lands, and then the god ends it with ${plan.big ? 'its big attack' : 'a blow'}`, async () => {
      await inFight({ plan }, async ({ world, D, god, other, f, o, shot, end }) => {
        const S = await shot(by === 'god' ? god : other);
        D.endAt = world.now;
        await world.play(180);
        assert.deepEqual([f.hp, o.hp, D.ultra, D.result], [3, 3, null, null]);
        release.set(S, hit);
        await world.until(() => S.done);
        assert.ok(S.connected && S.firstAt > D.endAt);
        assert.equal((await end()).winner, god);
        assert.equal(D.ultra?.by ?? null, plan.big ? god : null);
        assert.deepEqual([o.hp, world.recorded], [0, true]);
      });
    });
  }
}

test('a god whose big attack has no room, or that has none, ends it with a blow', async () => {
  const before = designs[GOD], { ability } = await import('../engine/abilities.js');
  for (const how of ['no room', 'none']) {
    if (how === 'no room') ability(ULTRA).barred = () => true;
    else designs[GOD] = { ...before, fight: { ...before.fight, ultra: undefined } };
    try {
      await inFight({}, async ({ world, D, god, f, o, shot, other, end }) => {
        const S = await shot(other);
        f.hp = 1;
        release.set(S, hit);
        const { winner, ko } = await end();
        assert.deepEqual([winner, ko, D.ultra, o.hp, world.recorded], [god, true, null, 0, true], how);
      });
    } finally { delete ability(ULTRA).barred; designs[GOD] = before; }
  }
});

test('two gods, or a god and one in godmode, end it with a big attack when their time is up, and so does a god in a duel that is only shown', async () => {
  for (const opts of [{ opponent: 'artemis' }, { opponent: 'clawd' }, { shown: true }]) {
    await inFight(opts, async ({ world, D, god, other, end }) => {
      assert.equal(!!D.gods, !opts.shown);
      if (D.gods) D.gods.tries = false;
      D.endAt = world.now;
      const result = await end();
      assert.equal(world.recorded, undefined, 'none of these is counted');
      assert.equal(result.winner, god, 'as many hits left: the one that began');
      assert.equal(result.loser, other);
      assert.deepEqual([...D.ultra.struck], [other]);
    });
  }
});

// (The last one would end it for her, or for him: with the time up it has come to that already.)
for (const [what, setting] of [['Ares comes to Aphrodite', { first: OTHER, opponent: 'aphrodite', hits: [3, 1], fan: true, extra: 'ares' }],
  ['the god ends it with its big attack', { late: true }], ['the god ends it with a blow', { plan: BLOW, late: true }], ['somebody comes to help', { plan: HELPED, wins: 4, fan: true, late: true }]]) {
  test(`an arrow that makes peace goes before it: ${what}`, async () => {
    const { late, ...opts } = setting;
    await inFight(opts, async ({ world, D, god, other, f, o, shot, end }) => {
      const S = await shot(late ? other : god);
      if (late) { D.endAt = world.now; await world.play(180); }
      release.set(S, one => { one.peace = true; hit(one); });
      const result = await end();
      assert.ok(result.peace && !result.winner);
      assert.ok(f.hp > 0 && o.hp > 0);
      assert.ok(!D.help?.hit && !D.ultra && !D.won);
      assert.equal(world.recorded, undefined);
    });
  });
}

test('a shot that makes peace ends it without a finishing blow', async () => {
  await inFight({ hits: [3, 1] }, async ({ world, D, god, shot, end }) => {
    const S = await shot(god);
    release.set(S, target => { target.peace = true; hit(target); });
    assert.deepEqual(await end(), { peace: true, by: god });
    assert.equal(world.recorded, undefined);
    assert.equal(D.ultra, null);
  });
});

for (const when of ['before impact', 'after the foe is struck', 'after the watcher is struck']) {
  test(`a duel cut ${when} only leaves hits that landed, and is won only after the foe is struck`, async () => {
    await inFight({ fan: true }, async ({ world, D, god, other, watcher, o, end }) => {
      let popped = false;
      world.runtime.on('drawn', () => { popped ||= watcher.alpha < 0.5; });
      Math.random = () => 0.3;
      D.endAt = world.now;
      await world.until(() => D.ultra);
      assert.deepEqual(D.ultra.targets, [other, watcher]);
      if (when === 'before impact') await world.play(280);
      else await world.until(() => D.ultra.struck.has(when === 'after the foe is struck' ? other : watcher));
      const struck = [...D.ultra.struck];
      const drop = world.pickUp(GOD);
      await world.play(100);
      drop();
      assert.deepEqual(await end(), when === 'before impact' ? { off: true } : { winner: god, loser: other });
      assert.equal(world.recorded, when === 'before impact' ? undefined : true);
      assert.deepEqual([...D.ultra.struck], struck);
      assert.equal(o.hp, when === 'before impact' ? 3 : 0);
      assert.equal(popped, when === 'after the watcher is struck');
      assert.equal(watcher.alpha, 1);
      assert.equal(watcher.tint ?? null, null);
    });
  });
}

test('god, godmode and daring are checked and only accepted in built-in designs', () => {
  const base = { name: 'Outside', body: { kind: 'art', art: ['AA', 'AA'], palette: { A: '#345678' } } };
  const fight = { god: true, godmode: true, daring: 0.25, tempo: 1 };
  assert.deepEqual(cleanDesign({ ...base, fight }, { made: false }).design.fight, fight);
  assert.deepEqual(cleanDesign({ ...base, fight }).design.fight, { tempo: 1 });
  for (const daring of [-0.01, 0.51, '0.25']) {
    assert.deepEqual(cleanDesign({ ...base, fight: { ...fight, god: 1, godmode: 'true', daring } }, { made: false }).design.fight, { tempo: 1 });
  }
  for (const daring of [0, 0.5]) assert.equal(cleanDesign({ ...base, fight: { daring } }, { made: false }).design.fight.daring, daring);
});

test('only the thirteen built-in gods and Clawd have their respective fight flags', () => {
  const builtIn = Object.keys(designs).filter(id => ![GOD, OTHER].includes(id));
  assert.deepEqual(builtIn.filter(id => designs[id].fight?.god).sort(),
    ['anubis', 'aphrodite', 'apollo', 'ares', 'artemis', 'athena', 'bastet', 'cupid', 'hades', 'hermes', 'persephone', 'poseidon', 'zeus']);
  assert.deepEqual(builtIn.filter(id => designs[id].fight?.godmode), ['clawd']);
});

test("every god with an ultra of its own, Artemis and Hades, too, has the gods' rule against anybody else, and not against each other", async () => {
  const gods = ['ares', 'zeus', 'poseidon', 'artemis', 'hades', 'persephone'];
  for (const [id, other] of [...gods.map(id => [id, 'duck']), ['artemis', 'ares'], ['artemis', 'clawd'], ['hades', 'ares'], ['hades', 'clawd']]) {
    const world = await live([id, other], { seed: `rule:${id}:${other}`, options: { gatherings: 'never' } });
    try {
      world.place(id, 'floor', 600); world.place(other, 'floor', 890);
      await world.play(200);
      world.runtime.commands.startDuel(world.me(id), world.me(other));
      await world.until(() => duelOn()?.endAt < Infinity);
      const { favor, gods: equals } = duelOn();
      assert.deepEqual([favor?.god?.design.id ?? null, !!equals], other === 'duck' ? [id, false] : [null, true], `${id} against ${other}`);
    } finally { await world.close(); }
  }
});

test('an ultra that finishes with a target still due strikes it on return', async () => {
  await inFight({}, async ({ world, D, god, other, end }) => {
    omitImpact.add(god);
    D.endAt = world.now;
    assert.equal((await end()).winner, god);
    assert.deepEqual([...D.ultra.struck], [other]);
  });
});

for (const [name, motion] of [
  ['shield charge', (S, g) => shieldbash.attack(g, S)],
  ['knocked flying', (S, g) => knockFlying(g, S, Math.sign(S.x - g.me.x) || 1)],
]) test(`the saved challenger kicks while held after a ${name}`, async () => {
  await inFight({ hits: [3, 1] }, async ({ world, god, other, o, shot, end }) => {
    const S = await shot(god);
    release.set(S, motion);
    await world.until(() => S.connected && o.heldBy === S, 3500);
    let kicking = false, stillFor = 0, last = world.now;
    let before = [other.x, other.y, other.rot, other.pose.legs].join();
    while (!S.done) {
      await world.frame();
      kicking ||= other.pose.legs === 'kick';
      const after = [other.x, other.y, other.rot, other.pose.legs].join();
      if (before !== after) { before = after; last = world.now; }
      stillFor = Math.max(stillFor, world.now - last);
    }
    assert.ok(kicking, 'the challenger reacts while the attack still holds it');
    assert.ok(stillFor <= 300, `motionless for ${stillFor} ms`);
    assert.equal((await end()).winner, god);
  });
});

test('a saved fighter hit at the top of a leap recoils before its reply', async () => {
  await inFight({ hits: [1, 3] }, async ({ world, D, god, other, shot, end }) => {
    const S = await shot(other);
    release.set(S, async (target, g) => {
      god.anchor = null;
      god.jump = 48;
      hit(target);
      await wait(720, g);
    });
    await world.until(() => S.connected);
    let before = god.y - god.jump, biggestStep = 0, reacted = false;
    while (!S.done) {
      await world.frame();
      const feet = god.y - god.jump;
      biggestStep = Math.max(biggestStep, feet - before);
      before = feet;
      reacted ||= D.f.get(god).doing === 'is hit' || D.f.get(god).doing === 'comes down';
    }
    assert.ok(reacted, 'the fighter moves before the incoming attack ends');
    assert.ok(biggestStep < 16, `feet dropped ${biggestStep} px in one frame`);
    assert.equal((await end()).winner, god);
  });
});

test('a hovering fighter descends before the last exchange', async () => {
  await inFight({}, async ({ world, D, god, end }) => {
    D.f.get(god).flies = true;
    god.jump = 52;
    D.endAt = world.now;
    let before = god.y - god.jump, biggestStep = 0;
    await world.until(() => {
      const feet = god.y - god.jump;
      biggestStep = Math.max(biggestStep, feet - before);
      before = feet;
      return D.ultra;
    });
    assert.ok(biggestStep < 16, `feet dropped ${biggestStep} px in one frame`);
    assert.equal((await end()).winner, god);
  });
});

test('one with a big attack finishing an ordinary duel completes the real ultra after its first impact', async () => {
  const secondFan = 'duck';
  const world = await live([STRONG, OTHER, FAN, secondFan], { seed: 'winning ultra', options: { gatherings: 'never' } });
  try {
    for (const [id, x] of [[STRONG, 600], [OTHER, 750], [FAN, 250], [secondFan, 1090]]) world.place(id, 'floor', x);
    await world.play(200);
    const [ares, other, ...fans] = [STRONG, OTHER, FAN, secondFan].map(world.me);
    const random = Math.random;
    Math.random = () => 0.8;
    world.runtime.commands.startDuel(ares, other);
    await world.until(() => duelOn());
    Math.random = random;
    const D = duelOn(), f = D.f.get(ares), o = D.f.get(other);
    assert.ok(!D.favor && !D.gods && f.ultra);
    for (const fan of fans) world.runtime.commands.run(fan, g => watch(g, D));
    await world.until(() => D.watchers.size === fans.length && D.endAt < Infinity);
    Math.random = () => 0.3;
    o.hp = 0.75;
    o.next = o.runAt = o.open = Infinity;
    D.calm = 0;
    f.next = world.now;
    await world.until(() => D.ultra, 5000);
    Math.random = random;
    assert.equal(D.ultra.by, ares);
    assert.equal(f.doing, 'attacks');
    assert.equal(D.ultra.targets[0], other);
    assert.deepEqual(new Set(D.ultra.targets.slice(1)), new Set(fans));
    await world.until(() => D.ultra.struck.has(other), 12000);
    const impact = world.now;
    let before = ares.jump, drop = 0;
    while (D.ultra.on) {
      await world.frame();
      drop = Math.max(drop, before - ares.jump);
      before = ares.jump;
    }
    assert.ok(world.now - impact > 1500, 'the ultra runs through its return after impact');
    assert.ok(drop < 18, `Ares dropped ${drop} px in one frame`);
    assert.equal(ares.jump, 0);
    assert.deepEqual(D.ultra.struck, new Set([other, ...fans]));
    await world.until(() => !duelOn() && fans.every(me => me.idle), 25000);
    assert.equal(D.result.winner, ares);
    assert.deepEqual(world.errors.map(String), []);
    assert.equal(props.size, 0);
  } finally { await world.close(); }
});

test('an ultra skips a spectator who leaves before their impact and comes back to watch', async () => {
  await inFight({ fan: true }, async ({ world, D, god, other, watcher, end }) => {
    Math.random = () => 0.3;
    D.endAt = world.now;
    await world.until(() => D.ultra);
    assert.deepEqual(D.ultra.targets, [other, watcher]);
    await world.until(() => D.ultra.struck.has(other));
    const drop = world.pickUp(FAN);
    await world.until(() => !D.watchers.has(watcher), 300);
    await world.play(340);
    assert.ok(D.ultra.on);
    assert.deepEqual([...D.ultra.struck], [other]);
    assert.equal(watcher.tint ?? null, null);
    drop();
    world.place(FAN, 'floor', 245);
    world.runtime.commands.run(watcher, g => watch(g, D));
    await world.until(() => D.watchers.has(watcher), 300);
    let popped = false;
    world.runtime.on('drawn', () => { popped ||= watcher.alpha < 0.5; });
    assert.equal((await end()).winner, god);
    assert.deepEqual([...D.ultra.struck], [other]);
    assert.equal(popped, false);
  });
});
