// Two doors into a duel (engine/fight-help.js): what two rivals have with each other ("rivals" in a design's "fight", `rivalry` in its ability), and those
// who come along to an attack of two (`also` beside its `together`). With made-up designs and abilities: no real scene is needed for it.
//
//   node --test tools/duel-doors.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, ids, live } from './lib/live.mjs';
import { asRivalOf, green, rivalName, rivalScene } from './lib/rival-scene.mjs';
import { rollFor } from './lib/rolls.mjs';
import { hopWithFriend, name as together, withAttack } from './lib/together-attack.mjs';
import { feet, steps } from './lib/ultra-bystanders.mjs';
import { testDesign } from './skin/test-design.mjs';
import { ability, abilityNames, loadAbilities, registerAbilities } from '../engine/abilities.js';
import { airBeside, outline } from '../engine/bodies.js';
import { clockNow } from '../engine/clock.js';
import { isCurrent, wait } from '../engine/core.js';
import { cleanDesign } from '../engine/design-check.js';
import { bigAttack, dueling, duelOn } from '../engine/duel.js';
import { rivalryOf } from '../engine/fight-help.js';
import { togetherOnce } from '../engine/fights.js';
import { friendsOf } from '../engine/friends.js';
import { props } from '../engine/stage.js';

const own = { ...designs };
const LARGE = { width: 1600, height: 900, size: 4, surfaces: [{ id: 'window', kind: 'edge', x1: 420, x2: 1180, y: 640 }] };
const SMALL = { width: 760, height: 480, size: 5, surfaces: [{ id: 'window', kind: 'edge', x1: 150, x2: 660, y: 300 }] };
const SCREENS = [LARGE, SMALL];
const fixtureUltra = 'plainultra';
registerAbilities({ [fixtureUltra]: { async ultra(g, targets, strike) { await wait(160, g); targets.forEach(strike); } } });
const fighting = D => D.fighters.every(me => D.f.get(me).hp > 0) && !D.stop && clockNow() < D.endAt;
const fightOf = (design, more) => ({ ...design, fight: { ...design.fight, ...more } });

// Somebody is as it was before: nothing of what the scene or the attack has made of it is left.
function odd(me, was, { resting = true } = {}) {
  const is = { alpha: me.alpha, rot: me.rot, jump: me.jump, bob: me.bob, tint: me.tint === green, veil: !!me.veil, form: me.pose.form, look: me.look === was.look, things: [...props].filter(p => p.owner === me).length, ...(resting && { s: me.s, there: !!me.anchor }) };
  const should = { alpha: 1, rot: 0, jump: 0, bob: 0, tint: false, veil: false, form: was.form, look: true, things: 0, s: was.s, there: true };
  return Object.keys(is).filter(key => is[key] !== should[key]).map(key => `${me.design.id}: ${key} is ${is[key]}`);
}
const kept = me => ({ look: me.look, form: me.pose.form, s: me.s });
// How far one is inside the other one, as they are drawn.
function inside(a, b, now) {
  const P = outline(a, now), Q = outline(b, now), most = Math.max(airBeside(P, Q), airBeside(Q, P));
  return most === Infinity ? 0 : Math.max(0, -most);
}

// A duel of these two, one of them with the made-up scene for the other one, until it is over and everybody is back to its own life.
// does(at): what the test does with it, from when there is a duel. ask: whether the scene is to come (else it is drawn).
async function duelOf({ pair = ['cat', 'bit'], others = [], on = 'floor', screen = LARGE, seed = 'rivals', ask = true, scene = {}, named = true, prepare, trial = {}, alive = false }, does = () => {}) {
  const [a, b] = pair, seen = { played: 0, costs: [], began: null };
  registerAbilities({ [rivalName]: rivalScene({ ...scene,
    began(g, gFoe) {
      const D = duelOn();
      seen.played++; seen.tokens = [g, gFoe]; seen.began = world.now;
      assert.ok(!D.ultra && !D.help && !D.peace && fighting(D) && [...D.f.values()].every(f => f.heldBy && !f.attack && !f.hurt), 'in the middle of it, both in hand and nothing else on');
      scene.began?.(g, gFoe, D, world);
    },
    struck(cost) { seen.costs.push(cost); scene.struck?.(cost, duelOn()); },
    done() { seen.done = world.now; } }) });
  if (named) designs[a] = asRivalOf(designs[a], b);
  let world;
  try {
    world = await live([a, b, ...others], { ...screen, seed, alive, options: { gatherings: 'never' } });
    const [A, B] = pair.map(world.me), { x1, x2 } = screen.surfaces[0], middle = (x1 + x2) / 2, far = 26 * screen.size;
    world.place(a, on, middle - far); world.place(b, on, middle + far);
    others.forEach((id, i) => world.place(id, 'floor', 60 + 60 * i));
    await world.play(200);
    prepare?.(world, A, B);
    world.runtime.commands.startDuel(A, B, { ...(ask !== null && { rivals: ask }), ...trial });
    await world.until(() => duelOn());
    const D = duelOn(), at = { world, A, B, D, seen, was: new Map([A, B].map(me => [me, kept(me)])), winner: D.favor?.winner };
    at.end = async () => { await world.until(() => D.over && world.runtime.inspect.cast.every(me => me.idle), 60000); return D.result; };
    await does(at);
    await at.end();
    return { ...at, result: D.result, errors: world.errors.map(String) };
  } finally {
    await world?.close();
    Object.assign(designs, own);
  }
}

