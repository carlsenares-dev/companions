// Animations with things in them, as a companion gets them: entries among the plays of its design (runtime/own.js), which stay the same as long as
// nothing about them changes, in the real runtime (setOwn), and through the files somebody keeps (runtime/made.js).
//   node --test tools/scenes-laid.test.mjs
import { design as read, startLive } from './live-runtime.mjs';                 // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { frozen } from './lib/hostile-designs.mjs';
import { animated, given } from './lib/made-plays.mjs';
import { madeOf, paintedOf } from './lib/our-plays.mjs';
import { as, fileOf, idOf, plainScene } from './lib/plain-scenes.mjs';
import { ability } from '../engine/abilities.js';
import { can } from '../engine/catalog.js';
import { writeMade } from '../engine/made-file.js';
import { playName, roundMs, sceneId } from '../engine/play-pictures.js';
import { sceneParts, writeScene } from '../engine/scene-file.js';
import { roundOf } from '../engine/scene-times.js';
import { build } from '../maker/plans/free.js';
import { bindMade } from '../runtime/made.js';
import { effective } from '../runtime/own.js';
import { readFileSync } from 'node:fs';

const never = error => { throw error; };
const BENCH = fileOf('bench'), TOWER = fileOf('tower'), TURNS = fileOf('ball');
const nameOf = (id, n) => `${id}.scene-${idOf(n)}`, idsOf = design => (design.plays ?? []).map(({ id }) => id);
const OPTIONS = { alive: false, gatherings: 'never', size: 3 };

test('each is an entry after all animations, by its id, with its own name among the moves', () => {
  const base = frozen(read('ares')), hop = frozen(madeOf(base, 'hop', 'idle', { n: 2 }));
  const { design, rests } = effective(base, frozen({ animations: [hop], scenes: [as(TOWER, 2), as(BENCH, 1, { times: 3 })] }), never);
  assert.deepEqual([idsOf(design), rests], [[idOf(2), sceneId(idOf(1)), sceneId(idOf(2))], []]);
  const [, bench] = design.plays;
  assert.deepEqual({ ...bench, scene: null }, { id: `scene-${idOf(1)}`, label: BENCH.name, as: 'idle', view: 'front', steps: [], times: 3, ms: roundOf(BENCH), scene: null });
  assert.equal(roundMs(bench), roundOf(BENCH));
  assert.deepEqual(design.moves.idle, [...base.moves.idle, `ares.${idOf(2)}`, nameOf('ares', 1), nameOf('ares', 2)]);
  assert.deepEqual([ability(nameOf('ares', 1)).label, ability(`ares.${idOf(2)}`).label], [BENCH.name, hop.play.name]);
  assert.ok(!('does' in design) || design.does === base.does);
});

test('one that is switched off in its file is off, unless somebody has switched it on, for a block, too', () => {
  for (const id of ['ares', 'clawd']) {
    const { design } = effective(frozen(read(id)), { scenes: [as(BENCH, 1, { off: true }), as(TOWER, 2)] }, never), me = { design, does: {} };
    assert.deepEqual([1, 2].map(n => can(me, nameOf(id, n))), [false, true], id);
    assert.equal(can({ design, does: { [nameOf(id, 1)]: true } }, nameOf(id, 1)), true, id);
  }
});

test('the same stays the same object through another name, its switch, a skin and a new base, and only what changed is new', () => {
  const base = frozen(read('ares')), hop = frozen(madeOf(base, 'hop', 'idle', { n: 5 })), scenes = frozen([as(BENCH, 1), as(TOWER, 2)]);
  const first = effective(base, { animations: [hop], scenes }, never).design;
  const same = (what, set, from = base) => {
    const now = effective(from, { animations: [hop], scenes, ...structuredClone(set) }, never, first).design;
    assert.ok(now.plays === first.plays && now.moves === first.moves, what);
  };
  same('again', {});
  same('copies', { scenes });
  same('another name, off', { scenes: [as(BENCH, 1, { name: 'Other', off: true }), as(TOWER, 2)] });
  assert.equal(ability(nameOf('ares', 1)).label, 'Other');
  same('another order', { scenes: [...scenes].reverse() });
  same('a skin', { skins: [paintedOf(base, 50)] });
  const changed = effective(base, { animations: [hop], scenes: [as(BENCH, 1, { times: 2 }), as(TOWER, 2)] }, never, first).design;
  assert.deepEqual(changed.plays.map((play, i) => play === first.plays[i]), [true, false, true]);
  const fewer = effective(base, { animations: [hop], scenes: [as(TOWER, 2)] }, never, first).design;
  assert.deepEqual([fewer.plays[1] === first.plays[2], fewer.moves.idle.includes(nameOf('ares', 1))], [true, false]);
  assert.deepEqual(effective(base, { animations: [hop] }, never, first).design, effective(base, { animations: [hop] }, never).design);
  // (Changing a skin that is in its design itself makes a new base with the same moves.)
  const other = frozen(read('bit')), without = effective(other, { scenes }, never).design, { skins, ...rest } = other;
  assert.equal(effective({ ...rest, skins: { ...skins } }, { scenes: structuredClone(scenes) }, never, without).design.plays, without.plays, 'a new base');
});

