// Which animations somebody made a companion of ours has, as its settings keep it (plays and does in engine/settings.js) and a
// runtime follows it (runtime/follow-own.js): also while a file isn't here, in every window, and with whatever was saved.
//   node --test tools/own-plays-kept.test.mjs            (EARLIER=<commit>: also what the app of that commit leaves of it)
import { startLive, design as read } from './live-runtime.mjs';           // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { can } from '../engine/catalog.js';
import { playName } from '../engine/play-pictures.js';
import { bindMade } from '../runtime/made.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { earlierApp } from './lib/earlier-app.mjs';
import { madeId, madeOf, momentsOf, paintedOf } from './lib/our-plays.mjs';

const OPTIONS = { alive: false, gatherings: 'never', size: 3 }, BIT = read('bit'), FILES = momentsOf(BIT), ALL = Object.values(FILES), NEVER = madeId(99);
const { walk: { play: { id: WALK } }, sleep: { play: { id: NAP } }, attack: { play: { id: BITE } }, idle: { play: { id: HOP } }, dance: { play: { id: SWAY } } } = FILES, NAME = playName(BIT, { id: HOP }), ONE = 'my-000000000050';
const PICKS = { walk: WALK, sleep: NAP, attack: BITE };
const saying = settings => ({ 'companion.bit': JSON.stringify(settings) });
const kept = ({ saved }, id = 'bit') => JSON.parse(saved.get(`companion.${id}`));
const own = ({ changes }) => changes.filter(({ type }) => type === 'own');
const playing = ({ all }, id = 'bit') => (all[id].design.plays ?? []).map(({ id }) => id).sort();

async function page(run, { ids = ['bit'], designs, ...more } = {}) {
  const live = await startLive({ designs: designs ?? Object.fromEntries(ids.map(id => [id, structuredClone(read(id))])), ...more, options: { ...OPTIONS, companions: ids, ...more.options } });
  try { await live.step(5); const out = await run(live); await live.step(5); assert.deepEqual([live.errors, live.failed()], [[], []]); return out; } finally { await live.stop(); }
}

test('what was picked plays from the start, and one that is not picked only waits', () => page(live => {
  live.runtime.setOwn('bit', { animations: ALL });
  assert.deepEqual([playing(live), own(live).at(-1).rests], [[WALK, HOP, SWAY].sort(), []]);
}, { saved: saying({ plays: { walk: WALK } }) }));

test('a companion that comes after its files has what was picked from its first moment', async () => {
  await page(async live => {
    const { runtime, all } = live;
    runtime.setOwn('duck', { animations: Object.values(momentsOf(read('duck'))) });
    await runtime.addDesign(structuredClone(read('duck')));
    assert.deepEqual(playing(live, 'duck'), [WALK, HOP, SWAY].sort());
    assert.deepEqual(own(live).map(({ id }) => id), ['duck'], 'laid in once');
    // Another design for it: that is what they are laid into from then on.
    const next = { ...structuredClone(read('duck')), name: 'Ducky' };
    await runtime.replaceDesign('duck', next);
    assert.deepEqual([all.duck.design.name, runtime.baseOf('duck').name, runtime.baseOf('duck').plays, playing(live, 'duck')], ['Ducky', 'Ducky', undefined, [WALK, HOP, SWAY].sort()]);
    runtime.removeDesign('duck');
    assert.deepEqual([runtime.baseOf('duck'), runtime.baseOf('nobody')], [null, null]);
  }, { saved: { 'companion.duck': JSON.stringify({ plays: { walk: WALK } }) } });
});

test('a pick takes effect at once, and what it does by itself is there again when it is taken out', () => page(async live => {
  const { runtime, step } = live, base = runtime.baseOf('bit');
  assert.equal(live.all.bit.design, base, 'nothing is laid in');
  runtime.setOwn('bit', { animations: ALL });
  assert.deepEqual(playing(live), [HOP, SWAY]);
  for (const [plays, want] of [[{ walk: WALK }, [WALK, HOP, SWAY]], [PICKS, [WALK, NAP, BITE, HOP, SWAY]], [{ sleep: NAP }, [NAP, HOP, SWAY]], [{}, [HOP, SWAY]]]) {
    const told = own(live).length;
    runtime.setCompanion('bit', { plays });
    assert.deepEqual([playing(live), runtime.getCompanion('bit').plays, kept(live).plays, own(live).length - told], [want.sort(), plays, plays, 1]);
    await step();
  }
  // Of one that was picked, but for another moment, nothing plays, and it stays picked.
  runtime.setCompanion('bit', { plays: { walk: NAP, sleep: NEVER } });
  assert.deepEqual([playing(live), kept(live).plays], [[HOP, SWAY], { walk: NAP, sleep: NEVER }]);
  runtime.setOwn('bit', { animations: [] });
  assert.equal(live.all.bit.design, base);
}));

