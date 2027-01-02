// The player skins' armor (engine/abilities/playerarmor*.js): on and off, cut short at any moment, on
// every skin, in little room, and what it does while it's worn.
//   node --test tools/playerarmor.test.mjs             RUNS=100 before it for more random runs (20 by default)

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStage, crooked, props, cast, ability, loadAbilities, env, hooks } from './lib/pretend-stage.mjs';
import { testDesign } from './skin/test-design.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const { SETS } = await import('../engine/abilities/playerarmorsets.js');
const { dress, undress, ownSet } = await import('../engine/abilities/playerarmor.js');
const { moonStep, LIVES } = await import('../engine/abilities/playerarmorlives.js');
const { hatAbove, heightOf, drawCompanion, holdIdle } = await import('../engine/companion.js');
const { findSpots } = await import('../engine/acts.js'), { idleFitsRoom } = await import('../engine/idle-room.js');
const { applySettings, settingsOf } = await import('../engine/settings.js');
const { wardrobe, wornNow } = await import('../engine/outfits.js');
const { duel } = await import('../engine/fights.js');
// (In its duels it has nothing else along: tools/skins-extras.test.mjs.)
(await import('../engine/abilities/playerextras.js')).DRAWN.id = null;
const { aliveLoop } = await import('../engine/acts.js');

const skins = Object.keys(TEST_SKINS).map(testDesign);
await loadAbilities(Object.fromEntries(skins.map(d => [d.id, d])));
const armor = ability('playerarmor');
const wears = me => { const { on } = wornNow(me, me.look.wear, 1).own?.state || {}; return on ? SETS.find(s => s.id === (me.over?.key ?? me.outfit.body)).pieces.filter(p => on(p.id)).map(p => p.id) : []; };

// Runs script(g) of one of the skins until it's at rest again; cut(stage, me) happens once, `at` ms in.
async function play(script, { design = skins[0], set = SETS[0], at = Infinity, cut, s = 3, skin, worn = false, ground = { x1: 20, x2: 160, rise: 40 }, x = 80, seed = at, name = set.id } = {}) {
  const stage = makeStage({ seed, s, windows: [{ id: 'w', ...ground }] }), t0 = stage.now();
  try {
    const me = stage.add(design, 'w', x, { skin });
    if (worn) me.over = { key: set.id };
    stage.run(me, g => script(g, set));
    let calm = 0;
    const what = `${name} on ${design.id} cut at ${Math.round(at)}`;
    const over = await stage.play(40000, () => {
      const el = stage.now() - t0;
      if (cut && el > at) { cut(stage, me); cut = null; }
      calm = me.busy || me.held ? 0 : calm || el;
      return calm && el > calm + 3500;                       // (time for what fell off to go)
    });
    assert.ok(over, `${what}: ends`);
    if (stage.errors.length) throw stage.errors[0];
    assert.deepEqual([...props].map(p => p.kind), [], `${what}: nothing left behind`);
    assert.deepEqual(crooked(me), [], `${what}: stands straight`);
    return { me, on: wears(me), ms: calm, over: me.over };
  } finally { stage.done(); }
}
const drop = (stage, me) => { stage.pickUp(me); setImmediate(() => stage.letGo(me)); };
const stop = (stage, me) => stage.run(me, async () => {});
const gone = stage => { stage.wins.length = 0; };
const suit = (stage, me) => applySettings(me, { outfit: { body: 'suit' } });

for (const set of SETS) {
  test(`${set.id}: goes on piece by piece and stays on, and comes off again`, async () => {
    const on = await play(dress, { set });
    assert.deepEqual(on.on, set.pieces.map(p => p.id));
    assert.ok(on.ms < 18000 && on.over.until > 0);
    wornNow(on.me, on.me.look.wear, on.over.until + 360001);
    assert.equal(on.me.over, null);
    const off = await play(undress, { set, worn: true });
    assert.equal(off.over, null);
  });
  test(set.id + ' expires after an interrupted pose', async () => {
    const stage = makeStage({ s: 3, seed: set.id });
    try {
      const me = stage.add(skins[0], 'floor', 150);
      stage.run(me, g => dress(g, set));
      assert.ok(await stage.play(20000, () => me.over && !me.over.on));
      stop(stage, me);
      await stage.play(500, () => !me.busy);
      assert.ok(me.over?.until > stage.now());
      wornNow(me, me.look.wear, me.over.until + 360001);
      assert.equal(me.over, null);
    } finally { stage.done(); }
  });
  test(`${set.id}: cut short, it's all on or all off`, async () => {
    const cuts = [drop, stop, gone];
    for (let at = 300, k = 0; at < 13000; at += 1150, k++) {
      const { on, over } = await play(dress, { set, at, cut: cuts[k % 3] });
      assert.ok(over ? on.length === set.pieces.length : !on.length, `at ${at}: ${on}`);
      if (over) assert.ok(over.until > 0, `no expiry at ${at}`);
    }
    for (const at of [500, 1500, 2100]) await play(undress, { set, worn: true, at, cut: cuts[Math.round(at / 500) % 3] });
  });
}

