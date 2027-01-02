// What the settings window waits for of somebody's skins and animations before it closes, and under which name (app/tracked.js), with
// what really keeps them (maker/own-skins.js, maker/own-animations.js).   node --test desktop/tests/tracked.test.mjs
import { colored, settle, skinWindows } from '../../tools/lib/skin-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { madeId, moved } from '../../tools/lib/play-windows.mjs';
import { quietly, refusal } from '../../tools/lib/skin-hosts.mjs';
import { writeAnimation, writeSkin } from '../../engine/own-file.js';
import { KINDS as TABLE } from '../../engine/made-file.js';
import { wordsFor } from '../../ui/made-words.js';
import { STRINGS, t } from '../../ui/strings.js';
import { tracked } from '../app/tracked.js';

mock.timers.enable({ apis: ['setTimeout'] });
const [A, B, C] = [1, 2, 3].map(madeId), KINDS = Object.fromEntries(['companion-skin', 'companion-animation'].map(kind => [TABLE[kind].list, { kind, list: TABLE[kind].list, unnamed: wordsFor(kind).unnamed }]));
// What changes nothing somebody could lose, or says for itself what isn't kept (keep, flush), or can stay open for as long as somebody likes (saveFile).
const NOT = ['ready', 'canHave', 'canEdit', 'showReady', 'actionPictures', 'loadActionNames', 'whose', 'noMore', 'counts', 'fullTrip', 'list', 'draftsOf', 'unreadable', 'byItself', 'still', 'open', 'keep', 'beforeUse', 'unfinished', 'unsent', 'flush', 'on', 'canSave', 'saveFile', 'asItIs'];

async function start(kind, files) {
  const world = skinWindows();
  for (const [id, text] of files) await world.disk.save(id, text, 0);
  const window = await world.start(), said = [], ofs = [], things = window[kind];
  const its = tracked(things, KINDS[kind], { text: t, track: (about, promise, of) => { said.push(about); ofs.push(of); return promise; } });
  // How many calls were tracked, and under which names, while `run` ran.
  const names = async run => { said.length = 0; const answer = await run(its.calls); return [said.slice(), answer.refused?.code ?? 'done']; };
  return { world, window, things, ofs, ...its, names };
}
const skin = (n, id, name) => [id, writeSkin({ for: 'bit', skin: colored(n, id, name) })], play = (n, id, as, name) => [id, writeAnimation({ for: 'bit', ...moved(n, id, as, name) })];

for (const kind of ['skins', 'animations']) test(`every call that changes something is waited for, and no other one (${kind})`, async () => {
  const { things, calls } = await start(kind, []), heard = [];
  assert.deepEqual(Object.keys(calls).sort(), Object.keys(things).sort());
  // The same calls, none of which does anything.
  const none = Object.fromEntries(Object.entries(things).map(([name, does]) => [name, name === 'list' || typeof does !== 'function' ? does : () => Promise.resolve({})]));
  const { calls: quiet } = tracked(none, KINDS[kind], { text: t, track: (about, promise) => { heard.push(about); return promise; } });
  for (const [name, does] of Object.entries(quiet)) if (typeof does === 'function') {
    heard.length = 0;
    does('bit', 'walk', null);
    assert.equal(heard.length, NOT.includes(name) ? 0 : 1, name);
  }
});

test('a skin\'s calls are about that skin: putting on none is about the one it wore, and one that comes back still has its name', async () => {
  const { names, window } = await start('skins', [skin(1, A, 'Sunset'), skin(2, B, 'Ocean')]);
  assert.deepEqual(await names(its => its.wear('bit', A)), [['Sunset'], 'done']);
  assert.deepEqual(await names(its => its.wear('bit', null)), [['Sunset'], 'done']);
  assert.deepEqual(await names(its => its.wear('bit', null)), [[STRINGS['made.mySkin']], 'done'], 'it wears none');
  assert.deepEqual(await names(its => its.rename('bit', A, 'Dusk')), [['Sunset'], 'done']);
  await window.skins.wear('bit', A);
  assert.deepEqual(await names(its => its.replace('bit', A, B)), [['Dusk'], 'done'], 'about the one that goes');
  assert.deepEqual(await names(its => its.restore('bit', A)), [['Dusk'], 'done']);
  assert.deepEqual(await names(its => its.remove('bit', A)), [['Dusk'], 'done']);
  assert.deepEqual(await names(its => its.wear('bit', null)), [['Dusk'], 'done'], 'chosen and gone');
  assert.deepEqual(await names(its => quietly(() => its.removeForGood('bit', C))), [[STRINGS['made.mySkin']], 'gone']);
});

