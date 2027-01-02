// The last resort of one that has one (its "ultra": Ares, Zeus, Poseidon, Clawd, Hades, Artemis, Bastet, whoever is made from a player skin), by itself, as a Show me: a bow, it lets it
// loose on the other, who goes down and is helped up again, and both go on. (In a duel: tools/fights.test.mjs. Cut short at more
// moments: tools/cut-moments.test.mjs.)
//   node --test tools/fights-ultra.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs, ids } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { duelOn } = await import('../engine/duel.js');
const { ability, loadAbilities, readyUltras, ultrasOf } = await import('../engine/abilities.js');
const { possible } = await import('../engine/catalog.js');
const { props } = await import('../engine/stage.js');

const [gardener, ...more] = ['gardener', 'keeper', 'soot', 'courier', 'knight'].map(testDesign), WITH = ['ares', 'zeus', 'poseidon', 'clawd', gardener.id, 'hades', 'aphrodite', 'apollo', 'artemis', 'bastet', 'anubis', 'cupid', 'hermes', 'persephone', 'athena'], KEY = 'fight.ultra';
for (const design of [gardener, ...more]) designs[design.id] = design;
// (A skin has its giant only against another skin.)
const FOES = { [gardener.id]: more.map(({ id }) => id) };
await loadAbilities(designs);
const TWO = [{ id: 'left', kind: 'edge', x1: 60, x2: 760, y: 330 }, { id: 'right', kind: 'edge', x1: 860, x2: 1540, y: 420 }];
// (Sitting down on an edge or leaning on something once it's over is its own choice.)
const asEver = me => ({ id: me.design.id, idle: me.idle, stands: !!me.anchor && !me.moving, alpha: me.alpha, tint: me.tint ?? null, rot: me.anchor?.rest === 'lean' ? 0 : me.rot, jump: me.jump, sits: !!me.pose.sit && !['sit', 'lounge', 'chair'].includes(me.anchor?.rest), form: me.pose.form ?? null });
const FINE = id => ({ id, idle: true, stands: true, alpha: 1, tint: null, rot: 0, jump: 0, sits: false, form: null });

// One that does it, with `foe`. Gives what it answered, how long it took and what became of the other (gone: popped, not only out of sight while
// the attack has hold of it). (One that is evil goes after the others again
// at once, and its Show me is over when it's itself again: here that counts as over once the two have done with each other.)
async function resort(id, foe, { where = ['floor', 500, 'floor', 1000], others = [], evil = [], ...options } = {}) {
  const world = await live([id, foe, ...others], { surfaces: TWO, size: 4, seed: `ultra:${id}:${foe}`, options: { gatherings: 'never' }, ...options });
  try {
    world.place(id, where[0], where[1]); world.place(foe, where[2], where[3]);
    others.forEach((other, i) => world.place(other, 'floor', 180 + 120 * i));
    await world.play(200);
    const [A, B] = [id, foe].map(world.me), saw = { D: null, down: false, gone: false, watched: 0, answer: null }, had = props.size, t0 = world.now;
    for (const me of [A, B]) if (evil.includes(me.design.id)) me.evil = { until: Infinity, chased: new Set() };
    world.runtime.showMe.play(id, KEY, { with: foe }).then(answer => { saw.answer = answer; });
    await world.until(() => {
      const D = saw.D ??= duelOn();
      if (D) { saw.down ||= !!D.f.get(B).down; saw.gone ||= B.alpha < 0.5 && !D.f.get(B).heldBy; saw.watched = Math.max(saw.watched, D.watchers.size); }
      return saw.answer ?? (evil.length && D?.result && !duelOn() && (saw.since ??= world.now) < world.now - 3000);
    }, 60000);
    saw.ms = world.now - t0;
    saw.evil = [A, B].map(me => !!me.evil);
    if (!options.alive) {
      await world.play(3000);
      assert.deepEqual([duelOn(), props.size, world.errors.map(String)], [null, had, []], `${id} and ${foe}`);
      saw.after = [A, B].map(asEver);
    }
    return saw;
  } finally { await world.close(); }
}

