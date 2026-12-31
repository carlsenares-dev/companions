// The objects somebody makes for their animations to use (maker/own-objects.js): what is unfinished, "Use it", names, Delete and Undo, on both hosts and
// in two windows.
//   node --test tools/own-objects.test.mjs
import { settle } from './lib/skins-page.mjs';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tracked } from '../desktop/app/tracked.js';
import { EVERYONE, objectWork, readDraft, readKept, sceneWork, writeDraft } from '../engine/made-file.js';
import { openScenes } from '../engine/scene-gate.js';
import { writeObject } from '../engine/scene-file.js';
import { t as words } from '../ui/strings.js';
import { skinId } from './lib/made-skins.mjs';
import { quietly, world } from './lib/skin-hosts.mjs';

mock.timers.enable({ apis: ['setTimeout'] });
const read = name => JSON.parse(readFileSync(new URL(`./scenes/${name}.json`, import.meta.url), 'utf8'));
const { object: CANDLE } = read('candle.object'), { scene: SCENE } = read('up-on-a-block.scene'), A = skinId(1);
// One in this color, which is what makes another one of it here.
const colored = (n, more = {}) => ({ ...structuredClone(CANDLE), id: A, colors: { ...CANDLE.colors, [Object.keys(CANDLE.colors)[0]]: `#${String(n).padStart(6, '0')}` }, ...more }), bare = ({ name, ...its }) => its;
const blank = object => { const its = structuredClone(object); its.pictures[0].art = its.pictures[0].art.map(line => '.'.repeat(line.length)); return its; };
const objectIn = (w, id) => (w.made().has(id) ? readKept(w.made().get(id)).object : null), draftsIn = w => [...w.drafts().values()].map(text => readDraft(text));
async function sent(answer) { await settle(); mock.timers.tick(1000); await settle(); return answer; }
const both = (name, run) => { for (const kind of ['preview', 'app']) test(`${name} (${kind})`, () => quietly(async () => {
  const w = world(kind);
  try { await run(w, await w.open()); } finally { openScenes(false); for (const window of [...w.windows]) window.close(); }
})); };
async function having(window, object = colored(1, { name: 'Candle' })) {
  await window.host.save(object.id, writeObject({ object }), 0);
  await settle();
  return object.id;
}

both('a new one is a draft after each step, and with “Use it” a file that is for everybody', async (w, window) => {
  const { objects } = window, { id, visit, from, editor } = await objects.open();
  assert.deepEqual([from, editor, w.drafts().size, objects.list()], ['new', { id, name: '', object: null }, 0, { objects: [], drafts: [] }]);
  assert.equal((await sent(objects.keep(EVERYONE, visit, colored(2, { id }), ''))).id, id);
  assert.deepEqual([JSON.parse([...w.drafts().values()][0]).version, draftsIn(w)], [3, [{ kind: 'object', name: null, was: null, source: objectWork({ object: colored(2, { id }) }) }]]);
  assert.deepEqual(objects.list().drafts.map(({ object, ...row }) => [row, bare(object)]), [[{ id, name: null, locked: false }, bare(colored(2, { id }))]]);
  const answer = await objects.use(EVERYONE, visit, { object: colored(3, { id }), name: 'Candle' });
  assert.deepEqual([answer.id, answer.became, answer.refused], [id, 'kept', undefined]);
  assert.deepEqual([objectIn(w, id), JSON.parse(w.made().get(id)).for, w.drafts().size], [colored(3, { id, name: 'Candle' }), EVERYONE, 0]);
  assert.deepEqual(objects.list().objects.map(({ object, ...row }) => row), [{ id, name: 'Candle', draft: false, locked: false }]);
  assert.equal(objects.get(id), objects.list().objects[0].object, 'the same one for as long as its file is the same');

  // Changed, and used again. Its new name is asked for by itself.
  const again = await objects.open({ object: id });
  assert.deepEqual([again.from, again.editor.name], ['kept', 'Candle']);
  await sent(objects.keep(EVERYONE, again.visit, colored(4, { id }), 'Candle'));
  assert.equal(objects.list().objects[0].draft, true);
  assert.equal((await objects.rename(EVERYONE, id, 'Lamp')).id, id);
  assert.deepEqual([objectIn(w, id).name, draftsIn(w)[0].name, objects.list().objects[0].name], ['Lamp', null, 'Lamp'], 'its draft has no name of its own');
  assert.equal((await objects.use(EVERYONE, again.visit, { object: colored(4, { id }), name: 'Lamp' })).became, 'kept');
  assert.deepEqual([objectIn(w, id), w.drafts().size], [colored(4, { id, name: 'Lamp' }), 0]);
});

