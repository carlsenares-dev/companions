// A person's own animations from a kept file into a running runtime (runtime/made.js): read, shown among the
// companion's own things, played on request (runtime/showme.js), and changed while they play.
//   node --test tools/plays-live.test.mjs
import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design as ours } from './live-runtime.mjs';
import { BITE, DANCE, PLAYED, WALK, plain } from './lib/hostile-designs.mjs';
import { readMade, writeMade } from '../engine/made-file.js';
import { bindMade } from '../runtime/made.js';

const id = 'my-robin0000001', name = `${id}.${DANCE}`;
const fileOf = design => writeMade({ design: { id, group: 'Yours', ...design } });
let live, made, tell, rev = 0;
beforeEach(async () => {
  live = await startLive({ designs: { bit: ours('bit') }, options: { alive: false, gatherings: 'never', companions: ['bit'] } });
  made = bindMade(live.runtime, { subscribe: fn => { tell = fn; return () => {}; }, list: async () => ({ rev: ++rev, files: [] }) });
  await made.ready;
});
afterEach(async () => { await live.stop(); });
// Kept anew by its host; steps until the runtime shows it.
async function keep(design) {
  tell({ id, rev: ++rev, text: fileOf(design) });
  let done = false;
  made.settled(id).then(() => { done = true; });
  for (let i = 0; i < 400 && !done; i++) await live.step();
  assert.ok(done && made.shown(id), JSON.stringify(made.problems()));
  return live.all[id];
}
// Plays one on request: { played, reason, looks: the pictures that were seen }.
async function show(key, each = () => {}) {
  const looks = new Set();
  let answer = null;
  live.runtime.showMe.play(id, key).then(a => { answer = a; });
  for (let i = 0; i < 4000 && !answer; i++) { await live.step(); const { variant } = live.all[id].pose; if (variant?.startsWith('my-')) looks.add(variant); each(i, looks); }
  return { ...answer, looks: [...looks].sort() };
}
const pictures = play => PLAYED.plays.find(p => p.id === play).steps.map(([look]) => look).filter((look, i, all) => all.indexOf(look) === i).sort();

test('kept with its companion, it is among its own things, and nothing in the file is more than before', async () => {
  const { design, locked } = readMade(fileOf(PLAYED), { id, source: true });
  assert.deepEqual([design.plays, locked], [PLAYED.plays, undefined]);
  assert.ok(!JSON.stringify(design.moves).includes('my-'));
  const me = await keep(PLAYED), entry = live.runtime.showMe.list(id).find(e => e.key === name);
  assert.deepEqual(me.design.moves.idle, [...PLAYED.moves.idle, name]);
  assert.ok(entry, 'Show me has it');
  assert.deepEqual([live.failed(), live.errors], [[], []]);
});

test('each plays where its moment is', async () => {
  await keep(PLAYED);
  await live.runtime.setOnScreen(id, true);
  for (const [key, play] of [[name, DANCE], ['pests:bug', BITE], ['near', WALK]]) {
    const got = await show(key);
    assert.equal(got.played, true, `${key}: ${got.reason}`);
    assert.deepEqual(got.looks, pictures(play), key);
    assert.equal(live.all[id].pose.variant, null, key);
  }
  assert.deepEqual([live.failed(), live.errors], [[], []]);
});

test('another drawing or none in the middle of one: the new design is there at once, without the old picture', async () => {
  await keep(PLAYED);
  await live.runtime.setOnScreen(id, true);
  let kept = null;
  await show(name, (i, looks) => { if (looks.size && !kept) kept = tell({ id, rev: ++rev, text: fileOf(plain()) }) ?? true; });
  assert.ok(kept, 'a picture was on');
  for (let i = 0; i < 60; i++) await live.step();
  const me = live.all[id];
  assert.deepEqual([me.design.plays, me.pose.variant, live.failed(), live.errors], [undefined, null, [], []]);
  // Its name is still known to the engine then, and does nothing.
  assert.equal((await show(name)).played, false);
});

test('one that rests in the skin worn says so', async () => {
  const me = await keep(PLAYED);
  await live.runtime.setOnScreen(id, true);
  me.design.plays = me.design.plays.map(play => ({ ...play, notIn: ['robin'] }));
  live.runtime.setCompanion(id, { skin: 'robin' });
  await live.step(5);
  assert.deepEqual(await show(name), { played: false, reason: 'skin', looks: [] });
  live.runtime.setCompanion(id, { skin: 'original' });
  await live.step(5);
  assert.equal((await show(name)).played, true);
});
