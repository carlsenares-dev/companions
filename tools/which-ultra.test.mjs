// A design with several ultras ("ultra" in its "fight" as a list): a duel picks one of them, a Show me plays them in turn, and the menu has one row.
//   node --test tools/which-ultra.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';

const { ability, abilityNames, loadAbilities, readyUltras, registerAbilities, ultrasOf } = await import('../engine/abilities.js');
const { duelOn } = await import('../engine/duel.js'), { wait } = await import('../engine/core.js');
const { duel, ultraOnce } = await import('../engine/fights.js'), { cleanDesign } = await import('../engine/design-check.js');
const { movesOf } = await import('../ui/menu/pages/moves-list.js'), { companionParts } = await import('../web/parts.mjs');

// Two short ones, and one that isn't here.
const short = label => ({ label, async ultra(g, targets, strike) { await wait(300, g); targets.forEach(strike); await wait(200, g); } });
registerAbilities({ plainone: short('Plain one'), plaintwo: short('Plain two') });
const like = (id, ultra) => { designs[id] = { ...designs.robot, id, fight: { ...designs.robot.fight, ultra } }; return id; };
const ONE = like('has-one', 'plainone'), LISTED = like('has-a-list-of-one', ['plainone']), BOTH = like('has-both', ['plainone', 'plaintwo']);
const HALF = { ...designs.robot, fight: { ultra: ['notloaded', 'plaintwo'] } };

test('one name or a list of them: every one is loaded, and only those that are here can be played', () => {
  assert.deepEqual([{}, { fight: {} }, { fight: { ultra: 'a' } }, { fight: { ultra: ['a', 'b'] } }].map(ultrasOf), [[], [], ['a'], ['a', 'b']]);
  for (const name of ['plainone', 'plaintwo']) assert.ok(abilityNames(designs[BOTH]).includes(name), name);
  assert.deepEqual([readyUltras(HALF), readyUltras(designs.bit)], [['plaintwo'], []]);
});

test('in a design of ours it is a name or a list of different ones, and in a made one nothing', () => {
  const check = (ultra, made = false) => { const { design, notes } = cleanDesign({ ...designs.robot, fight: { ...designs.robot.fight, ultra } }, { made }); return [design.fight?.ultra, notes.length > 0]; };
  for (const fine of ['plainone', ['plainone'], ['plainone', 'plaintwo']]) assert.deepEqual(check(fine), [fine, false], `${fine}`);
  for (const wrong of [[], ['plainone', 'plainone'], ['plainone', 3], ['plainone', 'Not a name'], [['plainone']], ['a', 'b', 'c', 'd', 'e'], { 0: 'plainone' }, 7]) assert.deepEqual(check(wrong), [undefined, true], JSON.stringify(wrong));
  for (const any of ['plainone', ['plainone', 'plaintwo']]) assert.equal(check(any, true)[0], undefined);
});

// A duel between the two, stopped by the next one as soon as it has begun: what each of them would do, and how many dice were cast for all of it.
async function begins(world, id, foe) {
  const [A, B] = [id, foe].map(world.me), { random } = Math;
  let got = null;
  world.runtime.commands.runPair(A, B, (gA, gB) => {
    let cast = 0;
    Math.random = () => { cast++; return random(); };
    try {
      const fight = duel(gA, gB, { shown: true }), D = duelOn();
      got = { cast, ultra: D.f.get(A).ultra, theirs: D.f.get(B).ultra };
      return fight;
    } finally { Math.random = random; }
  });
  await world.until(() => got);
  await world.play(160);
  return got;
}

test('a duel picks one of them as it begins, each about half the time, and casts no die where there is just one', async () => {
  const world = await live([ONE, LISTED, BOTH, 'bit'], { options: { gatherings: 'never' }, seed: 'which one' });
  try {
    const one = await begins(world, ONE, 'bit'), listed = await begins(world, LISTED, 'bit'), both = await begins(world, BOTH, 'bit');
    assert.deepEqual([one.ultra, listed.ultra, one.theirs], ['plainone', 'plainone', undefined]);
    assert.deepEqual([listed.cast, both.cast], [one.cast, one.cast + 1], 'and one die where there are two');
    const often = { plainone: 0, plaintwo: 0 };
    for (let i = 0; i < 200; i++) often[(await begins(world, BOTH, 'bit')).ultra]++;
    assert.ok(often.plainone + often.plaintwo === 200 && Math.abs(often.plainone - 100) < 30, JSON.stringify(often));
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
});

test('a Show me plays the other one than the last time, the first one first, and the menu has one row with its name', async () => {
  const world = await live([BOTH, 'bit'], { options: { gatherings: 'never' }, seed: 'in turn' }), { runtime } = world;
  try {
    const rows = movesOf(runtime, runtime.inspect.all[BOTH]).flatMap(({ rows: all }) => all).filter(({ key }) => key === 'fight.ultra');
    assert.deepEqual(rows.map(({ label }) => label), ['Plain one']);
    const shown = [];
    // (One that is asked for is that one, and the next goes on from there. One it doesn't have isn't asked for.)
    for (const asked of [{}, {}, {}, {}, { ultra: 'plaintwo' }, { ultra: 'plaintwo' }, {}, { ultra: 'notloaded' }]) {
      let answer = null, ultra = null;
      runtime.showMe.play(BOTH, 'fight.ultra', { with: 'bit', ...asked }).then(a => { answer = a; });
      await world.until(() => { ultra ??= duelOn()?.f.get(world.me(BOTH))?.ultra; return answer; }, 60000);
      assert.equal(answer.played, true);
      shown.push(ultra);
    }
    assert.deepEqual(shown, ['plainone', 'plaintwo', 'plainone', 'plaintwo', 'plaintwo', 'plaintwo', 'plainone', 'plaintwo']);
  } finally { await world.close(); }
});

test("Clawd has two, its own file on the website brings both, and each of them brings the other down", async () => {
  const names = ultrasOf(designs.clawd);
  assert.deepEqual(names, ['ultracode', 'ultrathink']);
  await loadAbilities({ clawd: designs.clawd });
  const { entries } = await companionParts(['clawd']);
  for (const name of names) assert.ok(ability(name).ultra && entries.clawd.includes(`./engine/abilities/${name}.js`), name);
  for (const ultra of names) {
    const world = await live(['clawd', 'bit'], { options: { gatherings: 'never' }, seed: ultra });
    try {
      let D = null, over = false, down = false;
      world.runtime.commands.runPair(world.me('clawd'), world.me('bit'), async (gA, gB) => { const all = ultraOnce(gA, gB, { ultra }); D = duelOn(); await all; over = true; });
      await world.until(() => { down ||= !!D?.f.get(world.me('bit')).down; return over; }, 60000);
      assert.deepEqual([D.f.get(world.me('clawd')).ultra, D.ultra.struck.size, down, world.errors.map(String)], [ultra, 1, true, []]);
    } finally { await world.close(); }
  }
});

test('a requested move outside the list cannot replace the only playable one', async () => {
  const world = await live([LISTED, 'bit'], { options: { gatherings: 'never' } });
  try {
    let choice;
    world.runtime.commands.runPair(world.me(LISTED), world.me('bit'), (a, b) => {
      const job = ultraOnce(a, b, { ultra: 'plaintwo' });
      choice = duelOn().f.get(a.me).ultra;
      return job;
    });
    await world.until(() => choice);
    assert.equal(choice, 'plainone');
  } finally { await world.close(); }
});