test('random skins, sizes, colors and cuts', async () => {
  const runs = Number(process.env.RUNS) || 20;
  let r = 12345; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647, one = list => list[Math.floor(rnd() * list.length)];
  for (let i = 0; i < runs; i++) {
    const wide = one([20, 26, 60, 200]), x1 = one([0, 40, 298 - wide]);
    await play(rnd() < 0.7 ? dress : undress, { design: one(skins), set: one(SETS), s: one([2, 3, 4, 5, 7]), skin: one([undefined, 'gold', 'rainbow']), worn: true, seed: i,
      ground: { x1, x2: x1 + wide, rise: one([10, 40, 90]) }, x: x1 + 10 + rnd() * (wide - 20), ...(rnd() < 0.8 ? { at: rnd() * 13000, cut: one([drop, stop, gone]) } : {}), name: `run ${i}` });
  }
});

test('asked twice it puts it on and takes it off; without room above it leaves it', async () => {
  const twice = await play(async g => { await armor.idle(g); assert.ok(g.me.over); g.me.idle = false; await armor.idle(g); });
  assert.equal(twice.over, null);
  const low = await play(async g => { const ledge = g.me.anchor.ledge, geom = ledge.geom; g.me.anchor.ledge = { ...ledge, geom: () => ({ ...geom(), room: 20 * g.me.s }) }; await armor.idle(g); assert.ok(!g.me.over); });
  assert.ok(!low.over);
});

test('a player keeps its antlers on screen when it goes to either end of a window', () => {
  for (const s of [2, 3, 6]) {
    const stage = makeStage({ s, w: 300, windows: [{ id: 'w', x1: 0, x2: 300, rise: 60 }] });
    try {
      const me = stage.add(testDesign('gardener'), 'w', 150);
      for (const over of [null, { key: 'thornarmor' }, null]) {
        me.over = over;
        for (const x of [0, env.W]) {
          const [at] = findSpots(me, { only: 'edge', near: { x, y: me.y } });
          stage.stand(me, { ...at.spot, rest: 'stand' });
          drawCompanion(me, stage.now());
          assert.equal(Math.abs(x - me.x), (over ? 11 : 9) * s);
          assert.ok(me.bbox.l >= 0 && me.bbox.r <= env.W, JSON.stringify(me.bbox));
        }
      }
    } finally { stage.done(); }
  }
});

test('it needs room for its helmet, a hat takes the helmet\'s place, and other clothes take it off', () => {
  const stage = makeStage({ s: 3 }), me = stage.add(skins[0], 'floor', 60), plain = heightOf(me);
  me.over = { key: 'moonarmor' };
  assert.equal(heightOf(me), plain + SETS[0].high * me.s);
  applySettings(me, { outfit: { head: 'nightcap' } });
  assert.ok(!wears(me).includes('helmet') && wears(me).includes('chest'));
  assert.deepEqual(settingsOf(me).outfit, { body: 'none', head: 'nightcap' }, 'what it puts on itself is no setting');
  applySettings(me, { outfit: { body: 'suit' } });
  assert.equal(me.over, null);
  applySettings(me, { outfit: { body: 'lionarmor' } });
  assert.equal(wears(me).length, 5);
  assert.equal(hatAbove(me), 8);
  const other = { ...skins[0], clothes: undefined };
  assert.ok(!('lionarmor' in wardrobe(other, 'body')));
  const plainOne = stage.add(other, 'floor', 90);
  applySettings(plainOne, { outfit: { body: 'lionarmor' } });
  assert.equal(plainOne.outfit.body, 'none');
  stage.done();
});

test('other clothes chosen in the middle of it: it ends there, without an error', async () => {
  for (const [script, ms] of [[dress, 10000], [undress, 2600]]) for (let at = 200; at < ms; at += ms / 7) {
    const { over, me } = await play(script, { set: SETS[Math.round(at / (ms / 7)) % 3], worn: script === undress, at, cut: suit, name: `${script.name}, new clothes` });
    assert.ok(!over && me.outfit.body === 'suit', `${script.name} at ${Math.round(at)}: ${me.outfit.body}, ${over?.key}`);
  }
});

