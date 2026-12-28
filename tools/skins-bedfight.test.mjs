// Two player skins with their beds (engine/abilities/playerbedfight.js), in whole duels in the real runtime: whoever's bed stands comes back with
// one hit left, whoever's is gone doesn't, and nothing of it all is left, however it ends.
//   node --test tools/skins-bedfight.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';
import { bedFight, tellBeds } from './fights/beds.mjs';

const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js');
const { DRAWN } = await import('../engine/abilities/playerfight.js');
const skins = ['gardener', 'keeper', 'courier', 'soot', 'reefling', 'knight'].map(testDesign), [gardener, keeper] = skins;
for (const design of skins) designs[design.id] = design;
await loadAbilities(designs);
DRAWN.beds = true;

const FLOOR = { surfaces: [], size: 4, width: 1600, height: 900 }, WINDOW = { ...FLOOR, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1300, y: 500 }] };
const OURS = ['playerbed', 'playerwall', 'bedfight', 'wreck', 'weapon', 'seat'], ours = () => [...props].filter(p => OURS.includes(p.kind)).map(p => p.kind);
const said = D => D.beds.told.map(q => q.what);

// Two of them on a screen, begun: then({ world, D, a, b, left, right }), with the sides of the one on the left and on the right.
async function begun(seed, then, { screen = FLOOR, on = 'floor', ids = [gardener.id, keeper.id], more = [], at = [500, 1000] } = {}) {
  const world = await live([...ids, ...more], { ...screen, seed: `beds:${seed}`, options: { gatherings: 'never' } });
  try {
    ids.forEach((id, i) => world.place(id, on, at[i]));
    await world.play(200);
    const pair = ids.map(world.me);
    world.runtime.commands.startDuel(...pair);
    let D = null;
    await world.until(() => (D ??= duelOn()) && D.turn, 9000);
    const [left, right] = D.beds.sides;
    await then({ world, D, a: pair[0], b: pair[1], left, right });
    assert.deepEqual(world.errors.map(String), [], seed);
  } finally { await world.close(); }
}
const fighting = async ({ world, D }) => { await world.until(() => D.endAt < Infinity, 15000); };
const over = async (world, ...pair) => { await world.until(() => !duelOn(), 60000); await world.until(() => pair.every(me => me.idle), 20000); await world.play(1500); };
// A blow that would beat it, from the other one, as an attack gives it.
function blow(D, me) { const f = D.f.get(me), S = { power: f.hp, freeze() {}, die() {}, mode: 'on' }, back = D.saves(me, S); if (back) { f.hp -= S.power; if (f.act) f.act.cut = true; } return back; }

test('each builds its bed and its wall at its own end, and they stand there apart', async () => {
  for (const [screen, on] of [[FLOOR, 'floor'], [WINDOW, 'window']]) await begun('built', async run => {
    const { world, D, left, right } = run;
    await fighting(run);
    const S = screen.size;
    for (const q of [left, right]) {
      assert.ok(props.has(q.bed) && q.bed.size === 1 && props.has(q.wall));
      assert.deepEqual(q.wall.blocks.map(b => [b.there, b.side]), [[true, q.dir], [true, q.dir], [true, q.dir]]);
    }
    const lane = (right.bed.at().x - left.bed.at().x) / S - 40;
    assert.ok(lane >= 40 && lane <= 66.01, `${lane}`);
    for (const q of [left, right]) assert.ok((q.me.x - q.bed.at().x) * q.dir > 22 * S, 'in front of its wall');
    assert.equal(D.f.get(left.me).ultra, null);
    assert.ok(D.f.get(left.me).kit.moves.every(m => ['box', 'sword'].includes(m.id)));
    await over(world, left.me, right.me);
    assert.deepEqual(ours(), []);
  }, { screen, on });
});

test('whoever\'s bed stands comes back out of it, with one hit left, and nothing hits it before it stands', async () => {
  await begun('back', async run => {
    const { world, D, left } = run, { me, f } = left;
    await fighting(run);
    await world.until(() => me.anchor && !f.heldBy, 5000);
    assert.equal(blow(D, me), true);
    assert.equal(left.state, 'out');
    assert.equal(blow(D, me), false, 'not twice');
    let gone = 0, inBed = 0;
    const ms = await world.until(() => {
      assert.ok(f.dodging && f.hp > 0);
      gone += me.alpha < 0.5; inBed += left.bed.under.length > 0;
      return left.state === 'up';
    }, 6000);
    assert.ok(ms > 1800 && ms < 4200, `${ms} ms`);
    assert.ok(gone > 20 && inBed > 40, `${gone}, ${inBed}`);
    assert.ok(f.hp > 0 && f.hp <= 1, `${f.hp}`);
    assert.deepEqual([me.alpha, me.rot, !!me.anchor, f.dodging], [1, 0, true, false]);
    assert.ok((me.x - left.bed.at().x) * left.dir > 22 * me.s, 'outside its wall');
    assert.ok(Math.abs(me.x - left.foe.me.x) > 9 * me.s, 'beside the other one');
    await over(world, me, left.foe.me);
  });
});

