import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { hopWithFriend, name, withAttack } from './lib/together-attack.mjs';
import { feet, steps } from './lib/ultra-bystanders.mjs';
import { ability, abilityNames, loadAbilities, registerAbilities } from '../engine/abilities.js';
import { duelOn, duelApart } from '../engine/duel.js';
import { duel, togetherOnce } from '../engine/fights.js';
import { friendsOf } from '../engine/friends.js';
import { cleanDesign } from '../engine/design-check.js';
import { togetherOf } from '../engine/fight-help.js';
import { isCurrent, wait } from '../engine/core.js';
import { rollFor } from './lib/rolls.mjs';

const wins = 'gods.wins', fixtureUltra = 'plainultra';
const own = { ...designs };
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

// Two who do their attack together. A: two who aren't gods against one (and where they can't, the friend helps). B: a god and another one against somebody
// ordinary.
const SETTLED = { A: { pair: 'hits', help: true }, B: { pair: null, big: true, together: true, help: false } };
const KINDS = Object.keys(SETTLED);
async function match({ kind = 'B', stand = 'across', side = 1, ledge = 'floor', shown = false,
  solo = false, twoGods = false, alone = false, busy = false, lateFriend = false, tight = false, reverse = false, edge = {}, options = {} } = {}, check) {
  const [a, b, friend] = kind === 'A' ? ['bit', 'ares', 'byte'] : ['bit', 'cat', 'byte'];
  const before = kind === 'A' ? 4 : 0, roll = rollFor(SETTLED[kind], { wins: before }), storage = new Map([[wins, String(before)]]);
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
    const surface = tight ? { ...narrow, x1: 646, x2: 1004 } : { ...narrow, ...edge };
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
      // (One that is kept busy has no rest of its own.)
      await world.until(() => D.result && world.runtime.inspect.cast.every(me => me.idle || (busy && me === F)), 25000);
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

for (const kind of KINDS) for (const stand of ['beside', 'across']) {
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
        assert.ok(D.ultra.struck.has(B));
        assert.equal(B.alpha, 1);
        assert.equal(hidden, false);
      });
    }
  });
}