test('it can be shown of whoever has one, right after the duel, without a switch and with a partner', async t => {
  const world = await live(['bit', ...WITH]), { showMe } = world.runtime;
  t.after(() => world.close());
  for (const id of WITH) {
    const list = showMe.list(id), at = list.findIndex(({ key }) => key === KEY);
    assert.deepEqual(list[at], { key: KEY, action: null, partner: true });
    assert.equal(list[at - 1].key, 'fight.duel');
    assert.ok(showMe.partners(id, KEY).includes('bit') && !showMe.partners(id, KEY).includes(id));
    assert.deepEqual(showMe.partners(id, KEY), showMe.partners(id, 'fight.duel'));
  }
  assert.ok(!showMe.list('bit').some(({ key }) => key === KEY));
  assert.deepEqual(await showMe.play('bit', KEY), { played: false, reason: 'unknown' });
  const all = ids.filter(id => designs[id].fight?.ultra);
  assert.ok(['ares', 'zeus', 'poseidon', 'clawd', 'hades', 'artemis', 'bastet', 'anubis', 'cupid', 'hermes', 'persephone', 'athena'].every(id => all.includes(id)) && all.every(id => readyUltras(designs[id]).length === ultrasOf(designs[id]).length), `${all}`);
  assert.ok(WITH.every(id => possible(designs[id], 'fight.duel')));
});

test('of two it shows one after the other, and one that is taken away and made again begins with the first', async () => {
  const names = designs.clawd.fight.ultra, keeper = testDesign('keeper'), two = { ...keeper, fight: { ...keeper.fight, ultra: names } }, played = [];
  assert.equal(names.length, 2);
  const world = await live(['bit', 'clawd'], { surfaces: [], options: { gatherings: 'never' } }), { runtime } = world, olds = names.map(name => ability(name).ultra);
  names.forEach((name, i) => { ability(name).ultra = function (...given) { played.push(name); return olds[i].apply(this, given); }; });
  const come = async () => { await runtime.addDesign(two); runtime.setOnScreen(two.id, true); await world.until(() => world.me(two.id)?.idle, 6000); };
  const show = async () => {
    let answer = null;
    runtime.showMe.play(two.id, KEY, { with: 'bit' }).then(a => { answer = a; });
    await world.until(() => answer, 60000);
    assert.deepEqual(answer, { played: true, reason: null });
    await world.play(1500);
  };
  try {
    await come();
    for (let i = 0; i < 3; i++) await show();
    assert.deepEqual(played.splice(0), [names[0], names[1], names[0]]);
    runtime.removeDesign(two.id);
    await world.play(500);
    await come(); await show();
    assert.deepEqual(played, [names[0]]);
    assert.deepEqual(world.errors.map(String), []);
  } finally { names.forEach((name, i) => { ability(name).ultra = olds[i]; }); await world.close(); }
});

test('the other goes down and is helped up again, nobody is beaten, and it is over in good time', async t => {
  for (const id of WITH) for (const [foe, where] of [['bit', undefined], ['cerberus', ['floor', 500, 'floor', 700]], [id === 'artemis' ? 'duck' : 'artemis', ['left', 300, 'right', 1200]], ['ghost', ['right', 1000, 'floor', 300]], [id === 'ares' ? gardener.id : 'ares', undefined]].map(([foe, where], i) => [FOES[id] ? FOES[id][i % FOES[id].length] : foe, where])) {
    const saw = await resort(id, foe, { where }), said = `${id} on ${foe}`;
    assert.deepEqual(saw.answer, { played: true, reason: null }, said);
    assert.deepEqual([saw.D.ultra.by.design.id, saw.D.ultra.struck.size, saw.D.result.winner.design.id, saw.down, saw.gone], [id, 1, id, true, false], said);
    t.diagnostic(`${said}: ${Math.round(saw.ms)} ms`);
    // (The player skin builds its way over there first.)
    assert.ok(saw.ms > 6000 && saw.ms < (id === gardener.id ? 24000 : 21000), `${said}: ${saw.ms} ms`);
    assert.deepEqual(saw.after, [id, foe].map(FINE), said);
  }
});

