// Skins a person makes for companions that are there already (maker/own-skins.js): kept while they are colored, used, put on,
// renamed, replaced, deleted and brought back, with windows that work on the same one and a host that refuses or answers late.
//   node --test tools/own-skins.test.mjs            (tools/own-skins-chance.test.mjs: the same by chance)
import { colored, crossing, inDraft, inSkin, settle, skinWindows, which } from './lib/skin-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { keptApp } from './lib/kept-app.mjs';
import { design } from './live-runtime.mjs';
import { cleanSource } from '../engine/made-source.js';
import { LIMITS, markOf, newMadeId, readDraft, readKept, skinWork, writeDraft } from '../engine/made-file.js';
import { writeSkin } from '../engine/own-file.js';
import { createSkins } from '../maker/own-skins.js';
import { createDrafts } from '../maker/drafts.js';
import { world as onHost } from './lib/skin-hosts.mjs';
import { openColoring } from '../maker/coloring.js';
import { MOST_OF } from '../runtime/made.js';
import { STRINGS } from '../ui/strings.js';

mock.timers.enable({ apis: ['setTimeout'] });
const pass = async ms => { mock.timers.tick(ms); await settle(); };
const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };
const refusal = (code, now) => Object.assign(new Error(code), { code, ...(now && { now }) });
const failing = (...whats) => (go, what) => { if (whats.includes(what)) throw refusal('write-failed'); return go(); };
const A = 'my-000000000001', B = 'my-000000000002', C = 'my-000000000003', BIT = design('bit');
const words = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
const codeOf = answer => answer.refused?.code ?? null;
const file = (n, id, name) => writeSkin({ for: 'bit', skin: colored(n, id, name) });
const revOf = (world, id) => world.changes.findLast(one => one.id === id).rev;
const colorsIn = files => [...files.values()].map(inDraft).sort();

// Somebody begins a new one, colors it and uses it: its id.
async function made(window, n, name = 'Sunset', of = 'bit') {
  const { id } = await window.skins.open(of), answer = await window.skins.use(of, id, { skin: colored(n, id, name), name });
  assert.deepEqual([answer.id, answer.refused], [id, undefined]);
  await settle();
  return id;
}
// A step in the editor, kept.
async function step(window, id, n, name = 'Sunset') {
  const kept = window.skins.keep('bit', id, colored(n, id, name), name);
  await pass(800);
  return kept;
}
const row = (window, id) => window.skins.list('bit').skins.find(one => one.id === id);

// ---------- a file for each skin ----------
test('one that was used is a file of its own, as one from somebody is kept', async () => {
  const world = skinWindows(), window = await world.start(), id = await made(window, 1);
  assert.deepEqual([...world.files.made], [[id, file(1, id)]]);
  assert.deepEqual(await window.made.takeIn(file(1, id)), { id, kind: 'companion-skin', same: true });
  assert.deepEqual(window.runtime.own.get('bit'), [colored(1, id)], 'and the runtime has it');
  assert.deepEqual(readKept(world.files.made.get(id)).for, 'bit');
});

test('it is named by its companion and its id: under another companion there is none with it', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, id = await made(window, 1), before = [...world.files.made];
  const calls = [skins.open('ghost', { skin: id }), skins.keep('ghost', id, colored(2, id)), skins.use('ghost', id, { skin: colored(2, id) }), skins.wear('ghost', id), skins.rename('ghost', id, 'Dawn'),
    skins.remove('ghost', id), skins.discard('ghost', id), skins.undoDiscard('ghost', id), skins.replace('ghost', id, id)];
  assert.deepEqual((await Promise.all(calls)).map(codeOf), Array(9).fill('gone'));
  assert.deepEqual([[...world.files.made], world.chosen('ghost'), skins.list('ghost')], [before, 'original', { skins: [], drafts: [], missing: null }]);
});

test('ours can have skins; one that somebody made can\'t yet, and neither can one nobody knows', async () => {
  const world = skinWindows(), { skins, runtime } = await world.start();
  runtime.inspect.all[A] = { design: { ...BIT, id: A } };
  assert.deepEqual(['bit', 'ghost', A, 'nobody'].map(skins.canHave), [true, true, false, false]);
  for (const id of [A, 'nobody']) for (const call of ['open', 'keep', 'use', 'wear', 'rename', 'remove', 'restore', 'replace', 'discard', 'undoDiscard']) assert.equal(codeOf(await skins[call](id, B, call === 'use' ? {} : C)), 'gone', `${call} ${id}`);
  assert.deepEqual(skins.list(A), { skins: [], drafts: [], missing: null });
});

test('asked for again it is the same one', async () => {
  const world = skinWindows(), { skins, runtime, made: making, drafts, host } = await world.start();
  assert.equal(createSkins({ runtime, made: making, drafts, host }), skins);
});

// ---------- the list ----------
test('the list: in the order of their ids, whatever is changed, with what is unfinished, worn and locked', async () => {
  const world = skinWindows();
  await world.disk.save(C, file(3, C, 'Moss'), 0);
  await world.disk.save(A, file(1, A, 'Sunset'), 0);
  await world.disk.save(B, file(2, B, 'Dusk').replace(/\}$/, ',"later":1}'), 0);
  const window = await world.start(), { skins } = window, plain = { worn: false, look: null, draft: false, locked: false };
  assert.deepEqual(skins.list('bit'), { skins: [{ id: A, name: 'Sunset', ...plain }, { id: B, name: 'Dusk', ...plain, locked: true }, { id: C, name: 'Moss', ...plain }], drafts: [], missing: null });
  await skins.rename('bit', A, 'Zebra');
  await skins.wear('bit', C);
  await skins.open('bit', { skin: C });
  await step(window, C, 4);
  assert.deepEqual(skins.list('bit').skins, [{ id: A, name: 'Zebra', ...plain }, { id: B, name: 'Dusk', ...plain, locked: true }, { id: C, name: 'Moss', ...plain, worn: true, draft: true }]);
  // One that a newer version wrote can be worn and deleted, but isn't written over.
  assert.deepEqual([(await skins.open('bit', { skin: B })).refused.code, (await skins.rename('bit', B, 'Day')).refused.code], ['locked', 'newer']);
  assert.deepEqual(await skins.wear('bit', B), { id: B, worn: true });
});

test('one that was never used stands apart, with the name it has', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, { id } = await skins.open('bit');
  assert.deepEqual(skins.list('bit').drafts, [], 'nothing is kept before the first step');
  await step(window, id, 1, '');
  assert.deepEqual(skins.list('bit'), { skins: [], drafts: [{ id, name: null, locked: false, skin: colored(1, id, 'My skin') }], missing: null });
});

// (He is a block the engine draws by itself, so a skin of his is colored on a drawing of him.)
test('one for Clawd is colored, used, worn, renamed and deleted like any other', async () => {
  const world = skinWindows({ designs: { clawd: design('clawd') } }), window = await world.start(), { skins } = window;
  const { id, editor } = await skins.open('clawd'), coloring = openColoring(editor.design, { id, name: 'Moss' });
  coloring.choose('B', '#2a9a5a');
  assert.deepEqual(await skins.use('clawd', id, { skin: coloring.result(), name: 'Moss' }), { id, became: 'kept', worn: true });
  assert.deepEqual(skins.list('clawd').skins, [{ id, name: 'Moss', worn: true, look: null, draft: false, locked: false }]);
  assert.deepEqual([(await skins.rename('clawd', id, 'Fern')).refused, (await skins.remove('clawd', id)).refused, skins.list('clawd').skins], [undefined, undefined, []]);
});

test('what the fitting says of each: look at it again, plain in a pose, or another character', async () => {
  const coloring = openColoring(BIT, { id: A, name: 'Dots' });
  coloring.paint('front', [[4, 4], [5, 4], [6, 4], [4, 5], [5, 5]], '#ff0000');
  const skin = coloring.result(), text = writeSkin({ for: 'bit', skin }), key = Object.keys(skin.drawings).find(one => one.startsWith('front.'));
  const look = async its => { const world = skinWindows({ designs: { bit: its } }); await world.disk.save(A, text, 0); const window = await world.start(); return { window, look: row(window, A).look }; };
  assert.equal((await look(BIT)).look, null);
  // We have drawn one pose anew: where its paint finds no place, it's plain.
  const redrawn = structuredClone(BIT), pose = redrawn.body.variants[key.slice(6)];
  pose.art = pose.art.map((line, r) => (r % 2 ? line.replaceAll('B', 'D') : line.replaceAll('B', 'H')));
  const again = (await look(redrawn)).look;
  assert.equal(again.what, 'again');
  assert.ok(again.keys.includes(key) && again.plain.every(one => again.keys.includes(one)), JSON.stringify(again));
  const other = { ...structuredClone(design('ghost')), id: 'bit', name: 'Bit' }, { window, look: another } = await look(other);
  assert.equal(another.what, 'another');
  // It stays chosen, and isn't worn; and it can't be put on.
  assert.deepEqual(await window.skins.wear('bit', A), { refused: { code: 'another', text: words('made.skin.no.another', { name: 'Bit' }) } });
  window.runtime.setCompanion('bit', { skin: A });
  assert.deepEqual([row(window, A).worn, window.skins.list('bit').missing], [false, { id: A, name: 'Dots', why: 'another' }]);
});

