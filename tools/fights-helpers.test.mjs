import test from 'node:test';
import assert from 'node:assert/strict';
import { live, ids, designs } from './lib/live.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { overlap } from './fights/squares.mjs';
import { forget } from '../web/storage.js';

const { ability } = await import('../engine/abilities.js');
const fights = await import('../engine/fights.js');
const { helpRoll } = await import('../engine/fight-help.js');
const { duelOn, watch } = fights;
const { bigAttack, dueling } = await import('../engine/duel.js');
const { hooks } = await import('../engine/hooks.js');
const { createStrikes } = await import('../runtime/strike.js');
const { props } = await import('../engine/stage.js');
const { tick, isCurrent } = await import('../engine/core.js');
const wins = 'gods.wins';

// Exercise the ordinary helper counter, even when the friends know a shared attack.
designs.bit = { ...designs.bit, fight: { ...designs.bit.fight, with: {} } };

test('friends are built in, mutual and listed only once', async () => {
  const { friendsOf } = await import('../engine/friends.js');
  let n = 0;
  for (const id of ids) {
    const list = friendsOf(id);
    assert.equal(new Set(list).size, list.length);
    for (const other of list) {
      assert.ok(ids.includes(other) && other !== id && friendsOf(other).includes(id), id + ' and ' + other);
      n++;
    }
  }
  assert.equal(n, 54);
  assert.ok(friendsOf('apollo').includes('artemis'));
  assert.deepEqual(friendsOf('bit'), ['byte']);
  assert.ok(!friendsOf('bee').includes('frog'));
});

test('one roll gives help, the winner and a joint counter independently', () => {
  const rnd = randomFrom(seedOf('friends')), random = Math.random;
  Math.random = () => assert.fail('extra draw');
  try {
    const rolls = Array.from({ length: 100000 }, () => rnd());
    for (const [count, p] of [0, .15, .35, .6, .85, .85].entries()) {
      const trials = rolls.map(r => helpRoll(r, count));
      const helped = trials.filter(t => t.help), small = helped.filter(t => t.small);
      assert.ok(Math.abs(helped.length / trials.length - p) < .007);
      if (!count) continue;
      assert.ok(Math.abs(small.length / helped.length - .5) < .015);
      assert.ok(Math.abs(small.filter(t => t.together).length / small.length - 1 / 3) < .02);
      assert.ok(Math.abs(rolls.filter((r, i) => r < .1 && trials[i].help).length / 10000 - p) < .025);
    }
  } finally { Math.random = random; }
});

const small = .5, god = .5001;
async function match({ roll = small, storage = new Map([[wins, '4']]), pair = ['ares', 'bit'], extras = ['byte'], side = 1,
  on = 'floor', from = on, surfaces, shown = false, seed } = {}, check) {
  const world = await live([...pair, ...extras], { storage, surfaces, seed, options: { gatherings: 'never' } });
  try {
    const [A, B, H] = [...pair, ...extras].map(world.me), commands = world.runtime.commands;
    world.place(pair[0], on, 740);
    world.place(pair[1], on, 740 + side * 190);
    extras.forEach((id, i) => world.place(id, from, 740 - side * (430 - i * 120)));
    await world.play(250);
    const random = Math.random;
    Math.random = () => roll;
    // (Asked for by a person: they go to their places for it first.)
    if (shown) world.runtime.showMe.play(pair[0], 'fight.duel', { with: pair[1] });
    else commands.startDuel(A, B);
    await world.until(() => duelOn(), shown ? 12000 : 2000);
    Math.random = random;
    const D = duelOn();
    await world.until(() => Number.isFinite(D.endAt), 6000);
    for (const f of D.f.values()) f.hp = 3;
    const time = () => { D.endAt = world.now; };
    const end = async () => {
      await world.until(() => D.result && [A, B, ...extras.map(world.me)].every(me => !me || me.idle), 36000);
      assert.deepEqual(world.errors.map(String), []);
      return D.result;
    };
    await check({ world, D, A, B, H, storage, commands, time, end });
  } finally { await world.close(); }
}

