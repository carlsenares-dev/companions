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

const GOD = 'test-god', OTHER = 'test-challenger', DARING = 'test-daring', STRONG = 'test-strong', FAN = 'bit', SHOT = 'test-shot', ULTRA = 'test-ultra';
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
designs[DARING] = { ...designs[OTHER], id: DARING, fight: { daring: 0.25 } };

async function inFight({ roll, hits = [3, 3], fan = false, evil = false, opponent = OTHER, shown = false, wins = 0, first = GOD, extra = FAN }, run) {
  const world = await live(fan ? [first, opponent, extra] : [first, opponent], { seed: 'last exchange', options: { gatherings: 'never' } });
  try {
    world.place(first, 'floor', 600);
    world.place(opponent, 'floor', 890);
    if (fan) world.place(extra, 'floor', 245);
    await world.play(200);
    const god = world.me(first), other = world.me(opponent), watcher = world.me(extra);
    if (evil) god.evil = { until: Infinity, chased: new Set() };
    world.runtime.commands.runPair(god, other, (a, b) => {
      const random = Math.random;
      Math.random = () => roll;
      try { return duel(a, b, { hits, shown, wins, runHelper: world.runtime.commands.run,
        onGodResult: won => { world.recorded = won; } }); }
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
      const from = D.f.get(by), to = by === god ? o : f;
      from.next = clockNow();
      await world.until(() => from.attack, 4500);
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

for (const how of ['hold', 'same frame', 'past time']) {
  test('help is settled once through a finishing shot: ' + how, async () => {
    await inFight({ roll: .5, fan: true, wins: 4, hits: [1, 1] }, async ({ world, god, other, D, watcher, shot, end }) => {
      const first = await shot(other), second = how === 'same frame' && await shot(god);
      if (how === 'past time') { D.endAt = world.now; await world.play(180); }
      release.set(first, S => {
        if (how === 'hold') S.x = S.x;
        hit(S);
        if (second) { hit(second); release.set(second, () => {}); }
      });
      await world.until(() => first.done);
      assert.ok(D.favor.helper === watcher && D.favor.lastHit);
      assert.ok([...D.f.values()].every(f => f.hp > 0));
      const saved = D.help;
      assert.equal((await end()).winner, other);
      assert.ok(D.help === saved && saved.hit);
      assert.equal(world.recorded, false);
    });
  });
}

for (const first of [OTHER, 'zeus']) for (const asleep of [false, true]) {
  test('Aphrodite against ' + first + ' with Ares ' + (asleep ? 'asleep' : 'watching'), async () => {
    const original = designs[first];
    designs[first] = { ...original, moves: { ...original.moves, attack: SHOT }, fight: { ...original.fight, ultra: undefined } };
    try {
      // The ordinary challenger already has the win by the gods' roll. Ares
      // can still save her from its final shot.
      await inFight({ first, roll: first === OTHER ? .05 : .8, hits: [3, 1], opponent: 'aphrodite', fan: true, extra: 'ares' }, async ({ world, god, other, watcher, D, shot, end }) => {
        const S = await shot(god);
        watcher.sleeping = asleep;
        release.set(S, hit);
        assert.equal((await end()).winner, asleep ? god : other);
        assert.equal(D.favor?.helper === watcher, !asleep);
        assert.equal(world.recorded, first === OTHER && asleep ? false : undefined);
      });
    } finally { designs[first] = original; }
  });
}

for (const godWins of [true, false]) {
  test(`a two-hit blow on the last frame of a hold leaves the ${godWins ? 'god' : 'challenger'} able to win`, async () => {
    await inFight({ roll: godWins ? 0.8 : 0.05, hits: godWins ? [1, 3] : [3, 1], evil: !godWins }, async ({ world, D, god, other, f, o, shot, end }) => {
      const winner = godWins ? god : other, saved = godWins ? f : o;
      const S = await shot(godWins ? other : god);
      release.set(S, target => { target.x = target.x; assert.equal(saved.heldBy, S); hit(target); });
      await world.until(() => S.done);
      assert.equal(S.power, 2);
      assert.equal(saved.hp, 1);
      if (godWins) {
        await world.until(() => D.ultra);
        assert.ok(!f.heldBy && !f.back && god.anchor);
      }
      assert.equal((await end()).winner, winner);
      assert.equal(D.ultra?.by ?? null, godWins ? god : null);
      if (!godWins) {
        assert.equal(f.seen?.from, other);
        assert.ok(f.seen.connected && f.seen.hits, 'the challenger landed a plain blow');
      }
      assert.equal(god.evil, null);
    });
  });

  test(`both shots would finish in the same frame and the ${godWins ? 'god' : 'challenger'} wins`, async () => {
    await inFight({ roll: godWins ? 0.8 : 0.05, hits: [1, 1] }, async ({ world, D, god, other, f, o, shot, end }) => {
      const winner = godWins ? god : other, firstBy = godWins ? other : god;
      const first = await shot(firstBy), second = await shot(winner);
      release.set(first, S => { hit(S); hit(second); });
      await world.until(() => first.done);
      assert.ok((godWins ? f : o).hp > 0);
      assert.equal((await end()).winner, winner);
      assert.equal(D.ultra?.by ?? null, godWins ? god : null);
    });
  });

  test(`a shot in flight at the deadline can decide whether the ${godWins ? 'god' : 'challenger'} needs a reply`, async () => {
    await inFight({ roll: godWins ? 0.8 : 0.05, hits: [3, 3] }, async ({ world, D, god, other, f, o, shot, end }) => {
      const winner = godWins ? god : other, S = await shot(godWins ? other : god);
      D.endAt = world.now;
      await world.play(180);
      assert.deepEqual([f.hp, o.hp, D.ultra, D.result], [3, 3, null, null]);
      release.set(S, hit);
      await world.until(() => S.done);
      assert.ok(S.connected && S.firstAt > D.endAt);
      assert.equal((await end()).winner, winner);
      assert.equal(D.ultra?.by ?? null, godWins ? god : null);
    });
  });
}

test('a god in the lead after the last shot wins without its ultra', async () => {
  await inFight({ roll: 0.8 }, async ({ world, D, god, shot, end }) => {
    const S = await shot(god);
    D.endAt = world.now;
    release.set(S, hit);
    assert.equal((await end()).winner, god);
    assert.ok(S.connected && S.firstAt > D.endAt);
    assert.equal(D.ultra, null);
  });
});

test('daring changes the one roll at the start', async () => {
  for (const [opponent, chance] of [[OTHER, 0.1], [DARING, 0.25]]) for (const roll of [chance - 0.001, chance]) {
    await inFight({ opponent, roll }, async ({ world, D, god, other, end }) => {
      D.endAt = world.now;
      assert.equal((await end()).winner, roll < chance ? other : god);
    });
  }
});

test('two gods, or a god and one in godmode, end it with a big attack when their time is up; a duel that is only shown is a draw then', async () => {
  for (const opts of [{ opponent: 'artemis' }, { opponent: 'clawd' }, { shown: true }]) {
    await inFight({ roll: 0.8, ...opts }, async ({ world, D, god, other, end }) => {
      if (D.gods) D.gods.tries = false;
      D.endAt = world.now;
      const result = await end();
      if (opts.shown) return assert.deepEqual(result, { draw: true });
      assert.equal(result.winner, god, 'as many hits left: the one that began');
      assert.equal(result.loser, other);
      assert.deepEqual([...D.ultra.struck], [other]);
    });
  }
});

test('a shot that makes peace ends a favored duel without a finishing blow', async () => {
  await inFight({ roll: 0.05, hits: [3, 1] }, async ({ world, D, god, shot, end }) => {
    const S = await shot(god);
    release.set(S, target => { target.peace = true; hit(target); });
    assert.deepEqual(await end(), { peace: true, by: god });
    assert.equal(world.recorded, undefined);
    assert.equal(D.ultra, null);
  });
});

for (const when of ['before impact', 'after the foe is struck', 'after the watcher is struck']) {
  test(`a duel cut ${when} only leaves hits that landed`, async () => {
    await inFight({ roll: 0.8, fan: true }, async ({ world, D, god, other, watcher, o, end }) => {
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
      assert.deepEqual(await end(), { off: true });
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
  const builtIn = Object.keys(designs).filter(id => ![GOD, OTHER, DARING].includes(id));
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
  await inFight({ roll: 0.8 }, async ({ world, D, god, other, end }) => {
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
  await inFight({ roll: 0.05, hits: [3, 1] }, async ({ world, god, other, o, shot, end }) => {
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
    assert.equal((await end()).winner, other);
  });
});

test('a saved fighter hit at the top of a leap recoils before its reply', async () => {
  await inFight({ roll: 0.8, hits: [1, 3] }, async ({ world, D, god, other, shot, end }) => {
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
  await inFight({ roll: 0.8 }, async ({ world, D, god, end }) => {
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
  await inFight({ roll: 0.8, fan: true }, async ({ world, D, god, other, watcher, end }) => {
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
