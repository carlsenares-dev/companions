// "Delete" on a line under "Couldn't be opened" in the desktop app's settings window, asked from outside: the window asks for exactly
// the file on that line, says that it's gone only when the app says so, and every window shows what is there then. The app's own side is
// only played here: a folder for each of the two kinds, and a fingerprint of each file that changes with it.
//   node --test desktop/tests/delete-outside.test.mjs
import { broken, deletes, DRAFT_KINDS, EVERY, good, idOf, isDraft, KINDS, settled, statesOf, windowOf } from '../../tools/lib/broken-files.mjs';   // (first: it brings what the engine needs of a page)
import assert from 'node:assert/strict';
import test from 'node:test';
import { createMadeHost } from '../app/made-host.js';
import { readDraft, readKept } from '../../engine/made-file.js';

const DELETE = 'Delete', YES = 'Delete for good', CANCEL = 'Cancel', NEW = 'Mark new', turn = () => new Promise(done => setImmediate(done));

// An app with these files: { made: { name: text }, drafts: { name: text } }. A name is an id with .json, or what it was called when it was put aside.
// app.write(what, name, text): another program writes it there, or takes it away (null). app.start(): from here on it knows the folders as they are then.
function appWith(files) {
  let written = 0;
  const folder = texts => new Map(Object.entries(texts).map(([name, text]) => [name, { text, stamp: `${text.length}:${++written}` }]));
  const app = { made: folder(files.made ?? {}), drafts: folder(files.drafts ?? {}), asked: [], windows: [], answers: null, now: null,
    write(what, name, text) { if (text === null) app[what].delete(name); else app[what].set(name, { text, stamp: `${text.length}:${++written}` }); },
    texts: () => new Map(['made', 'drafts'].flatMap(what => [...app[what]].map(([name, { text }]) => [`${what} ${name}`, text]))) };
  const idIn = name => name.slice(0, 15), isGood = { made: text => !['damaged', 'newer', 'too-big'].includes(readKept(text).problem), drafts: text => { const { problem, locked } = readDraft(text); return !problem && !locked; } };
  const troubleOf = { made: text => readKept(text).problem, drafts: text => (readDraft(text).problem === 'damaged' ? 'damaged' : 'newer') };
  function start() {
    const run = {};
    for (const what of ['made', 'drafts']) {
      const loaded = new Map(), store = run[what] = { rev: 0, loaded, problems: [] };
      for (const [name, { text, stamp }] of app[what]) {
        if (isGood[what](text) && name === `${idIn(name)}.json`) loaded.set(idIn(name), { rev: ++store.rev, text });
        else store.problems.push({ id: idIn(name), problem: troubleOf[what](text) ?? 'damaged', file: name, stamp });
      }
    }
    app.now = run;
    return run;
  }
  const isNumber = n => Number.isSafeInteger(n) && n >= 0, isTextOrNone = one => one === undefined || one === null || typeof one === 'string';
  function erase(what, { id, on, entry }) {
    const store = app.now[what], file = app[what].get(entry.file), its = store.loaded.get(id), changed = () => { throw { code: 'changed', message: 'It is another one now.', now: { id, rev: its?.rev ?? 0, text: its?.text ?? null } }; };
    if (!file) changed();
    if (entry.stamp !== null && entry.stamp !== undefined ? entry.stamp !== file.stamp : !its || its.rev !== on || its.text !== file.text || entry.file !== `${id}.json`) changed();
    app[what].delete(entry.file);
    const rev = ++store.rev, isLoaded = !!its && entry.file === `${id}.json`;
    if (isLoaded) store.loaded.delete(id);
    store.problems = store.problems.filter(one => one.file !== entry.file);
    const events = [{ type: 'fileProblems', draft: what === 'drafts', rev, problems: structuredClone(store.problems) }];
    if (isLoaded) events.push({ type: what === 'made' ? 'madeRemoved' : 'draftRemoved', id, rev });
    for (const { host } of app.windows) for (const event of events) host.hear(event);
    return { id, rev, text: null };
  }
  async function invoke(command, args) {
    app.asked.push([command, args]);
    const { id, on, entry } = args;
    // (What the app takes: a name and a fingerprint are texts, a number is a whole one.)
    assert.ok(typeof id === 'string' && (command === 'draft_delete' ? on === null || on === undefined || isNumber(on) : isNumber(on)), `${command}: ${JSON.stringify(args)}`);
    if (entry !== undefined && entry !== null) assert.ok(typeof entry.file === 'string' && isTextOrNone(entry.stamp), `${command}: ${JSON.stringify(args)}`);
    if (app.answers) return app.answers(command, args, () => erase(command === 'made_delete' ? 'made' : 'drafts', args));
    if (!['made_delete', 'draft_delete'].includes(command) || !entry) throw { code: 'not-allowed', message: `nobody has asked for ${command} here` };
    return erase(command === 'made_delete' ? 'made' : 'drafts', args);
  }
  return Object.assign(app, { start, async open(t) {
    const run = app.now ?? start(), listed = what => ({ rev: run[what].rev, files: [...run[what].loaded].map(([id, one]) => ({ id, ...one })) });
    const host = createMadeHost({ made: listed('made'), drafts: listed('drafts'), madeProblems: structuredClone(run.made.problems), draftProblems: structuredClone(run.drafts.problems), invoke });
    app.windows.push({ host });
    const window = await windowOf(t, null, host), lineFor = (id, of = null) => window.lines().find(({ key }) => key.includes(id) && (!of || key.startsWith(`problem:${of}:`)));
    return Object.assign(window, { lineFor });
  } });
}
const whatOf = kind => (isDraft(kind) ? 'drafts' : 'made');
const ofLine = kind => (isDraft(kind) ? 'draft' : 'made');
// Where a file of this kind lies: a damaged drawing was put aside under another name.
const nameOf = (state, kind, id) => (isDraft(kind) && ['damaged', 'nested'].includes(state) ? `${id}.json.damaged` : `${id}.json`);
const everyFile = () => { const files = { made: {}, drafts: {} }; for (const [n, [state, kind]] of EVERY.entries()) files[whatOf(kind)][nameOf(state, kind, idOf(n + 1))] = broken(state, kind, idOf(n + 1), `Mark ${n + 1}.`); return files; };