test('an animation\'s calls are about that animation: `pick` says its moment first, and none is about the one picked there until then', async () => {
  const { names, ofs, window: { animations } } = await start('animations', [play(1, A, 'walk', 'Strut'), play(2, B, 'walk', 'Prowl'), play(3, C, 'idle', 'Hop')]);
  assert.deepEqual(await names(its => its.pick('bit', 'walk', null)), [[STRINGS['made.myAnimation']], 'done'], 'none was picked');
  assert.deepEqual(await names(its => its.pick('bit', 'walk', A)), [['Strut'], 'done']);
  assert.deepEqual(ofs, [null, `bit ${A}`], 'none, and that one');
  assert.deepEqual(await names(its => its.pick('bit', 'walk', B)), [['Prowl'], 'done']);
  assert.deepEqual(await names(its => its.pick('bit', 'sleep', null)), [[STRINGS['made.myAnimation']], 'done'], 'that one is for another moment');
  assert.deepEqual(await names(its => its.pick('bit', 'walk', null)), [['Prowl'], 'done']);
  assert.deepEqual(await names(its => its.turn('bit', C, false)), [['Hop'], 'done']);
  await animations.pick('bit', 'walk', B);
  assert.deepEqual(await names(its => its.replace('bit', B, A)), [['Prowl'], 'done'], 'about the one that goes');
  assert.deepEqual(await names(its => its.restore('bit', B)), [['Prowl'], 'done']);
  assert.deepEqual(await names(its => its.remove('bit', A)), [['Strut'], 'done']);
  await animations.pick('bit', 'walk', B);
  await animations.remove('bit', B);
  assert.deepEqual(await names(its => its.pick('bit', 'walk', null)), [['Prowl'], 'done'], 'picked and gone');
});

for (const kind of ['skins', 'animations']) test(`what isn't kept yet is named, with why once it was refused (${kind})`, async () => {
  const { window, things, notKept, names, ofs } = await start(kind, []), value = (n, id) => (kind === 'skins' ? colored(n, id) : moved(n, id));
  const [{ id: one }, { id: other }] = [await things.open('bit', { as: 'idle' }), await things.open('bit', { as: 'idle' })];
  assert.deepEqual(notKept(), []);
  const kept = [things.keep('bit', one, value(1, one), 'Sunset'), things.keep('bit', other, value(2, other), '')], none = STRINGS[kind === 'skins' ? 'made.mySkin' : 'made.myAnimation'];
  assert.deepEqual(notKept(), [{ about: 'Sunset', why: null, of: `bit ${one}` }, { about: none, why: null, of: `bit ${other}` }]);
  window.hook = (go, what) => { if (what === 'drafts.save') throw refusal('write-failed'); return go(); };
  await quietly(async () => { await things.flush(); await Promise.all(kept); });
  assert.deepEqual(notKept(), [['Sunset', one], [none, other]].map(([about, id]) => ({ about, why: STRINGS['made.draft.no.write-failed'], of: `bit ${id}` })));
  window.hook = null;
  await things.flush();
  await settle();
  assert.deepEqual(notKept(), []);
  // Discarded and brought back: it's in no list then.
  assert.deepEqual(await names(its => its.discard('bit', one)), [['Sunset'], 'done']);
  assert.deepEqual(await names(its => its.undoDiscard('bit', one)), [['Sunset'], 'done']);
  assert.deepEqual(ofs, [`bit ${one}`, `bit ${one}`], 'and it says of which one, as notKept does');
});

for (const kind of ['skins', 'animations']) test(`an editor asks with its visit, and it's still about the one it has open, under its name (${kind})`, async () => {
  const { names, ofs, window } = await start(kind, [kind === 'skins' ? skin(1, A, 'Sunset') : play(1, A, 'walk', 'Sunset')]), things = window[kind];
  const { visit } = await things.open('bit', kind === 'skins' ? { skin: A } : { animation: A }), value = kind === 'skins' ? { skin: colored(2, A), name: null } : { ...moved(2, A, 'walk'), name: null };
  assert.deepEqual(await names(its => its.use('bit', visit, value)), [['Sunset'], 'done']);
  assert.deepEqual(ofs, [`bit ${A}`]);
});

test('an order and the wish for the pointer are waited for, too, and a copy is about the one it is made of', async () => {
  const { names } = await start('animations', [play(1, A, 'walk', 'Strut')]), none = STRINGS['made.myAnimation'];
  const said = async run => (await names(its => quietly(() => run(its))))[0];
  assert.deepEqual([await said(its => its.copy('bit', A)), await said(its => its.order('bit', 'dance', [])), await said(its => its.pointer('bit', true))], [['Strut'], [none], [none]]);
});

test('one without a name is called by what it is', () => {
  assert.deepEqual([undefined, 'companion', ...Object.values(KINDS).map(({ kind }) => kind)].map(kind => t(wordsFor(kind).unnamed)), ['My companion', 'My companion', 'My skin', 'My animation']);
});
