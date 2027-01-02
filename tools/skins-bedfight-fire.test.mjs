// Dynamite and fire balls in the duel of two player skins with their beds (engine/abilities/playerbedkit.js, playerbeddynamite.js, playerbedfire.js), in whole duels in
// the real runtime: who has what, what each does to blocks and to somebody, what burns, and the leap onto the other one's cover.
//   node --test tools/skins-bedfight-fire.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES, WINDOW, all, beats, bedAt, fight, heldAt, only, ready, skins } from './lib/bedfights.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { setShape, snapShape } = await import('../engine/companion.js'), { makeKit } = await import('../engine/abilities/playerbedkit.js'), { CORD } = await import('../engine/abilities/playerbeddynamite.js'), { COVERS } = await import('../engine/abilities/playercover.js');

test('who has what: both kinds in most duels, neither in few; what somebody asks for is there and nothing else', () => {
  const usual = structuredClone(RULES), kitOf = (seed, kinds) => {
    const rnd = randomFrom(seedOf(seed)), numbers = Array.from({ length: 40 }, rnd), pair = [{ dir: 1 }, { dir: -1 }];
    pair[0].foe = pair[1]; pair[1].foe = pair[0];
    const kit = makeKit({ D: { support: {} }, pair, kinds, RULES, drawn: n => numbers[n] });
    return { kit, sticks: pair.map(q => q.has.dynamite), balls: pair.map(q => q.has.fireball) };
  }, sum = list => list.reduce((a, b) => a + b, 0);
  try {
    let both = 0, sticks = 0, balls = 0, none = 0, jump = 0;
    const N = 4000;
    for (let k = 0; k < N; k++) {
      const kinds = [COVERS[k % 5], COVERS[(k + 1 + Math.floor(k / 5) % 4) % 5]], it = kitOf(`has:${k}`, kinds), s = sum(it.sticks), b = sum(it.balls);
      assert.ok(s <= 2 && b <= 3 && Math.max(...it.balls) - Math.min(...it.balls) <= 1, `${it.sticks} ${it.balls}`);
      it.sticks.forEach((n, i) => assert.ok(!n || kinds[1 - i] !== 'glass', 'of no use there'));
      assert.ok(!it.kit.jump || b);
      both += s > 0 && b > 0; sticks += s > 0; balls += b > 0; none += !s && !b; jump += it.kit.jump;
    }
    const near = (n, share) => assert.ok(Math.abs(n / N - share) < 0.03, `${n / N}, not ${share}`), [two, only, fire] = RULES.has;
    near(both, two); near(sticks, two + only); near(balls, two + fire); near(none, 1 - two - only - fire); near(jump, RULES.leaps * (two + fire));
    for (const [brings, s, b, j] of [[[], 0, 0, false], [['dynamite'], 1, 0, false], [['blastjump'], 1, 0, false], [['fireball'], 0, 1, false], [['jump'], 0, 1, true], [['dynamite', 'jump'], 1, 1, true]]) for (let k = 0; k < 40; k++) {
      RULES.brings = brings;
      const it = kitOf(`asks:${k}`, ['wool', 'glass']);
      assert.deepEqual([Math.min(1, sum(it.sticks)), Math.min(1, sum(it.balls)), it.kit.jump], [s, b, j], `${brings}`);
      if (b) assert.ok(it.balls.every(Boolean), 'each has one');
    }
    // Two covers that dynamite does nothing to: somebody who wants to see it gets it all the same.
    RULES.brings = ['dynamite'];
    assert.ok(sum(kitOf('glass', ['glass', 'glass']).sticks) >= 1);
    RULES.brings = null; RULES.has = [1, 0, 0];
    assert.equal(sum(kitOf('glass', ['glass', 'glass']).sticks), 0);
  } finally { Object.assign(RULES, usual); }
});

test('what is asked for comes in the first half of the fight, whatever the duel, and nothing else of the kind in all of it', async () => {
  const wants = { dynamite: 'blast', blastjump: 'rode the blast', fireball: 'fire ball', jump: 'leapt' }, kinds = [null, ['glass', 'glass'], ['wool', 'glass']];
  for (const [what, tells] of Object.entries(wants)) for (let k = 0; k < 3; k++) await fight(`asked ${what} ${k}`, { brings: [what], kinds: kinds[k] }, async ({ world, D }) => {
    await world.until(() => D.result, 90000);
    assert.ok(all(D, tells)[0]?.t < 27500, `${what} ${k}: ${D.beds.told.map(q => `${Math.round(q.t / 100) / 10} ${q.what}`)}`);
    for (const [other, its] of Object.entries({ dynamite: 'dynamite', blastjump: 'rode the blast', fireball: 'fire ball', jump: 'leaps' })) if (other !== what && !(what === 'blastjump' && other === 'dynamite')) assert.equal(all(D, its).length, 0, `${what}, and ${other}`);
  }, { ids: [skins[k].id, skins[(k + 2) % 6].id] });
});

