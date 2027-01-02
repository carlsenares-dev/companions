// Animations somebody made for companions of ours, as the runtime follows them (runtime/follow-own.js, runtime/own-guard.js): which
// of them play by the settings, what is on when one comes, goes or is changed, and what the companion does when one throws.
//   node --test tools/own-plays-running.test.mjs
import { startLive, design as read } from './live-runtime.mjs';           // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { sleep } from '../engine/acts.js';
import { ability, registerAbilities } from '../engine/abilities.js';
import { attackStyle, can } from '../engine/catalog.js';
import { asDrawing } from '../engine/block.js';
import { makeCompanion, reachOf } from '../engine/companion.js';
import { duelOn } from '../engine/duel.js';
import { idleFitsRoom } from '../engine/idle-room.js';
import { isSwitched } from '../engine/play-moments.js';
import { playName } from '../engine/play-pictures.js';
import { isPicture, playsFor } from '../engine/plays-here.js';
import { travelTo } from '../engine/travel.js';
import { FLOOR } from '../engine/world.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { madeId, momentsOf, paintedOf } from './lib/our-plays.mjs';

const OPTIONS = { alive: false, gatherings: 'never', size: 3 }, KEYS = { sleep: 'nap', attack: 'pests:bug' };
const picksOf = files => Object.fromEntries(files.filter(({ play }) => !isSwitched(play.as)).map(({ play }) => [play.as, play.id]));
// The same with another color, and with another name.
const recolored = ({ colors, ...file }) => ({ ...file, colors: { ...colors, [Object.keys(colors)[0]]: '#13579b' } });
const renamed = (file, name = 'Another name') => ({ ...file, play: { ...file.play, name } });
const textOf = ({ saved }, id) => JSON.parse(saved.get(`companion.${id}`) ?? 'null');
const own = ({ changes }) => changes.filter(({ type }) => type === 'own');
const pictureOf = me => [me.pose.variant, me.pose.fly?.(null, me.view)].find(look => look && isPicture(look)) ?? null;

// These companions on the floor, each with one animation for each of its moments, all picked. give: false when they aren't there yet.
async function page(ids, run, { give = true, saved = {}, options = {}, errors = 0, files: only, ...more } = {}) {
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, structuredClone(read(id))])), options: { ...OPTIONS, companions: ids, ...options }, saved, ...more });
  try {
    const sets = Object.fromEntries(ids.map(id => [id, only?.(read(id)) ?? Object.values(momentsOf(read(id)))]));
    if (give) for (const id of ids) { live.runtime.setCompanion(id, { plays: picksOf(sets[id]) }); live.runtime.setOwn(id, { animations: sets[id] }); }
    await live.step(40);
    const out = await run({ ...live, sets }, ...ids.map(id => live.all[id]));
    assert.deepEqual([live.errors.length, live.failed()], [errors, []], live.errors.map(error => error?.stack ?? error).join('\n'));
    return out;
  } finally { await live.stop(); }
}
const playAs = (me, as) => me.design.plays?.find(play => play.as === as);

