// A host that brings the code for the colors a person chose only when somebody has some (runtime/paint.js; the website does):
// when it's asked for, that nobody is seen in other colors first, and what happens when it can't be had.
// Run: node --test tools/paint-later.test.mjs
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { design } from './live-runtime.mjs';
import * as real from '../engine/paint.js';
import { SKINS, choicesOf, lookFor } from '../engine/skins.js';

const ROOT = new URL('..', import.meta.url).href;
// Once the code is here it stays. So each test gets engine and runtime of its own: a module that is imported with "?own=1"
// passes that on to all it imports, and has the website's stand-in for engine/paint.js.
registerHooks({ resolve(specifier, context, next) {
  const found = next(specifier, context), own = context.parentURL && new URL(context.parentURL).search;
  if (!own?.startsWith('?own=') || !found.url.startsWith(ROOT)) return found;
  return { ...found, url: (found.url === ROOT + 'engine/paint.js' ? ROOT + 'web/paint-later.js' : found.url) + own };
} });

const warn = console.warn;
let live = null, warnings = [], worlds = 0;
console.warn = (...words) => { warnings.push(words.join(' ')); };
process.on('exit', () => { console.warn = warn; });
afterEach(async () => { await live?.stop(); live = null; warnings = []; });

// A world without the code. start(more) starts a runtime in it; asked: what it asked for, answered with arrive() or fail();
// take: how the website's menu hands it over.
async function world() {
  const own = `?own=${++worlds}`, { startLive } = await import('./live-runtime.mjs' + own), { takePaint } = await import('../web/paint-later.js' + own);
  const asked = [], paint = () => new Promise((resolve, reject) => { asked.push({ resolve, reject }); });
  return { asked, take: () => takePaint(real), arrive: () => { takePaint(real); asked.at(-1).resolve(); }, fail: () => asked.at(-1).reject(new Error('404')),
    start: async more => (live = await startLive({ paint, ...more })) };
}
const soon = () => new Promise(resolve => { setTimeout(resolve, 20); });

// Colors for these: the first one that would take gold's stays, all others take it.
const chosenFor = id => {
  const { names, keep, main } = choicesOf(design(id)), first = [...names].find(([letter]) => letter === main && !keep.has(letter))[1];
  return Object.fromEntries([...names.values()].map(name => [name, name !== first]));
};
const settings = id => ({ skin: 'gold', paint: chosenFor(id) });
const savedFor = (...ids) => Object.fromEntries(ids.map(id => [`companion.${id}`, JSON.stringify(settings(id))]));
// All colors a look has, and those it should have.
const seen = (id, look) => Object.keys(choicesOf(design(id)).colors).flatMap(letter => ['', '^', '_', '~', '+'].flatMap(role => [0, 900].map(now => look.color(`@${role}${letter}`, 1, 2, now)))).join();
const inChosen = id => seen(id, lookFor(design(id), 'gold', chosenFor(id))), inUsual = (id, skin) => seen(id, lookFor(design(id), skin));
const wears = id => seen(id, live.all[id].look);
const changesOf = id => live.changes.filter(c => c.type === 'companion' && c.id === id).length;
const designs = (...ids) => Object.fromEntries(ids.map(id => [id, design(id)]));
// A host that lists these and brings each when it's needed, at once.
const brought = (...ids) => ({ designs: {}, catalog: ids.map(id => ({ id, name: id })), load: async wanted => designs(...wanted) });

test('(what is chosen here looks unlike the skin alone, and unlike no skin)', () => {
  for (const id of ['duck', 'bit', 'spark']) {
    assert.ok(SKINS.gold.color && Object.keys(chosenFor(id)).length > 1, id);
    assert.equal(new Set([inChosen(id), inUsual(id, 'gold'), inUsual(id, 'original')]).size, 3, id);
  }
});

// ---------- when it's asked for ----------
test('without a choice nobody asks for it, whatever skin they are in or get', async () => {
  const { start, asked } = await world();
  await start({ designs: designs('duck', 'bit'), options: { companions: ['duck', 'bit'] },
    saved: { 'companion.duck': JSON.stringify({ skin: 'gold', paint: {} }), 'companion.bit': JSON.stringify({ skin: 'red', paint: ['G'] }) } });
  live.runtime.setCompanion('duck', { skin: 'rainbow' });
  await live.runtime.addDesign({ ...design('spark'), id: 'mine' });
  await live.step(5);
  assert.equal(asked.length, 0);
  assert.equal(wears('duck'), inUsual('duck', 'rainbow'));
  assert.deepEqual([live.errors, warnings], [[], []]);
});

test('two with a saved choice at the start: asked for once, and nothing is on screen before it is here', async () => {
  const { start, asked, arrive } = await world();
  let here = false;
  const starting = start({ designs: designs('duck', 'bit'), options: { companions: ['duck', 'bit'] }, saved: savedFor('duck', 'bit') }).then(() => { here = true; });
  await soon();
  assert.deepEqual([asked.length, here], [1, false]);
  arrive();
  await starting;
  assert.deepEqual(live.cast.map(me => me.design.id), ['duck', 'bit']);
  for (const id of ['duck', 'bit']) assert.equal(wears(id), inChosen(id), id);
  await live.step(5);
  assert.equal(asked.length, 1);
  assert.deepEqual([live.errors, warnings], [[], []]);
});