test('the shared count reads again on a win, carries across runtimes and resets on a loss', async () => {
  const storage = new Map([[wins, '2']]);
  let writes = 0;
  storage.set = function (name, value) { if (name === wins) writes++; return Map.prototype.set.call(this, name, value); };
  await match({ storage, extras: [] }, async ({ D, time, end, A }) => {
    assert.equal(D.favor.wins, 2);
    Map.prototype.set.call(storage, wins, '12');
    time();
    assert.equal((await end()).winner, A);
    assert.equal(storage.get(wins), '13');
  });
  await match({ storage, extras: [], pair: ['zeus', 'bit'], roll: .02 }, async ({ D, time, end, B }) => {
    assert.equal(D.favor.wins, 13);
    time();
    assert.equal((await end()).winner, B);
    assert.equal(storage.get(wins), '0');
  });
  assert.equal(writes, 2);
});

test('a count is a whole decimal string, capped at 99, and works without storage', async () => {
  for (const value of ['99', '100', '2.5', '-1', '03', '4x', 4, null]) {
    const storage = value === null ? null : new Map([[wins, value]]);
    await match({ storage, extras: [] }, async ({ world, D, time, end, A }) => {
      assert.equal(D.favor.wins, value === '99' ? 99 : 0);
      D.f.get(A).hp = 5;
      time();
      await end();
      assert.equal(world.runtime.getPreference(wins), value === '99' ? '99' : '1');
    });
  }
});

test('forgetting the website prefix clears the count only there', async () => {
  // (What is kept there are properties of its own, as in a browser.)
  const data = Object.create({ removeItem(name) { delete this[name]; } }), before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: data });
  try {
    await match({ extras: [], storage: { set: (name, value) => { data['one.' + name] = value; } } }, async ({ time, end }) => {
      time();
      await end();
      assert.equal(data['one.' + wins], '1');
      data['two.' + wins] = '5';
      forget('one.', new Set());
      assert.equal('one.' + wins in data, false);
      assert.equal(data['two.' + wins], '5');
    });
  } finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage; }
});

for (const opts of [{ shown: true }, { shown: true, pair: ['bit', 'aphrodite'], extras: ['ares'] }, { pair: ['ares', 'zeus'] }, { pair: ['ares', 'clawd'] }, { pair: ['cat', 'bit'] }]) {
  test('the count skips ' + (opts.shown ? 'Show me, ' : '') + (opts.pair ?? ['ares', 'bit']).join(' and '), async () => {
    await match(opts, async ({ D, time, end, storage }) => {
      assert.equal(D.favor, undefined);
      time();
      await end();
      if (!D.gods) assert.equal(D.favor, undefined);              // (of two gods the stronger one ends it)
      if (opts.shown) assert.ok(!D.runHelper && !D.help, 'and nobody comes to help');
      assert.equal(storage.get(wins), '4');
    });
  });
}

for (const roll of [small, god]) for (const opts of [{}, { side: -1 }, { on: 'window', from: 'floor' }, { from: 'window' }]) {
  test('help from ' + JSON.stringify(opts) + ' with ' + (roll === small ? 'Bit' : 'Ares') + ' winning', async () => {
    await match({ roll, ...opts }, async ({ world, D, A, B, H, storage, time, end }) => {
      let seen = false, shared = 0;
      world.runtime.on('drawn', now => {
        if (D.help?.g && isCurrent(D.help.g)) {
          for (const fighter of D.fighters) shared = Math.max(shared, overlap(H, fighter, now).n);
        }
        if (D.help?.hit && !D.ultra && !D.result && isCurrent(D.help.g)) {
          seen ||= (H.x - A.x) * (B.x - A.x) < 0 && H.anchor?.ledge.id === A.anchor?.ledge.id;
        }
      });
      time();
      const result = await end();
      assert.ok(D.favor.helper === H && seen);
      assert.equal(shared, 0, 'pixels in common with a fighter');
      assert.equal(D.f.size, 2);
      assert.equal(result.winner, roll === small ? B : A);
      assert.equal(storage.get(wins), roll === small ? '0' : '5');
      if (roll === god) {
        assert.equal(D.ultra.targets.filter(o => o === H).length, 1);
        assert.ok(D.ultra.struck.has(H) && D.help.up);
        assert.ok(Math.abs(B.x - H.x) < Math.abs(A.x - H.x), 'the helper reached its friend');
      } else assert.ok(D.f.get(A).hp === 0 && D.help.cheered);
      assert.ok(!H.tint && !H.moving && H.anchor);
    });
  });
}