test('a chosen one that isn\'t here is named as far as its name is known, and is worn when it comes', async () => {
  const world = skinWindows();
  world.settings.set('bit', { skin: A, parachute: { color: 'match', pattern: 'plain' } });
  const window = await world.start(), { skins } = window, heard = [];
  assert.deepEqual(skins.list('bit').missing, { id: A, name: null, why: 'gone' });
  await window.host.save(A, file(1, A), 0);
  await settle();
  assert.deepEqual([skins.list('bit').missing, row(window, A).worn, window.chosen('bit')], [null, true, A]);
  // Deleted here: the choice stays, and the name is known.
  const { rev } = await skins.remove('bit', A);
  assert.deepEqual([skins.list('bit').missing, world.chosen('bit')], [{ id: A, name: 'Sunset', why: 'gone' }, A]);
  // Another start knows it from the list of the deleted ones, a moment later.
  const next = await world.start();
  next.skins.on(id => heard.push(id));
  assert.equal(next.skins.list('bit').missing.name, null);
  await settle();
  assert.deepEqual([next.skins.list('bit').missing.name, heard], ['Sunset', ['bit']]);
  assert.deepEqual(await skins.restore('bit', A, rev), { id: A });
  assert.deepEqual([skins.list('bit').missing, row(window, A).worn], [null, true]);
});

// ---------- opening ----------
for (const host of ['app', 'preview']) test(host + ' opens the same work until another window changes the draft', async t => {
  const disk = onHost(host), first = await disk.open(), second = await disk.open();
  const drafts = createDrafts(second), work = drafts.forKind('skin', { drawing: () => null });
  t.after(() => { drafts.stop(); first.close(); second.close(); });
  const { id } = await first.skins.open('bit');
  await step(first, id, 1);
  const [draft] = disk.drafts().keys();
  assert.equal((await work.open(draft)).from, 'draft');
  const held = work.holding(draft);
  await work.open(draft);
  assert.equal(work.idOf(held), draft);
  await step(first, id, 2);
  assert.equal(which((await work.open(draft)).source.skin), 2);
  assert.equal(work.idOf(held), null);
});

test('what an editor needs: a new one with its id, a kept one, and its unfinished state before that', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window;
  const first = await skins.open('bit'), from = await skins.open('bit', { from: 'subpixels' });
  assert.deepEqual([first.from, Object.keys(first.editor), first.editor.name, from.editor.from, first.id === from.id], ['new', ['design', 'id', 'name'], '', 'subpixels', false]);
  assert.deepEqual([first.editor.id, world.files.drafts.size, window.asked.filter(([what]) => what.endsWith('.save'))], [first.id, 0, []]);
  const id = await made(window, 1), kept = await skins.open('bit', { skin: id });
  assert.deepEqual([kept.id, kept.from, kept.editor.skin, kept.editor.name], [id, 'kept', colored(1, id), 'Sunset']);
  assert.ok(!Object.keys(kept.editor.design.skins).some(key => key.startsWith('my-')) && kept.editor.design.body === window.runtime.inspect.all.bit.design.body);
  await step(window, id, 2, 'Dusk');
  const again = await skins.open('bit', { skin: id });
  assert.deepEqual([again.from, again.editor.skin, again.editor.name], ['draft', colored(2, id, 'Dusk'), 'Dusk']);
  // After another start, too.
  for (const one of world.windows) one.close();
  const next = await world.start(), after = await next.skins.open('bit', { skin: id });
  assert.deepEqual([after.from, after.editor.skin], ['draft', colored(2, id, 'Dusk')]);
  assert.equal(codeOf(await skins.open('bit', { skin: C })), 'gone');
});

// ---------- the draft ----------
test('the draft: an id of its own, whose it is, which skin, and the mark of the kept one when the work began', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, { id } = await skins.open('bit');
  assert.deepEqual(await step(window, id, 1), { id, became: 'kept', rev: 1 });
  const [[draft, text]] = world.files.drafts;
  assert.notEqual(draft, id);
  assert.deepEqual(JSON.parse(text), { format: 'companion-draft', version: 1, name: 'Sunset', was: null, source: { plan: 'skin', by: 1, for: 'bit', id, skin: colored(1, id) } });
  await skins.use('bit', id, { skin: colored(1, id), name: 'Sunset' });
  await skins.open('bit', { skin: id });
  await step(window, id, 2);
  const { id: _, name, ...inSkin } = colored(1, id), now = world.draftOf(id);
  assert.deepEqual([now.was, now.name], [markOf(inSkin), null], 'called as the kept one is');
  assert.notEqual(now.id, id);
});

test('an app from before takes it for nothing it can open: it is no drawing', () => {
  assert.equal(cleanSource(skinWork({ for: 'bit', skin: colored(1, A) })), null);
});

test('a skin\'s draft is none of the unfinished companions, is never used or discarded as one, and is not counted as locked', async () => {
  const world = skinWindows(), window = await world.start(), { skins, drafts } = window, { id } = await skins.open('bit');
  await step(window, id, 1);
  const { id: draft } = world.draftOf(id), text = world.files.drafts.get(draft), other = await world.start();
  for (const one of [drafts, other.drafts]) {
    assert.deepEqual([one.all(), one.all({ every: true }), one.problems(), one.unsent()], [[], [], [], []]);
    assert.equal(codeOf(await one.discard(draft)), 'gone');
    assert.equal(codeOf(await one.open(draft)), 'gone');
    assert.notEqual(codeOf(await one.remove(draft)), null);
  }
  // Whatever would be saved in its place goes on under another id.
  const { source } = JSON.parse((await import('node:fs')).readFileSync(new URL('./maker/saved-free-1.json', import.meta.url)));
  const answer = drafts.keep(draft, source, 'Moss');
  await pass(800);
  assert.equal((await answer).became, 'as-new');
  assert.deepEqual([world.files.drafts.get(draft), world.files.drafts.size, skins.list('bit').drafts.map(one => one.id)], [text, 2, [id]]);
  assert.deepEqual([...world.files.made], []);
});

test('a page without this leaves the drafts of skins alone: not listed, not cleaned up', async () => {
  const world = skinWindows();
  await world.disk.save(A, file(1, A), 0);
  await world.disk.drafts.save(B, writeDraft({ source: skinWork({ for: 'bit', skin: colored(1, A) }) }), 0);
  const { createDrafts } = await import('../maker/drafts.js'), { createMade } = await import('../maker/companions.js'), { pretendRuntime } = await import('./lib/pretend-runtime.mjs');
  const drafts = createDrafts({ host: world.disk, made: createMade({ runtime: pretendRuntime(), host: world.disk }) });
  await drafts.ready;
  await settle();
  assert.deepEqual([drafts.all(), drafts.problems(), drafts.unsent(), world.files.drafts.size], [[], [], [], 1]);
  // With this one it goes: it says what the skin says.
  await world.start();
  assert.equal(world.files.drafts.size, 0);
});

test('one that a newer version wrote is shown, can\'t be opened, and nothing is written over it', async () => {
  const world = skinWindows();
  await world.disk.save(A, file(1, A), 0);
  const text = JSON.stringify({ ...JSON.parse(writeDraft({ name: 'Later', source: skinWork({ for: 'bit', skin: colored(2, A) }) })), mood: 'happy' });
  // (The browser's store refuses such a one from this version; a newer one has written it.)
  const newer = { id: B, rev: 9, text };
  const later = skinWindows({ disk: { ...world.disk, drafts: { ...world.disk.drafts, list: async () => ({ rev: 9, files: [newer], problems: [] }) } } }), other = await later.start();
  assert.deepEqual([row(other, A).locked, row(other, A).draft, codeOf(await other.skins.open('bit', { skin: A }))], [true, true, 'locked']);
  assert.deepEqual([other.drafts.all(), other.skins.unfinished()], [[], [{ kind: 'companion-skin', for: 'bit', id: A, name: 'Later', locked: true }]]);
  assert.equal(codeOf(await other.skins.discard('bit', A)), 'locked');
  assert.ok(!other.asked.some(([what]) => /^drafts\.(save|remove)$/.test(what)));
});

test('skins and companions share the room for 50: when it is full it says which can go, and is kept as soon as one has', async () => {
  const world = skinWindows(), { source } = JSON.parse((await import('node:fs')).readFileSync(new URL('./maker/saved-free-1.json', import.meta.url)));
  for (let n = 0; n < 48; n++) await world.disk.drafts.save(newMadeId(), writeDraft({ name: `One ${n}`, source }), 0);
  const window = await world.start(), { skins, drafts } = window, ids = [];
  for (const n of [1, 2]) { const { id } = await skins.open('ghost'); skins.keep('ghost', id, colored(n, id, `Skin ${n}`), `Skin ${n}`); ids.push(id); }
  await pass(800);
  const { id } = await skins.open('bit'), full = await quietly(() => step(window, id, 3));
  assert.deepEqual([full.became, full.refused.code, full.refused.text], ['refused', 'too-many', STRINGS['made.draft.no.too-many']]);
  const can = full.refused.unfinished;
  assert.deepEqual([can.length, can.filter(one => one.kind === 'companion').length, can.filter(one => one.for === 'ghost').map(one => one.id).sort()], [51, 48, [...ids].sort()]);
  assert.deepEqual([skins.unsent(), drafts.unsent().map(({ kind, text }) => [kind, text])], [[{ for: 'bit', id, name: 'Sunset', text: STRINGS['made.draft.no.too-many'] }], [['skin', STRINGS['made.draft.no.too-many']]]]);
  await skins.discard('ghost', ids[0]);
  await pass(5000);
  assert.deepEqual([skins.unsent(), inDraft(world.files.drafts.get(world.draftOf(id).id))], [[], 3]);
});

test('a draft whose companion isn\'t here waits, and is there with it', async () => {
  const world = skinWindows(), window = await world.start(), { id } = await window.skins.open('bit');
  await step(window, id, 1);
  const without = await world.start({ here: ['ghost'] });
  assert.deepEqual([without.skins.list('bit').drafts, codeOf(await without.skins.open('bit', { skin: id })), world.files.drafts.size], [[], 'gone', 1]);
  assert.deepEqual(without.skins.unfinished().map(one => [one.for, one.id]), [['bit', id]]);
  without.runtime.inspect.all.bit = { design: BIT };
  assert.deepEqual([without.skins.list('bit').drafts.map(one => one.id), (await without.skins.open('bit', { skin: id })).editor.skin], [[id], colored(1, id)]);
});