both('a name is kept as it was given. Without one it gets a free one', async (w, window) => {
  const { objects } = window, first = words('made.myObject');
  async function make(n, name) { const { id, visit } = await objects.open(), { refused } = await objects.use(EVERYONE, visit, { object: colored(n, { id }), name }); assert.equal(refused, undefined); return objectIn(w, id).name; }
  assert.deepEqual([await make(1, null), await make(2, first), await make(3, '')], [first, first, `${first} 2`]);
});

both('a picture with nothing on it is kept as a draft, and isn’t used. What couldn’t be opened again takes no one’s place', async (w, window) => {
  const { objects } = window, { id, visit } = await objects.open(), object = blank(colored(1, { id })), answer = await sent(objects.use(EVERYONE, visit, { object, name: 'Candle' }));
  assert.deepEqual([answer.refused, w.made().size, bare(draftsIn(w)[0].source.object)], [{ code: 'empty', text: words('editor.own.no.empty') }, 0, bare(object)]);
  const kept = [...w.drafts()], next = await w.restart(), found = await next.objects.open({ object: id });
  assert.deepEqual([found.from, found.editor.name, bare(found.editor.object)], ['draft', 'Candle', bare(object)]);
  for (const wrong of [{ ...object, later: 1 }, { ...object, pictures: [] }]) for (const no of [await next.objects.keep(EVERYONE, found.visit, wrong, 'Candle'), await next.objects.use(EVERYONE, found.visit, { object: wrong, name: 'Candle' })]) assert.equal(no.refused.code, 'failed');
  await sent(next.objects.keep(EVERYONE, found.visit, null, null, 'none'));
  assert.deepEqual([...w.drafts()], kept, 'it was there before this visit');
});

both('changed by somebody else meanwhile, or with other unfinished changes, yours is a new object', async (w, window) => {
  const other = await w.open(), id = await having(window), mine = await window.objects.open({ object: id }), theirs = await other.objects.open({ object: id });
  await sent(window.objects.keep(EVERYONE, mine.visit, colored(2), 'Candle'));
  assert.equal((await other.objects.use(EVERYONE, theirs.visit, { object: colored(5), name: 'Candle' })).became, 'kept');
  const answer = await window.objects.use(EVERYONE, mine.visit, { object: colored(2), name: 'Candle' });
  assert.deepEqual([answer.became, answer.from, answer.text], ['as-new', id, words('made.object.usedAsNew')]);
  assert.deepEqual([objectIn(w, id), objectIn(w, answer.id)], [colored(5, { name: 'Candle' }), colored(2, { id: answer.id, name: 'Candle' })]);
});