test('both carried targets land before they sit and the helper reaches its friend', async () => {
  await match({ roll: god }, async ({ world, D, A, B, H, time, end }) => {
    const move = ability(D.f.get(A).ultra), old = move.ultra, sat = new Set(), falling = new Set();
    let reached = false, airborne = false;
    move.ultra = async (g, targets, strike) => {
      for (const me of targets) {
        strike.claim?.(me);
        Object.assign(me, { moving: true, anchor: null, jump: 120 });
      }
      await tick(g);
      for (const me of targets) assert.ok(strike(me));
      for (let i = 0; i < 80; i++) await tick(g);
    };
    try {
      world.runtime.on('drawn', () => {
        for (const me of [B, H]) {
          if (D.ultra?.struck.has(me) && !me.anchor && me.y < A.y) falling.add(me);
          if (!me.pose.sit) continue;
          sat.add(me);
          airborne ||= !me.anchor || !!me.jump;
        }
        reached ||= D.help?.up && !!B.anchor && !!H.anchor && Math.abs(B.x - H.x) < 120;
      });
      time();
      assert.equal((await end()).winner, A);
      assert.equal(falling.size, 2);
      assert.equal(sat.size, 2);
      assert.ok(!airborne && reached);
    } finally { move.ultra = old; }
  });
});

const overhead = [['zeus', 353], ['zeus', 106], ['zeus', 130], ['poseidon', 212], ['zeus', 365]];
for (const [id, seed] of overhead) test('a rescue has room after the fighters separate, ' + seed, async () => {
  const world = await live([id, 'bit', 'byte'], { width: 1920, height: 1080, size: 6, surfaces: [], occluders: [],
    seed: id + ':bit:' + seed, options: { gatherings: 'never' } });
  try {
    world.place(id, 'floor', 820);
    world.place('bit', 'floor', 1210);
    world.place('byte', 'floor', 200);
    await world.play(300);
    const { runPair, run } = world.runtime.commands;
    runPair(world.me(id), world.me('bit'), (a, b) => fights.duel(a, b, { wins: 7, runHelper: run }));
    await world.until(() => duelOn());
    const D = duelOn();
    await world.until(() => D.result, 40000);
    if (seed === 353) {
      assert.ok(D.help?.hit);
      assert.equal(D.result.winner.design.id, 'bit');
    } else assert.ok(D.favor.checked && (!D.help || D.help.hit));
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
});

// At the top of a leap over the other one both are at the same place: nobody can say then which side is free in a moment.
// So a friend is promised only where there is a way in from both, and then it does come.
test('a friend asked while one is right over the other comes once they are apart', async () => {
  let came = 0;
  for (const side of [1, -1]) for (let i = 0; i < 8; i++) await match({ side, seed: 'over:' + i }, async ({ world, D, A, B, H, time, end }) => {
    world.place('byte', 'floor', i % 2 ? B.x + side * 200 : 740 - side * 260);
    const free = D.canHelp;
    D.canHelp = me => { A.x = B.x; return free(me); };
    time();
    const { winner } = await end();
    if (!D.help) return;
    came++;
    assert.deepEqual({ who: D.help.me.design.id, hits: !!D.help.hit, winner: winner?.design.id }, { who: 'byte', hits: true, winner: 'bit' }, `side ${side}, ${i}`);
  });
  assert.ok(came >= 4, `${came} of 16 came`);
});

test('Ares comes in the middle of the last exchange, and it goes on with him', async () => {
  await match({ pair: ['bit', 'aphrodite'], extras: ['ares'], roll: .05, storage: new Map([[wins, '0']]) }, async ({ world, D, A, B, H, storage, time, end }) => {
    assert.equal(D.favor.winner, A);
    let last = false, behind = false, shared = 0;
    world.runtime.on('drawn', now => {
      last ||= !!D.f.get(A).attack?.final && !D.help;
      behind ||= !!D.help?.hit && (H.x - A.x) * (B.x - A.x) < 0 && H.anchor?.ledge.id === A.anchor?.ledge.id;
      if (D.help && !D.result) for (const me of D.fighters) shared = Math.max(shared, overlap(H, me, now).n);
    });
    time();
    const result = await end();
    assert.ok(last, 'the blow that would have decided it was on its way');
    assert.ok(D.help?.rescue && D.help.hit && behind);
    assert.equal(result.winner, B);
    assert.equal(shared, 0);
    assert.equal(storage.get(wins), '0');
  });
});

test('Ares comes also when a friend is there to help the other one, who goes back to its own life', async () => {
  await match({ pair: ['bit', 'aphrodite'], extras: ['byte', 'ares'] }, async ({ world, D, B, H, time, end }) => {
    const ares = world.me('ares'), came = [];
    world.runtime.on('drawn', () => { if (D.help && came.at(-1) !== D.help) came.push(D.help); });
    time();
    const result = await end();
    assert.deepEqual(came.map(h => h.me), [H, ares]);
    assert.ok(came[0].hit && came[0].closed && !isCurrent(came[0].g));
    assert.ok(came[1].rescue && came[1].hit);
    assert.equal(result.winner, B);
    for (const me of [H, ares]) assert.ok(me.idle && me.anchor && !me.moving && !me.jump && !me.tint, me.design.id);
  });
});

test('the friend that was asked is as busy as the two of the duel, until it is over', async () => {
  await match({ extras: ['byte', 'duck'] }, async ({ world, D, A, H, time, end }) => {
    const duck = world.me('duck'), { hittable } = createStrikes({ here: () => true, engaged: () => false, run() {}, settle() {}, mounted: () => false });
    assert.ok(hittable(H) === 'yes' && !dueling(H) && hittable(A) === 'busy');
    time();
    await world.until(() => D.help?.g, 6000);
    const { gen } = H;
    assert.ok(dueling(H) && hittable(H) === 'busy');
    assert.equal(hooks.takeAlong(duck, [H], async () => {}), false);
    hooks.makeRoom([duck], 4000);
    assert.equal(H.gen, gen);
    await end();
    assert.ok(D.help.hit && !dueling(H) && hittable(H) === 'yes');
  });
});

test('a friend that waits to be called keeps clear of the two', async t => {
  let booked = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) await match({ pair: ['zeus', 'aphrodite'], extras: ['ares'], seed }, async ({ world, D, B, H, time, end }) => {
    let from = 0, over = 0;
    world.place('ares', 'floor', 860);
    world.runtime.on('drawn', now => {
      if (!D.help || D.help.called) return;
      from ||= now;
      if (now - from > 400 && D.fighters.some(me => overlap(H, me, now).n)) over++;
    });
    D.f.get(B).hp = 1;
    await world.until(() => D.help || D.result, 30000);
    booked += !!D.help;
    time();
    await end();
    assert.ok(over <= 3, `seed ${seed}: ${over} frames over one of them`);
  });
  t.diagnostic(`asked for in ${booked} of 6`);
  assert.ok(booked >= 2);
});

