// What of a person's animations (maker/own-animations.js) is in files, and who reads them: a draft that is damaged, by chance; "Recently
// deleted" over another start of the app; an app from before that finds a draft of a kind it doesn't know; and the website, which has none of it.
//   node --test tools/own-animations-from-outside-files.test.mjs
//   EARLIER=<a commit from before animations had drafts>: also what the app of that commit does with one. Without it that is left out.
//   OWN_ANIMATIONS=<a file>: the module from there
import { BIT, JELLY, accepted, createAnimations, designOf, drawn, fileOf, idFor, inDraft, inEditor, inFile, later, listOf, moduleTest, numberOf, refused, scenario, settle } from './lib/animation-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDraft, writeDraft } from '../engine/made-file.js';
import { cleanAnimation } from '../engine/own-file.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { earlierApp } from './lib/earlier-app.mjs';
import { keptApp } from './lib/kept-app.mjs';

const FILE = import.meta.url, scene = (name, run) => scenario(FILE, name, run), first = idFor(1);
const parts = ({ play, colors, follows, on }) => ({ play, colors, follows, on });

// ---------- a draft's file ----------
const SPOILS = Number(process.env.SPOILS) || 400;
scene('A draft in which one thing is wrong, whatever it is, is never read as another animation: it’s locked or damaged, or what is left of it is a whole one.', async ({ finish, world }) => {
  const here = world(), window = await here.start(), { id } = accepted(await finish(window.animations.open(BIT, { as: 'walk' })));
  accepted(await finish(window.animations.keep(BIT, id, drawn(7, { as: 'walk', id }), 'Stroll')), id);
  const [{ text }] = here.draftsOf(BIT, id), whole = JSON.parse(text), random = randomFrom(seedOf('spoiled drafts')), one = list => list[Math.floor(random() * list.length)];
  const placesIn = (value, path = []) => [path, ...(value && typeof value === 'object' ? Object.keys(value).flatMap(name => placesIn(value[name], [...path, name])) : [])];
  const places = placesIn(whole.source).filter(path => path.length), odd = [null, undefined, '', 'x', '__proto__', -1, 0, 1e9, 0.5, true, [], {}, ['?'], JSON.parse('{"__proto__":{"a":1}}'), 'a'.repeat(3000), Array(300).fill('.')];
  let changed = 0;
  for (let i = 0; i < SPOILS; i++) {
    const file = structuredClone(whole), path = one(places), last = path.at(-1), holder = path.slice(0, -1).reduce((at, name) => at[name], file.source), value = one(odd);
    if (value === undefined) delete holder[last]; else holder[last] = structuredClone(value);
    let read;
    const spoiled = JSON.stringify(file);
    assert.doesNotThrow(() => { read = readDraft(spoiled); }, path.join('.'));
    if (read.problem || read.locked) continue;
    changed++;
    const { plan, by, for: whose, id: its, ...rest } = read.source, clean = cleanAnimation({ for: whose, ...rest });
    assert.deepEqual([plan, by, its, rest.play.id, !!clean?.left], ['animation', 1, its, its, false], `${path.join('.')} = ${JSON.stringify(value)}`);
    assert.deepEqual(parts(clean), parts(rest));
    // (Nothing of it can be lost by keeping it once more: it says all that is in the file.)
    assert.deepEqual(readDraft(writeDraft(read)).source, read.source);
  }
  assert.ok(changed < SPOILS / 2, `most of them are noticed: ${changed} of ${SPOILS} aren’t`);
  assert.equal(readDraft(text).source.play.name.length > 0, true);
});

// ---------- after another start ----------
// The app's own files, with a runtime that has Bit.
function appWithBit() {
  const app = keptApp();
  return { app, async open(finish) {
    const window = await app.open(), { runtime } = window;
    runtime.inspect.all[BIT] = { design: structuredClone(designOf(BIT)) };
    Object.assign(runtime, { getOwn: () => ({ again: {}, gone: [], rests: [] }), isReady: id => !!runtime.inspect.all[id], isSaved: async () => true, ready: async () => {}, getCompanions: () => Object.keys(runtime.inspect.all) });
    const animations = createAnimations(window);
    await finish(animations.ready);
    return { ...window, animations };
  } };
}
const rowsOf = async (finish, window, id) => (await finish(window.drafts.deleted())).rows.filter(row => row.id === id);

