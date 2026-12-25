// Dances somebody made for a companion ("dance" in engine/play-moments.js), where they aren't as those for now and then are: their switch,
// and what an app from before them does with their files. All else about them is in the tests that go over every moment.
//   node --test tools/dances.test.mjs        BEFORE_DANCES=<a commit that has animations, and no dances>: also that app
import { design as read, startLive } from './live-runtime.mjs';                       // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ability } from '../engine/abilities.js';
import { actionsFor, can, possible } from '../engine/catalog.js';
import { MOMENTS, PICKED, SWITCHED, isSwitched } from '../engine/play-moments.js';
import { cleanDesign } from '../engine/design-check.js';
import { readKept, readMade, writeMade } from '../engine/made-file.js';
import { cleanSource } from '../engine/made-source.js';
import { cleanAnimation, writeAnimation } from '../engine/own-file.js';
import { build } from '../maker/plans/free.js';
import { menuOf } from '../ui/actions.js';
import { earlierApp } from './lib/earlier-app.mjs';
import { pretendHost } from './lib/kept-window.mjs';
import { animated, asDance, given, playId } from './lib/made-plays.mjs';
import { momentsOf, sixOf } from './lib/our-plays.mjs';
import { pretendRuntime } from './lib/pretend-runtime.mjs';

const ID = 'my-000000007777', bit = read('bit'), MADE = momentsOf(bit), HOP = MADE.idle.play.id, DANCE = MADE.dance.play.id;
const pebble = cleanSource(JSON.parse(readFileSync(new URL('./maker/bit.json', import.meta.url))));
const fileOf = source => writeMade({ design: { id: ID, ...build(source, { name: 'Pebble' }).design }, source });

test('every moment is picked or switched', () => {
  assert.deepEqual([PICKED, SWITCHED, MOMENTS], [['walk', 'fly', 'sleep', 'attack'], ['idle', 'dance'], [...PICKED, ...SWITCHED]]);
  assert.deepEqual([...MOMENTS, 'pointer', '', null, undefined].map(isSwitched), [false, false, false, false, true, true, false, false, false, false]);
});

test('a dance is a switch among its dances, on at the start. Show me has none of them, and asked for one it does nothing', async () => {
  const live = await startLive({ designs: { bit: structuredClone(bit) }, options: { alive: false, gatherings: 'never', size: 3, companions: ['bit'] } }), { runtime, step } = live, me = live.all.bit;
  try {
    runtime.setOwn('bit', { animations: [MADE.idle, MADE.dance] });
    await step(20);
    const [hop, dance] = [HOP, DANCE].map(id => `bit.${id}`), own = () => actionsFor(me.design).filter(({ id }) => id.startsWith('bit.')).map(({ id, group, label }) => [id, group, label]);
    assert.deepEqual(own(), [[hop, 'idle', MADE.idle.play.name], [dance, 'dance', MADE.dance.play.name]]);
    assert.deepEqual([can(me, dance), possible(me.design, dance), me.design.moves.dance], [true, true, [dance]]);
    const keys = () => runtime.showMe.list('bit').map(({ key }) => key);
    assert.deepEqual([keys().includes(hop), keys().includes(dance), keys().includes('dance.bounce')], [true, false, true]);
    assert.equal((await runtime.showMe.play('bit', dance)).played, false);
    const rows = menuOf(me, runtime.showMe.list('bit')).find(({ key }) => key === 'dance').rows.filter(({ id }) => id === dance);
    assert.deepEqual(rows.map(({ label, keys }) => [label, keys]), [[MADE.dance.play.name, []]]);
    // Switched off it's still there.
    runtime.setCompanion('bit', { does: { [dance]: false } });
    await step(20);
    assert.deepEqual([can(me, dance), can(me, hop), own().length, me.design.plays.map(({ id }) => id)], [false, true, 2, [HOP, DANCE]]);
    // One that has become a dance since something asked for it as one for now and then: nothing shows.
    const looks = [];
    runtime.commands.run(me, async g => { await ability(dance).idle(g); looks.push(me.pose.variant); });
    for (let i = 0; i < 40; i++) { await step(); if (me.pose.variant) looks.push(me.pose.variant); }
    assert.deepEqual([looks, live.errors], [[null], []]);
  } finally { await live.stop(); }
});

