// What a test version starts at once (app/trials/): every thing that can be chosen for a fight does come, on a screen where everybody lives a life of
// their own and in any mode, and afterwards everything is as it was before; and in the calm modes somebody sets out for a roomier place.
import './as-staged.mjs';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { designs, live } from '../../tools/lib/live.mjs';
import { rollFor } from '../../tools/lib/rolls.mjs';
import { testDesign } from '../../tools/skin/test-design.mjs';
import { loadAbilities } from '../../engine/abilities.js';
import { duelOn } from '../../engine/duel.js';
import { onItsWay } from '../../engine/mode-steps.js';
import { setLessFlashing } from '../../engine/less-flashing.js';
import { DRAWN } from '../../engine/abilities/playerextras.js';
import { DRAWN as PLAYER_DRAWN } from '../../engine/abilities/playerfight.js';
import { RULES } from '../../engine/abilities/playerbedfight.js';

const [SKIN, OTHER] = ['skin-gardener', 'skin-keeper'];
for (const key of ['gardener', 'keeper']) { const design = testDesign(key); designs[design.id] = design; }
await loadAbilities(designs);
const { options, settled } = await import('../app/trials/fight-choices.js');
const { createFightTrials, createModeTrials } = await import('../app/trials/fight-trials.js');
const { pack, unpack } = await import('../app/trials/choice.js');

let world = null, start = 0;
afterEach(async () => { await world?.close(); world = null; });
const SURFACES = [{ id: 'one', ownerId: 'one', kind: 'edge', x1: 200, x2: 900, y: 500 }, { id: 'two', ownerId: 'two', kind: 'edge', x1: 950, x2: 1500, y: 350 }];
// others: who isn't there, but can come.
async function desk(ids, { mode = 'lively', alive = true, others = [], ...more } = {}) {
  await world?.close();
  const companions = [...new Set([...ids.filter(Boolean), 'fox', 'cat'])];
  world = await live([...new Set([...companions, ...others])], { size: 3, alive, start: start += 2e6, options: { mode, companions }, surfaces: SURFACES, ...more });
  await world.play(4000, 50);
  return world;
}
async function answerOf(promise) {
  let got;
  promise.then(answer => { got = answer; }, error => { got = { error }; });
  await world.until(() => got, 20000);
  assert.ifError(got.error);
  return got;
}
const now = () => JSON.stringify([DRAWN, PLAYER_DRAWN.beds, RULES]);

// ---------- what can be chosen ----------
test('a choice can be had as it is, and gets through the app whole, for anybody', () => {
  const mine = 'my-abcdefghijkl', all = { ...designs, [mine]: { ...designs.duck, id: mine } };
  for (const other of Object.keys(all)) for (const [left, right] of [['zeus', other], [other, SKIN], ['clawd', other], [other, mine]]) {
    if (left === right) continue;
    for (const { id } of options(all, { left, right }).things) {
      const first = options(all, { left, right, do: id }), { choice } = first;
      const ways = [choice, ...first.doers.map(by => ({ ...choice, by })), ...Object.entries(first.rows).flatMap(([key, list]) => list.filter(o => !o.disabled).map(o => ({ ...choice, [key]: o.id })))];
      for (const c of ways.map(way => settled(all, way))) {
        assert.equal(c.do, id);
        assert.deepEqual(settled(all, c), c, 'it stays as it is');
        const what = pack(c);
        assert.ok(what.length <= 64, what);
        assert.deepEqual(settled(all, { ...unpack(what), left: c.left, right: c.right }), c);
      }
    }
  }
});

test('only what these two can do is there to be chosen, and only who is there', () => {
  const things = (left, right) => options(designs, { left, right }).things.map(t => t.id);
  assert.deepEqual(things('zeus', 'hades'), ['fight', 'big', 'together']);
  assert.deepEqual(things('zeus', 'duck'), ['fight', 'big', 'friend', 'together']);
  assert.deepEqual(things(SKIN, OTHER), ['fight', 'big', 'weapon', 'armor', 'drink', 'charm', 'beds', 'together']);
  const couple = options(designs, { left: 'zeus', right: 'duck', do: 'together', which: 'twins' });
  assert.deepEqual([couple.choice.left, couple.choice.right, couple.choice.third, couple.who.left, couple.thirds], ['apollo', 'zeus' === couple.choice.right ? 'zeus' : 'duck', 'artemis', ['apollo'], ['artemis']]);
  // (Two gods who can't be fought by the first couple there is: another couple takes its place.)
  const four = Object.fromEntries(['apollo', 'artemis', 'aphrodite', 'ares'].map(id => [id, designs[id]]));
  assert.equal(options(four, { do: 'together' }).choice.which, 'lovers');
  // (With only a few of them there is no asking for anybody else.)
  const few = { duck: designs.duck, zeus: designs.zeus };
  for (const wanted of [{}, { do: 'together' }, { do: 'friend' }, { left: 'bit', right: 'bit' }]) {
    const { choice, thirds } = options(few, wanted);
    assert.deepEqual([[choice.left, choice.right].sort(), choice.third, choice.do, thirds], [['duck', 'zeus'], null, 'fight', []]);
  }
});