test('every line has a Delete that asks first, and then exactly that file goes, in this window and in the other one, and after a start', async t => {
  const files = everyFile();
  files.made[`${idOf(90)}.json`] = good('companion', idOf(90), 'Whole');
  files.drafts[`${idOf(91)}.json`] = good('drawing draft', idOf(91), 'Drawing');
  const app = appWith(files), window = await app.open(t), other = await app.open(t);
  assert.deepEqual([window.lines().length, other.lines().length], [EVERY.length, EVERY.length]);
  for (const [n, [state, kind]] of EVERY.entries()) {
    const id = idOf(n + 1), what = `${state} ${kind}`, before = app.texts(), asked = app.asked.length;
    await window.press(window.lineFor(id), DELETE);
    assert.deepEqual([app.texts(), app.asked.length, window.lineFor(id).buttons], [before, asked, [YES, CANCEL]], `${what}: it only asks`);
    await window.press(window.lineFor(id), CANCEL);
    await window.press(window.lineFor(id), DELETE);
    await window.press(window.lineFor(id), YES);
    await settled();
    assert.equal(app.asked.length, asked + 1, `${what}: the app is asked once`);
    assert.deepEqual([app.asked.at(-1)[0], app.asked.at(-1)[1].entry.file], [isDraft(kind) ? 'draft_delete' : 'made_delete', nameOf(state, kind, id)], what);
    assert.equal(before.delete(`${whatOf(kind)} ${nameOf(state, kind, id)}`), true);
    assert.deepEqual(app.texts(), before, `${what}: that one, and no other`);
    for (const one of [window, other]) assert.deepEqual([one.lineFor(id), one.lines().length], [undefined, EVERY.length - n - 1], `${what}: both windows show it`);
  }
  assert.deepEqual([...app.texts().values()], [good('companion', idOf(90), 'Whole'), good('drawing draft', idOf(91), 'Drawing')]);
  app.start();
  assert.deepEqual((await app.open(t)).lines(), []);
});

