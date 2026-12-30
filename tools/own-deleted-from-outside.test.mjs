// Skins and animations somebody deleted, or whose unfinished changes they discarded, on both hosts: each is in the list once, with what a page
// needs to say what it is, and comes back as it was, once: right away, after another start, or in another window.
//   node --test tools/own-deleted-from-outside.test.mjs
//   DELETED_RUNS=40 DELETED_FROM=0 node --test tools/own-deleted-from-outside.test.mjs      so many by chance, from that number on (or behind the file's name: node … 40 0)
import { BIT, JELLY, accepted, drawn, fileOf, idFor, inDraft, inEditor, later, refused } from './lib/animation-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import { CLAWD, colored, insideOf, madeFile, numberOfSkin, onBoth, settle, skinFile } from './lib/own-hosts-outside.mjs';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readDraft } from '../engine/made-file.js';
import { cleanAnimation, cleanOwnSkin } from '../engine/own-file.js';
import { openColoring } from '../maker/coloring.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const FILE = import.meta.url, both = (name, run, how) => onBoth(FILE, name, run, how);
const KINDS = ['skins', 'animations'], PEBBLE = idFor(7001), kindIn = what => (what === 'skins' ? 'companion-skin' : 'companion-animation');
const fileFor = (what, n, id, { name = 'Sunset', companion = BIT, as = 'sleep' } = {}) => (what === 'skins' ? skinFile(n, id, name, companion) : fileOf(n, { id, name, companion, as }));
const opens = (window, what, companion, id) => window[what].open(companion, { [what === 'skins' ? 'skin' : 'animation']: id });
const change = (what, opened, n, companion) => (what === 'skins' ? colored(n, opened.id, { companion }) : later(inEditor(opened), n));
const chooses = (window, what, companion, id, as = 'sleep') => (what === 'skins' ? window.skins.wear(companion, id) : ['idle', 'dance'].includes(as) ? window.animations.turn(companion, id, true) : window.animations.pick(companion, as, id));

// Everything somebody has: the files, what is unfinished of each (whatever it lies under), what is chosen, and what the lists say.
const unfinished = w => [...w.drafts().values()].map(text => { const { name, source } = readDraft(text); return `${source.id} ${name} ${source.plan === 'skin' ? numberOfSkin(source.skin, source.for) : inDraft(text)?.number}`; }).sort();
function all(w, window) {
  return { files: Object.fromEntries([...w.made()].sort()), unfinished: unfinished(w), chosen: [BIT, CLAWD, JELLY].map(id => { const { skin, plays, does } = w.chosen(id); return { skin, plays, does }; }),
    lists: [BIT, CLAWD, JELLY].map(id => [window.skins.list(id), window.animations.list(id)]) };
}
const rowsFor = async (finish, window, id) => (await finish(window.drafts.deleted())).rows.filter(row => row.id === id);
// What a page needs of a row to say what it is: whose, what kind, called what, and enough to paint it.
function tells(row, { what, companion, name }) {
  assert.deepEqual([row.kind, row.for, row.name], [kindIn(what), companion, name]);
  assert.ok(Number.isFinite(row.at) && row.at > 0, 'when that was');
  const { source } = row;
  assert.ok(source, 'what it looks like');
  if (what === 'animations') { const { plan, by, id, ...parts } = source; assert.ok(cleanAnimation(parts)?.play.pictures.length); assert.equal(source.play.as, 'sleep'); } else assert.ok(cleanOwnSkin(source.skin));
}

