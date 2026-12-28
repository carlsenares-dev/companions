// The single attacks of a companion that has several (attackMoves in engine/catalog.js): each is a switch of its own that
// counts when a bug turns up, and a Show me of its own.   node --test tools/single-attacks.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { designs } from './lib/live.mjs';
import { ability, loadAbilities } from '../engine/abilities.js';
import { actionsFor, attackMoves, attacksOn, attackStyle, can, canByDefault, hasSwitch, possible } from '../engine/catalog.js';
import { attackOf, oneOf } from '../engine/acts.js';
import { killMite } from '../engine/pests.js';
import { bringPlayer } from '../engine/plays-here.js';
import { attackMoveName } from '../ui/content.js';
import { collect } from './strings.mjs';

const THRUST = 'attack.hoplite.thrust', BASH = 'attack.hoplite.shieldbash';
const listed = ids => ids.map(id => ({ id, name: id, group: 'Others' }));

// (The first test here: a file's moves, once loaded, stay for the ones after it.)
test('one that is off is kept while its moves aren\'t here, and counts as soon as they are', async () => {
  assert.equal(ability('hoplite'), null, 'nothing has loaded them');
  const off = { [THRUST]: false, 'attack.hoplite.nosuch': false, [BASH]: true, 'attack.thunderer.bolt': false, 'attack.hoplite.warcry': 'off', 'party.host': true, nosuch: false };
  const saved = { 'companion.ares': JSON.stringify({ does: off }) }, load = async ids => Object.fromEntries(ids.map(id => [id, design(id)]));
  const live = await startLive({ designs: { bit: design('bit') }, catalog: listed(['bit', 'ares']), load, saved, options: { companions: ['bit'], alive: false } }), { runtime } = live;
  const does = () => runtime.getCompanion('ares').does, stored = () => JSON.parse(live.saved.get('companion.ares')).does;
  try {
    let here = false;
    runtime.ready(['ares'], { moves: false }).then(() => { here = true; });
    assert.ok(await live.until(() => here));
    const ares = live.all.ares;
    assert.deepEqual([ability('hoplite'), attackMoves(ares.design), attacksOn(ares)], [null, [], []]);
    // Whether the move is there nobody can tell yet; an "on", another companion's and what is no switch at all are nothing to keep.
    assert.deepEqual(does(), { [THRUST]: false, 'attack.hoplite.nosuch': false, 'party.host': true });
    runtime.setCompanion('ares', { skin: 'gold' });
    assert.deepEqual([does(), stored()], [{ [THRUST]: false, 'attack.hoplite.nosuch': false, 'party.host': true }, { [THRUST]: false, 'attack.hoplite.nosuch': false, 'party.host': true }], 'also when something else is changed');
    here = false;
    runtime.ready(['ares']).then(() => { here = true; });
    assert.ok(await live.until(() => here));
    assert.ok(ability('hoplite'));
    assert.deepEqual([can(ares, THRUST), can(ares, BASH), attacksOn(ares).length], [false, true, attackMoves(ares.design).length - 1]);
    runtime.setCompanion('ares', { skin: 'red' });
    assert.deepEqual(does(), { [THRUST]: false, 'party.host': true }, 'and one there is not goes with the next change');
    runtime.setCompanion('ares', { does: { ...does(), [BASH]: false } });
    runtime.setCompanion('ares', { does: { [BASH]: false } });
    assert.deepEqual([does(), stored(), can(ares, THRUST), can(ares, BASH)], [{ [BASH]: false }, { [BASH]: false }, true, false]);
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
});

test('all moves of an attack made of several, each with a name of its own; a single attack is none', async () => {
  await loadAbilities(designs);
  let several = 0, single = 0;
  for (const design of Object.values(designs)) {
    const style = attackStyle(design), moves = ability(style)?.moves ?? [], ours = attackMoves(design);
    if (moves.length < 2) {
      single++;
      assert.deepEqual(ours, [], design.id);
      for (const id of [`attack.${style}`, `attack.${style}.${moves[0]?.id ?? 'swing'}`]) assert.deepEqual([possible(design, id), can({ design, does: {} }, id)], [false, false], `${design.id}: ${id}`);
      continue;
    }
    several++;
    assert.deepEqual(ours.map(({ id, move }) => [id, move]), moves.map(move => [`attack.${style}.${move.id}`, move]), design.id);
    assert.equal(new Set(ours.map(({ label }) => label)).size, ours.length, `${design.id} has two of one name`);
    for (const { id, label } of ours) {
      assert.ok(typeof label === 'string' && label.trim(), id);
      assert.deepEqual([possible(design, id), hasSwitch(id), canByDefault(design, id), can({ design, does: { [id]: false } }, id)], [true, true, true, false], id);
    }
    assert.deepEqual(actionsFor(design).filter(({ id }) => id.startsWith('attack.')), [], 'they stand beside the actions');
  }
  assert.ok(several > 20 && single > 20, `${several} with several, ${single} with one`);
  assert.deepEqual(attackMoves(designs.raccoon).map(({ id }) => id), ['attack.banditfight.munch', 'attack.banditfight.scratch', 'attack.banditfight.peel']);
});

// What it plays on a bug, by the names of the moves: each only says that it was picked.
async function picks(me, times, attack = () => attackOf(me)) {
  const moves = ability(attackStyle(me.design)).moves, had = moves.map(({ move }) => move.attack), played = [];
  moves.forEach(({ id, move }) => { move.attack = async () => { played.push(id); }; });
  try {
    for (let i = 0; i < times; i++) await attack()({ me }, { x: me.x + (i % 2 ? 60 : 5) * me.s, s: me.s });
  } finally { moves.forEach(({ move }, i) => { move.attack = had[i]; }); }
  return played;
}
const onFloor = async (ids, run, options) => {
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), options: { companions: ids, alive: false, gatherings: 'never', ...options } });
  try { await live.step(3); return await run(live); } finally { await live.stop(); }
};
const several = Object.values(designs).filter(design => design.moves?.attack).map(({ id }) => id);