test('what a closing page has to wait for is one list: unsent and flush of the drafts have the skins too', async () => {
  const world = skinWindows(), window = await world.start(), { skins, drafts } = window, { id } = await skins.open('bit');
  skins.keep('bit', id, colored(1, id), 'Sunset');
  assert.deepEqual(drafts.unsent().map(({ kind, text }) => [kind, text]), [['skin', null]]);
  assert.deepEqual([await drafts.flush(), inDraft([...world.files.drafts.values()][0])], [[], 1]);
  skins.keep('bit', id, colored(2, id), 'Sunset');
  drafts.stop();
  await pass(5000);
  assert.equal(inDraft([...world.files.drafts.values()][0]), 1, 'nothing is sent any more');
});

// ---------- Use it ----------
test('use: the draft, the file, the choice, and then the draft goes, and isn\'t kept for later', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, { id } = await skins.open('bit');
  window.asked.length = 0;
  assert.deepEqual(await skins.use('bit', id, { skin: colored(1, id), name: 'Sunset' }), { id, became: 'kept', worn: true });
  await settle();
  assert.deepEqual(window.asked.map(([what]) => what), ['drafts.save', 'made.save', 'settings.save', 'drafts.remove']);
  assert.deepEqual((await world.disk.drafts.deleted()).all, []);
  assert.deepEqual([world.chosen('bit'), world.files.drafts.size, row(window, id)], [id, 0, { id, name: 'Sunset', worn: true, look: null, draft: false, locked: false }]);
});

test('use: when the file can\'t be saved, or the choice can\'t, the draft stays and it says so', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, before = await made(window, 9, 'Before'), { id } = await skins.open('bit'), skin = colored(1, id);
  window.hook = failing('made.save');
  const unsaved = await quietly(() => skins.use('bit', id, { skin, name: 'Sunset' }));
  assert.deepEqual([unsaved.became, unsaved.refused], ['refused', { code: 'write-failed', text: STRINGS['made.no.write-failed'] }]);
  assert.deepEqual([world.files.made.size, inDraft(world.files.drafts.get(world.draftOf(id).id)), world.chosen('bit'), window.chosen('bit')], [1, 1, before, before]);
  window.hook = failing('settings.save');
  const unworn = await skins.use('bit', id, { skin, name: 'Sunset' });
  assert.deepEqual([unworn.id, unworn.worn, unworn.refused], [id, false, { code: 'not-worn', text: STRINGS['made.skin.no.not-worn'] }]);
  assert.deepEqual([inSkin(world.files.made.get(id)), world.files.drafts.size, world.chosen('bit'), window.chosen('bit')], [1, 1, before, before], 'what is seen is what is kept');
  window.hook = null;
  assert.deepEqual(await skins.use('bit', id, { skin, name: 'Sunset' }), { id, became: 'kept', worn: true });
  await settle();
  assert.deepEqual([world.files.drafts.size, world.chosen('bit')], [0, id]);
});

test('use: what was colored since it was pressed stays unfinished', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, { id } = await skins.open('bit');
  let go;
  window.hook = async (ask, what) => { if (what === 'made.save') await new Promise(resolve => { go = resolve; }); return ask(); };
  const used = skins.use('bit', id, { skin: colored(1, id), name: 'Sunset' });
  await settle();
  const later = skins.keep('bit', id, colored(2, id), 'Sunset');
  window.hook = null;
  go();
  assert.deepEqual(await used, { id, became: 'kept', worn: true });
  await pass(800);
  assert.equal((await later).became, 'kept');
  assert.deepEqual([inSkin(world.files.made.get(id)), inDraft(world.files.drafts.get(world.draftOf(id).id)), row(window, id).draft], [1, 2, true]);
});

test('use: the companion has become another character, so it is a new skin, and the old one stays', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, id = await made(window, 1), before = world.files.made.get(id);
  await skins.open('bit', { skin: id });
  // (What an editor does then: it gives its skin an id of its own.)
  const fresh = newMadeId(), kept = skins.keep('bit', id, colored(2, fresh), 'Sunset');
  await pass(800);
  assert.deepEqual(await kept, { id: fresh, became: 'as-new', rev: world.changes.at(-1).rev, from: id, text: words('made.skin.anew', { name: 'Bit' }) });
  assert.deepEqual([readDraft([...world.files.drafts.values()][0]).was, row(window, id).draft, skins.list('bit').drafts.map(one => one.id)], [null, false, [fresh]]);
  // The editor goes on with the names it knows.
  assert.equal((await step({ skins: { keep: (of, _, skin, name) => skins.keep(of, id, { ...skin, id: fresh }, name) } }, id, 3)).became, 'kept');
  assert.deepEqual(await skins.use('bit', id, { skin: colored(3, fresh), name: 'Sunset' }), { id: fresh, became: 'kept', worn: true });
  assert.deepEqual([world.files.made.get(id), inSkin(world.files.made.get(fresh)), world.chosen('bit')], [before, 3, fresh]);
  // The same without a step before.
  await skins.open('bit', { skin: id });
  const other = newMadeId(), answer = await skins.use('bit', id, { skin: colored(4, other), name: 'Sunset' });
  assert.deepEqual([answer.id, answer.became, answer.from, answer.text], [other, 'as-new', id, words('made.skin.anew', { name: 'Bit' })]);
  assert.equal(world.files.made.get(id), before);
});

test('nothing to keep: a step without a skin keeps nothing, and can\'t be used', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, { id } = await skins.open('bit');
  assert.deepEqual(await skins.keep('bit', id, null, 'Sunset'), { id, became: 'empty' });
  assert.deepEqual((await skins.use('bit', id, { skin: null, name: '' })).refused, { code: 'unchanged', text: STRINGS['editor.skin.no.unchanged'] });
  assert.deepEqual([world.files.drafts.size, world.files.made.size], [0, 0]);
});

test('everything undone in a new skin: what was kept of it goes, also what still waits, and the next step is kept as before', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, { id } = await skins.open('bit');
  await step(window, id, 1);
  const waits = skins.keep('bit', id, colored(2, id), 'Sunset');
  // (Without a reason, or with too many colors, nothing changes.)
  for (const why of [undefined, 'colors']) assert.deepEqual(await skins.keep('bit', id, null, 'Sunset', why), { id, became: 'empty' });
  assert.deepEqual([skins.unsent().length, colorsIn(world.files.drafts)], [1, [1]]);
  const undone = await skins.keep('bit', id, null, 'Sunset', 'unchanged');
  await pass(5000);
  assert.deepEqual([undone, (await waits).became], [{ id, became: 'empty' }, 'empty']);
  assert.deepEqual([world.files.drafts.size, skins.unsent(), skins.list('bit').drafts, (await window.drafts.deleted()).rows], [0, [], [], []]);
  assert.deepEqual(await step(window, id, 3), { id, became: 'kept', rev: revOf(world, world.draftOf(id).id) });
  assert.deepEqual([colorsIn(world.files.drafts), skins.list('bit').drafts.map(one => one.id)], [[3], [id]]);
  // Before anything was sent, and with a step right after it, which counts.
  const { id: other } = await skins.open('bit');
  skins.keep('bit', other, colored(4, other), '');
  await skins.keep('bit', other, null, '', 'unchanged');
  await pass(5000);
  assert.deepEqual(colorsIn(world.files.drafts), [3]);
  const again = skins.keep('bit', id, null, 'Sunset', 'unchanged'), next = step(window, id, 5);
  assert.deepEqual([(await again).became, (await next).id, colorsIn(world.files.drafts)], ['empty', id, [5]]);
  // Another start has nothing of one that was undone, either.
  await skins.keep('bit', id, null, 'Sunset', 'unchanged');
  window.close();
  assert.deepEqual((await world.start()).skins.list('bit').drafts, []);
});

test('everything undone in one that is kept already: its unfinished changes go, and the skin stays', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, id = await made(window, 1);
  await skins.open('bit', { skin: id });
  await step(window, id, 2);
  assert.deepEqual(await skins.keep('bit', id, null, 'Sunset', 'unchanged'), { id, became: 'empty' });
  assert.deepEqual([world.files.drafts.size, inSkin(world.files.made.get(id)), row(window, id).draft], [0, 1, false]);
  await step(window, id, 3);
  assert.deepEqual(await skins.use('bit', id, { skin: colored(3, id), name: 'Sunset' }), { id, became: 'kept', worn: true });
  assert.deepEqual([inSkin(world.files.made.get(id)), world.files.made.size], [3, 1]);
  // When the host can't take it away it says so, and what was kept stays there until the next try.
  await step(window, id, 4);
  window.hook = failing('drafts.remove');
  assert.deepEqual(await skins.keep('bit', id, null, 'Sunset', 'unchanged'), { id, became: 'refused', refused: { code: 'not-saved', text: STRINGS['made.draft.no.not-saved'] } });
  assert.deepEqual([colorsIn(world.files.drafts), row(window, id).draft], [[4], true]);
  window.hook = null;
  await pass(5000);
  assert.deepEqual([colorsIn(world.files.drafts), row(window, id).draft, skins.unsent()], [[], false, []]);
});

test('one without a name gets the next free one', async () => {
  const world = skinWindows(), window = await world.start(), names = [];
  for (const n of [1, 2, 3]) names.push(readKept(world.files.made.get(await made(window, n, n === 3 ? 'My skin' : ''))).skin.name);
  assert.deepEqual(names, ['My skin', 'My skin 2', 'My skin 3']);
});