// ---------- one of each ----------
const STATES = {
  'one that is kept and chosen': async ({ finish, window, what, companion, id }) => {
    accepted(await finish(chooses(window, what, companion, id)), id);
    return () => window[what].remove(companion, id);
  },
  'one that is kept and not chosen': async ({ window, what, companion, id }) => () => window[what].remove(companion, id),
  'one with unfinished changes': async ({ finish, window, what, companion, id }) => {
    accepted(await finish(chooses(window, what, companion, id)), id);
    const opened = accepted(await finish(opens(window, what, companion, id)), id);
    accepted(await finish(window[what].keep(companion, id, change(what, opened, 77, companion), 'Sunset')), id);
    return () => window[what].remove(companion, id);
  },
  'the unfinished changes to one that is kept': async ({ finish, window, what, companion, id }) => {
    const opened = accepted(await finish(opens(window, what, companion, id)), id);
    accepted(await finish(window[what].keep(companion, id, change(what, opened, 77, companion), 'Sunset')), id);
    return () => window[what].discard(companion, id);
  },
  'one that was only begun': async ({ finish, window, what, companion, its }) => {
    const { id } = accepted(await finish(window[what].open(companion, { as: 'sleep' })));
    accepted(await finish(window[what].keep(companion, id, what === 'skins' ? colored(66, id, { companion }) : drawn(66, { companion, as: 'sleep', id }), 'Sunset')), id);
    its.id = id;
    return () => window[what].discard(companion, id);
  },
};
const PLACES = { 'right away': async (w, window) => window, 'after another start': async w => w.restart(), 'in another window': async w => w.open() };
for (const [state, prepare] of Object.entries(STATES)) for (const [place, goTo] of Object.entries(PLACES)) both(`Deleted, ${state} is in the list once and comes back ${place} as it was, once.`, async ({ finish, w }) => {
  if (w.app && place === 'in another window') return;          // (The app has one settings window.)
  let window = await finish(w.open()), n = 0;
  for (const what of KINDS) for (const companion of [BIT, CLAWD]) {
    const its = { id: idFor(++n) };
    if (state !== 'one that was only begun') accepted(await finish(window.made.takeIn(fileFor(what, 5, its.id, { companion }))), its.id);
    const deletes = await prepare({ finish, window, what, companion, id: its.id, its }), before = all(w, window), { id } = its;
    accepted(await finish(deletes()), id);
    await settle();
    assert.notDeepEqual(all(w, window), before);
    const next = await finish(goTo(w, window));
    if (next !== window) { window.close(); window = next; }
    const rows = await rowsFor(finish, window, id);
    assert.equal(rows.length, 1, `it is there once: ${JSON.stringify(rows.map(({ kind, name, rev }) => [kind, name, rev]))}`);
    tells(rows[0], { what, companion, name: 'Sunset' });
    assert.equal((await finish(window.drafts.restoreDeleted(rows[0]))).refused, undefined);
    await settle();
    assert.deepEqual(all(w, window), before);
    assert.deepEqual(await rowsFor(finish, window, id), [], 'it isn’t in the list any more');
    // Clicked once more, the same row changes nothing, whether the answer is that it's here or that it can't be done.
    await finish(window.drafts.restoreDeleted(rows[0]));
    await settle();
    assert.deepEqual(all(w, window), before, 'nothing comes twice');
  }
});

// ---------- twice ----------
both('Deleted, brought back, changed and deleted again, it is in the list once, and it’s the last one that comes back.', async ({ finish, w }) => {
  let window = await finish(w.open());
  for (const what of KINDS) {
    const id = what === 'skins' ? idFor(1) : idFor(2);
    accepted(await finish(window.made.takeIn(fileFor(what, 5, id))), id);
    accepted(await finish(window[what].remove(BIT, id)), id);
    const [first] = await rowsFor(finish, window, id);
    accepted(await finish(window.drafts.restoreDeleted(first)), id);
    const opened = accepted(await finish(opens(window, what, BIT, id)), id), out = change(what, opened, 9, BIT);
    accepted(await finish(window[what].use(BIT, id, what === 'skins' ? { skin: out, name: 'Later' } : { ...out, name: 'Later' })), id);
    const text = w.made().get(id);
    accepted(await finish(window[what].remove(BIT, id)), id);
    window = await finish(w.restart());
    const rows = await rowsFor(finish, window, id);
    assert.deepEqual(rows.map(row => row.name), ['Later']);
    assert.equal((await finish(window.drafts.restoreDeleted(rows[0]))).refused, undefined);
    assert.equal(w.made().get(id), text);
  }
});