// ---------- that it comes ----------
const fighter = (D, id) => [...D.f].find(([me]) => me.design.id === id)[1];
const big = (id, name) => D => D.ultra?.by.design.id === id && (!name || fighter(D, id).ultra === name);
const used = id => D => fighter(D, id).kit.extra?.used;
const THINGS = [
  [{ left: 'zeus', right: 'hades', do: 'big', by: 'left', end: 'hits' }, big('zeus')], [{ left: 'zeus', right: 'hades', do: 'big', by: 'right', end: 'past' }, big('hades')],
  [{ left: 'duck', right: 'zeus', do: 'big', by: 'right' }, big('zeus')], [{ left: 'clawd', right: 'bit', do: 'big', by: 'left', which: 'ultrathink' }, big('clawd', 'ultrathink')],
  ...['box', 'sword', 'mace', 'bow', 'rod', 'blocks'].map(which => [{ left: SKIN, right: 'bit', do: 'weapon', by: 'left', which }, D => { const { attack } = fighter(D, SKIN); return attack?.id === which && attack.connected; }]),
  [{ left: SKIN, right: OTHER, do: 'armor', by: 'right' }, used(OTHER)], [{ left: SKIN, right: 'bit', do: 'drink', by: 'left', which: 'high' }, used(SKIN)], [{ left: SKIN, right: OTHER, do: 'charm', by: 'left' }, used(SKIN)],
  [{ left: SKIN, right: OTHER, do: 'beds', brings: 'dynamite', covers: 'wool' }, D => !!D.beds],
  [{ left: SKIN, right: OTHER, do: 'beds', brings: 'fall' }, D => D.beds?.told?.some(e => ['fell', 'saved'].includes(e.what)), 60000],
  [{ left: 'zeus', right: 'duck', do: 'friend', by: 'right', third: 'ghost', end: 'blow' }, D => D.help?.me.design.id === 'ghost'],
  ...[['apollo', 'cerberus', 'artemis', 'twins'], ['aphrodite', 'zeus', 'ares', 'lovers'], ['bit', 'zeus', 'byte', 'bits']].map(([left, right, third, which]) => [{ left, right, third, do: 'together', which }, D => D.help?.me.design.id === third]),
];
for (const [k, [c, came, most = 12000]] of THINGS.entries()) test(`it comes, soon, and leaves nothing behind: ${c.do} ${c.which ?? c.brings ?? c.end ?? ''} (${c.left}, ${c.right})`, async () => {
  for (const mode of [['ambient', 'relaxed'], ['lively', 'wild']][k % 2]) {
    const before = now(), w = await desk([c.left, c.right, c.third], { mode, seed: '1' });
    const does = w.runtime.inspect.cast.map(me => me.does), from = w.now;
    assert.deepEqual(await answerOf(createFightTrials(w.runtime).start({ ...unpack(pack(c)), left: c.left, right: c.right })), { ok: true }, mode);
    await w.until(() => { assert.ok(duelOn(), `${mode}: it is over, and it never came`); return came(duelOn()); });
    assert.ok(w.now - from < most, `${mode}: after ${w.now - from} ms`);
    await w.until(() => !duelOn());
    await w.play(200);
    assert.equal(now(), before);
    assert.ok(w.runtime.inspect.cast.every((me, i) => me.does === does[i]), 'their switches are as they were');
    assert.deepEqual(w.errors, []);
  }
});

