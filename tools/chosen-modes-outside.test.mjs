// What runtime/README.md promises to a host that gives its companions modes: less motion until somebody has chosen one, the levels from
// before that count for nothing, a companion's own mode before it's here, while it's away and when it's back, and what becomes of the thing
// it is doing when its own mode gets calmer. The real runtime on a pretend clock.   node --test tools/chosen-modes-outside.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// (Something a companion begins by itself: only the runtime can start that.)
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (!url.endsWith('/runtime/index.js')) return result;
  return { ...result, source: result.source.toString().replace('inspect: { all, cast,', '$& run, runGroup,') };
} });
const { live, designs, WINDOW } = await import('./lib/live.mjs');
const { ACTIVITY, activity, activityOf, gatherings, keepsStill } = await import('../engine/activity.js');
const { row } = await import('../engine/mode-rules.js');
const { modeOf } = await import('../engine/modes.js');
const { doing } = await import('../engine/records.js');
const { wait } = await import('../engine/core.js');

const IDS = ['clawd', 'bit', 'clippy'], MODE_NAMES = ['ambient', 'relaxed', 'lively', 'wild'];
const hold = g => wait(60000, g), json = JSON.stringify;
// What one goes by: 'still' or a mode.
const goesBy = me => (keepsStill(me) ? 'still' : modeOf(me));

// These companions on the floor, with what was saved and these options, for one check.
let start = 0;
async function desk({ ids = IDS, saved = {}, ...options }, check) {
  const store = new Map(Object.entries(saved)), writes = [];
  const storage = { get: key => store.get(key) ?? null, set(key, value) { store.set(key, value); writes.push([key, value]); } };
  const w = await live(ids, { start: start += 1000000, storage, options, surfaces: [{ ...WINDOW, ownerId: 'desk' }] });
  try {
    const { runtime } = w, { inspect: rt, commands } = runtime;
    await w.until(() => rt.cast.every(me => me.anchor && !me.moving), 10000);
    ids.forEach((id, i) => w.place(id, 'floor', 480 + i * 320));
    await w.frame();
    await check({ w, runtime, rt, commands, store, writes, me: w.me, all: () => ids.map(id => goesBy(w.me(id))) });
  } finally { await w.close(); }
  assert.deepEqual(w.errors.map(String), []);
}

// ---------- less motion, and whether somebody has chosen ----------
for (const [what, options, wanted] of [
  ['nobody has chosen', { modeChosen: false }, ['still', 'still', 'still']],
  ['somebody has chosen', { modeChosen: true }, ['lively', 'lively', 'lively']],
  ['the host does not say whether somebody has', {}, ['lively', 'lively', 'lively']],
  ['nobody has chosen but for two of them', { modeChosen: false, looks: { bit: { mode: 'relaxed' }, clippy: { mode: 'still' } } }, ['still', 'relaxed', 'still']],
]) test(`with less motion and a mode, when ${what}`, () => desk({ mode: 'lively', reducedMotion: true, ...options }, async ({ all, rt }) => {
  assert.deepEqual(all(), wanted);
  assert.equal(rt.mode, 'lively');
}));

test('without less motion nobody keeps still, whether somebody has chosen or not', () => desk({ mode: 'relaxed', modeChosen: false }, async ({ all, runtime }) => {
  assert.deepEqual(all(), ['relaxed', 'relaxed', 'relaxed']);
  // The system can ask for it later, and stop asking.
  runtime.setOptions({ reducedMotion: true });
  assert.deepEqual(all(), ['still', 'still', 'still']);
  runtime.setOptions({ reducedMotion: false });
  assert.deepEqual(all(), ['relaxed', 'relaxed', 'relaxed']);
}));

