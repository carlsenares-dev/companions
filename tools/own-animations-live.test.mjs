// A person's animations in the real runtime (runtime/made.js gives them to it, maker/own-animations.js asks for them): a companion that
// is just playing one, others beside it, one that threw, one that isn't on screen or whose design isn't loaded, over another start.
//   node --test tools/own-animations-live.test.mjs
import { design as read, startLive } from './live-runtime.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { sleep } from '../engine/acts.js';
import { readKept } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { isPicture } from '../engine/plays-here.js';
import { travelTo } from '../engine/travel.js';
import { FLOOR } from '../engine/world.js';
import { createAnimations } from '../maker/own-animations.js';
import { createDrafts } from '../maker/drafts.js';
import { createMade } from '../maker/companions.js';
import { createSkins } from '../maker/own-skins.js';
import { createKept } from '../preview/kept.js';
import { madeId, momentsOf, paintedOf, sixOf } from './lib/our-plays.mjs';

const OPTIONS = { alive: false, gatherings: 'never', size: 3 };
const recolored = ({ colors, ...file }, color = '#13579b') => ({ ...file, colors: { ...colors, [Object.keys(colors)[0]]: color } });
const withId = ({ play, ...file }, id, name = 'Another') => ({ ...file, play: { ...play, id, name } });
const pictureOf = me => [me.pose.variant, me.pose.fly?.(null, me.view)].find(look => look && isPicture(look)) ?? null;
const playAs = (me, as) => me.design.plays?.find(play => play.as === as);
const outOf = (file, name = file.play.name) => ({ ...file, name });

// These companions, each with these files (files(design): one for each of its moments when nothing is said) and nothing picked yet.
async function page(ids, run, { host = createKept({ setOnScreen() {} }), files = design => Object.values(momentsOf(design)), saved = {}, here = ids, designs = ids, errors = 0, ...more } = {}) {
  const sets = Object.fromEntries(ids.map(id => [id, files(read(id))])), kept = new Set((await host.list()).files.map(({ id }) => id));
  // (Files have ids of their own, whoever they are for.)
  let n = 0;
  for (const id of ids) sets[id] = sets[id].map(file => withId(file, madeId(1000 * (ids.indexOf(id) + 1) + (++n)), file.play.name));
  for (const id of ids) for (const file of sets[id]) if (!kept.has(file.play.id)) await host.save(file.play.id, writeAnimation({ for: id, ...file }), 0);
  const live = await startLive({ designs: Object.fromEntries(designs.map(id => [id, structuredClone(read(id))])), options: { ...OPTIONS, companions: here }, saved, ...more });
  const { runtime } = live, made = createMade({ runtime, host }), drafts = createDrafts({ host, made }), given = { runtime, made: { ...made, deleted: drafts.deleted }, drafts, host }, skins = createSkins(given), animations = createAnimations(given);
  try {
    await animations.ready;
    await live.step(40);
    const out = await run({ ...live, host, drafts, skins, animations, sets }, ...ids.map(id => live.all[id]));
    assert.deepEqual([live.errors.length, live.failed()], [errors, []], live.errors.map(error => error?.stack ?? error).join('\n'));
    return out;
  } finally { drafts.stop(); await live.stop(); }
}
// Something it does, from its start, for as long as somebody lets it.
const STARTS = {
  walk: ({ runtime }, me) => runtime.commands.run(me, async g => { for (;;) await travelTo({ ledge: FLOOR, dx: me.x < 600 ? 1000 : 200, rest: 'stand' }, g, 'walk'); }),
  sleep: ({ runtime }, me) => runtime.commands.run(me, g => sleep(g, () => false, { minMs: 0 })),
  fly: ({ runtime }, me) => { runtime.showMe.play(me.design.id, 'far'); },
};

