// The live test's checks (live/checks.mjs) on a made-up desktop (live-desktop.mjs): a good app passes all
// of them, each thing that goes wrong is noticed by the checks it concerns and no others, and what the
// app can't help is "not tested", never a pass and never its fault.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { liveTest } from './live/checks.mjs';
import { desktop } from './live-desktop.mjs';

async function run(wrong = [], { system, only } = {}) {
  const pictures = [], { results, notes } = await liveTest({ ...desktop({ wrong, system }), ...(only ? { only } : {}), picture: (part, name) => pictures.push(name) });
  const of = status => results.filter(r => r.status === status);
  return { results, notes, pictures, failed: of('FAIL'), open: of('not tested'), one: name => results.find(r => r.name.includes(name)) };
}
const names = list => list.map(r => r.name);
const only = (list, ...parts) => { assert.equal(list.length, parts.length, names(list).join(' | ') || 'none'); parts.forEach((part, i) => assert.ok(list[i].name.includes(part), `${list[i].name}: not ${part}`)); };

test('a good app passes everything, on both systems', async () => {
  for (const system of ['macOS', 'Windows']) {
    const r = await run([], { system });
    assert.deepEqual([names(r.failed), names(r.open), r.pictures], [[], [], []]);
    assert.ok(r.results.length > 35);
    assert.match(r.one('goes full screen').detail, system === 'Windows' ? /hidden and paused/ : /bit on floor/);
  }
});

test('only the parts that are asked for run', async () => {
  const { results } = await run([], { only: ['start'] });
  assert.deepEqual([...new Set(results.map(r => r.part))], ['start']);
});

// ---------- full screen ----------
test('full screen that never came about is not tested, and one the app misses fails', async () => {
  const refused = await run(['full screen refused'], { only: ['screen'] });
  only(refused.open, 'goes full screen');
  assert.deepEqual(names(refused.failed), []);
  for (const system of ['macOS', 'Windows']) {
    const missed = await run(['full screen not noticed'], { only: ['screen'], system });
    only(missed.failed, 'goes full screen');
    assert.match(missed.failed[0].detail, /the app has not noticed/);
  }
});

test('in full screen, old lines, silence and a companion that is gone are no pass', async () => {
  const silent = await run(['silent in full screen'], { only: ['screen'] });
  assert.match(silent.one('goes full screen').detail, /the log says nothing new/);
  const gone = await run(['one vanishes'], { only: ['screen'] });
  only(gone.failed, 'goes full screen', 'everyone was there to the end');
  assert.match(gone.failed[0].detail, /robot: it is not on this screen/);
  assert.match(gone.failed[1].detail, /robot went missing/);
});

test('a body above the screen fails, also in full screen', async () => {
  const r = await run(['no room above'], { only: ['screen'] });
  only(r.failed, 'too close to the top', 'over the whole screen', 'goes full screen');
  for (const f of r.failed) assert.match(f.detail, /px of its body are off the screen/);
  assert.equal(r.pictures.length >= 3, true);
});

// ---------- who is there ----------
test('a companion that was asked for and never comes fails the start', async () => {
  const r = await run(['one never comes'], { only: ['windows'] });
  assert.match(r.failed[0].detail, /asked for bit, robot, but robot did not come/);
});

// ---------- windows ----------
test("only the test's own window counts, and choosing another first is no failure", async () => {
  const other = await run(['another window'], { only: ['windows', 'life', 'travel'] });
  assert.deepEqual([names(other.failed), names(other.open)], [[], []]);
  assert.match(other.one('finds the test').detail, /th time/);
  assert.ok(other.notes.some(n => n.includes('win:7:top')));
  const never = await run(['another window', 'never a window'], { only: ['windows', 'life'] });
  only(never.failed, "finds the test's window by itself", 'left alone');
});

test('a window that moves or closes: left behind and in the air fail', async () => {
  only((await run(['left behind'], { only: ['windows'] })).failed, 'when the window moves');
  const air = await run(['stays in the air'], { only: ['windows'] });
  only(air.failed, 'when the window closes', 'when the settings window closes');
  assert.match(air.failed[0].detail, /it still stands on win:/);
});

test('a long way to where it is sent is no failure', async () => {
  assert.deepEqual(names((await run(['takes its time'], { only: ['windows', 'travel'] })).failed), []);
});

test('one that ignores where it is sent fails there, and what needs it is not tested', async () => {
  const r = await run(['ignores go'], { only: ['windows'] });
  assert.equal(r.one('gets onto the top').status, 'FAIL');
  assert.equal(r.one('when the window moves').status, 'not tested');
  assert.equal(r.one('when the window closes').status, 'not tested');
});

// ---------- the settings window ----------
test('the settings window is that window, not another one that turns up', async () => {
  const r = await run(['settings left out'], { only: ['windows'] });
  only(r.failed, 'can stand on the settings window');
  assert.match(r.failed[0].detail, /win:5e7\) is not in the companions' world/);
  only(r.open, 'when the settings window closes');
  only((await run(['settings stay open'], { only: ['windows'] })).failed, 'when the settings window closes');
  const ghost = await run(['settings stay in the world'], { only: ['windows'] });
  only(ghost.failed, 'when the settings window closes');
  assert.match(ghost.failed[0].detail, /still in the app's world/);
});
test("a Show me from the settings window counts only when the window's page got its answer", async () => {
  const deaf = await run(['settings hear nothing'], { only: ['windows'] });
  only(deaf.failed, 'Show me in the settings window');
  assert.match(deaf.failed[0].detail, /never got an answer/);
});

// ---------- Show me ----------
test('Show me: nothing happening, a trip it denies and an answer to another one all fail', async () => {
  const nothing = await run(['nothing happens'], { only: ['travel'] });
  only(nothing.failed, ...['bit', 'robot'].flatMap(id => ['jetpack', 'parachute'].map(key => `${key} (${id}), nothing but the floor`)));
  assert.match(nothing.failed[0].detail, /says it played, but the companion never set off/);
  const denied = await run(['moves but says no'], { only: ['travel'] });
  assert.equal(denied.failed.length, 16);
  assert.match(denied.failed[0].detail, /says it did not play: room \(the companion travelled\)/);
  const another = await run(['answers another'], { only: ['travel'] });
  assert.equal(another.failed.length, 16);
  assert.match(another.failed[0].detail, /did not answer/);
});

test('Show me: no room is not tested with only the floor, and fails with a window', async () => {
  const floor = await run(['no room on the floor'], { only: ['travel'] });
  assert.deepEqual([floor.failed.length, floor.open.length], [0, 8]);
  const always = await run(['says no and stays'], { only: ['travel'] });
  assert.deepEqual([always.failed.length, always.open.length], [8, 8]);
  assert.ok(always.failed.every(f => f.name.includes('with a window')));
});

// ---------- the rest ----------
test('a crash on quitting and a busy app at rest fail', async () => {
  const crash = await run(['crashes on quit'], { only: ['start'] });
  only(crash.failed, 'quits cleanly');
  assert.match(crash.failed[0].detail, /exit code 3/);
  only((await run(['busy at rest'], { only: ['rest'] })).failed, 'resting, it uses less than 20 %');
});
