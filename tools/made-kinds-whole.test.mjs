// One file of each kind a person can make, through everything there is: read, taken in, listed, changed, saved as a file, deleted, brought
// back (also after a restart), taken in once more, and as a draft. The table of the kinds (KINDS in engine/made-file.js) says which there
// are, so a new one without its place anywhere fails here. On the rules of both hosts.
//   node --test tools/made-kinds-whole.test.mjs
import { colored, settle } from './lib/skin-windows.mjs';     // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { madeId, moved } from './lib/play-windows.mjs';
import { quietly, world as worldOf } from './lib/skin-hosts.mjs';
import { tracked } from '../desktop/app/tracked.js';
import { EVERYONE, KINDS, LIMITS, THING, WORKS, bareWork, inOrder, kindOf, readDraft, readKept, saidIn, withId, wordOf, writeDraft, writeMade } from '../engine/made-file.js';
import { writeAnimation, writeBlock, writeColor, writeHat, writeSkin } from '../engine/own-file.js';
import { writeObject, writeScene } from '../engine/scene-file.js';
import { openScenes } from '../engine/scene-gate.js';
import { fileNameFor } from '../maker/file-name.js';
import { MOST_OF, bindMade } from '../runtime/made.js';
import { wordsFor } from '../ui/made-words.js';
import { STRINGS } from '../ui/strings.js';

mock.timers.enable({ apis: ['setTimeout'] });
openScenes(true);                                             // (shut: tools/scene-kept.test.mjs)
const A = madeId(1), DRAWN = JSON.parse(readFileSync(new URL('./maker/saved-free-1.json', import.meta.url), 'utf8'));
const { object: CANDLE } = JSON.parse(readFileSync(new URL('./scenes/candle.object.json', import.meta.url), 'utf8')), { scene: BLOCK } = JSON.parse(readFileSync(new URL('./scenes/up-on-a-block.scene.json', import.meta.url), 'utf8'));
// Of each kind: a file's text under this id and name, and what keeps them in a window: { list(), rename(id, name), remove(id), isIn(id) }.
// list(): the ids it lists. isIn(id): whether it's among those that can be saved as files. whose: in whose list they are.
const things = (window, its, kind, whose = 'bit') => ({
  list: () => its.list('bit')[KINDS[kind].list].map(({ id }) => id),
  rename: its.rename && ((id, name) => its.rename(whose, id, name)),
  remove: id => its.remove(whose, id),
  isIn: id => window.made.otherFiles().some(one => one.id === id && one.kind === kind && one.for === whose),
});
// One of a kind with no page of its own yet: it's kept, saved as a file and deleted, and nobody works on one.
const alone = ({ made }, kind, whose) => {
  const rows = () => made.otherFiles().filter(one => one.kind === kind && one.for === whose), ids = () => rows().map(({ id }) => id);
  return { list: ids, remove: id => made.removeFile(rows().find(one => one.id === id)), isIn: id => ids().includes(id) };
};
const SAMPLES = {
  companion: {
    text: (id, name) => writeMade({ design: { ...DRAWN.design, id, name }, source: DRAWN.source, built: true }),
    keeper: ({ made, runtime }) => ({ list: () => Object.keys(runtime.inspect.all).filter(made.isMade), rename: (id, name) => made.change(id, { name }), remove: id => made.remove(id), isIn: id => made.canSave(id) }),
  },
  'companion-skin': {
    text: (id, name) => writeSkin({ for: 'bit', skin: colored(1, id, name) }),
    keeper: window => things(window, window.skins, 'companion-skin'),
  },
  'companion-animation': {
    text: (id, name) => writeAnimation({ for: 'bit', ...moved(1, id, 'walk', name) }),
    keeper: window => things(window, window.animations, 'companion-animation'),
  },
  'companion-hat': {
    text: (id, name) => writeHat({ for: EVERYONE, hat: { id, name, colors: { a: '#E9C46A', b: '#2A9D8F' }, rows: ['aaaaaaaa', '..bbbb..'] } }),
    keeper: window => things(window, window.hats, 'companion-hat', EVERYONE),
  },
  'companion-color': {
    text: (id, name) => writeColor({ color: { id, name, colors: ['#ff6Fa8'] } }),
    keeper: window => things(window, window.colors, 'companion-color', EVERYONE),
  },
  'companion-block': {
    text: (id, name) => writeBlock({ block: { id, name, colors: { a: '#225511' }, rows: Array(7).fill('aaaaaaaaaa') } }),
    keeper: window => things(window, window.blocks, 'companion-block', EVERYONE),
  },
  'companion-object': {
    text: (id, name) => writeObject({ object: { ...CANDLE, id, name } }),
    keeper: window => alone(window, 'companion-object', EVERYONE),
  },
  'companion-scene': {
    text: (id, name) => writeScene({ for: 'bit', scene: { ...BLOCK, id, name } }),
    keeper: window => alone(window, 'companion-scene', 'bit'),
  },
};
// Read whole or not at all, so never locked; and without drafts so far.
const STRICT = ['companion-object', 'companion-scene'];
const same = (a, b) => assert.deepEqual(inOrder(JSON.parse(a)), inOrder(JSON.parse(b)));

