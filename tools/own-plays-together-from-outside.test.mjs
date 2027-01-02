// Animations somebody made for companions of ours come, go, are changed, get other names, are picked and taken out, and throw,
// while the companion is busy with something else: in a duel, with others, on a visit, in the hand, asleep, at home, on its way
// off the screen, with another design on its way, or when the runtime ends. Nothing of that ends because of it (runtime/README.md,
// "Skins and animations somebody made for a companion"), and no picture stays on.
//   node --test tools/own-plays-together-from-outside.test.mjs        (SEEDS=20 for more of each)
import { WIDE, isSwitched, marked, markedMoments, picksOf, read, renamed, stand } from './lib/marked-plays.mjs';   // (first: it brings what the engine needs of a page)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnBabies, hooks } from '../engine/acts.js';
import { clockNow } from '../engine/clock.js';
import { tick, wait } from '../engine/core.js';
import { duelOn } from '../engine/duel.js';
import { travelTo } from '../engine/travel.js';
import { FLOOR } from '../engine/world.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { leaningOf } from './lib/our-plays.mjs';

const SEEDS = Number(process.env.SEEDS ?? 4), FLOOR_Y = 794;
const all = files => Object.values(files);
const give = (live, id, files, plays = picksOf(files)) => { live.runtime.setOwn(id, { animations: all(files) }); live.runtime.setCompanion(id, { plays }); };

// One after the other, by chance: what can become of the files and settings of `id`. do() makes the next thing happen, throwing
// ones only with `throws`. here: { moment: version } of those that can be seen now; whole(): nothing is broken any more.
function changes(live, id, seed, { throws = true } = {}) {
  const random = randomFrom(seedOf(`${id} ${seed}`)), one = list => list[Math.floor(random() * list.length)], versions = [1, 2, 3].map(version => markedMoments(read(id), version)), moments = Object.keys(versions[0]);
  const now = { ...versions[0] }, at = Object.fromEntries(moments.map(as => [as, 1])), mends = [], broken = new Set();
  let plays = picksOf(now), names = 0, thrown = 0;
  const set = () => { live.runtime.setOwn(id, { animations: all(now) }); }, did = [];
  set(); live.runtime.setCompanion(id, { plays });
  const ways = {
    goes: as => { delete now[as]; broken.delete(as); set(); },
    comes: as => { if (!now[as]) { now[as] = versions[at[as] - 1][as]; set(); } },
    changes: as => { if (now[as]) { at[as] = at[as] % 3 + 1; now[as] = versions[at[as] - 1][as]; broken.delete(as); set(); } },
    'gets another name': as => { if (now[as]) { now[as] = renamed(now[as], `Name ${++names}`); broken.delete(as); set(); } },
    'isn\'t picked': as => { const { [as]: out, ...rest } = plays; plays = rest; live.runtime.setCompanion(id, { plays }); },
    'is picked': as => { if (!isSwitched(as)) { plays = { ...plays, [as]: versions[0][as].play.id }; live.runtime.setCompanion(id, { plays }); } },
    'is switched': as => { live.runtime.setCompanion(id, { does: one([{}, { [`${id}.${versions[0][one(['idle', 'dance'])].play.id}`]: false }]) }); },
    throws: as => {
      const play = live.all[id]?.design.plays?.find(play => play.as === as);
      if (!throws || !play || broken.has(as)) return;
      broken.add(as); thrown++; mends.push(live.broken(id, play.id, one(['asked', 'drawn'])));
    },
  };
  return { did, get thrown() { return thrown; }, moments, files: () => now, plays: () => plays,
    do(way = one(Object.keys(ways)), as = one(moments)) { did.push(`${as} ${way}`); ways[way](as); },
    // The marks that nobody can see now: of what isn't here, in this version, or not picked.
    stale: seen => seen.filter(mark => { const [as, which] = mark.split(' '); return !now[as] || Number(which.split('.')[0]) !== at[as] || (!isSwitched(as) && !plays[as]); }),
    whole() { for (const mend of mends) mend(); } };
}
// Nobody was lost, nothing but the broken animations threw, and each stands somewhere with no picture on.
async function atLast(live, list, storms, what) {
  const { all: here, runtime, step } = live;
  for (const storm of storms) storm.whole();
  assert.ok(await live.until(() => list.every(id => here[id].idle && !here[id].held), 6000), `${what}: they come to rest: ${list.map(id => [id, here[id].idle, here[id].gen])}`);
  await step(10);
  assert.deepEqual([live.failed(), live.seen()], [[], []], what);
  assert.ok(live.errors.length <= storms.reduce((sum, { thrown }) => sum + thrown, 0) && live.errors.every(error => /^Error: broken when/.test(String(error))), `${what}: ${live.errors.map(error => error?.stack ?? error)}`);
  for (const id of list) {
    const me = here[id];
    assert.ok(live.cast.includes(me) && me.anchor && me.x > 0 && me.x < WIDE && me.y <= FLOOR_Y + 1 && me.alpha === 1 && !me.sleeping && !me.moving, `${what}: ${live.looksLike(me)}`);
    // Its own size, as one has it that comes to the same place.
    runtime.commands.run(me, g => wait(700, g));
    await step(40);
    const { shape, view } = JSON.parse(live.looksLike(me)), { shapes } = me;
    if (me.anchor.rest === 'stand') assert.deepEqual([shape, view], [{ ...shapes.normal }, 'front'], `${what}: ${id}`);
  }
}
const forSeeds = async run => { for (let seed = 1; seed <= SEEDS; seed++) await run(seed, `seed ${seed}`); };
const throwing = { throws: true };

