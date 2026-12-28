// When only the skins in the file of a companion somebody made change (one is colored, used, renamed, deleted or brought back),
// the one on screen gets them and goes on with what it does (put in runtime/made.js, setSkins in runtime/index.js, setIn in
// runtime/follow-own.js). When anything else about it changed too, or it can't be done now, the whole design is replaced, as ever.
//   node --test tools/skins-in-place.test.mjs
import { design as read, startLive } from './live-runtime.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { designFor } from '../engine/abilities.js';
import { makeCompanion } from '../engine/companion.js';
import { wait } from '../engine/core.js';
import { duelOn } from '../engine/duel.js';
import { writeMade } from '../engine/made-file.js';
import { playName } from '../engine/play-pictures.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { FLOOR } from '../engine/world.js';
import { travelTo } from '../engine/travel.js';
import { createMade } from '../maker/companions.js';
import { createDrafts } from '../maker/drafts.js';
import { createSkins } from '../maker/own-skins.js';
import { paint, renameSkin, removeSkin, replaceSkin } from '../maker/source.js';
import { createKept } from '../preview/kept.js';
import { bindMade } from '../runtime/made.js';
import { A, designOf, hex, ID, NAME, small, tinted, withTinted } from './lib/drawn-skins.mjs';
import { animated, given } from './lib/made-plays.mjs';
import { skinId } from './lib/made-skins.mjs';

const [ONE, TWO] = [1, 2].map(skinId), PLAIN = small(), OWN = PLAIN.colors[A], [GREEN, BLUE, RED, GOLD] = [0x11aa11, 0x2222cc, 0xe01234, 0xc7a008];
const START = withTinted(PLAIN, [ONE, GREEN], [TWO, BLUE]);
const colored = (source, id, n, more) => replaceSkin(source, tinted(source, n, id, more));
const textOf = source => writeMade({ design: { ...designOf(source), id: ID }, source });

// It is on screen in its skin ONE, beside Bit. save(source) keeps a file as the menu does, and is done once the runtime has it.
async function page(run, { source = START, designs = { bit: read('bit') }, companions = Object.keys(designs), look = { skin: ONE }, on = true, ...more } = {}) {
  const live = await startLive({ designs, options: { alive: false, gatherings: 'never', size: 4, companions }, ...more }), { runtime, all, changes, step } = live;
  const host = createKept({ setOnScreen() {} }), files = bindMade(runtime, host), save = next => files.save(ID, textOf(next), files.rev(ID));
  try {
    await files.ready;
    await save(source);
    if (on) runtime.setOnScreen(ID, true);
    runtime.setCompanion(ID, look);
    await step(40);
    const me = all[ID], told = () => changes.filter(({ type }) => ['own', 'designs', 'onScreen', 'failed'].includes(type)).map(({ type, id, how }) => [type, id, ...(how ? [how] : [])].join(' '));
    changes.length = 0;
    await run({ ...live, me, files, host, save, told, seen: n => live.painted(typeof n === 'string' ? n : hex(n)), goesOn: () => assert.ok(all[ID] === me && live.cast.includes(me), 'the same one goes on') });
    assert.deepEqual([live.errors.map(String), files.problems()], [[], []]);
  } finally { await live.stop(); }
}
const IN_PLACE = [`own ${ID}`], ANEW = [`designs ${ID} replaced`];