test('the table has all of each kind, and everything that names the kinds goes by it', () => {
  assert.deepEqual(Object.keys(SAMPLES), Object.keys(KINDS), 'each kind has a sample here');
  let together = 0;
  for (const [kind, its] of Object.entries(KINDS)) {
    const { called, unnamed: none, whose, kept, tooMany } = wordsFor(kind), isThing = kind !== 'companion', { isShared } = its;
    assert.ok(/^companion(-[a-z]+)?$/.test(kind) && its.version >= 1 && its.most > 0 && typeof its.read === 'function', kind);
    for (const key of [called, none, tooMany, ...(isThing ? [kept] : []), ...(isThing && !isShared ? [whose] : [])]) assert.ok(Object.hasOwn(STRINGS, key), `${kind}: ${key}`);
    assert.deepEqual([THING[kind], MOST_OF[kind]], [its.thing, its.most]);
    assert.equal(isThing, !its.onScreen);
    const isFixed = its.immutable || STRICT.includes(kind);
    assert.equal(isThing && !isFixed, WORKS.includes(wordOf(kind)));
    if (isFixed) assert.ok(!its.work && !its.workIn && !its.bare && its.list);
    else if (isThing) assert.ok(its.list && [its.work, its.workIn, its.bare].every(one => typeof one === 'function'), kind);
    assert.equal(fileNameFor(kind, 'Nova'), `Nova.${wordOf(kind)}.json`);
    together += its.most;
  }
  assert.ok(together * 2 <= LIMITS.count, `${together} of all kinds, and ${LIMITS.count} files`);
});