// ---------- two windows, and an older app ----------
test('the same skin in two windows: nothing is written over, the work goes on as a skin of its own', async () => {
  const world = skinWindows(), one = await world.start(), id = await made(one, 1), two = await world.start();
  for (const window of [one, two]) await window.skins.open('bit', { skin: id });
  await step(one, id, 2);
  await step(two, id, 3);
  assert.deepEqual([...world.files.drafts.values()].map(inDraft).sort(), [2, 3], 'each has a draft');
  assert.deepEqual([one, two].map(window => [row(window, id).draft, window.skins.list('bit').drafts.length]), [[true, 1], [true, 1]], 'and none is hidden');
  assert.deepEqual(await one.skins.use('bit', id, { skin: colored(2, id), name: 'Sunset' }), { id, became: 'kept', worn: true });
  const answer = await two.skins.use('bit', id, { skin: colored(3, id), name: 'Sunset' });
  assert.deepEqual([answer.became, answer.from, answer.text, answer.worn], ['as-new', id, STRINGS['made.skin.usedAsNew'], true]);
  await settle();
  assert.deepEqual([inSkin(world.files.made.get(id)), inSkin(world.files.made.get(answer.id)), world.files.drafts.size], [2, 3, 0]);
  // The editor goes on with the id it has, and so does the work.
  assert.deepEqual([(await step(two, id, 4)).id, inSkin(world.files.made.get(id))], [answer.id, 2]);
  assert.equal((await two.skins.use('bit', id, { skin: colored(4, id), name: 'Sunset' })).id, answer.id);
  assert.deepEqual([inSkin(world.files.made.get(id)), inSkin(world.files.made.get(answer.id))], [2, 4]);
});

test('changed or deleted by somebody else meanwhile, the work goes on as a skin of its own', async () => {
  for (const change of ['changed', 'deleted']) {
    const world = skinWindows(), window = await world.start(), id = await made(window, 1), { skins } = window;
    await skins.open('bit', { skin: id });
    await step(window, id, 2);
    if (change === 'changed') await world.disk.save(id, file(7, id, 'Sunset'), 1); else await world.disk.remove(id, 1);
    const answer = await skins.use('bit', id, { skin: colored(2, id), name: null });
    assert.deepEqual([answer.became, answer.from === id, answer.id === id], ['as-new', true, false], change);
    assert.deepEqual([inSkin(world.files.made.get(id)), inSkin(world.files.made.get(answer.id)), world.chosen('bit')], [change === 'changed' ? 7 : null, 2, answer.id]);
  }
});

test('the work went on as a skin of its own, and its old draft couldn\'t be removed: that one goes with the next step', async () => {
  const world = skinWindows(), window = await world.start(), id = await made(window, 1), { skins } = window;
  await skins.open('bit', { skin: id });
  await step(window, id, 2);
  await world.disk.save(id, file(7, id, 'Sunset'), revOf(world, id));
  window.hook = failing('drafts.remove');
  const answer = await skins.use('bit', id, { skin: colored(2, id), name: 'Sunset' });
  assert.deepEqual([answer.became, colorsIn(world.files.drafts), row(window, id).draft], ['as-new', [2], true]);
  window.hook = null;
  await step(window, id, 3);
  assert.deepEqual([colorsIn(world.files.drafts), row(window, id).draft, row(window, answer.id).draft], [[3], false, true]);
});

test('deleted by somebody else in the moment it is put on, the work goes on as a skin of its own, and that is worn', async () => {
  const world = skinWindows(), window = await world.start(), id = await made(window, 1), { skins } = window;
  await skins.open('bit', { skin: id });
  await skins.wear('bit', null);
  let isDone = false;
  window.hook = async (ask, what) => { if (what === 'settings.save' && !isDone) { isDone = true; await world.disk.remove(id, world.changes.findLast(one => one.id === id).rev); } return ask(); };
  const answer = await skins.use('bit', id, { skin: colored(2, id), name: 'Sunset' });
  assert.deepEqual([answer.became, answer.worn, answer.id === id, world.chosen('bit'), inSkin(world.files.made.get(answer.id))], ['as-new', true, false, answer.id, 2]);
});

test('colored by somebody else in the moment the used draft goes: nothing is written over', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, { id } = await skins.open('bit');
  await step(window, id, 1);
  const { id: draft } = world.draftOf(id);
  let isWorn = false;
  window.hook = async (ask, what) => {
    if (what === 'drafts.remove' && isWorn) { isWorn = false; await world.disk.drafts.save(draft, writeDraft({ source: skinWork({ for: 'bit', skin: colored(7, id) }) }), world.changes.findLast(one => one.id === draft).rev); }
    if (what === 'settings.save') isWorn = true;
    return ask();
  };
  assert.equal((await skins.use('bit', id, { skin: colored(1, id), name: 'Sunset' })).became, 'kept');
  await step(window, id, 2);
  assert.deepEqual([...world.files.drafts.values()].map(inDraft).sort(), [2, 7]);
});

test('another name for it elsewhere is no other skin: the work goes on, under that name', async () => {
  const world = skinWindows(), one = await world.start(), id = await made(one, 1), two = await world.start();
  await two.skins.open('bit', { skin: id });
  await one.skins.rename('bit', id, 'Dawn');
  await step(two, id, 2, 'Sunset');
  assert.equal((await two.skins.use('bit', id, { skin: colored(2, id), name: 'Sunset' })).became, 'kept');
  assert.deepEqual([world.files.made.size, readKept(world.files.made.get(id)).skin.name, inSkin(world.files.made.get(id))], [1, 'Dawn', 2]);
});

test('somebody else\'s change of the draft itself: both stay', async () => {
  const world = skinWindows(), window = await world.start(), { id } = await window.skins.open('bit');
  await step(window, id, 1);
  const { id: draft } = world.draftOf(id), [change] = world.changes.slice(-1);
  await world.disk.drafts.save(draft, writeDraft({ name: 'Sunset', source: skinWork({ for: 'bit', skin: colored(8, id) }) }), change.rev);
  const answer = await step(window, id, 2);
  assert.deepEqual([answer.became, answer.from], ['as-new', id]);
  assert.deepEqual([...world.files.drafts.values()].map(inDraft).sort(), [2, 8]);
  assert.deepEqual(window.skins.list('bit').drafts.map(({ id: its, skin }) => [its, which(skin)]).sort(([, a], [, b]) => a - b), [[answer.id, 2], [id, 8]]);
});

// ---------- wearing ----------
test('wear: also for one that isn\'t on screen; refused, everything is as before', async () => {
  const world = skinWindows(), window = await world.start(), { skins, runtime } = window, a = await made(window, 1), b = await made(window, 2);
  assert.deepEqual([runtime.getOptions().companions, world.chosen('bit')], [[], b]);
  assert.deepEqual(await skins.wear('bit', a), { id: a, worn: true });
  assert.deepEqual([world.chosen('bit'), row(window, a).worn, row(window, b).worn], [a, true, false]);
  window.hook = failing('settings.save');
  assert.deepEqual(await skins.wear('bit', b), { refused: { code: 'not-saved', text: STRINGS['made.no.not-saved'] } });
  assert.deepEqual([window.chosen('bit'), world.chosen('bit')], [a, a]);
  window.hook = null;
  assert.equal(codeOf(await skins.wear('bit', C)), 'gone');
  assert.deepEqual([await skins.wear('bit', null), world.chosen('bit')], [{ id: 'original', worn: true }, 'original']);
});

test('what is worn is what was chosen last, however long a use takes', async () => {
  const world = skinWindows(), window = await world.start(), { skins, runtime } = window, a = await made(window, 1), b = await made(window, 2);
  const slow = async (choose, wanted) => {
    let go;
    window.hook = async (ask, what) => { if (what === 'made.save' && !go) await new Promise(resolve => { go = resolve; }); return ask(); };
    const { id } = await skins.open('bit'), used = skins.use('bit', id, { skin: colored(3, id), name: 'Late' });
    await settle();
    await choose(id);
    go();
    const answer = await used;
    await settle();
    assert.deepEqual([answer.worn, answer.refused, world.chosen('bit'), window.chosen('bit'), world.files.drafts.size], [false, undefined, wanted, wanted, 0]);
  };
  await slow(() => skins.wear('bit', a), a);
  await slow(() => skins.wear('bit', a), a);                   // (what is worn already is a choice, too)
  await slow(async () => runtime.setCompanion('bit', { skin: 'gold' }), 'gold');   // in the list of its own colors
  const other = await world.start();
  await slow(async () => { await other.skins.wear('bit', b); await settle(); }, b);
});

test('a choice in another window counts as one, and a refused one goes back to that', async () => {
  const world = skinWindows(), one = await world.start(), a = await made(one, 1), b = await made(one, 2), two = await world.start();
  await two.skins.wear('bit', a);
  await settle();
  assert.equal(one.chosen('bit'), a);
  one.hook = failing('settings.save');
  await one.skins.wear('bit', b);
  assert.deepEqual([one.chosen('bit'), two.chosen('bit'), world.chosen('bit')], [a, a, a]);
});

test('the app says a choice to the other windows, as the real one does: of two at the same moment it has the one that came last', async () => {
  const told = [], world = skinWindows({ tells(give, window, what) { if (what === 'settings') told.push(window.n); give(); } });
  const one = await world.start(), a = await made(one, 1), b = await made(one, 2), two = await world.start();
  told.length = 0;
  await Promise.all([one.skins.wear('bit', a), two.skins.wear('bit', b)]);
  // (The window that one came from has heard of the other one after its own choice, and shows that until the next one.)
  assert.deepEqual([told, world.chosen('bit'), one.chosen('bit'), two.chosen('bit')], [[1, 0], b, b, a]);
  await one.skins.wear('bit', a);
  assert.deepEqual([one.chosen('bit'), two.chosen('bit'), world.chosen('bit')], [a, a, a]);
});