// ---------- goes on with what it does ----------
test('one that is busy goes on when a skin of it is used, renamed, deleted and brought back; colored itself, it begins anew', async () => {
  const live = await startLive({ designs: { bit: read('bit') }, options: { alive: false, gatherings: 'never', size: 4, companions: ['bit'] } }), { runtime, all, step, changes } = live;
  const host = createKept({ setOnScreen() {} }), made = createMade({ runtime, host }), drafts = createDrafts({ host, made }), skins = createSkins({ runtime, made, drafts, host });
  try {
    await skins.ready;
    await made.addDrawn(ID, { design: designOf(START, NAME), source: START, name: NAME });
    runtime.setOnScreen(ID, true);
    await step(30);
    const me = all[ID], seen = n => live.painted(typeof n === 'string' ? n : hex(n)), told = () => { const types = changes.splice(0).map(({ type }) => type); return [types.filter(type => type === 'own').length, types.includes('designs')]; };
    let steps = 0, isOver = false;
    runtime.commands.run(me, async g => { for (; steps < 80; steps++) await wait(33, g); isOver = true; });
    await step(3);
    const at = [me.x, me.y], { gen } = me;
    changes.length = 0;
    await skins.open(ID, { skin: ONE });
    assert.deepEqual(await skins.use(ID, ONE, { skin: tinted(PLAIN, RED, ONE), name: 'Red' }), { id: ONE, became: 'kept', worn: true });
    await step(2);
    assert.deepEqual([seen(RED), told()], [true, [1, false]]);
    assert.deepEqual(await skins.rename(ID, ONE, 'Ruby'), { id: ONE });
    await step(2);
    assert.deepEqual([seen(RED), me.design.skins[ONE].label, told()], [true, 'Ruby', [1, false]]);
    const { rev } = await skins.remove(ID, ONE);
    await step(2);
    assert.deepEqual([seen(RED), seen(OWN), runtime.getCompanion(ID).worn.skin, told()], [false, true, 'original', [1, false]]);
    await skins.restore(ID, ONE, rev);
    await step(2);
    assert.deepEqual([seen(RED), runtime.getCompanion(ID).worn, told()], [true, undefined, [1, false]]);
    assert.ok(all[ID] === me && me.gen === gen && steps > 8 && !isOver, `the same one goes on: ${steps}`);
    assert.deepEqual([me.x, me.y], at);
    // Another drawing: as ever.
    const next = paint(START, 'front', [[0, 0]], '#ff5fa2');
    await drafts.open(ID);
    await drafts.use(ID, { source: next, design: designOf(next), name: NAME });
    await step(3);
    assert.deepEqual([all[ID] === me, seen(RED), seen('#ff5fa2'), told()], [false, true, true, [0, true]]);
    assert.deepEqual([live.failed(), live.errors], [[], []]);
  } finally { drafts.stop(); await live.stop(); }
});

test('walking, it walks on to where it was going', () => page(async ({ runtime, me, save, step, until, seen, goesOn, told }) => {
  const goal = me.x > 600 ? 200 : 900, { gen } = me;
  runtime.commands.run(me, g => travelTo({ ledge: FLOOR, dx: goal, rest: 'stand' }, g, 'walk'));
  assert.ok(await until(() => me.moving));
  await step(10);
  const now = [me.gen, me.x, me.view];
  await save(colored(START, ONE, RED));
  assert.deepEqual([me.gen, me.x, me.view], now);
  await step(2);
  assert.ok(seen(RED) && me.moving && me.gen === gen + 1);
  assert.ok(await until(() => !me.moving));
  assert.ok(Math.abs(me.x - goal) < 5, `${me.x}`);
  goesOn();
  assert.deepEqual(told(), IN_PLACE);
}));

test('held in the hand it stays there, and the next move of the pointer still moves it', () => page(async ({ runtime, me, save, step, until, input, seen, goesOn, told }) => {
  assert.ok(runtime.commands.hold(ID, { x: 300, y: 200, pointerId: 7 }));
  await step(20);
  const at = [me.x, me.y], { gen } = me;
  assert.ok(me.held && Math.abs(me.x - 300) < 40, `${at}`);
  await save(colored(START, ONE, RED));
  await step(10);
  goesOn();
  assert.deepEqual([me.held, me.gen, seen(RED)], [true, gen, true]);
  assert.ok(Math.hypot(me.x - at[0], me.y - at[1]) < 3, `${at} ${me.x} ${me.y}`);
  input({ type: 'move', x: 700, y: 260, pointerId: 7, pointerType: 'mouse', pressed: true });
  await step(20);
  assert.ok(me.held && Math.abs(me.x - 700) < 40, `${me.x}`);
  input({ type: 'up', x: 700, y: 260, pointerId: 7, pointerType: 'mouse' });
  assert.ok(await until(() => !me.held && me.anchor && me.idle));
  assert.ok(Math.abs(me.x - 700) < 60, `${me.x}`);
  assert.deepEqual(told(), IN_PLACE);
}));

test('pressed and not yet pulled when it gets another skin, it still comes along with the pointer', () => page(async ({ me, save, step, input, goesOn }) => {
  const [x, y] = [me.x, me.y - 4 * me.s];
  input({ type: 'move', x, y, pointerId: 7, pointerType: 'mouse', pressed: false });
  input({ type: 'down', x, y, pointerId: 7, pointerType: 'mouse' });
  await save(colored(START, ONE, RED));
  input({ type: 'move', x: x - 90, y: y - 200, pointerId: 7, pointerType: 'mouse', pressed: true });
  await step(20);
  goesOn();
  assert.ok(me.held && Math.abs(me.x - (x - 90)) < 40, `${me.held} ${me.x}`);
}));

