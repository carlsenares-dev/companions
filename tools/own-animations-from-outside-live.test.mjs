// A person's animations (maker/own-animations.js) in the real runtime: what somebody sees when one is used, picked, changed, renamed,
// deleted and brought back, also while the companion is just playing it; for a companion that isn't on screen or isn't loaded; over
// another start; with a storage that is full; and after we have drawn the companion anew.
//   node --test tools/own-animations-from-outside-live.test.mjs            OWN_ANIMATIONS=<a file>: the module from there
import { BIT, JELLY, accepted, createAnimations, designOf, listOf, moduleTest, redrawn, refused, restsOf, rowOf } from './lib/animation-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { startLive } from './live-runtime.mjs';
import { writeAnimation } from '../engine/own-file.js';
import { createDrafts } from '../maker/drafts.js';
import { createMade } from '../maker/companions.js';
import { createKept } from '../preview/kept.js';
import { isSwitched, marked, markedMoments, stand } from './lib/marked-plays.mjs';
import { madeId, sixOf } from './lib/our-plays.mjs';

const live = (name, run, timeout = 60000) => moduleTest(import.meta.url, name, { timeout }, run);
const newHost = () => createKept({ setOnScreen() {} }), textOf = (file, companion = BIT) => writeAnimation({ for: companion, ...file });
const put = (host, files, companion = BIT) => Promise.all(files.map(file => host.save(file.play.id, textOf(file, companion), 0)));
// What the editor gives of one: the name in it says nothing.
const outOf = ({ play, ...file }) => ({ ...file, play: { ...play, name: 'Unnamed' } });
function kept(runtime, host) {
  const made = createMade({ runtime, host }), drafts = createDrafts({ host, made });
  return { drafts, animations: createAnimations({ runtime, made, drafts, host }) };
}
// One companion on the floor, who does nothing by itself, with what is in the host.
const page = (run, { host = newHost(), companion = BIT, ...more } = {}) => stand([companion], async (its, me) => {
  const { drafts, animations } = kept(its.runtime, host);
  try { await animations.ready; await its.step(4); return await run({ ...its, host, animations, me, companion }); } finally { drafts.stop(); }
}, more);
// It does that once: the animations that were seen, ['walk 1', …], by their moment and version.
async function watched({ step, seen, begin, companion }, as, name) {
  const it = begin(companion, as, { name }), marks = new Set();
  for (let i = 0; i < 2600 && !it.over; i++) { await step(); for (const mark of seen()) marks.add(mark.split('.')[0]); }
  assert.ok(it.over, `${as}: it comes to an end`);
  await step(6);
  assert.deepEqual(seen(), [], 'no picture stays on');
  return [...marks].sort();
}

for (const [companion, as] of [[BIT, 'walk'], [BIT, 'sleep'], [BIT, 'attack'], [BIT, 'idle'], [BIT, 'dance'], [JELLY, 'fly']]) live(`${companion}, ${as}: what is seen on the page is what was used, picked, deleted and brought back.`, async () => {
  const host = newHost(), files = markedMoments(designOf(companion)), second = markedMoments(designOf(companion), 2)[as], { id } = files[as].play;
  await put(host, Object.values(files), companion);
  await page(async its => {
    const { animations } = its, see = () => watched(its, as, id);
    if (!isSwitched(as)) {
      assert.deepEqual(await see(), [], 'nobody has picked it yet');
      accepted(await animations.pick(companion, as, id), id);
    }
    assert.deepEqual(await see(), [`${as} 1`]);
    accepted(await animations.open(companion, { animation: id }), id);
    const used = accepted(await animations.use(companion, id, { ...outOf(second), name: 'Mine' }), id);
    assert.deepEqual([used.on, used.why, used.pushed, await see()], [true, null, [], [`${as} 2`]]);
    if (!isSwitched(as)) {
      assert.equal((await animations.pick(companion, as, null)).refused, undefined);
      assert.deepEqual(await see(), []);
      accepted(await animations.pick(companion, as, id), id);
      const { rev } = accepted(await animations.remove(companion, id), id);
      assert.deepEqual(await see(), [], 'it does it by itself while that one is away');
      accepted(await animations.restore(companion, id, rev), id);
    }
    assert.deepEqual(await see(), [`${as} 2`]);
  }, { host, companion });
});