test('where only the leap is wanted no fire ball is thrown at anybody, and a run for it that comes to nothing is made again', async () => {
  for (let k = 0; k < 3; k++) await fight(`leap again ${k}`, { brings: ['jump'], early: 0 }, async run => {
    const { world, D, left, right } = run, { ROWS, sees } = D.beds.moves;
    await ready(run);
    left.has.fireball = right.has.fireball = 2;
    let cut = 0;
    await world.until(() => {
      for (const q of [left, right]) {
        for (const [name, likes] of ROWS) if (['a fire ball at it', 'a fire ball at its cover'].includes(name)) assert.equal(likes(q, sees(q)), 0, name);
        if (cut < 2 && q.f.doing === 'leaps with a fire ball' && q.hand?.name === 'fireball' && q.f.act) { cut++; q.f.act.cut = true; }
      }
      return all(D, 'leapt').length || D.result;
    }, 60000);
    assert.equal(cut, 2);
    assert.ok(all(D, 'leapt')[0]?.t < 30000, `${all(D, 'leapt')[0]?.t}`);
  });
});

test('dynamite: a cord that burns for its time, nobody stands there and watches it, and then the blocks go as the cover has it', async () => {
  for (const [kind, went, stands] of [['wool', 8, 0], ['hotdog', 8, 0], ['stone', 5, 2], ['obsidian', 5, 2]]) await fight(`cord ${kind}`, { brings: ['dynamite'], kinds: ['glass', kind] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    left.has.dynamite = 1;
    beats(D, right);
    await world.until(() => D.beds.live()?.down, 9000);
    const it = D.beds.live(), t0 = world.now, was = right.cover.blocks.filter(b => b.there).length;
    assert.ok(it.by === left);
    let still = 0, most = 0, x = left.me.x, up = 0;
    while (D.beds.live() === it) {
      await world.frame();
      const now = D.ground.feet(left.me);
      still = Math.abs(left.me.x - x) < 0.1 && Math.abs(now - up) < 0.1 && left.state === 'up' ? still + 1 : 0;
      most = Math.max(most, still); x = left.me.x; up = now;
      assert.ok(world.now - t0 < CORD + 700, 'it goes off');
    }
    if (!all(D, 'hides').length) assert.ok(most < 20, `${kind}: it stood there for ${most} pictures`);
    assert.ok(world.now - t0 > CORD - 60);
    assert.equal(was - right.cover.blocks.filter(b => b.there).length, went, kind);
    assert.equal(all(D, 'blast')[0].gone, went);
    assert.equal(right.cover.route(right.dir).filter(b => b.there && b.layer === 1).length, stands, kind);
    assert.ok(right.cover.bed);
  });
});

test('dynamite: two hits right beside it, one a bit further off, none far off or behind a block; and it throws whoever is near', async () => {
  // (How far from the middle of the bed, and what it costs.)
  for (const [far, costs, behind] of [[34.5, 2], [42, 1], [66, 0], [42, 0, true]]) await fight(`near ${far} ${costs}`, { brings: ['dynamite'], kinds: ['stone', 'wool'], back: [700, 800] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    left.has.dynamite = 1;
    beats(D, right);
    await world.until(() => D.beds.live()?.down, 9000);
    const it = D.beds.live();
    // (It waits with that until the other one is back.)
    await world.until(() => { if (right.state !== 'up') it.burnt = Math.min(it.burnt, 900); return right.state === 'up' && it.burnt > CORD - 40 || D.beds.live() !== it; }, 6000);
    assert.ok(D.beds.live() === it);
    left.f.hp = right.f.hp = 3;
    heldAt(D, right, left, 90); heldAt(D, right, right, far);
    // (A block of its own in between, as far as everything there is concerned.)
    const wall = { list: [{ there: true, up: 0, since: 1 }], s: right.s, x: () => bedAt(D, right) + right.dir * 30 * right.s, loses() {} };
    const { x } = right.me;
    if (behind) D.beds.own.add(wall);
    await world.until(() => D.beds.live() !== it, 300);
    assert.equal(3 - right.f.hp, costs, `${far}`);
    D.beds.own.delete(wall);
    await world.play(260);
    if (costs) assert.ok((right.me.x - x) * right.dir > 6 * right.s, `${far}: ${right.me.x - x}`);
  });
});