test('asleep it sleeps on, and what was asked for ends as it would have', () => page(async ({ runtime, me, save, step, until, seen, goesOn, told }) => {
  let answer = null;
  runtime.showMe.play(ID, 'nap').then(its => { answer = its; });
  assert.ok(await until(() => me.sleeping));
  await step(5);
  const { gen } = me;
  await save(colored(START, ONE, RED));
  await step(3);
  goesOn();
  assert.deepEqual([me.sleeping, me.gen, seen(RED), answer], [true, gen, true, null]);
  assert.ok(await until(() => answer, 4000));
  assert.deepEqual([answer.played, me.sleeping, told()], [true, false, IN_PLACE]);
}));

test('in a duel both fight on, and each of them can get another skin meanwhile', () => page(async ({ runtime, all, me, save, step, until, seen, goesOn, told }) => {
  const { bit } = all;
  runtime.commands.startDuel(me, bit);
  assert.ok(await until(() => duelOn() && !me.idle && !bit.idle));
  await step(15);
  const duel = duelOn(), gens = [me.gen, bit.gen];
  await save(colored(START, ONE, RED));
  await step(3);
  goesOn();
  assert.deepEqual([duelOn() === duel, me.gen, bit.gen, seen(RED)], [true, ...gens, true]);
  assert.ok(await until(() => !duelOn(), 4000), 'it comes to its end');
  assert.ok(await until(() => me.idle && bit.idle));
  assert.deepEqual(told(), IN_PLACE);
}));

test('what several do together goes on for all of them', () => page(async ({ runtime, all, me, save, step, until, goesOn, told }) => {
  const { bit, clippy } = all, turns = [0, 0, 0];
  let isOver = false;
  runtime.commands.runGroup([bit, me, clippy], async tokens => { await Promise.all(tokens.map(async (g, i) => { for (; turns[i] < 60; turns[i]++) await wait(33, g); })); isOver = true; });
  await step(5);
  const gens = [bit, me, clippy].map(({ gen }) => gen);
  await save(colored(START, ONE, RED));
  await step(5);
  goesOn();
  assert.deepEqual([[bit, me, clippy].map(({ gen }) => gen), isOver, turns.every(n => n > 6)], [gens, false, true]);
  assert.ok(await until(() => isOver));
  assert.deepEqual([turns, told()], [[60, 60, 60], IN_PLACE]);
}, { designs: { bit: read('bit'), clippy: read('clippy') } }));

test('one that isn\'t on screen has it when it comes', () => page(async ({ runtime, me, all, save, step, cast, seen, told }) => {
  await save(colored(START, ONE, RED));
  assert.deepEqual([all[ID] === me, cast.includes(me), told()], [true, false, IN_PLACE]);
  runtime.setOnScreen(ID, true);
  await step(3);
  assert.ok(seen(RED));
}, { on: false }));

// ---------- what it wears ----------
test('the skin it wears in other colors under the same id is seen at once: on it, on its little ones and on its parachute', () => page(async ({ runtime, me, save, step, seen }) => {
  runtime.setCompanion(ID, { skin: ONE, parachute: { color: TWO, pattern: 'plain' } });
  const child = makeCompanion(me.design, 2);
  Object.assign(child, { x: me.x + 90, y: me.y, look: me.look });
  me.babies.push({ c: child, ledge: me.anchor.ledge, dx: me.anchor.dx + 90, leaveAt: Infinity });
  me.chute = 1;
  await step(2);
  assert.deepEqual([GREEN, BLUE, RED, GOLD].map(seen), [true, true, false, false]);
  const next = colored(colored(START, ONE, RED), TWO, GOLD);
  await save(next);
  await step();
  assert.deepEqual([GREEN, BLUE, RED, GOLD].map(seen), [false, false, true, true]);
  assert.deepEqual([me.babies[0].c, child.design === me.design, child.look === me.look, me.look === lookFor(me.design, ONE), me.parachute.color], [child, true, true, true, TWO]);
  assert.equal(designFor(ID)(), me.design, 'whoever asks for its design has the one with it');
  // The parachute's goes: that one has the color of what it wears.
  await save(removeSkin(next, TWO));
  await step();
  assert.deepEqual([[RED, GOLD].map(seen), me.parachute.color, runtime.getCompanion(ID).parachute.color], [[true, false], 'match', TWO]);
}));