// ---------- renaming ----------
test('rename: a kept one, one that was never used, and nothing for a name without letters', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, id = await made(window, 1), { id: fresh } = await skins.open('bit');
  await step(window, fresh, 2);
  assert.deepEqual([await skins.rename('bit', id, '  Dawn '), readKept(world.files.made.get(id)).skin.name, inSkin(world.files.made.get(id))], [{ id }, 'Dawn', 1]);
  assert.equal((await skins.rename('bit', fresh, 'Moss')).id, fresh);
  assert.deepEqual([skins.list('bit').drafts[0].name, readDraft([...world.files.drafts.values()][0]).name], ['Moss', 'Moss']);
  const { length } = world.changes;
  for (const text of ['', '   ', null, undefined]) assert.deepEqual(await skins.rename('bit', id, text), { id });
  assert.equal(world.changes.length, length);
  window.hook = failing('made.save');
  assert.deepEqual([codeOf(await quietly(() => skins.rename('bit', id, 'Dusk'))), readKept(world.files.made.get(id)).skin.name], ['write-failed', 'Dawn']);
});

test('rename: the name that was typed last counts, also over that of its unfinished changes', async () => {
  for (const isClosed of [false, true]) {
    const world = skinWindows();
    let window = await world.start();
    const id = await made(window, 1);
    await window.skins.open('bit', { skin: id });
    await step(window, id, 2, 'Rose');
    if (isClosed) { window.close(); window = await world.start(); }
    const { skins } = window;
    assert.deepEqual(await skins.rename('bit', id, 'Evening'), { id });
    assert.deepEqual([readKept(world.files.made.get(id)).skin.name, inSkin(world.files.made.get(id)), colorsIn(world.files.drafts)], ['Evening', 1, [2]]);
    const { editor } = await skins.open('bit', { skin: id });
    assert.deepEqual([editor.name, editor.skin], ['Evening', colored(2, id, 'Evening')]);
    await skins.use('bit', id, { skin: editor.skin, name: editor.name });
    assert.deepEqual([readKept(world.files.made.get(id)).skin.name, inSkin(world.files.made.get(id))], ['Evening', 2]);
  }
});

test('rename: a use that is under way was before it, and when one of the two names can\'t be saved it says so', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, id = await made(window, 1), nameOf = () => readKept(world.files.made.get(id)).skin.name;
  await skins.open('bit', { skin: id });
  await step(window, id, 2, 'Rose');
  const used = skins.use('bit', id, { skin: colored(2, id), name: 'Rose' }), renamed = skins.rename('bit', id, 'Evening');
  assert.deepEqual([(await used).became, await renamed, nameOf(), inSkin(world.files.made.get(id))], ['kept', { id }, 'Evening', 2]);
  await step(window, id, 3, 'Dusk');
  // The skin can't be saved: nothing has another name.
  window.hook = failing('made.save');
  assert.equal(codeOf(await quietly(() => skins.rename('bit', id, 'Dawn'))), 'write-failed');
  assert.deepEqual([nameOf(), world.draftOf(id).name], ['Evening', 'Dusk']);
  // Only the unfinished changes can't: the skin has it, and they get it later.
  window.hook = failing('drafts.save');
  assert.deepEqual(await quietly(() => skins.rename('bit', id, 'Dawn')), { id, refused: { code: 'write-failed', text: STRINGS['made.draft.no.write-failed'] } });
  assert.deepEqual([nameOf(), world.draftOf(id).name, (await skins.open('bit', { skin: id })).editor.name], ['Dawn', 'Dusk', 'Dawn']);
  window.hook = null;
  await pass(5000);
  assert.deepEqual([(await skins.open('bit', { skin: id })).editor.name, colorsIn(world.files.drafts), skins.unsent()], ['Dawn', [3], []]);
});

test('rename in another window: whoever colors it there goes on in the same draft', async () => {
  const world = skinWindows(), one = await world.start(), id = await made(one, 1), two = await world.start();
  await one.skins.open('bit', { skin: id });
  await step(one, id, 2, 'Rose');
  assert.deepEqual(await two.skins.rename('bit', id, 'Evening'), { id });
  assert.deepEqual([(await step(one, id, 3, 'Rose')).became, colorsIn(world.files.drafts), readKept(world.files.made.get(id)).skin.name], ['kept', [3], 'Evening']);
});

// ---------- deleting, discarding, and undo ----------
test('remove takes its unfinished changes along, and Undo brings both back; it is worn again by itself', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, id = await made(window, 1);
  await skins.open('bit', { skin: id });
  await step(window, id, 2);
  const gone = await skins.remove('bit', id);
  assert.deepEqual([gone.id, Number.isInteger(gone.rev), world.files.made.size, world.files.drafts.size, world.chosen('bit')], [id, true, 0, 0, id]);
  assert.deepEqual([skins.list('bit').skins, window.runtime.own.has('bit')], [[], false]);
  assert.deepEqual(await skins.restore('bit', id, gone.rev), { id });
  assert.deepEqual([inSkin(world.files.made.get(id)), inDraft([...world.files.drafts.values()][0]), row(window, id).worn, row(window, id).draft], [1, 2, true, true]);
  assert.equal((await skins.open('bit', { skin: id })).from, 'draft');
  // Refused, it's still there with all of it.
  window.hook = failing('made.remove');
  assert.deepEqual([codeOf(await quietly(() => skins.remove('bit', id))), world.files.made.size, world.files.drafts.size], ['not-deleted', 1, 1]);
  window.hook = null;
  assert.equal(codeOf(await skins.remove('bit', C)), 'gone');
});

test('restore is bound to the number of the deletion: one that was deleted another time since stays', async () => {
  const world = skinWindows(), one = await world.start(), id = await made(one, 1), two = await world.start(), first = await one.skins.remove('bit', id);
  await settle();
  await two.skins.restore('bit', id, first.rev);
  await two.skins.rename('bit', id, 'Dawn');
  const second = await two.skins.remove('bit', id);
  await settle();
  assert.equal(codeOf(await quietly(() => one.skins.restore('bit', id, first.rev))), 'gone');
  assert.equal(world.files.made.size, 0);
  assert.deepEqual(await one.skins.restore('bit', id, second.rev), { id });
  assert.equal(readKept(world.files.made.get(id)).skin.name, 'Dawn');
  // It's back already, and as it was: that is what was asked for. Something else in its place isn't.
  assert.deepEqual(await two.skins.restore('bit', id, second.rev), { id });
});

test('discard: a new one, and only the changes of a kept one; Undo brings them back', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, id = await made(window, 1), { id: fresh } = await skins.open('bit');
  await step(window, fresh, 2);
  await skins.open('bit', { skin: id });
  await step(window, id, 3);
  for (const one of [fresh, id]) assert.deepEqual(await skins.discard('bit', one), { id: one });
  assert.deepEqual([world.files.drafts.size, skins.list('bit').drafts, row(window, id).draft, inSkin(world.files.made.get(id))], [0, [], false, 1]);
  for (const one of [fresh, id]) assert.deepEqual(await skins.undoDiscard('bit', one), { id: one });
  assert.deepEqual([[...world.files.drafts.values()].map(inDraft).sort(), skins.list('bit').drafts.map(one => one.id), row(window, id).draft], [[2, 3], [fresh], true]);
  for (const one of [fresh, C]) assert.equal(codeOf(await skins.undoDiscard('bit', one)), 'gone', 'once');
});

test('a discarded one that comes back beside newer work is a skin of its own', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, id = await made(window, 1);
  await skins.open('bit', { skin: id });
  await step(window, id, 2);
  await skins.discard('bit', id);
  await skins.open('bit', { skin: id });
  assert.deepEqual(await skins.undoDiscard('bit', id), { id }, 'one that is only opened is no work yet');
  await skins.discard('bit', id);
  await skins.open('bit', { skin: id });
  await step(window, id, 3);
  const back = await skins.undoDiscard('bit', id);
  assert.deepEqual([back.became, back.from, back.text], ['as-new', id, STRINGS['made.draft.backAsNew']]);
  assert.deepEqual([[...world.files.drafts.values()].map(inDraft).sort(), skins.list('bit').drafts.map(one => [one.id, which(one.skin)]), row(window, id).draft], [[2, 3], [[back.id, 2]], true]);
});

test('an editor stays with the draft it opened, also when another one about the same skin comes back', async () => {
  const world = skinWindows(), id = await made(await world.start(), 1), one = await world.start(), two = await world.start(), { skins } = one;
  await two.skins.open('bit', { skin: id });
  await step(two, id, 6);
  await skins.open('bit', { skin: id });
  await skins.discard('bit', id);
  await skins.open('bit', { skin: id });
  await step(one, id, 7);
  const mine = world.draftOf(id).id, { rows } = await two.drafts.deleted();
  const back = await two.drafts.restoreDeleted(rows.find(row => row.id === id));
  assert.deepEqual([back.became, back.from, back.text, back.id === id], ['as-new', id, STRINGS['made.draft.backAsNew'], false]);
  await settle();
  // (Asked for in between or not: the list says of both that they are there.)
  for (const n of [8, 9]) {
    const answer = await step(one, id, n);
    assert.deepEqual([answer.id, answer.became, inDraft(world.files.drafts.get(mine))], [id, 'kept', n]);
    assert.deepEqual([row(one, id).draft, skins.list('bit').drafts.map(({ skin }) => which(skin))], [true, [6]]);
  }
  assert.deepEqual([...world.files.drafts.values()].map(inDraft).sort(), [6, 9]);
  assert.equal(which((await skins.open('bit', { skin: id })).editor.skin), 9);
});