test('a first choice of the mode that counts already ends that stillness, and is told though the mode is the same', async () => {
  for (const how of [{ chosen: true }, { chosen: true, gently: true }, undefined]) await desk({ mode: 'lively', modeChosen: false, reducedMotion: true }, async ({ all, runtime, commands, writes }) => {
    const told = [];
    runtime.on('mode', mode => told.push(mode));
    runtime.on('change', change => told.push(change.type));
    assert.equal(commands.setMode('lively', how), true);
    assert.deepEqual(all(), ['lively', 'lively', 'lively'], json(how));
    assert.ok(told.includes('options') && !told.includes('lively'), told.join());
    assert.deepEqual(writes, [], 'whether somebody has chosen is for the host to keep');
    // From then on less motion changes nothing any more.
    runtime.setOptions({ reducedMotion: false });
    runtime.setOptions({ reducedMotion: true });
    assert.deepEqual(all(), ['lively', 'lively', 'lively']);
  });
});

test('a change of the mode that nobody chose leaves them still, a chosen one does not', () => desk({ mode: 'lively', modeChosen: false, reducedMotion: true }, async ({ all, rt, commands }) => {
  assert.equal(commands.setMode('relaxed', { chosen: false }), true);
  assert.deepEqual([rt.mode, ...all()], ['relaxed', 'still', 'still', 'still']);
  assert.equal(commands.setMode('ambient', { chosen: true }), true);
  assert.deepEqual(all(), ['ambient', 'ambient', 'ambient']);
}));

test('with less motion an own mode has one of them move, and without it that one is still again', () => desk({ mode: 'lively', modeChosen: false, reducedMotion: true }, async ({ all, commands }) => {
  assert.equal(commands.setModeOf('bit', 'ambient'), true);
  assert.deepEqual(all(), ['still', 'ambient', 'still']);
  assert.equal(commands.setModeOf('bit', null), true);
  assert.deepEqual(all(), ['still', 'still', 'still']);
}));

test('those who keep still stay where they are, and live on once somebody has chosen', () => desk({ mode: 'lively', modeChosen: false, reducedMotion: true, alive: true }, async ({ w, rt, commands }) => {
  const places = () => rt.cast.map(me => [me.x, me.y, me.moving]), before = places();
  await w.play(90000, 40);
  assert.deepEqual(places(), before);
  commands.setMode('lively');
  await w.until(() => rt.cast.some(me => me.moving), 300000);
}));

// ---------- the levels from before ----------
const OLD = { activity: 'background', together: 'never', 'companion.clawd': json({ activity: 'still' }), 'companion.bit': json({ activity: 'background', skin: 'gold' }) };

for (const mode of MODE_NAMES) test(`the saved levels, Still and Background too, count for nothing in ${mode} and stay saved`, () => desk({ mode, saved: OLD }, async ({ all, me, runtime, store, writes }) => {
  assert.deepEqual(all(), [mode, mode, mode]);
  assert.equal(activity(), ACTIVITY.normal);
  for (const id of IDS) assert.equal(activityOf(me(id)), row(mode).much, `${id} goes at the pace of the mode`);
  assert.equal(gatherings().wait, row(mode).much.wait, "and so do the get-togethers, though 'never' is saved");
  assert.equal(runtime.getCompanion('bit').skin, 'gold', 'the rest of what was chosen counts');
  assert.deepEqual([writes, Object.fromEntries(store)], [[], OLD]);
}));

test('a level chosen while there is a mode changes nobody', () => desk({ mode: 'relaxed' }, async ({ all, runtime, me }) => {
  runtime.setOptions({ activity: 'background' });
  runtime.setCompanion('bit', { activity: 'still' });
  runtime.setCompanion('clippy', { activity: 'lively' });
  assert.deepEqual(all(), ['relaxed', 'relaxed', 'relaxed']);
  assert.equal(activity(), ACTIVITY.normal);
  assert.equal(activityOf(me('clippy')), row('relaxed').much);
}));

test('a level that was chosen before is no choice of a mode: with less motion they keep still', () => desk({ mode: 'lively', modeChosen: false, reducedMotion: true, saved: { activity: 'lively', 'companion.bit': json({ activity: 'calm' }) } },
  async ({ all }) => assert.deepEqual(all(), ['still', 'still', 'still'])));

test('get-togethers that the host switches off stay off with a mode', () => desk({ mode: 'wild', gatherings: 'never' }, async () => assert.equal(gatherings().wait, Infinity)));

