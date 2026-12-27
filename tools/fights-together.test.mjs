import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { hopWithFriend, name, withAttack } from './lib/together-attack.mjs';
import { ability, abilityNames, loadAbilities, registerAbilities } from '../engine/abilities.js';
import { duelOn, duelApart } from '../engine/duel.js';
import { duel, togetherOnce } from '../engine/fights.js';
import { friendsOf } from '../engine/friends.js';
import { cleanDesign } from '../engine/design-check.js';
import { helpRoll, togetherOf } from '../engine/fight-help.js';
import { isCurrent, wait } from '../engine/core.js';

const wins = 'gods.wins', fixtureUltra = 'plainultra';
const own = { ...designs }, lowRoll = .5, godRoll = .5002;
const asGod = design => ({ ...design, fight: { ...design.fight, god: true, ultra: fixtureUltra } });
const narrow = { id: 'window', kind: 'edge', x1: 420, x2: 1180, y: 680 };
const tint = c => c;

test('one friend names the attack, both directions resolve it, and made designs drop it', async () => {
  registerAbilities({ [name]: hopWithFriend() });
  const design = withAttack(own.bit, 'byte');
  const a = { design }, b = { design: own.byte };
  assert.ok(abilityNames(design).includes(name));
  assert.equal(togetherOf(a, b).owner, a);
  assert.equal(togetherOf(b, a).owner, a);
  assert.equal(togetherOf(a, { design: withAttack(own.byte, 'bit') }), null);
  assert.equal(togetherOf({ design: withAttack(own.bit, 'ares') }, { design: own.ares }), null);
  assert.deepEqual(cleanDesign(design, { made: false }).design.fight.with, { byte: name });
  assert.equal(cleanDesign(design, { made: true }).design.fight?.with, undefined);
  const named = Object.values(own).filter(design => Object.keys(design.fight?.with ?? {}).length);
  await loadAbilities(Object.fromEntries(named.map(design => [design.id, design])));
  for (const design of named) for (const [friend, move] of Object.entries(design.fight.with)) {
    assert.ok(own[friend] && friendsOf(design.id).includes(friend), `${design.id} and ${friend} must be friends`);
    assert.ok(!own[friend].fight?.with?.[design.id], `${design.id} and ${friend} both name a move`);
    assert.ok(abilityNames(design).includes(move), move);
    const together = ability(move)?.together;
    assert.ok(['beside', 'across'].includes(together?.stand) && typeof together.play === 'function', move);
  }
});

test('a third of the original rolls select a pair, even at zero wins', () => {
  const samples = 9999;
  for (const wins of [0, 1, 4, 99]) {
    let pairs = 0;
    for (let i = 0; i < samples; i++) pairs += helpRoll((i + .5) / samples, wins).together;
    assert.equal(pairs, samples / 3);
  }
});