test('with all of them on, or none, it fights as its attack always has', async () => {
  await loadAbilities(designs);
  for (const id of several) {
    const design = designs[id], ours = attackMoves(design), itsOwn = ability(attackStyle(design))?.attack;
    if (!itsOwn) continue;
    assert.equal(attackOf({ design, does: {} }), itsOwn, id);
    assert.equal(attackOf({ design, does: Object.fromEntries(ours.map(({ id }) => [id, false])) }), itsOwn, `${id}: a bug always finds one ready`);
  }
});

test('one that a design has off from the start can be switched on, and off again', async () => {
  await loadAbilities([design('ares')]);
  const ares = { ...design('ares'), does: { ...design('ares').does, [THRUST]: false } }, live = await startLive({ designs: { bit: design('bit'), ares }, options: { companions: ['ares'], alive: false } }), { runtime } = live, me = live.all.ares;
  try {
    assert.equal(can(me, THRUST), false);
    runtime.setCompanion('ares', { does: { [THRUST]: true } });
    assert.deepEqual([can(me, THRUST), runtime.getCompanion('ares').does], [true, { [THRUST]: true }]);
    runtime.setCompanion('ares', { does: { [THRUST]: false, [BASH]: true } });
    assert.deepEqual([can(me, THRUST), runtime.getCompanion('ares').does], [false, {}], 'as by itself: nothing to keep');
  } finally { await live.stop(); }
});

test('one that is off is never picked for a bug, near or far, and all the others are', async () => {
  await loadAbilities(designs);
  const ids = several.filter(id => attackMoves(designs[id]).length);
  for (const id of ids) await onFloor([id], async ({ all: { [id]: me }, runtime }) => {
    const ours = attackMoves(me.design), name = one => one.move.id;
    for (const off of ours) {
      runtime.setCompanion(id, { does: { [off.id]: false } });
      const played = await picks(me, 160), left = ours.filter(one => one !== off);
      assert.deepEqual([...new Set(played)].sort(), left.map(name).sort(), `${id} without ${off.id}`);
      if (left.length > 1) assert.ok(played.every((one, i) => one !== played[i - 1]), `${id}: never one twice running`);
    }
    const [only, ...rest] = ours;
    runtime.setCompanion(id, { does: Object.fromEntries(rest.map(({ id }) => [id, false])) });
    assert.deepEqual([...new Set(await picks(me, 5))], [name(only)], `${id} with one left`);
  });
});