test('a narrow ledge cannot take a third body', async () => {
  await match({ on: 'window', from: 'floor', surfaces: [{ id: 'window', kind: 'edge', x1: 660, x2: 1000, y: 600 }] }, async ({ D, time, end }) => {
    time();
    await end();
    assert.ok(D.favor.checked && !D.favor.helper);
  });
});

test('Ares raises his shield when the real thunderbolt would beat Aphrodite', async () => {
  await match({ pair: ['zeus', 'aphrodite'], extras: ['ares'] }, async ({ world, D, A, B, H, storage, time, end }) => {
    assert.ok(D.gods);
    D.gods.last = A;
    D.f.get(A).stands = true;
    D.f.get(A).hp = D.f.get(B).hp = 1;
    let shield = false, thunder = null;
    world.runtime.on('drawn', () => {
      if (D.ultra?.by === A) thunder = D.ultra;
      shield ||= H.pose.variant === 'noshield' && [...props].some(p => p.kind === 'item' && p.owner === H);
    });
    time();
    assert.ok((await end()).winner === B);
    assert.ok(thunder && shield && D.help.hit);
    assert.ok(!thunder.struck.has(B) && !thunder.targets.includes(H));
    assert.equal(storage.get(wins), '4');
  });
});

test('Aphrodite and Zeus finish their duel while Ares is asleep', async () => {
  await match({ pair: ['zeus', 'aphrodite'], extras: ['ares'] }, async ({ world, D, A, B, H, storage, time, end }) => {
    assert.ok(D.gods);
    D.gods.last = A;
    D.f.get(A).hp = D.f.get(B).hp = 1;
    world.runtime.on('drawn', () => { H.sleeping = true; });
    time();
    const result = await end();
    assert.ok(D.ultra.struck.has(B));
    assert.equal(result.winner, A);
    assert.equal(D.help, undefined);
    assert.equal(storage.get(wins), '4');
  });
});