test('what was discarded in another window can be brought back, whatever is colored here since', async () => {
  const world = skinWindows(), one = await world.start(), id = await made(one, 1), two = await world.start();
  await one.skins.open('bit', { skin: id });
  await step(one, id, 2);
  await two.skins.open('bit', { skin: id });                   // (the same draft)
  await one.skins.use('bit', id, { skin: colored(2, id), name: 'Sunset' });
  await step(one, id, 5);
  await one.skins.discard('bit', id);
  assert.deepEqual(await step(two, id, 8), { id, became: 'kept', rev: world.changes.at(-1).rev });
  assert.deepEqual([one, two].map(window => row(window, id).draft), [true, true]);
  await two.skins.discard('bit', id);
  assert.deepEqual([await one.skins.undoDiscard('bit', id), [...world.files.drafts.values()].map(inDraft)], [{ id }, [5]]);
  // Also when it's opened again there.
  await two.skins.open('bit', { skin: id });
  await one.skins.discard('bit', id);
  await two.skins.open('bit', { skin: id });
  await step(two, id, 9);
  await two.skins.discard('bit', id);
  assert.deepEqual([(await one.skins.undoDiscard('bit', id)).refused, [...world.files.drafts.values()].map(inDraft)], [undefined, [5]]);
  // The same when it's used at once: the draft has another id then, and the skin hasn't.
  const next = skinWindows(), three = await next.start(), its = await made(three, 1), four = await next.start();
  await four.skins.open('bit', { skin: its });
  await step(four, its, 2);
  await three.skins.open('bit', { skin: its });
  await four.skins.discard('bit', its);
  await four.skins.undoDiscard('bit', its);
  await next.disk.save(its, file(2, its), 1);
  await four.skins.discard('bit', its);
  assert.deepEqual(await three.skins.use('bit', its, { skin: colored(2, its), name: null }), { id: its, became: 'kept', worn: true });
});

test('what was discarded or deleted here, and somebody goes on with it: that is a new skin, and Undo still brings back the other', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, id = await made(window, 1), text = STRINGS['made.skin.usedAsNew'];
  await skins.open('bit', { skin: id });
  await step(window, id, 2);
  await skins.discard('bit', id);
  const after = await step(window, id, 3);
  assert.deepEqual([after.became, after.from, after.text, after.id === id], ['as-new', id, text, false]);
  assert.deepEqual([await skins.undoDiscard('bit', id), which((await skins.open('bit', { skin: id })).editor.skin)], [{ id }, 2]);
  const { rev } = await skins.remove('bit', id), used = await skins.use('bit', id, { skin: colored(4, id), name: 'Sunset' });
  assert.deepEqual([used.became, used.from, used.text, used.worn, used.id === id], ['as-new', id, text, true, false]);
  assert.deepEqual([await skins.restore('bit', id, rev), inSkin(world.files.made.get(id)), inSkin(world.files.made.get(used.id))], [{ id }, 1, 4]);
  assert.deepEqual([...world.files.drafts.values()].map(inDraft).sort(), [2, 3]);
});

// ---------- the deleted ones ----------
test('the list of the deleted ones: a skin with its draft is one row that says what it is; it comes back from there after another start', async () => {
  const world = skinWindows();
  let window = await world.start(), { skins } = window;
  const id = await made(window, 1), { id: fresh } = await skins.open('bit'), used = await made(window, 5, 'Used');
  await skins.open('bit', { skin: id });
  await step(window, id, 2);
  await step(window, fresh, 3, 'Moss');
  await skins.remove('bit', id);
  await skins.discard('bit', fresh);
  window.close();
  window = await world.start(); ({ skins } = window);
  const { rows } = await window.drafts.deleted(), at = rows.find(one => one.id === id), alone = rows.find(one => one.id === fresh);
  assert.equal(rows.length, 2, 'what was used is none');
  assert.deepEqual([at.kind, at.for, at.name, at.design, which(at.source.skin), which(at.draft.source.skin), Number.isInteger(at.rev)], ['companion-skin', 'bit', 'Sunset', null, 1, 2, true]);
  assert.deepEqual([alone.kind, alone.for, alone.name, alone.rev, which(alone.source.skin)], ['companion-skin', 'bit', 'Moss', null, 3]);
  assert.deepEqual([await window.drafts.restoreDeleted(at), await window.drafts.restoreDeleted(alone)], [{ id }, { id: fresh }]);
  assert.deepEqual([inSkin(world.files.made.get(id)), row(window, id).draft, skins.list('bit').drafts.map(one => one.id), (await window.drafts.deleted()).rows], [1, true, [fresh], []]);
  assert.deepEqual([(await skins.open('bit', { skin: id })).editor.skin, row(window, used).worn], [colored(2, id), true]);
});

// One start of an app that keeps its files, counts anew at each start and gives what was deleted before the number 0.
async function startApp(app) {
  app.restart();
  const page = await app.open(), window = await skinWindows({ disk: page.host }).start();
  return { window, close() { window.close(); page.drafts.stop(); } };
}

test('unfinished changes that were discarded just before their skin was deleted have a row of their own, and only those that went with it come back with it', async () => {
  for (const isWithOne of [false, true]) {
    const app = keptApp(), { window, close } = await startApp(app), { skins, drafts } = window, id = await made(window, 1);
    await skins.open('bit', { skin: id });
    await step(window, id, 2);
    await skins.discard('bit', id);
    app.now += 5000;
    if (isWithOne) { await skins.open('bit', { skin: id }); await step(window, id, 3); }
    await skins.remove('bit', id);
    const { rows } = await drafts.deleted(), color = one => one && which(one.source.skin);
    assert.deepEqual(rows.map(({ rev, source, draft }) => [rev !== null, which(source.skin), color(draft)]), [[true, 1, isWithOne ? 3 : null], [false, 2, 2]], `${isWithOne}`);
    assert.deepEqual(await drafts.restoreDeleted(rows[0]), { id });
    assert.deepEqual([inSkin(app.made.files.get(id)), colorsIn(app.drafts.files), (await drafts.deleted()).rows.length], [1, isWithOne ? [3] : [], 1]);
    close();
  }
});

test('one skin deleted twice: after another start each row brings back the one it shows', async () => {
  for (const pick of [0, 1]) {
    const app = keptApp();
    let { window, close } = await startApp(app);
    for (const [n, name] of [[1, 'First'], [2, 'Second']]) {
      await window.host.save(A, file(n, A, name), 0);
      await settle();
      await window.skins.remove('bit', A);
      app.now += 1000;
      close();
      ({ window, close } = await startApp(app));
    }
    const { rows } = await window.drafts.deleted();
    assert.deepEqual(rows.map(({ rev, name }) => [rev, name]), [[0, 'Second'], [0, 'First']]);
    assert.deepEqual([await window.drafts.restoreDeleted(rows[pick]), app.made.files.get(A)], [{ id: A }, file(2 - pick, A, rows[pick].name)]);
    close();
  }
});

test('a deleted skin that this version can\'t read is brought back: the answer says that it\'s back and can\'t be shown', async () => {
  const world = skinWindows(), window = await world.start(), { skins, drafts } = window, text = JSON.stringify({ format: 'companion-skin', version: 1, for: C, skin: { id: A, name: 'Moss' } });   // (only ours can have some, today)
  const notShown = { refused: { code: 'not-shown', text: STRINGS['made.bin.no.not-shown'] } };
  await world.disk.save(A, text, 0);
  await world.disk.remove(A, 1);
  const { rows: [gone] } = await drafts.deleted();
  assert.deepEqual([gone.kind, gone.name, gone.for], ['companion-skin', 'Moss', null]);
  assert.deepEqual([await drafts.restoreDeleted(gone), world.files.made.get(A), (await drafts.deleted()).rows], [notShown, text, []]);
  assert.deepEqual(await quietly(() => drafts.restoreDeleted(gone)), notShown, 'asked again, too');
  // One that was changed to that while this version still shows how it was.
  await world.disk.save(B, file(1, B), 0);
  await world.disk.save(B, text.replace(A, B), revOf(world, B));
  assert.equal(row(window, B).locked, true);
  const { rev } = await skins.remove('bit', B);
  assert.deepEqual([await skins.restore('bit', B, rev), world.files.made.get(B)], [notShown, text.replace(A, B)]);
});

test('two unfinished ones of the same skin that were discarded are two rows, and each comes back as it was', async () => {
  const world = skinWindows(), one = await world.start(), id = await made(one, 1), two = await world.start();
  for (const window of [one, two]) await window.skins.open('bit', { skin: id });
  for (const [window, n] of [[one, 2], [two, 3]]) await step(window, id, n);
  for (const window of [one, two]) await window.skins.discard('bit', id);
  one.close(); two.close();
  const next = await world.start(), rows = (await next.drafts.deleted()).rows.filter(row => row.id === id);
  assert.deepEqual(rows.map(({ rev, source, draft }) => [rev, which(source.skin), which(draft.source.skin)]).sort(), [[null, 2, 2], [null, 3, 3]]);
  assert.deepEqual(await next.drafts.restoreDeleted(rows.find(({ source }) => which(source.skin) === 2)), { id });
  assert.deepEqual([...world.files.drafts.values()].map(inDraft), [2]);
});

test('what was used is none of the deleted ones, however often the skin is changed after that, and takes no room among them', async () => {
  const world = skinWindows();
  let window = await world.start();
  const id = await made(window, 1), use = async n => { await window.skins.use('bit', id, { skin: colored(n, id), name: 'Sunset' }); await settle(); };
  await step(window, id, 2);
  await use(2);
  await window.skins.open('bit', { skin: id });
  await step(window, id, 3);
  await use(3);
  assert.deepEqual([(await world.disk.drafts.deleted()).all, (await window.drafts.deleted()).rows], [[], []]);
  for (const n of [4, 5]) {
    window.close();
    window = await world.start();
    await window.skins.open('bit', { skin: id });
    await use(n);
  }
  assert.deepEqual([(await window.drafts.deleted()).rows, world.files.drafts.size, inSkin(world.files.made.get(id))], [[], 0, 5]);
  // Something begun from the last one, thrown away or not, says no more about it. That one is there to bring back.
  await step(window, id, 6);
  await window.skins.discard('bit', id);
  assert.deepEqual((await window.drafts.deleted()).rows.map(({ source }) => which(source.skin)), [6]);
});