live('While it sleeps in its animation, nothing about the others, no name and no draft ends that; only when that one changes it sleeps on without.', async () => {
  const host = newHost(), files = markedMoments(designOf(BIT)), second = markedMoments(designOf(BIT), 2), { walk, sleep, idle, attack } = Object.fromEntries(Object.entries(files).map(([as, { play }]) => [as, play.id]));
  await put(host, Object.values(files));
  await page(async ({ runtime, animations, step, seen, begin, me, until }) => {
    for (const [as, id] of [['walk', walk], ['sleep', sleep]]) accepted(await animations.pick(BIT, as, id), id);
    begin(BIT, 'sleep');
    assert.ok(await until(() => me.sleeping && seen().some(mark => mark.startsWith('sleep 1'))), 'it sleeps in its pictures');
    const { gen } = me, frames = async () => { const all = []; for (let i = 0; i < 6; i++) { await step(); all.push(seen().map(mark => mark.split('.')[0]).join()); } return all; }, sleeps = (await frames()).slice(0, 6);
    assert.ok(sleeps.every(mark => mark === 'sleep 1'), `${sleeps}`);
    let rev = null;
    const does = {
      'another name': () => animations.rename(BIT, sleep, 'Nap'),
      'a draft of it': async () => { await animations.open(BIT, { animation: sleep }); return animations.keep(BIT, sleep, outOf(second.sleep), 'Nap'); },
      'the end of that draft': () => animations.discard(BIT, sleep),
      'another one picked for its attack': () => animations.pick(BIT, 'attack', attack),
      'one switched off': () => animations.turn(BIT, idle, false),
      'the walk changed': async () => { await animations.open(BIT, { animation: walk }); return animations.use(BIT, walk, { ...outOf(second.walk), name: 'Walk' }); },
      'the walk not picked': () => animations.pick(BIT, 'walk', null),
      'the attack deleted': async () => { const answer = await animations.remove(BIT, attack); ({ rev } = answer); return answer; },
      'the attack back': () => animations.restore(BIT, attack, rev),
      'the same one picked again': () => animations.pick(BIT, 'sleep', sleep),
    };
    for (const [what, go] of Object.entries(does)) {
      assert.equal((await go()).refused, undefined, what);
      assert.deepEqual([await frames(), me.gen, me.sleeping], [Array(6).fill('sleep 1'), gen, true], `after ${what}`);
    }
    await animations.open(BIT, { animation: sleep });
    accepted(await animations.use(BIT, sleep, { ...outOf(second.sleep), name: 'Nap' }), sleep);
    assert.ok((await frames()).every(mark => !mark.includes('sleep 1')), 'the old pictures are gone at once');
    assert.deepEqual([me.gen, me.sleeping], [gen, true], 'and it sleeps on');
    assert.equal(runtime.getCompanion(BIT).plays.sleep, sleep);
  }, { host });
});

live('One for now and then that is just playing is over when a choice for another moment takes its room, and the answer names it.', async () => {
  const host = newHost(), files = markedMoments(designOf(BIT)), many = Array.from({ length: 8 }, (_, i) => marked(sixOf(files.idle, 80 + i)));
  await put(host, [...many, files.walk, files.sleep, files.attack]);
  await page(async ({ runtime, animations, step, seen, begin, until }) => {
    const playing = () => many.map(({ play }) => play.id).filter(id => !runtime.getOwn(BIT).rests.some(one => one.id === id));
    let out = null;
    for (const as of ['walk', 'sleep', 'attack']) {
      const before = playing(), last = before.at(-1), it = begin(BIT, 'idle', { name: last });
      assert.ok(before.length > 1 && await until(() => seen().some(mark => mark.startsWith('idle'))), 'it plays');
      const { pushed } = accepted(await animations.pick(BIT, as, files[as].play.id)), gone = before.filter(id => !playing().includes(id));
      assert.deepEqual(pushed.map(({ id }) => id), gone, as);
      await step(2);
      if (gone.includes(last)) { out = last; assert.deepEqual(seen(), [], 'its picture is off'); } else assert.ok(seen().length || it.over, 'the others go on');
      assert.ok(await until(() => it.over, 2600));
      await step(6);
      if (out) break;
    }
    assert.ok(out, 'one of the three took room');
    assert.equal(restsOf(rowOf({ animations }, BIT, out)), 'room');
  }, { host });
});

live('For one that isn’t on screen, and one that isn’t loaded, the choice is saved, nobody comes for it, and it plays after another start.', async () => {
  const host = newHost(), bits = markedMoments(designOf(BIT)), jellies = markedMoments(designOf(JELLY)), fly = { ...jellies.fly, play: { ...jellies.fly.play, id: madeId(21) } };
  await put(host, [bits.walk]);
  await put(host, [fly], JELLY);
  const catalog = [BIT, JELLY].map(id => ({ id, name: id })), load = async ids => Object.fromEntries(ids.map(id => [id, structuredClone(designOf(id))])), calm = { alive: false, gatherings: 'never', size: 4 };
  const its = await startLive({ designs: { [BIT]: structuredClone(designOf(BIT)) }, catalog, load, options: { ...calm, companions: [] } });
  let saved;
  try {
    const { drafts, animations } = kept(its.runtime, host);
    await animations.ready;
    await its.step(4);
    assert.deepEqual([its.cast.length, its.runtime.isReady(JELLY)], [0, false]);
    accepted(await animations.pick(BIT, 'walk', bits.walk.play.id), bits.walk.play.id);
    accepted(await animations.pick(JELLY, 'fly', fly.play.id), fly.play.id);
    await its.step(20);
    assert.deepEqual([its.cast.length, its.runtime.getOptions().companions], [0, []]);
    drafts.stop();
    saved = Object.fromEntries(its.saved);
  } finally { await its.stop(); }
  assert.deepEqual([JSON.parse(saved[`companion.${BIT}`]).plays, JSON.parse(saved[`companion.${JELLY}`]).plays], [{ walk: bits.walk.play.id }, { fly: fly.play.id }]);
  // (Which are on screen is saved, too.)
  delete saved.companions;
  for (const [companion, as, id] of [[BIT, 'walk', bits.walk.play.id], [JELLY, 'fly', fly.play.id]]) await page(async one => {
    assert.equal(rowOf(one, companion, id).on, true);
    assert.deepEqual(await watched(one, as, id), [`${as} 1`]);
  }, { host, companion, saved: Object.fromEntries(Object.entries(saved).filter(([key]) => key === `companion.${companion}`)) });
});