// Something it does, from its start: until(done) waits for it to be over, and answers with what it answered.
function begin({ runtime, until }, me, action) {
  const it = { answer: null, over: false };
  runtime.commands.run(me, async g => { it.answer = await action(g); it.over = true; });
  return { it, end: async () => { assert.ok(await until(() => it.over, 1500), 'it comes to its end'); return it.answer; } };
}
const walkTo = dx => async g => { await travelTo({ ledge: FLOOR, dx, rest: 'stand' }, g, 'walk'); return g.me.x; };
// Each moment as the companion comes to it, { start, ends }: start begins it, ends looks that it came to the end it should.
const MOMENTS = {
  walk: { start: (live, me) => {
    const to = me.x < 600 ? 900 : 300, { end } = begin(live, me, walkTo(to));
    let { x } = me, most = 0;
    const stop = live.runtime.on('drawn', () => { most = Math.max(most, Math.abs(me.x - x)); x = me.x; });
    return async () => { assert.ok(Math.abs(await end() - to) < 1, 'it gets where it was going'); stop(); assert.ok(most < 3 * me.s, `on foot, without a jump (${most})`); };
  } },
  sleep: { start: (live, me) => {
    let naps = true;
    const { it, end } = begin(live, me, g => sleep(g, () => !naps, { minMs: 0 }));
    return async () => { await live.until(() => me.sleeping, 200); await live.step(20); assert.deepEqual([me.sleeping, it.over, me.pose.eyes], [true, false, 'sleep'], 'the nap goes on'); naps = false; await end(); assert.equal(me.sleeping, false); };
  } },
  attack: { start: ({ runtime, until, step, inspect = runtime.inspect }, me) => {
    let answer = null;
    runtime.showMe.play(me.design.id, KEYS.attack).then(a => { answer = a; });
    return async () => { assert.ok(await until(() => answer, 2500)); assert.equal(answer.played, true); await step(20); assert.deepEqual([...inspect.props].filter(({ kind }) => kind === 'pest'), [], 'no bug is left'); };
  } },
  fly: { start: (live, me) => { let answer = null; live.runtime.showMe.play(me.design.id, 'far').then(a => { answer = a; }); const from = me.x; return async () => { assert.ok(await live.until(() => answer, 2500)); assert.deepEqual([answer.played, me.x !== from, me.jump], [true, true, 0], 'it lands somewhere else'); }; } },
  ...Object.fromEntries(['idle', 'dance'].map(as => [as, { start: (live, me) => { const { play } = live.sets[me.design.id].find(({ play }) => play.as === as); let answer = null; live.runtime.showMe.play(me.design.id, `${me.design.id}.${play.id}`).then(a => { answer = a; }); return async () => assert.ok(await live.until(() => answer, 1500)); } }])),
};
// Off, with the size it has by itself, and nobody took it off the screen.
async function stands({ step, cast }, me) {
  await step(60);
  assert.deepEqual([pictureOf(me), cast.includes(me), me.view], [null, true, 'front']);
  assert.deepEqual([me.shape.bw, me.shape.bh], [me.target.bw, me.target.bh]);
}
const seen = (live, me, n = 2) => { const looks = new Set(); return live.until(() => { const look = pictureOf(me); if (look) looks.add(look); return looks.size >= n; }, 1500); };

// ---------- one that throws ----------
// From when `is` is true, whoever asks this one for its pictures hears an error.
function breaks(play, is) {
  const { steps } = play;
  Object.defineProperty(play, 'steps', { configurable: true, enumerable: false, get() { if (is()) throw new Error('a broken animation'); return steps; } });
}
// The picture with that look can't be drawn.
function tears(design, look) {
  const { body } = asDrawing(design), part = [body, body.side].find(({ variants } = {}) => variants?.[look]).variants[look], row = part.art[2];
  part.art = [...part.art];
  Object.defineProperty(part.art, 2, { get() { if (new Error().stack.includes('rig.js')) throw new Error('a torn picture'); return row; } });
}
const COMPANIONS = { walk: ['bit', 'zeus', 'spider', 'clawd'], sleep: ['bit', 'cat', 'clawd'], attack: ['bit', 'zeus', 'clawd'], fly: ['bee', 'jellyfish'], idle: ['bit', 'bee', 'clawd'], dance: ['bit', 'bee', 'clawd'] };

for (const [as, ids] of Object.entries(COMPANIONS)) for (const id of ids) test(`${as}, ${id}: one that throws in the middle of its pictures rests from then on, and the companion goes on`, () => page([id], async (live, me) => {
  const play = playAs(me, as), file = live.sets[id].find(one => one.play.id === play.id), told = own(live).length, others = me.design.plays.filter(one => one !== play);
  let isOff = false;
  breaks(play, () => isOff);
  const ends = MOMENTS[as].start(live, me);
  assert.ok(await seen(live, me), 'it plays');
  isOff = true;
  await live.step(2);
  const wrong = [{ id: play.id, why: 'wrong' }];
  assert.deepEqual([own(live).slice(told), live.errors.length], [[{ type: 'own', id, again: {}, gone: [], rests: wrong }], 1], 'it is told once');
  assert.deepEqual([pictureOf(me), me.design.plays ?? []], [null, others], 'only that one is out');
  await ends();
  await stands(live, me);
  assert.equal(textOf(live, id).plays[as] ?? play.id, play.id, 'and is still picked');
  // Whatever is laid in anew, it rests, until its file is another one.
  live.runtime.setOwn(id, { skins: [paintedOf(read(id), 50)] });
  assert.deepEqual([own(live).at(-1).rests, !!playAs(me, as)], [wrong, false]);
  live.runtime.setOwn(id, { animations: live.sets[id].map(one => (one === file ? recolored(one) : one)) });
  assert.deepEqual([own(live).at(-1).rests, !!playAs(me, as)], [[], true]);
  const again = MOMENTS[as].start(live, me);
  assert.ok(await seen(live, me), 'another try');
  await again();
  await stands(live, me);
}, { errors: 1 }));