test('one that a host brings later waits for it, the others come', async () => {
  const { start, asked, arrive } = await world();
  await start({ ...brought('duck', 'bit'), options: { companions: ['duck', 'bit'] }, saved: savedFor('duck') });
  await live.step(20);
  assert.deepEqual([asked.length, live.cast.map(me => me.design.id), live.runtime.isReady('duck')], [1, ['bit'], false]);
  arrive();
  await live.step(5);
  assert.deepEqual(live.cast.map(me => me.design.id), ['duck', 'bit']);
  assert.equal(wears('duck'), inChosen('duck'));
  assert.deepEqual([live.errors, warnings], [[], []]);
});

test('a design that is added or replaced waits for it when there is a choice saved for it', async () => {
  const { start, asked, arrive } = await world();
  await start({ designs: designs('bit'), options: { companions: ['bit'] }, saved: savedFor('duck') });
  const added = live.runtime.addDesign(design('duck'));
  await live.step(5);
  assert.deepEqual([asked.length, 'duck' in live.all], [1, false]);
  arrive();
  assert.equal(await added, true);
  assert.equal(wears('duck'), inChosen('duck'));
});

// ---------- chosen while it runs ----------
test('two get a choice while they are on screen: saved at once, asked for once, and as they were until it is here', async () => {
  const { start, asked, arrive } = await world();
  await start({ designs: designs('duck', 'bit'), options: { companions: ['duck', 'bit'] } });
  await live.step(5);
  const before = live.cast.map(me => me.look);
  for (const id of ['duck', 'bit']) live.runtime.setCompanion(id, settings(id));
  for (let i = 0; i < 20; i++) { assert.deepEqual(live.cast.map(me => me.look), before); await live.step(); }
  assert.deepEqual([asked.length, changesOf('duck'), changesOf('bit')], [1, 1, 1]);
  for (const id of ['duck', 'bit']) {
    assert.deepEqual(live.runtime.getCompanion(id).paint, chosenFor(id));
    assert.deepEqual(JSON.parse(live.saved.get(`companion.${id}`)).paint, chosenFor(id));
  }
  arrive();
  await live.step();
  for (const id of ['duck', 'bit']) assert.equal(wears(id), inChosen(id), id);
  assert.deepEqual([changesOf('duck'), changesOf('bit')], [2, 2], 'and a host hears that they look different');
  // From now on at once.
  live.runtime.setCompanion('duck', { paint: {} });
  assert.equal(wears('duck'), inUsual('duck', 'gold'));
  live.runtime.setCompanion('duck', settings('duck'));
  assert.equal(wears('duck'), inChosen('duck'));
  assert.equal(asked.length, 1);
  assert.deepEqual([live.errors, warnings], [[], []]);
});

test('a choice taken back while it loads stays taken back', async () => {
  const { start, asked, arrive } = await world();
  await start({ designs: designs('duck'), options: { companions: ['duck'] } });
  live.runtime.setCompanion('duck', settings('duck'));
  live.runtime.setCompanion('duck', { paint: {}, skin: 'red' });
  assert.equal(wears('duck'), inUsual('duck', 'red'));
  arrive();
  await live.step(3);
  assert.equal(wears('duck'), inUsual('duck', 'red'));
  assert.equal(asked.length, 1);
});

// ---------- when it can't be had ----------
test('when it cannot be had they are in the skin as their design has it, the choice stays saved, and the next one gets it for all', async () => {
  const { start, asked, arrive, fail } = await world();
  const starting = start({ designs: designs('duck', 'bit', 'spark'), options: { companions: ['duck', 'bit'] }, saved: savedFor('duck', 'spark') });
  await soon();
  fail();
  await starting;
  await live.step(5);
  assert.deepEqual(live.cast.map(me => me.design.id), ['duck', 'bit']);
  assert.equal(wears('duck'), inUsual('duck', 'gold'));
  assert.deepEqual(live.runtime.getCompanion('duck').paint, chosenFor('duck'));
  // Again for bit, and again without luck.
  live.runtime.setCompanion('bit', settings('bit'));
  assert.equal(asked.length, 2);
  fail();
  await live.step(3);
  assert.equal(wears('bit'), inUsual('bit', 'gold'));
  assert.deepEqual(JSON.parse(live.saved.get('companion.bit')).paint, chosenFor('bit'));
  assert.equal(warnings.length, 1, warnings.join('\n'));
  live.runtime.setCompanion('duck', { size: 1 });
  assert.equal(asked.length, 3);
  arrive();
  await live.step(3);
  for (const id of ['duck', 'bit', 'spark']) assert.equal(wears(id), inChosen(id), id);
  assert.deepEqual([live.errors, live.failed(), warnings.length], [[], [], 1]);
});

