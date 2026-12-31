// The file of an unfinished animation with things in it, and of an unfinished object (engine/made-file.js): what it holds, what only it may lack,
// what makes it a newer version's or locks it, and which changes make another one of it.
//   node --test tools/scene-draft.test.mjs                 20,000 damaged ones (some seconds)
//   FILES=50000 node --test tools/scene-draft.test.mjs     so many
import './live-runtime.mjs';                                  // (what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fullScene, madeUpScene } from './lib/made-up-scenes.mjs';
import { bareWork, bytesIn, goesWith, inOrder, isTooLong, KINDS, listOfWork, markOf, objectWork, problemLabel, readDraft, readKept, sceneWork, WORKS, writeDraft } from '../engine/made-file.js';
import { sceneParts, writeObject, writeScene } from '../engine/scene-file.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const FILES = Number(process.env.FILES) || 20000;
const read = name => JSON.parse(readFileSync(new URL(`./scenes/${name}.json`, import.meta.url), 'utf8'));
const { for: WHOSE, scene: SCENE } = read('up-on-a-block.scene'), { object: OBJECT } = read('candle.object'), MADE = 'my-000000000001';
const scene = sceneWork({ for: WHOSE, scene: SCENE }), object = objectWork({ object: OBJECT }), MARK = markOf(bareWork(scene));
const BOTH = [['scene', scene, SCENE], ['object', object, OBJECT]];
const fileOf = (source, more = {}) => ({ ...JSON.parse(writeDraft({ name: 'Tower', was: MARK, source })), ...more });
const readIn = file => readDraft(JSON.stringify(file)), CLOSED = { name: null, was: null, source: null, locked: true };
// The source with a change in its scene or its object. (Its id stands beside that, too.)
const having = (source, change) => { const its = structuredClone(source); change(its[its.plan]); return { ...its, id: its[its.plan].id }; };

test('it is of version 3, and comes out as it went in', () => {
  assert.deepEqual(scene, { plan: 'scene', by: 1, for: WHOSE, id: SCENE.id, scene: (({ name, ...its }) => its)(SCENE) });
  assert.deepEqual(object, { plan: 'object', by: 1, for: 'everyone', id: OBJECT.id, object: (({ name, ...its }) => its)(OBJECT) });
  for (const [kind, source] of [...BOTH, ['scene', sceneWork({ for: MADE, scene: SCENE })]]) for (const [name, was] of [[null, null], ['Tower', MARK]]) {
    const text = writeDraft({ name, was, source });
    assert.deepEqual(readDraft(text), { kind, name, was, source });
    assert.equal(writeDraft(readDraft(text)), text);
    assert.deepEqual(Object.entries(JSON.parse(text)).slice(0, 4), [['format', 'companion-draft'], ['version', 3], ['name', name], ['was', was]]);
    assert.ok(WORKS.includes(kind));
  }
});

test('for the way to the deleted ones it can say that it went along', () => {
  for (const [kind, source] of BOTH) {
    const text = writeDraft({ name: 'Tower', was: MARK, source, wentAlong: true });
    assert.deepEqual(readDraft(text), { kind, name: 'Tower', was: MARK, source, wentAlong: true });
    assert.equal(writeDraft({ ...readDraft(text), wentAlong: false }), writeDraft({ name: 'Tower', was: MARK, source }));
  }
});