test('its looks: the lion\'s one open eye, and flowers that shut at night and grow where it stood', async () => {
  const stage = makeStage({ s: 3 }), a = stage.add(skins[0], 'floor', 60), b = stage.add(skins[1], 'floor', 150), now = stage.now();
  const shows = (me, id) => LIVES[id].as(me, now).show;
  a.over = { key: 'thornarmor' }; b.over = { key: 'lionarmor' };
  assert.ok(shows(a, 'thornarmor').includes('open3') && shows(null, 'thornarmor').includes('open3'));
  a.pose.eyes = b.pose.eyes = 'sleep';
  assert.ok(shows(a, 'thornarmor').includes('shut1') && !shows(a, 'thornarmor').includes('open'));
  assert.ok(shows(b, 'lionarmor').includes('watch'));
  a.pose.eyes = b.pose.eyes = 'center';
  let most = 0;
  await stage.play(60000, () => { most = Math.max(most, [...props].filter(q => q.kind === 'thornflower').length); return stage.now() > now + 24000; });
  if (stage.errors.length) throw stage.errors[0];
  assert.equal(most, 1);
  await stage.play(60000, () => stage.now() > now + 33000);
  assert.ok(![...props].some(q => q.kind === 'thornflower'), 'and it folds up again');
  stage.done();
});

test('a duel knocks it off, and the winner gets it back', async () => {
  const stage = makeStage({ s: 3, seed: 'duel 1' }), a = stage.add(skins[0], 'floor', 100), b = stage.add(skins[1], 'floor', 140);
  let least = 9;
  a.over = { key: 'moonarmor' }; b.over = { key: 'lionarmor' };
  await Promise.all([stage.run(a, async () => {}), stage.run(b, async () => {})]);
  let done = false;
  (await import('../engine/acts.js')).hooks.playWith(a, [b], async gs => { await duel(gs[0], gs[1], { hits: [3, 3] }); done = true; });
  let after = 0;
  await stage.play(90000, () => { if (!done) least = Math.min(least, wears(a).length + (a.over ? 0 : 9), wears(b).length + (b.over ? 0 : 9)); else after ||= stage.now(); return after && stage.now() > after + 6000; });
  if (stage.errors.length) throw stage.errors[0];
  assert.ok(done && least < 5, `fewest pieces on: ${least}`);
  const both = [a, b].filter(me => me.over);
  assert.equal(both.length, 1, 'the one that lost has lost it');
  assert.equal(wears(both[0]).length, SETS.find(s => s.id === both[0].over.key).pieces.length);
  stage.done();
});

test('the moon on the helmet is the real one', () => {
  const on = (...day) => moonStep(Date.UTC(...day));
  assert.equal(on(2026, 0, 3, 10), 4);        // a full moon
  assert.equal(on(2026, 7, 12, 18), 0);       // an eclipse of the sun
  assert.equal(on(2025, 8, 7, 18), 4);        // an eclipse of the moon
  assert.equal(on(2024, 3, 8, 18), 0);        // an eclipse of the sun
  assert.equal(on(2026, 0, 10, 16), 6);       // its last quarter
});

test('every skin has one of its own, always the same', () => {
  for (const d of skins) assert.equal(ownSet(d), ownSet({ ...d }));
  console.log(skins.map(d => `${d.id}: ${ownSet(d).id}`).join(', '));
});

test('other armor chosen in the middle of a duel: that one loses its pieces from then on', async () => {
  const stage = makeStage({ s: 3, seed: 'duel, changed' }), a = stage.add(skins[0], 'floor', 100), b = stage.add(skins[1], 'floor', 140);
  a.over = { key: 'moonarmor' }; b.over = { key: 'moonarmor' };
  await Promise.all([stage.run(a, async () => {}), stage.run(b, async () => {})]);
  let done = false, changed = null, after = 0;
  hooks.playWith(a, [b], async gs => { await duel(gs[0], gs[1], { hits: [4, 4] }); done = true; });
  await stage.play(90000, () => {
    const hurt = [a, b].find(me => !done && me.over && wears(me).length < SETS.find(q => q.id === 'moonarmor').pieces.length);
    if (hurt && !changed) { changed = hurt; hurt.over = { key: 'thornarmor' }; }
    if (done) after ||= stage.now();
    return after && stage.now() > after + 6000;
  });
  if (stage.errors.length) throw stage.errors[0];
  assert.ok(done && changed, 'it was hit, and changed its armor');
  stage.done();
});