test('dynamite: the same block shields its builder through the whole fuse', async () => {
  for (const interrupted of [false, true]) await fight('duck behind wool', { brings: ['dynamite'], kinds: ['glass', 'wool'] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    beats(D, right);
    await world.until(() => D.beds.live()?.kind === 'dynamite', 9000);
    const it = D.beds.live();
    assert.equal(it.by === left, true);
    // Keep the thrower away. Give the defender the whole fuse and
    // choose its response, leaving the actual building to the move.
    left.f.act.cut = true;
    heldAt(D, right, left, 90);
    left.b.stun = world.now + 6000;
    await world.until(() => { it.burnt = 0; return right.state === 'up' && it.down; }, 5000);
    only(D, right);
    heldAt(D, right, right, 43);
    if (right.f.act) right.f.act.cut = true;
    it.plans.set(right, 'hides');
    it.seen.set(right, 0);
    await world.until(() => all(D, 'hides').some(e => e.who === right.me.design.id), 600);
    const wall = [...D.beds.own].find(w => w.by === right && w.list[0].there);
    assert.ok(wall);
    if (interrupted) {
      right.f.act.cut = true;
      it.plans.set(right, 'out');
      right.b.stun = world.now + CORD;
    }
    const { hp } = right.f;
    await world.until(() => {
      assert.ok(wall.list[0].there, `gone at ${it.burnt} ms`);
      return D.beds.live() !== it;
    }, CORD + 100);
    const [blast] = all(D, 'blast');
    assert.ok(it.burnt >= CORD && blast);
    assert.ok(!blast.hit.some(([id]) => id === right.me.design.id), 'no shove either');
    assert.ok(right.f.hp === hp && !right.b.air);
  });
});

test('dynamite: whoever is up on its own cover stays there until it has gone off, and nothing happens to it', async () => {
  for (const kind of ['wool', 'hotdog', 'stone']) await fight(`up there, ${kind}`, { brings: ['dynamite'], kinds: ['glass', kind] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    left.has.dynamite = 1;
    beats(D, right);
    await world.until(() => D.beds.live()?.down, 9000);
    const it = D.beds.live(), high = 3 * 9 * right.s - 1;
    it.plans.set(right, 'up');
    await world.until(() => { if (right.state !== 'up') it.burnt = Math.min(it.burnt, 300); return right.state === 'up'; }, 6000);
    heldAt(D, left, left, 3);
    let low = Infinity, still = 0, most = 0, was = null;
    await world.until(() => {
      const { x } = right.me, up = D.ground.feet(right.me), now = `${x.toFixed(1)} ${up.toFixed(1)}`;
      if (!right.b.air || low < Infinity) low = Math.min(low, up);
      still = now === was ? still + 1 : 0; most = Math.max(most, still); was = now;
      return D.beds.live() !== it;
    }, 3000);
    assert.ok(low >= high && most < 12, `${kind}: down to ${low} of ${high}, still for ${most} pictures`);
    assert.equal(right.f.hp, 3);
  });
});

test('dynamite: whoever rides it comes down on the other one\'s cover, with all it had', async () => {
  for (let k = 0; k < 3; k++) await fight(`ridden ${k}`, { brings: ['blastjump'], kinds: ['glass', k % 2 ? 'wool' : 'stone'] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    left.has.dynamite = 1;
    beats(D, right);
    const { hp } = left.f;
    let high = 0, still = 0, most = 0, x = 0;
    await world.until(() => { still = D.beds.live()?.down && Math.abs(left.me.x - x) < 0.1 && !left.b.air ? still + 1 : 0; most = Math.max(most, still); x = left.me.x; return all(D, 'blast').length; }, 12000);
    assert.ok(most < 20, `it stood there for ${most} pictures`);
    const [blast] = all(D, 'blast');
    assert.ok(blast.planned && blast.launched && left.b.flung, `ridden ${k}: ${JSON.stringify(blast)}`);
    const path = [], start = world.now;
    await world.until(() => {
      high = Math.max(high, D.ground.feet(left.me) / left.s);
      if (world.now - start >= 80 * path.length) path.push([left, right].map(q =>
        [q.f.doing, Math.round((q.me.x - bedAt(D, right)) / q.s), Math.round(D.ground.feet(q.me) / q.s)]));
      return all(D, 'rode the blast').length || world.now - start >= 2500;
    }, 2500);
    assert.ok(all(D, 'rode the blast').length && high > 36, `ridden ${k}: high ${high}, ${JSON.stringify(path)}`);
    // The wool above the first stone step can be gone. Require a
    // landing on the surviving cover itself, never a wall or the floor.
    const { me } = left, dx = me.x - bedAt(D, right), up = D.ground.feet(me);
    assert.ok(Math.abs(dx) < 16 * right.s && !left.b.air && all(D, 'rode the blast')[0].on);
    assert.ok(D.ground.boxes().some(b => b.of.it === right.cover && b.l <= me.x && me.x <= b.r && b.t === up && up >= 9 * right.s), `${up} ${dx}`);
    assert.equal(left.f.hp, hp);
  });
});