test('another file is there by now: nothing goes, and what this window says next is about the file it was asked about, never about the new one', async t => {
  for (const [state, kind] of EVERY) for (const text of [good(kind, idOf(1), NEW), broken('damaged', kind, idOf(1), NEW), null]) {
    const name = nameOf(state, kind, idOf(1)), app = appWith({ [whatOf(kind)]: { [name]: broken(state, kind, idOf(1), 'Mark 1') }, made: { ...(!isDraft(kind) && { [name]: broken(state, kind, idOf(1), 'Mark 1') }), [`${idOf(2)}.json`]: broken('damaged', 'hat', idOf(2), 'Mark 2') } });
    const window = await app.open(t), what = `${state} ${kind}`;
    await window.press(window.lineFor(idOf(1)), DELETE);
    app.write(whatOf(kind), name, text);
    const before = app.texts();
    await window.press(window.lineFor(idOf(1)), YES);
    await settled();
    assert.deepEqual(app.texts(), before, `${what}: nothing went`);
    // Pressed once more, as somebody would who sees the line still standing there.
    for (const words of [DELETE, YES]) { const line = window.lineFor(idOf(1)); if (line?.buttons.includes(words)) await window.press(line, words); }
    await settled();
    assert.deepEqual(app.texts(), before, `${what}: nor with the next press`);
    assert.ok(window.lineFor(idOf(2)), `${what}: the other line stands`);
  }
});

test('gone only when the app says so: no answer, another answer or an error leaves the line, and it can be pressed again', async t => {
  for (const kind of [...KINDS, ...DRAFT_KINDS]) {
    const id = idOf(1), name = nameOf('newer', kind, id), app = appWith({ [whatOf(kind)]: { [name]: broken('newer', kind, id, 'Mark 1') } }), window = await app.open(t);
    const store = isDraft(kind) ? window.kept.drafts : window.kept, press = async () => { for (const words of [DELETE, YES]) if (window.lineFor(id).buttons.includes(words)) await window.press(window.lineFor(id), words); await settled(); };
    for (const answer of [() => null, () => undefined, () => true, () => false, () => ({}), () => ({ id: idOf(2), rev: 9, text: null }), () => ({ id, rev: 9, text: 'still there' }), () => { throw { code: 'write-failed', message: 'no' }; }, () => { throw 'invalid args'; }, () => { throw new Error('no app'); }]) {
      app.answers = answer;
      assert.notEqual(await store.problemEntry(store.problems()[0]).remove().catch(() => 'refused'), true, `${kind}: ${answer}`);
      await press();
      assert.ok(window.lineFor(id), `${kind}: ${answer}`);
    }
    app.answers = null;
    await press();
    assert.deepEqual([window.lineFor(id), app.texts().size], [undefined, 0], `${kind}: and then it goes`);
  }
});

test('a file the app has loaded and the page can’t open: it goes by its name and its number, not by its id alone', async t => {
  for (const kind of KINDS) {
    const id = idOf(3), text = broken('refused', kind, id, 'Mark 1'), files = { made: { [`${idOf(1)}.json`]: good('hat', idOf(1), 'A hat'), [`${id}.json`]: text }, drafts: { [`${id}.json`]: good('drawing draft', id, 'Same id') } };
    const app = appWith(files), window = await app.open(t), other = await app.open(t);
    for (const words of [DELETE, YES]) await window.press(window.lineFor(id), words);
    await settled();
    const [[command, args]] = app.asked;
    assert.deepEqual([command, args.id, args.on, args.entry.file], ['made_delete', id, 2, `${id}.json`], kind);
    assert.deepEqual([...app.texts().values()], [good('hat', idOf(1), 'A hat'), good('drawing draft', id, 'Same id')], kind);
    assert.deepEqual([window.lines(), other.lines()], [[], []], kind);
  }
});

