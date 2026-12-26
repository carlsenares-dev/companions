import test from 'node:test';
import assert from 'node:assert/strict';
import { live, ids } from './lib/live.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { forget } from '../web/storage.js';

const fights = await import('../engine/fights.js');
const { duelOn, watch } = fights;
const { props } = await import('../engine/stage.js');
const { tick, isCurrent } = await import('../engine/core.js');
const wins = 'gods.wins';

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
  assert.equal(n, 50);
  assert.deepEqual(friendsOf('bit'), ['byte']);
  assert.ok(!friendsOf('bee').includes('frog'));
});

test('one roll gives help, the winner and a joint counter independently', () => {
  const rnd = randomFrom(seedOf('friends')), random = Math.random;
  Math.random = () => assert.fail('extra draw');
  try {
    const rolls = Array.from({ length: 100000 }, () => rnd());
    for (const [count, p] of [0, .15, .35, .6, .85, .85].entries()) {
      const trials = rolls.map(r => fights.helpRoll(r, count));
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
  on = 'floor', from = on, surfaces, shown = false } = {}, check) {
  const world = await live([...pair, ...extras], { storage, surfaces, options: { gatherings: 'never' } });
  try {
    const [A, B, H] = [...pair, ...extras].map(world.me), commands = world.runtime.commands;
    world.place(pair[0], on, 740);
    world.place(pair[1], on, 740 + side * 190);
    extras.forEach((id, i) => world.place(id, from, 740 - side * (430 - i * 120)));
    await world.play(250);
    const random = Math.random;
    Math.random = () => roll;
    if (shown) commands.runPair(A, B, (a, b) => fights.duel(a, b, { shown }));
    else commands.startDuel(A, B);
    await world.until(() => duelOn(), 2000);
    Math.random = random;
    const D = duelOn();
    await world.until(() => Number.isFinite(D.endAt), 6000);
    for (const f of D.f.values()) f.hp = 3;
    const time = () => { D.endAt = world.now; };
    const end = async () => {
      await world.until(() => D.result && [A, B, H].every(me => !me || me.idle), 36000);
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
  const data = new Map(), before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    get length() { return data.size; }, key: i => [...data.keys()][i], removeItem: name => data.delete(name),
  } });
  try {
    await match({ extras: [], storage: { set: (name, value) => data.set('one.' + name, value) } }, async ({ time, end }) => {
      time();
      await end();
      assert.equal(data.get('one.' + wins), '1');
      data.set('two.' + wins, '5');
      forget('one.');
      assert.equal(data.has('one.' + wins), false);
      assert.equal(data.get('two.' + wins), '5');
    });
  } finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage; }
});

for (const opts of [{ shown: true }, { pair: ['ares', 'zeus'] }, { pair: ['ares', 'clawd'] }, { pair: ['cat', 'bit'] }]) {
  test('the count skips ' + (opts.pair?.join(' and ') ?? 'Show me'), async () => {
    await match(opts, async ({ D, time, end, storage }) => {
      time();
      await end();
      assert.equal(D.favor, undefined);
      assert.equal(storage.get(wins), '4');
    });
  });
}

for (const roll of [small, god]) for (const opts of [{}, { side: -1 }, { on: 'window', from: 'floor' }, { from: 'window' }]) {
  test('help from ' + JSON.stringify(opts) + ' with ' + (roll === small ? 'Bit' : 'Ares') + ' winning', async () => {
    await match({ roll, ...opts }, async ({ world, D, A, B, H, storage, time, end }) => {
      let seen = false;
      world.runtime.on('drawn', () => {
        if (D.help?.hit && !D.ultra && !D.result && isCurrent(D.help.g)) {
          seen ||= (H.x - A.x) * (B.x - A.x) < 0 && H.anchor?.ledge.id === A.anchor?.ledge.id;
        }
      });
      time();
      const result = await end();
      assert.ok(D.favor.helper === H && seen);
      assert.equal(D.f.size, 2);
      assert.equal(result.winner, roll === small ? B : A);
      assert.equal(storage.get(wins), roll === small ? '0' : '5');
      if (roll === god) {
        assert.equal(D.ultra.targets.filter(o => o === H).length, 1);
        assert.ok(D.ultra.struck.has(H) && D.help.up);
      } else assert.ok(D.knelt && D.help.cheered);
      assert.ok(!H.tint && !H.moving && H.anchor);
    });
  });
}

test('a narrow ledge cannot take a third body', async () => {
  await match({ on: 'window', from: 'floor', surfaces: [{ id: 'window', kind: 'edge', x1: 660, x2: 1000, y: 600 }] }, async ({ D, time, end }) => {
    time();
    await end();
    assert.ok(D.favor.checked && !D.favor.helper);
  });
});

for (const [name, change] of Object.entries({
  asleep: { sleeping: true }, home: { atHome: true }, held: { held: true }, Still: { activity: 'still' }, evil: { evil: {} },
  moving: { moving: true }, game: { dancing: true }, busy: { idle: false }, invisible: { alpha: 0 }, off: { does: { 'fight.duel': false } },
})) test('no help while ' + name, async () => {
  await match({}, async ({ world, D, H, time }) => {
    time();
    await world.until(() => {
      Object.assign(H, change);
      return D.result || D.favor.checked;
    }, 18000);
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
    await end();
    assert.ok(!D.ultra.struck.has(H));
  });
});