for (const kind of KINDS) for (const who of ['friend', 'fighter', 'opponent']) {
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
          // (A: before the blow has landed it is the god who ends it.)
          const god = kind === 'A' && moment !== 'after';
          assert.equal(result.winner, god ? B : A);
          assert.equal(storage.get(wins), kind === 'B' ? '1' : god ? '5' : '0');
          assert.equal(soloBlows(), kind === 'B' && moment === 'booked' ? 1 : 0);
          if (kind === 'B' && ['start', 'before'].includes(moment)) assert.equal(D.ultra, null, 'it has ended it with a blow');
          assert.equal(D.f.get(result.loser).hp, 0, 'nobody is beaten without having been struck');
        } else if (moment === 'after') {
          assert.deepEqual([result.winner, result.loser], [A, B], 'it was won with the blow');
          assert.equal(storage.get(wins), kind === 'A' ? '0' : '1');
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

test('a pair of gods that has run to its end delivers its pending blow, then refuses a late call', async () => {
  await match({ kind: 'B', options: { automatic: true } }, async ({ A, B, D, plays, saved, accepted, end }) => {
    assert.equal((await end()).winner, A);
    assert.equal(plays.length, 1);
    assert.deepEqual(accepted, []);
    assert.deepEqual([...D.ultra.struck], [B]);
    assert.equal(saved[0](B), false);
  });
});

for (const stand of ['beside', 'across']) test(`an attack on a god that ends without having struck hasn't hit, and the god ends it: ${stand}`, async () => {
  await match({ kind: 'A', stand, options: { automatic: true } }, async ({ A, B, D, plays, saved, accepted, storage, end }) => {
    const { winner, loser } = await end();
    assert.deepEqual([winner, loser], [B, A]);
    assert.equal(plays.length, 1);
    assert.deepEqual(accepted, []);
    assert.ok(!D.ultra?.struck.has(B) && D.f.get(B).hp > 0);
    assert.equal(saved[0](B), false, 'and not afterwards either');
    assert.equal(storage.get(wins), '5');
  });
});

// (Their own window: with it gone before the impact they all fall, so the duel is off and nobody has won. After the impact nothing changes any more.)
for (const moment of ['booked', 'start', 'before', 'after']) test(`the window closes under the two and the god: ${moment}`, async () => {
  await match({ kind: 'A', ledge: 'window' }, async ({ A, B, D, world, plays, accepted, storage, end }) => {
    await world.until(() => moment === 'booked' ? D.help?.booked : plays.length, 8000);
    if (moment === 'before') await world.play(560);
    if (moment === 'after') await world.until(() => accepted.length);
    const hit = accepted.length;
    world.screen.surfaces.length = 0;
    const { winner = null } = await end();
    assert.equal(winner, hit ? A : null);
    if (moment !== 'before') assert.equal(hit > 0, moment === 'after');
    assert.equal(storage.get(wins), hit ? '0' : '4');
    assert.ok(accepted.length <= 1);
  });
});

for (const thrown of [false, true]) test(`beaten by two it sits there until the winner helps it up${thrown ? ', and an attack that has thrown it down itself does it no second time' : ''}`, async () => {
  for (const kind of KINDS) for (const stand of ['beside', 'across']) await match({ kind, stand, options: { thrown } }, async ({ A, B, D, world, accepted, end }) => {
    let high = 0, sat = 0, stood = 0, near = null, claps = 0;
    world.runtime.on('drawn', () => {
      if (!accepted.length) return;
      high = Math.max(high, D.met === undefined ? B.jump / B.s : 0);
      if (B.pose.sit) sat++;
      else if (sat && D.met === undefined) stood++;
      if (D.met !== undefined) near ??= Math.abs(A.x - B.x);
      claps += D.met === true && A.jump > 0 && B.jump > 0 && !B.pose.sit;
    });
    assert.equal((await end()).winner, A);
    const said = `${kind}, ${stand}: ${high.toFixed(1)} pixels up, sat ${sat} frames, stood up ${stood}, ${near} apart, ${claps} frames of clapping`;
    assert.ok(thrown ? high < 0.5 : high > 8, said);
    assert.ok(sat > 30 && !stood && D.met === true && near < 40 * B.s && claps > 5, said);
  });
});

for (const friendly of [true, false]) test(`thrown down by the attack of the two it keeps its eyes shut, ${friendly ? 'sits from the moment that is over' : 'until it reels and pops'}, and isn't lit up again`, async () => {
  let foe;
  // (It goes head over heels from the blow to the end of the attack.)
  const frame = (g, gF, part, t) => {
    if (part === 'after') Object.assign(Object.assign(foe, { jump: 14 * foe.s * Math.sin(Math.PI * t), rot: 2 * Math.PI * t, rotAround: 'center' }).pose, { eyes: 'closed' });
  };
  for (const kind of KINDS) for (const stand of ['beside', 'across']) await match({ kind, stand, options: { thrown: true, after: 480, frame } }, async ({ A, B, D, world, accepted, end }) => {
    foe = B;
    D.friendly = friendly;
    let frames = 0, awake = 0, stood = 0, lit = 0, reeled = 0, gone = false;
    world.runtime.on('drawn', () => {
      if (!accepted.length || D.ultra?.on !== false || D.met !== undefined || gone) return;
      gone = B.alpha < 0.5;
      if (gone) return;
      frames++;
      if (!B.pose.sit && ['wide', 'center'].includes(B.pose.eyes)) awake++;
      if (!B.pose.sit) stood++;
      if (['left', 'up', 'right', 'down'].includes(B.pose.eyes)) reeled++;
      if (B.tint && B.tint('#336699') !== '#336699') lit++;
    });
    assert.equal((await end()).winner, A);
    const said = `${kind}, ${stand}: of ${frames} frames after the attack ${awake} with its eyes open, ${stood} on its feet, ${reeled} reeling, ${lit} lit up`;
    assert.ok(frames > 30 && !awake && !lit, said);
    assert.ok(friendly ? !stood && !gone : reeled > 10 && gone, said);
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
      if (!options.twoGods) assert.equal(result.winner, A);
      assert.equal(D.help, undefined, 'no helper was booked');
    });
  });
}