test('without a mode everything is as before: the levels count, and there are no own modes', async () => {
  await desk({ saved: OLD, looks: { clippy: { mode: 'still' } } }, async ({ me, rt, commands }) => {
    assert.equal(rt.mode, null);
    assert.deepEqual(IDS.map(id => [keepsStill(me(id)), modeOf(me(id))]), [[true, null], [false, null], [false, null]]);
    assert.deepEqual([activity(), activityOf(me('bit')), activityOf(me('clippy'))], [ACTIVITY.background, ACTIVITY.background, ACTIVITY.background]);
    for (const mode of [...MODE_NAMES, 'still', null]) assert.equal(commands.setModeOf('bit', mode), false, String(mode));
    assert.equal(commands.setMode('wild', { chosen: true }), false);
    assert.deepEqual([keepsStill(me('bit')), activityOf(me('bit'))], [false, ACTIVITY.background]);
  });
  // Less motion goes by the level there, and not by what the host says of a mode.
  for (const modeChosen of [true, false]) await desk({ reducedMotion: true, modeChosen }, async ({ me }) => assert.ok(IDS.every(id => keepsStill(me(id)))));
  await desk({ reducedMotion: true, modeChosen: false, saved: { activity: 'calm' } }, async ({ me }) => assert.ok(IDS.every(id => !keepsStill(me(id)))));
});

// ---------- a companion's own mode ----------
test('an own mode takes effect at once, is told, goes with null, and is never saved', () => desk({ mode: 'relaxed', looks: { clippy: { mode: 'ambient' } } }, async ({ all, runtime, rt, commands, writes }) => {
  const told = [];
  runtime.on('change', ({ type, id }) => told.push(`${type} ${id}`));
  assert.deepEqual(IDS.map(rt.modeOf), [null, null, 'ambient']);
  for (const mode of [...MODE_NAMES, 'still']) {
    assert.equal(commands.setModeOf('bit', mode), true);
    assert.deepEqual([rt.modeOf('bit'), ...all()], [mode, 'relaxed', mode, 'ambient'], mode);
    assert.ok(told.splice(0).includes('companion bit'), mode);
  }
  // The screen's changes nothing for one that has its own.
  commands.setMode('wild');
  assert.deepEqual(all(), ['wild', 'still', 'ambient']);
  for (const id of ['bit', 'clippy']) assert.equal(commands.setModeOf(id, null), true);
  assert.deepEqual([...IDS.map(rt.modeOf), ...all()], [null, null, null, 'wild', 'wild', 'wild']);
  assert.deepEqual(writes, []);
  commands.setModeOf('bit', 'ambient');
  runtime.setCompanion('bit', { skin: 'gold' });
  const saved = writes.filter(([key]) => key === 'companion.bit');
  assert.ok(saved.length && saved.every(([, value]) => !('mode' in JSON.parse(value))) && !writes.some(([key]) => key.startsWith('mode')), 'nor along with something else');
}));

test('a word that is no mode is refused, and changes nothing', () => desk({ mode: 'lively', looks: { bit: { mode: 'ambient' } } }, async ({ all, rt, commands }) => {
  for (const word of ['dreamy', 'normal', 'Still', 'toString']) {
    assert.equal(commands.setModeOf('bit', word), false, word);
    assert.equal(rt.modeOf('bit'), 'ambient');
  }
  assert.deepEqual(all(), ['lively', 'ambient', 'lively']);
}));

test('any id is taken, also one that nothing is known of', () => desk({ mode: 'lively' }, async ({ all, rt, commands }) => {
  for (const id of ['my-000000000009', 'nobody', 'toString', '__proto__', 'constructor']) {
    assert.equal(rt.modeOf(id), null, id);
    assert.equal(commands.setModeOf(id, 'ambient'), true, id);
    assert.equal(rt.modeOf(id), 'ambient', id);
    assert.equal(commands.setModeOf(id, null), true, id);
    assert.equal(rt.modeOf(id), null, id);
  }
  assert.deepEqual(all(), ['lively', 'lively', 'lively']);
}));