test('it needn\'t have a name, and there can be pictures with nothing on them. A kept one can\'t have either', () => {
  const blank = ({ pictures }) => { pictures[0].art = pictures[0].art.map(row => '.'.repeat(row.length)); };
  const empties = [having(object, blank), having(scene, ({ rows }) => blank(rows.find(({ is }) => is === 'thing'))), having(scene, ({ rows }) => { const self = rows.find(({ is }) => is === 'self'); blank(self.front ?? self.side); })];
  for (const source of empties) {
    const text = writeDraft({ source }), { kind } = readDraft(text), named = { ...source[kind], name: 'Tower' };
    assert.deepEqual(readDraft(text), { kind, name: null, was: null, source });
    assert.equal(readKept(kind === 'scene' ? writeScene({ for: source.for, scene: named }) : writeObject({ object: named })).problem, 'refused');
    assert.notEqual(markOf(bareWork(source)), markOf(bareWork(kind === 'scene' ? scene : object)));
  }
  for (const [kind, source] of BOTH) assert.equal(readKept(kind === 'scene' ? writeScene(source) : writeObject(source)).problem, 'refused', 'without a name');
  // (No rows at all are no picture.)
  assert.equal(readIn(fileOf(having(object, its => { its.pictures[0].art = []; }))).locked, true);
});

test('a name in it is mended and locks nothing, like those of a kept one', () => {
  const thing = ({ rows }) => rows.find(({ is }) => is === 'thing');
  for (const name of ['', ' Tower ', 'Tow\u202eer', 'x'.repeat(40)]) {
    const { locked, source } = readIn(fileOf(having(scene, its => { its.name = name; thing(its).name = name; })));
    assert.deepEqual([locked, source.scene.name, thing(source.scene).name], [undefined, ...Array(2).fill(sceneParts({ for: WHOSE, scene: { ...SCENE, name } }).scene.name)], JSON.stringify(name));
  }
  for (const [, source] of BOTH) for (const name of [null, 5, ['Tower']]) assert.equal(readIn(fileOf(having(source, its => { its.name = name; }))).locked, true);
  assert.equal(readIn(fileOf(having(scene, its => { delete thing(its).name; }))).locked, true, 'a thing in it always has one');
});

test('anything in it that isn\'t known locks it: it says what it is and what it\'s called, and nothing of it is changed', () => {
  for (const [kind, source] of BOTH) {
    const locked = (file, read = null, name = 'Tower') => assert.deepEqual(readIn(file), { kind, name, was: null, source: read, locked: true }, JSON.stringify(file).slice(-200));
    locked(fileOf(source, { mood: 'happy' }), source);
    locked(fileOf(source, { was: 5 }), source);
    locked(fileOf(source, { name: 5 }), source, null);
    for (const more of [{ later: 1 }, { format: 'x' }, { version: 1 }, { enablePointer: true }, { fromPicture: true }, { for: 'Not one' }, { for: null }]) locked(fileOf({ ...source, ...more }));
    locked(fileOf(having(source, its => { its.later = 1; })));
    locked(fileOf(having(source, its => { its.id = 'candle'; })));
    locked(fileOf({ ...source, for: kind === 'scene' ? 'everyone' : 'bit' }));
  }
  // The limits are those of a kept one.
  const full = sceneWork(fullScene());
  assert.equal(readDraft(writeDraft({ source: full })).locked, undefined);
  for (const change of [its => { its.times = 21; }, its => { its.rows = Array(25).fill(its.rows[0]); }, its => { its.rows = its.rows.filter(({ is }) => is === 'thing'); }]) assert.equal(readIn(fileOf(having(scene, change))).locked, true);
});

test('all else of version 3 is a newer version\'s, and neither kind is of version 1 or 2', () => {
  for (const [kind, source] of BOTH) {
    for (const by of [2, 0, '1', null, undefined]) assert.deepEqual(readIn(fileOf({ ...source, by })), CLOSED, `by ${by}`);
    assert.deepEqual(readIn(fileOf(source, { version: 4 })), CLOSED);
    assert.deepEqual(readIn(fileOf(source, { version: 2 })), CLOSED);
    assert.deepEqual(readIn(fileOf(source, { format: 'companion-sketch' })), CLOSED);
    assert.deepEqual(readIn(fileOf(source, { version: 1 })), { ...CLOSED, name: 'Tower' }, 'as ever: a drawing nobody can read');
    assert.equal(readIn(fileOf(source, { version: 0 })).problem, 'damaged');
    assert.equal(readDraft(JSON.stringify(fileOf(source)).slice(0, -5)).problem, 'damaged');
  }
  for (const its of [fileOf(scene), fileOf(object)]) for (const plan of ['free', 'animation', 'skin', 'hat', 'color', 'later', '', null, ['scene'], { toString: 0 }]) assert.deepEqual(readIn({ ...its, source: { ...its.source, plan } }), CLOSED, String(JSON.stringify(plan)));
  for (const source of [null, 5, 'scene', []]) assert.deepEqual(readIn(fileOf(scene, { source })), CLOSED);
});