both('One that couldn’t be deleted is still there and in no list; one that couldn’t come back stays in the list, and comes back the next time.', async ({ finish, w }) => {
  const window = await finish(w.open());
  for (const what of KINDS) {
    const id = what === 'skins' ? idFor(1) : idFor(2);
    accepted(await finish(window.made.takeIn(fileFor(what, 5, id))), id);
    accepted(await finish(chooses(window, what, BIT, id)), id);
    const before = all(w, window);
    w.refuse.add('made.remove');
    refused(await finish(window[what].remove(BIT, id)));
    w.refuse.clear();
    assert.deepEqual([all(w, window), await rowsFor(finish, window, id)], [before, []]);
    accepted(await finish(window[what].remove(BIT, id)), id);
    const [row] = await rowsFor(finish, window, id);
    w.refuse.add('made.restore');
    refused(await finish(window.drafts.restoreDeleted(row)));
    w.refuse.clear();
    const rows = await rowsFor(finish, window, id);
    assert.equal(rows.length, 1);
    assert.equal((await finish(window.drafts.restoreDeleted(rows[0]))).refused, undefined);
    await settle();
    assert.deepEqual(all(w, window), before);
  }
});

for (const [state, prepare] of Object.entries(STATES)) both(`Two windows have ${state} in the list of deleted ones, and it’s brought back in both: it is there once, as it was.`, async ({ finish, w }) => {
  if (w.app) return;                                           // (The app has one settings window.)
  const window = await finish(w.open()), other = await finish(w.open());
  let n = 0;
  for (const what of KINDS) {
    const its = { id: idFor(++n) };
    if (state !== 'one that was only begun') accepted(await finish(window.made.takeIn(fileFor(what, 5, its.id))), its.id);
    const deletes = await prepare({ finish, window, what, companion: BIT, id: its.id, its }), before = all(w, window);
    accepted(await finish(deletes()), its.id);
    await settle();
    const [mine] = await rowsFor(finish, window, its.id), [theirs] = await rowsFor(finish, other, its.id);
    assert.ok(mine && theirs, 'both list it');
    assert.equal((await finish(other.drafts.restoreDeleted(theirs))).refused, undefined);
    await settle();
    await finish(window.drafts.restoreDeleted(mine));
    await settle();
    assert.deepEqual(all(w, window), before);
    assert.deepEqual(all(w, other), before);
  }
});

// ---------- whose companion isn't there ----------
both('One of a companion that isn’t here is in the list with its name all the same, and comes back to the letter; that companion has it when it’s here again.', async ({ finish, w }) => {
  let window = await finish(w.open());
  const texts = {};
  for (const what of KINDS) {
    const id = what === 'skins' ? idFor(1) : idFor(2);
    accepted(await finish(window.made.takeIn(fileFor(what, 5, id, { companion: CLAWD }))), id);
    texts[id] = w.made().get(id);
    accepted(await finish(window[what].remove(CLAWD, id)), id);
  }
  window = await finish(w.restart({ here: [BIT, JELLY] }));
  for (const what of KINDS) {
    const id = what === 'skins' ? idFor(1) : idFor(2), rows = await rowsFor(finish, window, id);
    assert.deepEqual(rows.map(row => [row.kind, row.for, row.name]), [[kindIn(what), CLAWD, 'Sunset']]);
    assert.equal((await finish(window.drafts.restoreDeleted(rows[0]))).refused, undefined);
    assert.equal(w.made().get(id), texts[id]);
    assert.deepEqual([window[what].list(BIT)[what], window[what].whose().filter(one => one !== CLAWD)], [[], []]);
  }
  window = await finish(w.restart());
  for (const what of KINDS) assert.deepEqual(window[what].list(CLAWD)[what].map(row => row.name), ['Sunset']);
});