const FROG = designs.frog;
const isThere = async ({ w, runtime, rt }) => {
  runtime.setOnScreen('frog', true);
  await w.until(() => rt.cast.some(me => me.design.id === 'frog' && me.anchor && !me.moving), 20000);
};
const comes = async all => { await all.runtime.addDesign(FROG); await isThere(all); };
test('one that comes later goes by its own mode from the start, given at creation or since', async t => {
  const warned = t.mock.method(console, 'warn', () => {});
  for (const own of ['ambient', 'still']) {
    await desk({ mode: 'lively', looks: { frog: { mode: own } } }, async all => {
      assert.equal(all.rt.modeOf('frog'), own);
      await comes(all);
      assert.equal(goesBy(all.me('frog')), own);
    });
    await desk({ mode: 'lively' }, async all => {
      assert.equal(all.commands.setModeOf('frog', own), true);
      await comes(all);
      assert.equal(goesBy(all.me('frog')), own);
    });
  }
  assert.equal(warned.mock.callCount(), 0, 'nobody is told off for a companion that comes later');
});

test('deleted and brought back, off the screen and on it, or with another design, it still has its own mode', () => desk({ mode: 'relaxed' }, async all => {
  const { runtime, rt, commands, me, writes } = all;
  await comes(all);
  commands.setModeOf('frog', 'still');
  await runtime.replaceDesign('frog', { ...FROG });
  assert.equal(goesBy(me('frog')), 'still', 'another design');
  runtime.setOnScreen('frog', false);
  await isThere(all);
  assert.equal(goesBy(me('frog')), 'still', 'off the screen and on it');
  runtime.removeDesign('frog');
  assert.equal(rt.modeOf('frog'), 'still', 'while it is away');
  await comes(all);
  assert.equal(goesBy(me('frog')), 'still', 'brought back');
  // Another one chosen, or none, while it is away.
  for (const [own, wanted] of [['ambient', 'ambient'], [null, 'relaxed']]) {
    runtime.removeDesign('frog');
    assert.equal(commands.setModeOf('frog', own), true);
    await comes(all);
    assert.deepEqual([rt.modeOf('frog'), goesBy(me('frog'))], [own, wanted]);
  }
  assert.ok(!writes.some(([key]) => key.startsWith('mode')));
}));

test('what a page wants of one for now goes before its own mode, until that is chosen anew', () => desk({ mode: 'lively', looks: { bit: { mode: 'still' } } }, async ({ runtime, commands, me }) => {
  runtime.forNow('clawd', { activity: 'still' });
  runtime.forNow('bit', { activity: 'lively' });
  assert.deepEqual([keepsStill(me('clawd')), keepsStill(me('bit'))], [true, false]);
  runtime.forNow('clawd', null);
  runtime.forNow('bit', null);
  assert.deepEqual([goesBy(me('clawd')), goesBy(me('bit'))], ['lively', 'still']);
  runtime.forNow('clawd', { activity: 'still' });
  commands.setModeOf('clawd', 'relaxed');
  assert.equal(goesBy(me('clawd')), 'relaxed', 'the choice does something at once');
}));

// ---------- what it is doing when its own mode gets calmer ----------
const BIG = { id: 'bug', turn: true }, MEDIUM = { id: 'game', size: 'medium' }, SMALL = { id: 'game', size: 'small' };

test('what is too loud for its new own mode ends, and nobody else is disturbed', () => desk({ mode: 'lively' }, async ({ w, rt, commands, me }) => {
  const [a, , c] = IDS.map(me);
  assert.ok(rt.run(a, BIG, hold));
  rt.run(c, SMALL, hold);
  await w.frame();
  const loud = doing(a), other = doing(c);
  assert.ok(loud && other);
  assert.equal(commands.setModeOf('clawd', 'ambient'), true);
  assert.ok(loud.over);
  await w.play(3000);
  assert.ok(a.idle && !doing(a) && a.anchor && !a.moving);
  assert.equal(doing(c), other);
  assert.equal(rt.run(a, BIG, hold), false, 'it begins nothing like that any more');
  // As everyone again, that is over.
  commands.setModeOf('clawd', null);
  assert.ok(rt.run(a, BIG, hold));
}));