// ---------- in a duel ----------
// (Bit, Clawd and the snowman have an attack of several moves, and keep those in a duel: engine/fights.js. So each is with one that has a single one.)
for (const [one, other] of [['bit', 'duck'], ['bee', 'terminal'], ['snowman', 'cactus'], ['clawd', 'chrome']]) test(`${one} and ${other} in a duel: it comes to its own end, whatever becomes of the animations of either of them`, async () => { const blows = new Set(), fight = (seed, what = `seed ${seed}`) => stand([one, other], async (live, A, B) => {
  const { runtime, step } = live, storms = [one, other].map(id => changes(live, id, seed)), random = randomFrom(seedOf(`duel ${seed}`));
  await step(seed);
  runtime.commands.startDuel(seed % 2 ? A : B, seed % 2 ? B : A);
  assert.ok(await live.until(() => duelOn()), what);
  const duel = duelOn(), gens = [A.gen, B.gen];
  for (let i = 0; i < 6000 && duelOn() === duel; i++) {
    if (random() < 0.12) storms[Math.floor(random() * 2)].do();
    await step();
    for (const mark of live.seen()) blows.add(mark.split(' ')[0]);
    if (duelOn() === duel) assert.deepEqual([A.gen, B.gen], gens, `${what}, frame ${i}: ${storms.map(({ did }) => did.slice(-4))}`);
  }
  assert.ok(duel.over && !duel.result?.off, `${what}: it was decided: ${JSON.stringify(duel.result && Object.keys(duel.result))}`);
  await atLast(live, [one, other], storms, what);
}, throwing);
await forSeeds(fight);
// (One with a single attack of its own keeps that for a special moment: not in every duel.)
for (let seed = SEEDS + 1; !blows.has('attack') && seed <= SEEDS + 12; seed++) await fight(seed);
assert.ok(blows.has('attack'), `they fought in their pictures, too: ${[...blows]}`); });

// (A file may take 10 s for its attack.)
test('in a duel a long attack somebody made plays to its end, and hits or is dodged at its own time', () => stand(['dog', 'duck'], async (live, dog, duck) => {
  const files = markedMoments(read('dog')), { play } = files.attack, times = [5000, 5000];
  files.attack = { ...files.attack, play: { ...play, hit: 1, pictures: play.pictures.map((picture, i) => ({ ...picture, ms: times[i] })) } };
  give(live, 'dog', files);
  // (Which picture is on: one that stays isn't painted anew in every frame.)
  const pictureOn = () => (dog.pose.variant?.startsWith(play.id) ? Number(dog.pose.variant.split('-').at(-1)) : null), seen = [];
  // second: how long after its first picture its second one came, which is when it hits. (Then it may be over before its time: the other has
  // hit it or attacks as well, or the duel is decided.)
  const whole = one => one.to - one.from > 9800, isEnough = () => seen.filter(one => one.second).length > 2 && seen.some(whole) && seen.some(one => one.dodged !== null);
  for (let i = 0; i < 24 && !isEnough(); i++) {
    assert.ok(await live.until(() => dog.idle && duck.idle, 3000));
    live.runtime.commands.startDuel(dog, duck);
    assert.ok(await live.until(() => duelOn()));
    const duel = duelOn(), its = duel.f.get(dog), other = duel.f.get(duck);
    await live.until(() => {
      const on = pictureOn(), { attack } = its, now = clockNow();
      if (on !== null && attack) {
        let one = seen.find(({ of }) => of === attack);
        if (!one) seen.push(one = { of: attack, from: now, hp: its.hp, second: 0, hurt: false, dodged: null });
        Object.assign(one, { to: now, hurt: its.hp < one.hp });
        if (on === 1) one.second ||= now - one.from;
        if (other.dodging) one.dodged ??= now - one.from;
      }
      return duelOn() !== duel;
    }, 6000);
  }
  const said = seen.map(one => `second ${Math.round(one.second)}, over ${Math.round(one.to - one.from)}, dodged ${one.dodged && Math.round(one.dodged)}${one.hurt ? ', hit itself' : ''}`).join('; ');
  assert.ok(isEnough(), said);
  for (const { second, hurt, dodged } of seen) {
    assert.ok(second ? second > 4900 && second < 5100 : hurt, `its hit comes when it is drawn: ${said}`);
    assert.ok(dodged === null || dodged > 4000, `it is dodged when it hits: ${said}`);
  }
}));

