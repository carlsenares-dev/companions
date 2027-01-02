// A companion's own mode while the runtime runs (setModeOf), who keeps still for less motion until a mode is chosen, and what the
// activity levels and "Getting together" saved before count for on a screen with a mode: nothing.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

registerHooks({ load(url, context, next) {
  const r = next(url, context);
  if (!url.endsWith('/runtime/index.js')) return r;
  return { ...r, source: r.source.toString().replace('inspect: { all, cast,', '$& run, runGroup,') };
} });
const { live, designs, WINDOW } = await import('./lib/live.mjs');
const { ACTIVITY, activity, activityOf, gatherings, keepsStill } = await import('../engine/activity.js');
const { wait } = await import('../engine/core.js');
const { row } = await import('../engine/mode-rules.js');
const { modeOf, screenMode } = await import('../engine/modes.js');
const { doing } = await import('../engine/records.js');

const IDS = ['clawd', 'explorer', 'bit'], BIG = { id: 'game', size: 'big' };
const hold = g => wait(10000, g);
// What is saved, as a host keeps it: only texts.
const storageOf = kept => ({ get: key => kept[key] ?? null, set(key, value) { kept[key] = String(value); } });
async function desk(t, options, kept = null) {
  const w = await live(IDS, { options, surfaces: [{ ...WINDOW, ownerId: 'desk' }], ...(kept && { storage: storageOf(kept) }) });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors.map(String), []); });
  const { runtime } = w, { inspect: rt, commands } = runtime;
  await w.until(() => rt.cast.every(me => me.idle));
  IDS.forEach((id, i) => w.place(id, 'floor', 480 + i * 320));
  await w.frame();
  return { w, runtime, rt, commands, members: IDS.map(id => w.me(id)), still: () => IDS.filter(id => keepsStill(w.me(id))) };
}

test('an own mode counts at once: what is louder than it allows ends, and what the others do goes on', async t => {
  const { w, runtime, rt, commands, members: [a, b] } = await desk(t, { mode: 'lively' }), heard = [];
  runtime.on('mode', mode => heard.push(mode));
  runtime.on('change', ({ type, id }) => heard.push([type, id]));
  for (const me of [a, b]) assert.ok(rt.run(me, BIG, hold));
  await w.frame();
  const theirs = doing(b);
  assert.equal(rt.modeOf('clawd'), null);
  assert.equal(commands.setModeOf('clawd', 'ambient'), true);
  assert.deepEqual([modeOf(a), modeOf(b), rt.mode, rt.modeOf('clawd')], ['ambient', 'lively', 'lively', 'ambient']);
  assert.equal(doing(a).id, 'stop');
  assert.ok(doing(b) === theirs);
  assert.deepEqual(heard, [['companion', 'clawd']]);
  assert.equal(commands.setModeOf('clawd', 'ambient'), true);
  assert.equal(heard.length, 1, 'the same once more is no change');
  await w.play(3000);
  assert.ok(a.idle && !rt.run(a, BIG, hold) && doing(b) === theirs);
  assert.equal(commands.setModeOf('clawd', null), true);
  assert.deepEqual([modeOf(a), a.mode, rt.modeOf('clawd')], ['lively', null, null]);
  assert.ok(rt.run(a, BIG, hold));
});

test('gently, what it is in the middle of may finish', async t => {
  const { w, rt, commands, members: [a] } = await desk(t, { mode: 'lively' });
  let ended = false;
  rt.run(a, BIG, async g => { await wait(1500, g); ended = true; });
  await w.frame();
  const record = doing(a);
  commands.setModeOf('clawd', 'ambient', { gently: true });
  assert.ok(doing(a) === record);
  await w.play(2000);
  assert.ok(ended && record.over && !rt.run(a, BIG, hold));
});

test('the calmest of a group decides: a mode of its own for one ends the game for all, and nobody else’s', async t => {
  const { w, rt, commands, members: [a, b, c] } = await desk(t, { mode: 'lively' });
  rt.runGroup([a, b], BIG, ([g]) => hold(g));
  await w.frame();
  const game = doing(a);
  assert.equal(game.runs.size, 2);
  commands.setModeOf('bit', 'ambient');
  assert.ok(doing(a) === game && doing(b) === game && modeOf(c) === 'ambient');
  commands.setModeOf('explorer', 'relaxed');
  assert.ok(game.over);
  await w.play(3000);
  assert.ok(a.idle && b.idle);
});

test('a party that began by itself ends when its host gets a calmer mode', async t => {
  const { w, runtime, commands } = await desk(t, { mode: 'lively' });
  runtime.setOptions({ alive: true });
  commands.setMode('wild');
  const party = () => [...screenMode.events.active].find(e => e.kind === 'party' && e.visible);
  await w.until(party, 60000);
  const own = party(), { id } = own.parent.design;
  commands.setModeOf(id, 'relaxed', { gently: true });
  assert.ok(!own.over);
  commands.setModeOf(id, 'ambient');
  assert.ok(own.over && !own.asked);
});