test('its own armor stays on for a minute or so, and comes off before it does anything else of its own', async () => {
  const wore = [];
  for (let n = 0; n < 5; n++) {
    const stage = makeStage({ s: 3, seed: `a day in armor, ${n}` }), me = stage.add(skins[n % skins.length], 'floor', 400);
    me.does = Object.fromEntries(['playerhide', 'playerpillows', 'playerrace'].map(id => [id, false]));   // (nobody else is here)
    let on = 0, off = 0, live = false;
    stage.run(me, dress);
    await stage.play(240000, () => {
      if (!live && me.over?.until) { live = true; on = stage.now(); stage.run(me, g => aliveLoop(g, { alive: () => true, chatOpen: () => false, idleFor: () => 0, wakeUp: () => true })); }
      if (live && !me.over) off ||= stage.now();
      return off > 0;
    });
    if (stage.errors.length) throw stage.errors[0];
    assert.ok(on && off, `${me.design.id}: on, and off again`);
    wore.push(Math.round((off - on) / 1000));
    stage.done();
  }
  console.log(`worn for ${wore.join(', ')} s`);
  assert.ok(Math.min(...wore) >= 45 && Math.max(...wore) <= 180, `${wore}`);
  assert.ok(wore.filter(s => s <= 120).length >= 4, `mostly not much longer than it means to: ${wore}`);
});

test('right at the side of the screen it still comes off as soon as it is time, though nothing else as wide is begun there', () => {
  const stage = makeStage({ s: 3 });
  for (const x of [12, 288]) {
    const me = stage.add(skins[0], 'floor', x);
    me.over = { key: 'moonarmor', until: stage.now() + 1000 };
    assert.equal(idleFitsRoom(me, 'playerarmor'), false, `at ${x}: not its time yet`);
    me.over.until = stage.now() - 1;
    assert.equal(idleFitsRoom(me, 'playerarmor'), true, `at ${x}: it is time`);
  }
  stage.done();
});

test('with everything at rest nothing grows where it stands', async () => {
  const stage = makeStage({ s: 3, seed: 'still' }), me = stage.add(skins[0], 'floor', 100);
  me.over = { key: 'thornarmor' };
  const flowers = async () => { let seen = false; await stage.play(70000, () => { seen ||= [...props].some(p => p.kind === 'thornflower'); return false; }); return seen; };
  holdIdle(true);
  try { assert.equal(await flowers(), false); } finally { holdIdle(false); }
  assert.equal(await flowers(), true, 'otherwise they do');
  stage.done();
});

test('saved clothes that are no name of any are none', () => {
  const me = makeStage({ s: 3 }).add(skins[0], 'floor', 100), body = { toString: null };
  for (const what of [['moonarmor'], body, 7, 'constructor', null]) {
    applySettings(me, { outfit: { body: what, head: what } });
    assert.deepEqual(me.outfit, { body: 'none', head: 'none' });
  }
  applySettings(me, { outfit: { body: 'moonarmor' } });
  assert.equal(me.outfit.body, 'moonarmor');
});

const { duelBegins, duelEnds } = await import('../engine/duel.js');
for (const set of SETS) test(set.id + ' celebrates only a win', () => {
  const stage = makeStage({ s: 3 }), a = stage.add(skins[0], 'floor', 100), b = stage.add(skins[1], 'floor', 160);
  const life = LIVES[set.id], won = life.won, cheers = [];
  life.won = me => cheers.push(me);
  try {
    for (const result of [{ off: true }, { draw: true }, { peace: true }, { winner: b, loser: a }]) {
      const match = { live: () => true, f: new Map([a, b].map(o => [o, { hp: 3, max: 3 }])) };
      duelBegins(match);
      try {
        for (const me of [a, b]) { me.over = { key: set.id }; wears(me); }
        match.result = result;
      } finally { duelEnds(match); }
      for (const me of [a, b]) wornNow(me, me.look.wear, 2000);
      assert.equal(cheers.length, result.winner ? 1 : 0);
    }
    assert.equal(cheers[0], b);
  } finally { life.won = won; stage.done(); }
});

test('blooming stops when the wearer leaves', async () => {
  const stage = makeStage({ s: 3, seed: 'bloom' });
  try {
    const me = stage.add(skins[0], 'floor', 150);
    me.over = { key: 'thornarmor' };
    stage.run(me, g => LIVES.thornarmor.pose(g));
    const flowers = () => [...props].filter(p => p.kind === 'thornflower');
    assert.ok(await stage.play(2000, () => flowers().length > 0));
    stage.leave(me);
    const first = new Set(flowers());
    assert.ok(!await stage.play(1000, () => flowers().some(p => !first.has(p))));
  } finally { stage.done(); }
});
