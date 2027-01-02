import test from 'node:test';
import assert from 'node:assert/strict';
import { live, ids, designs } from './lib/live.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { overlap } from './fights/squares.mjs';
import { forget } from '../web/storage.js';
import { rollFor } from './lib/rolls.mjs';

const { ability } = await import('../engine/abilities.js');
const fights = await import('../engine/fights.js');
const { duelOn, watch } = fights;
const { bigAttack, dueling } = await import('../engine/duel.js');
const { hooks } = await import('../engine/hooks.js');
const { createStrikes } = await import('../runtime/strike.js');
const { props } = await import('../engine/stage.js');
const { tick, isCurrent } = await import('../engine/core.js');
const wins = 'gods.wins', bigs = 'gods.big';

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
  assert.equal(n, 56);
  assert.ok(friendsOf('apollo').includes('artemis'));
  assert.deepEqual(friendsOf('bit'), ['byte']);
  assert.ok(!friendsOf('bee').includes('frog'));
});

// Somebody comes to help, and the god ends it with its big attack, or with a blow; or nobody comes. (Never as the two with an attack of their own.)
const big = { pair: null, help: true, big: true, together: false }, blow = { ...big, big: false }, alone = { ...big, help: false };
const how = wants => (wants.big ? 'its big attack' : 'a blow');
async function match({ wants = blow, storage = new Map([[wins, '4']]), pair = ['ares', 'bit'], extras = ['byte'], side = 1,
  on = 'floor', from = on, surfaces, shown = false, seed } = {}, check) {
  const world = await live([...pair, ...extras], { storage, surfaces, seed, options: { gatherings: 'never' } });
  try {
    const [A, B, H] = [...pair, ...extras].map(world.me), commands = world.runtime.commands;
    world.place(pair[0], on, 740);
    world.place(pair[1], on, 740 + side * 190);
    extras.forEach((id, i) => world.place(id, from, 740 - side * (430 - i * 120)));
    await world.play(250);
    const random = Math.random, count = Number(storage?.get?.(wins)) || 0, roll = rollFor(wants, { wins: count });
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

test('the shared count reads again on a win, carries across runtimes, and is written once', async () => {
  const storage = new Map([[wins, '2']]), writes = [];
  storage.set = function (name, value) { if (name === wins) writes.push(value); return Map.prototype.set.call(this, name, value); };
  await match({ storage, extras: [], wants: alone }, async ({ D, time, end, A }) => {
    assert.equal(D.favor.wins, 2);
    Map.prototype.set.call(storage, wins, '12');
    time();
    assert.equal((await end()).winner, A);
    assert.equal(storage.get(wins), '13');
    assert.equal(storage.get(bigs), 'ares', 'and that it was by his big attack');
  });
  await match({ storage, extras: [], pair: ['zeus', 'bit'], wants: { ...alone, big: false } }, async ({ D, time, end, A }) => {
    assert.equal(D.favor.wins, 13);
    time();
    assert.equal((await end()).winner, A);
  });
  assert.deepEqual([storage.get(wins), storage.get(bigs)], ['14', 'ares']);
  // (Ares has ended his last one with it, so now it is a blow, whatever he draws; and then that is his last one.)
  await match({ storage, extras: [], wants: alone }, async ({ D, time, end, A }) => {
    assert.equal(D.favor.big, false);
    time();
    assert.equal((await end()).winner, A);
    assert.equal(D.ultra, null);
  });
  assert.deepEqual([storage.get(bigs), writes], ['', ['13', '14', '15']]);
});

test('a count is a whole decimal string, capped at 99, and works without storage', async () => {
  for (const value of ['99', '100', '2.5', '-1', '03', '4x', 4, null]) {
    const storage = value === null ? null : new Map([[wins, value], [bigs, 'not! a list']]);
    await match({ storage, extras: [], wants: { together: false } }, async ({ world, D, time, end, A }) => {
      assert.equal(D.favor.wins, value === '99' ? 99 : 0);
      D.f.get(A).hp = 5;
      time();
      await end();
      assert.equal(world.runtime.getPreference(wins), value === '99' ? '99' : '1');
    });
  }
});

test('forgetting the website prefix clears the count only there, and whose last win was by a big attack', async () => {
  // (What is kept there are properties of its own, as in a browser.)
  const data = Object.create({ removeItem(name) { delete this[name]; } }), before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: data });
  try {
    await match({ extras: [], wants: { big: true, together: false }, storage: { set: (name, value) => { data['one.' + name] = value; } } }, async ({ time, end }) => {
      time();
      await end();
      assert.equal(data['one.' + wins], '1');
      assert.equal(data['one.' + bigs], 'ares');
      data['two.' + wins] = '5';
      forget('one.', new Set());
      assert.ok(!('one.' + wins in data) && !('one.' + bigs in data));
      assert.equal(data['two.' + wins], '5');
    });
  } finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage; }
});