// ---------- a file in the place of one ----------
test('replace: the new one is worn, that is saved, and then the old one is deleted', async () => {
  const world = skinWindows(), window = await world.start(), { skins, runtime } = window, old = await made(window, 1, 'Old');
  runtime.setCompanion('bit', { parachute: { color: old } });
  const { id } = await window.made.takeIn(file(2, old, 'New'), { how: 'both' });
  window.asked.length = 0;
  const answer = await skins.replace('bit', old, id);
  assert.deepEqual([answer.id, Number.isInteger(answer.rev), answer.refused], [id, true, undefined]);
  assert.deepEqual([window.asked.map(([what]) => what), world.chosen('bit'), world.settings.get('bit').parachute.color, [...world.files.made.keys()]], [['settings.save', 'made.remove'], id, id, [id]]);
  // Undo: the old file is there again, and worn again.
  assert.deepEqual(await skins.restore('bit', old, answer.rev), { id: old });
  assert.deepEqual([world.files.made.size, world.chosen('bit'), world.settings.get('bit').parachute.color], [2, old, old]);
});

test('replace: Undo leaves what somebody has chosen since', async () => {
  for (const [choose, wanted] of [[async () => {}, 'old'], [async ({ skins }, { other }) => skins.wear('bit', other), 'other'], [async ({ skins }, { other, by }) => { await skins.wear('bit', other); await skins.wear('bit', by); }, 'by']]) {
    const world = skinWindows(), window = await world.start(), ids = { other: await made(window, 3, 'Other'), old: await made(window, 1, 'Old') };
    ids.by = (await window.made.takeIn(file(2, ids.old, 'New'), { how: 'both' })).id;
    const { rev } = await window.skins.replace('bit', ids.old, ids.by);
    await choose(window, ids);
    assert.deepEqual(await window.skins.restore('bit', ids.old, rev), { id: ids.old });
    assert.deepEqual([world.files.made.size, world.chosen('bit')], [3, ids[wanted]], wanted);
  }
});

test('replace and its Undo are no choice: what somebody chooses or uses at the same time counts', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, other = await made(window, 3, 'Other'), old = await made(window, 1, 'Old');
  const by = (await window.made.takeIn(file(2, old, 'New'), { how: 'both' })).id;
  const { id: fresh } = await skins.open('bit');
  // A use that began before it, and is ready only after it.
  let go;
  window.hook = async (ask, what) => { if (what === 'made.save') await new Promise(resolve => { go = resolve; }); return ask(); };
  const used = skins.use('bit', fresh, { skin: colored(4, fresh), name: 'Late' });
  await settle();
  const { rev } = await skins.replace('bit', old, by);
  assert.equal(world.chosen('bit'), by);
  window.hook = null;
  go();
  assert.deepEqual([(await used).worn, world.chosen('bit')], [true, fresh]);
  // Chosen in the same moment as the Undo, and as the next one that takes its place.
  await skins.wear('bit', by);
  const [, back] = await Promise.all([skins.wear('bit', other), skins.restore('bit', old, rev)]);
  assert.deepEqual([back, world.chosen('bit')], [{ id: old }, other]);
  await skins.wear('bit', old);
  const [, replaced] = await Promise.all([skins.wear('bit', other), skins.replace('bit', old, by)]);
  assert.deepEqual([replaced.id, replaced.refused, world.chosen('bit'), world.files.made.has(old)], [by, undefined, other, false]);
});

test('replace: one that isn\'t worn is only deleted, and nothing is put on', async () => {
  const world = skinWindows(), window = await world.start(), old = await made(window, 1, 'Old'), other = await made(window, 3, 'Other');
  const { id } = await window.made.takeIn(file(2, old, 'New'), { how: 'both' }), { rev } = await window.skins.replace('bit', old, id);
  assert.deepEqual([world.chosen('bit'), world.files.made.has(old)], [other, false]);
  await window.skins.restore('bit', old, rev);
  assert.deepEqual([world.chosen('bit'), world.files.made.has(old)], [other, true]);
});

test('replace: where a step fails everything before it stays, and it says so', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, old = await made(window, 1, 'Old');
  const { id } = await window.made.takeIn(file(2, old, 'New'), { how: 'both' });
  assert.deepEqual([codeOf(await skins.replace('bit', old, C)), codeOf(await skins.replace('bit', C, id)), codeOf(await skins.replace('bit', old, old))], ['gone', 'gone', 'gone']);
  window.hook = failing('settings.save');
  assert.deepEqual(await skins.replace('bit', old, id), { id, refused: { code: 'not-worn', text: words('made.skin.no.not-replaced', { name: 'Old' }) } });
  assert.deepEqual([world.files.made.size, world.chosen('bit'), window.chosen('bit')], [2, old, old]);
  window.hook = failing('made.remove');
  assert.deepEqual(await quietly(() => skins.replace('bit', old, id)), { id, refused: { code: 'not-deleted', text: `${words('made.take.notReplaced', { name: 'Old' })} ${STRINGS['made.no.not-deleted']}` } });
  assert.deepEqual([world.files.made.size, world.chosen('bit')], [2, id]);
});

// A worn one and the file that is to take its place, taken in beside it.
async function pair(window) {
  const old = await made(window, 1, 'Old'), { id: by } = await window.made.takeIn(file(2, old, 'New'), { how: 'both' });
  return { old, by, look: world => [world.chosen('bit'), world.settings.get('bit').parachute.color] };
}

test('replace: a second try after a deletion that was refused still has what the first one took off, and what was put on since', async () => {
  const world = skinWindows(), window = await world.start(), { skins, runtime } = window, { old, by, look } = await pair(window);
  window.hook = failing('made.remove');
  assert.equal(codeOf(await quietly(() => skins.replace('bit', old, by))), 'not-deleted');
  window.hook = null;
  runtime.setCompanion('bit', { parachute: { color: old } });
  const { rev } = await skins.replace('bit', old, by);
  assert.deepEqual([look(world), world.files.made.has(old)], [[by, by], false]);
  assert.deepEqual([await skins.restore('bit', old, rev), look(world)], [{ id: old }, [old, old]]);
});

test('replace: another skin chosen while it is saved stays with the Undo too, and the parachute gets its color back', async () => {
  const world = skinWindows(), window = await world.start(), { skins, runtime } = window, other = await made(window, 3, 'Other'), { old, by, look } = await pair(window);
  runtime.setCompanion('bit', { parachute: { color: old } });
  await settle();
  window.hook = (go, what) => { if (what === 'settings.save') { window.hook = null; runtime.setCompanion('bit', { skin: other }); } return go(); };
  const { rev } = await skins.replace('bit', old, by);
  assert.deepEqual(look(world), [other, by]);
  await skins.restore('bit', old, rev);
  assert.deepEqual(look(world), [other, old]);
});

test('replace: the new one is deleted by somebody else while the choice is saved: the old one stays, and it says so', async () => {
  const world = skinWindows(), window = await world.start(), { old, by } = await pair(window);
  window.asked.length = 0;
  window.hook = async (go, what) => { if (what === 'settings.save') { window.hook = null; await world.disk.remove(by, revOf(world, by)); } return go(); };
  assert.deepEqual(await window.skins.replace('bit', old, by), { refused: { code: 'gone', text: STRINGS['made.no.gone'] } });
  assert.deepEqual([[...world.files.made.keys()], window.asked.map(([what]) => what)], [[old], ['settings.save']]);
});

test('replace: the old one is deleted by somebody else meanwhile: that is done, and Undo brings it back as after any', async () => {
  const world = skinWindows(), window = await world.start(), { old, by } = await pair(window);
  window.hook = async (go, what) => { if (what === 'settings.save') { window.hook = null; await world.disk.remove(old, revOf(world, old)); } return go(); };
  const answer = await window.skins.replace('bit', old, by);
  assert.deepEqual([answer, [...world.files.made.keys()], world.chosen('bit')], [{ id: by, rev: revOf(world, old) }, [by], by]);
  assert.deepEqual([await window.skins.restore('bit', old, answer.rev), world.chosen('bit')], [{ id: old }, old]);
});

test('replace: the old one is back some other way, and what is deleted after that has nothing to do with it', async () => {
  for (const isBack of ['from the list', 'after a refusal']) {
    const world = skinWindows(), window = await world.start(), { skins, drafts } = window, { old, by } = await pair(window);
    if (isBack === 'from the list') {
      await skins.replace('bit', old, by);
      await drafts.restoreDeleted((await drafts.deleted()).rows.find(({ id }) => id === old));
    } else {
      window.hook = failing('made.remove');
      await quietly(() => skins.replace('bit', old, by));
      window.hook = null;
    }
    await skins.remove('bit', old);
    assert.deepEqual([await skins.restore('bit', old), world.chosen('bit')], [{ id: old }, by], isBack);
  }
});

test('replace: Undo brings the old one back, and the choice can\'t be saved: the next Undo puts it on', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, { old, by } = await pair(window), { rev } = await skins.replace('bit', old, by);
  window.hook = failing('settings.save');
  assert.deepEqual(await skins.restore('bit', old, rev), { id: old, refused: { code: 'not-worn', text: STRINGS['made.skin.no.not-worn'] } });
  assert.deepEqual([world.files.made.has(old), window.chosen('bit')], [true, by]);
  window.hook = null;
  assert.deepEqual([await skins.restore('bit', old, rev), world.chosen('bit')], [{ id: old }, old]);
  // Once: what is chosen after that stays.
  await skins.wear('bit', by);
  assert.deepEqual([await skins.restore('bit', old, rev), world.chosen('bit')], [{ id: old }, by]);
});