test('in a duel one blow with a broken animation comes to nothing, and it goes on fighting its own way', () => stand(['dog', 'duck'], async (live, dog, duck) => {
  const files = markedMoments(read('dog'));
  give(live, 'dog', files);
  const whole = live.broken('dog', files.attack.play.id, 'drawn');
  // (Its own attack comes after a plain blow or two, and not in a duel it loses before that.)
  let duel, gen;
  for (let i = 0; i < 6 && !live.errors.length; i++) {
    assert.ok(await live.until(() => dog.idle && duck.idle, 3000));
    live.runtime.commands.startDuel(dog, duck);
    assert.ok(await live.until(() => duelOn()));
    [duel, gen] = [duelOn(), dog.gen];
    // Leave room for another exchange even if the dog's first special comes late.
    for (const fighter of duel.f.values()) fighter.hp = fighter.max = 12;
    await live.until(() => live.errors.length || duelOn() !== duel, 6000);
  }
  assert.ok(live.errors.length, 'it fights in its pictures');
  assert.deepEqual([live.rests('dog'), duelOn() === duel, dog.gen === gen, live.cast.includes(dog), live.failed()], [{ [files.attack.play.id]: 'wrong' }, true, true, true, []]);
  await live.step();
  assert.deepEqual(live.seen(), []);
  const its = duel.f.get(dog);
  let strikes = 0, was = its.attack;
  for (let i = 0; i < 6000 && duelOn() === duel; i++) { await live.step(); if (its.attack && its.attack !== was) strikes++; was = its.attack; assert.deepEqual(live.seen().filter(mark => mark.startsWith('attack')), []); }
  assert.ok(duel.over && !duel.result?.off && strikes > 0, `it strikes again: ${strikes}`);
  whole();
  await atLast(live, ['dog', 'duck'], [{ whole() {}, thrown: 1 }], 'after it');
}, throwing));

test('one that has turned evil goes on hunting, whatever becomes of its animations', () => forSeeds((seed, what) => stand(['bit', 'duck'], async (live, bit, duck) => {
  const storm = changes(live, 'bit', seed), random = randomFrom(seedOf(`evil ${seed}`));
  live.runtime.commands.turnEvil(bit);
  assert.ok(await live.until(() => bit.evil), what);
  for (let i = 0; i < 9000 && (bit.evil || !bit.idle); i++) {
    if (random() < 0.05) { const evil = !!bit.evil, { gen } = bit; storm.do(); assert.deepEqual([!!bit.evil, bit.gen], [evil, gen], `${what}: ${storm.did.at(-1)}`); }
    await live.step();
  }
  assert.ok(!bit.evil, `${what}: it is itself again`);
  await atLast(live, ['bit', 'duck'], [storm], what);
}, throwing)));

// ---------- with others ----------
test('several that walk and wait together: each has its own animation, one of them loses it or it throws, and the script goes on for all', () => forSeeds((seed, what) => stand(['bit', 'dog', 'duck'], async live => {
  const list = ['bit', 'dog', 'duck'], random = randomFrom(seedOf(`group ${seed}`)), storms = list.map(id => changes(live, id, seed)), done = [0, 0, 0], ways = [[200, 520], [700, 380], [1000, 640]];
  let over = null;
  live.runtime.commands.runGroup(list.map(id => live.all[id]), async tokens => {
    await Promise.all(tokens.map(async (g, i) => { for (const dx of ways[i]) { await travelTo({ ledge: FLOOR, dx, rest: 'stand' }, g, 'walk'); await wait(300, g); done[i]++; } }));
    over = tokens.map(({ me }) => Math.round(me.x));
  });
  await live.step();
  const gens = list.map(id => live.all[id].gen);
  for (let i = 0; i < 3000 && !over; i++) {
    if (random() < 0.15) storms[Math.floor(random() * 3)].do();
    await live.step();
    if (!over) assert.deepEqual(list.map(id => live.all[id].gen), gens, `${what}, frame ${i}: ${storms.map(({ did }) => did.slice(-3))}`);
  }
  assert.deepEqual([done, over], [[2, 2, 2], [520, 380, 640]], what);
  await atLast(live, list, storms, what);
}, throwing)));