test('a god moved out of reach is not hit by a helper at the old window', async () => {
  await match({ on: 'window', from: 'floor' }, async ({ world, D, A, B, H, time, end }) => {
    time();
    await world.until(() => H.moving, 3000);
    await world.until(() => !H.moving, 2000);
    await world.play(120);
    world.place(A.design.id, 'floor', 980);
    const result = await end();
    assert.ok(!D.help.hit && result.winner === B);
  });
});

test('a companion at the landing spot blocks the trip', async () => {
  await match({ extras: ['byte', 'duck'] }, async ({ world, D, time, end }) => {
    world.place('duck', 'floor', 570);
    time();
    await end();
    assert.ok(D.favor.checked && !D.favor.helper);
  });
});

test('a joint counter hits in the same frame and decides the duel only once', async () => {
  await match({ roll: 4995.1 / 9999 }, async ({ D, A, B, time, end }) => {
    const before = D.hits;
    time();
    assert.ok((await end()).winner === B);
    assert.ok(D.help?.secondAt);
    assert.equal(D.f.get(A).seen.firstAt, D.help.secondAt);
    assert.equal(D.hits - before, 1);
  });
});

for (const tooFar of [false, true]) test('Santa gets the nearest friend who can reach the fight, far=' + tooFar, async () => {
  await match({ pair: ['ares', 'santa'], extras: ['elf', 'krampus'] }, async ({ world, D, time, end }) => {
    if (tooFar) world.place('krampus', 'floor', 1520);
    time();
    await end();
    assert.equal(D.favor.helper?.design.id, tooFar ? 'elf' : 'krampus');
  });
});

test('a visitor for Show me stays out even while free', async () => {
  await match({}, async ({ world, D, H, time }) => {
    await world.runtime.setOnScreen('byte', false);
    let visiting = false;
    let done = false;
    world.runtime.showMe.run('byte', 'shiftwiggle', { step: async g => {
      world.place('byte', 'floor', 300);
      visiting = true;
      while (!D.result) await tick(g);
    } }).then(() => { done = true; });
    await world.until(() => visiting, 4000);
    assert.ok(!world.runtime.getOptions().companions.includes('byte'));
    H.idle = true;
    assert.equal(D.canHelp(H), false);
    H.idle = false;
    time();
    await world.until(() => done && D.result, 20000);
    assert.ok(D.favor.checked && !D.favor.helper);
  });
});

for (const [name, change] of Object.entries({
  asleep: { sleeping: true }, home: { atHome: true }, held: { held: true }, Still: { activity: 'still' }, evil: { evil: {} },
  moving: { moving: true }, game: { dancing: true }, busy: { idle: false }, invisible: { alpha: 0 }, off: { does: { 'fight.duel': false } },
})) test('no help while ' + name, async () => {
  await match({}, async ({ world, D, H, time }) => {
    time();
    // Keep the condition true at the decision, also for an evil spell
    // which the director normally clears while the screen is paused.
    world.runtime.on('drawn', () => Object.assign(H, change));
    await world.until(() => D.result || D.favor.checked, 18000);
    assert.ok(D.favor.checked && !D.favor.helper);
  });
});

test('a shared game keeps a friend out', async () => {
  await match({ extras: ['byte', 'duck'] }, async ({ world, D, H, commands, time, end }) => {
    commands.runPair(H, world.me('duck'), async g => { while (!D.result) await tick(g); });
    time();
    await end();
    assert.ok(D.favor.checked && !D.favor.helper);
  });
});

for (const [count, extras, chosen] of [[4, ['byte', 'duck'], 'byte'], [3, ['duck'], 'duck'], [2, ['duck'], null], [4, ['zeus'], null]]) {
  test('watchers after ' + count + ' wins with ' + extras.join(' and '), async () => {
    await match({ storage: new Map([[wins, String(count)]]), extras }, async ({ world, commands, D, time, end }) => {
      for (const id of extras) commands.run(world.me(id), g => watch(g, D));
      await world.until(() => D.watchers.size === extras.length);
      time();
      await end();
      assert.ok(D.favor.checked);
      assert.equal(D.favor.helper?.design.id ?? null, chosen);
      assert.equal(D.watchers.size, 0);
    });
  });
}

