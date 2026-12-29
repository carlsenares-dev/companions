// The page of the fights (preview/fights.html): every thing that can be chosen there does come, soon, for one pair each, and nothing goes wrong in it.
// With the page's own desk, choices and directing (preview/fights/), without a browser.
//   node --test tools/fights-page.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, play } from './lib/page-fight.mjs';

const { FIRST, THINGS, doersFor, placesFor, read, rowsFor, settled, thingsFor, whoFor, write } = await import('../preview/fights/choices.js');
const [SKIN, OTHER] = ['skin-gardener', 'skin-keeper'];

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
  assert.deepEqual(things(SKIN, OTHER), ['fight', 'big', 'weapon', 'armor', 'drink', 'charm', 'beds', 'together']);
  // (A god is beaten with a plain blow, so only its own big attack can be seen there.)
  assert.deepEqual(doersFor(designs, settled(designs, { left: SKIN, right: 'zeus', do: 'big' })), ['right']);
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

for (const [says, pair] of [['a god and one who is none', { left: 'zeus', right: 'ghost' }], ['a god and a player skin', { left: SKIN, right: 'zeus' }], ['two gods', { left: 'zeus', right: 'poseidon' }], ['Clawd and a player skin', { left: 'clawd', right: SKIN }], ['two player skins', { left: SKIN, right: OTHER }]]) {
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

test('a drink is drunk to the end, also where the other one could shoot at once', async () => {
  for (const left of ['hermes', OTHER]) for (const c of ways({ left, right: SKIN, do: 'drink', by: 'right', on: 'windows' })) for (const seed of ['1', '2', '3']) {
    const saw = await play(c, { seed });
    fine(saw);
    assert.ok(saw.came[`${c[c.by]} uses ${c.which}`] < SOON, `${write(designs, { ...c, seed })}: ${JSON.stringify(saw.came)}`);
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

// (One that shoots backs away from the other, and a blow can throw somebody so far that there is no place left beside it.)
test('whoever is to come has a way there: with one that shoots, near the end of the floor, and after a blow', async () => {
  const with3 = (desk, address, seeds) => seeds.map(seed => [desk, { ...read(address), seed }]);
  for (const [desk, c] of [
    ...with3('wide', 'left=bit&right=athena&third=byte&do=together&which=bit%2Bbyte', ['5', '6']),
    ...['ares', 'poseidon', 'bastet', 'cupid'].flatMap(god => with3('narrow', `left=bit&right=${god}&third=byte&do=together&which=bit%2Bbyte`, ['1', '2'])),
    ...with3('narrow', 'left=apollo&right=ghost&third=artemis&do=together&which=apollo%2Bartemis', ['2', '3', '5']),
    ...with3('wide', 'left=aphrodite&right=jack-o-lantern&third=ghost&do=friend&winner=left', ['5']),
    ...with3('wide', 'left=hades&right=floppy&third=usb&do=friend&winner=right', ['1', '2']),
    ...with3('narrow', 'left=anubis&right=bat&third=dracula&do=friend&winner=left&on=window', ['1', '5']),
  ]) {
    const saw = await play(c, { desk, seed: c.seed }), at = `${desk} ${write(designs, saw.c)}`;
    fine(saw);
    if (c.do === 'together') assert.deepEqual([[saw.big[0]?.by, saw.big[0]?.with].sort(), saw.big[0]?.struck, saw.winner], [[c.left, c.third].sort(), [c.right], c.left], at);
    else assert.deepEqual([saw.helper, saw.helped, saw.winner], [c.third, true, c[c.winner]], at);
    // (A great attack of two begins with it; there nobody is called first.)
    const ms = saw.came.help ?? saw.came.big;
    assert.ok(ms < SOON, `${at}: after ${ms} ms`);
  }
  // (Three of them have no room on the small desk's window.)
  assert.deepEqual(placesFor(designs, settled(designs, { left: 'zeus', right: 'cat', do: 'friend' }), 'narrow').map(p => p.id), ['floor']);
  assert.equal(settled(designs, { left: 'zeus', right: 'cat', do: 'friend', on: 'window' }, 'narrow').on, 'floor');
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