for (const [as, id] of [['walk', 'bit'], ['sleep', 'cat'], ['fly', 'bee']]) test(`${as}, ${id}: a name, a draft, another moment and another animation never interrupt it; only what is done to itself does`, () => page([id], async (live, me) => {
  const { animations, runtime, sets, step, until } = live, all = sets[id], file = all.find(({ play }) => play.as === as), beside = all.filter(one => one !== file), its = file.play.id, [other] = beside.filter(({ play }) => play.as !== 'idle'), idle = beside.find(({ play }) => play.as === 'idle');
  assert.equal((await animations.pick(id, as, its)).on, true);
  const play = playAs(me, as), steps = play.steps.map(([look]) => look), order = [];
  STARTS[as](live, me);
  assert.ok(await until(() => pictureOf(me), 600), 'it plays');
  const { gen } = me;
  runtime.on('drawn', () => { const look = pictureOf(me); if (look !== order.at(-1)) order.push(look); });
  const things = {
    'a name': () => animations.rename(id, its, 'Another name'),
    'opened': () => animations.open(id, { animation: its }),
    'a draft': () => { const kept = animations.keep(id, its, recolored(file), 'Draft'); animations.flush(); return kept; },
    'discarded': () => animations.discard(id, its),
    'another moment': () => animations.pick(id, other.play.as, other.play.id),
    'and none there': () => animations.pick(id, other.play.as, null),
    'a switch': () => animations.turn(id, idle.play.id, false),
    'another one changed': async () => { await animations.open(id, { animation: idle.play.id }); return animations.use(id, idle.play.id, outOf(recolored(idle))); },
    'a new one': async () => { const { id: one } = await animations.open(id, { as: 'idle' }); return animations.use(id, one, outOf(withId(idle, one))); },
    'another one deleted': () => animations.remove(id, idle.play.id),
  };
  for (const [what, does] of Object.entries(things)) {
    assert.equal((await does()).refused, undefined, what);
    assert.ok(playAs(me, as) === play && pictureOf(me), what);
    await step(2);
    assert.deepEqual([me.gen, !!pictureOf(me)], [gen, true], what);
  }
  await until(() => order.length > 2, 60);
  assert.ok(order.length > 2 && order.every((look, i) => !i || look === steps[(steps.indexOf(order[i - 1]) + 1) % steps.length]), `one after the other: ${order}`);
  // Now itself: from here on it's the new one. (What is under way can go on as the companion does it by itself, like a nap.)
  await animations.open(id, { animation: its });
  assert.equal((await animations.use(id, its, outOf(recolored(file)))).on, true);
  assert.ok(playAs(me, as) !== play && playAs(me, as).id === its);
  const next = playAs(me, as);
  assert.equal(me.gen, gen, 'in the same run');
  if (as !== 'walk') STARTS[as](live, me);                     // (the next nap, or flight)
  assert.ok(await until(() => next.steps.some(([look]) => look === pictureOf(me)), 600), 'and it plays that');
  const run = me.gen;
  await animations.pick(id, as, null);
  assert.deepEqual([playAs(me, as), pictureOf(me), me.gen], [undefined, null, run], 'or none at all, in the same run');
}));

test('a choice for another moment that takes its room ends it: that one is named', () => page(['bit'], async ({ animations, runtime, sets: { bit }, step }, me) => {
  const [big, ...others] = bit, last = others.at(-1).play;
  await step(2);
  assert.ok(me.design.plays.some(({ id }) => id === last.id), 'there is room for it');
  assert.deepEqual(await animations.pick('bit', 'sleep', big.play.id), { id: big.play.id, on: true, why: null, pushed: [{ id: last.id, name: last.name }] });
  assert.deepEqual([me.design.plays.some(({ id }) => id === last.id), runtime.getOwn('bit').rests], [false, [{ id: last.id, why: 'room' }]]);
  assert.equal(animations.list('bit').animations.find(({ id }) => id === last.id).rests, 'room');
}, { files: design => { const { idle } = momentsOf(design), all = Array.from({ length: 8 }, (_, i) => sixOf(idle, i + 1)), { times, ...play } = all[0].play; return [{ ...all[0], play: { ...play, as: 'sleep' } }, ...all.slice(1)]; } }));

test('one that threw says so in the list, takes nobody\'s room, and gets another try when it was changed', () => page(['bit'], async (live, me) => {
  const { animations, sets: { bit }, until } = live, file = bit.find(({ play }) => play.as === 'walk'), { id } = file.play, row = () => animations.list('bit').animations.find(one => one.id === id), told = [];
  await animations.pick('bit', 'walk', id);
  const play = playAs(me, 'walk'), { steps } = play;
  STARTS.walk(live, me);
  assert.ok(await until(() => pictureOf(me), 600));
  animations.on(companion => told.push(companion));
  Object.defineProperty(play, 'steps', { configurable: true, enumerable: false, get() { throw new Error('a broken animation'); } });
  assert.ok(await until(() => row().rests, 20));
  assert.deepEqual([row().on, row().rests, steps.length > 1, told.includes('bit')], [true, 'wrong', true, true]);
  assert.deepEqual((await animations.pick('bit', 'walk', id)).why, 'wrong');
  await animations.open('bit', { animation: id });
  assert.deepEqual(await animations.use('bit', id, outOf(recolored(file))), { id, became: 'kept', on: true, why: null, pushed: [] });
  assert.deepEqual([row().rests, playAs(me, 'walk')?.id], [null, id]);
}, { errors: 1 }));

test('drawn anew it rests, and plays again once somebody has looked at it and used it', async () => {
  const host = createKept({ setOnScreen() {} }), cat = read('cat'), files = momentsOf(cat), { walk } = files, id = madeId(7);
  // (It was made on another drawing than ours of today.)
  const old = { ...walk, on: { ...walk.on, art: walk.on.art.map((row, r) => (r % 2 ? row.replace(/[^.]/g, '.') : row)) } };
  await host.save(id, writeAnimation({ for: 'cat', ...withId(old, id, 'Prowl') }), 0);
  await page(['cat'], async ({ animations, host: disk, runtime }, me) => {
    assert.deepEqual(await animations.pick('cat', 'walk', id), { id, on: true, why: 'redrawn', pushed: [] });
    assert.deepEqual([animations.list('cat').animations[0].rests, playAs(me, 'walk')], ['redrawn', undefined]);
    const { editor } = await animations.open('cat', { animation: id }), { play, colors, follows, on, name } = editor;
    assert.deepEqual(on, old.on);
    assert.deepEqual(await animations.use('cat', id, { play, colors, follows, on, name }), { id, became: 'kept', on: true, why: null, pushed: [] });
    assert.deepEqual([animations.list('cat').animations[0].rests, playAs(me, 'walk').id, runtime.getOwn('cat').rests], [null, id, []]);
    assert.deepEqual(readKept((await disk.list()).files[0].text).on.art, walk.on.art);
  }, { host, files: () => [] });
});