test('a friend with no room for the attack of the two helps as any friend does, and the god wins', async () => {
  // (Its place beside the fighter would be past the end of the window.)
  await match({ kind: 'A', stand: 'beside', ledge: 'window', edge: { x1: 652 } }, async ({ B, F, D, plays, storage, end }) => {
    const result = await end();
    assert.deepEqual(plays, []);
    assert.equal(D.help?.me, F);
    assert.ok(D.help.hit && !D.ultra?.friend);
    assert.equal(result.winner, B);
    assert.equal(storage.get(wins), '5');
  });
});

// What can end the run of one of the two at any moment, as an ordinary attack has it. The attack has both of them high up, off to the
// side, larger and turned, and puts them down at once as it ends: that isn't where they were seen.
const ends = {
  'picked up': (world, me) => world.pickUp(me.design.id),
  clicked: (world, me) => {
    const { l, r, t, b } = me.bbox, at = { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 };
    assert.equal(world.send({ type: 'down', ...at }), me.design.id);
    world.send({ type: 'up', ...at });
  },
  'called to something else': (world, me) => { world.runtime.commands.run(me, async () => {}); },
  'sent off': (world, me) => { world.runtime.setOnScreen(me.design.id, false); },
  'without its window': world => { world.screen.surfaces.length = 0; },
};
for (const [how, cut] of Object.entries(ends)) for (const who of how === 'without its window' ? ['everybody'] : ['fighter', 'friend']) {
  test(`the two come down from where they were seen, at any moment: ${who} ${how}`, async () => {
    let high = 0;
    const faults = [];
    for (let i = 0; i < 30; i++) {
      const start = new Map(), moment = 16 + 32 * i;
      const options = { frame(g, gF, part, t) {
        const k = Math.sin(Math.PI * (part === 'before' ? t : 1 + t) / 2);
        for (const { me } of [g, gF]) {
          if (!start.has(me)) start.set(me, { x: me.x, s: me.s });
          const { x, s } = start.get(me);
          Object.assign(me, { moving: true, jump: 120 * k, x: x + 60 * k, s: s * (1 + .25 * k), rot: .15 * k, tint });
        }
        // (And the one it is aimed at.)
        for (const me of duelOn()?.fighters ?? []) if (me !== g.me && me !== gF.me) me.jump = 80 * k;
      } };
      await match({ kind: 'B', ledge: 'window', options }, async ({ A, B, F, D, world, plays, end }) => {
        const size = new Map([A, B, F].map(me => [me, me.s]));
        await world.until(() => plays.length, 8000);
        await world.play(moment);
        const me = who === 'friend' ? F : A;
        if (A.jump > 24) high++;
        // (Without its friend it ends it with a blow of its own, and dashes at the other one for that.)
        const far = (o, px) => { if (px > (how === 'without its window' || D.f.get(o)?.attack ? 32 : 20)) faults.push(`${moment} ms: ${o.design.id} went ${px.toFixed()} px in a frame`); };
        steps(world, [A, B, F], far);                    // (whoever is in the hand goes where that goes: it doesn't count)
        const letGo = cut(world, me);
        if (how === 'picked up') { await world.play(300); letGo(); }
        await end();
        for (const o of world.runtime.inspect.cast) {
          const is = { anchor: !!o.anchor, alpha: o.alpha, s: o.s, rot: o.rot, jump: o.jump, tinted: o.tint === tint };
          const other = Object.entries({ anchor: true, alpha: 1, s: size.get(o), rot: 0, jump: 0, tinted: false }).filter(([k, v]) => is[k] !== v).map(([k]) => `${k} ${is[k]}`);
          if (other.length) faults.push(`${moment} ms: ${o.design.id} isn't itself again: ${other.join(', ')}`);
        }
      });
    }
    assert.deepEqual(faults, []);
    assert.ok(high >= 22, `${high} of 30 cut up in the air`);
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
