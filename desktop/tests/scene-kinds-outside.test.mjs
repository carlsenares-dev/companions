import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const ID = 'my-0123456789ab', OTHER = 'my-0123456789ac';
const cases = [
  { kind: 'companion-object', thing: 'object', list: 'objects', most: 100, shared: true, name: 'Bench', file: 'Bench.object.json' },
  { kind: 'companion-scene', thing: 'scene', list: 'scenes', most: 50, shared: false, name: 'Tower', file: 'Tower.scene.json' },
];
const textOf = (one, id = ID) => JSON.stringify({
  format: one.kind, version: 1, for: one.shared ? 'everyone' : OTHER,
  [one.thing]: one.shared
    ? { id, name: one.name, colors: { a: '#643220' }, pictures: [{ art: ['aaa', 'a.a'] }] }
    : { id, name: one.name, as: 'idle', times: 1, rows: [{ is: 'self', steps: [{ ms: 80 }] }] },
});

async function load(path) {
  const url = new URL(path, import.meta.url);
  try { return await import(url); } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    const file = error.url && new URL(error.url).pathname.split('/').at(-1);
    throw new Error(`The object and scene kind tests need ${file ?? path}.`, { cause: error });
  }
}

test('the pages recognize both new files and put each in the right list', async () => {
  const { KINDS, THING, listOf } = await load('../../engine/made-file.js');
  for (const { kind, thing, list, most, shared } of cases) {
    const row = KINDS[kind];
    assert.ok(row, `The pages need to recognize ${kind}.`);
    assert.deepEqual({ thing: row.thing, version: row.version, onScreen: row.onScreen, list: row.list, most: row.most, shared: Boolean(row.isShared) },
      { thing, version: 1, onScreen: false, list, most, shared }, kind);
    assert.equal(THING[kind], thing);
    assert.equal(listOf(kind, OTHER), shared ? 'everyone' : OTHER);
  }
});

test('the desktop recognizes both file envelopes and can find their names for saving and problem rows', () => {
  const made = read('../src-tauri/src/made.rs'), saveAs = read('../src-tauri/src/save_as.rs'), kept = read('../src-tauri/src/kept.rs');
  const kinds = made.match(/\bKINDS\s*:\s*\[Kind\s*;\s*(\d+)\s*\]\s*=\s*\[([\s\S]*?)\];/);
  const things = saveAs.match(/\bTHINGS\s*:\s*\[[^;]+;\s*(\d+)\s*\]\s*=\s*\[([\s\S]*?)\];/);
  const problemLabel = kept.match(/\bfn problem_label\b[\s\S]*?^\}/m)?.[0];
  assert.ok(kinds && things && problemLabel, 'The desktop needs its kind, save-as and problem-label tables.');
  const recognized = [...kinds[2].matchAll(/\bKind\s*\{[^}]*\}/g)].map(([row]) => [
    row.match(/\bformat\s*:\s*"([^"]+)"/)?.[1],
    row.match(/\bversion\s*:\s*(\d+)/)?.[1],
    row.match(/\bon_screen\s*:\s*(true|false)/)?.[1],
  ]);
  const named = [...things[2].matchAll(/\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,?\s*\)/g)].map(([, kind, thing]) => [kind, thing]);
  assert.equal(recognized.length, Number(kinds[1]), 'every kind is counted');
  assert.equal(named.length, Number(things[1]), 'every name is counted');
  for (const { kind, thing } of cases) {
    assert.deepEqual(recognized.filter(([format]) => format === kind), [[kind, '1', 'false']], kind);
    assert.deepEqual(named.filter(([format]) => format === kind), [[kind, thing]], kind);
    assert.match(problemLabel, new RegExp(`Some\\(\\s*"${kind}"\\s*\\)\\s*=>\\s*"${thing}"`), kind);
  }
});

test('Tower and Bench get file names that tell people which kind of drawing they saved', async () => {
  const { fileNameFor } = await load('../../maker/file-name.js');
  const rows = JSON.parse(read('../../tools/file-names.json'));
  for (const { kind, name, file } of cases) {
    assert.deepEqual(rows.filter(row => row.kind === kind && row.name === name), [{ kind, name, file }]);
    assert.equal(fileNameFor(kind, name), file);
  }
});

