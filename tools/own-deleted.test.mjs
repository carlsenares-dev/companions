// What somebody deleted of the skins and animations for companions of ours, as a list of all that was deleted has it (deleted and
// restoreDeleted in maker/drafts.js): a row for each, and with it everything comes back as it was. On the rules of both hosts, and
// for both kinds alike. (The menu's own list leaves animations out as long as it has no page for them: ui/made-deleted.js.)
//   node --test tools/own-deleted.test.mjs
import { colored, inDraft, inSkin, settle, skinWindows } from './lib/skin-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { MOMENTS, inPlay, inPlayDraft, isSwitched, madeId, moved } from './lib/play-windows.mjs';
import { quietly, world as worldOf } from './lib/skin-hosts.mjs';
import { readKept } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { MOST_OF } from '../runtime/made.js';

mock.timers.enable({ apis: ['setTimeout'] });
const A = madeId(1), B = madeId(2), FORMATS = { skins: 'companion-skin', animations: 'companion-animation' };
const pass = async ms => { mock.timers.tick(ms); await settle(); };
const ready = async window => { await window.animations.ready; return window; };   // (they are only there once somebody asks for them)
const textOf = (kind, n, id, name, { of = 'bit', as = 'walk' } = {}) => (kind === 'skins' ? writeSkin({ for: of, skin: colored(n, id, name) }) : writeAnimation({ for: of, ...moved(n, id, as, name) }));

function each(name, run, { kinds = ['skins', 'animations'] } = {}) {
  for (const host of ['preview', 'app']) for (const kind of kinds) test(`${name} (${kind}, ${host})`, async t => {
    const w = worldOf(host), one = kind === 'skins' ? 'skin' : 'animation';
    t.after(() => { for (const window of [...w.windows]) window.close(); });
    const at = { w, kind, one, isPlay: kind === 'animations', value: (n, id, as = 'walk') => (kind === 'skins' ? colored(n, id) : moved(n, id, as)),
      // Files that were there before.
      async files(...texts) { const window = await ready(await w.open()); for (const text of texts) await window.made.takeIn(text); return window; },
      async step(window, id, n, title) { const kept = window[kind].keep('bit', id, at.value(n, id), title); await pass(800); assert.equal((await kept).refused, undefined); },
      choose: (window, id) => (kind === 'skins' ? window.skins.wear('bit', id) : window.animations.pick('bit', 'walk', id)),
      isOn: (window, id) => { const row = window[kind].list('bit')[kind].find(its => its.id === id); return kind === 'skins' ? row.worn : row.on; },
      rows: async window => (await window.drafts.deleted()).rows.filter(row => row.kind === FORMATS[kind]),
      // The numbers of what is on the disk: of the files, and of the unfinished ones.
      disk: () => [[...w.made().values()].map(kind === 'skins' ? inSkin : inPlay).sort(), [...w.drafts().values()].map(kind === 'skins' ? inDraft : inPlayDraft).sort()] };
    await quietly(() => run(at));
  });
}