test('its id stands beside it and in it. With two of them, or without one, it\'s damaged. But what is unknown is said first, however deep it goes', () => {
  const deep = JSON.parse('['.repeat(70) + ']'.repeat(70));
  for (const [kind, source] of BOTH) {
    const { id, ...without } = source, { id: inside, ...rest } = source[kind];
    assert.equal(id, inside);
    const broken = [{ ...source, id: MADE }, { ...source, id: null }, without, { ...source, [kind]: rest }, { ...source, [kind]: null }, { ...source, [kind]: [] }, { ...source, id: 5, [kind]: { ...rest, id: 5 } }];
    for (const one of broken) {
      assert.deepEqual(readIn(fileOf(one)), { problem: 'damaged' }, JSON.stringify(one).slice(0, 120));
      for (const file of [fileOf({ ...one, later: 1 }), fileOf(one, { later: 1 }), fileOf(one, { name: 5 }), fileOf({ ...one, deep }), fileOf({ ...one, by: 2 }), fileOf(one, { version: 4 })]) assert.equal(readIn(file).locked, true);
    }
    for (const file of [fileOf({ ...source, deep }), fileOf(source, { deep }), fileOf({ ...source, [kind]: { ...source[kind], deep } }), fileOf({ ...source, by: 2, deep }), fileOf(source, { version: 4, deep })]) {
      const { locked, problem } = readIn(file);
      assert.deepEqual([locked, problem], [true, undefined]);
    }
  }
});

test('a deeply nested duplicate name locks a scene or object draft', () => {
  const nested = '['.repeat(70) + '0' + ']'.repeat(70);
  for (const [, source] of BOTH) {
    const text = JSON.stringify(fileOf(source)).replace('{', `{"name":${nested},`);
    assert.deepEqual(readDraft(text), CLOSED);
  }
});

test('one that can\'t be opened still says what it\'s called and whose it is', () => {
  const label = (source, more) => problemLabel(JSON.stringify(fileOf(source, more)));
  assert.deepEqual(label(scene, { later: 1 }), { name: 'Tower', companion: WHOSE });
  assert.deepEqual(label({ ...scene, for: MADE, by: 2 }), { name: 'Tower', companion: MADE });
  assert.deepEqual(label(scene, { name: null, version: 4 }), { name: null, companion: WHOSE });
  for (const whose of ['everyone', 'Not one', 5, null]) assert.deepEqual(label({ ...scene, for: whose }), { name: 'Tower' });
  assert.deepEqual(label(object, { later: 1 }), { name: 'Tower' });
});

test('another name, another id and the switch make no other work of it. One square does, and so does what a thing is called', () => {
  const mark = source => markOf(bareWork(source)), self = ({ rows }) => rows.find(({ is }) => is === 'self');
  for (const [kind, source, thing] of BOTH) {
    for (const change of [its => { its.name = 'Another'; }, its => { its.id = MADE; }, ...(kind === 'scene' ? [its => { its.off = true; }] : [])]) assert.equal(mark(having(source, change)), mark(source));
    assert.equal(mark(KINDS[`companion-${kind}`].work({ for: WHOSE, [kind]: { ...thing, name: 'Another', ...(kind === 'scene' && { off: true }) } })), mark(source), 'also of a kept one');
    const painted = having(source, its => { const { art } = (its.pictures ?? its.rows.find(({ is }) => is === 'thing').pictures)[0], r = art.findIndex(row => /[^.]/.test(row)); art[r] = art[r].replace(/[^.]/, '.'); });
    assert.notEqual(mark(painted), mark(source));
  }
  for (const change of [its => { its.times = 3; }, its => { its.rows[0].name = 'Other thing'; }, its => { self(its).steps[0].ms += 1; }, its => { its.rows.reverse(); }]) assert.notEqual(mark(having(scene, change)), mark(scene));
});

