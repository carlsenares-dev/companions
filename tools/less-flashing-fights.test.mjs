// With less flashing (engine/less-flashing.js) nobody lets a big attack loose in a duel or under the evil spell, and nobody builds a giant for fun:
// an ordinary attack comes instead. Asked for with Show me they still play. Off, all of it is as ever.
//   node --test tools/less-flashing-fights.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { lessFlashing, setLessFlashing } = await import('../engine/less-flashing.js');
const { loadAbilities, readyUltras } = await import('../engine/abilities.js'), { duelOn } = await import('../engine/duel.js'), { props } = await import('../engine/stage.js');

const [gardener, keeper] = ['gardener', 'keeper'].map(key => { const design = testDesign(key); designs[design.id] = design; return design.id; });
await loadAbilities(designs);
const WITH = Object.keys(designs).filter(id => readyUltras(designs[id]).length);
const giants = () => [...props].filter(p => p.kind === 'giant');
afterEach(() => setLessFlashing(false));

const within = async (options, ids, run) => {
  const world = await live(ids, { surfaces: [], options: { gatherings: 'never' }, ...options });
  try { const got = await run(world); assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), []); return got; } finally { await world.close(); }
};
// One duel as the runtime starts it by itself, the others on screen watching, or helping. `last`: both down to their last hit but one, each with
// the heart for a last stand. Gives who let a big attack loose (null: nobody), who won, whether there was a giant and how long it took.
const duel = (a, b, { seed = 1, others = [], last = false } = {}) => within({ seed: `less:${seed}` }, [a, b, ...others], async world => {
  world.place(a, 'floor', 500); world.place(b, 'floor', 1000);
  others.forEach((id, i) => world.place(id, 'floor', 200 + 1200 * i / Math.max(1, others.length - 1)));
  await world.play(200);
  let D = null, by = null, giant = false;
  world.runtime.commands.startDuel(world.me(a), world.me(b));
  const took = await world.until(() => {
    if (!D) { D = duelOn(); if (D && last) for (const f of D.f.values()) Object.assign(f, { stands: true, hp: Math.min(f.hp, 2) }); }
    by ??= D?.ultra?.by.design.id ?? null; giant ||= giants().length > 0;
    return D && !duelOn();
  });
  assert.ok(D.result, `${a} and ${b}, ${seed}: it has an end`);
  return { by, giant, won: D.result.winner?.design.id ?? null, took };
});
const PAIRS = [...WITH.map((id, i) => [id, 'bit', { seed: i, last: true }]), ...WITH.map((id, i) => [id, WITH[(i + 3) % WITH.length], { seed: i, last: true }]),
  ['aphrodite', 'bit', { seed: 3, others: ['ares', 'cupid'] }], ['aphrodite', 'zeus', { seed: 4, others: ['ares'] }], ['apollo', 'clawd', { seed: 5, others: ['artemis'] }], ['bit', 'ares', { seed: 6, others: ['byte', 'aphrodite'] }],
  [gardener, keeper, { seed: 7 }]];

test('it is off to begin with', () => assert.equal(lessFlashing(), false));

test('in duels nobody lets a big attack loose, and each still ends', async () => {
  assert.ok(WITH.length >= 16, `${WITH.length} have one`);
  const loose = { off: 0, on: 0 };
  for (const on of [false, true]) for (const [a, b, how] of PAIRS) {
    setLessFlashing(on);
    const saw = await duel(a, b, how);
    if (saw.by) loose[on ? 'on' : 'off']++;
    if (on) assert.deepEqual([saw.by, saw.giant], [null, false], `${a} and ${b}`);
    assert.ok(saw.took < 90000, `${a} and ${b}: over in ${saw.took} ms`);
  }
  assert.equal(loose.on, 0);
  assert.ok(loose.off > PAIRS.length / 2, `else there are many: ${loose.off} of ${PAIRS.length}`);
});