for (const [as, id] of [['walk', 'bit'], ['walk', 'clawd'], ['sleep', 'cat'], ['attack', 'zeus'], ['fly', 'bee'], ['idle', 'bit'], ['dance', 'bit']]) test(`${as}, ${id}: one with a picture that can't be drawn rests too`, () => page([id], async (live, me) => {
  const play = playAs(me, as), looks = [...new Set(play.steps.map(([look]) => look))];
  const ends = MOMENTS[as].start(live, me);
  assert.ok(await seen(live, me, 1), 'it plays');
  for (const look of looks) tears(me.design, look);
  assert.ok(await live.until(() => !playAs(me, as), 200));
  assert.deepEqual([own(live).at(-1).rests, live.errors.map(({ message }) => message)], [[{ id: play.id, why: 'wrong' }], ['a torn picture']]);
  await ends();
  await stands(live, me);
}, { errors: 1 }));

for (const [as, id] of [['walk', 'bit'], ['sleep', 'cat'], ['attack', 'zeus'], ['idle', 'bit'], ['dance', 'bit']]) test(`${as}, ${id}: one that can't even be measured rests as soon as it would be chosen, and the companion does it by itself`, () => page([id], async (live, me) => {
  const play = playAs(me, as), others = me.design.plays.filter(one => one !== play);
  for (const look of new Set(play.steps.map(([look]) => look))) tears(me.design, look);
  let pictures = 0;
  live.runtime.on('drawn', () => { if (pictureOf(me)) pictures++; });
  const ends = MOMENTS[as].start(live, me);
  assert.ok(await live.until(() => !playAs(me, as), 400));
  await ends();
  await stands(live, me);
  assert.deepEqual([own(live).at(-1).rests, live.errors.map(({ message }) => message), me.design.plays, pictures], [[{ id: play.id, why: 'wrong' }], ['a torn picture'], others, 0]);
}, { errors: 1 }));

test('at whichever frame it throws, nobody goes off the screen, and it is told once', async () => {
  for (const [as, id] of [['walk', 'bit'], ['sleep', 'bit'], ['attack', 'bit'], ['fly', 'bee'], ['idle', 'bit'], ['dance', 'bit']]) for (const after of [0, 1, 5, 17, 60]) await page([id], async (live, me) => {
    let left = Infinity;
    const play = playAs(me, as);
    breaks(play, () => left-- <= 0);
    left = after;
    const ends = MOMENTS[as].start(live, me);
    assert.ok(await live.until(() => live.errors.length, 2500), `${as} after ${after}`);
    await ends();
    await stands(live, me);
    assert.deepEqual([own(live).at(-1).rests, playAs(me, as)], [[{ id: play.id, why: 'wrong' }], undefined], `${as} after ${after}`);
  }, { errors: 1 });
});