test('one whose animation throws in a group is the only one that notices: the others\' pictures go on one after the other', async () => {
  const film = broken => stand(['bit', 'dog'], async (live, bit, dog) => {
    const [mine, its] = [markedMoments(read('bit')), markedMoments(read('dog'), 2)], seen = [];
    give(live, 'bit', mine); give(live, 'dog', its);
    let over = false, whole = () => {};
    live.runtime.commands.runGroup([bit, dog], async tokens => { await Promise.all(tokens.map((g, i) => travelTo({ ledge: FLOOR, dx: [240, 900][i], rest: 'stand' }, g, 'walk'))); over = true; });
    for (let i = 0; i < 1500 && !over; i++) {
      if (broken && i === 25) whole = live.broken('bit', mine.walk.play.id, broken);
      await live.step();
      seen.push(live.seen().filter(mark => mark.startsWith('walk 2')).join());
    }
    whole();
    assert.deepEqual([over, live.failed(), live.rests('dog'), live.errors.length], [true, [], {}, broken ? 1 : 0]);
    return seen.slice(0, 160);
  }, throwing);
  const quiet = await film(null);
  assert.ok(quiet.filter(Boolean).length > 60);
  for (const how of ['asked', 'drawn']) assert.deepEqual(await film(how), quiet, how);
});

test('a meeting that one of them began goes on for both', () => forSeeds((seed, what) => stand(['bit', 'duck'], async (live, bit, duck) => {
  const storms = ['bit', 'duck'].map(id => changes(live, id, seed)), turns = [0, 0], random = randomFrom(seedOf(`meeting ${seed}`));
  let over = false;
  live.runtime.commands.run(bit, async () => { hooks.playWith(bit, [duck], async tokens => { await Promise.all(tokens.map(async (g, i) => { for (; turns[i] < 150; turns[i]++) await tick(g); })); over = true; }); });
  for (let i = 0; i < 400 && !over; i++) { if (random() < 0.3) storms[i % 2].do(); await live.step(); }
  assert.deepEqual([over, turns], [true, [150, 150]], what);
  await atLast(live, ['bit', 'duck'], storms, what);
}, throwing)));

// ---------- on a visit, and in a Show me ----------
test('one that comes only for a Show me shows it to the end and leaves again, for each moment', async () => {
  for (const id of ['duck', 'bee', 'clawd']) for (const as of Object.keys(markedMoments(read(id))).filter(as => as !== 'walk')) for (const way of ['goes', 'changes', 'gets another name', 'throws']) await stand(['bit', id], async live => {
    const { runtime } = live;
    runtime.setOnScreen(id, false);
    const what = `${id}, ${as}, ${way}`;
    assert.ok(await live.until(() => !live.cast.includes(live.all[id])), what);
    const storm = changes(live, id, 1), it = live.begin(id, as, { name: storm.files()[as].play.id });
    assert.ok(await live.until(() => live.seen().some(mark => mark.startsWith(as)), 3000), `${what}: it plays`);
    storm.do(way, as);
    for (let i = 0; i < 3000 && !it.over; i++) { await live.step(); if (!storm.thrown) assert.deepEqual(storm.stale(live.seen()), [], what); }
    assert.deepEqual(it.answer, { played: true, reason: null }, what);
    assert.ok(await live.until(() => !live.cast.includes(live.all[id]), 3000), `${what}: it leaves`);
    assert.deepEqual([runtime.getOptions().companions, live.failed(), live.errors.length], [['bit'], [], storm.thrown], what);
    storm.whole();
  }, throwing);
});

test('another Show me goes on to its own end, whatever becomes of the animations meanwhile', () => forSeeds(async (seed, what) => {
  for (const key of ['dance.sway', 'clearscreen', 'lettertrain', 'near', 'nap', 'pests:glitch']) await stand(['terminal'], async (live, me) => {
    const storm = changes(live, 'terminal', seed), random = randomFrom(seedOf(`${key} ${seed}`)), it = live.begin('terminal', 'idle', { key });
    await live.step(2);
    const { gen } = me;
    for (let i = 0; i < 4000 && !it.over; i++) { if (random() < 0.1) { storm.do(); if (!it.over && !me.idle) assert.equal(me.gen, gen, `${what}, ${key}: ${storm.did.at(-1)}`); } await live.step(); }
    assert.deepEqual(it.answer, { played: true, reason: null }, `${what}, ${key}: ${storm.did}`);
    await atLast(live, ['terminal'], [storm], `${what}, ${key}`);
  }, throwing);
}));