for (const opts of [{ shown: true }, { shown: true, pair: ['bit', 'aphrodite'], extras: ['ares'] }, { pair: ['ares', 'zeus'] }, { pair: ['ares', 'clawd'] }, { pair: ['cat', 'bit'] }]) {
  test('the count skips ' + (opts.shown ? 'Show me, ' : '') + (opts.pair ?? ['ares', 'bit']).join(' and '), async () => {
    await match(opts, async ({ D, time, end, storage }) => {
      assert.equal(!!D.favor?.god, !!opts.shown);
      time();
      const { winner } = await end();
      // (Who wins is the same in a Show me: the god.)
      if (opts.shown) assert.ok(!D.runHelper && !D.help && winner === D.favor.god, 'and nobody comes to help');
      assert.deepEqual([...storage], [[wins, '4']]);
    });
  });
}

for (const wants of [blow, big]) for (const opts of [{}, { side: -1 }, { on: 'window', from: 'floor' }, { from: 'window' }]) {
  test('help from ' + JSON.stringify(opts) + ', and Ares ends it with ' + how(wants), async () => {
    await match({ wants, ...opts }, async ({ world, D, A, B, H, storage, time, end }) => {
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
      assert.ok(D.help.me === H && seen);
      assert.equal(shared, 0, 'pixels in common with a fighter');
      assert.equal(D.f.size, 2);
      assert.equal(result.winner, A);
      assert.equal(storage.get(wins), '5');
      if (wants.big) {
        assert.equal(D.ultra.targets.filter(o => o === H).length, 1);
        assert.ok(D.ultra.struck.has(H));
      } else assert.equal(D.ultra, null);
      assert.ok(D.help.up && D.help.lifted);
      assert.ok(Math.abs(B.x - H.x) < Math.abs(A.x - H.x), 'the helper reached its friend');
      assert.deepEqual([D.f.get(A).hp > 0, D.f.get(B).hp], [true, 0]);
      assert.ok(!B.pose.sit && !B.tint && B.anchor);
      assert.ok(!H.tint && !H.moving && H.anchor);
    });
  });
}

test('both carried targets land before they sit and the helper reaches its friend', async () => {
  await match({ wants: big }, async ({ world, D, A, B, H, time, end }) => {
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
    runPair(world.me(id), world.me('bit'), (a, b) => fights.duel(a, b, { wins: 7, plan: blow, runHelper: run }));
    await world.until(() => duelOn());
    const D = duelOn();
    await world.until(() => D.result, 40000);
    if (seed === 353) {
      assert.ok(D.help?.hit);
    } else assert.ok(D.favor.checked && (!D.help || D.help.hit));
    assert.equal(D.result.winner.design.id, id);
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
    assert.deepEqual({ who: D.help.me.design.id, hits: !!D.help.hit, winner: winner?.design.id }, { who: 'byte', hits: true, winner: 'ares' }, `side ${side}, ${i}`);
  });
  assert.ok(came >= 4, `${came} of 16 came`);
});