test('its only skin is deleted, so its design has none at all, and it gets one again', () => page(async ({ runtime, me, save, step, seen, told, goesOn }) => {
  const none = removeSkin(removeSkin(START, ONE), TWO);
  assert.ok(!('skins' in designOf(none)));
  await save(none);
  await step();
  assert.deepEqual(['skins' in me.design, skinsFor(me.design).filter(key => key.startsWith('my-')), me.look.key, seen(OWN), seen(GREEN)], [false, [], 'original', true, false]);
  assert.deepEqual(runtime.getCompanion(ID).worn, { skin: 'original', chute: 'match', outfit: { body: 'none', head: 'none' }, pattern: 'plain' });
  await save(START);
  await step();
  assert.deepEqual([me.look.key, seen(GREEN), told()], [ONE, true, [...IN_PLACE, ...IN_PLACE]]);
  goesOn();
}));

test('the skin it wears is deleted, and an Undo of a look from before chooses it again: worn as soon as it is back', () => page(async ({ runtime, me, save, step, seen, goesOn, told }) => {
  const { skin: before } = runtime.getCompanion(ID);
  runtime.setCompanion(ID, { skin: 'gold' });
  await step();
  await save(removeSkin(START, ONE));
  await step();
  assert.deepEqual([me.look.key, runtime.getCompanion(ID).worn], ['gold', undefined], 'nothing it wears went');
  runtime.setCompanion(ID, { skin: before });
  await step();
  assert.deepEqual([runtime.getCompanion(ID).skin, runtime.getCompanion(ID).worn.skin, me.look.key, seen(OWN), seen(GREEN)], [ONE, 'original', 'original', true, false]);
  await save(START);
  await step();
  assert.deepEqual([runtime.getCompanion(ID).skin, runtime.getCompanion(ID).worn, seen(GREEN)], [ONE, undefined, true]);
  goesOn();
  assert.deepEqual(told(), [...IN_PLACE, ...IN_PLACE]);
}));

test('an animation of its own goes on, its pictures in the paint of the new skin', () => {
  // (Every square of its body painted: the pictures of the animation have them again, somewhere else.)
  const its = animated(PLAIN, 'idle', 1), source = given(PLAIN, its), all = PLAIN.front.art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === A ? [[c, r]] : [])));
  const inPaint = n => ({ does: it => it.paint('front', all, hex(n)) }), start = replaceOrAdd(source, tinted(source, GREEN, ONE, inPaint(BLUE)));
  return page(async ({ runtime, me, save, step, until, seen, goesOn, told }) => {
    const name = playName(me.design, its.play), pictures = Object.keys(me.design.skins[ONE].ink.drawings);
    assert.ok(pictures.length > 1, `the skin has paint on its pictures: ${pictures}`);
    let answer = null;
    runtime.showMe.play(ID, name).then(one => { answer = one; });
    assert.ok(await until(() => me.pose.variant || answer, 2000), JSON.stringify(answer));
    await step();
    const { gen } = me, play = me.design.plays[0], { variant } = me.pose;
    assert.deepEqual([variant !== null, seen(BLUE)], [true, true]);
    await save(replaceOrAdd(source, tinted(source, GREEN, ONE, inPaint(RED))));
    assert.deepEqual([me.pose.variant, me.design.plays[0] === play, me.gen], [variant, true, gen]);
    await step();
    assert.deepEqual([me.pose.variant !== null, seen(RED), seen(BLUE), answer], [true, true, false, null], 'the picture that shows is in it');
    assert.ok(await until(() => answer, 4000));
    assert.deepEqual([answer.played, me.pose.variant, told()], [true, null, IN_PLACE]);
    goesOn();
  }, { source: start });
});
const replaceOrAdd = (source, skin) => ({ ...source, skins: [...(source.skins ?? []).filter(({ id }) => id !== skin.id), skin] });

// ---------- what is told ----------
test('it is told once, as other skins and not as another design, and it is shown then; a file it shows already says nothing', () => page(async ({ save, files, changes, runtime, told }) => {
  await save(colored(START, ONE, RED));
  assert.deepEqual(changes, [{ type: 'own', id: ID, again: {}, gone: [], rests: [] }]);
  assert.deepEqual([files.shown(ID), files.problems()], [true, []]);
  await save(colored(START, ONE, RED));
  assert.equal(changes.length, 1);
  await save(renameSkin(colored(START, ONE, RED), TWO, 'Sea'));
  assert.deepEqual([told(), files.shown(ID), runtime.inspect.all[ID].design.skins[TWO].label], [[...IN_PLACE, ...IN_PLACE], true, 'Sea']);
}));

test('a new drawing and new skins in one file: the whole design is replaced', () => page(async ({ save, files, all, me, step, seen, told }) => {
  await save(paint(colored(START, ONE, RED), 'front', [[0, 0]], '#ff5fa2'));
  await step(3);
  assert.deepEqual([all[ID] === me, told(), files.shown(ID), seen(RED), seen('#ff5fa2')], [false, ANEW, true, true, true]);
}));

