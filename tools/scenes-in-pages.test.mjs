// Animations with things in them and objects where a page has them: what the settings window says when it closes and one isn't kept, and
// "Delete" on the row of one that has no page of its own, with what is unfinished of it. On both hosts.
//   node --test tools/scenes-in-pages.test.mjs
import { settle } from './lib/skins-page.mjs';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClosing } from '../desktop/app/closing.js';
import { tracked } from '../desktop/app/tracked.js';
import { EVERYONE, KINDS } from '../engine/made-file.js';
import { writeObject, writeScene } from '../engine/scene-file.js';
import { wordsFor } from '../ui/made-words.js';
import { t } from '../ui/strings.js';
import { skinId } from './lib/made-skins.mjs';
import { quietly, world } from './lib/skin-hosts.mjs';

mock.timers.enable({ apis: ['setTimeout'] });
const read = name => JSON.parse(readFileSync(new URL(`./scenes/${name}.json`, import.meta.url), 'utf8'));
const { object: CANDLE } = read('candle.object'), { scene: BLOCK } = read('up-on-a-block.scene'), A = skinId(1);
// What the tests need of each of the two: one that is a little different for each number, and the calls of its part.
const EACH = {
  'companion-scene': { part: 'scenes', whose: 'bit', name: 'Tower', make: (n, id) => ({ ...structuredClone(BLOCK), id, times: n }), text: (scene, name) => writeScene({ for: 'bit', scene: { ...scene, name } }),
    open: (scenes, scene) => scenes.open('bit', { scene }) },
  'companion-object': { part: 'objects', whose: EVERYONE, name: 'Candle', make: (n, id) => ({ ...structuredClone(CANDLE), id, colors: { ...CANDLE.colors, [Object.keys(CANDLE.colors)[0]]: `#00000${n}` } }), text: (object, name) => writeObject({ object: { ...object, name } }),
    open: (objects, object) => objects.open({ object }) },
};
async function sent(answer) { await settle(); mock.timers.tick(1000); await settle(); return answer; }
const both = (name, run) => { for (const host of ['preview', 'app']) for (const [kind, its] of Object.entries(EACH)) test(`${name} (${its.part}, ${host})`, () => quietly(async () => {
  const w = world(host);
  try { await run(w, await w.open(), { kind, ...its }); } finally { for (const window of [...w.windows]) window.close(); }
})); };
const pageOf = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

both('the settings window stays open and names one that couldn\'t be kept, with why', async (w, window, { kind, part, whose, make, open, name }) => {
  const things = window[part], said = [], answers = [], its = tracked(things, { kind, list: KINDS[kind].list, unnamed: wordsFor(kind).unnamed }, { track: (...about) => closing.track(...about), text: t });
  const closing = createClosing({ menu: { finish: async () => {}, unsaved: () => false, lock() {} }, sendNow: () => { window.drafts.flush(); }, settled: () => window.drafts.flush({ refused: false }), notSaved: its.notKept,
    answer: async ({ stay }) => { answers.push(stay); return stay ? 'closing' : null; }, say: words => said.push(words), text: t });
  await things.ready;
  w.refuse.add('drafts.save');
  const { id, visit } = await open(things), keeping = its.calls.keep(whose, visit, make(1, id), name);
  await sent();
  const { refused } = await keeping;
  assert.equal(refused.code, 'write-failed');
  await closing.close(1, 3000);
  assert.deepEqual([answers, said.at(-1).includes(`${name}: ${refused.text}`)], [[true], true], said.at(-1));
  // Kept after all, it isn't said again.
  w.refuse.clear();
  await window.drafts.flush();
  assert.deepEqual([its.notKept(), w.drafts().size], [[], 1]);
  // (The page itself asks for what each of its parts says.)
  assert.ok(pageOf('desktop/app/settings.js').includes(`...${part}.notKept()`));
});

both('deleted by its row it goes with what is unfinished of it, and both come back', async (w, window, { kind, part, whose, make, text, open, name }) => {
  await window.host.save(A, text(make(1, A), name), 0);
  await settle();
  const things = window[part], { visit } = await open(things, A);
  await sent(things.keep(whose, visit, make(2, A), name));
  const kept = [w.made().get(A), ...w.drafts().values()], row = () => window.making?.otherFiles().find(one => one.id === A) ?? window.made.otherFiles().find(one => one.id === A), file = row();
  assert.deepEqual([kept.length, file.kind, file.for], [2, kind, whose]);
  // An old row does nothing.
  assert.equal((await window.drafts.removeFile({ ...file, rev: file.rev + 1 })).refused.code, 'changed');
  assert.deepEqual([w.made().get(A), ...w.drafts().values()], kept);
  const gone = await window.drafts.removeFile(file);
  assert.deepEqual([gone.id, gone.refused, w.made().size, w.drafts().size], [A, undefined, 0, 0]);
  const back = await window.drafts.restoreDeleted({ ...file, rev: gone.rev });
  assert.deepEqual([back.id, back.refused, back.draft, w.made().get(A), ...w.drafts().values()], [A, undefined, undefined, ...kept]);
  // After a restart it's in the list of what was deleted, with its draft.
  await window.drafts.removeFile(row());
  const next = await w.restart();
  await next[part].ready;
  await settle();
  const found = (await next.drafts.deleted()).rows.filter(one => one.id === A);
  assert.deepEqual(found.map(one => [one.kind, one.name, !!one.draft]), [[kind, name, true]]);
  assert.equal((await next.drafts.restoreDeleted(found[0])).id, A);
  assert.deepEqual([w.made().get(A), w.drafts().size, next.drafts.unfinished().map(one => [one.kind, one.id])], [kept[0], 1, [[kind, A]]]);
});

test('both pages have the two parts, and delete by them', () => {
  for (const [page, drafts] of [['desktop/app/settings.js', 'drawing.removeFile(row)'], ['preview/main.js', 'const { remove, removeFile, restore,']]) {
    const text = pageOf(page);
    for (const part of ['createScenes(own)', 'createObjects(own)', drafts]) assert.ok(text.includes(part), `${page}: ${part}`);
  }
});