// ---------- in the hand, asleep ----------
test('in the hand it stays there with no picture on, follows the pointer and falls when it is let go', () => forSeeds(async (seed, what) => {
  for (const id of ['bit', 'bee', 'snowman', 'clawd']) for (const as of [null, ...Object.keys(markedMoments(read(id)))]) await stand([id], async (live, me) => {
    const storm = changes(live, id, seed), says = `${what}, ${id}, ${as}`;
    if (as) { live.begin(id, as, { name: storm.files()[as].play.id, by: 300 }); assert.ok(await live.until(() => live.seen().length, 1500), says); await live.step(seed); }
    // Picked up in the middle of a picture, as high up as it is by now.
    const at = { x: me.x, y: me.y - me.jump - 5 * me.s, pointerId: 3, pointerType: 'mouse' };
    live.input({ ...at, type: 'move', pressed: false }); live.input({ ...at, type: 'down' });
    for (let i = 1; i <= 6; i++) { live.input({ ...at, type: 'move', x: at.x + 5 * i, y: at.y - 40 * i, pressed: true }); await live.step(); }
    assert.ok(await live.until(() => me.held, 60), `${says}: it is picked up`);
    await live.step(2);
    const { gen } = me;
    for (let i = 0; i < 60; i++) {
      if (i % 4 === 0) storm.do();
      live.input({ ...at, type: 'move', x: 300 + 8 * i, y: 300, pressed: true });
      await live.step();
      assert.deepEqual([me.held, me.gen, live.seen()], [true, gen, []], `${says}: ${storm.did.at(-1)}`);
    }
    assert.ok(Math.abs(me.x - (300 + 8 * 59)) < 40, `${says}: ${me.x}`);
    live.input({ ...at, type: 'up', x: 772, y: 300 });
    assert.ok(await live.until(() => !me.held && me.idle, 2000), says);
    assert.ok(Math.abs(me.x - 772) < 80, `${says}: falls at ${me.x}`);
    await atLast(live, [id], [storm], says);
  }, throwing);
}));

test('asleep its own way, it sleeps on in the same nap, whatever becomes of the animations, and wakes in its time', async () => {
  for (const id of ['bit', 'cactus', 'bee', 'terminal', 'clawd']) {
    // How long it sleeps when nothing happens.
    const nap = storm => stand([id], async (live, me) => {
      const files = markedMoments(read(id)), it = live.begin(id, 'sleep');
      assert.ok(await live.until(() => me.sleeping, 600), id);
      const { gen } = me, does = storm ? changes(live, id, storm) : null;
      let frames = 0;
      for (; me.sleeping && frames < 3000; frames++) { if (does && frames % 6 === 0) does.do(); await live.step(); assert.deepEqual([me.gen, live.seen()], [gen, []], `${id}: ${does?.did.at(-1)}`); }
      assert.ok(await live.until(() => it.over));
      assert.deepEqual(it.answer, { played: true, reason: null }, id);
      if (does) await atLast(live, [id], [does], id); else assert.ok(files);
      return frames;
    }, throwing);
    const quiet = await nap(0);
    for (let seed = 1; seed <= SEEDS; seed++) assert.ok(Math.abs(await nap(seed) - quiet) <= 3, `${id}, seed ${seed}`);
  }
});

// ---------- where it goes, and where it is put ----------
test('home and out again: nothing of it ends, and once it is out it plays what is picked then', () => forSeeds((seed, what) => stand(['duck'], async (live, duck) => {
  const storm = changes(live, 'duck', seed), random = randomFrom(seedOf(`home ${seed}`)), home = live.begin('duck', 'idle', { key: 'home' });
  for (let i = 0; i < 2000 && !home.over; i++) { if (random() < 0.1) storm.do(); await live.step(); }
  assert.deepEqual([home.answer, duck.atHome], [{ played: true, reason: null }, true], what);
  for (let i = 0; i < 40; i++) { storm.do(); await live.step(); assert.deepEqual([duck.atHome, live.seen()], [true, []], `${what}: ${storm.did.at(-1)}`); }
  const out = live.begin('duck', 'idle', { key: 'out' });
  for (let i = 0; i < 2000 && !out.over; i++) { if (random() < 0.1) storm.do(); await live.step(); }
  assert.deepEqual([out.answer, !!duck.atHome], [{ played: true, reason: null }, false], what);
  await atLast(live, ['duck'], [storm], what);
}, { ...throwing, home: { x: 850, doorX: 910, scale: 5 } })));