test('together with others: both get where they go, and both go on in a duel', () => page(['cat', 'zeus'], async (live, cat, zeus) => {
  const { runtime, until } = live, walk = playAs(cat, 'walk'), bite = playAs(cat, 'attack');
  let isOff = false, there = null;
  breaks(walk, () => isOff);
  runtime.commands.runPair(cat, zeus, async (gA, gB) => { await Promise.all([walkTo(500)(gA), walkTo(900)(gB)]); there = [gA.n === cat.gen, gB.n === zeus.gen]; });
  assert.ok(await seen(live, cat));
  isOff = true;
  assert.ok(await until(() => there, 1500));
  assert.deepEqual([there, Math.round(cat.x), Math.round(zeus.x), live.errors.length], [[true, true], 500, 900, 1]);
  await stands(live, cat);
  // (Its blow comes to nothing, and it fights on by itself.)
  let struck = false, over = null;
  breaks(bite, () => pictureOf(cat) && (struck = true));
  runtime.showMe.play('zeus', 'fight.duel', { with: 'cat' }).then(answer => { over = answer; });
  assert.ok(await until(() => struck, 4000), 'it comes to a blow');
  assert.ok(duelOn(cat), 'the duel goes on');
  assert.ok(await until(() => over, 6000));
  assert.deepEqual([over.played, own(live).at(-1).rests.map(({ id }) => id).sort()], [true, [walk.id, bite.id].sort()]);
  for (const me of [cat, zeus]) await stands(live, me);
}, { errors: 2 }));

test('one that throws when it is asked how much room it takes is not picked and rests', () => page(['bit'], async (live, bit) => {
  const play = playAs(bit, 'idle'), others = bit.design.plays.filter(one => one !== play), name = playName(bit.design, play);
  assert.ok(can(bit, name) && idleFitsRoom(bit, name));
  // (On a surface with something over it: only there it's asked.)
  bit.anchor = { ledge: { id: 'low', kind: 'window', geom: () => ({ x1: 0, x2: 1200, y: bit.y, room: 800 }) }, dx: bit.x, rest: 'stand' };
  assert.ok(idleFitsRoom(bit, name));
  // Whoever measures its pictures hears an error, and then whoever asks for the animation does.
  const part = bit.design.body.variants[play.steps[0][0]], { art } = part, wrong = [{ id: play.id, why: 'wrong' }];
  part.art = [...art];
  Object.defineProperty(part.art, 0, { get() { if (/rig\.js|edgesOf/.test(new Error().stack)) throw new Error('a torn picture'); return art[0]; } });
  live.runtime.setCompanion('bit', { skin: 'gold' });
  assert.ok(reachOf(bit) > 0);
  assert.deepEqual([idleFitsRoom(bit, name), own(live).at(-1).rests, bit.design.plays], [false, wrong, others]);
  live.runtime.setOwn('bit', { animations: live.sets.bit.map(file => renamed(file)) });
  assert.ok(idleFitsRoom(bit, name));
  breaks(playAs(bit, 'idle'), () => true);
  assert.deepEqual([idleFitsRoom(bit, name), own(live).at(-1).rests, live.errors.map(({ message }) => message)], [false, wrong, ['a torn picture', 'a broken animation']]);
}, { errors: 2 }));

test('one that threw gets another try when its file was gone meanwhile, and when it has another name', () => page(['bit'], async (live, bit) => {
  const { runtime, sets } = live, walks = () => !!playAs(bit, 'walk');
  for (const again of [() => { runtime.setOwn('bit', { animations: sets.bit.slice(1) }); runtime.setOwn('bit', { animations: sets.bit }); }, () => runtime.setOwn('bit', { animations: sets.bit.map(file => renamed(file)) })]) {
    breaks(playAs(bit, 'walk'), () => true);
    const { end } = begin(live, bit, walkTo(bit.x < 600 ? 900 : 300));
    await end();
    assert.equal(walks(), false);
    runtime.setCompanion('bit', { size: 1 });
    runtime.setCompanion('bit', { plays: {} });
    runtime.setCompanion('bit', { plays: picksOf(sets.bit) });
    assert.equal(walks(), false, 'not by picking it again');
    again();
    assert.equal(walks(), true);
  }
}, { errors: 2 }));