test('a pick stays while its file is not here yet, is gone for a while, and another window saves something else', async () => {
  const saved = await page(live => {
    const { runtime } = live;
    runtime.setCompanion('bit', { size: 1 });
    assert.deepEqual([kept(live).plays, kept(live).size], [PICKS, 1], 'a window that has no file writes it back');
    runtime.setOwn('bit', { animations: ALL });
    assert.deepEqual(playing(live), [WALK, NAP, BITE, HOP, SWAY].sort());
    runtime.setOwn('bit', { animations: [FILES.idle] });
    runtime.setCompanion('bit', { outfit: { head: 'crown' } });
    assert.deepEqual([playing(live), kept(live).plays], [[HOP], PICKS]);
    runtime.setOwn('bit', { animations: ALL });
    assert.deepEqual(playing(live), [WALK, NAP, BITE, HOP, SWAY].sort());
    return Object.fromEntries(live.saved);
  }, { saved: saying({ plays: PICKS }) });
  // The other window hears all that the first one has, and has no file.
  await page(live => {
    live.runtime.setCompanion('bit', JSON.parse(saved['companion.bit']));
    live.runtime.setCompanion('bit', { activity: 'calm' });
    assert.deepEqual([kept(live).plays, live.all.bit.design === live.runtime.baseOf('bit')], [PICKS, true]);
  });
});

for (const [what, id] of [['one for now and then', HOP], ['a dance', SWAY]]) test(`${what} is on until it is switched off, and stays off when its file goes and comes back`, () => page(live => {
  const { runtime, all: { bit } } = live, NAME = playName(BIT, { id }), off = { [NAME]: false };
  runtime.setOwn('bit', { animations: ALL });
  assert.ok(can(bit, NAME));
  runtime.setCompanion('bit', { does: { ...runtime.getCompanion('bit').does, [NAME]: false } });
  assert.deepEqual([can(bit, NAME), kept(live).does, playing(live)], [false, off, [HOP, SWAY]], 'off, and there all the same');
  // Deleted; something else is saved meanwhile; and brought back.
  runtime.setOwn('bit', { animations: [] });
  runtime.setCompanion('bit', { size: 2, does: { ...runtime.getCompanion('bit').does, 'party.join': false } });
  assert.deepEqual(kept(live).does, { ...off, 'party.join': false });
  runtime.setOwn('bit', { animations: ALL });
  assert.deepEqual([can(bit, NAME), can(bit, 'party.join')], [false, false]);
  runtime.setCompanion('bit', { does: { ...runtime.getCompanion('bit').does, [NAME]: true } });
  assert.deepEqual([can(bit, NAME), kept(live).does], [true, { 'party.join': false }], 'on is what it is by itself, so nothing is kept of it');
}));

test('of the switches of files that are not here only those of its own are kept, off, and the last hundred', () => page(live => {
  const { runtime } = live, nameOf = (n, id = 'bit') => playName({ id }, { id: madeId(n) });
  runtime.setCompanion('bit', { does: { [nameOf(1)]: true, [nameOf(2)]: false, [nameOf(3, 'cat')]: false, 'bit.my-1': false, bit: false, [madeId(4)]: false, [nameOf(5)]: 'no', [nameOf(6)]: null, 'party.join': false, nothing: false } });
  assert.deepEqual(kept(live).does, { [nameOf(2)]: false, 'party.join': false });
  runtime.setCompanion('bit', { does: Object.fromEntries([['party.join', false], ...Array.from({ length: 130 }, (_, n) => [nameOf(n + 1), false]), ['nap', false]]) });
  const { does } = kept(live), names = Object.keys(does);
  assert.deepEqual([names.length, names[0], names[1], names.at(-2), names.at(-1)], [102, 'party.join', nameOf(31), nameOf(130), 'nap']);
}));