test('a rival is named in one of the two designs, and its scene is loaded with that one; designs people make have none', async () => {
  const scene = rivalScene(), design = asRivalOf(own.cat, 'bit'), a = { design }, b = { design: own.bit };
  registerAbilities({ [rivalName]: scene });
  assert.ok(abilityNames(design).includes(rivalName));
  assert.equal(rivalryOf(a, b).owner, a);
  assert.equal(rivalryOf(b, a).owner, a);
  assert.equal(rivalryOf(a, { design: own.duck }), null, 'nobody else');
  assert.equal(rivalryOf(a, { design: asRivalOf(own.bit, 'cat') }), null, 'not both');
  for (const rivalry of [undefined, {}, { ms: 1000 }, { play() {} }]) {
    registerAbilities({ [rivalName]: { rivalry } });
    assert.equal(rivalryOf(a, b), null, JSON.stringify(rivalry));
  }
  assert.deepEqual(cleanDesign(design, { made: false }).design.fight.rivals, { bit: rivalName });
  assert.equal(cleanDesign(design, { made: true }).design.fight?.rivals, undefined);
  const { design: got, notes } = cleanDesign(fightOf(own.cat, { rivals: { bit: 'No such name!' } }), { made: false });
  assert.equal(got.fight?.rivals?.bit, undefined);
  assert.ok(notes.length, 'a name no ability can have is told');
});