test('what rests, and what somebody should look at, can be asked for later too: as it was told last, and nobody can change it there', () => page(['bit'], async (live, bit) => {
  const { runtime, sets: { bit: files } } = live, nothing = { again: {}, gone: [], rests: [] }, [file] = files, skin = paintedOf(read('bit'), 50);
  const redrawn = { ...file, on: { ...file.on, art: file.on.art.map(row => row.replace(/[^.]/g, (ch, c) => (c % 2 ? ch : '.'))) } };
  assert.deepEqual(runtime.getOwn('bit'), nothing);
  runtime.setOwn('bit', { animations: [redrawn], skins: [skin] });
  const { type, id, ...told } = own(live).at(-1), asked = runtime.getOwn('bit');
  assert.deepEqual([asked, told.rests], [told, [{ id: file.play.id, why: 'redrawn' }]]);
  asked.rests[0].why = 'mine'; asked.gone.push('x'); asked.again.x = [];
  assert.deepEqual(runtime.getOwn('bit'), told);
  runtime.setOwn('bit', { animations: [], skins: [] });
  assert.deepEqual(runtime.getOwn('bit'), nothing);
  assert.throws(() => runtime.getOwn('nobody'), /Unknown companion/);
}));

test('a helper of the same design goes on without it too, and what somebody else shows under that id is none of this', () => page(['bit'], async (live, bit) => {
  const play = playAs(bit, 'walk'), helper = makeCompanion(bit.design, 3), foreign = { ...play }, preview = makeCompanion({ ...bit.design, plays: [foreign] }, 3), { design } = preview;
  assert.equal(playsFor(helper.design).playNow(helper, 'walk'), play);
  breaks(play, () => true); breaks(foreign, () => true);
  assert.throws(() => playsFor(design).playNow(preview, 'walk'), /a broken animation/);
  assert.deepEqual([preview.design === design, own(live).at(-1).rests, live.errors.length], [true, [], 0]);
  assert.equal(playsFor(helper.design).playNow(helper, 'walk'), null);
  assert.deepEqual([helper.design === bit.design, playAs(bit, 'walk'), live.errors.length], [true, undefined, 1]);
}, { errors: 1 }));

for (const id of ['bit', 'zeus', 'clawd']) for (const how of ['throws', 'goes', 'is changed']) test(`attack, ${id}: one that ${how} before its blow, and the bug is fought all the same`, () => page([id], async (live, me) => {
  const { runtime, until, sets } = live, play = playAs(me, 'attack'), style = attackStyle(me.design), its = ability(style), fought = [];
  const pest = () => [...runtime.inspect.props].find(({ kind }) => kind === 'pest');
  if (its) registerAbilities({ [style]: { ...its, attack: (g, mite) => { fought.push([mite, mite.alive]); return its.attack(g, mite); } } });
  else { let has = null; runtime.on('drawn', () => { if (me.pose.hold && !has) fought.push([pest(), pest().alive]); has = me.pose.hold; }); }   // (the sword is no ability: it's seen in the hand)
  try {
    const ends = MOMENTS.attack.start(live, me);
    assert.ok(await seen(live, me, 1));
    const mite = pest();
    assert.deepEqual([mite.alive, pictureOf(me)], [true, play.steps[0][0]], 'nothing has hit it yet');
    if (how === 'throws') breaks(play, () => true);
    else runtime.setOwn(id, { animations: sets[id].flatMap(one => (one.play.id !== play.id ? [one] : how === 'goes' ? [] : [recolored(one)])) });
    assert.ok(await until(() => !mite.alive, 400), 'it is hit');
    // (One that was changed does it itself, from its first picture.)
    assert.deepEqual([fought.length, fought[0]?.[0] === mite], how === 'is changed' ? [0, false] : [1, true]);
    await ends();
    await stands(live, me);
  } finally { if (its) registerAbilities({ [style]: its }); }
}, { errors: how === 'throws' ? 1 : 0 }));

test('an error that is not one of theirs still takes the companion off the screen', () => page(['bit'], async (live, bit) => {
  live.runtime.commands.run(bit, async () => { throw new Error('its own'); });
  await live.step(3);
  assert.deepEqual([live.errors.map(({ message }) => message), live.failed().length, live.cast.length], [['its own'], 1, 0]);
  live.errors.length = 0; live.changes.length = 0;
  // Nor is one of something broken about it that no animation has to do with, whatever that is.
  live.runtime.setOnScreen('bit', true);
  await live.step(5);
  assert.equal(live.cast.length, 1);
  bit.pose = null;
  await live.step(3);
  assert.deepEqual([live.failed().length, live.cast.length, playAs(bit, 'walk')?.as], [1, 0, 'walk']);
  live.errors.length = 0; live.changes.length = 0;
}));