async function match({ kind = 'A', stand = 'across', side = 1, ledge = 'floor', shown = false,
  solo = false, twoGods = false, alone = false, busy = false, lateFriend = false, tight = false, reverse = false, options = {} } = {}, check) {
  const [a, b, friend] = kind === 'A' ? ['bit', 'ares', 'byte'] : ['bit', 'cat', 'byte'];
  const roll = kind === 'A' ? lowRoll : godRoll, storage = new Map([[wins, kind === 'A' ? '4' : '0']]);
  const plays = [], accepted = [], saved = [];
  let soloBlows = 0;
  registerAbilities({
    [name]: hopWithFriend({ stand, ...options, began(g, gF, targets, strike) { plays.push([g, gF, targets]); saved.push(strike); },
      blows(hits, twice) { accepted.push(...hits); assert.equal(twice, false); } }),
    [fixtureUltra]: { async ultra(g, targets, strike) { soloBlows++; await wait(160, g); targets.forEach(strike); } },
  });
  if (kind === 'B') { designs[a] = asGod(own[a]); designs[friend] = asGod(own[friend]); }
  if (twoGods) designs[b] = asGod(own[b]);
  if (reverse) {
    designs[a] = { ...designs[a], fight: { ...designs[a].fight, with: {} } };
    designs[friend] = withAttack(designs[friend], a);
  }
  else designs[a] = withAttack(designs[a], friend);
  let world;
  try {
    const surface = tight ? { ...narrow, x1: 646, x2: 1004 } : narrow;
    world = await live(solo ? [a, b] : [a, b, friend], { storage, surfaces: [surface], options: { gatherings: 'never' } });
    const [A, B, F] = [a, b, friend].map(world.me), commands = world.runtime.commands;
    world.place(a, ledge, 800 - side * (tight ? 48 : 100));
    world.place(b, ledge, 800 + side * (tight ? 54 : 100));
    if (F) world.place(friend, ledge, 800 + side * (tight ? 146 : 280));
    await world.play(250);
    if (busy) commands.setBusy(friend, true);
    if (lateFriend) world.runtime.setOnScreen(friend, false);
    const random = Math.random;
    Math.random = () => roll;
    try {
      if (shown || alone) commands.runPair(A, B, (g, gB) => duel(g, gB, { shown, alone }));
      else commands.startDuel(A, B);
      await world.until(() => duelOn());
    } finally { Math.random = random; }
    const D = duelOn();
    await world.until(() => Number.isFinite(D.endAt), 6000);
    if (lateFriend) {
      world.runtime.setOnScreen(friend, true);
      world.place(friend, ledge, 800 + side * 280);
      await world.until(() => F.idle, 3000);
    }
    // Let the deciding exchange take the stored roll with both fighters still up.
    D.f.get(A).hp = 2;
    D.f.get(B).hp = 3;
    D.endAt = world.now;
    const end = async () => {
      await world.until(() => D.result && world.runtime.inspect.cast.every(me => me.idle), 25000);
      assert.deepEqual(world.errors.map(String), []);
      return D.result;
    };
    const remove = me => world.runtime.setOnScreen(me.design.id, false);
    await check({ A, B, F, D, world, plays, accepted, saved, storage, end, remove, soloBlows: () => soloBlows });
  } finally {
    await world?.close();
    Object.assign(designs, own);
  }
}

for (const kind of ['A', 'B']) for (const stand of ['beside', 'across']) {
  test(`${kind} plays ${stand} on either side, on the floor and on a window`, async () => {
    for (const side of [-1, 1]) for (const ledge of ['floor', 'window']) {
      await match({ kind, stand, side, ledge, reverse: side === -1 }, async ({ A, B, F, D, world, plays, accepted, saved, storage, end }) => {
        let hidden = false;
        world.runtime.on('drawn', () => { hidden ||= B.alpha < .5; });
        assert.equal((await end()).winner, A);
        assert.equal(plays.length, 1);
        const [g, gF, targets] = plays[0];
        assert.equal(g.me, side === -1 ? F : A);
        assert.equal(gF.me, side === -1 ? A : F);
        assert.equal(targets[0], B);
        assert.ok(!targets.includes(A) && !targets.includes(F));
        assert.deepEqual(accepted, [true]);
        assert.equal(saved[0](B), false, 'calls after the move ends are refused');
        assert.equal(storage.get(wins), kind === 'A' ? '0' : '1');
        if (kind === 'A') assert.equal(D.help.hit, true, 'the side blow opened the god up');
        assert.equal(D.f.get(B).hp, 0);
        assert.ok(D.bowed || kind === 'B');
        assert.equal(B.alpha, 1);
        assert.equal(hidden, false);
      });
    }
  });
}

for (const kind of ['A', 'B']) for (const who of ['friend', 'fighter', 'opponent']) {
  test(`${kind} handles the ${who} leaving before, at the start, before the blow and after it`, async () => {
    for (const moment of ['booked', 'start', 'before', 'after']) {
      await match({ kind }, async ({ A, B, F, D, world, plays, accepted, saved, storage, end, remove, soloBlows }) => {
        await world.until(() => moment === 'booked' ? D.help?.booked : plays.length, 8000);
        if (moment === 'before') await world.play(240);
        if (moment === 'after') await world.until(() => accepted.length);
        remove({ friend: F, fighter: A, opponent: B }[who]);
        if (plays.length) assert.ok(plays[0].slice(0, 2).every(g => !isCurrent(g)), 'both attack tokens stop at once');
        const result = await end();
        if (who === 'friend') {
          assert.equal(result.winner, A);
          assert.equal(storage.get(wins), kind === 'A' ? '0' : '1');
          assert.equal(soloBlows(), kind === 'B' && moment === 'booked' ? 1 : 0);
          if (kind === 'B' && ['start', 'before'].includes(moment)) assert.equal(D.ultra.struck.size, 0);
        } else {
          assert.equal(result.off, true);
          assert.equal(storage.get(wins), kind === 'A' ? '4' : '0');
        }
        assert.ok(accepted.length <= 1);
        if (saved.length) assert.equal(saved[0](B), false);
        for (const me of [A, B, F].filter(me => world.runtime.inspect.cast.includes(me))) {
          assert.equal(me.alpha, 1, me.design.id);
          assert.equal(me.rot, 0, me.design.id);
          assert.ok(!me.moving || me.anchor, me.design.id);
        }
      });
    }
  });
}