test('dynamite: with the other one right beside it, caught by the same blast, whoever rides it still goes on to the cover and not back', async () => {
  for (const [k, far] of [9, 11, 13, 16].entries()) await fight(`beside ${k}`, { brings: ['blastjump'], kinds: ['glass', 'hotdog'] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    left.has.dynamite = 1;
    beats(D, right);
    await world.until(() => { const it = D.beds.live(); if (right.state !== 'up' && it) it.burnt = Math.min(it.burnt, 900); return right.state === 'up' && it?.burnt > CORD - 40; }, 12000);
    const x = left.me.x, back = [];
    D.ground.puts(right.me, x + left.dir * far * left.s); Object.assign(right.b, { vx: 0, vy: 0, go: 0, air: false, stun: world.now + 400 });
    await world.until(() => all(D, 'blast').length, 400);
    await world.until(() => { back.push((x - left.me.x) * left.dir / left.s); return !left.b.air; }, 2500);
    assert.ok(Math.max(...back) < 8 && Math.abs(left.me.x - bedAt(D, right)) < 16 * left.s, `${far}: ${Math.max(...back).toFixed(1)} back, ${((left.me.x - x) * left.dir / left.s).toFixed(1)} on`);
  });
});

test('a fire ball at a cover: what burns easily goes, one or two blocks, others burn for a while and are whole again', async () => {
  for (const kind of ['wool', 'hotdog', 'stone']) await fight(`at ${kind}`, { brings: ['fireball'], kinds: ['glass', kind] }, async run => {
    const { world, D, left, right } = run, { cover } = right;
    await ready(run);
    left.has.fireball = 1;
    beats(D, right);
    await world.until(() => all(D, 'ball at a cover').length, 9000);
    const [{ gone, burning }] = all(D, 'ball at a cover');
    assert.ok(gone >= 1 && gone <= 3 && burning >= 1 && burning <= 3, `${kind}: ${gone}, ${burning}`);
    const lit = cover.blocks.filter(b => b.burns), there = lit.filter(b => b.there);
    assert.equal(there.length, burning);
    assert.ok(!D.beds.live(), 'and that was it');
    await world.until(() => !cover.blocks.some(b => b.burns), 4200);
  });
});

// Fire balls of the one on the left at the one on the right, and neither does anything else: then(run, the ball). answers: what that one does about it.
const thrown = (seed, answers, then, more = {}) => fight(seed, { brings: ['fireball'], early: 0, throws: 0, rush: 0, answers, ...more }, async run => {
  const { world, D, left, right } = run;
  await ready(run);
  only(D, left, 'a fire ball at it'); only(D, right);
  left.f.hp = right.f.hp = 3;
  await world.until(() => D.beds.live()?.kind === 'fireball', 15000);
  await then(run, D.beds.live());
});

test('a fire ball at somebody: one hit in the picture in which it is there, two blocks back, and in flames until that has cost it one more', async () => {
  for (let k = 0; k < 3; k++) await thrown(`hit ${k}`, [0, 0, 0], async ({ world, D, right }, it) => {
    assert.ok(it.to === right);
    let far = 0;
    await world.until(() => { if (D.beds.live() === it) { assert.equal(right.f.hp, 3); far = Math.abs(it.prop.x - right.me.x); } return D.beds.live() !== it; }, 1500);
    assert.ok(far < 13 * right.s, `it is right at it: ${far / right.s}`);
    assert.deepEqual([right.f.hp, !!right.fire, all(D, 'hit by the ball').length], [2, true, 1]);
    const { x } = right.me, way = Math.sign(it.vx);
    await world.until(() => !right.b.air, 2000);
    const back = (right.me.x - x) * way / right.s;
    assert.ok(back > 8 && back < 32 || Math.abs(right.me.x - bedAt(D, right)) < 45 * right.s, `${back}`);
    let quick = 0;
    const burnt = await world.until(() => { assert.equal(right.f.hp, 2); quick = Math.max(quick, Math.abs(right.b.vx)); return !right.fire || right.fire.until <= world.now + 34; }, 3200);
    await world.play(48);
    assert.ok(burnt > 1500 && quick > 84, `for ${burnt} ms, it runs: ${quick}`);
    assert.deepEqual([right.f.hp, right.fire, right.b.quick, all(D, 'burnt out').length], [1, null, 1, 1]);
  });
});