test('chosen for one that isn\'t on screen it\'s saved, and plays after another start', async () => {
  const host = createKept({ setOnScreen() {} }), picks = {};
  const saved = await page(['bit'], async ({ animations, sets: { bit }, saved: storage, cast }) => {
    assert.equal(cast.length, 0);
    for (const { play } of bit) if (['idle', 'dance'].includes(play.as)) await animations.turn('bit', play.id, false); else { picks[play.as] = play.id; assert.equal((await animations.pick('bit', play.as, play.id)).on, true); }
    return Object.fromEntries(storage);
  }, { host, here: [] });
  await page(['bit'], async ({ animations }, me) => {
    const { animations: rows } = animations.list('bit');
    assert.deepEqual(rows.map(({ as, on }) => [as, on]).sort(), [['attack', true], ['dance', false], ['idle', false], ['sleep', true], ['walk', true]]);
    for (const [as, id] of Object.entries(picks)) assert.equal(playAs(me, as)?.id, id);
  }, { host, saved });
});

test('one whose design isn\'t loaded: whoever asks hears when it is, and a choice loads it, without its moves, and is saved', async () => {
  const host = createKept({ setOnScreen() {} }), asked = [], load = async (ids, how) => { asked.push([ids, how]); return Object.fromEntries(ids.map(id => [id, structuredClone(read(id))])); };
  await page(['cat', 'bit'], async ({ animations, runtime, sets, saved, all }) => {
    const { play: { id } } = sets.cat.find(({ play }) => play.as === 'walk'), told = [];
    assert.deepEqual([animations.canHave('cat'), animations.list('cat').animations.map(({ on, rests }) => [on, rests])], [null, sets.cat.map(() => [null, null])]);
    animations.on(companion => told.push(companion));
    assert.deepEqual(await animations.pick('cat', 'walk', id), { id, on: true, why: null, pushed: [] });
    assert.deepEqual([asked, JSON.parse(saved.get('companion.cat')).plays], [[[['cat'], { moves: false }]], { walk: id }]);
    assert.ok(told.includes('cat'));
    assert.deepEqual([animations.list('cat').animations.find(one => one.id === id).on, playAs(all.cat, 'walk')?.id], [true, id]);
    // Loaded for some other reason, the list is told as well.
    told.length = 0;
    await runtime.ready(['duck'], { moves: false });
    assert.deepEqual(told.includes('duck'), true);
  }, { host, designs: ['bit'], here: ['bit'], catalog: ['cat', 'bit', 'duck'].map(id => ({ id, name: id })), load });
});

test('a storage that is full: a choice is taken back, and what plays is what played before', () => page(['bit'], async ({ animations, runtime, saved, sets: { bit } }, me) => {
  const [walk, , , idle] = bit, { id } = walk.play, { set } = saved;
  await animations.pick('bit', 'walk', id);
  saved.set = () => { throw new Error('full'); };
  assert.equal((await animations.pick('bit', 'walk', null)).refused.code, 'not-saved');
  assert.equal((await animations.turn('bit', idle.play.id, false)).refused.code, 'not-saved');
  assert.deepEqual([playAs(me, 'walk')?.id, runtime.getCompanion('bit').plays, animations.list('bit').animations.find(one => one.id === idle.play.id).on], [id, { walk: id }, true]);
  saved.set = set;
  assert.deepEqual([(await animations.pick('bit', 'walk', null)).on, playAs(me, 'walk')], [true, undefined]);
}));

test('a skin and an animation chosen together: both are there, and saved', () => page(['bit'], async ({ animations, skins, runtime, saved, host, sets: { bit: [walk] }, step }, me) => {
  const skin = paintedOf(read('bit'), 77);
  await host.save(skin.id, writeSkin({ for: 'bit', skin }), 0);
  const answers = await Promise.all([skins.wear('bit', skin.id), animations.pick('bit', 'walk', walk.play.id)]);
  assert.deepEqual(answers.map(({ worn, on }) => worn ?? on), [true, true]);
  await step(2);
  const { skin: wears, plays } = JSON.parse(saved.get('companion.bit'));
  assert.deepEqual([wears, plays, runtime.getCompanion('bit').worn, playAs(me, 'walk').id], [skin.id, { walk: walk.play.id }, undefined, walk.play.id]);
}));

test('the design an editor gets is the companion as we made it, whatever somebody made for it', () => page(['bit'], async ({ animations, sets: { bit: [walk] } }) => {
  await animations.pick('bit', 'walk', walk.play.id);
  for (const options of [{ as: 'idle' }, { animation: walk.play.id }]) assert.deepEqual((await animations.open('bit', options)).editor.design, read('bit'));
}));