test('gently it finishes what it is at, and begins nothing like it afterwards', () => desk({ mode: 'lively' }, async ({ w, rt, commands, me }) => {
  const a = me('clawd');
  let done = false;
  rt.run(a, BIG, async g => { await wait(1500, g); done = true; });
  await w.frame();
  const loud = doing(a);
  assert.equal(commands.setModeOf('clawd', 'ambient', { gently: true }), true);
  assert.equal(doing(a), loud);
  assert.equal(goesBy(a), 'ambient');
  await w.play(2500);
  assert.ok(done && loud.over);
  assert.equal(rt.run(a, BIG, hold), false);
}));

test('what still fits goes on, and so does what a person asked for', () => desk({ mode: 'lively' }, async ({ w, rt, commands, me }) => {
  const [a, b, c] = IDS.map(me);
  rt.run(a, SMALL, hold);
  rt.run(b, MEDIUM, hold);
  commands.run(c, hold);
  await w.frame();
  const before = [a, b, c].map(doing);
  assert.ok(before.every(Boolean));
  for (const [id, own] of [['clawd', 'ambient'], ['bit', 'relaxed'], ['clippy', 'ambient']]) commands.setModeOf(id, own);
  await w.play(500);
  assert.deepEqual([a, b, c].map(one => doing(one) === before[IDS.indexOf(one.design.id)]), [true, true, true]);
}));

test('Still as an own mode stops it where it is, gently or not', async () => {
  for (const gently of [false, true]) await desk({ mode: 'lively', alive: true }, async ({ w, rt, commands, me }) => {
    const a = me('clawd');
    assert.ok(rt.run(a, SMALL, hold));
    await w.frame();
    const its = doing(a);
    commands.setModeOf('clawd', 'still', { gently });
    assert.ok(its.over, `gently: ${gently}`);
    await w.play(1000);
    const at = [a.x, a.y];
    await w.play(60000, 40);
    assert.deepEqual([a.x, a.y, !!a.moving], [...at, false]);
    assert.equal(rt.run(a, SMALL, hold), false, 'it takes part in nothing');
  });
});

test('something for two ends for both when it is too loud for one of them, and gently it goes on', () => desk({ mode: 'lively' }, async ({ w, rt, commands, me }) => {
  const [a, b, c] = IDS.map(me);
  const play = async () => {
    assert.ok(rt.runGroup([a, b], MEDIUM, ([g]) => hold(g)));
    await w.until(() => doing(a) && doing(a) === doing(b), 3000);
    await w.frame();                                         // (only then it has begun: what hasn't ends gently, too)
    return doing(a);
  };
  rt.run(c, SMALL, hold);
  await w.frame();
  const other = doing(c);
  let game = await play();
  commands.setModeOf('bit', 'relaxed');
  assert.ok(!game.over, 'that still fits');
  commands.setModeOf('bit', 'ambient');
  assert.ok(game.over);
  await w.play(3000);
  assert.ok([a, b].every(one => one.idle && !doing(one)));
  assert.equal(doing(c), other);
  commands.setModeOf('bit', null);
  await w.play(1000);
  game = await play();
  commands.setModeOf('bit', 'ambient', { gently: true });
  await w.play(500);
  assert.ok(!game.over && doing(a) === game && doing(b) === game);
}));

test('one that loses its own louder mode goes by the calmer one of the screen, and one that keeps it does not', () => desk({ mode: 'ambient', looks: { clawd: { mode: 'lively' }, bit: { mode: 'relaxed' } } }, async ({ w, rt, commands, me }) => {
  const [a, b] = IDS.map(me);
  assert.ok(rt.run(a, BIG, hold));
  assert.ok(rt.run(b, MEDIUM, hold));
  await w.frame();
  const [loud, medium] = [doing(a), doing(b)];
  commands.setMode('relaxed');
  commands.setMode('ambient');
  assert.ok(!loud.over && !medium.over, "the screen's mode is not theirs");
  commands.setModeOf('clawd', null);
  assert.ok(loud.over && !medium.over);
}));