test('burning never costs the last hit, and a block that burns sets whoever stays at it on fire', async () => {
  await fight('burning block', { brings: [], rush: 0, kinds: ['stone', 'wool'] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    only(D, left); only(D, right);
    right.cover.breaks(world.now); right.f.hp = 1;
    for (const b of right.cover.blocks) if (b.up === 0 && b.near >= 0) Object.assign(b, { lit: world.now, burns: world.now + 4000 });
    await world.until(() => { heldAt(D, right, right, 33); return right.fire; }, 600);
    await world.until(() => all(D, 'burnt out').length, 4000);
    assert.deepEqual([right.f.hp, right.state, !!D.result], [1, 'up', false]);
  });
});

test('blocks that a fire ball has lit burn whoever touches them, but not the one who has thrown it', async () => {
  for (const own of [true, false]) await fight('lit by it', { brings: ['fireball'], rush: 0, answers: [0, 0, 0], kinds: ['stone', 'wool'] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    left.has.fireball = 1;
    beats(D, right);
    await world.until(() => all(D, 'ball at a cover').length, 9000);
    const lit = right.cover.blocks.filter(b => b.there && b.burns > world.now), low = lit[0];
    assert.ok(lit.length && lit.every(b => b.litBy === left));
    // (One of them right where it stands, at the foot of the cover.)
    Object.assign(low, { at: right.dir > 0 ? 3 : -2, up: 0, near: 0, burns: world.now + 3000 });
    if (!own) for (const b of lit) b.litBy = right;
    only(D, left);
    for (let k = 0; k < 40 && !left.fire; k++) { heldAt(D, right, left, 33); await world.frame(); }
    assert.equal(!!left.fire, !own);
  });
});

test('where the way along the ground is open nobody leaps up there, and whoever wanted to get up there without a step left goes along the ground', async () => {
  for (let k = 0; k < 3; k++) await fight(`open ${k}`, { supplies: 0, shots: 0, has: [0, 0, 1], leaps: 1, rush: 0, kinds: ['glass', 'stone'] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    left.has.fireball = 1;
    for (const b of right.cover.route(right.dir)) Object.assign(b, { there: false, since: 1 });
    D.ground.changed();
    beats(D, right);
    await world.until(() => D.beds.war()?.by === left, 500);
    if (k) D.beds.war().c = 0;
    await world.until(() => { if (right.state === 'up' && right.me.alpha === 1 && right.cover.bed) beats(D, right); return !right.cover.bed; }, 6000);
    assert.equal(all(D, 'leaps').length, 0);
  });
});

test('a fire ball is knocked back only by the blade as it is drawn, and goes for whoever has thrown it', async () => {
  let back = 0;
  for (let k = 0; k < 6; k++) await thrown(`back ${k}`, [0, 1, 0], async ({ world, D, left, right }, it) => {
    await world.until(() => D.beds.live() !== it || it.back, 1500);
    if (!it.back) return;
    back++;
    assert.deepEqual([it.to === left, right.f.hp, Math.sign(it.vx)], [true, 3, Math.sign(left.me.x - right.me.x)]);
    await world.until(() => D.beds.live() !== it, 1500);
    assert.equal(right.f.hp, 3);
    assert.equal(left.f.hp, all(D, 'over the ball').length ? 3 : 2);
  });
  assert.ok(back >= 5, `${back} of 6`);
  // From behind: it whirls round.
  let turned = 0;
  for (let k = 0; k < 5; k++) await thrown(`behind ${k}`, [0, 1, 0], async ({ world, D, right }, it) => {
    await world.until(() => { if (!it.told) { setShape(right.me, 'side', 'side', Math.sign(it.vx)); snapShape(right.me); } return D.beds.live() !== it || it.back; }, 1500);
    turned += it.back;
  });
  assert.ok(turned >= 4, `${turned} of 5`);
  // One that goes by well over its head, whatever its sword does.
  for (let k = 0; k < 3; k++) await thrown(`over its head ${k}`, [0, 1, 0], async ({ world, D, right }, it) => {
    let swung = false;
    await world.until(() => { if (D.beds.live() === it) Object.assign(it.prop, { up: 40 * right.s }), it.vy = 0; swung ||= right.f.doing === 'does something about the ball'; return D.beds.live() !== it; }, 3000);
    assert.deepEqual([swung, it.back, right.f.hp, all(D, 'knocked back').length], [true, false, 3, 0]);
  });
});