test('taken off the screen in the middle of a picture it is gone at once, and comes back as ever with what is here then', async () => {
  for (const id of ['dog', 'bee', 'clawd']) for (const as of Object.keys(markedMoments(read(id)))) for (const way of ['goes', 'changes', 'gets another name']) await stand([id, 'bit'], async (live, me) => {
    const what = `${id}, ${as}, ${way}`, storm = changes(live, id, 1), { id: name } = storm.files()[as].play, before = live.looksLike(me);
    live.begin(id, as, { name: storm.files()[as].play.id, by: 300 });
    assert.ok(await live.until(() => live.seen().length, 1500), what);
    await live.step(3);
    live.runtime.setOnScreen(id, false);
    storm.do(way, as);
    await live.step(12);
    assert.deepEqual([live.cast.includes(me), live.seen()], [false, []], what);
    live.runtime.setOnScreen(id, true);
    assert.ok(await live.until(() => me.idle && me.anchor, 1500), what);
    await live.step(8);
    assert.equal(live.looksLike(me), before, what);
    const it = live.begin(id, as, { name, by: 120 }), marks = new Set();
    for (let i = 0; i < 2500 && !it.over; i++) { await live.step(); for (const mark of live.seen()) marks.add(mark.split('.')[0]); }
    assert.deepEqual([...marks], way === 'goes' ? [] : [`${as} ${way === 'changes' ? 2 : 1}`], what);
  });
});

test('on its way over the side of the screen it leaves all the same', async () => {
  for (const way of ['goes', 'changes', 'gets another name', 'throws', 'isn\'t picked']) for (const at of [3, 20, 45]) await stand(['duck', 'bit'], async (live, duck) => {
    const storm = changes(live, 'duck', 1), what = `${way}, after ${at}`;
    let left;
    live.runtime.commands.leave('duck', duck.x > WIDE / 2 ? 'right' : 'left').then(point => { left = point; });
    await live.step(at);
    storm.do(way, 'walk');
    assert.ok(await live.until(() => left !== undefined, 3000), what);
    assert.ok(left && !live.cast.includes(duck), `${what}: ${JSON.stringify(left)}`);
    await live.step(3);
    assert.deepEqual([live.seen(), live.failed(), live.errors.length], [[], [], storm.thrown], what);
    storm.whole();
    // It comes in again over the other one.
    live.runtime.commands.enter('duck', { side: 'left', at: 0.5 });
    assert.ok(await live.until(() => live.cast.includes(duck) && duck.idle, 3000), what);
    await atLast(live, ['duck', 'bit'], [storm], what);
  }, throwing);
});

test('its window closes under it as it walks along, in the same frame as its animation goes or a while later: it falls and lives on', async () => {
  const window = { id: 'w', l: 200, t: 400, r: 900, b: 700, z: 5 }, surface = { id: 'w:top', ownerId: 'w', kind: 'edge', x1: 200, x2: 900, y: 400 };
  for (const id of ['dog', 'clawd']) for (const way of ['goes', 'changes', 'throws', 'gets another name']) for (const [first, later] of [[10, 0], [10, 4], [14, -4], [0, 0]]) await stand([id], async (live, me) => {
    const storm = changes(live, id, 1), what = `${id}, ${way}, ${first}, ${later}`;
    let end = null;
    live.runtime.commands.run(me, async g => { await travelTo({ ledge: me.anchor.ledge, dx: me.x < 550 ? 600 : 90, rest: 'stand' }, g, 'walk'); end = true; });
    for (let i = 0; i < 40; i++) {
      if (i === first) storm.do(way, 'walk');
      if (i === first + later) { live.screen.surfaces = []; live.screen.occluders = []; }
      await live.step();
    }
    assert.ok(await live.until(() => me.idle && me.anchor, 1500), what);
    assert.deepEqual([end, me.y], [null, FLOOR_Y], `${what}: it fell to the floor`);
    await atLast(live, [id], [storm], what);
  }, { ...throwing, surfaces: [surface], occluders: [window], options: { initialSpots: { [id]: { surfaceId: 'w:top', at: 0.3, rest: 'stand' } } } });
});

test('its window is moved while it walks along it, and its animation goes: it goes along and arrives', () => {
  const id = 'dog', place = (l, t) => [[{ id: 'w:top', ownerId: 'w', kind: 'edge', x1: l, x2: l + 700, y: t }], [{ id: 'w', l, t, r: l + 700, b: t + 200, z: 5 }]], [surfaces, occluders] = place(100, 400);
  return stand([id], async (live, me) => {
    const storm = changes(live, id, 1), { ledge } = me.anchor, it = { over: false };
    live.runtime.commands.run(me, async g => { await travelTo({ ledge, dx: 600, rest: 'stand' }, g, 'walk'); it.over = true; });
    for (let i = 0; i < 1500 && !it.over; i++) {
      if (i === 20) storm.do('goes', 'walk');
      if (i >= 15 && i < 40) [live.screen.surfaces, live.screen.occluders] = place(100 + (i - 14) * 6, 400 + (i - 14) * 4);
      await live.step();
      const top = ledge.geom();
      // (It follows the window a frame later. Where its animation goes, it turns for its own walk first, which takes 0.2 seconds.)
      assert.ok(Math.abs(me.y - top.y) <= (i >= 20 && i < 28 ? 4 * (i - 18) : 4) + 0.01 && me.x >= top.x1 && me.x <= top.x2, `frame ${i}: ${me.x} ${me.y} ${JSON.stringify(top)}`);
    }
    assert.ok(it.over && Math.abs(me.x - (ledge.geom().x1 + 600)) < 1.5, `${me.x}`);
  }, { surfaces, occluders, options: { initialSpots: { [id]: { surfaceId: 'w:top', at: 0.2, rest: 'stand' } } } });
});