test('one that is started while another one goes on takes its place, and it can be stopped', async () => {
  const before = now(), w = await desk([SKIN, OTHER, 'zeus', 'hades']), trials = createFightTrials(w.runtime);
  assert.deepEqual(await answerOf(trials.start({ left: SKIN, right: OTHER, do: 'weapon', by: 'left', which: 'rod' })), { ok: true });
  assert.notEqual(now(), before);
  assert.deepEqual(await answerOf(trials.start({ left: 'zeus', right: 'hades', do: 'big', by: 'left' })), { ok: true });
  assert.deepEqual(duelOn().fighters.map(me => me.design.id).sort(), ['hades', 'zeus']);
  await w.until(() => duelOn().ultra);
  trials.stop();
  await w.play(500);
  assert.deepEqual([duelOn(), now()], [null, before]);
  assert.deepEqual(w.errors, []);
});

test('two that are asked for at once: the second one counts, and nothing of the first one is left', async () => {
  const before = now(), w = await desk([SKIN, 'bit', 'zeus', 'hades']), trials = createFightTrials(w.runtime);
  const first = trials.start({ left: SKIN, right: 'bit', do: 'weapon', by: 'left', which: 'rod' }), second = trials.start({ left: 'zeus', right: 'hades', do: 'big', by: 'left' });
  assert.equal((await answerOf(first)).ok, false);
  assert.deepEqual(await answerOf(second), { ok: true });
  assert.deepEqual(duelOn().fighters.map(me => me.design.id).sort(), ['hades', 'zeus']);
  await w.until(() => !duelOn());
  await w.play(200);
  assert.deepEqual([now(), w.errors], [before, []]);
});

for (const [c, how] of [[{ do: 'friend', by: 'right', third: 'ghost', end: 'big' }, { wins: 4, help: true, big: true }], [{ do: 'friend', by: 'right', third: 'ghost', end: 'blow' }, { wins: 4, help: true, big: false }],
  [{ do: 'fight', end: 'chance' }, { wins: 7, pair: null, help: false, together: false }], [{ do: 'fight', end: 'three' }, { wins: 3 }], [{ do: 'fight', end: 'big' }, { help: false, big: true }], [{ do: 'fight', end: 'blow' }, { help: false, big: false }]]) {
  test(`a fight somebody asked for goes as it was asked for and isn't counted: ${c.do}, ${c.end}`, async () => {
    const kept = new Map([['gods.wins', '7']]), written = [];
    const w = await desk(['zeus', 'duck', 'ghost'], { storage: { get: key => kept.get(key) ?? null, set: (key, value) => { written.push(key); kept.set(key, value); } } });
    assert.deepEqual(await answerOf(createFightTrials(w.runtime).start({ left: 'zeus', right: 'duck', ...c })), { ok: true });
    const D = duelOn(), { favor } = D;
    for (const [key, value] of Object.entries(how)) assert.equal(favor[key], value, key);
    await w.until(() => !duelOn());
    await w.play(200);
    assert.equal(D.result.winner?.design.id, 'zeus');
    if ('big' in how) assert.equal(D.ultra?.by.design.id, how.big ? 'zeus' : undefined);
    assert.equal(kept.get('gods.wins'), '7');
    assert.deepEqual(written.filter(key => key.startsWith('gods.')), []);
  });
}

test('by chance is only how the god ends it: nobody comes into it, whatever would be drawn', async () => {
  const w = await desk(['zeus', 'bit', 'byte'], { storage: new Map([['gods.wins', '4']]) }), { random } = Math, roll = rollFor({ pair: 'hits', help: true, together: true, big: true }, { wins: 4 });
  Math.random = () => roll;
  try { assert.deepEqual(await answerOf(createFightTrials(w.runtime).start({ left: 'zeus', right: 'bit', do: 'fight', end: 'chance' })), { ok: true }); } finally { Math.random = random; }
  const { big, pair, help, together } = duelOn().favor;
  assert.deepEqual({ big, pair, help, together }, { big: true, pair: null, help: false, together: false });
});

test('with less flashing there are no big attacks to start, and without a window nobody falls off one', async () => {
  let w = await desk(['zeus', 'hades', 'clawd', SKIN, 'bit'], { alive: false }), trials = createFightTrials(w.runtime);
  setLessFlashing(true);
  try {
    for (const c of [{ left: 'zeus', right: 'hades', do: 'big', by: 'left' }, { left: 'clawd', right: 'bit', which: 'ultrathink', do: 'big', by: 'left' }, { left: 'zeus', right: 'bit', do: 'fight', end: 'big' }])
      assert.deepEqual(await answerOf(trials.start(c)), { ok: false, why: 'flashing', who: null });
    assert.equal(duelOn(), null);
    assert.deepEqual(await answerOf(trials.start({ left: SKIN, right: 'bit', do: 'weapon', by: 'left', which: 'bow' })), { ok: true });
  } finally { setLessFlashing(false); }
  w = await desk([SKIN, OTHER], { surfaces: [] });
  const before = now();
  assert.deepEqual(await createFightTrials(w.runtime).start({ left: SKIN, right: OTHER, do: 'beds', brings: 'fall' }), { ok: false, why: 'window', who: null });
  assert.deepEqual([duelOn(), now()], [null, before]);
});