test('whoever hops over a fire ball keeps all its hits, and that ball goes on under it', async () => {
  let over = 0;
  for (let k = 0; k < 5; k++) await thrown(`over ${k}`, [1, 0, 0], async ({ world, D, right }, it) => {
    let past = false;
    await world.until(() => { if (D.beds.live() === it) past ||= (it.prop.x - right.me.x) * it.vx > 0; return D.beds.live() !== it; }, 2500);
    if (!past) return;
    over++;
    await world.play(300);
    assert.deepEqual([right.f.hp, all(D, 'hit by the ball').length, right.fire], [3, 0, null]);
  });
  assert.ok(over >= 4, `${over} of 5`);
});

test('a block in the way of a fire ball: it is there first, the ball takes it, and nobody is hit', async () => {
  let held = 0;
  for (let k = 0; k < 5; k++) await thrown(`block ${k}`, [0, 0, 1], async ({ world, D, right }, it) => {
    let own = null;
    await world.until(() => { own ??= [...D.beds.own].find(o => o.by === right && o.list[0].there) ?? null; return D.beds.live() !== it; }, 2500);
    if (!own) return;
    held++;
    assert.deepEqual([own.list[0].there, right.f.hp, right.fire, all(D, 'hit by the ball').length], [false, 3, null, 0]);
  });
  assert.ok(held >= 4, `${held} of 5`);
});

test('the leap: up from where the fire ball goes off, over the middle, down on the other one\'s cover, and it costs nothing', async () => {
  for (let k = 0; k < 4; k++) await fight(`leap ${k}`, { brings: ['jump'], back: [9000, 9000], kinds: ['stone', ['wool', 'obsidian', 'glass', 'hotdog'][k]] }, async run => {
    const { world, D, left, right } = run, { me } = left, s = left.s;
    await ready(run);
    left.has.fireball = 1;
    beats(D, right);
    const { hp } = left.f;
    await world.until(() => all(D, 'leaps').length, 9000);
    const from = { x: me.x, t: world.now }, up = [];
    await world.until(() => { up.push(D.ground.feet(me) / s); return !left.b.flung; }, 2500);
    const top = Math.max(...up), at = up.indexOf(top), tops = 27 + 21;
    assert.ok(top > tops - 4 && top < tops + 24, `${top} high`);
    assert.ok(up.slice(1, at).every((v, i) => v >= up[i]) && up.slice(at + 1).every((v, i) => v <= up[at + i]), 'one arc');
    assert.ok(world.now - from.t < 1500, `${world.now - from.t} ms`);
    assert.ok(Math.abs(me.x - from.x) > 3 * 9 * s, 'a long way');
    assert.ok(D.ground.feet(me) > 26 * s && Math.abs(me.x - bedAt(D, right)) < 9 * s, `${D.ground.feet(me) / s}`);
    assert.equal(left.f.hp, hp);
    await world.until(() => all(D, 'leapt').length, 500);
    assert.deepEqual([!!D.beds.live(), me.rotAround, left.b.flung], [false, 'feet', false]);
    // (A few small flames as it comes down, and that is all.)
    assert.deepEqual([all(D, 'singed').length, !!left.fire, left.b.quick], [1, true, 1]);
    const { length } = all(D, 'hurt');
    await world.until(() => !left.fire, 700);
    assert.deepEqual([all(D, 'hurt').length, all(D, 'burns').length], [length, 0]);
  }, k % 2 ? { screen: WINDOW, on: 'window' } : {});
});