scene('“Recently deleted” brings back an animation with what was unfinished of it after another start, with one click.', async ({ finish }) => {
  const { app, open } = appWithBit();
  try {
    const window = await open(finish);
    accepted(await finish(window.made.takeIn(fileOf(1, { id: first, as: 'walk', name: 'Stroll' }))), first);
    const opened = accepted(await finish(window.animations.open(BIT, { animation: first })), first);
    accepted(await finish(window.animations.keep(BIT, first, later(inEditor(opened), 9), 'Stroll')), first);
    const text = app.made.files.get(first), drafts = [...app.drafts.files];
    assert.equal(drafts.length, 1);
    accepted(await finish(window.animations.remove(BIT, first)), first);
    assert.deepEqual([app.made.files.size, app.drafts.files.size], [0, 0]);
    app.restart();
    const next = await open(finish), rows = await rowsOf(finish, next, first);
    assert.equal(rows.length, 1, 'it is there once');
    assert.deepEqual([rows[0].kind, rows[0].for, rows[0].name], ['companion-animation', BIT, 'Stroll']);
    accepted(await finish(next.drafts.restoreDeleted(rows[0])), first);
    assert.equal(app.made.files.get(first), text);
    assert.deepEqual([...app.drafts.files.values()].map(one => inDraft(one).number), [9]);
    assert.deepEqual(listOf(next, BIT).animations.map(({ id, name, draft }) => [id, name, draft]), [[first, 'Stroll', true]]);
    const back = accepted(await finish(next.animations.open(BIT, { animation: first })), first);
    assert.equal(numberOf(inEditor(back)), 9);
    assert.deepEqual(await rowsOf(finish, next, first), []);
  } finally { app.restart(); }
});

scene('“Recently deleted” brings back one that was never used, too, and changes that were discarded.', async ({ finish }) => {
  const { app, open } = appWithBit();
  try {
    const window = await open(finish), { id } = accepted(await finish(window.animations.open(BIT, { as: 'idle' })));
    accepted(await finish(window.animations.keep(BIT, id, drawn(5, { id }), 'Bow')), id);
    accepted(await finish(window.made.takeIn(fileOf(1, { id: first, as: 'walk', name: 'Stroll' }))), first);
    const opened = accepted(await finish(window.animations.open(BIT, { animation: first })), first);
    accepted(await finish(window.animations.keep(BIT, first, later(inEditor(opened), 9), 'Stroll')), first);
    for (const one of [id, first]) accepted(await finish(window.animations.discard(BIT, one)), one);
    assert.deepEqual([app.made.files.size, app.drafts.files.size], [1, 0]);
    app.restart();
    const next = await open(finish);
    for (const [one, name] of [[id, 'Bow'], [first, 'Stroll']]) {
      const rows = await rowsOf(finish, next, one);
      assert.deepEqual(rows.map(row => [row.kind, row.for, row.name]), [['companion-animation', BIT, name]]);
      assert.equal((await finish(next.drafts.restoreDeleted(rows[0]))).refused, undefined);
    }
    assert.deepEqual([...app.drafts.files.values()].map(text => inDraft(text)).map(({ id: its, number }) => [its, number]).sort(), [[id, 5], [first, 9]].sort());
    assert.equal(inFile(app.made.files.get(first)).number, 1);
    const { animations, drafts } = listOf(next, BIT);
    assert.deepEqual([animations.map(row => [row.id, row.draft]), drafts.map(row => row.id)], [[[first, true]], [id]]);
  } finally { app.restart(); }
});

scene('Of an animation that was deleted twice, with other pictures each time, neither is lost: both are listed whenever no file has their id.', async ({ finish }) => {
  const { app, open } = appWithBit();
  try {
    const window = await open(finish), numbers = async its => (await finish(its.host.deleted())).all.map(({ text }) => inFile(text)?.number).filter(Boolean).sort();
    accepted(await finish(window.made.takeIn(fileOf(1, { id: first }))), first);
    const { rev } = accepted(await finish(window.animations.remove(BIT, first)), first);
    // (Another window has it under the same id again. Whoever takes in a file gets a new id for it then.)
    await finish(window.host.save(first, fileOf(2, { id: first }), rev));
    accepted(await finish(window.animations.remove(BIT, first)), first);
    app.restart();
    const next = await open(finish);
    assert.deepEqual(await numbers(next), [1, 2]);
    const rows = await rowsOf(finish, next, first);
    assert.ok(rows.length >= 1);
    accepted(await finish(next.drafts.restoreDeleted(rows[0])), first);
    assert.equal(inFile(app.made.files.get(first)).number, 2, 'the last one first');
    // (The older one couldn't come back beside it, so it isn't offered as long as that is here.)
    assert.deepEqual([await numbers(next), await rowsOf(finish, next, first)], [[], []]);
    accepted(await finish(next.animations.remove(BIT, first)), first);
    assert.deepEqual(await numbers(next), [1, 2]);
  } finally { app.restart(); }
});