test('how often each comes goes by its own numbers: near, far, or both the same', () => onFloor(['bit'], async ({ all: { bit } }) => {
  const played = [], move = (id, numbers) => ({ id, ...numbers, move: { attack: async () => { played.push(id); } } });
  const often = async (moves, gap) => { played.length = 0; for (let i = 0; i < 300; i++) { bit.lastMove = null; await oneOf(moves)({ me: bit }, { x: bit.x - gap * bit.s }); } return moves.map(({ id }) => played.filter(one => one === id).length); };
  const byGap = [move('close', { near: 1, far: 0 }), move('away', { near: 0, far: 1 })];
  assert.deepEqual([await often(byGap, 20), await often(byGap, 21)], [[300, 0], [0, 300]]);
  const [rare, usual, plain] = await often([move('rare', { pest: 0.2 }), move('usual', { pest: 3 }), move('plain', {})], 5);
  assert.ok(rare < plain && plain < usual && rare > 0, `${[rare, usual, plain]}`);
  assert.deepEqual(await often([move('never', { near: 0, far: 0 })], 5), [300], 'the only one there is comes all the same');
}));

test('it stands up for it, as for its attack', () => onFloor(['ares'], async ({ all: { ares }, runtime }) => {
  runtime.setCompanion('ares', { does: { [THRUST]: false } });
  ares.anchor = { ...ares.anchor, rest: 'sit' };
  await picks(ares, 1);
  assert.equal(ares.anchor.rest, 'stand');
}));

test('an animation somebody made for bugs is played instead of any of them', () => {
  const made = () => {};
  bringPlayer({ playNow: (me, moment) => (moment === 'attack' ? 'mine' : null), attackIn: play => (play === 'mine' ? made : null) });
  try { assert.equal(attackOf({ design: { ...designs.ares, plays: [{}] }, does: { [THRUST]: false } }), made); } finally { bringPlayer(null); }
});

test('a page can leave one out for a while', () => onFloor(['ares'], async ({ all: { ares }, runtime }) => {
  runtime.forNow('ares', { does: { [THRUST]: false } });
  assert.ok(!(await picks(ares, 100)).includes('thrust'));
  assert.deepEqual(runtime.getCompanion('ares').does, {});
  runtime.forNow('ares', null);
  assert.ok((await picks(ares, 200)).includes('thrust'));
}));

// ---------- Show me ----------
test('Show me has each of them, after the bugs, and plays that one, on or off', async () => {
  for (const id of ['ares', 'raccoon', 'apollo']) await onFloor([id], async ({ all: { [id]: me }, runtime, until, errors }) => {
    const { showMe } = runtime, ours = attackMoves(me.design), moves = ability(attackStyle(me.design)).moves, keys = showMe.list(id);
    assert.ok(ours.length > 1, id);
    const at = keys.findIndex(({ key }) => key === 'pests:glitch') + 1;
    assert.deepEqual(keys.slice(at, at + ours.length), ours.map(({ id }) => ({ key: id, action: id })));
    assert.deepEqual(keys.filter(({ key }) => key.startsWith('attack.')).length, ours.length);
    runtime.setCompanion(id, { does: Object.fromEntries(ours.slice(1).map(({ id }) => [id, false])) });
    const had = moves.map(({ move }) => move.attack), played = [];
    moves.forEach(({ id, move }) => { move.attack = async (g, mite) => { played.push([id, mite.type]); killMite(mite); }; });
    try {
      for (const { id: key, move } of [...ours].reverse()) {
        let over = null;
        played.length = 0;
        showMe.play(id, key).then(answer => { over = answer; });
        assert.ok(await until(() => over), key);
        assert.deepEqual([over, played], [{ played: true, reason: null }, [[move.id, 'bug']]], key);
      }
    } finally { moves.forEach(({ move }, i) => { move.attack = had[i]; }); }
    assert.deepEqual(errors, []);
  });
});
test('one with a single attack has no more to show than its bugs', () => onFloor(['tux', 'clawd'], async ({ runtime }) => {
  for (const id of ['tux', 'clawd']) assert.deepEqual(runtime.showMe.list(id).filter(({ key }) => key.startsWith('attack.')), [], id);
  assert.equal(await runtime.showMe.run('clawd', 'attack.sword.swing'), false);
}));

test('each has a text of its own for the translators, by its id', async () => {
  const { entries } = await collect(), wanted = new Map(Object.values(designs).flatMap(design => attackMoves(design).map(({ id, label }) => [id, label])));
  assert.ok(wanted.size > 100, `only ${wanted.size}`);
  for (const [id, label] of wanted) assert.equal(entries.get(id)?.text, label, id);
  assert.equal(attackMoveName({ id: 'attack.nosuch.thing', label: 'Its English' }), 'Its English');
});