// ---------- its little ones ----------
for (const id of ['duck', 'clawd']) test(`the little ones of ${id} live on beside it, whatever becomes of its animations`, () => forSeeds((seed, what) => stand([id], async (live, me) => {
  const storm = changes(live, id, seed), { runtime } = live;
  runtime.commands.run(me, spawnBabies);
  assert.ok(await live.until(() => me.idle && me.babies.length > 1, 600), what);
  const little = me.babies.map(({ c }) => c);
  live.begin(id, 'walk', { by: 300 });
  for (let i = 0; i < 300; i++) {
    if (i % 5 === 0) storm.do();
    await live.step();
    assert.ok(me.babies.every(({ c }) => c.design === me.design && c.look === me.look && !String(c.pose.variant ?? '').startsWith('my-')), `${what}: ${storm.did.at(-1)}`);
  }
  assert.deepEqual(me.babies.map(({ c }) => c), little, `${what}: all of them are here`);
  assert.ok(await live.until(() => !me.babies.length, 3000), `${what}: they leave in their time`);
  await atLast(live, [id], [storm], what);
}, { ...throwing, designs: { [id]: { ...read(id), babies: true } } })));

// ---------- its design ----------
test('another design comes in the middle of a picture: the files are laid into the new one, and the old pictures are gone', async () => {
  for (const id of ['bit', 'bee', 'clawd']) for (const as of Object.keys(markedMoments(read(id)))) await stand([id], async live => {
    const files = markedMoments(read(id)), second = markedMoments(read(id), 2), { runtime, all: here } = live, what = `${id}, ${as}`, next = { ...read(id), about: 'Drawn anew' };
    give(live, id, files);
    live.begin(id, as, { name: files[as].play.id, by: 300 });
    assert.ok(await live.until(() => live.seen().length, 1500), what);
    const old = here[id], on = runtime.replaceDesign(id, next);
    // While it is on its way, other files: they count for the one that is here, and for the next.
    runtime.setOwn(id, { animations: all(second) });
    await live.step();
    assert.deepEqual(live.seen().filter(mark => mark.includes(' 1.')), [], what);
    await live.until(() => here[id] !== old, 200);
    assert.equal(await on, true, what);
    assert.deepEqual([runtime.baseOf(id).about, runtime.getCompanion(id).plays], ['Drawn anew', picksOf(files)], what);
    assert.ok(await live.until(() => here[id].idle, 1500), what);
    await live.step(4);
    assert.deepEqual([live.seen(), live.rests(id)], [[], {}], what);
    const it = live.begin(id, as, { name: files[as].play.id, by: 120 }), marks = new Set();
    for (let i = 0; i < 2500 && !it.over; i++) { await live.step(); for (const mark of live.seen()) marks.add(mark.split('.')[0]); }
    assert.deepEqual([...marks], [`${as} 2`], what);
  });
});

test('redrawn into somebody else it rests, and plays again when the old drawing is back; removed and added again it has its files', () => stand(['bit', 'duck'], async live => {
  const files = markedMoments(read('bit')), { runtime, all: here } = live, seen = async as => { const it = live.begin('bit', as, { by: 100 }), marks = new Set(); for (let i = 0; i < 2500 && !it.over; i++) { await live.step(); for (const mark of live.seen()) marks.add(mark.split('.')[0]); } await live.until(() => here.bit.idle); return [...marks]; };
  give(live, 'bit', files);
  assert.equal(await runtime.replaceDesign('bit', { ...read('cactus'), id: 'bit' }), true);
  assert.deepEqual(Object.values(live.rests('bit')), all(files).map(() => 'redrawn'));
  assert.ok(here.bit.design === runtime.baseOf('bit') && await live.until(() => here.bit.idle));
  assert.deepEqual([await seen('walk'), await seen('sleep')], [[], []]);
  await runtime.replaceDesign('bit', read('bit'));
  assert.ok(await live.until(() => here.bit.idle));
  assert.deepEqual([live.rests('bit'), await seen('walk')], [{}, ['walk 1']]);
  runtime.removeDesign('bit');
  assert.deepEqual([runtime.baseOf('bit'), here.bit], [null, undefined]);
  runtime.setOwn('bit', { animations: [files.walk, files.sleep] });
  await live.step(5);
  assert.equal(await runtime.addDesign(read('bit')), true);
  runtime.setOnScreen('bit', true);
  assert.ok(await live.until(() => here.bit.idle));
  assert.deepEqual([await seen('walk'), await seen('attack')], [['walk 1'], []]);
}));