// ---------- an app from before ----------
scene('An app from before locks a draft of an animation: nothing it does writes over it, and today’s app goes on with it.', async ({ finish, tick, world, skip }) => {
  const { EARLIER } = process.env, app = EARLIER ? await earlierApp(EARLIER, ['engine/made-file.js']) : null;
  if (!app) return skip('name an earlier version with EARLIER');
  const more = [];
  try {
    const old = await app.load('engine/made-file.js'), here = world(), window = await here.start(), { id } = accepted(await finish(window.animations.open(BIT, { as: 'walk' })));
    accepted(await finish(window.animations.keep(BIT, id, drawn(7, { as: 'walk', id }), 'Stroll')), id);
    accepted(await finish(window.made.takeIn(fileOf(1, { id: first }))), first);
    const opened = accepted(await finish(window.animations.open(BIT, { animation: first })), first);
    accepted(await finish(window.animations.keep(BIT, first, later(inEditor(opened), 9), 'Hop')), first);
    const files = new Map(here.files.drafts), made = new Map(here.files.made);
    assert.equal(files.size, 2);
    for (const text of files.values()) { const { locked, source, problem } = old.readDraft(text); assert.deepEqual([locked, source ?? null, problem ?? null], [true, null, null]); }
    window.close();

    const today = await here.start(), { host, runtime } = today, given = { host, made: today.made };
    for (const [path, run] of [
      ['maker/drafts.js', async ({ createDrafts }) => {
        const drafts = createDrafts(given);
        more.push(() => drafts.stop());
        await finish(drafts.ready);
        for (const draft of files.keys()) {
          assert.ok(drafts.all().every(one => one.id !== draft || one.locked));
          refused(await finish(drafts.open(draft)));
          const { build } = await import('../maker/plans/free.js'), { emptySource, paint } = await import('../maker/source.js'), source = paint(emptySource('floats', 8, 8), 'front', [2, 3, 4].flatMap(r => [2, 3, 4, 5].map(c => [c, r])), '#527b90');
          await finish(drafts.keep(draft, source, 'Pebble'));
          await finish(drafts.use(draft, { name: 'Pebble', source, design: build(source, { name: 'Pebble' }).design }));
        }
        await finish(drafts.flush());
        given.drafts = drafts;
      }],
      ['maker/own-skins.js', async ({ createSkins }) => {
        const skins = createSkins({ ...given, runtime });
        await finish(skins.ready);
        assert.deepEqual([skins.list(BIT).skins, skins.list(BIT).drafts], [[], []]);
        for (const one of [id, first]) { refused(await finish(skins.open(BIT, { skin: one }))); refused(await finish(skins.discard(BIT, one))); }
        await finish(skins.flush());
      }],
    ]) {
      const its = await earlierApp(EARLIER, [path]).catch(() => null);   // (an older one may not have it)
      if (!its) continue;
      more.push(its.close);
      await run(await its.load(path));
      await tick(6000);
    }
    for (const [draft, text] of files) assert.equal(here.files.drafts.get(draft), text, 'not a letter of it is another one');
    for (const [one, text] of made) assert.equal(here.files.made.get(one), text);
    today.close();
    const next = await here.start(), numbers = [];
    for (const one of [id, first]) numbers.push(numberOf(inEditor(accepted(await finish(next.animations.open(BIT, { animation: one })), one))));
    assert.deepEqual(numbers, [7, 9]);
  } finally { for (const end of more.reverse()) await end(); await app.close(); }
});

// ---------- other pages ----------
const ROOT = fileURLToPath(new URL('../', FILE)), IMPORTS = /(?:^\s*import\s*(?:[^;'"]*?\bfrom\s*)?|\bexport\s+[^;'"]*?\bfrom\s*|\bimport\s*\(\s*)['"](\.[^'"]+)['"]/gm;
function filesOf(...starts) {
  const all = new Set(starts.map(path => resolve(ROOT, path)));
  for (const path of all) for (const [, from] of readFileSync(path, 'utf8').matchAll(IMPORTS)) { const its = resolve(dirname(path), from); if (/\.m?js$/.test(its) && existsSync(its)) all.add(its); }
  return [...all].map(path => path.slice(ROOT.length));
}
nodeTest('Neither the website nor the runtime itself brings the module: only a page with a menu for it does.', () => {
  // (Every script of the website's folder that its page or its build starts from.)
  const website = readdirSync(resolve(ROOT, 'web')).filter(name => name.endsWith('.js')).map(name => `web/${name}`);
  assert.ok(website.includes('web/embed.js'));
  const files = filesOf(...website, 'runtime/index.js');
  assert.ok(files.length > 50 && files.includes('engine/rig.js'), `${files.length} files`);
  assert.deepEqual(files.filter(file => /own-animations|own-skins|follow-own/.test(file) && file !== 'runtime/follow-own.js'), []);
  assert.deepEqual(filesOf('web/embed.js').filter(file => /own-animations|own-skins|play-editor/.test(file)), []);
});

scene('A file or a draft for a companion somebody here doesn’t have stays, and is nobody else’s.', async ({ finish, world }) => {
  const here = world(), window = await here.start({ here: [BIT] });
  await finish(window.host.save(first, fileOf(3, { id: first, companion: JELLY, as: 'fly' }), 0));
  await settle();
  const text = here.files.made.get(first);
  assert.deepEqual([listOf(window, BIT).animations, listOf(window, BIT).missing], [[], []]);
  refused(await finish(window.animations.open(BIT, { animation: first })));
  refused(await finish(window.animations.rename(BIT, first, 'Mine')));
  refused(await finish(window.animations.remove(BIT, first)));
  assert.equal(here.files.made.get(first), text);
});