// ---------- one that goes, or is changed ----------
for (const [as, ids] of Object.entries(COMPANIONS)) for (const id of ids) test(`${as}, ${id}: its file goes while it plays, and its picture is off at once; the companion goes on`, () => page([id], async (live, me) => {
  const play = playAs(me, as), rest = live.sets[id].filter(file => file.play.id !== play.id), { gen, pose } = me;
  const ends = MOMENTS[as].start(live, me);
  assert.ok(await seen(live, me));
  const run = me.gen;
  live.runtime.setOwn(id, { animations: rest });
  assert.deepEqual([pictureOf(me), me.gen, me.pose === pose, run > gen], [null, run, true, true], 'before the next frame, in the same run');
  const looks = new Set();
  live.runtime.on('drawn', () => { const look = pictureOf(me); if (look) looks.add(look); });
  await ends();
  assert.deepEqual([...looks], []);
  await stands(live, me);
  assert.deepEqual([own(live).at(-1).rests, live.runtime.getCompanion(id).plays[as] ?? null], [[], isSwitched(as) ? null : play.id]);
  // It comes back (somebody undid that), and plays again, still picked.
  live.runtime.setOwn(id, { animations: live.sets[id] });
  const again = MOMENTS[as].start(live, me);
  assert.ok(await seen(live, me));
  await again();
}));

for (const [as, id] of [['walk', 'bit'], ['walk', 'clawd'], ['sleep', 'cat'], ['sleep', 'clawd'], ['attack', 'zeus'], ['fly', 'bee'], ['idle', 'bit'], ['dance', 'bit']]) test(`${as}, ${id}: it goes on in the middle whatever comes, goes or is changed beside it, and is cut only when it is itself`, () => page([id], async (live, me) => {
  const { runtime, sets } = live, all = sets[id], play = playAs(me, as), file = all.find(one => one.play.id === play.id), beside = all.filter(one => one !== file), order = [];
  const steps = play.steps.map(([look]) => look), told = own(live).length;
  const ends = MOMENTS[as].start(live, me);
  assert.ok(await seen(live, me, 1));
  const run = me.gen;
  live.runtime.on('drawn', () => { const look = pictureOf(me); if (look !== order.at(-1)) order.push(look); });
  const changes = [() => runtime.setOwn(id, { animations: [file, ...beside.map(recolored)] }), () => runtime.setOwn(id, { animations: [file] }), () => runtime.setOwn(id, { animations: all }), () => runtime.setOwn(id, { animations: all.map(one => renamed(one)) }),
    () => runtime.setOwn(id, { skins: [paintedOf(read(id), 50)] }), () => runtime.setCompanion(id, { plays: { ...runtime.getCompanion(id).plays, [as === 'sleep' ? 'attack' : 'sleep']: undefined } }), () => runtime.setCompanion(id, { size: 1 })];
  let looked = 0;
  for (const change of changes) { change(); assert.ok(playAs(me, as) === play, String(change)); await live.step(); looked += !!pictureOf(me); }
  assert.deepEqual([looked, me.gen], [changes.length, run], 'a picture is on all the time');
  assert.ok(order.every((look, i) => !i || look === steps[(steps.indexOf(order[i - 1]) + 1) % steps.length]), `one after the other: ${order}`);
  assert.equal(own(live).length - told, 6, 'the size is nothing to it');
  // Now itself.
  runtime.setOwn(id, { animations: all.map(one => (one === file ? recolored(one) : one)) });
  assert.deepEqual([pictureOf(me), playAs(me, as) !== play, playAs(me, as).id], [as === 'fly' ? pictureOf(me) : null, true, play.id]);
  await ends();
  await stands(live, me);
}));