for (const [kind, { text: textOf, keeper }] of Object.entries(SAMPLES)) {
  const { thing } = KINDS[kind], isStrict = STRICT.includes(kind), isFixed = KINDS[kind].immutable || isStrict, text = textOf(A, 'Nova');

  test(`${kind}: its file is read, under its id only, and is the same under another one`, () => {
    const read = readKept(text, { id: A, source: true });
    assert.deepEqual([read.problem, read.kind, read.locked, read[thing].id, read[thing].name, kindOf(text), saidIn(text).name], [undefined, kind, false, A, 'Nova', kind, 'Nova']);
    assert.deepEqual(readKept(text, { id: madeId(2) }), { problem: 'refused' });
    assert.equal(readKept(withId(text, madeId(2))).problem, undefined);
    // Of a newer version it's left alone; with something unknown in it, too, but it can be used (unless it's read whole or not at all).
    assert.deepEqual(readKept(JSON.stringify({ ...JSON.parse(text), version: KINDS[kind].version + 1 })), { problem: 'newer' });
    const { locked, problem } = readKept(JSON.stringify({ ...JSON.parse(text), later: 1 }));
    assert.deepEqual([locked, problem], isStrict ? [undefined, 'refused'] : [true, undefined]);
  });

  if (KINDS[kind].work) test(`${kind}: a draft of it says all it does, and what kind it is`, () => {
    const read = readKept(text), source = KINDS[kind].work(read), draft = writeDraft({ name: 'Begun', source }), back = readDraft(draft);
    assert.deepEqual([back.kind, back.name, back.locked, back.problem], [wordOf(kind), 'Begun', undefined, undefined]);
    assert.deepEqual(inOrder(back.source), inOrder(source));
    const named = structuredClone(source);
    named[thing].name = 'Another';
    assert.deepEqual(bareWork(named), bareWork(source), 'another name is no other work');
    assert.equal(readDraft(JSON.stringify({ ...JSON.parse(draft), source: { ...source, later: 1 } })).locked, true);
  });

  for (const host of ['preview', 'app']) test(`${kind}: kept, listed, changed, saved as a file, deleted, brought back and taken in once more (${host})`, () => quietly(async () => {
    const w = worldOf(host);
    try {
      const window = await w.open(), { made, runtime } = window, files = bindMade(runtime, window.host), its = keeper(window);
      const came = await made.takeIn(text);
      assert.deepEqual([came.id, came.kind, came.refused], [A, kind, undefined]);
      assert.deepEqual([w.made().get(A), files.all(kind), files.file(A).kind, made.nameOf(A)], [text, [A], kind, 'Nova']);
      assert.deepEqual([its.list(), its.isIn(A)], [[A], true]);
      assert.deepEqual((({ id, same }) => [id, same])(await made.takeIn(text)), [A, true]);

      const finalName = isFixed ? 'Nova' : 'Nova Two';
      if (isFixed) assert.equal(its.rename, undefined);
      else await its.rename(A, finalName);
      const changed = w.made().get(A);
      assert.equal(readKept(changed)[thing].name, finalName);
      same(changed, textOf(A, finalName));

      // As a file: to the letter, or by the app itself.
      const row = made.otherFiles().find(one => one.id === A), out = await made.saveFile(A, row);
      if (w.app) assert.deepEqual([out.saved, w.app.savedAs], [true, [changed]]); else assert.deepEqual(out, { id: A, text: changed, file: `${finalName}.${wordOf(kind)}.json` });

      // Something calls for it while the window closes: it counts under its name.
      if (kind !== 'companion' && !isStrict) {
        const heard = [], store = { [KINDS[kind].list]: [{ id: A, name: 'Nova Two' }], drafts: [], missing: null };
        const { calls } = tracked({ list: () => store, use: async () => ({ id: A }), rename: async () => ({}), remove: async () => ({}), restore: async () => ({}), replace: async () => ({}), discard: async () => ({}), undoDiscard: async () => ({}), removeForGood: async () => ({}), wear: async () => ({}), pick: async () => ({}), turn: async () => ({}), unsent: () => [] }, { kind, list: KINDS[kind].list, unnamed: wordsFor(kind).unnamed }, { track: (about, job, of) => { heard.push([about, of]); return job; }, text: key => key });
        await calls.remove('bit', A);
        assert.deepEqual(heard, [['Nova Two', `bit ${A}`]]);
      }

      assert.equal((await its.remove(A)).refused, undefined);
      await settle();
      assert.deepEqual([w.made().has(A), its.list(), files.all(kind)], [false, [], []]);
      const next = await w.restart(), then = keeper(next), { rows } = await next.drafts.deleted(), [gone] = rows;
      assert.deepEqual([rows.length, gone.id, gone.kind ?? 'companion', gone.name], [1, A, kind, finalName]);
      if (KINDS[kind].work) assert.deepEqual(inOrder(gone.source), inOrder(KINDS[kind].work(readKept(changed))));
      const back = await next.drafts.restoreDeleted(gone);
      assert.deepEqual([back.id, back.refused], [A, undefined]);
      await settle();
      assert.deepEqual([w.made().get(A), then.list()], [changed, [A]]);

      // Beside it, under an id of its own.
      const twin = await next.made.takeIn(text, { how: 'both' });
      assert.equal(twin.refused, undefined);
      if (KINDS[kind].sameAs) {
        assert.deepEqual([twin.same, twin.id, then.list()], [true, A, [A]]);
        return;
      }
      assert.notEqual(twin.id, A);
      same(withId(w.made().get(twin.id), A), text);
      assert.deepEqual(then.list().sort(), [A, twin.id].sort());
    } finally { for (const window of [...w.windows]) window.close(); }
  }));
}

test('a kind that this version doesn\'t know is left as it is: not read, not listed as something else, never written over', () => quietly(async () => {
  const text = '{"format":"companion-story","version":1,"for":"everyone","story":{"id":"my-000000000001","name":"A long walk"}}';
  for (const host of ['preview', 'app']) {
    const w = worldOf(host);
    try {
      let window = await w.open();
      const { rev } = await window.host.save(A, SAMPLES['companion-skin'].text(A, 'Nova'), 0);
      w.made().set(A, text);
      if (w.app) window = await w.restart(); else await window.host.save(A, text, rev);
      await settle();
      const { made } = window;
      assert.deepEqual([readKept(text), kindOf(text)], [{ problem: 'newer' }, 'companion-story']);
      assert.deepEqual([(await made.takeIn(text)).refused.code, made.otherFiles(), window.skins.list('bit').skins], ['newer', [], []]);
      assert.deepEqual([made.problems().map(({ id, problem }) => [id, problem]), w.made().get(A)], [[[A, 'newer']], text]);
      assert.ok((await window.made.takeIn(SAMPLES['companion-skin'].text(A, 'Nova'))).ask, 'something else has its id');
      assert.equal(w.made().get(A), text);
      const draft = JSON.stringify({ format: 'companion-draft', version: 1, name: null, was: null, source: { plan: 'story', by: 1, id: A } });
      assert.equal(readDraft(draft).locked, true, 'a draft of one, too');
    } finally { for (const window of [...w.windows]) window.close(); }
  }
}));