test('the menu brings it along: whoever went without it has their colors then, and nobody asks any more', async () => {
  const { start, asked, fail, take } = await world();
  const starting = start({ designs: designs('duck'), options: { companions: ['duck'] }, saved: savedFor('duck') });
  await soon();
  fail();
  await starting;
  take();
  assert.equal(wears('duck'), inChosen('duck'));
  take();
  live.runtime.setCompanion('duck', settings('duck'));
  assert.equal(wears('duck'), inChosen('duck'));
  assert.equal(asked.length, 1);
});

// ---------- the end while it loads ----------
test('a runtime that ends while it loads leaves nothing behind, and the next one has the colors at once', async () => {
  const { start, asked, arrive } = await world();
  await start({ ...brought('duck', 'bit'), options: { companions: ['duck', 'bit'] }, saved: savedFor('duck') });
  await live.step(5);
  live.runtime.setCompanion('bit', settings('bit'));
  const first = live, look = live.all.bit.look, before = live.changes.length;
  await first.stop();
  arrive();
  await soon();
  assert.deepEqual([first.all.bit.look === look, first.changes.length, 'duck' in first.all], [true, before, false]);
  assert.deepEqual([first.errors, warnings], [[], []]);
  await start({ designs: designs('duck'), options: { companions: ['duck'] }, saved: savedFor('duck') });
  assert.equal(wears('duck'), inChosen('duck'));
  assert.equal(asked.length, 1);
});

test('a runtime that ends while it loads, and it never comes: the next one asks for it again', async () => {
  const { start, asked, arrive, fail } = await world();
  await start({ designs: designs('duck'), options: { companions: ['duck'] } });
  live.runtime.setCompanion('duck', settings('duck'));
  const first = live;
  await first.stop();
  fail();
  await soon();
  assert.deepEqual(first.errors, []);
  const starting = start({ designs: designs('duck'), options: { companions: ['duck'] }, saved: savedFor('duck') });
  await soon();
  assert.equal(asked.length, 2);
  arrive();
  await starting;
  assert.equal(wears('duck'), inChosen('duck'));
});

test('a host that has it from the start never has to bring it', async () => {
  const { startLive } = await import('./live-runtime.mjs');
  live = await startLive({ designs: designs('duck', 'bit'), options: { companions: ['duck', 'bit'] }, saved: savedFor('duck'), paint: () => assert.fail('asked for') });
  assert.equal(wears('duck'), inChosen('duck'));
  live.runtime.setCompanion('bit', settings('bit'));
  assert.equal(wears('bit'), inChosen('bit'));
});

// ---------- the website's build ----------
test('the script holds none of it, nor what only the menu uses, and the menu and a file of its own bring it', async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--only', 'bit,duck', '--out', path.join(folder, 'c.js')], { cwd: fileURLToPath(ROOT), stdio: ['ignore', 'ignore', 'inherit'] });
  const files = ['c.js', ...(await readdir(path.join(folder, 'companions'))).filter(name => name.endsWith('.js')).map(name => 'companions/' + name)];
  const text = Object.fromEntries(await Promise.all(files.map(async file => [file, await readFile(path.join(folder, file), 'utf8')])));
  const maps = Object.fromEntries(await Promise.all(files.map(async file => [file, JSON.parse(await readFile(path.join(folder, file + '.map'), 'utf8'))])));
  const holding = module => files.filter(file => maps[file].sources.some(source => source.endsWith('/' + module)));
  // In one file, which isn't the script, and which only these two load.
  const reaches = (file, to) => file === to || [...text[file].matchAll(/(?:from|import)\s*"\.\/([^"]+\.js)"/g)].some(([, name]) => reaches('companions/' + name, to));
  const [its, ...more] = holding('engine/paint.js');
  assert.deepEqual([its === 'c.js', more], [false, []]);
  assert.deepEqual(files.filter(file => !file.includes('/shared-') && reaches(file, its)).map(file => file.replace(/-[A-Z0-9]{8}\.js$/, '')).sort(), ['companions/colors', 'companions/menu']);
  // (What a page needs for companions it brings itself, for a scene it directs and for its snow is built apart from all the rest: web/build.mjs.)
  for (const module of ['engine/plans.js', 'engine/maincolors.js', 'ui/portrait.js', 'ui/content.js']) {
    const [where, ...others] = holding(module).filter(file => !/^companions\/(made|directed|snow)-/.test(file));
    assert.deepEqual([where === 'c.js', others], [false, []], module);
  }
  // What the engine and the runtime take from it, the stand-in has.
  assert.deepEqual(holding('web/paint-later.js'), ['c.js']);
  const standIn = await import('../web/paint-later.js'), taken = new Set();
  maps['c.js'].sources.forEach((source, i) => {
    const from = source.includes('/engine/') ? './paint.js' : '../engine/paint.js';
    for (const [, names, where] of maps['c.js'].sourcesContent[i].matchAll(/import \{([^}]+)\} from '([^']+)'/g)) if (where === from) for (const name of names.split(',')) taken.add(name.trim());
  });
  assert.deepEqual([...taken].filter(name => !(name in standIn)), []);
  taken.delete('takePaint');                                // (how it's handed over, only the stand-in has that)
  assert.ok(taken.has('chosenPalette') && taken.has('HERE'));
  for (const name of taken) assert.ok(name in real, name);
});