test('come down on the head of the other one in the middle of its cover, as far in as anybody goes, it slides off that on this side', async () => {
  for (const who of ['left', 'right']) for (const [k, off] of [-3, -1.5, -0.3, 0].entries()) await fight(`on its head, ${who} ${k}`, { brings: [], kinds: ['wool', 'wool'] }, async run => {
    const { world, D } = run, q = run[who], o = q.foe, { me } = q, s = me.s, bed = () => bedAt(D, o);
    await ready(run);
    only(D, q); only(D, o);
    D.ground.puts(o.me, bed()); Object.assign(o.b, { vx: 0, vy: 0, air: false, stun: 0 });
    Object.assign(me, { x: bed() + off * q.dir * s, y: D.beds.place.base.geom().y - 50 * s, jump: 0, anchor: null, dest: null, moving: true });
    Object.assign(q.b, { air: true, vx: 30 * q.dir, vy: 0, stun: 0, side: 0, slips: q.dir });   // (on its way in, as it was up there with the other one moving under it)
    const t0 = world.now;
    await world.until(() => { D.ground.has(o.me.anchor?.ledge) && Object.assign(o.b, { vx: 0, go: 0 }); q.f.hp = o.f.hp = 3; return D.ground.feet(me) < 38 * s || world.now - t0 > 3000; }, 3500);
    assert.ok(world.now - t0 < 1300 && (me.x - bed()) * o.dir > 0, `${off}: ${world.now - t0} ms, at ${((me.x - bed()) / s).toFixed(1)}`);
  });
});

test('the leap onto a cover on which the other one stands: it comes down in time all the same, and both go on', async () => {
  for (let k = 0; k < 6; k++) await fight(`leap at it ${k}`, { brings: ['jump'], kinds: ['stone', ['wool', 'obsidian', 'glass'][k % 3]] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    left.has.fireball = 1;
    beats(D, right);
    await world.until(() => all(D, 'leaps').length, 9000);
    // (Up there it is, just before the other one gets there, a bit further in or out each time.)
    await world.until(() => left.b.vy < 0 || !left.b.flung, 2000);
    Object.assign(right, { state: 'up' }); Object.assign(right.me, { alpha: 1, sink: 0 });
    D.ground.puts(right.me, bedAt(D, right) + right.dir * (k % 3 - 1) * 4 * right.s); Object.assign(right.b, { on: true, vx: 0, vy: 0, air: false, stun: 0 });
    const t0 = world.now;
    await world.until(() => { right.f.hp = 3; return !D.beds.kit.rider; }, 4000);
    assert.ok(world.now - t0 < 2400, `${k}: ${world.now - t0} ms`);
    await world.until(() => !(left.me.jump > 0 && left.b.air), 2500);
  });
});

test('the last blow of all by a fire ball only when that end is free', async () => {
  for (const ends of [['row'], ['ball']]) await thrown(`last ${ends}`, [0, 0, 0], async ({ world, D, right }, it) => {
    right.cover.breaks(world.now); right.f.hp = 1;
    await world.until(() => D.beds.live() !== it, 2500);
    assert.deepEqual([right.f.hp, right.state], ends[0] === 'ball' ? [0, 'down'] : [1, 'up'], `${ends}`);
    if (ends[0] === 'ball') { await world.until(() => D.result, 9000); assert.equal(all(D, 'ends')[0].how, 'ball'); }
  }, { ends });
});

test('its own dynamite can be the end of whoever has put it there: without a bed, with one hit left, right beside it', async () => {
  for (const [ends, hp] of [[['blast'], 0], [['row'], 1]]) await fight(`its own ${ends}`, { brings: ['dynamite'], kinds: ['stone', 'wool'], ends, rush: 0 }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    left.has.dynamite = 1;
    beats(D, right);
    await world.until(() => D.beds.live()?.down, 15000);
    const it = D.beds.live();
    assert.ok(it.by === left);
    left.cover.breaks(world.now); left.f.hp = 1;
    it.burnt = CORD - 20;
    heldAt(D, right, left, 34.5);
    await world.until(() => D.beds.live() !== it, 200);
    assert.deepEqual([left.f.hp, left.state], hp ? [1, 'up'] : [0, 'down'], `${ends}`);
    if (!hp) { await world.until(() => D.result, 9000); assert.deepEqual([D.result.winner?.design.id, all(D, 'ends')[0].how], [right.me.design.id, 'blast']); }
  });
});