test('files and picks for one that comes only later count once it is here', async () => {
  const files = markedMoments(read('duck')), catalog = ['bit', 'duck'].map(id => ({ id, name: id }));
  let bring;
  await stand(['bit'], async live => {
    const { runtime, all: here } = live;
    runtime.setOwn('duck', { animations: all(markedMoments(read('duck'), 2)) });
    runtime.setOwn('duck', { animations: all(files) });
    assert.deepEqual([runtime.baseOf('duck'), live.told('duck')], [null, []]);
    runtime.setOnScreen('duck', true);
    await live.step(4);
    runtime.setOwn('duck', { animations: [files.walk, files.sleep] });
    await live.step(4);
    bring({ duck: read('duck') });
    assert.ok(await live.until(() => here.duck?.idle, 1500));
    assert.deepEqual([here.duck.design.plays.map(({ as }) => as).sort(), live.rests('duck'), runtime.getCompanion('duck').plays], [['sleep', 'walk'], {}, picksOf(files)]);
    const it = live.begin('duck', 'walk'), marks = new Set();
    for (let i = 0; i < 2500 && !it.over; i++) { await live.step(); for (const mark of live.seen()) marks.add(mark.split('.')[0]); }
    assert.deepEqual([...marks], ['walk 1']);
  }, { catalog, load: () => new Promise(done => { bring = done; }), saved: { 'companion.duck': JSON.stringify({ plays: picksOf(files) }) } });
});

// ---------- who listens, and the end ----------
test('a host that changes the files while it is told, or in the middle of a frame, does no harm', async () => {
  for (const event of ['change', 'draw', 'frame']) for (const how of ['asked', 'drawn']) await stand(['bit'], async (live, bit) => {
    const files = markedMoments(read('bit')), second = marked(leaningOf(read('bit'), 'walk', { view: 'side' }), 2), { runtime } = live, what = `${event}, ${how}`;
    give(live, 'bit', files);
    const it = live.begin('bit', 'walk', { by: 300 });
    await live.step(20);
    let times = 0;
    // As soon as one is wrong, its file is thrown away, and a moment later another one comes.
    runtime.on(event, change => {
      if (event === 'change' && change.type !== 'own') return;
      times++;
      if (live.rests('bit')[files.walk.play.id]) runtime.setOwn('bit', { animations: [files.idle] });
      else if (times > 6 && times < 9) runtime.setOwn('bit', { animations: [second, files.idle] });
    });
    const whole = live.broken('bit', files.walk.play.id, how), { gen } = bit;
    for (let i = 0; i < 1500 && !it.over; i++) await live.step();
    whole();
    assert.ok(it.over && Math.abs(bit.x - it.x) < 1.5 && bit.gen === gen, `${what}: ${bit.x}, ${it.x}`);
    assert.deepEqual([live.errors.length, live.failed(), live.rests('bit')], [1, [], {}], what);
    await atLast(live, ['bit'], [{ whole() {}, thrown: 1 }], what);
  }, throwing);
});

test('the runtime ends in the middle of a picture, right after a change of the files too: quietly, and the next one begins as ever', async () => {
  const lost = [], hear = error => lost.push(String(error?.stack ?? error));
  process.on('unhandledRejection', hear);
  try {
    for (const id of ['bit', 'bee', 'clawd']) for (const as of Object.keys(markedMoments(read(id)))) for (const way of [null, 'goes', 'changes', 'throws']) await stand([id], async (live, me) => {
      const storm = changes(live, id, 1), what = `${id}, ${as}, ${way}`;
      live.begin(id, as, { name: storm.files()[as].play.id, by: 300 });
      assert.ok(await live.until(() => live.seen().length, 1500), what);
      await live.step(2);
      if (way) storm.do(way, as);
      const { variant } = me.pose;
      await live.stop();
      storm.whole();
      assert.ok(variant !== undefined && !String(me.pose.variant ?? '').startsWith('my-') && !me.pose.fly, `${what}: its picture is off: ${me.pose.variant}`);
      assert.deepEqual([live.failed(), live.errors.length <= storm.thrown], [[], true], `${what}: ${live.errors}`);
    }, throwing);
    assert.deepEqual(lost, []);
  } finally { process.off('unhandledRejection', hear); }
});