test('a dance that is switched off makes room for one that had none, at once, and the page hears which rests now', async () => {
  const live = await startLive({ designs: { bit: structuredClone(bit) }, options: { alive: false, gatherings: 'never', size: 3, companions: ['bit'] } }), { runtime, step, changes } = live, me = live.all.bit;
  try {
    const eight = Array.from({ length: 8 }, (_, i) => { const { play, ...file } = sixOf(MADE.idle, i + 1); return { ...file, play: asDance(play) }; });
    const ids = eight.map(({ play }) => play.id), last = () => changes.findLast(({ type }) => type === 'own').rests, here = () => me.design.plays.map(({ id }) => id).sort();
    runtime.setOwn('bit', { animations: eight });
    await step(20);
    const rested = last().map(({ id }) => id), [first] = ids, next = rested[0];
    assert.ok(rested.length > 0 && !rested.includes(first), `${rested}`);
    assert.deepEqual([here(), last()], [ids.filter(id => !rested.includes(id)), rested.map(id => ({ id, why: 'room' }))]);
    runtime.setCompanion('bit', { does: { [`bit.${first}`]: false } });
    await step(5);
    assert.deepEqual([here().includes(next), here().includes(first), last().some(({ id }) => id === first)], [true, false, true]);
    runtime.setCompanion('bit', { does: {} });
    await step(5);
    assert.deepEqual([here().includes(first), last().map(({ id }) => id), live.errors], [true, rested, []]);
  } finally { await live.stop(); }
});

test('an app from before dances locks a companion that has one, refuses the file of one, and changes neither', async t => {
  const app = process.env.BEFORE_DANCES ? await earlierApp(process.env.BEFORE_DANCES, ['engine/made-file.js', 'engine/own-file.js', 'engine/design-check.js', 'maker/companions.js']) : null;
  if (!app) return t.skip('name an earlier version with BEFORE_DANCES');
  t.after(app.close);
  const old = { ...await app.load('engine/made-file.js'), ...await app.load('engine/own-file.js'), ...await app.load('engine/design-check.js'), ...await app.load('maker/companions.js'), ...await app.load('runtime/made.js') };
  const windowOn = async files => {
    const { host, texts, writes } = await pretendHost({ made: files }), runtime = pretendRuntime(), made = old.createMade({ runtime, host });
    t.after(() => old.bindMade(runtime, host).stop());
    await made.ready;
    return { made, writes, now: () => Object.fromEntries(texts.made) };
  };

  // (It knows one for now and then: what is new in these is the dance.)
  const hops = given(pebble, animated(pebble, 'idle', 1)), dances = given(hops, animated(hops, 'dance', 2)), { dance, ...others } = dances.picks;
  assert.deepEqual([old.readMade(fileOf(hops), { source: true }).locked, dance], [undefined, [playId(2)]]);
  for (const [name, source] of [['on', dances], ['not picked', { ...dances, picks: others }], ['the only one', given(pebble, animated(pebble, 'dance', 2))]]) {
    const text = fileOf(source), was = old.readMade(text, { source: true });
    assert.deepEqual([was.locked, was.problem], [true, undefined], name);
    const { made, writes, now } = await windowOn({ [ID]: text });
    assert.equal(made.get(ID).locked, true, name);
    assert.ok((await made.change(ID, { name: 'Other' })).refused, name);
    assert.deepEqual([now(), writes], [{ [ID]: text }, []], name);
    const today = readMade(text, { source: true });
    assert.deepEqual([today.source, today.locked, today.problem], [source, undefined, undefined], name);
  }
  // A design alone, as the file of one that is only shown has it.
  const { design } = build(dances, { name: 'Pebble' }), left = old.cleanDesign(design, { made: true });
  assert.deepEqual([left.design.plays.map(({ as }) => as), left.notes.length > 0, cleanDesign(design, { made: true }).notes], [['idle'], true, []]);

  const [text, other] = [MADE.dance, MADE.idle].map(file => writeAnimation({ for: 'bit', ...file }));
  assert.deepEqual([old.readKept(text).problem, old.cleanAnimation(JSON.parse(text)), old.readKept(other).problem], ['refused', null, undefined]);
  const { made, writes, now } = await windowOn({ [DANCE]: text, [HOP]: other });
  assert.deepEqual(made.problems().map(({ id, problem }) => [id, problem]), [[DANCE, 'refused']]);
  assert.ok((await made.takeIn(text)).refused);
  assert.deepEqual([now(), writes], [{ [DANCE]: text, [HOP]: other }, []]);
  const { kind, locked, ...file } = readKept(text);
  assert.deepEqual([kind, locked, file], ['companion-animation', false, { for: 'bit', ...MADE.dance }]);
  assert.ok(cleanAnimation(JSON.parse(text)));
});