both('it goes with what is unfinished of it, and both come back. What a scene has a copy of stays', async (w, window) => {
  const { objects } = window, id = await having(window), { visit } = await objects.open({ object: id }), scene = writeDraft({ name: 'Tower', source: sceneWork({ for: 'bit', scene: { ...SCENE, id: skinId(9) } }) });
  await window.host.drafts.save(skinId(90), scene, 0);
  await sent(objects.keep(EVERYONE, visit, colored(2), 'Taller'));
  const texts = [w.made().get(id), new Map(w.drafts())], gone = await objects.remove(EVERYONE, id);
  assert.deepEqual([gone.id, w.made().size, [...w.drafts().values()], objects.list()], [id, 0, [scene], { objects: [], drafts: [] }]);
  assert.equal((await objects.restore(EVERYONE, id, gone.rev)).id, id);
  assert.deepEqual([w.made().get(id), new Map([...w.drafts()].sort())], [texts[0], new Map([...texts[1]].sort())]);
  // From the list of the deleted ones, too, after a restart.
  await objects.remove(EVERYONE, id);
  const next = await w.restart();
  await next.objects.ready;
  const row = (await next.drafts.deleted()).rows.find(one => one.id === id && one.kind === 'companion-object');
  assert.equal((await next.drafts.restoreDeleted(row)).id, id);
  assert.deepEqual([w.made().get(id), next.objects.list().objects.map(({ id, draft }) => [id, draft])], [texts[0], [[id, true]]]);
  assert.equal((await next.objects.discard(EVERYONE, id)).id, id);
  assert.equal(w.drafts().size, 1);
  assert.equal((await next.objects.undoDiscard(EVERYONE, id)).id, id);
  assert.equal(w.drafts().size, 2);
});

both('there are at most a hundred, also of those that come back', async (w, window) => {
  const { objects } = window, id = await having(window), gone = await objects.remove(EVERYONE, id);
  for (let n = 0; n < 100; n++) await window.host.save(skinId(100 + n), writeObject({ object: colored(n, { id: skinId(100 + n), name: 'One' }) }), 0);
  await settle();
  const row = (await window.drafts.deleted()).rows.find(one => one.id === id);
  for (const answer of [await objects.restore(EVERYONE, id, gone.rev), await window.drafts.restoreDeleted(row), await window.made.restoreDeleted(row)]) assert.deepEqual([answer.refused?.code, w.made().size], ['too-many', 100]);
  assert.equal(objects.noMore().text, words('made.take.no.too-many-objects'));
  const { id: begun, visit } = await objects.open();
  assert.equal((await objects.use(EVERYONE, visit, { object: colored(7, { id: begun }), name: 'One more' })).refused.code, 'too-many');
  assert.deepEqual([w.made().size, draftsIn(w).map(({ name }) => name)], [100, ['One more']], 'what was made stays as a draft');
});

both('as a file it goes out only when they are open. A window that closes hears of what isn’t kept yet', async (w, window) => {
  const { objects } = window, id = await having(window), its = tracked(objects, { kind: 'companion-object', list: 'objects', unnamed: 'made.myObject' }, { track: (_, job) => job, text: words });
  await objects.ready;
  assert.deepEqual([objects.canSave(EVERYONE, id), (await objects.saveFile(EVERYONE, id)).refused.code], [false, 'newer']);
  openScenes(true);
  const out = await objects.saveFile(EVERYONE, id);
  if (w.app) assert.deepEqual([out.saved, w.app.savedAs], [true, [w.made().get(id)]]); else assert.deepEqual(out, { id, text: w.made().get(id), file: 'Candle.object.json' });
  w.refuse.add('drafts.save');
  const begun = await objects.open(), keeping = objects.keep(EVERYONE, begun.visit, colored(2, { id: begun.id }), 'Half');
  await sent();
  const { refused } = await keeping;
  assert.deepEqual([refused.code, its.notKept()], ['write-failed', [{ about: 'Half', why: refused.text, of: `${EVERYONE} ${begun.id}` }]]);
  w.refuse.clear();
  assert.deepEqual([await objects.flush(), its.notKept(), w.drafts().size], [[], [], 1]);
  assert.deepEqual((await objects.saveFile(EVERYONE, begun.id)).refused, { code: 'unfinished', text: words('made.object.no.unfinished', { name: 'Half' }) });
});
