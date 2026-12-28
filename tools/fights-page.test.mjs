// The page of the fights (preview/fights.html): every thing that can be chosen there does come, soon, for one pair each, and nothing goes wrong in it.
// With the page's own desk, choices and directing (preview/fights/), without a browser.
//   node --test tools/fights-page.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js'), { DRAWN } = await import('../engine/abilities/playerextras.js');
const { FIRST, THINGS, doersFor, placesFor, read, rowsFor, said, settled, thingsFor, whoFor, write } = await import('../preview/fights/choices.js');
const { directing, equip, place, winsFor } = await import('../preview/fights/direct.js'), { DESKS, snapshotOf } = await import('../preview/fights/screen.js');
for (const key of ['gardener', 'keeper']) { const design = testDesign(key); designs[design.id] = design; }
await loadAbilities(designs);
const [SKIN, OTHER] = ['skin-gardener', 'skin-keeper'];

// One fight as the page starts it, to its end: what came in it, and when. The first picture of a big attack counts, and what it did.
async function play(wanted, { seed = '1', desk = 'wide', most = 70000 } = {}) {
  const c = settled(designs, { ...wanted, seed }), usual = { ...DRAWN }, { w: width, h: height } = DESKS[desk], screen = snapshotOf(DESKS[desk]);
  const kept = new Map([['gods.wins', winsFor(c)]]), storage = { get: key => kept.get(key) ?? null, set: (key, value) => { kept.set(key, value); } };
  const ids = [c.left, c.right, c.third].filter(Boolean);
  const world = await live(ids, { surfaces: screen.surfaces, occluders: screen.occluders, layered: true, floor: screen.floor, width, height, size: 3, storage, seed: Object.values(said(designs, c)).join(),
    options: { gatherings: 'never', initialSpots: Object.fromEntries(ids.map(id => [id, { surfaceId: 'floor', at: 0.5, rest: 'stand' }])) } });
  const saw = { c, big: [], came: {}, errors: world.errors };
  try {
    const { all } = world.runtime.inspect;
    place(c, all); equip(c, all);
    for (let k = 0; k < 14; k++) await world.frame();
    const direct = directing(c, all, world.runtime.commands.run), from = world.now, note = what => { saw.came[what] ??= world.now - from; };
    world.runtime.commands.startDuel(all[c.left], all[c.right]);
    let D = null, last = null;
    while (!D || duelOn() || ids.some(id => !all[id].idle)) {
      assert.ok(world.now - from < most, `it ends: ${write(designs, c)}`);
      await world.frame();
      direct(world.now);
      D ??= duelOn();
      if (!D) continue;
      const U = D.ultra;
      if (U && U !== last) { last = U; saw.big.push({ U, by: U.by.design.id, with: U.friend?.design.id ?? null, name: D.f.get(U.by).ultra }); note('big'); }
      if (D.help) { saw.helper = D.help.me.design.id; note('help'); if (D.help.hit) saw.helped = true; }
      for (const [me, f] of D.f) {
        if (f.attack?.connected) note(`${me.design.id} ${f.attack.id}`);
        if (f.kit?.extra?.used) note(`${me.design.id} uses ${f.kit.extra.id}`);
      }
    }
    for (const one of saw.big) one.struck = [...one.U.struck].map(me => me.design.id);
    return Object.assign(saw, { result: D.result, winner: D.result?.winner?.design.id ?? null, gods: kept.get('gods.wins') });
  } finally { Object.assign(DRAWN, usual); await world.close(); }
}
const fine = ({ errors, c }) => assert.deepEqual(errors.map(e => e.stack ?? String(e)), [], write(designs, c));
// Every way this thing can be chosen for a pair.
function ways(wanted) {
  let list = doersFor(designs, settled(designs, wanted));
  list = (list.length ? list : ['left']).map(by => settled(designs, { ...wanted, by }));
  for (const key of ['which', 'end', 'winner', 'wins']) list = list.flatMap(c => (rowsFor(designs, c)[key] ?? [null]).map(o => (o ? settled(designs, { ...c, [key]: o.id }) : c)));
  return list.filter((c, i) => list.findIndex(q => write(designs, q) === write(designs, c)) === i);
}
const everywhere = list => list.flatMap(c => placesFor(designs, c).map(p => ({ ...c, on: p.id })));
const SOON = 9000;   // ms from the press of the button to where it begins, at the very most

// ---------- what can be chosen ----------
test('only what these two can do can be chosen, and a choice stands in the address and comes back from there', () => {
  const things = (left, right) => thingsFor(designs, settled(designs, { left, right })).map(t => t.id);
  assert.deepEqual(things('zeus', 'hades'), ['fight', 'big', 'together']);
  assert.deepEqual(things('zeus', 'ghost'), ['fight', 'big', 'friend', 'together']);
  assert.deepEqual(things('ghost', 'duck'), ['fight', 'together']);
  assert.deepEqual(things('clawd', SKIN), ['fight', 'big', 'weapon', 'armor', 'drink', 'charm', 'together']);
  assert.deepEqual(things('zeus', SKIN), ['fight', 'big', 'weapon', 'armor', 'drink', 'friend', 'together']);
  for (const [left, right] of [['zeus', 'hades'], ['zeus', 'ghost'], ['clawd', SKIN], [SKIN, OTHER], ['aphrodite', 'cupid']]) {
    for (const t of THINGS) for (const c of everywhere(ways({ left, right, do: t.id }))) {
      const back = settled(designs, { ...FIRST, ...read(`#${write(designs, c)}`) });
      assert.equal(write(designs, back), write(designs, c));
      assert.deepEqual(settled(designs, c), c, 'it stays as it is');
      assert.equal(new Set([c.left, c.right, c.third]).size, 3, write(designs, c));
      if (c.third) assert.ok(c.do === 'together' || whoFor(designs, c, 'third').includes(c.third));
    }
  }
  // (An address from somewhere else, with nothing in it that there is.)
  assert.deepEqual(settled(designs, read('#left=nobody&right=constructor&do=toString&by=x&on=roof&third=zeus&wins=9')), settled(designs, {}));
});

