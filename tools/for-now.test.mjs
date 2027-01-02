// What a page wants of a companion for a while (forNow): a level and switches over what the person chose, never saved and
// never among its settings.   node --test tools/for-now.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { can } from '../engine/catalog.js';
import { activityOf, ACTIVITY, keepsStill } from '../engine/activity.js';

const KEY = 'companion.bit', kept = { activity: 'calm', does: { poppixel: false } };
async function page(run, { saved = { [KEY]: JSON.stringify(kept) }, ...options } = {}) {
  const live = await startLive({ designs: { bit: design('bit'), frog: design('frog') }, saved, options: { gatherings: 'never', companions: ['bit'], ...options } });
  try { await live.step(3); return await run(live, live.all.bit); } finally { await live.stop(); }
}
const chosen = ({ activity, does }) => ({ activity, does });

test('it goes by what the page wants, and by its own settings again afterwards; those never change', () => page(async ({ runtime, saved, step }, me) => {
  const before = saved.get(KEY), told = [];
  runtime.on('change', change => told.push(change.type));
  assert.deepEqual([activityOf(me), can(me, 'poppixel'), can(me, 'colorcycle')], [ACTIVITY.calm, false, true]);
  const wants = { activity: 'lively', does: { poppixel: true, colorcycle: false } };
  runtime.forNow('bit', wants);
  wants.does.colorcycle = true;                                  // (its own copy)
  assert.deepEqual([activityOf(me), can(me, 'poppixel'), can(me, 'colorcycle')], [ACTIVITY.lively, true, false]);
  assert.deepEqual(chosen(runtime.getCompanion('bit')), kept);
  // Another one takes its place, whole. null: like everyone.
  runtime.forNow('bit', { activity: null });
  assert.deepEqual([me.activity, can(me, 'poppixel'), can(me, 'colorcycle')], [null, false, true]);
  runtime.forNow('bit', { does: { colorcycle: false } });
  assert.deepEqual([activityOf(me), can(me, 'poppixel'), can(me, 'colorcycle')], [ACTIVITY.calm, false, false]);
  runtime.forNow('bit', null);
  assert.deepEqual([activityOf(me), can(me, 'poppixel'), can(me, 'colorcycle')], [ACTIVITY.calm, false, true]);
  await step(2);
  assert.deepEqual([saved.get(KEY), told], [before, []], 'nothing is saved, and no menu hears of it');
}));

test('what the person changes counts at once, and ends what the page wanted there and nowhere else', () => page(async ({ runtime, saved }, me) => {
  const wants = { activity: 'lively', does: { colorcycle: false, minibits: false } };
  runtime.forNow('bit', wants);
  // Something else first: what the page wants stays, and isn't saved along with it.
  runtime.setCompanion('bit', { skin: 'gold' });
  assert.deepEqual([me.look.key, me.activity, can(me, 'colorcycle'), can(me, 'minibits')], ['gold', 'lively', false, false]);
  assert.deepEqual(chosen(JSON.parse(saved.get(KEY))), kept);
  // The menu changes one switch in what getCompanion says and gives all of them back.
  runtime.setCompanion('bit', { does: { ...runtime.getCompanion('bit').does, minibits: false } });
  runtime.setCompanion('bit', { does: { poppixel: false } });
  assert.deepEqual([me.activity, can(me, 'colorcycle'), can(me, 'minibits')], ['lively', false, true]);
  runtime.setCompanion('bit', { activity: 'chill' });
  assert.deepEqual([me.activity, can(me, 'colorcycle')], ['chill', false]);
  assert.deepEqual(chosen(JSON.parse(saved.get(KEY))), { activity: 'chill', does: { poppixel: false } });
  // The page asks anew: it counts again.
  runtime.forNow('bit', wants);
  assert.deepEqual([me.activity, can(me, 'minibits')], ['lively', false]);
}));

test('Still for now: it stops at once, and lives on afterwards', () => page(async ({ runtime, step }, me) => {
  runtime.forNow('bit', { activity: 'still' });
  await step(3);
  const at = [me.x, me.y];
  assert.ok(keepsStill(me));
  await step(1200);
  assert.deepEqual([me.x, me.y, me.moving], [...at, false]);
  runtime.forNow('bit', null);
  await step(3);
  assert.ok(!keepsStill(me) && me.living === me.gen, 'its own life goes on');
}, { saved: {} }));

test('one that comes later has it from the start; one with another design keeps it, and one that was taken away does not', () => page(async ({ runtime, all, step }) => {
  runtime.forNow('frog', { activity: 'still', does: { nap: false } });
  runtime.setOnScreen('frog', true);
  await step(1);
  assert.deepEqual([all.frog.activity, can(all.frog, 'nap')], ['still', false]);
  await runtime.replaceDesign('frog', design('frog'));
  assert.deepEqual([all.frog.activity, can(all.frog, 'nap'), runtime.getCompanion('frog').activity], ['still', false, null]);
  runtime.removeDesign('frog');
  await runtime.addDesign(design('frog'));
  assert.deepEqual([all.frog.activity, can(all.frog, 'nap')], [null, true]);
}));

test('what is no level and no switch counts as nothing wanted there; a companion there is none of is an error', () => page(async ({ runtime }, me) => {
  for (const wants of [{}, { activity: 'wild' }, { activity: 'toString' }, { does: { colorcycle: 'no', poppixel: null } }, { does: null }, undefined]) {
    runtime.forNow('bit', wants);
    assert.deepEqual([me.activity, can(me, 'poppixel'), can(me, 'colorcycle')], ['calm', false, true], JSON.stringify(wants));
  }
  assert.throws(() => runtime.forNow('nobody', { activity: 'still' }), /Unknown companion: nobody/);
}));