test('a guest who left a party has no say in it any more', async t => {
  const { w, rt, commands, members } = await desk(t, { mode: 'wild' }), [host] = members;
  // One that began by itself: what a person asked for ends in no mode.
  const party = screenMode.events.request('party');
  assert.ok(party.start(() => rt.run(host, 'party.host', hold)));
  await w.frame();
  const guests = members.slice(1);
  for (const guest of guests) assert.ok(party.start(() => rt.run(guest, { id: 'party.join', by: host }, hold)));
  await w.frame();
  assert.deepEqual(party.members(), members);
  const letGo = w.pickUp(guests[0].design.id);
  letGo();
  await w.frame();
  assert.deepEqual([party.over, party.members()], [false, [host, guests[1]]]);
  commands.setModeOf(guests[0].design.id, 'ambient');
  commands.setMode('lively', { gently: true });
  assert.ok(!party.over, 'the others dance on');
  commands.setModeOf(guests[1].design.id, 'ambient');
  assert.ok(party.over, 'one who is still there ends it');
});

test('Still as its own mode: it stops where it is and takes part in nothing, until it goes by the screen again', async t => {
  const { w, rt, commands, still, members: [a, b] } = await desk(t, { mode: 'lively' });
  rt.runGroup([a, b], BIG, ([g]) => hold(g));
  await w.frame();
  const game = doing(a);
  assert.equal(commands.setModeOf('clawd', 'still'), true);
  assert.deepEqual([still(), a.activity, a.mode, rt.modeOf('clawd')], [['clawd'], 'still', null, 'still']);
  await w.play(3000);
  assert.ok(game.over);
  assert.equal(rt.run(a, 'bug', hold), false);
  assert.ok(!rt.runGroup([b, a], BIG, ([g]) => hold(g)));
  commands.setMode('wild');
  assert.deepEqual(still(), ['clawd'], 'another mode of the screen changes nothing about that');
  commands.setModeOf('clawd', 'relaxed');
  assert.deepEqual([still(), a.activity, a.mode], [[], null, 'relaxed']);
  commands.setModeOf('clawd', 'still');
  commands.setModeOf('clawd', null);
  assert.deepEqual([still(), a.mode, modeOf(a)], [[], null, 'wild']);
});

test('one that comes later has the mode that was chosen for it, also after it was taken away', async t => {
  const { warn } = console, warned = [];
  console.warn = text => warned.push(text);
  t.after(() => { console.warn = warn; });
  const { w, runtime, rt, commands } = await desk(t, { mode: 'lively', looks: { made: { mode: 'ambient' }, clawd: { mode: 'wild' }, bit: { mode: 'dreamy' }, nobody: { skin: 'gold' } } });
  assert.deepEqual(warned.filter(text => /looks/.test(text)), ['Companions: no companion called nobody in looks; ignored.']);
  assert.deepEqual(['clawd', 'bit', 'explorer', 'made'].map(id => rt.modeOf(id)), ['wild', null, null, 'ambient']);
  const come = () => runtime.addDesign({ ...structuredClone(designs.bit), id: 'made', name: 'Made' });
  await come();
  assert.equal(modeOf(w.me('made')), 'ambient');
  runtime.removeDesign('made');
  assert.equal(rt.modeOf('made'), 'ambient');
  await come();
  assert.equal(modeOf(w.me('made')), 'ambient');
  runtime.removeDesign('made');
  commands.setModeOf('made', 'still');
  await come();
  assert.ok(keepsStill(w.me('made')));
});

test('it takes any id, and refuses a word that is no mode', async t => {
  const { rt, commands } = await desk(t, { mode: 'lively', looks: { clawd: { mode: 'relaxed' } } });
  for (const id of ['nobody', 'constructor', '__proto__', '']) {
    assert.equal(commands.setModeOf(id, 'ambient'), true, id);
    assert.equal(rt.modeOf(id), 'ambient', id);
    assert.equal(commands.setModeOf(id, null), true, id);
    assert.equal(rt.modeOf(id), null, id);
  }
  for (const bad of ['dreamy', '', undefined, 7, {}]) assert.equal(commands.setModeOf('clawd', bad), false, String(bad));
  assert.equal(rt.modeOf('clawd'), 'relaxed');
});