test('replace: a color picked for the parachute while the choice is refused stays', async () => {
  const world = skinWindows(), window = await world.start(), { skins, runtime } = window, { old, by, look } = await pair(window);
  runtime.setCompanion('bit', { parachute: { color: old } });
  await settle();
  let refuses = 2;
  window.hook = (go, what) => {
    if (what !== 'settings.save' || !refuses) return go();
    if (refuses-- === 2) runtime.setCompanion('bit', { parachute: { color: 'gold' } });
    throw refusal('write-failed');
  };
  assert.equal(codeOf(await skins.replace('bit', old, by)), 'not-worn');
  await settle();
  assert.deepEqual([look(world), world.files.made.has(old)], [[old, 'gold'], true]);
});

// One window, two clicks at the same moment. What is worn in the end is always one that is there.
for (const isWorn of [false, true]) for (const at of ['drafts.save', 'made.save', 'settings.save', 'drafts.remove']) test(`replace: "Use it" of the old one ${isWorn ? '' : '(which isn\'t worn yet) '}still asks for ${at}: the new one is worn, and Undo puts the old one on as it was used`, async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, { old, by } = await pair(window);
  if (!isWorn) await skins.wear('bit', null);
  await skins.open('bit', { skin: old });
  const [used, replaced] = await crossing(window, () => skins.use('bit', old, { skin: colored(9, old, 'Old'), name: 'Old' }), at, () => skins.replace('bit', old, by));
  assert.deepEqual([used.id, codeOf(used), replaced.id, codeOf(replaced)], [old, null, by, null]);
  assert.deepEqual([world.chosen('bit'), [...world.files.made.keys()], skins.list('bit').missing], [by, [by], null]);
  assert.deepEqual([(await skins.restore('bit', old, replaced.rev)).id, world.chosen('bit'), inSkin(world.files.made.get(old))], [old, old, 9]);
});
for (const what of ['worn', 'used']) for (const at of ['settings.save', 'made.remove']) test(`replace: it still asks for ${at} when the old one is ${what}: what is worn is there`, async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, { old, by } = await pair(window);
  await skins.open('bit', { skin: old });
  const [replaced, chosen] = await crossing(window, () => skins.replace('bit', old, by), at, () => (what === 'worn' ? skins.wear('bit', old) : skins.use('bit', old, { skin: colored(9, old, 'Old'), name: 'Old' })));
  assert.deepEqual([replaced.id, codeOf(replaced), codeOf(chosen)], [by, null, null]);
  // (Used after the old one was gone it's a skin of its own.)
  assert.deepEqual([world.chosen('bit'), world.files.made.has(old), world.files.made.has(world.chosen('bit')), skins.list('bit').missing], [chosen.id === old ? by : chosen.id, false, true, null], JSON.stringify(chosen));
});

test('replace: the old one is put on while it goes, and that can\'t be saved for the new one: it says so, and Undo has the old one on', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, { old, by } = await pair(window);
  let go = null, saves = 0;
  window.hook = (ask, what) => {
    if (what === 'made.remove') return new Promise(resolve => { go = () => resolve(ask()); });
    if (what === 'settings.save' && ++saves > 2) throw refusal('write-failed');   // (the new one is put on, then the old one again)
    return ask();
  };
  const replacing = skins.replace('bit', old, by);
  await settle();
  const wearing = skins.wear('bit', old);
  await settle();
  go();
  const { rev, ...answer } = await replacing;
  assert.deepEqual([answer, codeOf(await wearing)], [{ id: by, refused: { code: 'not-worn', text: STRINGS['made.skin.no.not-worn'] } }, null]);
  assert.deepEqual([[...world.files.made.keys()], world.chosen('bit')], [[by], old]);
  window.hook = null;
  assert.deepEqual([await skins.restore('bit', old, rev), world.chosen('bit'), skins.list('bit').missing], [{ id: old }, old, null]);
});

test('replace: one that doesn\'t fit takes nothing\'s place', async () => {
  const coloring = openColoring(design('ghost'), { id: B, name: 'Stranger' });
  coloring.paint('front', [[5, 3], [6, 3]], '#ff0000');
  const world = skinWindows(), window = await world.start(), old = await made(window, 1, 'Old');
  await window.host.save(B, writeSkin({ for: 'bit', skin: coloring.result() }), 0);
  assert.equal(codeOf(await window.skins.replace('bit', old, B)), 'another');
  assert.deepEqual([world.files.made.size, world.chosen('bit')], [2, old]);
});

// ---------- no room ----------
test('no more: at 100 it says so before anybody colors one, for each of ours, in the words “Use it” has for it', async () => {
  const world = skinWindows(), idOf = n => `my-a${String(n).padStart(11, '0')}`, most = MOST_OF['companion-skin'];
  for (let n = 2; n <= most; n++) await world.disk.save(idOf(n), file(n, idOf(n)), 0);
  const window = await world.start(), { skins } = window, now = () => ['bit', 'ghost'].map(skins.noMore);
  assert.deepEqual([...now(), skins.noMore(A), skins.noMore('nobody')], [null, null, null, null], 'one place is left, and one that can have none has no such reason');
  // While the last one is on its way it's taken, too.
  const { id } = await skins.open('bit'), { id: next } = await skins.open('ghost');
  let goes;
  window.hook = async (go, what) => { if (what === 'made.save') await new Promise(done => { goes = done; }); return go(); };
  const using = skins.use('bit', id, { skin: colored(1, id), name: 'Sunset' });
  await settle();
  const full = { code: 'too-many', text: STRINGS['made.take.no.too-many-skins'] };
  assert.deepEqual(now(), [full, full]);
  goes(); window.hook = null;
  assert.equal((await using).became, 'kept');
  assert.deepEqual(now(), [full, full]);
  const { refused } = await quietly(() => skins.use('ghost', next, { skin: colored(500, next), name: 'Sunset' }));
  assert.deepEqual({ code: refused.code, text: refused.text }, full);
  await skins.remove('bit', idOf(2));
  assert.deepEqual(now(), [null, null]);
});

test('no room: 100 skins, one that is too big, and a host that is full: it says what is full, and the draft stays', async () => {
  const world = skinWindows();
  for (let n = 1; n <= MOST_OF['companion-skin']; n++) await world.disk.save(`my-a${String(n).padStart(11, '0')}`, file(n, `my-a${String(n).padStart(11, '0')}`), 0);
  const window = await world.start(), { skins } = window, { id } = await skins.open('bit');
  const no = async (code, text, skin = colored(500, id)) => {
    const answer = await quietly(() => skins.use('bit', id, { skin, name: 'Sunset' }));
    assert.deepEqual([answer.became, answer.refused.code, answer.refused.text], ['refused', code, STRINGS[text]]);
    assert.deepEqual([world.files.made.has(id), world.chosen('bit')], [false, 'original']);
  };
  await no('too-many', 'made.take.no.too-many-skins');
  assert.equal(inDraft(world.files.drafts.get(world.draftOf(id).id)), 500);
  await skins.remove('bit', 'my-a00000000001');
  window.hook = (go, what) => { if (what === 'made.save') throw refusal('too-much'); return go(); };
  await no('too-much', 'made.take.no.no-room');
  window.hook = null;
  // Longer than a file may be: the one before it stays.
  const wide = 'B'.repeat(48), big = colored(501, id);
  big.inks = { a: '#ff0000' };
  for (const key of ['front', 'side', ...Array.from({ length: 80 }, (_, n) => `front.look${n}`)]) big.drawings[key] = { on: Array(40).fill(wide), ink: Array(40).fill('a'.repeat(48)) };
  assert.ok(writeSkin({ for: 'bit', skin: big }).length > LIMITS.file);
  await no('too-big', 'made.draft.no.too-big', big);
  assert.equal(inDraft(world.files.drafts.get(world.draftOf(id).id)), 500);
});

// ---------- whoever listens ----------
test('whoever listens hears whose skins, drafts or choice changed, and what became of a draft; an error there costs nothing', async () => {
  const world = skinWindows(), window = await world.start(), { skins } = window, heard = [];
  const end = skins.on((id, answer) => heard.push([id, answer?.became ?? null]));
  skins.on(() => { throw new Error('a list that breaks'); });
  await quietly(async () => {
    const { id } = await skins.open('bit');
    await step(window, id, 1);
    assert.ok(heard.some(([of, became]) => of === 'bit' && became === 'kept'));
    heard.length = 0;
    await window.host.save(B, file(2, B), 0);
    assert.deepEqual(heard[0], ['bit', null]);
    heard.length = 0;
    window.runtime.setCompanion('ghost', { size: 1 });
    assert.deepEqual(heard, [['ghost', null]]);
    end();
    heard.length = 0;
    await skins.wear('bit', B);
    assert.deepEqual(heard, []);
  });
});

for (const host of ['app', 'preview']) test(host + ' the menu keeps its visit when the same skin is opened again', async t => {
  const { skinsPage } = await import('./lib/skins-page.mjs');
  const disk = onHost(host), window = await disk.open(), { skins } = window;
  t.after(() => window.close());
  const page = skinsPage(t, window);
  await page.click('skins:make');
  const { id } = page.editor.given;
  page.editor.color(colored(1, id), 'Sunset');
  await pass(800);
  const current = await skins.open('bit', { skin: id });
  await step(window, id, 2);
  page.editor.color(colored(3, id), 'Sunset');
  await pass(800);
  assert.deepEqual(colorsIn(disk.drafts()), [2, 3]);
  await page.editor.use();
  await settle();
  assert.deepEqual(colorsIn(disk.drafts()), [2]);
  assert.equal(which(skins.asItIs('bit', current.visit).unfinished.source.skin), 2);
  assert.equal(inSkin([...disk.made().values()][0]), 3);
});