test('the only one there is goes after its Show me was asked for, while the companion still ends what it does: there is nothing to show, and it stays', () => page(['bit'], async (live, bit) => {
  const [file] = live.sets.bit;
  const walk = walkTo(bit.x < 600 ? 900 : 300);
  const cleanup = Promise.withResolvers();
  let ending = false;
  begin(live, bit, async g => {
    try { await walk(g); }
    finally { ending = true; await cleanup.promise; }
  });
  await live.step(10);
  let answer = null;
  live.runtime.showMe.play('bit', `bit.${file.play.id}`).then(a => { answer = a; });
  try {
    assert.ok(await live.until(() => ending, 60), 'the Show me interrupted the walk');
    assert.ok(!answer && !pictureOf(bit), 'the Show me waits for the walk to finish cleaning up');
    live.runtime.setOwn('bit', { animations: [] });
  } finally { cleanup.resolve(); }
  assert.equal(bit.design.plays, undefined);
  assert.ok(await live.until(() => answer, 900));
  assert.deepEqual([answer, live.cast.includes(bit)], [{ played: false, reason: 'nothing' }, true]);
}, { files: design => Object.values(momentsOf(design)).filter(({ play }) => play.as === 'idle') }));

for (const how of ['goes', 'throws', 'is changed']) test(`its window is moved as it walks along it, and then its animation ${how}: it walks to the same place on that window, without a jump`, () => {
  const window = { id: 'w', l: 100, t: 400, r: 900, b: 700, z: 5 }, top = { id: 'w:top', ownerId: 'w', kind: 'edge', x1: 100, x2: 900, y: 400 };
  return page(['bit'], async (live, bit) => {
    const by = 120, play = playAs(bit, 'walk'), { surfaces: [ledge] } = live.screen, { it } = begin(live, bit, async g => { await travelTo({ ledge: bit.anchor.ledge, dx: 700, rest: 'stand' }, g, 'walk'); });
    assert.ok(await seen(live, bit));
    await live.step(10);
    Object.assign(live.screen, { surfaces: [{ ...ledge, x1: ledge.x1 + by, x2: ledge.x2 + by }], occluders: [{ ...window, l: window.l + by, r: window.r + by }] });
    await live.step(10);
    assert.equal(pictureOf(bit) !== null, true, 'it goes on in its pictures');
    let { x } = bit, most = 0;
    live.runtime.on('drawn', () => { most = Math.max(most, Math.abs(bit.x - x)); x = bit.x; });
    if (how === 'throws') breaks(play, () => true); else live.runtime.setOwn('bit', { animations: how === 'goes' ? [] : live.sets.bit.map(recolored) });
    assert.ok(await live.until(() => it.over, 900));
    await live.step(3);
    assert.ok(Math.abs(bit.x - (100 + by + 700)) < 1 && most < 3 * bit.s, `${bit.x}, at most ${most} in a frame`);
  }, { errors: how === 'throws' ? 1 : 0, surfaces: [top], occluders: [window], options: { initialSpots: { bit: { surfaceId: 'w:top', at: 0.1, rest: 'stand' } } } });
});

test('in the hand, asleep, in a duel, in a group and in a Show me it stays what it is, whatever is laid in', () => page(['bit', 'zeus'], async (live, bit, zeus) => {
  const { runtime, step, until, sets } = live, sets2 = [sets.bit.map(recolored), [], sets.bit, sets.bit.slice(0, 2), sets.bit.map(one => renamed(one))];
  const stays = async (what, is) => { for (const animations of sets2) { const { gen } = bit; runtime.setOwn('bit', { animations }); await step(2); assert.deepEqual([is(), bit.gen], [true, gen], what); } runtime.setOwn('bit', { animations: sets.bit }); };
  live.input({ type: 'down', pointerId: 1, x: bit.x, y: bit.y - 6 * bit.s });
  live.input({ type: 'move', pointerId: 1, x: bit.x + 60, y: bit.y - 90, pressed: true });
  await step(5);
  assert.ok(bit.held, 'in the hand');
  await stays('held', () => bit.held);
  live.input({ type: 'up', pointerId: 1, x: bit.x, y: bit.y });
  assert.ok(await until(() => bit.idle, 600));
  // (Asleep by its own way, not by one of these: that goes on too.)
  runtime.setOwn('bit', { animations: [] });
  let naps = true, over = null;
  runtime.commands.run(bit, g => sleep(g, () => !naps, { minMs: 0, bed: false }));
  assert.ok(await until(() => bit.sleeping, 300));
  await stays('asleep', () => bit.sleeping);
  naps = false;
  assert.ok(await until(() => bit.idle, 600));
  runtime.showMe.play('zeus', 'fight.duel', { with: 'bit' }).then(answer => { over = answer; });
  assert.ok(await until(() => duelOn(bit), 900));
  await stays('in a duel, for a Show me', () => !!duelOn(bit) && !!duelOn(zeus));
  assert.ok(await until(() => over, 6000));
  assert.equal(over.played, true);
  let done = false;
  runtime.commands.runPair(bit, zeus, async (gA, gB) => { await Promise.all([walkTo(300)(gA), walkTo(800)(gB)]); done = true; });
  await step(5);
  await stays('in a group', () => !bit.idle && !zeus.idle);
  assert.ok(await until(() => done, 1500));
  assert.deepEqual([Math.round(bit.x), Math.round(zeus.x)], [300, 800]);
}));