each('one row for each, with its name, whose it is, when it plays and all of its picture; it comes back to the letter, chosen as it was', async ({ w, kind, one, isPlay, files, step, choose, isOn, rows, disk }) => {
  const text = textOf(kind, 1, A, 'Dance'), window = await files(text, textOf(kind, 2, B, 'Other')), its = window[kind];
  await choose(window, A);
  await its.open('bit', { [one]: A });
  await step(window, A, 3, 'Bigger dance');
  await its.remove('bit', A);
  await its.remove('bit', B);
  for (const from of [window, await ready(await w.restart())]) {
    const found = await rows(from), row = found.find(({ id }) => id === A), { kind: format, for: of, name, source, at, design, draft } = row, { format: _, version, ...about } = JSON.parse(text);
    assert.deepEqual([found.length, format, of, name, typeof at, design], [2, FORMATS[kind], 'bit', 'Dance', 'number', null]);
    assert.deepEqual(JSON.parse(JSON.stringify({ ...about, ...source })), JSON.parse(JSON.stringify(source)), 'everything of its file');
    if (isPlay) assert.deepEqual([source.play.as, source.play.pictures.length > 0], ['walk', true]);
    assert.equal(draft?.name, 'Bigger dance', 'and what was unfinished of it');
  }
  const [next] = w.windows, row = (await rows(next)).find(({ id }) => id === A), back = await next.drafts.restoreDeleted(row);
  await settle();
  assert.equal(back.id, A);
  assert.equal(back.refused, undefined);
  assert.deepEqual([w.made().get(A), disk(), next[kind].list('bit')[kind][0].draft], [text, [[1], [3]], true]);
  if (w.kind === 'preview') assert.equal(isOn(next, A), true);   // (the app's windows here don't keep what was chosen: desktop/tests/animations.test.mjs)
  if (isPlay) assert.deepEqual([back.on, back.why, back.pushed], [undefined, undefined, undefined], 'what it does now, its list says');
  assert.deepEqual((await rows(next)).map(({ id }) => id), [B]);
});

for (const as of MOMENTS) each(`one for ${as} says so, and one that is off stays off`, async ({ files, rows, value }) => {
  const window = await files(textOf('animations', 1, A, 'Dance', { as })), { animations } = window;
  assert.equal(value(1, A, as).play.as, as);
  if (isSwitched(as)) await animations.turn('bit', A, false);
  await animations.remove('bit', A);
  const [row] = await rows(window);
  assert.equal(row.source.play.as, as);
  assert.equal((await window.drafts.restoreDeleted(row)).id, A);
  assert.equal(animations.list('bit').animations[0].on, false);
}, { kinds: ['animations'] });

each('one that was only begun and discarded has a row, too, and so have the discarded changes of one that is there', async ({ w, kind, one, isPlay, files, step, rows, disk }) => {
  const window = await files(textOf(kind, 1, A, 'Dance')), its = window[kind], { id } = await its.open('bit', { as: 'walk' });
  await step(window, id, 2, 'Begun');
  await its.discard('bit', id);
  await its.open('bit', { [one]: A });
  await step(window, A, 3, 'Dance');
  await its.discard('bit', A);
  const next = await ready(await w.restart()), found = await rows(next), about = row => [row.id, row.rev, row.name, row.for];
  assert.deepEqual(found.map(about).sort(), [[A, null, 'Dance', 'bit'], [id, null, 'Begun', 'bit']].sort());
  if (isPlay) assert.ok(found.every(({ source }) => source.play.as === 'walk'));
  assert.deepEqual(disk(), [[1], []]);
  for (const row of found) assert.equal((await next.drafts.restoreDeleted(row)).refused, undefined);
  await settle();
  const { [kind]: [kept], drafts } = next[kind].list('bit');
  assert.deepEqual([disk(), kept.draft, drafts.map(({ id: its, name }) => [its, name]), await rows(next)], [[[1], [2, 3]], true, [[id, 'Begun']], []]);
});

each('deleted, brought back, changed and deleted again: its newest row gives it as it was last', async ({ w, kind, files, rows, value, disk }) => {
  const window = await files(textOf(kind, 1, A, 'Dance')), its = window[kind];
  await its.remove('bit', A);
  await window.drafts.restoreDeleted((await rows(window))[0]);
  await its.open('bit', { [kind.slice(0, -1)]: A });
  assert.equal((await its.use('bit', A, kind === 'skins' ? { skin: value(2, A), name: 'Dance' } : { ...value(2, A), name: 'Dance' })).became, 'kept');
  await its.remove('bit', A);
  const next = await ready(await w.restart()), [row] = (await rows(next)).filter(({ rev }) => rev !== null);
  assert.equal((await next.drafts.restoreDeleted(row)).id, A);
  assert.deepEqual(disk()[0], [2]);
  assert.deepEqual((await rows(next)).filter(({ id, rev }) => id === A && rev !== null), []);
});