// ---------- as many as there may be ----------
both('A 51st animation that was deleted comes back all the same; then there is no room for another until two are gone.', async ({ finish, w }) => {
  const window = await finish(w.open()), first = idFor(1);
  accepted(await finish(window.made.takeIn(fileOf(1, { id: first, name: 'The first' }))), first);
  const text = w.made().get(first);
  accepted(await finish(window.animations.remove(BIT, first)), first);
  for (let n = 2; n <= 51; n++) accepted(await finish(window.made.takeIn(fileOf(n, { id: idFor(n), companion: n % 2 ? BIT : CLAWD, name: `Nr ${n}` }))), idFor(n));
  assert.equal(window.animations.noMore(BIT)?.code, 'too-many');
  const rows = await rowsFor(finish, window, first);
  assert.equal(rows.length, 1);
  accepted(await finish(window.drafts.restoreDeleted(rows[0])), first);
  assert.deepEqual([w.made().size, w.made().get(first), window.animations.noMore(CLAWD)?.code], [51, text, 'too-many']);
  for (const [id, code] of [[first, 'too-many'], [idFor(3), undefined]]) { accepted(await finish(window.animations.remove(BIT, id)), id); assert.equal(window.animations.noMore(BIT)?.code, code); }
}, { timeout: 60000 });

// ---------- a companion somebody made ----------
both('A companion of their own that is deleted leaves nothing of its skins and animations behind, and has all of them when it’s back, also what was worn and what was unfinished.', async ({ finish, w }) => {
  const its = { skins: [{ id: idFor(1), n: 11, name: 'Party' }, { id: idFor(2), n: 12, name: 'Frosty' }], animations: [{ id: idFor(3), n: 13, name: 'Hop' }, { id: idFor(4), n: 14, name: 'Bow' }] };
  for (const isRestarted of [false, true]) {
    let window = await finish(w.windows[0] ?? w.open());
    if (!w.made().has(PEBBLE)) accepted(await finish(window.made.takeIn(madeFile(PEBBLE, 'Pebble', its))), PEBBLE);
    accepted(await finish(window.skins.wear(PEBBLE, idFor(2))), idFor(2));
    if (![...w.drafts().values()].length) {
      const opened = accepted(await finish(window.skins.open(PEBBLE, { skin: idFor(1) }))), { design, ...editor } = opened.editor, it = openColoring(design, editor);
      it.choose([Object.keys(design.body.palette)[0]], '#0000ff');
      accepted(await finish(window.skins.keep(PEBBLE, idFor(1), it.result(), 'Party')), idFor(1));
    }
    const text = w.made().get(PEBBLE), drafts = [...w.drafts().values()], list = window.skins.list(PEBBLE), chosen = w.chosen(PEBBLE).skin;
    assert.deepEqual([insideOf(text).animations.length, window.skins.whose(), window.animations.whose()], [2, [PEBBLE], []]);
    accepted(await finish(window.drafts.remove(PEBBLE)), PEBBLE);
    await settle();
    assert.deepEqual([w.made().size, window.skins.whose(), window.animations.whose()], [0, [], []]);
    if (isRestarted) window = await finish(w.restart());
    const rows = await rowsFor(finish, window, PEBBLE);
    assert.equal(rows.length, 1);
    assert.equal((await finish(window.drafts.restoreDeleted(rows[0]))).refused, undefined);
    await settle();
    assert.equal(w.made().get(PEBBLE), text);
    assert.deepEqual([w.chosen(PEBBLE).skin, window.skins.whose(), window.animations.whose()], [chosen, [PEBBLE], []]);
    assert.deepEqual(window.skins.list(PEBBLE), list);
    assert.deepEqual([...w.drafts().values()], drafts);
  }
});