// ---------- that it comes ----------
test('a fight by chance: it goes on to its end, with somebody else there, and with the winner that was chosen', async () => {
  for (const wanted of [{ left: 'zeus', right: 'poseidon', on: 'windows' }, { left: 'zeus', right: 'ghost', winner: 'left' }, { left: 'zeus', right: 'ghost', winner: 'right' }, { left: 'zeus', right: 'bit', third: 'byte', wins: '4' }, { left: 'duck', right: 'cat', on: 'window' }]) {
    const saw = await play({ ...wanted, do: 'fight' });
    fine(saw);
    assert.ok(saw.result && !saw.result.off, write(designs, saw.c));
    if (wanted.winner) assert.equal(saw.winner, wanted[wanted.winner]);
  }
});

test('the same choice goes the same way every time, and with another seed another way', async () => {
  const wanted = { left: 'zeus', right: SKIN, do: 'fight' }, [a, b, c] = [await play(wanted), await play(wanted), await play(wanted, { seed: '2' })];
  assert.deepEqual([b.came, b.winner], [a.came, a.winner]);
  assert.notDeepEqual(c.came, a.came);
});

for (const [says, pair] of [['a god and one who is none', { left: 'zeus', right: 'ghost' }], ['two gods', { left: 'zeus', right: 'poseidon' }], ['Clawd and a player skin', { left: 'clawd', right: SKIN }], ['two player skins', { left: SKIN, right: OTHER }]]) {
  test(`big attacks: ${says}`, async () => {
    for (const c of everywhere(ways({ ...pair, do: 'big' }))) {
      const saw = await play(c), me = c[c.by], foe = c[c.by === 'left' ? 'right' : 'left'], [first, second] = saw.big, at = write(designs, c);
      fine(saw);
      assert.equal(first?.by, me, at);
      if (rowsFor(designs, c).which) assert.equal(first.name, c.which, at);
      assert.ok(saw.came.big < SOON + 3000, `${at}: after ${saw.came.big} ms`);
      if (rowsFor(designs, c).end && c.end === 'past') {
        assert.deepEqual(first.struck, [], at);
        assert.deepEqual([second?.by, second?.struck, saw.winner], [foe, [me], foe], at);
      } else assert.deepEqual([first.struck, saw.big.length, saw.winner], [[foe], 1, me], at);
    }
  });
}

test('what a player skin has with it: every weapon, armor, every drink, the charm', async () => {
  for (const thing of ['weapon', 'armor', 'drink', 'charm']) for (const c of everywhere(ways({ left: 'clawd', right: SKIN, do: thing }))) {
    const saw = await play(c), at = write(designs, c), when = saw.came[thing === 'weapon' ? `${SKIN} ${c.which}` : `${SKIN} uses ${thing === 'drink' ? c.which : thing}`];
    fine(saw);
    assert.ok(when < SOON + 2000, `${at}: ${when} of ${JSON.stringify(saw.came)}`);
  }
});

test('a friend comes, and whoever was chosen wins', async () => {
  for (const pair of [{ left: 'zeus', right: 'cat', third: 'neko' }, { left: 'snail', right: 'ares', third: 'tardigrade' }, { left: 'hades', right: 'duck', third: 'ghost' }]) {
    for (const c of everywhere(ways({ ...pair, do: 'friend' }))) {
      const saw = await play(c), at = write(designs, c);
      fine(saw);
      assert.deepEqual([saw.helper, saw.helped, saw.winner], [c.third, true, c[c.winner]], at);
      assert.ok(saw.came.help < SOON, `${at}: after ${saw.came.help} ms`);
    }
  }
});

test('two friends do it together: every pair there is', async () => {
  for (const right of ['zeus', 'cat']) for (const c of everywhere(ways({ left: 'duck', right, do: 'together' }))) {
    const saw = await play(c), at = write(designs, c), [big] = saw.big;
    fine(saw);
    assert.deepEqual([[big?.by, big?.with].sort(), big?.struck, saw.winner], [[c.left, c.third].sort(), [c.right], c.left], at);
  }
});

test('on the small desk too', async () => {
  for (const c of [{ left: 'zeus', right: 'poseidon', do: 'big', end: 'past' }, { left: SKIN, right: OTHER, do: 'big' }, { left: SKIN, right: 'cat', do: 'weapon', which: 'blocks', on: 'window' },
    { left: 'zeus', right: 'cat', third: 'neko', do: 'friend' }, ...ways({ left: 'duck', right: 'zeus', do: 'together' })].map(c => settled(designs, c))) {
    const saw = await play(c, { desk: 'narrow' }), at = write(designs, c);
    fine(saw);
    if (c.do === 'weapon') assert.ok(saw.came[`${SKIN} blocks`], at);
    else if (c.do === 'friend') assert.equal(saw.helper, 'neko', at);
    else { assert.ok(saw.big[0], at); if (c.do === 'together') assert.equal(saw.big[0].with, c.third, at); }
  }
});