test('a runtime that has no such way gets the whole design', () => page(async ({ runtime, save, files, all, me, step, seen, told }) => {
  delete runtime.setSkins;
  await save(colored(START, ONE, RED));
  await step(3);
  assert.deepEqual([all[ID] === me, told(), files.shown(ID), seen(RED)], [false, ANEW, true, true]);
}));

// ---------- when it can't be done in place ----------
test('while another design for it is on its way, the newest file wins, whichever way it comes', async () => {
  const other = paint(START, 'front', [[0, 0]], '#ff5fa2'), last = colored(START, ONE, RED);
  // Somebody else's replacement is under way when the file with other skins comes: that one replaces it, too.
  await page(async ({ runtime, save, files, step, seen, told }) => {
    const slow = runtime.replaceDesign(ID, { ...designOf(other), id: ID });
    assert.equal(runtime.setSkins(ID, designOf(last).skins), false);
    await save(last);
    await step(3);
    assert.deepEqual([await slow, told(), files.shown(ID), seen(RED), seen('#ff5fa2')], [false, ANEW, true, true, false]);
  });
  // Files one after the other, faster than they are shown: a drawing and then skins, and skins and then a drawing.
  for (const [files, tells, pink] of [[[other, colored(other, ONE, RED)], [...ANEW, ...IN_PLACE], true], [[colored(START, ONE, GOLD), colored(other, ONE, RED)], [...IN_PLACE, ...ANEW], true], [[other, last], [...ANEW, ...ANEW], false]]) {
    await page(async ({ host, files: known, all, step, seen, told }) => {
      const rev = known.rev(ID);
      const first = host.save(ID, textOf(files[0]), rev), { rev: next } = await first;
      await host.save(ID, textOf(files[1]), next);
      await known.settled(ID);
      await step(3);
      assert.deepEqual([known.shown(ID), all[ID].design.skins[ONE].colors[A], seen(RED), seen(GOLD), seen('#ff5fa2')], [true, hex(RED), true, false, pink]);
      assert.deepEqual(told().at(-1), tells.at(-1));
    });
  }
});

test('one that has failed comes back with a whole design, and its failures are forgotten', () => page(async ({ runtime, me, all, cast, save, files, step, seen, told, errors, failed }) => {
  for (let i = 0; i < 3; i++) {
    runtime.setOnScreen(ID, true);
    runtime.commands.run(me, async () => { throw new Error('broken'); });
    await step(4);
  }
  assert.deepEqual([failed().length, failed().at(-1).last, cast.includes(me)], [3, true, false]);
  assert.equal(runtime.setSkins(ID, me.design.skins), false);
  await save(colored(START, ONE, RED));
  assert.deepEqual([all[ID] === me, told().at(-1), files.shown(ID)], [false, ANEW[0], true]);
  runtime.setOnScreen(ID, true);
  await step(3);
  assert.deepEqual([cast.includes(all[ID]), seen(RED)], [true, true]);
  assert.equal(errors.length, 3);
  errors.length = 0;
}));

test('setSkins: only for one that is here, and what is given can change afterwards', () => page(async ({ runtime, me, changes, step, seen }) => {
  for (const id of ['nobody', 'constructor', '__proto__', skinId(99)]) assert.equal(runtime.setSkins(id, {}), false, id);
  assert.deepEqual(changes, []);
  const { skins } = structuredClone(designOf(colored(START, ONE, RED)));
  assert.equal(runtime.setSkins(ID, skins), true);
  skins[ONE].colors[A] = hex(GOLD);
  await step(2);
  assert.deepEqual([seen(RED), seen(GOLD), me.design.skins[ONE].colors[A]], [true, false, hex(RED)]);
}));

test('skins given beside its design (setOwn) stay over those in it, whichever change', () => page(async ({ runtime, me, step, seen, goesOn }) => {
  const THREE = skinId(3), mine = () => skinsFor(me.design).filter(key => key.startsWith('my-'));
  runtime.setOwn(ID, { skins: [tinted(PLAIN, GOLD, THREE)] });
  runtime.setCompanion(ID, { skin: THREE });
  assert.equal(runtime.setSkins(ID, designOf(removeSkin(START, TWO)).skins), true);
  await step();
  assert.deepEqual([mine(), seen(GOLD)], [[ONE, THREE], true]);
  runtime.setOwn(ID, { skins: [] });
  await step();
  assert.deepEqual([mine(), seen(GOLD), me.look.key], [[ONE], false, 'original']);
  goesOn();
}));
