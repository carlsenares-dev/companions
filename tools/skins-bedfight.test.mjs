// Two player skins with their beds (engine/abilities/playerbedfight.js), in whole duels in the real runtime: whoever's bed stands comes back with
// one hit left, whoever's is gone doesn't, and nothing of it all is left, however it ends.
//   node --test tools/skins-bedfight.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';
import { bedFight, tellBeds } from './fights/beds.mjs';

const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js'), { overlap } = await import('./fights/squares.mjs');
const { bedOf } = await import('../engine/abilities/playerbedtime.js'), { DRAWN: EXTRAS } = await import('../engine/abilities/playerextras.js');
const { DRAWN } = await import('../engine/abilities/playerfight.js'), { RULES } = await import('../engine/abilities/playerbedfight.js'), { chooseSpot } = await import('../engine/acts.js'), { spotPoint } = await import('../engine/companion.js');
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
    await world.until(() => (D ??= duelOn()) && D.beds?.sides, 9000);
    const [left, right] = D.beds.sides;
    await then({ world, D, a: pair[0], b: pair[1], left, right });
    assert.deepEqual(world.errors.map(String), [], seed);
  } finally { await world.close(); }
}
const fighting = async ({ world, D }) => { await world.until(() => D.endAt < Infinity, 15000); };
const over = async (world, ...pair) => { await world.until(() => !duelOn(), 60000); await world.until(() => pair.every(me => me.idle), 20000); await world.play(1500); };
// With other rules for a while.
async function ruled(rules, then) { const usual = { ...RULES }; Object.assign(RULES, rules); try { await then(); } finally { Object.assign(RULES, usual); } }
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
    blow(D, me);
    assert.equal(said(D).filter(what => what === 'out').length, 1, 'only once');
    let gone = 0, inBed = 0;
    const ms = await world.until(() => {
      assert.ok(left.state === 'up' || (f.dodging && f.hp > 0));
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

test('both beaten in one exchange: each comes back whose bed stands; one of them alone has won, and with neither nobody has', async () => {
  for (const [beds, end] of [[2, null], [1, 'one'], [0, 'draw']]) await begun(`both ${beds}`, async run => {
    const { world, D, left, right } = run;
    await fighting(run);
    await world.until(() => [left, right].every(q => q.me.anchor && !q.f.heldBy && q.state === 'up'), 9000);
    if (beds < 2) left.bed.breaks();
    if (!beds) right.bed.breaks();
    const saved = [left, right].map(q => blow(D, q.me));
    assert.deepEqual(saved, [beds > 1, beds > 0]);
    [left, right].forEach((q, i) => { if (!saved[i]) { q.f.hp = 0; D.decided ??= world.now; } });
    if (!end) {
      await world.until(() => said(D).filter(what => what === 'back').length === 2, 9000);
      assert.ok(!D.result && [left, right].every(q => q.me.alpha === 1 && q.state === 'up'));
    } else {
      await world.until(() => D.result, 15000);
      assert.deepEqual([D.result.winner ?? null, !!D.result.draw], end === 'one' ? [right.me, false] : [null, true]);
    }
    await over(world, left.me, right.me);
    assert.deepEqual([ours(), left.me.alpha, right.me.alpha, !!left.me.anchor, !!right.me.anchor], [[], 1, 1, true, true], end);
  });
});

test('the wall opens from the ground up, what lies on it comes down, and only then it is the bed\'s turn: two beats', () => ruled({ coup: 1, raids: [60000, 60000, 0], hurry: 60000, most: 90000 }, async () => {
  await begun('wall', async run => {
    const { world, D, left, right } = run;
    await fighting(run);
    // (Only the siege: nobody hits anybody.)
    left.parcel = right.parcel = false;
    const hits = [], { wall, bed } = right, was = wall.hit, hit = b => { hits.push([b.row, world.now]); return was(b); };
    wall.hit = hit;
    for (let k = 0; k < 14 && !said(D).includes('broken'); k++) {
      await world.until(() => right.state === 'up' && right.me.anchor && !right.f.heldBy, 9000);
      right.f.hp = 2;
      blow(D, right.me);
      await world.until(() => right.state !== 'out', 9000);
      if (right.state === 'down') break;
    }
    assert.deepEqual(hits.map(([row]) => row), [0, 1, 2]);
    await world.until(() => !props.has(bed), 3000);
    assert.ok(right.cracked);
    assert.deepEqual(said(D).filter(what => ['cushion', 'open', 'cracked', 'broken'].includes(what)), ['cushion', 'cushion', 'cushion', 'open', 'cracked', 'broken'], said(D).join());
    D.endAt = world.now;
    await over(world, left.me, right.me);
    assert.deepEqual(ours(), []);
  });
}));

test('while its owner is on the way back a bed gets no more than its first beat, but now and then; whoever is at it waits there for the leap', async () => {
  for (const [coup, cracked, then] of [[0, false, ['cracked']], [0, true, []], [1, true, ['broken']]]) await ruled({ coup, raids: [60000, 60000, 0], hurry: 60000 }, () => begun(`coup ${coup} ${cracked}`, async run => {
    const { world, D, left, right } = run;
    await fighting(run);
    right.wall.breaks(); right.cracked = cracked;
    await world.until(() => [left, right].every(q => q.me.anchor && !q.f.heldBy), 5000);
    blow(D, right.me);
    let near = Infinity;
    await world.until(() => { if (right.state === 'out') near = Math.min(near, Math.abs(left.me.x - right.bed.at().x) / left.me.s); return right.state !== 'out'; }, 9000);
    assert.deepEqual(said(D).filter(what => ['cracked', 'broken'].includes(what)), then, said(D).join());
    assert.ok(near < 34, `it came no nearer than ${near}`);
    assert.equal(right.state, coup ? 'down' : 'up');
    D.endAt = world.now;
    await over(world, left.me, right.me);
  }));
});

test('late in it they press on: at the other one\'s bed at the next chance, and no hits are given back for a bed that is gone', async () => {
  for (const hurry of [0, 60000]) await ruled({ hurry, raids: [60000, 60000, 0] }, () => begun(`hurry ${hurry}`, async run => {
    const { world, D, left, right } = run;
    await fighting(run);
    const came = await world.until(() => said(D).includes('raid'), 7000).catch(() => null);
    assert.equal(said(D).includes('raid'), !hurry, `${came}`);
    await world.until(() => right.state === 'up' && right.me.anchor && !right.f.heldBy, 9000);
    right.f.hp = 0.25;
    let most = 0;
    if (props.has(right.bed)) right.bed.breaks();
    right.grief = true;
    await world.until(() => { if (right.state === 'up') most = Math.max(most, right.f.hp); return !right.grief || right.state !== 'up'; }, 9000);
    await world.play(1200);
    if (right.state === 'up') most = Math.max(most, right.f.hp);
    if (!hurry) assert.ok(most <= 0.25, `${most}`);
    D.endAt = world.now;
    await over(world, left.me, right.me);
  }));
});

test('hardly any time left: whoever has more ends it with one last blow, and the other one begins nothing more', async () => {
  let blows = 0;
  for (const seed of ['one', 'two', 'three', 'four']) await ruled({ raids: [60000, 60000, 0], hurry: 60000 }, () => begun(`last ${seed}`, async run => {
    const { world, D, left, right } = run;
    await fighting(run);
    right.wall.breaks(); right.bed.breaks();
    await world.until(() => [left, right].every(q => q.me.anchor && !q.f.heldBy), 5000);
    left.f.hp = 0.5; right.f.hp = 2;
    D.endAt = world.now + 5000;
    await world.until(() => D.result, 15000);
    assert.ok(said(D).includes('last blow'), said(D).join());
    assert.equal(D.result.winner, left.me);
    blows += said(D).includes('beaten');
    assert.ok(!said(D).slice(said(D).indexOf('last blow')).includes('out'), said(D).join());
    await over(world, left.me, right.me);
    assert.deepEqual(ours(), []);
  }));
  assert.ok(blows > 2, `${blows} of 4 by a blow`);
});

test('once the time is up a parcel that still burns goes out, and nothing is hit any more', () => ruled({ parcel: 1, coup: 1, raids: [60000, 60000, 0], hurry: 60000 }, () => begun('burns too long', async run => {
  const { world, D, left, right } = run, left3 = () => right.wall.blocks.filter(b => b.left > 0).length;
  await fighting(run);
  await world.until(() => right.me.anchor && !right.f.heldBy, 5000);
  blow(D, right.me);
  await world.until(() => said(D).includes('parcel'), 5000);
  await world.play(500);
  D.endAt = world.now;
  await world.until(() => D.result, 15000);
  assert.ok(!said(D).some(what => ['burst', 'cushion', 'cracked', 'broken'].includes(what)), said(D).join());
  assert.equal(left3(), 3);
  await over(world, left.me, right.me);
  assert.deepEqual(ours(), []);
})));

test('the wall gone in the middle of the beating: that is the end of it, and what is left of one that still comes down isn\'t hit, nor what is behind it', async () => {
  for (const gone of [true, false]) await ruled({ parcel: 0, coup: gone ? 0 : 1, raids: [60000, 60000, 0], hurry: 60000 }, () => begun(`wall gone ${gone}`, async run => {
    const { world, D, left, right } = run;
    await fighting(run);
    right.cracked = true;
    await world.until(() => right.me.anchor && !right.f.heldBy, 5000);
    blow(D, right.me);
    await world.until(() => said(D).includes('cushion'), 5000);
    if (gone) right.wall.breaks(); else right.wall.next = () => null;
    const { hits } = D;
    if (gone) { await world.play(1000); assert.ok(right.state !== 'out' || ![...props].some(p => p.kind === 'weapon'), 'it has put the beater away'); }
    await world.until(() => right.state !== 'out', 9000);
    assert.deepEqual([right.state, D.hits, props.has(right.bed)], ['up', hits, true]);
    D.endAt = world.now;
    await over(world, left.me, right.me);
    assert.deepEqual(ours(), []);
  }));
});

test('a bed that goes by itself takes its wall with it', async () => {
  await begun('by itself', async run => {
    const { world, D, left, right } = run;
    await fighting(run);
    right.bed.breaks();
    await world.play(100);
    assert.deepEqual([props.has(right.wall), props.has(left.wall)], [false, true]);
    D.endAt = world.now;
    await over(world, left.me, right.me);
    assert.deepEqual(ours(), []);
  });
});

test('a bed that is gone isn\'t anybody\'s any more, also when whoever has won had none left or has something else to do', async () => {
  for (const [how, own] of [['without one', false], ['called away', true]]) await begun(how, async run => {
    const { world, D, left, right } = run, beds = [left, right].map(q => q.bed);
    await fighting(run);
    await world.until(() => [left, right].every(q => q.me.anchor && !q.f.heldBy), 5000);
    right.bed.breaks();
    if (!own) left.bed.breaks();
    right.f.hp = 0; D.decided = world.now;
    await world.until(() => D.result, 15000);
    assert.equal(D.result.winner, left.me);
    if (own) world.runtime.commands.run(left.me, async () => {});
    await over(world, left.me, right.me);
    assert.deepEqual(ours(), []);
    [left, right].forEach((q, i) => { props.add(beds[i]); assert.equal(bedOf(q.me), null, `${how}: ${i}`); props.delete(beds[i]); });
  });
});

test('nobody else chooses a place between the beds as long as they fight, and whoever is in there goes out', async () => {
  await begun('kept free', async run => {
    const { world, D, left, right } = run, bit = world.me('bit'), inside = x => x > left.bed.at().x && x < right.bed.at().x, floor = l => l.kind === 'floor';
    await fighting(run);
    const spots = () => Array.from({ length: 60 }, () => chooseSpot(bit, { filter: floor })).filter(Boolean).map(spot => spotPoint(bit, spot).x);
    assert.deepEqual([spots().filter(inside), spots().length > 30], [[], true]);
    world.place('bit', 'floor', (left.bed.at().x + right.bed.at().x) / 2);
    await world.until(() => !inside(bit.x), 6000);
    await world.play(1500);
    assert.ok(!inside(bit.x), `${bit.x}`);
    D.endAt = world.now;
    await over(world, left.me, right.me);
    assert.ok(spots().some(x => x > 500 && x < 1100), 'and afterwards anybody does');
  }, { more: ['bit'] });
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

test('whole duels: they end, in time, all on the same ground, nobody hangs in the air and nothing is left lying about', async t => {
  const all = [], say = console.log, told = [];
  for (let k = 0; k < 16; k++) all.push(await bedFight({ live, duelOn, props, overlap }, skins[k % 6].id, skins[(k + 1 + (k >> 2) % 4) % 6].id, k, { on: k % 3 ? 'floor' : 'window', size: 3 + k % 4 }));
  console.log = line => told.push(line);
  try { tellBeds(all); } finally { console.log = say; }
  told.forEach(line => t.diagnostic(line));
  for (const r of all) {
    assert.deepEqual([r.errors, r.stands, r.left <= 0, r.begun, r.off, r.hangs], [0, true, true, true, 0, []], `${r.seed}: ${r.error ?? JSON.stringify(r)}`);
    assert.ok(r.ms < 48000, `${r.seed}: ${r.ms} ms`);
    assert.ok(['ko', 'winner', 'draw'].includes(r.end), r.end);
  }
});

test('armor from before it: every hit takes pieces, and none of them comes back out of bed with it', async () => {
  const [{ applySettings }, { wornNow }, { SETS }] = await Promise.all(['../engine/settings.js', '../engine/outfits.js', '../engine/abilities/playerarmorsets.js'].map(f => import(f)));
  const wears = me => { const { on } = wornNow(me, me.look.wear, 1).own?.state || {}; return on ? SETS.find(set => set.id === me.outfit.body).pieces.filter(p => on(p.id)).length : 0; };
  let back = 0;
  for (const seed of ['armor 1', 'armor 2', 'armor 3']) await begun(seed, async run => {
    const { world, D, left, right } = run, pair = [left, right], had = pair.map(q => { applySettings(q.me, { outfit: { body: q === left ? 'lionarmor' : 'moonarmor' } }); return Infinity; });
    await fighting(run);
    while (!D.result) {
      await world.frame();
      pair.forEach((q, i) => { const n = wears(q.me); assert.ok(n <= had[i], `${seed}: ${n} after ${had[i]}`); had[i] = n; });
    }
    const beaten = pair.filter(q => D.beds.told.some(it => it.what === 'back' && it.who === q.me.design.id));
    for (const q of beaten) { back++; assert.ok(had[pair.indexOf(q)] < SETS.find(set => set.id === q.me.outfit.body).pieces.length); }
    await over(world, left.me, right.me);
    assert.deepEqual(ours(), []);
  });
  assert.ok(back, 'none of them came back');
});

test('the last blow is the last however much the other one has left, and its armor stays on until then', async () => {
  const [{ applySettings }, { wornNow }, { SETS }] = await Promise.all(['../engine/settings.js', '../engine/outfits.js', '../engine/abilities/playerarmorsets.js'].map(f => import(f)));
  const moon = SETS.find(set => set.id === 'moonarmor'), wears = me => { const { on } = wornNow(me, me.look.wear, 1).own?.state || {}; return on ? moon.pieces.filter(p => on(p.id)).length : 0; };
  let landed = 0;
  for (const seed of ['one', 'two', 'three', 'four']) await ruled({ raids: [60000, 60000, 0], hurry: 60000 }, () => begun(`last armor ${seed}`, async run => {
    const { world, D, left, right } = run;
    applySettings(right.me, { outfit: { body: 'moonarmor' } });
    await fighting(run);
    right.wall.breaks(); right.bed.breaks();
    await world.until(() => [left, right].every(q => q.me.anchor && !q.f.heldBy && !q.f.attack), 9000);
    Object.assign(right.f, { hp: 3, max: 3 });
    await world.play(100);
    const all = wears(right.me);
    assert.equal(all, moon.pieces.length);
    D.endAt = world.now + 5000;
    await world.until(() => said(D).includes('last blow') || D.result, 6000);
    while (!D.result) {
      await world.frame();
      if (!said(D).includes('beaten')) assert.deepEqual([right.f.hp, wears(right.me)], [3, all], said(D).join());
    }
    if (said(D).includes('beaten')) { landed++; assert.equal(right.f.hp, 0); }
    await over(world, left.me, right.me);
  }));
  assert.ok(landed > 2, `${landed} of 4`);
});

test('Show me of a duel is one without beds, whatever is drawn', async () => {
  const world = await live([gardener.id, keeper.id], { ...FLOOR, seed: 'show me a duel', options: { gatherings: 'never' } });
  try {
    let answer = null, D = null;
    world.runtime.showMe.play(gardener.id, 'fight.duel', { with: keeper.id }).then(a => { answer = a; });
    await world.until(() => { D ??= duelOn(); return answer; }, 90000);
    assert.deepEqual([answer.played, D.beds], [true, false]);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('Show me: it is there only with another one of them, and plays with beds whatever is drawn', async () => {
  const usual = DRAWN.beds;
  DRAWN.beds = false;
  const world = await live([gardener.id, keeper.id, 'bit'], { ...FLOOR, seed: 'show me', options: { gatherings: 'never' } });
  try {
    const { showMe } = world.runtime, keys = id => showMe.list(id).map(({ key }) => key);
    assert.ok(keys(gardener.id).includes('fight.beds') && !keys('bit').includes('fight.beds'));
    assert.deepEqual(showMe.partners(gardener.id, 'fight.beds'), [keeper.id]);
    let answer = null, D = null;
    showMe.play(gardener.id, 'fight.beds').then(a => { answer = a; });
    await world.until(() => { D ??= duelOn(); return answer; }, 90000);
    assert.deepEqual([answer.played, D.beds.told[0].what], [true, 'built']);
    await world.play(3000);
    assert.deepEqual([ours(), world.errors], [[], []]);
  } finally { DRAWN.beds = usual; await world.close(); }
  // Where they are there is no room for it, but on the floor there is; and where there is none anywhere it says so, and nothing else takes its place.
  for (const width of [1600, 380]) {
    const world = await live([gardener.id, keeper.id], { surfaces: [{ id: 'short', kind: 'edge', x1: 20, x2: 340, y: 500 }], size: 4, width, height: 900, seed: `show me ${width}`, options: { gatherings: 'never' } });
    try {
      world.place(gardener.id, 'short', 100); world.place(keeper.id, 'short', 260);
      await world.play(200);
      let answer = null, D = null;
      world.runtime.showMe.play(gardener.id, 'fight.beds').then(a => { answer = a; });
      await world.until(() => { D ??= duelOn(); return answer; }, 90000);
      if (width > 1000) assert.deepEqual([answer.played, D.beds.told[0].what, D.beds.place.base.kind], [true, 'built', 'floor']);
      else assert.deepEqual([answer, D], [{ played: false, reason: 'room' }, null]);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
  const alone = await live([gardener.id, 'bit'], { ...FLOOR, seed: 'alone', options: { gatherings: 'never' } });
  try { assert.ok(!alone.runtime.showMe.list(gardener.id).some(({ key }) => key === 'fight.beds')); } finally { await alone.close(); }
});

// Where it fits: on the floor of both screens at every size, and on a window that is wide enough with some sky over it.
test('it fits on the floor of a screen at every size, and on most windows', async t => {
  const lines = [];
  for (const [width, height] of [[1920, 1080], [1440, 900]]) for (const size of [2, 3, 4, 5]) {
    let floor = 0, windows = 0, n = 0;
    for (let k = 0; k < 6; k++) for (const on of ['floor', 'window']) {
      const wide = width * (0.3 + 0.1 * k), x1 = (width - wide) * ((k * 0.37) % 1), y = height * (0.16 + 0.09 * ((k * 5) % 6));
      const world = await live([gardener.id, keeper.id], { surfaces: [{ id: 'window', kind: 'edge', x1, x2: x1 + wide, y }], width, height, size, seed: `fits:${width}:${size}:${k}`, options: { gatherings: 'never' } });
      try {
        const [l, r] = on === 'floor' ? [width * (0.08 + 0.1 * k), width * (0.3 + 0.1 * k)] : [x1 + 0.2 * wide, x1 + 0.8 * wide];
        world.place(gardener.id, on, l); world.place(keeper.id, on, r);
        await world.play(100);
        world.runtime.commands.startDuel(world.me(gardener.id), world.me(keeper.id));
        let D = null;
        await world.until(() => (D ??= duelOn()) && (D.beds?.sides || D.endAt < Infinity), 12000);
        if (on === 'floor') { floor += !!D.beds; n++; } else windows += !!D.beds;
        assert.deepEqual(world.errors, []);
      } finally { await world.close(); }
    }
    lines.push(`${width}x${height}, size ${size}: floor ${floor} of ${n}, windows ${windows} of ${n}`);
    assert.equal(floor, n, lines.at(-1));
  }
  lines.forEach(line => t.diagnostic(line));
});

test('where there is no room for it, it is a duel like any other, with what they have with them in one', async () => {
  EXTRAS.id = 'charm';
  const world = await live([gardener.id, keeper.id], { surfaces: [{ id: 'short', kind: 'edge', x1: 400, x2: 760, y: 500 }], size: 4, width: 1600, height: 900, seed: 'short', options: { gatherings: 'never' } });
  try {
    world.place(gardener.id, 'short', 450); world.place(keeper.id, 'short', 700);
    await world.play(200);
    world.runtime.commands.startDuel(world.me(gardener.id), world.me(keeper.id));
    let D = null;
    await world.until(() => (D ??= duelOn()) && D.endAt < Infinity, 9000);
    assert.deepEqual([D.beds, D.extras?.size], [false, 2]);
    assert.deepEqual(ours().filter(kind => kind !== 'weapon'), []);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
  try { await begun('with room', async run => { await fighting(run); assert.equal(run.D.extras?.size, undefined); }); } finally { EXTRAS.id = undefined; }
});