// Their own life for a while, with somebody at the files and the settings all the time. (SEED=7 FRAMES=20000: others, and longer.)
test('whatever comes, goes, is picked, changed or throws while they live, nobody goes off the screen and nothing stays on', () => {
  const { SEED = 'a day', FRAMES = 6000 } = process.env, random = randomFrom(seedOf(SEED)), one = list => list[Math.floor(random() * list.length)], ids = ['bit', 'zeus', 'bee', 'clawd'];
  return page(ids, async live => {
    const { runtime, step, all, cast, sets, errors, saved } = live, now = Object.fromEntries(ids.map(id => [id, sets[id]])), broken = new Set(), seen = new Set();
    const give = (id, animations) => { now[id] = animations; runtime.setOwn(id, { animations }); };
    const DO = [id => give(id, now[id].filter(() => random() < 0.6)), id => give(id, sets[id]), id => give(id, sets[id].map(file => (random() < 0.3 ? recolored(file) : random() < 0.3 ? renamed(file) : file))),
      id => runtime.setCompanion(id, { plays: Object.fromEntries(Object.entries(picksOf(sets[id])).filter(() => random() < 0.6)) }), id => runtime.setCompanion(id, { plays: picksOf(sets[id]) }),
      id => runtime.setCompanion(id, { does: random() < 0.5 ? {} : { [`${id}.${sets[id].find(({ play }) => play.as === 'idle').play.id}`]: false } }), id => runtime.setCompanion(id, { skin: one(['original', 'gold', madeId(50)]) }),
      id => runtime.setOwn(id, { skins: random() < 0.5 ? [] : [paintedOf(read(id), 50)] }),
      id => { const play = one(all[id].design.plays ?? [null]); if (play && !broken.has(play)) { let left = Math.floor(random() * 80); broken.add(play); breaks(play, () => left-- <= 0); } }];
    runtime.on('drawn', () => { for (const id of ids) { const look = pictureOf(all[id]); if (look) { seen.add(`${id} ${look.slice(0, 15)}`); assert.ok(all[id].design.plays?.some(play => look.startsWith(play.id)), `${id}: ${look} is on, and gone`); } } });
    for (let frame = 0; frame < FRAMES; frame += 25) {
      await step(25);
      const id = one(ids);
      one(DO)(id);
      if (random() < 0.2) runtime.showMe.play(id, one(['near', 'far', 'nap', 'pests:bug'])).catch(() => {});
      assert.equal(cast.length, ids.length, `frame ${frame}`);
      for (const [key, text] of saved) if (key.startsWith('companion.')) assert.deepEqual(Object.keys(JSON.parse(text).plays).filter(as => !['walk', 'fly', 'sleep', 'attack'].includes(as)), []);
    }
    assert.ok(seen.size >= 6, `it saw something: ${[...seen]}`);
    assert.ok(errors.length && errors.length <= broken.size && errors.every(({ message }) => message === 'a broken animation'), `${errors.length} of ${broken.size}: ${[...new Set(errors.map(({ stack }) => stack))].slice(0, 2)}`);
    errors.length = 0;
  }, { options: { alive: true, activity: 'lively' } });
});