test('without a bed the next one is the last, also when it goes while its owner is on the way there', async () => {
  for (const when of ['before', 'on its way', 'under the blanket']) await begun(`gone ${when}`, async run => {
    const { world, D, right } = run, { me, f } = right;
    await fighting(run);
    await world.until(() => me.anchor && !f.heldBy, 5000);
    if (when === 'before') { right.bed.breaks(); assert.equal(blow(D, me), false); f.hp = 0; D.decided ??= world.now; } else {
      assert.equal(blow(D, me), true);
      await world.until(() => (when === 'on its way' ? right.light : right.bed.under.length), 4000);
      right.bed.breaks();
    }
    await world.until(() => D.result, 15000);
    assert.equal(D.result.loser, me, when);
    assert.equal(f.hp, 0);
    await over(world, me, right.foe.me);
    assert.deepEqual([ours(), me.alpha, !!me.anchor], [[], 1, true], when);
  });
});

test('the wall opens from the ground up, what lies on it comes down, and only then it is the bed\'s turn: two beats', async () => {
  await begun('wall', async run => {
    const { world, D, left, right } = run;
    await fighting(run);
    // (Only the siege: nobody hits anybody.)
    left.parcel = right.parcel = false;
    const hits = [], { wall, bed } = right, was = wall.hit, hit = b => { hits.push([b.row, world.now]); return was(b); };
    wall.hit = hit;
    for (let k = 0; k < 6 && props.has(bed); k++) {
      await world.until(() => right.state === 'up' && right.me.anchor && !right.f.heldBy, 9000);
      right.f.hp = 2;
      blow(D, right.me);
      await world.until(() => right.state !== 'out', 9000);
      if (right.state === 'down') break;
    }
    assert.deepEqual(hits.map(([row]) => row), [0, 1, 2]);
    assert.ok(!props.has(bed) && right.cracked);
    assert.deepEqual(said(D).filter(what => ['cushion', 'open', 'cracked', 'broken'].includes(what)), ['cushion', 'cushion', 'cushion', 'open', 'cracked', 'broken'], said(D).join());
    await over(world, left.me, right.me);
    assert.deepEqual(ours(), []);
  });
});

test('a parcel takes two or three cushions, throws both back and hits nobody', async () => {
  let seen = 0;
  for (let k = 0; k < 12 && seen < 3; k++) await begun(`parcel ${k}`, async run => {
    const { world, D, left, right } = run;
    await fighting(run);
    await world.until(() => right.me.anchor && !right.f.heldBy, 5000);
    blow(D, right.me);
    await world.until(() => said(D).includes('burst') || right.state !== 'out', 9000);
    if (!said(D).includes('burst')) return;
    seen++;
    const n = right.wall.blocks.filter(b => b.there).length, hp = [left.f.hp, right.f.hp], x = left.me.x;
    assert.ok(n <= 1, `${n} left`);
    assert.ok(props.has(right.bed), 'the bed has nothing');
    await world.play(500);
    assert.ok(Math.abs(left.me.x - right.bed.at().x) > Math.abs(x - right.bed.at().x), 'thrown back');
    assert.deepEqual([left.f.hp, right.f.hp], hp);
  });
  assert.ok(seen, 'none of them took it');
});

test('whole duels: they end, in time, nobody is left hanging and nothing is left lying about', async t => {
  const all = [], say = console.log, told = [];
  for (let k = 0; k < 16; k++) all.push(await bedFight({ live, duelOn, props }, skins[k % 6].id, skins[(k + 1 + (k >> 2) % 4) % 6].id, k, { on: k % 3 ? 'floor' : 'window', size: 3 + k % 4 }));
  console.log = line => told.push(line);
  try { tellBeds(all); } finally { console.log = say; }
  told.forEach(line => t.diagnostic(line));
  for (const r of all) {
    assert.deepEqual([r.errors, r.stands, r.left <= 0, r.begun], [0, true, true, true], `${r.seed}: ${r.error ?? JSON.stringify(r)}`);
    assert.ok(r.ms < 48000, `${r.seed}: ${r.ms} ms`);
    assert.ok(['ko', 'winner', 'draw'].includes(r.end), r.end);
  }
});

test('where there is no room for it, it is a duel like any other', async () => {
  const world = await live([gardener.id, keeper.id], { surfaces: [{ id: 'short', kind: 'edge', x1: 400, x2: 760, y: 500 }], size: 4, width: 1600, height: 900, seed: 'short', options: { gatherings: 'never' } });
  try {
    world.place(gardener.id, 'short', 450); world.place(keeper.id, 'short', 700);
    await world.play(200);
    world.runtime.commands.startDuel(world.me(gardener.id), world.me(keeper.id));
    let D = null;
    await world.until(() => (D ??= duelOn()) && D.endAt < Infinity, 9000);
    assert.equal(D.turn, undefined);
    assert.deepEqual(ours().filter(kind => kind !== 'weapon'), []);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