test('with less motion everybody keeps still until a mode is chosen, for one of them or for all', async t => {
  const { runtime, commands, still } = await desk(t, { mode: 'lively', modeChosen: false, reducedMotion: true, looks: { explorer: { mode: 'relaxed' } } }), modes = [];
  runtime.on('mode', mode => modes.push(mode));
  assert.deepEqual(still(), ['clawd', 'bit']);
  commands.setModeOf('clawd', 'lively');
  assert.deepEqual(still(), ['bit']);
  commands.setModeOf('clawd', null);
  assert.deepEqual(still(), ['clawd', 'bit']);
  runtime.setOptions({ reducedMotion: false });
  assert.deepEqual(still(), []);
  runtime.setOptions({ reducedMotion: true });
  assert.deepEqual(still(), ['clawd', 'bit']);
  runtime.setOptions({ activity: 'normal' });
  assert.deepEqual(still(), ['clawd', 'bit'], 'an activity level is no mode');
  assert.equal(commands.setMode('lively', { chosen: false }), true);
  assert.deepEqual(still(), ['clawd', 'bit']);
  assert.equal(commands.setMode('lively', { chosen: true }), true);
  assert.deepEqual([still(), modes], [[], []], 'the mode there is, chosen: no other mode, but they move');
  runtime.setOptions({ reducedMotion: false });
  runtime.setOptions({ reducedMotion: true });
  assert.deepEqual(still(), []);
});

test('a mode counts as chosen where nothing else is said', async t => {
  const { commands, still } = await desk(t, { mode: 'lively', reducedMotion: true });
  assert.deepEqual(still(), []);
  commands.setMode('relaxed', { chosen: false });
  assert.deepEqual(still(), IDS);
  commands.setMode('ambient');
  assert.deepEqual(still(), []);
});

const OLD = { activity: 'background', together: 'never', 'companion.clawd': '{"activity":"still"}', 'companion.bit': '{"activity":"chill"}' };

test('with a mode the saved activity levels count for nothing, Still included, and stay saved', async t => {
  const kept = { ...OLD }, { runtime, commands, still, members } = await desk(t, { mode: 'lively' }, kept);
  const follow = mode => {
    assert.deepEqual([still(), activity()], [[], ACTIVITY.normal]);
    for (const me of members) assert.equal(activityOf(me).rest, row(mode).much.rest, me.design.id);
  };
  follow('lively');
  for (const [key, text] of Object.entries(OLD)) assert.equal(kept[key], text, key);
  runtime.setCompanion('explorer', { activity: 'still' });
  runtime.setOptions({ activity: 'calm' });
  follow('lively');
  assert.deepEqual([kept.activity, JSON.parse(kept['companion.explorer']).activity], ['calm', 'still']);
  commands.setMode('wild');
  follow('wild');
});

test('without a mode they count as ever, and there is no mode for one alone', async t => {
  const { runtime, rt, commands, still, members: [, b] } = await desk(t, { looks: { explorer: { mode: 'ambient' } } }, { ...OLD });
  assert.deepEqual([still(), activity(), runtime.getOptions().gatherings], [['clawd'], ACTIVITY.background, 'never']);
  assert.equal(commands.setModeOf('explorer', 'ambient'), false);
  assert.deepEqual([rt.modeOf('explorer'), rt.mode, activityOf(b)], [null, null, ACTIVITY.background]);
});

test('with a mode "Getting together" is as often as the mode has it, whatever is saved, unless the host itself says how often', async t => {
  const kept = { ...OLD }, { w, runtime, commands } = await desk(t, { mode: 'lively' }, kept);
  assert.equal(gatherings().wait, row('lively').much.wait);
  runtime.setOptions({ gatherings: 'never' });                 // (from another page)
  assert.deepEqual([gatherings().wait, kept.together], [row('lively').much.wait, 'never']);
  runtime.setOptions({ alive: true });
  commands.setMode('wild');
  await w.until(() => [...screenMode.events.active].some(e => e.kind === 'party' && e.visible), 60000);
});

test('with a mode a host can still say that they never get together', async t => {
  const { runtime } = await desk(t, { mode: 'lively', gatherings: 'never' });
  assert.deepEqual([gatherings().wait, runtime.getOptions().gatherings], [Infinity, 'never']);
});

test('what a page wants of one for now comes before its own mode, until another one is chosen for it', async t => {
  const { runtime, commands, still } = await desk(t, { mode: 'lively', looks: { clawd: { mode: 'still' } } });
  runtime.forNow('clawd', { activity: 'lively' });
  assert.deepEqual(still(), []);
  runtime.forNow('clawd', null);
  assert.deepEqual(still(), ['clawd']);
  runtime.forNow('explorer', { activity: 'still', does: { think: false } });
  assert.deepEqual(still(), ['clawd', 'explorer']);
  // An older page saves another activity for it: that counts for nothing with a mode, and ends nothing.
  runtime.readCompanion('explorer', JSON.stringify({ activity: 'lively' }));
  assert.deepEqual(still(), ['clawd', 'explorer']);
  commands.setModeOf('explorer', 'ambient');
  assert.deepEqual(still(), ['clawd']);
});