test('whatever a stranger or another app has saved as plays, the companion is there and what can be read of it counts', async () => {
  const odd = [[null, {}], [5, {}], ['walk', {}], [[], {}], [[WALK], {}], [true, {}], [{ walk: null, sleep: 5, fly: {}, attack: [BITE] }, {}], [{ walk: 'bit', sleep: 'my-1', attack: `${BITE} ` }, {}],
    [{ walk: WALK, idle: HOP, jump: WALK, 1: NAP }, { walk: WALK }], [{ attack: BITE, walk: WALK }, { walk: WALK, attack: BITE }], [{ fly: NEVER }, { fly: NEVER }], [JSON.parse(`{"__proto__":{"walk":"${WALK}"}}`), {}]];
  for (const [plays, want] of odd) for (const does of [undefined, null, 5, 'off', [false], { [NAME]: 'x' }]) await page(live => {
    const { runtime } = live;
    runtime.setOwn('bit', { animations: ALL });
    assert.deepEqual([runtime.getCompanion('bit').plays, runtime.getCompanion('bit').does], [want, {}], JSON.stringify(plays));
    assert.deepEqual(playing(live), [...['walk', 'sleep', 'attack'].filter(as => want[as]).map(as => FILES[as].play.id), HOP, SWAY].sort());
    runtime.setCompanion('bit', { size: 1 });
    assert.deepEqual([kept(live).plays, kept(live).does], [plays, does === undefined ? {} : does]);
    runtime.setCompanion('bit', { plays, does });
    assert.deepEqual(kept(live).plays, want);
  }, { saved: saying({ plays, does }) });
});

test('a companion nobody made anything for is the very design it was, and only the empty list is new in what is kept', () => page(live => {
  const { runtime, changes, all } = live;
  for (const id of ['bit', 'cat']) {
    assert.equal(all[id].design, runtime.baseOf(id));
    runtime.setOwn(id, { skins: [], animations: [] });
    runtime.setOwn(id, {});
    runtime.setCompanion(id, { size: 1, does: { 'party.join': false } });
    assert.equal(all[id].design, runtime.baseOf(id));
    assert.ok(!('plays' in all[id].design));
  }
  assert.equal(live.saved.get('companion.bit'), '{"skin":"original","paint":{},"outfit":{"body":"none","head":"none"},"size":1,"activity":null,"parachute":{"color":"match","pattern":"plain"},"plays":{},"does":{"party.join":false}}');
  assert.deepEqual(own({ changes }), []);
}, { ids: ['bit', 'cat'] }));

test('skins and animations come one kind after the other: a kind that is left out stays, an empty one goes', () => page(live => {
  const { runtime, all: { bit } } = live, skins = [paintedOf(BIT, 50)], has = () => [playing(live).length, ONE in bit.design.skins];
  runtime.setOwn('bit', { animations: ALL });
  assert.deepEqual(has(), [2, false]);
  runtime.setOwn('bit', { skins });
  assert.deepEqual(has(), [2, true]);
  const { design } = bit, told = own(live).length;
  runtime.setOwn('bit', { skins: structuredClone(skins) });
  runtime.setOwn('bit', { animations: structuredClone(ALL) });
  runtime.setOwn('bit', { skins: undefined });
  assert.deepEqual([bit.design === design, own(live).length], [true, told], 'the same again is nothing');
  runtime.setOwn('bit', { animations: [] });
  assert.deepEqual(has(), [0, true]);
  runtime.setOwn('bit', { animations: ALL, skins: [] });
  assert.deepEqual(has(), [2, false]);
  runtime.setOwn('bit', { animations: [] });
  assert.equal(bit.design, runtime.baseOf('bit'));
}));

test('what no animation asks is no reason to lay anything in: the design stays the same object, and nobody is told', () => page(live => {
  const { runtime, all: { bit } } = live;
  runtime.setOwn('bit', { animations: ALL, skins: [paintedOf(BIT, 50)] });
  runtime.setCompanion('bit', { plays: PICKS });
  const { design } = bit, told = own(live).length;
  for (const next of [{ size: 2 }, { skin: ONE }, { skin: 'gold' }, { activity: 'calm' }, { outfit: { head: 'crown' } }, { does: { 'party.join': false } }, { parachute: { color: 'gold' } }, { plays: { ...PICKS, fly: NEVER } }, { plays: PICKS }]) runtime.setCompanion('bit', next);
  assert.deepEqual([bit.design === design, own(live).length - told], [true, 0]);
  // Switched off where all have room: it is off, and nothing else is another.
  runtime.setCompanion('bit', { does: { [NAME]: false } });
  assert.deepEqual([bit.design === design, can(bit, NAME), own(live).length - told], [true, false, 0]);
}));