live('With a storage that is full the animation is kept, the choice is taken back and said, and the next try does it.', async () => {
  const host = newHost(), files = markedMoments(designOf(BIT)), { id } = files.walk.play;
  await put(host, [files.sleep]);
  await page(async its => {
    const { runtime, animations, saved } = its, { set } = saved;
    accepted(await animations.pick(BIT, 'sleep', files.sleep.play.id));
    const opened = accepted(await animations.open(BIT, { as: 'walk' })), out = outOf({ ...files.walk, play: { ...files.walk.play, id: opened.id } });
    accepted(await animations.keep(BIT, opened.id, out, 'Walk'));
    saved.set = () => { throw new Error('full'); };
    const answer = await animations.use(BIT, opened.id, { ...out, name: 'Walk' });
    refused(answer);
    assert.deepEqual([answer.id, runtime.getCompanion(BIT).plays, (await host.list()).files.length, (await host.drafts.list()).files.length], [opened.id, { sleep: files.sleep.play.id }, 2, 1]);
    refused(await animations.pick(BIT, 'sleep', null));
    assert.deepEqual(runtime.getCompanion(BIT).plays, { sleep: files.sleep.play.id });
    saved.set = set;
    const again = accepted(await animations.use(BIT, opened.id, { ...out, name: 'Walk' }), opened.id);
    assert.deepEqual([again.on, runtime.getCompanion(BIT).plays, (await host.drafts.list()).files.length], [true, { walk: opened.id, sleep: files.sleep.play.id }, 0]);
    assert.deepEqual(await watched(its, 'walk', id), ['walk 1']);
  }, { host });
});

live('After we have drawn the companion anew its animation rests, and is seen again from “Use it” on, also after another start.', async () => {
  const host = newHost(), old = markedMoments(designOf(BIT)).walk, { id } = old.play, designs = { [BIT]: redrawn() }, saved = { [`companion.${BIT}`]: JSON.stringify({ plays: { walk: id } }) };
  await put(host, [old]);
  await page(async its => {
    const { runtime, animations } = its;
    assert.deepEqual([runtime.getOwn(BIT).rests, restsOf(rowOf(its, BIT, id)), await watched(its, 'walk', id)], [[{ id, why: 'redrawn' }], 'redrawn', []]);
    const { editor } = accepted(await animations.open(BIT, { animation: id }), id), { play, colors, follows, on } = editor;
    const answer = accepted(await animations.use(BIT, id, { ...outOf({ play, colors, follows, on }), name: editor.name }), id);
    assert.deepEqual([answer.on, answer.why, runtime.getOwn(BIT).rests, restsOf(rowOf(its, BIT, id)), await watched(its, 'walk', id)], [true, null, [], null, ['walk 1']]);
  }, { host, designs, saved });
  await page(async its => { assert.deepEqual([listOf(its, BIT).animations.map(restsOf), await watched(its, 'walk', id)], [[null], ['walk 1']]); }, { host, designs, saved });
});

live('One that threw an error rests as wrong, is in the list, and plays again once it’s changed and used.', async () => {
  const host = newHost(), file = markedMoments(designOf(BIT)).walk, { id } = file.play;
  await put(host, [file]);
  await page(async its => {
    const { runtime, animations, begin, broken, until, errors, step } = its;
    accepted(await animations.pick(BIT, 'walk', id), id);
    broken(BIT, id, 'asked');
    const it = begin(BIT, 'walk');
    assert.ok(await until(() => it.over && errors.length, 2600));
    await step(6);
    assert.deepEqual([runtime.getOwn(BIT).rests, restsOf(rowOf(its, BIT, id)), rowOf(its, BIT, id).on], [[{ id, why: 'wrong' }], 'wrong', true]);
    accepted(await animations.open(BIT, { animation: id }), id);
    const answer = accepted(await animations.use(BIT, id, { ...outOf(marked(file, 2)), name: 'Walk' }), id);
    assert.deepEqual([answer.on, answer.why, runtime.getOwn(BIT).rests, await watched(its, 'walk', id)], [true, null, [], ['walk 2']]);
  }, { host, throws: true });
});
