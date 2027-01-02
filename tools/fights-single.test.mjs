// The single attacks of one that has several, in a duel: one that is switched off never comes in one, whichever it is, and the
// duel is fought as by one that never had it. Whole duels in the real runtime, by chance.
//   node --test tools/fights-single.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs, ids } from './lib/live.mjs';

const { duelOn } = await import('../engine/duel.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { attackMoves, attackStyle } = await import('../engine/catalog.js');
const { rangeOf } = await import('../engine/fights.js');
const { BLOWS, SHOTS } = await import('../engine/blows.js');
await loadAbilities(designs);

const SEVERAL = ids.filter(id => attackMoves(designs[id]).length), movesOf = id => attackMoves(designs[id]).map(({ move }) => move.id);
const keyOf = (id, move) => `attack.${attackStyle(designs[id])}.${move}`, isOwn = (id, move) => ability(attackStyle(designs[id])).moves.some(m => m.id === move);
// (Two of the plain blows are called like somebody's own: what is off isn't to be told from those by its name.)
const PLAIN = new Set([...BLOWS, ...SHOTS].map(({ id }) => id));
const WINDOWS = [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }];
const FRAME = 50;                          // ms, the cap used by the duel's movement

// A duel of these two, and all that could be seen of it. off: { id: [its moves that are off] }, by a switch of the person's (saved), by a
// page for a while (forNow), or not even there (gone).
async function duel(a, b, seed, off = {}, how = 'saved') {
  const lists = new Map(), seen = [];
  if (how === 'gone') for (const id in off) {
    const its = ability(attackStyle(designs[id]));
    if (!lists.has(its)) lists.set(its, its.moves);
    its.moves = its.moves.filter(({ id: move }) => !off[id].includes(move));
  }
  const world = await live([a, b], { surfaces: WINDOWS, width: 1920, height: 1080, size: 6, seed: `single:${seed}`, options: { gatherings: 'never' } });
  try {
    if (how !== 'gone') for (const id of [a, b]) {
      const does = Object.fromEntries((off[id] ?? []).map(move => [keyOf(id, move), false]));
      if (how === 'saved') world.runtime.setCompanion(id, { does }); else world.runtime.forNow(id, { does });
    }
    world.place(a, 'left', 300); world.place(b, seed % 4 ? 'left' : 'right', seed % 4 ? 760 : 1400);
    await world.play(200, FRAME);
    const [A, B] = [a, b].map(world.me), t0 = world.now;
    world.runtime.commands.startDuel(A, B);
    let D = null;
    for (;;) {
      D ??= duelOn();
      for (const me of [A, B]) seen.push(me.x, me.y, me.jump, me.rot, me.alpha, D?.f.get(me).doing, D?.f.get(me).hp);
      if (world.now - t0 > 1500 && A.idle && B.idle) break;
      assert.ok(world.now - t0 <= 90000, `${a} and ${b}, ${seed}: still fighting after 90 seconds`);
      await world.frame(FRAME);
    }
    assert.deepEqual(world.errors.map(String), [], `${a} and ${b}, ${seed}`);
    return { result: D.result, did: { [a]: D.f.get(A).moves, [b]: D.f.get(B).moves }, seen: seen.join() };
  } finally {
    await world.close();
    for (const [its, moves] of lists) its.moves = moves;
  }
}

// Everyone with several fights the next one of them, both with something off: in every round another attack, and once each
// had its turn, all but one.
const ROUNDS = Math.max(...SEVERAL.map(id => movesOf(id).length)), offIn = (id, round) => { const all = movesOf(id), one = all[round % all.length]; return round < all.length ? [one] : all.filter(move => move !== one); };
const shared = (a, b) => attackStyle(designs[a]) === attackStyle(designs[b]);