test('an evil one, on either side, is no more beaten than a friend, and as evil as before', async () => {
  for (const evil of ['ares', 'clawd']) {
    const saw = await resort('ares', 'clawd', { evil: [evil], alive: true });
    assert.deepEqual([saw.D.result.winner.design.id, saw.down, saw.gone, saw.evil], ['ares', true, false, [evil === 'ares', evil === 'clawd']], evil);
  }
});

test('whoever watches is never struck', async () => {
  let watched = 0;
  for (let seed = 0; seed < 10; seed++) {
    const { D, watched: here } = await resort('ares', 'bit', { others: ['clawd', 'duck', 'fox'], alive: true, seed });
    watched += here;
    assert.deepEqual([D.ultra.targets, D.ultra.struck.size].map(it => it.length ?? it), [1, 1], `${seed}`);
  }
  assert.ok(watched > 10, `${watched} watched`);
});

// Picked up as soon as there is something of it to get hold of. (In the middle of its blocks there isn't, for a moment.)
async function grab(world, id) {
  for (let frames = 0; ; frames++) try { return world.pickUp(id); } catch (e) { if (frames > 60) throw e; await world.frame(); }
}
// What a person or a page can do in the middle of it.
const CUTS = {
  'its Show me is asked for again': (world, id, foe) => { world.runtime.showMe.play(id, KEY, { with: foe }); },
  'another one is asked for': (world, id) => { world.runtime.showMe.play(id, 'near'); },
  'the other is asked for something': (world, id, foe) => { world.runtime.showMe.play(foe, 'near'); },
  'it is sent home': (world, id) => { world.runtime.showMe.play(id, 'home'); },
  'it is picked up': (world, id) => grab(world, id),
  'the other is picked up': (world, id, foe) => grab(world, foe),
  'it is taken off': (world, id) => { world.runtime.setOnScreen(id, false); },
  'the other is taken off': (world, id, foe) => { world.runtime.setOnScreen(foe, false); },
};
const IN_HEAP = 'as it sits in the heap', inHeap = me => !!me.anchor && [...props].some(p => p.kind === 'giant' && p.phase === 'heap');
test('cut short at any moment by whatever, nothing hangs and nobody stays lying down', async () => {
  // (A skin's has its own end: the other one sits in a heap of blocks then, which is gone soon after the cut as well.)
  for (const [what, cut] of Object.entries(CUTS)) for (const [k, at] of [400, 1500, 4800, 5700, 7200, 9000, 11000, IN_HEAP].entries()) {
    const id = at === IN_HEAP ? gardener.id : WITH[k % WITH.length], foe = FOES[id]?.[0] ?? (id === 'clawd' ? 'bit' : 'clawd'), said = `${what} (${id}) ${at === IN_HEAP ? at : `after ${at} ms`}`;
    const world = await live([id, foe], { surfaces: TWO, size: 4, seed: said, home: { x: 1300, doorX: 1400, scale: 4 } });
    try {
      world.place(id, 'left', 300); world.place(foe, 'left', 600);
      await world.play(200);
      let first = null;
      world.runtime.showMe.play(id, KEY, { with: foe }).then(answer => { first = answer; });
      if (at === IN_HEAP) await world.until(() => inHeap(world.me(foe)), 15000); else await world.play(at);
      assert.equal(first, null, `${said}: it is still going on`);
      const drop = await cut(world, id, foe);
      await world.play(400);
      drop?.();
      if (at === IN_HEAP) { await world.play(260); assert.ok(![...props].some(p => p.phase === 'heap'), `${said}: the heap is gone`); }
      const here = () => world.runtime.inspect.cast.filter(me => [id, foe].includes(me.design.id));
      await world.until(() => first && here().every(me => me.idle || me.atHome), 40000);
      await world.play(3000);
      assert.equal(duelOn(), null, said);
      for (const me of here()) if (!me.atHome) assert.deepEqual(asEver(me), FINE(me.design.id), said);
      assert.deepEqual([[...props].map(({ kind }) => kind), world.errors.map(String)], [[], []], said);
    } finally { await world.close(); }
  }
});