for (const roll of [small, god]) for (const phase of ['arrival', 'hit', 'last', 'ending']) for (const id of ['byte', 'bit', 'ares']) {
  test('interrupt ' + id + ' at ' + phase + ' with roll ' + roll, async () => {
    await match({ roll, from: 'window' }, async ({ world, commands, D, A, B, H, time, end, storage }) => {
      time();
      await world.until(() => D.result || (phase === 'arrival' ? H.moving : phase === 'hit' ? D.help?.hit :
        phase === 'last' ? D.ultra?.on || D.f.get(B).attack?.final : D.help?.up || D.help?.cheered), 30000);
      assert.ok(D.help && !D.result);
      commands.run(world.me(id), async () => {});
      const result = await end();
      if (id === 'byte') assert.equal(result.winner, roll === small ? B : A);
      else {
        assert.deepEqual(result, { off: true });
        assert.equal(storage.get(wins), '4');
      }
      assert.ok(!H.tint && !H.moving && H.anchor && !H.jump);
      assert.ok(![...props].some(p => p.owner === H));
    });
  });
}

test('a helper that returns to watch is outside the earlier attack', async () => {
  await match({ roll: god }, async ({ world, D, H, commands, time, end }) => {
    time();
    await world.until(() => D.ultra);
    assert.ok(D.ultra.targets.includes(H));
    commands.run(H, g => watch(g, D));
    await world.until(() => D.watchers.has(H));
    assert.ok(!bigAttack().includes(H));
    await end();
    assert.ok(!D.ultra.struck.has(H));
  });
});

for (const cut of ['click', 'pick up', 'taken off screen', 'window gone', 'sleep']) {
  test('only the helper stops on ' + cut, async () => {
    await match({ from: 'window' }, async ({ world, D, B, H, time }) => {
      time();
      await world.until(() => D.help?.g && (cut === 'window gone' || H.moving), 4000);
      if (cut === 'window gone') world.screen.surfaces.length = 0;
      if (cut === 'sleep') H.sleeping = true;
      if (cut === 'taken off screen') await world.runtime.setOnScreen('byte', false);
      if (cut === 'pick up') world.pickUp('byte')();
      if (cut === 'click') {
        const { l, t, r, b } = H.bbox;
        const where = { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 };
        assert.ok(world.send({ type: 'down', ...where }));
        world.send({ type: 'up', ...where });
      }
      await world.until(() => D.result, 14000);
      assert.ok(D.result.winner === B && !D.help.hit && !isCurrent(D.help.g));
      assert.deepEqual(world.errors.map(String), []);
    });
  });
}

// A god whose big attack holds both up in the air: the friend's way down takes a moment longer. (`at`: how long it has been going on.)
for (const [id, at] of [['cupid', 4000], ['anubis', 4500], ['persephone', 4400]]) for (const how of ['the opponent is clicked', 'the god is sent off']) {
  test(`${id} has both up in the air and ${how}: the opponent comes down once`, async () => {
    await match({ roll: god, pair: [id, 'bit'], surfaces: [] }, async ({ world, D, A, B, H, time, commands }) => {
      time();
      await world.until(() => D.ultra?.by === A, 40000);
      await world.play(at);
      const feet = me => me.y - me.jump + me.bob, floor = B.anchor?.ledge.geom().y ?? 880, before = feet(B);
      assert.ok(Math.max(before, feet(H)) < floor - 60, `both are up there: ${before}, ${feet(H)}`);
      if (how === 'the god is sent off') commands.remove(id);
      else {
        const { l, t, r, b } = B.bbox, where = { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 };
        assert.ok(world.send({ type: 'down', ...where }));
        world.send({ type: 'up', ...where });
      }
      const leaps = [];
      let last = feet(B), since = Infinity;
      await world.until(() => {
        const now = feet(B);
        if (Math.abs(now - last) > 40) leaps.push([Math.round(last), Math.round(now)]);
        last = now;
        // (The duel is over only when the friend is down, too, and the opponent has been for a while by then.)
        if (D.result) since = Math.min(since, world.now);
        return world.now - since > 1500 && now === floor && B.idle;
      }, 12000);
      assert.deepEqual(leaps, []);
      assert.deepEqual(world.errors.map(String), []);
    });
  });
}