test('an attack that is off never comes in a duel, whichever it is, and it goes as if there were none such', async () => {
  const tried = new Set(), ranges = new Set();
  let own = 0, plain = 0;
  for (let round = 0; round < ROUNDS; round++) for (let i = round % 2; i < SEVERAL.length; i += 2) {
    const a = SEVERAL[i], b = SEVERAL[(i + 1) % SEVERAL.length], off = { [a]: offIn(a, round), [b]: offIn(b, round) }, seed = round * 100 + i, said = `${a} without ${off[a]}, ${b} without ${off[b]}, ${seed}`;
    if (shared(a, b) || round > Math.max(movesOf(a).length, movesOf(b).length)) continue;
    const fought = await duel(a, b, seed, off), without = await duel(a, b, seed, off, 'gone');
    assert.ok(fought.result, `${said}: it is over`);
    for (const id of [a, b]) {
      assert.deepEqual(fought.did[id].filter(move => off[id].includes(move) && !PLAIN.has(move)), [], said);
      for (const move of off[id]) tried.add(`${id} ${move}`);
      for (const move of fought.did[id]) if (isOwn(id, move)) own++; else plain++;
    }
    assert.deepEqual(fought.did, without.did, said);
    assert.ok(fought.seen === without.seen, `${said}: to the frame as one that has no such attack`);
    ranges.add([a, b].map(id => rangeOf({ design: designs[id] })).sort().join());
  }
  assert.deepEqual([...ranges].sort(), ['far,far', 'far,near', 'near,near']);
  assert.ok(own > 100 && plain > 20, `${own} of their own, ${plain} plain blows`);
  assert.ok(tried.size > SEVERAL.length * 1.5, `${tried.size} of ${SEVERAL.reduce((n, id) => n + movesOf(id).length, 0)} attacks`);
});

test('with its strong ones off, how it decides a duel goes by those that are left', async () => {
  const strong = id => attackMoves(designs[id]).filter(({ move }) => move.power > 1).map(({ move }) => move.id), them = SEVERAL.filter(id => strong(id).length);
  assert.ok(them.length > 4, `${them}`);
  for (const id of them) for (let k = 0; k < 4; k++) {
    const foe = ['clawd', 'chrome', 'fox', 'cerberus', 'bit'].filter(other => other !== id)[k], off = { [id]: strong(id) }, fought = await duel(id, foe, 500 + k, off), without = await duel(id, foe, 500 + k, off, 'gone');
    assert.deepEqual(fought.did, without.did, `${id} and ${foe}`);
    assert.ok(fought.seen === without.seen, `${id} and ${foe}: to the frame`);
  }
});

test('with only one left it is that one and the plain blows, from close by and from afar', async () => {
  for (const id of ['ares', 'artemis', 'hermes', 'raccoon']) for (const [k, only] of movesOf(id).entries()) {
    const did = [];                          // (in two duels: now and then it has lost one before it could begin anything)
    for (const [i, foe] of ['bit', 'clawd'].entries()) {
      const fought = await duel(id, foe, 900 + 30 * i + k, { [id]: movesOf(id).filter(move => move !== only) });
      assert.ok(fought.result, `${id} with only ${only} and ${foe}: it is over`);
      did.push(...fought.did[id]);
    }
    assert.ok(did.length, `${id} with only ${only} does something`);
    assert.deepEqual(did.filter(move => isOwn(id, move) && move !== only), [], `${id} with only ${only}`);
  }
});

test('with none left all count, as with none off, and what a page wants for a while counts as a switch does', async () => {
  for (const [k, id] of ['ares', 'artemis', 'raccoon'].entries()) {
    const all = movesOf(id), usual = await duel(id, 'bit', 700 + k), none = await duel(id, 'bit', 700 + k, { [id]: all });
    assert.deepEqual(none.did, usual.did);
    assert.ok(none.seen === usual.seen, `${id}: to the frame`);
    const off = { [id]: [usual.did[id].find(move => isOwn(id, move)) ?? all[0]] }, wish = await duel(id, 'bit', 700 + k, off, 'wish'), saved = await duel(id, 'bit', 700 + k, off);
    assert.deepEqual(wish.did[id].filter(move => off[id].includes(move)), [], id);
    assert.ok(wish.seen === saved.seen, `${id}: a page's wish`);
  }
});