test('it says who is in the way, and changes nothing then', async () => {
  const before = now(), w = await desk(['zeus', 'duck']), trials = createFightTrials(w.runtime), big = { left: 'zeus', right: 'duck', do: 'big', by: 'left' };
  assert.deepEqual(await trials.start({ ...big, right: 'bit' }, ['bit']), { ok: false, why: 'elsewhere', who: 'bit' });
  assert.deepEqual(membersHere(w), ['cat', 'duck', 'fox', 'zeus']);
  assert.deepEqual(await trials.start({ left: 'zeus', right: 'duck', do: 'weapon', by: 'left', which: 'bow' }), { ok: false, why: 'impossible', who: null });
  assert.deepEqual(await trials.start({ left: 'zeus', right: 'duck', do: 'friend' }), { ok: false, why: 'impossible', who: null }, 'nobody was named who helps');
  await w.until(() => w.me('duck').anchor && !w.me('duck').moving);
  const letGo = w.pickUp('duck');
  assert.deepEqual(await trials.start(big), { ok: false, why: 'busy', who: 'duck' });
  letGo();
  await w.until(() => w.me('duck').anchor && !w.me('duck').held);
  w.runtime.setCompanion('duck', { does: { 'fight.duel': false } });
  assert.deepEqual(await trials.start(big), { ok: false, why: 'impossible', who: 'duck' });
  assert.deepEqual([duelOn(), now()], [null, before]);
});

// ---------- who comes for it ----------
const onScreen = w => w.runtime.inspect.cast.map(me => me.design.id).sort(), membersHere = w => [...w.runtime.getOptions().companions].sort();
const BIG = { left: 'zeus', right: 'duck', do: 'big', by: 'left' }, FRIEND = { left: 'zeus', right: 'duck', do: 'friend', by: 'right', third: 'ghost', end: 'blow' };
// A screen of ids, and everybody else can come. heard: the changes of who is on it.
async function visited(ids, more) {
  const w = await desk(ids, { others: ['zeus', 'duck', 'ghost', SKIN, OTHER], ...more }), trials = createFightTrials(w.runtime), was = onScreen(w), heard = [];
  w.runtime.on('change', c => { if (c.type === 'onScreen') heard.push([c.id, c.on]); });
  return { w, trials, was, heard };
}
const gone = (w, was) => w.until(() => onScreen(w).join() === was.join(), 60000);

for (const mode of ['ambient', 'lively']) for (const [c, here] of [[BIG, ['zeus']], [BIG, []], [FRIEND, ['zeus', 'duck']], [FRIEND, []]]) {
  test(`whoever came only for it goes again, and was never switched on: ${c.do}, ${here.length} here (${mode})`, async () => {
    const before = now(), { w, trials, was, heard } = await visited(here, { mode });
    assert.deepEqual(await answerOf(trials.start(c)), { ok: true });
    assert.deepEqual([c.left, c.right, c.third].filter(Boolean).filter(id => !onScreen(w).includes(id)), []);
    assert.deepEqual(membersHere(w), was);
    if (c.third) await w.until(() => duelOn()?.help?.me.design.id === c.third);
    await w.until(() => !duelOn());
    await gone(w, was);
    await w.play(3000);
    assert.deepEqual([onScreen(w), membersHere(w), heard, now(), w.errors], [was, was, [], before, []]);
  });
}

test('called off, it sends its guests away as well', async () => {
  const { w, trials, was } = await visited(['zeus']);
  assert.deepEqual(await answerOf(trials.start(FRIEND)), { ok: true });
  trials.stop();
  await gone(w, was);
  assert.deepEqual([duelOn(), w.errors], [null, []]);
});