both('A deleted skin of a companion somebody made is in the list once, for that companion, and comes back into its drawing as it was.', async ({ finish, w }) => {
  let window = await finish(w.open());
  accepted(await finish(window.made.takeIn(madeFile(PEBBLE, 'Pebble', { skins: [{ id: idFor(1), n: 11, name: 'Party' }, { id: idFor(2), n: 12, name: 'Frosty' }] }))), PEBBLE);
  accepted(await finish(window.made.takeIn(skinFile(5, idFor(1), 'Ours'))), idFor(1));      // (Bit has one with the same id.)
  const files = Object.fromEntries(w.made());
  for (const isRestarted of [false, true]) {
    accepted(await finish(window.skins.remove(PEBBLE, idFor(1))), idFor(1));
    if (isRestarted) window = await finish(w.restart());
    const rows = await rowsFor(finish, window, idFor(1));
    assert.deepEqual(rows.map(row => [row.kind, row.for, row.name]), [['companion-skin', PEBBLE, 'Party']]);
    assert.deepEqual(window.skins.list(BIT).skins.map(row => row.name), ['Ours'], 'Bit’s is untouched');
    assert.equal((await finish(window.drafts.restoreDeleted(rows[0]))).refused, undefined);
    await settle();
    assert.deepEqual(insideOf(w.made().get(PEBBLE)).skins.sort(), insideOf(files[PEBBLE]).skins.sort());
    assert.equal(w.made().get(idFor(1)), files[idFor(1)]);
    assert.deepEqual(await rowsFor(finish, window, idFor(1)), []);
  }
});

// ---------- by chance ----------
const [, , MANY, FIRST] = process.argv, RUNS = Number(process.env.DELETED_RUNS ?? MANY ?? 6), FROM = Number(process.env.DELETED_FROM ?? FIRST ?? 0);
for (let seed = FROM; seed < FROM + RUNS; seed++) both(`Whatever is deleted and discarded in whatever order, all of it comes back as it was, each once (number ${seed}).`, async ({ finish, w }) => {
  const random = randomFrom(seedOf(`deleted ${seed}`)), chance = p => random() < p, shuffled = list => list.map(it => [random(), it]).sort(([a], [b]) => a - b).map(([, it]) => it);
  let window = await finish(w.open());
  const things = [];
  for (let n = 1; n <= 14; n++) {
    const what = chance(0.5) ? 'skins' : 'animations', companion = [BIT, CLAWD, JELLY][Math.floor(random() * 3)], as = ['sleep', 'attack', 'idle', 'dance'][Math.floor(random() * 4)], id = idFor(n), its = { what, companion, as, id, name: `Nr ${n}` };
    accepted(await finish(window.made.takeIn(fileFor(what, n, id, its))), id);
    if (chance(0.4)) accepted(await finish(chooses(window, what, companion, id, as)), id);
    else if (what === 'animations' && ['idle', 'dance'].includes(as) && chance(0.5)) accepted(await finish(window.animations.turn(companion, id, false)), id);
    if (chance(0.4)) { its.isChanged = true; const opened = accepted(await finish(opens(window, what, companion, id)), id); accepted(await finish(window[what].keep(companion, id, change(what, opened, 100 + n, companion), its.name)), id); }
    things.push(its);
  }
  await settle();
  const before = all(w, window), gone = shuffled(things).slice(0, 4 + Math.floor(random() * 10));
  for (const { what, companion, id, isChanged } of gone) {
    accepted(await finish(window[what][isChanged && chance(0.4) ? 'discard' : 'remove'](companion, id)), id);
    if (chance(0.15)) window = await finish(w.restart());
  }
  await settle();
  for (let left = gone.length; left; left--) {
    const rows = (await finish(window.drafts.deleted())).rows;
    assert.deepEqual(rows.length, left, `${left} are still away, and the list has ${rows.map(row => `${row.name}`).join(', ')}`);
    const row = rows[Math.floor(random() * rows.length)];
    assert.equal((await finish(window.drafts.restoreDeleted(row))).refused, undefined, row.name);
    if (chance(0.15)) window = await finish(w.restart());
  }
  await settle();
  assert.deepEqual(all(w, window), before);
}, { timeout: 60000 });