// The runtime with these companions, and what it told of what somebody made.
async function page(ids, run, options = {}) {
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, structuredClone(read(id))])), options: { ...OPTIONS, companions: ids, ...options } });
  try { await live.step(5); await run(live); assert.deepEqual([live.errors, live.failed()], [[], []]); } finally { await live.stop(); }
}

test('setOwn: a third list, which stays when it is left out and goes with []', () => page(['ares'], async ({ runtime, all, changes }) => {
  const { ares } = all, before = runtime.baseOf('ares');
  runtime.setOwn('ares', { scenes: [as(BENCH, 1)] });
  assert.deepEqual([idsOf(ares.design), runtime.getOwn('ares'), runtime.baseOf('ares') === before], [[sceneId(idOf(1))], { again: {}, gone: [], rests: [] }, true]);
  const [play] = ares.design.plays;
  runtime.setOwn('ares', { skins: [paintedOf(before, 50)] });
  assert.equal(ares.design.plays[0], play);
  const heard = changes.length;
  runtime.setOwn('ares', { scenes: [as(BENCH, 1)] });
  assert.equal(changes.length, heard, 'the same again is no change');
  runtime.setCompanion('ares', { does: { [nameOf('ares', 1)]: false } });
  assert.ok(ares.design.plays[0] === play && !can(ares, nameOf('ares', 1)), 'its switch');
  assert.throws(() => runtime.setOwn('ares', { scenes: [{ name: 'no id' }] }), /setOwn needs/);
  runtime.setOwn('ares', { scenes: [] });
  assert.ok(!ares.design.plays && !ares.design.moves.idle.includes(nameOf('ares', 1)));
}));

// ---------- through the files ----------
const SAVED = JSON.parse(readFileSync(new URL('./maker/saved-free-1.json', import.meta.url), 'utf8')), MADE = idOf(1);
// The file of a companion somebody made, with an animation of this id in it.
function madeWith(animation, name = 'Nova') {
  const source = given(SAVED.source, animated(SAVED.source, 'idle', 1, { id: animation })), { design } = build(source, { name });
  return writeMade({ design: { ...design, id: MADE }, source });
}
const sceneFile = scene => writeScene({ for: MADE, scene });

test('a companion somebody made isn\'t replaced when its file comes again, or when one of these comes or goes', () => page(['ares'], async live => {
  const listeners = new Set(), asked = [], { runtime, all, until } = live;
  for (const name of ['addDesign', 'replaceDesign']) { const own = runtime[name]; runtime[name] = (...args) => { asked.push(name); return own.apply(runtime, args); }; }
  let rev = 0;
  const made = bindMade(runtime, { list: async () => ({ rev, files: [] }), subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); } });
  await made.ready;
  const hear = async (id, text) => {
    for (const fn of listeners) fn({ id, rev: ++rev, text });
    let done = false;
    made.settled(id).then(() => { done = true; });
    assert.ok(await until(() => done, 200), 'the runtime has it');
  };
  const file = madeWith(idOf(3));
  await hear(MADE, file);
  const me = all[MADE];
  assert.deepEqual([asked, idsOf(me.design)], [['addDesign'], [idOf(3)]]);
  // (With the id of its animation: each has a name of its own.)
  await hear(idOf(3), sceneFile(as(BENCH, 3)));
  assert.deepEqual([idsOf(me.design), me.design.moves.idle.filter(name => name.includes('.'))], [[idOf(3), sceneId(idOf(3))], [`${MADE}.${idOf(3)}`, nameOf(MADE, 3)]]);
  const { plays } = me.design;
  await hear(MADE, file);
  await hear(MADE, `${file} `);
  assert.ok(all[MADE] === me && me.design.plays === plays && made.shown(MADE));
  await hear(idOf(4), sceneFile(as(TOWER, 4)));
  assert.equal(me.design.plays[1], plays[1]);
  await hear(MADE, file);
  await hear(idOf(3), null);
  await hear(idOf(4), null);
  await hear(MADE, file);
  assert.deepEqual([asked, idsOf(me.design), all[MADE] === me], [['addDesign'], [idOf(3)], true]);
  // One that really is another takes its place, and has them again.
  await hear(idOf(4), sceneFile(as(TOWER, 4)));
  await hear(MADE, madeWith(idOf(5), 'Nova II'));
  assert.deepEqual([asked, idsOf(all[MADE].design)], [['addDesign', 'replaceDesign'], [idOf(5), sceneId(idOf(4))]]);
  assert.equal(playName(all[MADE].design, all[MADE].design.plays[1]), nameOf(MADE, 4));
}));