test('a completed pair delivers its pending blow, then refuses a late call', async () => {
  await match({ kind: 'A', options: { automatic: true } }, async ({ A, B, D, plays, saved, accepted, end }) => {
    assert.equal((await end()).winner, A);
    assert.equal(plays.length, 1);
    assert.deepEqual(accepted, []);
    assert.deepEqual([...D.ultra.struck], [B]);
    assert.equal(saved[0](B), false);
  });
});

test('a god can pair with a friend who arrives after the duel starts', async () => {
  await match({ kind: 'B', lateFriend: true }, async ({ A, plays, end }) => {
    assert.equal((await end()).winner, A);
    assert.equal(plays.length, 1);
  });
});

for (const options of [{ kind: 'B', solo: true }, { kind: 'B', shown: true }, { kind: 'B', alone: true }, { kind: 'B', twoGods: true },
  { kind: 'B', busy: true }, { kind: 'B', ledge: 'window', tight: true }]) {
  test(`an ineligible pair never plays (${JSON.stringify(options)})`, async () => {
    await match(options, async ({ A, D, plays, end }) => {
      const result = await end();
      assert.deepEqual(plays, []);
      if (!options.shown && !options.twoGods) assert.equal(result.winner, A);
      assert.equal(D.help, undefined, 'no helper was booked');
    });
  });
}

test('all visible frames and sixty timed cuts settle the three runs', async () => {
  for (const who of ['bit', 'byte', 'cat']) {
    // The test ability changes its pose on every 16 ms frame over 960 ms.
    // Offset the timed cuts so they also land between frame boundaries.
    const moments = [...new Set([0, ...Array.from({ length: 60 }, (_, i) => i * 16),
      ...Array.from({ length: 60 }, (_, i) => i * 16 + 7)])];
    for (const moment of moments) {
      let tokens, complete = false, started;
      registerAbilities({ [name]: hopWithFriend({ began(g, gF) { tokens = [g, gF]; started = true; },
        frame(g, gF) { for (const token of [g, gF]) { token.me.tint = tint; token.me.rot = .15; } } }) });
      designs.bit = withAttack(own.bit, 'byte');
      const world = await live(['bit', 'byte', 'cat'], { options: { gatherings: 'never' } });
      try {
        for (const [id, x] of [['bit', 660], ['byte', 430], ['cat', 900]]) world.place(id, 'floor', x);
        const [A, F, B] = ['bit', 'byte', 'cat'].map(world.me);
        const commands = world.runtime.commands;
        commands.run(F, async gF => {
          commands.runPair(A, B, async (g, gB) => { try { await togetherOnce(g, gF, gB); } finally { complete = true; } });
          while (!complete) await wait(16, gF);
        });
        await world.until(() => started, 4000);
        if (moment % 16) { await world.play(moment - 7); world.pass(7); }
        else await world.play(moment);
        world.runtime.setOnScreen(who, false);
        await world.until(() => complete, 12000);
        assert.ok(tokens.every(token => !isCurrent(token)));
        duelApart(world.now);
        for (const me of world.runtime.inspect.cast) assert.ok(me.alpha === 1 && me.tint !== tint && me.rot === 0,
          `${who}, ${moment} ms, ${me.design.id}`);
        assert.deepEqual(world.errors.map(String), []);
      } finally { await world.close(); designs.bit = own.bit; }
    }
  }
});