test('a hit while it is putting dynamite down puts that off, and whoever sees it in time goes for it', async t => {
  await fight('put off', { brings: ['dynamite'], kinds: ['stone', 'wool'], rush: 0 }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    left.has.dynamite = 1; right.has.dynamite = 0;
    beats(D, right);
    await world.until(() => left.f.doing === 'puts dynamite there' && left.hand?.name === 'dynamite', 9000);
    D.beds.hurts(left, 1, { x: left.me.x, y: left.me.y - 20 }, 'ball', [right.dir * 40, 50]);
    await world.play(48);
    assert.deepEqual([left.hand, left.has.dynamite, all(D, 'dynamite').length, all(D, 'put off').length, !!D.beds.live()], ['sword', 1, 0, 1, false]);
    await world.until(() => all(D, 'dynamite').length, 25000);
  });
  // (lets: 1, it never sees it in time. With 0 it does where it can: not in the middle of something else, and not when that is thrown at once.)
  const puts = [0, 0], goes = [0, 0], lies = [0, 0];
  for (const lets of [0, 1]) for (let k = 0; k < 16; k++) await fight(`goes for it ${k}`, { supplies: 0, shots: 0, has: [0, 1, 0], puts: 1, lets, rides: 0, rush: 1, kinds: ['wool', 'hotdog'] }, async run => {
    const { world, D, left, right } = run;
    await world.until(() => all(D, 'rush').length || D.result, 12000);
    const W = D.beds.war(), q = W?.by;
    if (!q) return;
    // (On its way past the other one it has got to that one's side, with dynamite.)
    Object.assign(q.has, { dynamite: 1 }); W.dynamite = true; W.rush = false; q.foe.next = world.now + 6000;
    heldAt(D, q.foe, q, 80); heldAt(D, q.foe, q.foe, 118);
    for (const { f } of [left, right]) if (f.act) f.act.cut = true;
    let put = false, seen = false;
    const end = world.now + 6000;
    await world.until(() => { put ||= q.f.doing === 'puts dynamite there'; seen ||= put && q.foe.f.doing === 'goes for whoever does that'; return seen || !D.beds.war() || all(D, 'dynamite').length || world.now > end; }, 7000);
    puts[lets] += put; goes[lets] += seen; lies[lets] += all(D, 'dynamite').length;
  }, { ids: [skins[k % 4].id, skins[k % 4 + 1].id] });
  const says = `goes for it in ${goes} of ${puts}, it lies there in ${lies}`;
  assert.ok(Math.min(...puts) >= 10, says);
  assert.ok(goes[0] >= 0.3 * puts[0] && goes[1] === 0 && lies[1] >= 0.75 * puts[1], says);
  t.diagnostic(says);
});

test('up on the first step of a cover, the other one right in front of it: whoever has dynamite puts it down all the same', async () => {
  for (let k = 0; k < 3; k++) await fight(`from the step ${k}`, { brings: ['dynamite'], kinds: ['stone', k ? 'obsidian' : 'wool'], rush: 0 }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    left.has.dynamite = 1; right.has.dynamite = 0;
    beats(D, right);
    await world.until(() => left.f.doing === 'puts dynamite there', 9000);
    heldAt(D, right, left, 22);
    assert.ok(D.ground.feet(left.me) > 8 * right.s, 'it stands on a step');
    let ms = 0;
    await world.until(() => { ms += 16; if (right.state === 'up' && right.me.alpha === 1) heldAt(D, right, right, 33); if (!all(D, 'dynamite').length) heldAt(D, right, left, 22); return all(D, 'dynamite').length || ms > 2500; }, 3000);
    assert.ok(ms < 2500, `${ms} ms`);
  });
});

test('as a cord burns the two never have the same in mind', async () => {
  const seen = {};
  for (let k = 0; k < 8; k++) await fight(`two ways ${k}`, { brings: ['dynamite'], late: 0, kinds: ['wool', 'hotdog'] }, async ({ world, D }) => {
    let it = null;
    await world.until(() => { it = D.beds.live(); return it?.plans?.size === 2 || D.result; }, 60000);
    if (!it?.plans) return;
    const [a, b] = [...it.plans.values()];
    assert.notEqual(a, b);
    for (const how of [a, b]) seen[how] = true;
  }, { ids: [skins[k % 6].id, skins[(k + 1) % 6].id] });
  assert.ok(Object.keys(seen).length >= 3, Object.keys(seen).join());
});

test('no room for two on one step of a cover: whoever is further out goes on down from it', async () => {
  await fight('one step', { brings: [] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    heldAt(D, right, right, 16); heldAt(D, right, left, 17.5);
    assert.equal(D.ground.feet(left.me), D.ground.feet(right.me));
    let ms = 0;
    for (const lap = () => Math.abs(left.me.x - right.me.x) < 5.3 * left.s && Math.abs(D.ground.feet(left.me) - D.ground.feet(right.me)) < 10 * left.s; lap() && ms < 1000; ms += 16) await world.frame();
    assert.ok(ms < 220, `${ms} ms`);
  });
});