test('the same id in both folders: each line asks for its own', async t => {
  for (const isDrawing of [false, true]) {
    const id = idOf(1), app = appWith({ made: { [`${id}.json`]: broken('newer', 'companion', id, 'Companion') }, drafts: { [`${id}.json`]: broken('newer', 'drawing draft', id, 'Drawing'), [`${id}.json.damaged`]: broken('damaged', 'drawing draft', id, 'Copy') } });
    const window = await app.open(t), of = isDrawing ? 'draft' : 'made', mine = () => window.lines().find(({ key, text }) => key.startsWith(`problem:${of}:`) && !text.includes('damaged'));
    assert.equal(window.lines().length, 3);
    for (const words of [DELETE, YES]) await window.press(mine(), words);
    await settled();
    assert.deepEqual([[...app.texts().keys()], window.lines().length], [[isDrawing ? `made ${id}.json` : `drafts ${id}.json`, `drafts ${id}.json.damaged`], 2]);
  }
});

test('what the app tells of its files comes late or in another order: an older list never brings a line back', async t => {
  for (const [isDrawing, state, kind] of [[false, 'newer', 'hat'], [true, 'newer', 'drawing draft']]) {
    const id = idOf(1), what = whatOf(kind), app = appWith({ [what]: { [`${id}.json`]: broken(state, kind, id, 'Mark 1'), [`${idOf(2)}.json`]: broken(state, kind, idOf(2), 'Mark 2') } }), window = await app.open(t), [{ host }] = app.windows;
    const older = { type: 'fileProblems', draft: isDrawing, rev: 1, problems: structuredClone(app.now[what].problems) };
    app.now[what].rev = 5;
    for (const words of [DELETE, YES]) await window.press(window.lineFor(id), words);
    await settled();
    host.hear(older);
    await settled();
    assert.deepEqual([window.lineFor(id), window.lines().length], [undefined, 1], kind);
    // The other folder's numbers are its own: a high one of that says nothing of this one.
    host.hear({ type: 'fileProblems', draft: !isDrawing, rev: 90, problems: [] });
    host.hear({ type: 'fileProblems', draft: isDrawing, rev: 7, problems: [] });
    await settled();
    assert.deepEqual(window.lines(), [], kind);
  }
});

test('a window that closes waits for a delete that is under way, and other files are asked for meanwhile', async t => {
  const app = appWith({ made: { [`${idOf(1)}.json`]: broken('newer', 'hat', idOf(1), 'Mark 1'), [`${idOf(2)}.json`]: broken('damaged', 'skin', idOf(2), 'Mark 2') } }), { kept: host } = await app.open(t), waits = [];
  app.answers = (command, args, go) => new Promise((ok, no) => waits.push(() => { try { ok(go()); } catch (error) { no(error); } }));
  const [first, second] = host.problems().map(row => deletes(host.problemEntry(row)));
  await turn();
  assert.equal(waits.length, 2);
  let isSettled = false;
  const all = host.settled().then(() => { isSettled = true; });
  waits[1]();
  assert.equal(await second, true);
  await turn();
  assert.equal(isSettled, false);
  waits[0]();
  await all;
  assert.deepEqual([await first, app.texts().size, host.problems()], [true, 0, []]);
});

test('a folder that couldn’t be read as a whole has a line without a Delete', async t => {
  const host = createMadeHost({ made: { rev: 0, files: [] }, madeProblems: [{ problem: 'unreadable' }], draftProblems: [{ problem: 'unreadable' }], invoke: async () => assert.fail('nothing is asked for') });
  const window = await windowOf(t, null, host);
  assert.deepEqual(window.lines().map(({ buttons }) => buttons), [[], []]);
});

test('every kind of trouble the app names gets a Delete', async t => {
  for (const kind of [...KINDS, ...DRAFT_KINDS]) for (const state of statesOf(kind)) {
    const app = appWith({ [whatOf(kind)]: { [nameOf(state, kind, idOf(1))]: broken(state, kind, idOf(1), 'Mark 1') } }), window = await app.open(t);
    assert.deepEqual(window.lineFor(idOf(1), ofLine(kind)).buttons, [DELETE], `${state} ${kind}`);
  }
});