test('the menu calls a scene an Animation and has words of its own for an Object', async () => {
  const { wordsFor } = await load('../../ui/made-words.js');
  const { STRINGS } = await load('../../ui/strings.js');
  const animation = wordsFor('companion-animation'), scene = wordsFor('companion-scene'), object = wordsFor('companion-object');
  assert.ok(scene && object, 'both kinds have menu words');
  assert.equal(STRINGS[scene.called], 'Animation');
  assert.equal(STRINGS[object.called], 'Object');
  for (const key of ['unnamed', 'kept', 'tooMany']) {
    assert.equal(scene[key], animation[key], `scenes use the animation words for ${key}`);
    assert.ok(Object.hasOwn(STRINGS, object[key]), `objects have words for ${key}`);
  }
});

test('while the switch is shut, opening either file says it came from a newer app and keeps nothing', async t => {
  const { scenesOpen } = await load('../../engine/scene-gate.js');
  assert.equal(scenesOpen(), false, 'the switch starts shut');
  const { keptApp } = await load('../../tools/lib/kept-app.mjs');
  const { STRINGS } = await load('../../ui/strings.js');
  const app = keptApp();
  t.after(() => app.restart());
  const { made } = await app.open();
  const unknown = await made.takeIn(JSON.stringify({ format: 'companion-future', version: 1 }), { forMenu: true });
  assert.deepEqual(unknown, { refused: { code: 'newer', text: STRINGS['made.problemNewer'] } });
  for (const one of cases) {
    for (const how of [undefined, { forMenu: true }, { how: 'both' }]) {
      assert.deepEqual(await made.takeIn(textOf(one), how), unknown, one.kind);
    }
  }
  assert.equal(app.made.files.size, 0, 'neither file was kept');
});

test('closing the switch hides Save as a file and stops even a previously listed file from being saved', async t => {
  const { openScenes, scenesOpen } = await load('../../engine/scene-gate.js');
  const { keptApp } = await load('../../tools/lib/kept-app.mjs');
  const { bindMade } = await load('../../runtime/made.js');
  const { menuOn } = await load('../../tools/lib/menu-on.mjs');
  const app = keptApp();
  t.after(() => { openScenes(false); app.restart(); });
  const ids = ['my-000000000001', 'my-000000000002'];
  for (const [i, one] of cases.entries()) app.made.files.set(ids[i], textOf(one, ids[i]));
  openScenes(true);
  assert.equal(scenesOpen(), true);
  const { readKept } = await load('../../engine/made-file.js');
  for (const one of cases) {
    const text = textOf(one), prefix = text.slice(1);
    const full = text + ' '.repeat(256 * 1024 - Buffer.byteLength(text));
    assert.equal(readKept(full).kind, one.kind, 'the version 1 envelope opens at 256 KiB');
    assert.equal(readKept(full + ' ').problem, 'too-big');
    assert.equal(readKept(text.replace('"version":1', '"version":2')).problem, 'newer');
    assert.equal(readKept(text.replace('"version":1', '"version":"1"')).problem, 'damaged');
    assert.equal(readKept(`{"version":1,${prefix}`).problem, 'damaged', 'a doubled top-level key is rejected');
    assert.equal(readKept(`{"source":{},${prefix}`).problem, 'refused', 'an envelope field from a different kind is refused');
  }
  const { runtime, host, made } = await app.open();
  const files = bindMade(runtime, host);
  const rows = made.otherFiles();
  for (const [i, one] of cases.entries()) {
    const owner = one.shared ? 'everyone' : OTHER;
    assert.ok(files.of(owner)[one.list]?.some(file => file[one.thing]?.id === ids[i]), `${one.name} is in its owner's list`);
    assert.ok(rows.some(row => row.id === ids[i]), `${one.name} was listed while the switch was open`);
  }
  openScenes(false);
  for (const row of rows.filter(row => ids.includes(row.id))) {
    const answer = await made.saveFile(row.id, row);
    assert.ok(answer.refused, `${row.name} cannot be saved from an already listed row`);
    assert.ok((await made.saveFile(row.id)).refused, `${row.name} cannot be saved by id`);
  }
  assert.equal(app.savedAs.length, 0, 'no save reached the desktop');
  // Keep the rows in the menu's input to exercise the save offer even if the gate also hides them upstream.
  const { menu } = menuOn(t, { made: { ...made, otherFiles: () => rows }, runtime });
  for (const id of ids) {
    const row = menu.theirs().rows.find(row => row.id === id);
    assert.equal(Boolean(row?.does?.save), false, `${id} offers no Save as a file`);
  }
});