each('brought back in one window: the other one has it, too, and its own row brings nothing twice', async ({ w, kind, files, choose, isOn, rows, disk }) => {
  const window = await files(textOf(kind, 1, A, 'Dance')), other = await ready(await w.open());
  await choose(window, A);
  await window[kind].remove('bit', A);
  const [row] = await rows(window), [theirs] = await rows(other);
  assert.equal((await other.drafts.restoreDeleted(theirs)).id, A);
  await settle();
  assert.deepEqual([window[kind].list('bit')[kind].map(({ id }) => id), isOn(window, A), await rows(window)], [[A], true, []]);
  const again = await window.drafts.restoreDeleted(row);
  assert.ok(again.id === A || again.refused.code === 'gone', JSON.stringify(again));
  assert.deepEqual([disk()[0], w.made().size], [[1], 1]);
});

each('with as many as there may be it comes back all the same, and nobody can make another one then', async ({ w, kind, files, rows }) => {
  const window = await files(textOf(kind, 1, A, 'Dance')), most = MOST_OF[FORMATS[kind]];
  await window[kind].remove('bit', A);
  const [row] = await rows(window);
  for (let n = 0; n < most; n++) await window.host.save(madeId(1000 + n), textOf(kind, 1000 + n, madeId(1000 + n), `One ${n}`), 0);
  await settle();
  assert.equal(window[kind].noMore('bit').code, 'too-many');
  assert.equal((await window.drafts.restoreDeleted(row)).id, A);
  assert.deepEqual([w.made().size, window[kind].noMore('bit').code], [most + 1, 'too-many']);
  await window[kind].remove('bit', madeId(1000));
  assert.equal(window[kind].noMore('bit').code, 'too-many', 'as many as there may be');
  await window[kind].remove('bit', madeId(1001));
  assert.equal(window[kind].noMore('bit'), null);
});

each('one in which a newer version said something more comes back with that', async ({ w, kind, files, rows }) => {
  const text = textOf(kind, 1, A, 'Dance').replace(/\}$/, ',"later":[1.10]}'), window = await files(text);
  assert.equal(window[kind].list('bit')[kind][0].locked, true);
  await window[kind].remove('bit', A);
  const [row] = await rows(window);
  assert.deepEqual([row.name, row.for, !!row.source], ['Dance', 'bit', true]);
  assert.equal((await window.drafts.restoreDeleted(row)).id, A);
  assert.equal(w.made().get(A), text);
});

for (const kind of ['skins', 'animations']) test(`one of a companion that isn't there, or not loaded yet, has its row and comes back (${kind})`, async () => {
  const world = skinWindows(), text = textOf(kind, 1, A, 'Dance', { of: 'ghost' }), first = await ready(await world.start());
  await first.made.takeIn(text);
  await first[kind].remove('ghost', A);
  const window = world.open({ here: ['bit'] });
  await window[kind].ready;
  const [row] = (await window.drafts.deleted()).rows;
  assert.deepEqual([row.kind, row.for, row.name], [FORMATS[kind], 'ghost', 'Dance']);
  assert.equal((await window.drafts.restoreDeleted(row)).id, A);
  assert.equal(world.files.made.get(A), text);
  assert.deepEqual((await ready(await world.start()))[kind].list('ghost')[kind].map(({ name }) => name), ['Dance']);
});

// ---------- whose colors ----------
// (So a list needs no `counts` for one, as skins have it for what waits in them: what its row shows is what comes back.)
test('an animation has a color of its own for every letter in it, also for those that follow the companion\'s', () => {
  const { play, colors, follows, on } = moved(7, A, 'walk'), file = readKept(writeAnimation({ for: 'bit', play, colors, follows, on }));
  const used = new Set(play.pictures.flatMap(({ art }) => art.join('').replaceAll('.', '').split('')));
  for (const letter of used) assert.ok(letter in file.colors, letter);
  assert.ok(Object.keys(file.follows).length > 0 && Object.keys(file.follows).every(letter => letter in file.colors), 'one that follows has the color it had, too');
});