test('whoever a design names for a duel is there, and so is what they do', async () => {
  const wrong = [], there = id => ids.includes(id);
  const naming = Object.values(own).filter(design => design.fight?.with || design.fight?.rivals);
  const called = (also, name) => {
    if (Array.isArray(also) && also.length <= 2 && new Set(also).size === also.length) return also;
    wrong.push(`${name}: also is a list of one or two ids`);
    return [];
  };
  await loadAbilities(Object.fromEntries(naming.map(design => [design.id, design])));
  for (const { id, fight } of naming) {
    for (const [other, name] of Object.entries(fight.rivals ?? {})) {
      const scene = ability(name)?.rivalry;
      if (!there(other)) wrong.push(`${id}: there is no rival ${other}`);
      if (own[other]?.fight?.rivals?.[id]) wrong.push(`${id} and ${other} both name it`);
      if (typeof scene?.play !== 'function' || !(scene.ms >= 500 && scene.ms <= 8000)) wrong.push(`${name}: no rivalry with play, and ms from 500 to 8000`);
    }
    for (const name of Object.values(fight.with ?? {})) for (const other of called(ability(name)?.together?.also ?? [], name)) {
      if (!there(other)) wrong.push(`${name}: there is no ${other} to come along`);
      else if (!Object.entries(fight.with).some(([friend, its]) => its === name && [id, friend].some(one => friendsOf(one).includes(other)))) wrong.push(`${name}: ${other} is a friend of neither of the two (engine/friends.js)`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('it comes once at the most, in about half of the duels of these two, in the middle of them, and with nobody else', async () => {
  let came = 0;
  const all = 24;
  for (let i = 0; i < all; i++) {
    const scene = { began(g, gFoe, D, world) {
      for (const { me } of [g, gFoe]) assert.deepEqual([me.jump, me.rot, me.alpha, !!me.anchor], [0, 0, 1, true], me.design.id);
      const wide = ({ me }) => me.shape.bw * me.s / 2, room = Math.abs(g.me.x - gFoe.me.x) - wide(g) - wide(gFoe);
      assert.ok(room > 11 * LARGE.size, `${room} px between them`);
      assert.ok(world.now - D.start >= 2500, `not before it has really begun: ${world.now - D.start} ms`);
      assert.equal(g.me.design.id, 'cat', "the one whose scene it is comes first");
    } };
    const { seen, D, result, errors } = await duelOf({ seed: `half ${i}`, ask: null, scene, on: i % 2 ? 'window' : 'floor' });
    assert.deepEqual(errors, []);
    assert.ok(seen.played <= 1 && !result.off, `${seen.played} times`);
    came += seen.played;
  }
  assert.ok(came >= 6 && came <= 17, `${came} of ${all}`);
  const other = await duelOf({ pair: ['cat', 'duck'], named: false, prepare: () => {} });
  assert.equal(other.seen.played, 0);
});

test('asked for, it comes nearly always; asked not to, never, and then the duel is as it would be without a rival', async () => {
  let came = 0;
  for (let i = 0; i < 12; i++) {
    const trace = async named => {
      let sum = 0, draws = 0;
      await duelOf({ seed: `same ${i}`, ask: named ? false : null, named, prepare(world, A, B) {
        const random = Math.random;
        Math.random = () => { draws++; return random(); };
        world.runtime.on('drawn', () => { for (const me of [A, B]) for (const v of [me.x, me.y, me.jump, 100 * me.rot, me.s]) sum = (Math.imul(sum, 31) + Math.round(10 * v)) | 0; });
      } });
      return [sum, draws];
    };
    if (i < 4) assert.deepEqual(await trace(true), await trace(false));
    came += (await duelOf({ seed: `same ${i}` })).seen.played;
  }
  assert.ok(came >= 11, `${came} of 12`);
  for (const scene of [{ apart: 1000 }, { room: () => false }]) assert.equal((await duelOf({ seed: 'same 0', scene })).seen.played, 0, 'where its own scene says there is no room for it');
  const asks = [];
  await duelOf({ seed: 'same 0', scene: { room: (me, foe) => asks.push(me.design.id, foe.design.id) } });
  assert.deepEqual(asks.slice(0, 2), ['cat', 'bit']);
});

test('the duel goes on after it, with its own time, and nothing of it is left on either of them', async () => {
  for (const on of ['floor', 'window']) for (const screen of SCREENS) for (const tidy of [true, false]) {
    const faults = [];
    const { seen, D, errors } = await duelOf({ on, screen, scene: { tidy }, seed: `goes on ${on}` }, async ({ world, A, B, D, seen, was }) => {
      await world.until(() => seen.played, 20000);
      const before = D.endAt, hits = [...D.f.values()].map(f => f.hp);
      await world.until(() => seen.done);
      const looked = steps(world, [A, B], (me, px) => { if (px > 12 * screen.size) faults.push(`${me.design.id} went ${px.toFixed()} px in a frame`); });
      await world.until(() => [...D.f.values()].every(f => !f.heldBy));
      looked();
      faults.push(...[A, B].flatMap(me => odd(me, was.get(me))));
      if (inside(A, B, world.now) > 0) faults.push(`inside each other by ${inside(A, B, world.now)}`);
      const took = world.now - seen.began;
      assert.ok(D.live() && D.endAt - before >= took && D.endAt - before < took + 300, `${D.endAt - before} ms more for the ${took} it took`);
      assert.ok(D.f.get(B).hp === hits[1] - 1 || hits[1] <= 1);
      const n = D.hits;
      await world.until(() => D.hits > n || D.over, 20000);
    });
    assert.deepEqual([...errors, ...faults], [], `${on}, ${screen.width}, ${tidy}`);
    assert.ok(seen.played === 1 && !D.result.off);
  }
});

test('its blow costs one hit, once, and never the last one', async () => {
  for (const [hp, left, cost] of [[3, 2, true], [1.5, 0.5, true], [1, 1, false], [0.25, 0.25, false]]) for (const strikes of ['owner', 'rival']) {
    let after;
    const scene = { strikes,
      began(g, gFoe, D) { D.f.get((strikes === 'owner' ? g : gFoe).me).hp = hp; },
      struck(_, D) { after = D.f.get(D.fighters[strikes === 'owner' ? 0 : 1]).hp; } };
    const { seen, errors } = await duelOf({ scene, seed: 'cost' });
    assert.deepEqual([seen.costs, after, errors], [[cost], left, []], `${strikes} with ${hp}`);
  }
  // (Twice in the same scene: the second one is only to be seen.)
  const seen = [], scene = { hits(hit, me, foe) {
    const left = () => duelOn().fighters.map(one => duelOn().f.get(one).hp), before = left();
    seen.push(hit(foe), hit(foe), hit(me), before.map((hp, i) => hp - left()[i]));
  }, began(g, gFoe, D) { for (const f of D.f.values()) f.hp = 3; } };
  assert.deepEqual((await duelOf({ seed: 'cost', scene })).errors, []);
  assert.deepEqual(seen, [true, false, false, [0, 1]]);
});

test('who is to win does: a god, one who could stand up to one, and whoever somebody ordinary was settled for', async () => {
  const faults = [];
  let played = 0;
  for (const [pair, god] of [[['cat', 'ares'], 'ares'], [['apollo', 'dracula'], 'apollo'], [['medusa', 'athena'], 'athena'], [['medusa', 'bit'], null], [['cat', 'clawd'], null]]) {
    for (const strikes of ['owner', 'rival']) for (let i = 0; i < 3; i++) {
      const scene = { strikes, began(g, gFoe, D) { if (i) for (const f of D.f.values()) f.hp = Math.min(f.hp, i); } };
      const { D, winner, seen, errors, result } = await duelOf({ pair, scene, seed: `settled ${pair} ${i}`, trial: { plan: { help: false, pair: null } } });
      played += seen.played;
      faults.push(...errors);
      if (!winner || winner !== result.winner) faults.push(`${pair}, ${strikes}: ${winner?.design.id} was to win, and ${result.winner?.design.id} did`);
      if (god && winner.design.id !== god) faults.push(`${god} isn't the one who was to win`);
    }
  }
  assert.deepEqual(faults, []);
  assert.ok(played >= 24, `${played} of 30`);
});

test('a player skin and an evil one have it as anybody else has', async () => {
  const gardener = testDesign('gardener');
  own[gardener.id] = designs[gardener.id] = gardener;
  for (let i = 0; i < 6; i++) {
    const { seen, D, errors, result } = await duelOf({ pair: ['cat', gardener.id], seed: `skin ${i}` }, async ({ world, A, B, D, seen, was }) => {
      await world.until(() => seen.played || D.over, 40000);
      if (!seen.played) return;
      assert.ok(!B.veil && D.f.get(B).heldBy, 'nobody is out of sight in it');
      await world.until(() => seen.done);
      await world.until(() => !D.f.get(B).heldBy);
      assert.deepEqual([A, B].flatMap(me => odd(me, was.get(me)).filter(line => !/things|look/.test(line))), []);
    });
    assert.deepEqual(errors, []);
    assert.ok(seen.played <= 1 && !result.off && D.over);
  }
  let evil = 0;
  for (let i = 0; i < 3; i++) {
    const { seen, A, errors, result } = await duelOf({ seed: `evil ${i}`, alive: true, prepare(world, A) { A.evil = { until: Infinity, chased: new Set(), calmDown() {} }; } }, async ({ world, A, D, seen }) => {
      await world.until(() => seen.done || D.over, 40000);
      if (seen.done) assert.ok(A.evil, 'the scene changes nothing about that');
    });
    assert.deepEqual(errors, []);
    evil += seen.played;
    assert.ok(result.winner, 'somebody wins it');
    if (result.loser === A) assert.equal(A.evil, null);
  }
  assert.ok(evil > 0);
});

test('not while somebody comes to help, and not once they have made peace', async () => {
  for (const [key, value] of [['help', { closed: true, also: [] }], ['peace', true]]) {
    const { seen, errors } = await duelOf({ pair: ['cat', 'ares'], seed: 'same 0', trial: { plan: { help: false, pair: null } } }, async ({ world, D, seen }) => {
      D[key] = value;
      await world.play(8000);
      assert.equal(seen.played, 0, key);
      D[key] = null;
    });
    assert.deepEqual([seen.played <= 1, errors], [true, []], key);
  }
});

test('two gods can have it too; two player skins with their beds never do', async () => {
  let played = 0;
  for (const pair of [['athena', 'ares'], ['zeus', 'poseidon']]) for (let i = 0; i < 4; i++) {
    const { D, seen, errors, result } = await duelOf({ pair, seed: `gods ${i}` });
    assert.deepEqual(errors, []);
    assert.ok(D.gods && result.winner, `${pair} ${i}`);
    played += seen.played;
  }
  assert.ok(played >= 5, `${played} of 8`);
  const two = ['gardener', 'knight'].map(name => testDesign(name));
  for (const design of two) own[design.id] = designs[design.id] = design;
  for (const beds of [true, false]) {
    const { seen, errors } = await duelOf({ pair: two.map(design => design.id), seed: 'beds', trial: { beds } }, async ({ world, D, seen }) => {
      assert.equal(!!D.beds, beds);
      await world.until(() => seen.played || D.over, beds ? 90000 : 40000);
    });
    assert.deepEqual([seen.played, errors], [beds ? 0 : 1, []], `beds: ${beds}`);
  }
});

test('one that takes much longer than it says is broken off, and the duel goes on', async () => {
  const { seen, D, errors } = await duelOf({ scene: { goesOn: 60000 }, seed: 'long' }, async ({ world, A, B, D, seen, was }) => {
    await world.until(() => seen.played, 20000);
    const took = await world.until(() => [...D.f.values()].every(f => !f.heldBy), 10000);
    assert.ok(took < 1600 + 3000 + 1000, `${took} ms`);
    assert.deepEqual([A, B].flatMap(me => odd(me, was.get(me))), []);
    assert.ok(D.live());
  });
  assert.deepEqual(errors, []);
  assert.ok(seen.done === undefined && !D.result.off);
});

test('one that waits for something that never comes is left behind, and strikes nobody any more', async () => {
  let blow = null;
  const waits = { ms: 800, began: (g, gFoe) => { gFoe.me.veil = () => []; }, hits: (hit, me, foe) => { blow = () => hit(foe); } };
  const { D, errors } = await duelOf({ scene: waits, seed: 'rivals', prepare() {
    const { rivalry } = ability(rivalName), { play } = rivalry;
    rivalry.play = async (...all) => { await play(...all); await new Promise(() => {}); };
  } }, async ({ world, A, B, D, seen, was }) => {
    await world.until(() => seen.played, 20000);
    const took = await world.until(() => [...D.f.values()].every(f => !f.heldBy), 10000);
    assert.ok(took < 800 + 3000 + 1000, `${took} ms`);
    assert.deepEqual([A, B].flatMap(me => odd(me, was.get(me))), []);
    const { hp } = D.f.get(B);
    assert.ok(D.live() && hp > 1);
    assert.deepEqual([blow(), D.f.get(B).hp], [false, hp]);
  });
  assert.deepEqual(errors, []);
  assert.ok(!D.result.off);
});

test('an error in it takes the one off the screen whose scene it is, and nobody else', async () => {
  const { world, B, errors } = await duelOf({ scene: { fails: true }, seed: 'wrong' }, async ({ world, A, D }) => {
    await world.until(() => !world.runtime.inspect.cast.includes(A), 30000);
  });
  assert.ok(errors.length && errors.every(line => /gone wrong/.test(line)), errors.join());
  assert.ok(B.idle && B.alpha === 1 && B.rot === 0);
  // (Also where it says whether there is room: whoever of the two was about to do something then.)
  for (const seed of ['rivals', 'wrong', 'half 3', 'half 4']) {
    const { world, A, B } = await duelOf({ scene: { room() { throw new Error('It has gone wrong'); } }, seed }, async ({ world, D }) => { await world.until(() => D.over, 30000); await world.play(1800); });
    assert.deepEqual([A, B].map(me => world.runtime.inspect.cast.includes(me)), [false, true], seed);
  }
});

// What can take one of them out of it at any moment.
const ends = {
  'picked up': (world, me) => world.pickUp(me.design.id),
  'called to something else': (world, me) => { world.runtime.commands.run(me, async () => {}); },
  'sent off': (world, me) => { world.runtime.setOnScreen(me.design.id, false); },
  'without its window': world => { world.screen.surfaces.length = 0; },
};
for (const [k, screen] of SCREENS.entries()) test(`cut off at forty moments both are themselves again, each in a place of its own: ${screen.width} wide`, async () => {
  const faults = [], ways = Object.entries(ends);
  let cutIn = 0;
  for (let i = 0; i < 40; i++) {
    const [how, cut] = ways[(i + k) % ways.length], who = (i >> 2) % 2, on = how === 'without its window' || i % 3 ? 'window' : 'floor', said = `${how}, ${who ? 'the rival' : 'its own'}, ${i}`;
    const { errors } = await duelOf({ screen, on, seed: 'cut' }, async ({ world, A, B, D, seen, was }) => {
      await world.until(() => seen.played, 20000);
      await world.play(16 + 39 * i);
      if (seen.done === undefined && D.f.get(A).heldBy) cutIn++;
      const me = [A, B][who];
      steps(world, [A, B], (o, px) => { if (px > 9 * screen.size) faults.push(`${said}: ${o.design.id} went ${px.toFixed()} px in a frame`); });
      const letGo = cut(world, me);
      // (At once, before anything else is drawn. That a window has gone is seen with the next frame.)
      if (how === 'without its window') await world.frame();
      faults.push(...[A, B].flatMap(o => odd(o, was.get(o), { resting: false }).filter(line => /tint|form|look|things/.test(line))).map(line => `${said}, at once: ${line}`));
      assert.ok(seen.tokens.every(g => !isCurrent(g)), 'it is over for both');
      await world.frame();
      if ([...props].some(p => p.owner === A || p.owner === B)) faults.push(`${said}: something of it is still there in the next frame`);
      if (how === 'picked up') { await world.play(300); letGo(); }
      await world.until(() => D.over && world.runtime.inspect.cast.every(o => o.idle), 40000);
      if (!D.won && !D.result.off) faults.push(`${said}: ${JSON.stringify(Object.keys(D.result))}`);
      faults.push(...world.runtime.inspect.cast.flatMap(o => odd(o, was.get(o))).map(line => `${said}: ${line}`));
      // (Whoever comes to rest over the other one is asked to go by the look at everybody, every now and then.)
      // (Not where the person has let go of it: that is its place.)
      if (how !== 'sent off' && how !== 'picked up' && inside(A, B, world.now) > 0) { await world.play(6000); if (inside(A, B, world.now) > 0) faults.push(`${said}: inside each other`); }
    });
    faults.push(...errors.map(e => `${said}: ${e}`));
  }
  assert.deepEqual(faults, []);
  assert.ok(cutIn >= 36, `${cutIn} of 40 in the middle of it`);
});

test('by itself, for a picture or a film', async () => {
  const costs = [];
  registerAbilities({ [rivalName]: rivalScene({ struck(cost) { costs.push(cost); } }) });
  designs.cat = asRivalOf(own.cat, 'bit');
  const world = await live(['cat', 'bit', 'duck'], { ...LARGE, options: { gatherings: 'never' } });
  try {
    const [A, B, C] = ['cat', 'bit', 'duck'].map(world.me), said = [];
    world.place('cat', 'floor', 600); world.place('bit', 'floor', 800); world.place('duck', 'floor', 1100);
    for (const [a, b] of [[A, B], [B, A], [A, C]]) {
      world.runtime.commands.runPair(a, b, async (g, gFoe) => { said.push(await togetherOnce(g, null, gFoe)); });
      const n = said.length;
      await world.until(() => said.length > n && world.runtime.inspect.cast.every(me => me.idle), 12000);
    }
    assert.deepEqual([said, costs], [[true, true, false], [true, true]]);
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); Object.assign(designs, own); }
});

// ---------- an attack of more than two ----------
// Santa and the elf against somebody, with the two who come along. A: two who aren't gods against one. B: a god and another one, and only gods come along.
const SETTLED = { A: { pair: 'hits', help: true }, B: { pair: null, big: true, together: true, help: false } };
const [HERO, FRIEND, FOES, MORE] = ['santa', 'elf', { A: 'ares', B: 'cat' }, ['easter-bunny', 'krampus']];
const narrow = width => ({ ...SMALL, size: 4, width, surfaces: [{ ...SMALL.surfaces[0], x2: width - 100 }] });
const asGod = design => fightOf(design, { god: true, ultra: fixtureUltra });
async function group({ kind = 'A', stand = 'beside', also = MORE, here = MORE, screen = LARGE, side = 1, options = {}, prepare, busy, gods = true }, check) {
  const foe = FOES[kind], roll = rollFor(SETTLED[kind], { wins: kind === 'A' ? 4 : 0 }), storage = new Map([['gods.wins', kind === 'A' ? '4' : '0']]), seen = { played: 0, hits: [], others: null };
  registerAbilities({ [together]: hopWithFriend({ stand, also, ...options,
    began(g, gF, targets, strike, others) { Object.assign(seen, { played: seen.played + 1, tokens: [g, gF], others, targets, big: bigAttack() }); options.began?.(g, gF, targets, strike, others); },
    blows(hits) { seen.hits.push(...hits); } }) });
  if (kind === 'B') for (const id of [HERO, FRIEND, ...(gods ? MORE : [])]) designs[id] = asGod(own[id]);
  designs[HERO] = withAttack(designs[HERO], FRIEND);
  let world;
  try {
    world = await live([HERO, foe, FRIEND, ...here], { ...screen, seed: `group ${kind}`, storage, options: { gatherings: 'never' } });
    const [A, B, F] = [HERO, foe, FRIEND].map(world.me), others = here.map(world.me), x = px => screen.width / 2 + side * px * screen.size;
    world.place(HERO, 'floor', x(-25)); world.place(foe, 'floor', x(25)); world.place(FRIEND, 'floor', x(70));
    others.forEach((me, i) => world.place(me.design.id, screen.width < 1200 ? 'window' : 'floor', screen.width < 1200 ? 220 + 300 * i : x(i ? 120 : -90)));
    await world.play(250);
    await prepare?.(world, { A, B, F, others });
    if (busy) world.runtime.commands.setBusy(busy, true);
    const random = Math.random;
    Math.random = () => roll;
    try { world.runtime.commands.startDuel(A, B); await world.until(() => duelOn()); } finally { Math.random = random; }
    const D = duelOn(), was = new Map([A, B, F, ...others].map(me => [me, kept(me)]));
    await world.until(() => Number.isFinite(D.endAt), 6000);
    D.f.get(A).hp = 2; D.f.get(B).hp = 3; D.endAt = world.now;
    const end = async () => { await world.until(() => D.result && world.runtime.inspect.cast.every(me => me.idle || me.design.id === busy), 30000); assert.deepEqual(world.errors.map(String), []); return D.result; };
    await check({ world, A, B, F, D, others, seen, was, end });
  } finally { await world?.close(); Object.assign(designs, own); }
}
const names = tokens => tokens.map(g => g.me.design.id);

for (const kind of ['A', 'B']) for (const stand of ['beside', 'across']) test(`those who are free come along, and go back to their lives afterwards: ${kind}, ${stand}`, async () => {
  for (const side of [-1, 1]) await group({ kind, stand, side }, async ({ world, A, B, F, D, others, seen, was, end }) => {
    let taken = 0;
    await world.until(() => D.help?.also.length, 12000);
    world.runtime.on('drawn', () => { if (D.live() && D.ultra?.on) taken += others.every(dueling); });
    await world.until(() => seen.played, 12000);
    assert.deepEqual(names(seen.others), MORE, 'in the order in which the attack names them');
    assert.ok(seen.others.every(g => isCurrent(g) && g.together && g.duel));
    assert.ok(others.every(me => seen.big.includes(me)), 'in front of the windows like the two');
    assert.ok(!seen.targets.some(me => others.includes(me)));
    const all = [A, B, F, ...others].sort((p, q) => p.x - q.x), close = all.slice(1).filter((me, i) => inside(all[i], me, world.now) > 0);
    assert.deepEqual(close.map(me => me.design.id), [], 'each in a place of its own');
    assert.equal((await end()).winner, A);
    assert.deepEqual([seen.played, seen.hits, taken > 20], [1, [true], true]);
    assert.ok(others.every(me => !dueling(me) && me.idle));
    assert.deepEqual([A, B, F, ...others].flatMap(me => odd(me, was.get(me))), []);
  });
});

test('whatever the attack does with how they are drawn, and however long it waits, they are themselves again afterwards', async () => {
  for (const [how, never] of [['to its end', false], ['one leaves', false], ['for ever', true]]) await group({ options: { began(g, gF, targets, strike, others) {
    for (const { me } of [g, gF, ...others]) me.veil = () => [];
  } }, prepare() {
    const { together: attack } = ability(together), { play } = attack;
    if (never) attack.play = async (...all) => { await play(...all); await new Promise(() => {}); };
  } }, async ({ world, A, B, F, others, seen, was, end }) => {
    await world.until(() => seen.played, 12000);
    if (how === 'one leaves') {
      await world.play(200);
      let free = false;
      world.runtime.commands.run(others[0], async () => { free = true; });
      await world.until(() => free);
      assert.equal(others[0].veil ?? null, null, 'before it does something else');
    }
    assert.equal((await end()).winner, A, how);
    assert.deepEqual([F, ...others].filter(dueling).map(me => me.design.id), [], how);
    assert.deepEqual([A, B, F, ...others].flatMap(me => odd(me, was.get(me))), [], how);
  });
});

test('whoever can\'t come is simply not there, and two are enough', async () => {
  const cases = [
    ['nobody else is on the screen', { here: [] }, []],
    ['one is', { here: [MORE[1]] }, [MORE[1]]],
    ['one is kept busy', { busy: MORE[0] }, [MORE[1]]],
    ['one never fights', { prepare: (world, { others }) => { others[1].does = { ...others[1].does, 'fight.duel': false }; } }, [MORE[0]]],
    ['one is too far away', { screen: { ...LARGE, width: 3400, surfaces: [{ id: 'window', kind: 'edge', x1: 20, x2: 300, y: 640 }] }, async prepare(world) { world.place(MORE[1], 'window', 60); await world.play(100); } }, [MORE[0]]],
    ['one is no friend of either', { here: [MORE[0], 'duck'], also: [...MORE, 'duck'] }, [MORE[0]]],
    ['one of those named is one of the two', { also: [FRIEND, HERO, ...MORE] }, MORE],
    ['no god comes along for somebody who isn\'t one', { prepare: (world, { others }) => { others[0].design = asGod(others[0].design); } }, [MORE[1]]],
    ['and only gods for a god', { kind: 'B', gods: false }, []],
  ];
  for (const [why, how, come] of cases) await group(how, async ({ D, A, world, seen, end }) => {
    await world.until(() => seen.played || D.over, 20000);
    assert.deepEqual(seen.others && names(seen.others), come, why);
    assert.equal((await end()).winner, A, why);
    assert.deepEqual(seen.hits, [true], why);
  });
});

test('where there is little room fewer come, and never at the cost of the attack of two', async () => {
  const came = new Set();
  for (const width of [760, 900, 1100]) for (const kind of ['A', 'B']) for (const stand of ['beside', 'across']) {
    const played = [];
    for (const also of [[], MORE]) await group({ kind, stand, also, screen: narrow(width) }, async ({ A, D, seen, others, end }) => {
      await end();
      assert.ok(D.result.winner && others.every(me => me.idle && me.alpha === 1));
      if (seen.played) assert.ok(seen.hits.length === 1 && D.result.winner === A);
      if (seen.others && also.length) came.add(seen.others.length);
      played.push(seen.played);
    });
    assert.equal(played[1], played[0], `${width}, ${kind}, ${stand}`);
  }
  assert.deepEqual([...came].sort(), [0, 1, 2]);
});

test('with the friend gone before it has begun, those who were to come along go back to their lives at once', async () => {
  for (const kind of ['A', 'B']) await group({ kind }, async ({ world, D, F, seen, others, end }) => {
    await world.until(() => D.help?.also.length && others.every(dueling), 12000);
    world.runtime.setOnScreen(F.design.id, false);
    const took = await world.until(() => others.every(me => me.idle && !dueling(me)), 5000);
    assert.ok(D.live() && took < 1500 && !seen.played, `${kind}: ${took} ms`);
    await end();
  });
});

// (Everybody is up in the air, turned, larger and green, as the fighters of an attack of two are in tools/fights-together.test.mjs.)
const wild = (g, gF, part, t, others) => {
  const k = Math.sin(Math.PI * (part === 'before' ? t : 1 + t) / 2);
  for (const own of [g, gF, ...others]) if (isCurrent(own)) {
    const { me } = own;
    me.pose.form = 'other';
    Object.assign(me, { moving: true, jump: 50 * k, rot: 0.3 * k, tint: green });
  }
};
for (const who of ['one who came along', 'the friend', 'the fighter']) test(`cut off at forty moments everybody is itself again: ${who} leaves`, async () => {
  const faults = [], ways = Object.entries(ends).slice(0, 3);
  for (let i = 0; i < 40; i++) {
    const [how, cut] = ways[i % ways.length], kind = i % 2 ? 'A' : 'B', stand = i % 4 < 2 ? 'beside' : 'across';
    const screen = stand === 'across' && i % 3 ? narrow(900) : LARGE, said = `${how}, ${kind}, ${stand}, ${screen.width}, ${i}`;
    await group({ kind, stand, screen, options: { frame: wild } }, async ({ world, A, B, F, D, others, seen, was, end }) => {
      await world.until(() => seen.played, 12000);
      await world.play(8 + 23 * i);
      const mine = seen.others[i % seen.others.length], me = { 'one who came along': mine?.me, 'the friend': F, 'the fighter': A }[who], hit = seen.hits.length, on = D.ultra.on;
      const letGo = cut(world, me);
      if (who === 'one who came along') {
        assert.ok(!isCurrent(mine) && !dueling(me) && (!on || seen.tokens.every(isCurrent)), `${said}: only that one is out of it`);
        await world.frame(); await world.frame();
        if (me.tint === green || me.pose.form === 'other') faults.push(`${said}: still as the attack had it two frames later`);
      } else assert.ok([...seen.tokens, ...seen.others].every(g => !isCurrent(g)), `${said}: it is over for all of them`);
      if (how === 'picked up') { await world.play(300); letGo(); }
      const result = await end();
      if (who === 'one who came along' && !(result.winner === A && seen.hits.length === 1)) faults.push(`${said}: it didn't go on without it`);
      if (who === 'the fighter' && !hit && result.winner) faults.push(`${said}: somebody has won`);
      faults.push(...world.runtime.inspect.cast.flatMap(o => odd(o, was.get(o))).map(line => `${said}: ${line}`));
    });
  }
  assert.deepEqual(faults, []);
});

test('by itself with those who come along, for a picture or a film', async () => {
  let others = null;
  registerAbilities({ [together]: hopWithFriend({ also: MORE, began(g, gF, targets, strike, more) { others = names(more); } }) });
  designs[HERO] = withAttack(own[HERO], FRIEND);
  const world = await live([HERO, FRIEND, 'cat', ...MORE], { ...LARGE, options: { gatherings: 'never' } });
  try {
    for (const [id, x] of [[HERO, 660], [FRIEND, 480], ['cat', 900], [MORE[0], 320], [MORE[1], 160]]) world.place(id, 'floor', x);
    const { runPair, run } = world.runtime.commands, tokens = new Map();
    let over = null;
    for (const id of [FRIEND, ...MORE]) run(world.me(id), async g => { tokens.set(id, g); while (over === null) await wait(16, g); });
    runPair(world.me(HERO), world.me('cat'), async (g, gFoe) => { await wait(100, g); over = await togetherOnce(g, tokens.get(FRIEND), gFoe, { also: MORE.map(id => tokens.get(id)) }); });
    await world.until(() => over !== null && world.runtime.inspect.cast.every(me => me.idle), 20000);
    assert.deepEqual([over, others, world.errors.map(String)], [true, MORE, []]);
  } finally { await world.close(); Object.assign(designs, own); }
});