test('who has no room is told, and gets it as soon as another one is taken out', () => page(live => {
  const { runtime } = live, base = read('medusa'), many = ['walk', 'sleep', 'attack'].map(as => momentsOf(base)[as]), more = Array.from({ length: 5 }, (_, n) => madeOf(base, 'breathe', 'idle', { n: 10 + n }));
  runtime.setOwn('medusa', { animations: [...many, ...more] });
  runtime.setCompanion('medusa', { plays: Object.fromEntries(many.map(({ play }) => [play.as, play.id])) });
  const { rests } = own(live).at(-1), out = rests.map(({ id }) => id);
  assert.ok(rests.length && rests.every(({ why }) => why === 'room'), JSON.stringify(rests));
  assert.ok(out.every(id => !playing(live, 'medusa').includes(id)));
  runtime.setCompanion('medusa', { plays: {} });
  assert.ok(own(live).at(-1).rests.length < rests.length);
  assert.ok(playing(live, 'medusa').some(id => out.includes(id)));
}, { ids: ['medusa'] }));

test('a companion somebody made keeps its own, whatever it is given', async () => {
  const id = 'my-robin0000001', design = { ...structuredClone(BIT), id, name: 'Robin' };
  await page(live => {
    const { runtime, all } = live;
    runtime.setOwn(id, { animations: ALL });
    assert.deepEqual(playing(live, id), [HOP, SWAY], 'without any in its design it can have them');
    runtime.setCompanion(id, { does: { [NAME]: false } });
    assert.deepEqual([kept(live, id).does, can(all[id], playName({ id }, { id: HOP }))], [{}, true], 'the switch of another companion is none of its own');
  }, { ids: [id], designs: { [id]: design } });
});

test('from the files of a host to the companion, and both kinds reach it', () => page(async live => {
  const { runtime, step } = live;
  let tell = null, rev = 2;
  const files = [...ALL.map(file => ({ id: file.play.id, text: writeAnimation({ for: 'bit', ...file }) })), { id: ONE, text: writeSkin({ for: 'bit', skin: paintedOf(BIT, 50) }) }].map(file => ({ ...file, rev: 1 }));
  const made = bindMade(runtime, { list: async () => ({ rev, files }), subscribe: fn => { tell = fn; return () => {}; } });
  await made.ready;
  assert.deepEqual([playing(live), ONE in live.all.bit.design.skins, own(live).length], [[WALK, NAP, BITE, HOP, SWAY].sort(), true, 1], 'once for all of them');
  const hear = async (id, text) => { tell({ id, rev: ++rev, text }); await made.settled(id); await step(); };
  await hear(WALK, null);
  assert.deepEqual([playing(live), kept(live).plays], [[NAP, BITE, HOP, SWAY].sort(), PICKS]);
  await hear(WALK, files[0].text);
  assert.deepEqual(playing(live), [WALK, NAP, BITE, HOP, SWAY].sort());
  await hear(ONE, null);
  assert.deepEqual([playing(live).length, ONE in live.all.bit.design.skins], [5, false]);
}, { saved: saying({ plays: PICKS }) }));

// (It says what is so, not what should be: an app that doesn't know plays yet can't keep it.)
test('an app from before saves settings with animations in them', async t => {
  const app = process.env.EARLIER ? await earlierApp(process.env.EARLIER, ['engine/settings.js', 'engine/companion.js']) : null;
  if (!app) return t.skip('no earlier app was named, or it is not here');
  t.after(app.close);
  const { applySettings, settingsOf } = await app.load('engine/settings.js'), { makeCompanion } = await app.load('engine/companion.js'), me = makeCompanion(structuredClone(BIT), 3);
  applySettings(me, { skin: ONE, size: 1, plays: PICKS, does: { [NAME]: false, 'party.join': false } });
  const left = settingsOf(me);
  t.diagnostic(`left of it: ${JSON.stringify(left)}`);
  assert.deepEqual([left.skin, left.size, left.does['party.join']], [ONE, 1, false]);
});
