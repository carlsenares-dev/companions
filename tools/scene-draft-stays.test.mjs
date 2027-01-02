// What is unfinished of an animation with things in it stays when its companion is deleted: it's a file of its own (maker/drafts.js,
// drafts-with-companion.js, preview/kept.js). It's then among those without a companion, where it can be discarded, and Undo brings it back.
//   node --test tools/scene-draft-stays.test.mjs
import { settle } from './lib/skins-page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { objectWork, readDraft, sceneWork, skinWork, writeDraft } from '../engine/made-file.js';
import { createKept } from '../preview/kept.js';
import { ID, put, small, tinted } from './lib/drawn-skins.mjs';
import { skinId } from './lib/made-skins.mjs';
import { quietly, world } from './lib/skin-hosts.mjs';
import { skinWindows } from './lib/skin-windows.mjs';

const read = name => JSON.parse(readFileSync(new URL(`./scenes/${name}.json`, import.meta.url), 'utf8'));
const { scene: SCENE } = read('up-on-a-block.scene'), { object: OBJECT } = read('candle.object'), source = small(), SKIN = skinId(1);
const theirs = (n, whose = ID) => sceneWork({ for: whose, scene: { ...SCENE, id: skinId(n) } });
// What is unfinished: a skin of that companion, two animations with things in them for it, one of them without a name, one for Bit, and an object.
const DRAFTS = new Map([
  [skinId(101), { name: 'Sun', source: skinWork({ for: ID, skin: tinted(source, 1, SKIN, { name: 'Sun' }) }) }],
  [skinId(102), { name: 'Tower', source: theirs(2) }],
  [skinId(103), { source: theirs(3) }],
  [skinId(104), { name: 'For Bit', source: theirs(4, 'bit') }],
  [skinId(105), { name: 'Candle', source: objectWork({ object: OBJECT }) }],
].map(([id, draft]) => [id, writeDraft(draft)]));
const STAY = [...DRAFTS].filter(([, text]) => readDraft(text).kind !== 'skin'), sorted = map => [...map].sort(([a], [b]) => (a < b ? -1 : 1));

async function begin(window) {
  await put(window, source);
  for (const [id, text] of DRAFTS) await window.host.drafts.save(id, text, 0);
  await settle();
}
const alone = window => window.drafts.animationsAlone().map(({ id, name }) => [id, name]).sort();
const ALONE = [[skinId(102), 'Tower'], [skinId(103), 'My animation']];

for (const kind of ['preview', 'app']) test(`the skin goes and comes back with its companion, everything else stays as it is (${kind})`, () => quietly(async () => {
  const w = world(kind);
  try {
    let window = await w.open();
    await begin(window);
    assert.deepEqual(alone(window), []);
    const gone = await window.drafts.remove(ID);
    assert.deepEqual([gone.id, gone.refused], [ID, undefined]);
    assert.deepEqual([sorted(w.drafts()), alone(window)], [sorted(STAY), ALONE]);
    window = await w.restart();
    assert.deepEqual([sorted(w.drafts()), alone(window)], [sorted(STAY), ALONE]);

    // One without a companion can be discarded, and comes back to the letter. Whoever shows them hears of it.
    const told = new Set(), row = window.drafts.animationsAlone().find(({ id }) => id === skinId(102));
    window.drafts.on(id => told.add(id));
    assert.equal((await window.drafts.discardAlone(row)).id, row.id);
    assert.ok(told.delete(row.id));
    assert.deepEqual([w.drafts().has(row.id), alone(window)], [false, ALONE.slice(1)]);
    assert.equal((await window.drafts.discardAlone(row)).refused.code, 'changed');
    assert.equal((await window.drafts.undoDiscard(row.id)).id, row.id);
    assert.ok(told.has(row.id));
    assert.deepEqual([sorted(w.drafts()), alone(window)], [sorted(STAY), ALONE]);

    const back = (await window.drafts.deleted()).rows.find(({ id, kind: its }) => id === ID && !its);
    assert.equal((await window.drafts.restoreDeleted(back)).id, ID);
    await settle();
    assert.deepEqual([sorted(w.drafts()), alone(window)], [sorted(DRAFTS), []]);
  } finally { for (const window of [...w.windows]) window.close(); }
}));

// A browser's storage without room for what is deleted: the companion can only go for good, and its unfinished skin with it.
test('when it can only go for good, nothing of the others goes, either', () => quietly(async () => {
  const entries = new Map(), storage = { get length() { return entries.size; }, key: i => [...entries.keys()][i] ?? null, getItem: at => entries.get(at) ?? null, removeItem: at => { entries.delete(at); },
    setItem(at, text) { if (text.startsWith('-') && text.length > 40) throw new DOMException('Full', 'QuotaExceededError'); entries.set(at, text); } };
  const disk = createKept({ storage, setOnScreen() {} }), tabs = skinWindows({ disk }), window = await tabs.start();
  window.host.removeForGood = disk.removeForGood;
  await begin(window);
  const answer = await window.drafts.remove(ID);
  assert.equal(typeof answer.forGood, 'function', JSON.stringify(answer));
  assert.ok(window.made.isMade(ID));
  assert.deepEqual(sorted(tabs.files.drafts), sorted(DRAFTS));
  assert.deepEqual(await answer.forGood(), { id: ID, permanent: true });
  await settle();
  assert.deepEqual([window.made.isMade(ID), sorted(tabs.files.drafts), alone(window)], [false, sorted(STAY), ALONE]);
  window.close();
}));