test('a god wins the same duels with it, by an ordinary blow', async () => {
  let wins = 0, losses = 0;
  for (const [god, foe] of [['ares', 'bit'], ['zeus', 'fox'], ['athena', 'ghost'], ['aphrodite', 'bit']]) for (let seed = 1; seed <= 7; seed++) {
    setLessFlashing(false); const off = await duel(god, foe, { seed });
    setLessFlashing(true); const on = await duel(god, foe, { seed });
    assert.deepEqual([on.won, on.by], [off.won, null], `${god} and ${foe}, ${seed}`);
    if (on.won === god) wins++; else losses++;
  }
  assert.ok(wins > 20 && losses > 0, `${wins} and ${losses}`);
});

test('switched off again, a duel goes exactly as if it had never been on', async () => {
  for (const [a, b, how] of [PAIRS[0], PAIRS.at(-1)]) {
    const before = await duel(a, b, how);
    setLessFlashing(true); await duel(a, b, how); setLessFlashing(false);
    assert.deepEqual(await duel(a, b, how), before);
  }
});

test('nor under the evil spell', async () => {
  const spell = (id, seed) => within({ seed: `less evil:${seed}` }, [id, 'bit', 'clawd'], async world => {
    [[id, 500], ['bit', 900], ['clawd', 1200]].forEach(([who, x]) => world.place(who, 'floor', x));
    await world.play(200);
    let answer = null, big = 0, D = null, duels = 0;
    world.runtime.showMe.play(id, 'fight.evil').then(it => { answer = it; });
    await world.until(() => { const now = duelOn(); if (now && now !== D) { D = now; duels++; } if (D?.ultra) big++; return answer; }, 150000);
    assert.ok(answer.played && duels, id);
    return big > 0;
  });
  let off = 0;
  for (const [id, seed] of [[gardener, 3], ['ares', 2], ['clawd', 4], ['zeus', 5]]) {
    setLessFlashing(false); off += await spell(id, seed);
    setLessFlashing(true); assert.equal(await spell(id, seed), false, id);
  }
  assert.ok(off > 0, 'else there is one');
});

test('asked for, they still play', async () => {
  setLessFlashing(true);
  for (const [id, foe] of [['ares', 'bit'], ['clawd', 'bit'], [gardener, keeper]]) await within({}, [id, foe], async world => {
    world.place(id, 'floor', 500); world.place(foe, 'floor', 1000);
    await world.play(200);
    let answer = null, by = null;
    assert.ok(world.runtime.showMe.list(id).some(({ key }) => key === 'fight.ultra'));
    world.runtime.showMe.play(id, 'fight.ultra', { with: foe }).then(it => { answer = it; });
    await world.until(() => { by ??= duelOn()?.ultra?.by.design.id ?? null; return answer; }, 60000);
    assert.deepEqual([answer.played, by], [true, id]);
  });
  await within({}, [gardener, 'bit'], async world => {
    world.place(gardener, 'floor', 500); world.place('bit', 'floor', 1000);
    await world.play(200);
    world.runtime.showMe.run(gardener, 'playergiant').catch(() => {});
    await world.until(() => giants().length, 20000);
  });
});

test('nor in an hour of living side by side, giants for fun included', async () => {
  // (Without it only until all of that has been seen.)
  const quarters = async (parts, enough = () => false) => {
    const saw = { duels: 0, big: 0, giants: 0 };
    for (let part = 0; part < parts && !enough(saw); part++) await within({ seed: `less life:${part}`, alive: true, start: 1e8 * (part + 1), options: { mode: 'wild' } }, [gardener, keeper, 'ares', 'bit'], async world => {
      let D = null, was = false;
      for (const end = world.now + 15 * 60000; world.now < end;) {
        await world.frame(40);
        const now = duelOn(), is = giants().length > 0;
        if (now && now !== D) { D = now; saw.duels++; }
        if (D?.ultra && !D.seen) { D.seen = true; saw.big++; }
        if (is && !was) saw.giants++;
        was = is;
      }
    });
    return saw;
  };
  const off = await quarters(4, saw => saw.duels && saw.big && saw.giants);
  setLessFlashing(true);
  const on = await quarters(4);
  assert.ok(off.duels && off.big && off.giants, `else: ${JSON.stringify(off)}`);
  assert.ok(on.duels, JSON.stringify(on));
  assert.deepEqual([on.big, on.giants], [0, 0]);
});