test('when it can\'t begin, nobody stays either', async () => {
  const { w, trials, was } = await visited([SKIN, 'zeus'], { surfaces: [] });
  assert.deepEqual(await trials.start({ left: SKIN, right: OTHER, do: 'beds', brings: 'fall' }), { ok: false, why: 'window', who: null });
  await gone(w, was);
  // (Somebody picks up the one it is for before it has begun.)
  const started = trials.start(BIG);
  const letGo = w.pickUp('zeus');
  assert.equal((await answerOf(started)).ok, false);
  letGo();
  await w.until(() => !onScreen(w).includes('duck'));
  assert.deepEqual([duelOn(), w.errors], [null, []]);
});

test('whoever can be seen not to do it doesn\'t come at all', async () => {
  const { w, trials, was } = await visited(['zeus']), came = [];
  w.runtime.on('change', c => { if (c.type === 'visit') came.push(c.id); });
  assert.equal((await trials.start({ left: 'zeus', right: 'duck', do: 'weapon', by: 'left', which: 'bow' })).why, 'impossible');
  setLessFlashing(true);
  try { assert.equal((await trials.start(BIG)).why, 'flashing'); } finally { setLessFlashing(false); }
  assert.deepEqual([onScreen(w), came], [was, []]);
});

test('a guest somebody picked up or switched on meanwhile stays, the other one goes', async () => {
  const { w, trials, heard } = await visited([]);
  assert.deepEqual(await answerOf(trials.start(FRIEND)), { ok: true });
  w.runtime.setOnScreen('zeus', true);
  await w.play(100);
  assert.ok(duelOn(), 'it goes on');
  await w.until(() => w.me('ghost').anchor && w.me('ghost').bbox && !w.me('ghost').held && !duelOn()?.help);
  const letGo = w.pickUp('ghost');
  await w.play(300);
  letGo();
  await w.until(() => !duelOn());
  await w.until(() => !onScreen(w).includes('duck'), 60000);
  await w.play(20000);
  assert.deepEqual([onScreen(w), membersHere(w), heard], [['cat', 'fox', 'ghost', 'zeus'], ['cat', 'fox', 'zeus'], [['zeus', true]]]);
  // (It lives there like the others. Started again, it stays just the same; switched on and off in the menu, it is gone.)
  assert.ok(w.me('ghost').living === w.me('ghost').gen || !w.me('ghost').idle);
  assert.deepEqual(await answerOf(trials.start(FRIEND)), { ok: true });
  trials.stop();
  await w.until(() => !onScreen(w).includes('duck'), 60000);
  await w.play(5000);
  assert.ok(onScreen(w).includes('ghost'));
  w.runtime.setOnScreen('ghost', true); w.runtime.setOnScreen('ghost', false);
  assert.deepEqual([onScreen(w), w.errors], [['cat', 'fox', 'zeus'], []]);
});

test('a guest needed for the next one stays for that', async () => {
  const { w, trials, was } = await visited(['zeus']), left = [];
  assert.deepEqual(await answerOf(trials.start(BIG)), { ok: true });
  w.runtime.on('change', c => { if (c.type === 'visit' && !c.on) left.push(c.id); });
  assert.deepEqual(await answerOf(trials.start({ ...FRIEND, third: 'ghost' })), { ok: true });
  await w.until(() => duelOn()?.help?.me.design.id === 'ghost');
  assert.deepEqual(left, []);
  await w.until(() => !duelOn());
  await gone(w, was);
  assert.deepEqual([left.sort(), w.errors], [['duck', 'ghost'], []]);
});

// ---------- the calm modes ----------
test('spreading: whoever stands in a crowd sets out at once, and only in a mode where they do that', async () => {
  const four = ['bit', 'clawd', 'ares', 'chrome'];
  let w = await desk(four, { mode: 'ambient', alive: false });
  for (const [i, id] of four.entries()) w.place(id, 'floor', 300 + 60 * i);
  await w.play(200);
  assert.deepEqual(await answerOf(createModeTrials(w.runtime).spread()), { ok: true });
  await w.until(() => w.runtime.inspect.cast.some(onItsWay), 2000);
  // (Asked again meanwhile: nobody else sets out, and the place is still one to go to.)
  const going = w.runtime.inspect.cast.find(onItsWay);
  assert.deepEqual(await createModeTrials(w.runtime).spread(), { ok: false, why: 'busy', who: going.design.id });
  w = await desk(four, { mode: 'lively' });
  assert.deepEqual(await createModeTrials(w.runtime).spread(), { ok: false, why: 'mode', who: null });
});