test('it belongs to its companion\'s list, but stays when that is deleted', () => {
  const its = sceneWork({ for: MADE, scene: SCENE });
  assert.deepEqual([listOfWork(its), goesWith(its), listOfWork(object), goesWith(object)], [MADE, null, 'everyone', null]);
  const skin = { plan: 'skin', by: 1, for: MADE, id: 'my-000000000002', skin: {} };
  assert.deepEqual([listOfWork(skin), goesWith(skin), goesWith({ plan: 'free' }), goesWith(null)], [MADE, MADE, null, null]);
});

test('made-up ones come out as they went in, and one as long as a draft may be isn\'t locked', () => {
  let count = 0;
  for (let n = 0; n < 300; n++) {
    const file = madeUpScene(n);
    if (!sceneParts(file)) continue;                           // (too much at once in it: no kept one can be like that, either)
    count++;
    const source = sceneWork(file), text = writeDraft({ source });
    assert.deepEqual(readDraft(text).source, JSON.parse(JSON.stringify(source)), `scene ${n}`);
    assert.equal(writeDraft(readDraft(text)), text);
  }
  assert.ok(count > 200, `${count}`);
  const long = writeDraft({ source: sceneWork(fullScene()) });
  assert.ok(!isTooLong(long), `${bytesIn(long)} bytes`);
});

test(`${FILES} damaged ones: nothing throws, and what isn't locked says the same when it's written again`, () => {
  const random = randomFrom(seedOf('unfinished scenes')), pick = list => list[Math.floor(random() * list.length)], VALUES = [null, true, false, 0, -1, 1, 2, 3, 80, 1e9, '', 'a', 'my-000000000009', 'scene', [], {}, [[]], ['..'], ['.a']];
  const texts = BOTH.map(([, source]) => JSON.stringify(fileOf(source)));
  const counts = { open: 0, locked: 0, damaged: 0 };
  for (let n = 0; n < FILES; n++) {
    let text = texts[n % 2];
    if (random() < 0.3) { const at = Math.floor(random() * text.length); text = text.slice(0, at) + pick(['', '"', '0', '{', ']', 'a', '9']) + text.slice(at + Math.floor(random() * 3)); } else {
      const file = JSON.parse(text);
      for (let times = 1 + Math.floor(random() * 2); times--;) {
        let at = file;
        for (;;) { const keys = Object.keys(at), key = pick(keys); if (at[key] && typeof at[key] === 'object' && Object.keys(at[key]).length && random() < 0.85) { at = at[key]; continue; } if (random() < 0.2) delete at[key]; else at[random() < 0.1 ? 'later' : key] = structuredClone(pick(VALUES)); break; }
        if (!Object.keys(file).length) break;
      }
      text = JSON.stringify(file);
    }
    const got = readDraft(text);
    counts[got.problem ?? (got.locked ? 'locked' : 'open')]++;
    if (got.problem || got.locked) continue;
    const again = JSON.parse(writeDraft(got)), file = JSON.parse(text), named = one => JSON.stringify(inOrder({ name: null, was: null, ...one })).replace(/"name":"(?:[^"\\]|\\.)*"/g, '"name":""');
    assert.equal(named(again), named(file), text.slice(0, 300));
  }
  for (const [what, count] of Object.entries(counts)) assert.ok(count > FILES / 200, `${what}: ${count}`);
});