// (No blow beats her, and he comes all the same. That isn't counted, whatever he turned.)
for (const extras of [['ares'], ['ares', 'byte']]) test(`Ares comes at the blow that would take Aphrodite's last hit${extras[1] ? ', and not the friend of the other one' : ''}`, async () => {
  await match({ pair: ['bit', 'aphrodite'], extras, wants: big }, async ({ world, D, A, B, H, storage, end }) => {
    let behind = false, shared = 0;
    const came = new Set();
    world.runtime.on('drawn', now => {
      if (D.help) came.add(D.help.me);
      behind ||= !!D.help?.hit && (H.x - A.x) * (B.x - A.x) < 0 && H.anchor?.ledge.id === A.anchor?.ledge.id;
      if (D.help && !D.result) for (const me of D.fighters) shared = Math.max(shared, overlap(H, me, now).n);
    });
    D.f.get(A).hp = 9;
    D.f.get(B).hp = 1;
    const result = await end();
    assert.deepEqual([...came], [H]);
    assert.ok(D.help.rescue && D.help.hit && behind);
    assert.equal(result.winner, B);
    assert.equal(shared, 0);
    assert.deepEqual([...storage], [[wins, '4']]);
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
    assert.ok(D.favor.checked && !D.help);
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
    assert.ok(!D.help.hit && result.winner === A);
  });
});

test('a companion at the landing spot blocks the trip', async () => {
  await match({ extras: ['byte', 'duck'] }, async ({ world, D, time, end }) => {
    world.place('duck', 'floor', 570);
    time();
    await end();
    assert.ok(D.favor.checked && !D.help);
  });
});

for (const tooFar of [false, true]) test('Santa gets the nearest friend who can reach the fight, far=' + tooFar, async () => {
  await match({ pair: ['ares', 'santa'], extras: ['elf', 'krampus'] }, async ({ world, D, time, end }) => {
    if (tooFar) world.place('krampus', 'floor', 1520);
    time();
    await end();
    assert.equal(D.help?.me.design.id, tooFar ? 'elf' : 'krampus');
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
    assert.ok(D.favor.checked && !D.help);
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
    assert.ok(D.favor.checked && !D.help);
  });
});

test('a shared game keeps a friend out', async () => {
  await match({ extras: ['byte', 'duck'] }, async ({ world, D, H, commands, time, end }) => {
    commands.runPair(H, world.me('duck'), async g => { while (!D.result) await tick(g); });
    time();
    await end();
    assert.ok(D.favor.checked && !D.help);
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
      assert.equal(D.help?.me.design.id ?? null, chosen);
      assert.equal(D.watchers.size, 0);
    });
  });
}

// Whoever goes: the friend, and it ends as it was to end; or one of the two, and then it is won only where the last blow has landed already.
for (const wants of [blow, big]) for (const phase of ['arrival', 'hit', 'last', 'ending']) for (const id of ['byte', 'bit', 'ares']) {
  test(`${id} is called away at ${phase}, and Ares was to end it with ${how(wants)}`, async () => {
    await match({ wants, from: 'window' }, async ({ world, commands, D, A, B, H, time, end, storage }) => {
      time();
      await world.until(() => D.result || (phase === 'arrival' ? H.moving : phase === 'hit' ? D.help?.hit :
        phase === 'last' ? D.ultra?.on || D.f.get(A).attack?.final : D.help?.up), 30000);
      assert.ok(D.help && !D.result);
      commands.run(world.me(id), async () => {});
      const result = await end();
      if (id === 'byte') assert.equal(result.winner, A);
      else if (phase === 'ending') assert.deepEqual([result, D.f.get(B).hp], [{ winner: A, loser: B }, 0]);
      else assert.deepEqual(result, { off: true });
      assert.equal(storage.get(wins), result.winner ? '5' : '4');
      assert.ok(!H.tint && !H.moving && H.anchor && !H.jump);
      assert.ok(![...props].some(p => p.owner === H));
    });
  });
}

test('a helper that returns to watch is outside the earlier attack', async () => {
  await match({ wants: big }, async ({ world, D, H, commands, time, end }) => {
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
    await match({ from: 'window' }, async ({ world, D, A, H, time }) => {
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
      assert.ok(D.result.winner === A && !D.help.hit && !isCurrent(D.help.g));
      assert.deepEqual(world.errors.map(String), []);
    });
  });
}

// A god whose big attack holds both up in the air: the friend's way down takes a moment longer. (`at`: how long it has been going on.)
for (const [id, at] of [['cupid', 4000], ['anubis', 4500], ['persephone', 4400]]) for (const how of ['the opponent is clicked', 'the god is sent off']) {
  test(`${id} has both up in the air and ${how}: the opponent comes down once`, async () => {
    await match({ wants: big, pair: [id, 'bit'], surfaces: [] }, async ({ world, D, A, B, H, time, commands }) => {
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
