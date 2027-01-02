import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import './live-runtime.mjs';                                  // (what the engine needs of a page while it loads)
import * as madeFile from '../engine/made-file.js';
import { build } from '../maker/plans/player.js';
import { normalize, readSkin } from '../maker/skin/index.js';
import { createKept } from '../preview/kept.js';
import { bindMade } from '../runtime/made.js';
import { TEST_SKINS } from './skin/test-skins.mjs';

const FILE = 256 * 1024, COUNT = 2000, TOTAL = 16 * 1024 * 1024;
const id = slot => `my-${String(slot).padStart(12, '0')}`;
const key = slot => `made.${id(slot)}`;
const change = (slot, rev, text) => ({ id: id(slot), rev, text });
const SKIN = '{"format":"companion-skin","version":1}';
const ANIMATION = '{"format":"companion-animation","version":1}';
const UNKNOWN = '{"format":"companion-story","version":1}';
const LATER = '{"format":"companion","version":2}';
const draft = note => JSON.stringify({ format: 'companion', version: 1, note });
const base = build(readSkin(normalize(TEST_SKINS.courier.draw()), { eyes: 'none' })).design;
const companion = (slot, name = 'Saved draft') =>
  madeFile.writeMade({ design: { ...base, id: id(slot), name } });

function sized(bytes, text = companion(0)) {
  const end = '"}', start = text.slice(0, -1) + ',"notes":"';
  const padding = bytes - Buffer.byteLength(start + end);
  assert.ok(padding >= 0);
  const full = start + 'é界🦊'.repeat(Math.floor(padding / 9)) + ' '.repeat(padding % 9) + end;
  assert.equal(Buffer.byteLength(full), bytes);
  return full;
}

test('the kinds table and byte limits are available before any file is read', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(madeFile.KINDS).map(([kind, { version, onScreen }]) => [kind, { version, onScreen }])), {
    companion: { version: 1, onScreen: true },
    'companion-skin': { version: 1, onScreen: false },
    'companion-animation': { version: 1, onScreen: false },
    'companion-hat': { version: 1, onScreen: false },
    'companion-color': { version: 1, onScreen: false },
    'companion-block': { version: 1, onScreen: false },
    'companion-object': { version: 1, onScreen: false },
    'companion-scene': { version: 1, onScreen: false },
  });
  assert.deepEqual(madeFile.LIMITS, { file: FILE, count: COUNT, together: TOTAL });
  assert.equal(madeFile.bytesIn('é界🦊'), 9);
});

test('readMade counts bytes, including two-, three- and four-byte letters', () => {
  for (const bytes of [FILE - 1, FILE, FILE + 1]) {
    const text = sized(bytes);
    assert.ok(text.length < FILE);
    const read = madeFile.readMade(text, { id: id(0) });
    if (bytes <= FILE) assert.equal(read.design?.name, 'Saved draft');
    else assert.equal(read.problem, 'damaged');
  }
});

test('readMade reads equivalent number spellings and escaped format names', () => {
  const text = companion(0);
  for (const number of ['1', '1.0', '1e0', '1E+00', '10e-1', '0.1e+1', '1.00000000000000001']) {
    const escaped = text.replace('"version":1', `"versio\\u006e":${number}`)
      .replace('"companion"', '"comp\\u0061nion"');
    assert.equal(madeFile.readMade(escaped).design?.id, id(0), number);
  }
  for (const [problem, spellings] of [
    ['newer', ['2', '2.0', '20e-1', '1e400']],
    ['damaged', ['-1e400', '0', '-0', '1e-400', '1.5', '"1"', 'true', 'false', 'null', '[]', '{}', '01', '+1']],
  ]) {
    for (const number of spellings) {
      assert.equal(madeFile.readMade(text.replace('"version":1', `"version":${number}`)).problem, problem, number);
    }
  }
  for (const damaged of ['', '\uFEFF' + text, 'false', '[]', '{}']) {
    assert.equal(madeFile.readMade(damaged).problem, 'damaged');
  }
});

function deferred() {
  let reply, refuse;
  const promise = new Promise((resolve, reject) => { reply = resolve; refuse = reject; });
  return { promise, reply, refuse };
}

function binding(t) {
  const all = Object.create(null), calls = [], writes = [];
  const runtime = {
    inspect: { all },
    on() {},
    addDesign(design) { all[design.id] = { design }; writes.push(['add', design.id]); },
    replaceDesign(id, design) { all[id] = { design }; writes.push(['replace', id]); },
    removeDesign(id) { if (all[id]) { delete all[id]; writes.push(['remove', id]); } },
  };
  const initial = deferred();
  let listener;
  const request = method => (...args) => {
    const answer = deferred();
    calls.push({ method, args, ...answer });
    return answer.promise;
  };
  const host = {
    list: () => initial.promise,
    subscribe(fn) { listener = fn; return () => { listener = undefined; }; },
    save: request('save'), remove: request('remove'), restore: request('restore'),
  };
  const made = bindMade(runtime, host);
  t.after(() => made.stop());
  return { made, initial, all, calls, writes, event: entry => listener?.(entry) };
}

test('a late list and repeated events cannot revive a file or displace newer bytes', async t => {
  const { made, initial, all, writes, event } = binding(t);
  const old = change(0, 1, companion(0, 'Before delete'));
  const gone = change(0, 3, null);
  const newer = change(1, 4, companion(1, 'Latest'));
  event(gone);
  event(newer);
  initial.reply({ rev: 2, files: [old] });
  await made.ready;
  event(old);
  event(gone);
  event(newer);
  await Promise.all([made.settled(id(0)), made.settled(id(1))]);
  assert.deepEqual(made.all(), [id(1)]);
  assert.equal(made.rev(id(0)), gone.rev);
  assert.equal(made.kept(id(1)).text, newer.text);
  assert.equal(all[id(1)].design.name, 'Latest');
  assert.deepEqual(writes, [['add', id(1)]]);
});

test('a late save answer, a stale refusal, and a missing answer leave newer events in force', async t => {
  const { made, initial, all, calls, event } = binding(t);
  initial.reply({ rev: 1, files: [change(0, 1, companion(0))] });
  await made.ready;

  const first = change(0, 2, companion(0, 'First edit'));
  const second = change(0, 3, companion(0, 'Second edit'));
  const slow = made.save(id(0), first.text, 1);
  const fast = made.save(id(0), second.text, 2);
  assert.deepEqual(calls.map(call => call.args), [[id(0), first.text, 1], [id(0), second.text, 2]]);
  calls[1].reply(second);
  assert.equal(await fast, 3);
  calls[0].reply(first);
  calls[0].reply(second);
  event(first);
  assert.equal(await slow, 2);
  assert.equal(made.kept(id(0)).text, second.text);
  assert.equal(all[id(0)].design.name, 'Second edit');

  const pending = made.remove(id(0));
  const settled = pending.then(() => 'answered', () => 'answered');
  const stale = made.remove(id(0), first.rev);
  assert.deepEqual(calls.slice(2).map(call => call.args), [[id(0), second.rev], [id(0), first.rev]]);
  const gone = change(0, 4, null);
  event(gone);
  calls[3].refuse(Object.assign(new Error('changed'), { code: 'changed', now: second }));
  await assert.rejects(stale, { code: 'changed' });
  assert.equal(await Promise.race([settled, setImmediate('waiting')]), 'waiting');
  assert.equal(made.rev(id(0)), gone.rev);
  assert.equal(all[id(0)], undefined);
  const undo = made.restore(id(0), gone.rev);
  assert.deepEqual(calls[4].args, [id(0), gone.rev]);
  const back = change(0, 5, second.text);
  event(back);
  calls[4].reply(back);
  assert.equal(await undo, back.rev);
  assert.equal(made.kept(id(0)).text, second.text);
});

test('files that can\'t be used are named, whatever their kind, and an unusable companion can be deleted by its reported revision', async t => {
  const { made, initial, all, calls, event } = binding(t);
  const broken = change(4, 5, '{"format":"companion","version":1,"design":[]}');
  initial.reply({ rev: 5, files: [
    change(0, 1, SKIN), change(1, 2, ANIMATION), change(2, 3, UNKNOWN),
    change(3, 4, LATER), broken,
  ] });
  await made.ready;
  assert.deepEqual(made.all(), []);
  assert.deepEqual(Object.keys(all), []);
  const others = [
    { id: id(0), rev: 1, problem: 'refused', kind: 'companion-skin' },
    { id: id(1), rev: 2, problem: 'refused', kind: 'companion-animation' },
    { id: id(2), rev: 3, problem: 'newer', kind: 'companion-story' },
    { id: id(3), rev: 4, problem: 'newer', kind: 'companion' },
  ];
  assert.deepEqual(made.problems(), [...others, { id: broken.id, rev: broken.rev, problem: 'refused', kind: 'companion' }]);
  const remove = made.remove(broken.id, made.problems()[4].rev);
  assert.deepEqual(calls[0].args, [broken.id, broken.rev]);
  const gone = change(4, 6, null);
  calls[0].reply(gone);
  assert.equal(await remove, gone.rev);
  event(broken);
  assert.deepEqual(made.problems(), others);

  const saved = change(5, 7, companion(5));
  event(saved);
  await made.settled(saved.id);
  assert.ok(all[saved.id]);
  event(change(5, 8, SKIN));
  event(saved);
  await made.settled(saved.id);
  assert.equal(all[saved.id], undefined);
  assert.deepEqual(made.all(), []);
  assert.deepEqual(made.problems(), [...others, { id: saved.id, rev: 8, problem: 'refused', kind: 'companion-skin' }]);
});

function browser({ locked = true } = {}) {
  const values = new Map(), pages = [];
  let full = false, turn = Promise.resolve();
  const locks = locked ? {
    request(_name, job) {
      const answer = turn.then(job);
      turn = answer.catch(() => {});
      return answer;
    },
  } : null;
  function tab() {
    const page = new EventTarget();
    const publish = (key, newValue) => {
      for (const other of pages) if (other !== page) {
        other.dispatchEvent(Object.assign(new Event('storage'), { key, newValue, storageArea: other.storage }));
      }
    };
    const storage = page.storage = {
      get length() { return values.size; },
      key: index => [...values.keys()][index] ?? null,
      getItem: key => values.get(key) ?? null,
      setItem(key, text) {
        if (full) throw new DOMException('Storage is full', 'QuotaExceededError');
        if (values.get(key) === text) return;
        values.set(key, text);
        publish(key, text);
      },
      removeItem(key) { if (values.delete(key)) publish(key, null); },
    };
    pages.push(page);
    const kept = createKept({ storage, page, locks, setOnScreen() {} });
    const heard = [];
    kept.subscribe(entry => heard.push(entry));
    return { kept, heard, storage };
  }
  return { tab, values, fill: on => { full = on; } };
}

// [number, text] of a deleted one, as the storage has it.
const deletedAs = (store, slot) => store.values.get(key(slot)).match(/^-(\d+) \d+ ([\s\S]*)$/)?.slice(1);
async function refusedWithoutWriting(store, run, code) {
  const before = new Map(store.values);
  let reason;
  await assert.rejects(run, error => { reason = error; return error.code === code; });
  assert.deepEqual(store.values, before);
  return reason;
}

async function agree(tabs, entries) {
  const byId = (a, b) => a.id.localeCompare(b.id);
  for (const { kept } of tabs) {
    const { files, rev } = await kept.list();
    assert.deepEqual(files.sort(byId), [...entries].sort(byId));
    assert.ok(entries.every(file => rev >= file.rev));
  }
}

for (const locked of [true, false]) {
  test(`two tabs cannot overwrite an external edit when revision storage is full (locks: ${locked})`, async () => {
    const store = browser({ locked });
    const first = store.tab(), second = store.tab();
    const original = await first.kept.save(id(0), draft('Saved draft'), 0);
    await agree([first, second], [original]);

    const outside = draft('External draft');
    store.values.set(key(0), `${original.rev} ${outside}`);
    store.fill(true);
    for (const tab of [first, second]) {
      const staleSave = await refusedWithoutWriting(store,
        () => tab.kept.save(id(0), draft('Old edit'), original.rev), 'changed');
      const staleDelete = await refusedWithoutWriting(store,
        () => tab.kept.remove(id(0), original.rev), 'changed');
      for (const { now } of [staleSave, staleDelete]) {
        assert.equal(now?.text, outside);
        assert.ok(now.rev > original.rev);
      }
    }

    store.fill(false);
    const live = (await first.kept.list()).files[0];
    assert.equal(live.text, outside);
    assert.ok(live.rev > original.rev);
    await agree([first, second], [live]);
    const gone = await first.kept.remove(id(0), live.rev);
    assert.ok(gone.rev > live.rev);
    assert.equal(gone.text, null);
    assert.deepEqual(deletedAs(store, 0), [String(gone.rev), outside]);
    await refusedWithoutWriting(store, () => first.kept.restore(id(0), live.rev), 'changed');
    store.fill(true);
    await refusedWithoutWriting(store, () => first.kept.restore(id(0), gone.rev), 'write-failed');
    await agree([first, second], []);
    store.fill(false);
    const back = await first.kept.restore(id(0), gone.rev);
    assert.ok(back.rev > gone.rev);
    assert.equal(back.text, outside);
    assert.equal(store.values.get(key(0)), `${back.rev} ${outside}`);
    await agree([first, second, store.tab()], [back]);
  });
}

test('a second deletion retires the first Undo across two tabs', async () => {
  const store = browser(), first = store.tab(), second = store.tab();
  const original = await first.kept.save(id(0), companion(0), 0);
  const firstGone = await first.kept.remove(original.id, original.rev);
  const back = await first.kept.restore(original.id, firstGone.rev);
  const edit = await second.kept.save(back.id, companion(0, 'New draft'), back.rev);
  const secondGone = await second.kept.remove(edit.id, edit.rev);
  assert.deepEqual([original, firstGone, back, edit, secondGone].map(x => x.rev),
    [...new Set([original, firstGone, back, edit, secondGone].map(x => x.rev))].sort((a, b) => a - b));
  await refusedWithoutWriting(store, () => second.kept.restore(edit.id, firstGone.rev), 'changed');
  assert.deepEqual(deletedAs(store, 0), [String(secondGone.rev), edit.text]);
  const latest = await second.kept.restore(edit.id, secondGone.rev);
  assert.equal(latest.text, edit.text);
  await agree([first, second, store.tab()], [latest]);
});

test('browser store counts bytes at the file limit and preserves the exact saved text', async () => {
  const store = browser(), first = store.tab(), second = store.tab();
  const under = await first.kept.save(id(0), sized(FILE - 1), 0);
  const exact = await second.kept.save(id(0), sized(FILE), under.rev);
  assert.ok(exact.rev > under.rev);
  await refusedWithoutWriting(store, () => first.kept.save(id(0), sized(FILE + 1), exact.rev), 'too-big');
  await agree([first, second, store.tab()], [exact]);
});

for (const [limit, code] of [[COUNT, 'too-many'], [TOTAL / FILE, 'too-much']]) {
  test(`browser store reaches ${code} at one more and still allows Undo after making room`, async () => {
    const store = browser();
    const filling = code === 'too-many' ? SKIN : sized(FILE);
    for (let slot = 0; slot < limit - 1; slot++) store.values.set(key(slot), `${slot + 1} ${filling}`);
    const first = store.tab(), second = store.tab();
    const slot = limit - 1, spare = limit;
    const edge = await first.kept.save(id(slot), filling, 0);
    await refusedWithoutWriting(store, () => second.kept.save(id(spare), SKIN, 0), code);
    const gone = await first.kept.remove(edge.id, edge.rev);
    const other = await second.kept.save(id(spare), filling, 0);
    await refusedWithoutWriting(store, () => first.kept.restore(edge.id, gone.rev), code);
    assert.deepEqual(deletedAs(store, slot), [String(gone.rev), filling]);
    await second.kept.remove(other.id, other.rev);
    const back = await first.kept.restore(edge.id, gone.rev);
    assert.equal(back.text, filling);
    assert.equal(store.values.get(key(slot)), `${back.rev} ${filling}`);
    assert.deepEqual((await store.tab().kept.list()).files.find(file => file.id === edge.id), back);
  });
}

test('browser total accepts an exact byte sum and rejects an edit one byte above it', async () => {
  const store = browser(), filling = sized(FILE);
  const slot = TOTAL / FILE - 1;
  for (let n = 0; n < slot; n++) store.values.set(key(n), `${n + 1} ${filling}`);
  const room = 4096;
  store.values.set(key(slot), `${slot + 1} ${sized(FILE - room)}`);
  const first = store.tab(), second = store.tab();
  const under = await first.kept.save(id(slot + 1), sized(room - 1), 0);
  const exact = await second.kept.save(under.id, sized(room), under.rev);
  await refusedWithoutWriting(store, () => first.kept.save(exact.id, sized(room + 1), exact.rev), 'too-much');
  assert.deepEqual((await store.tab().kept.list()).files.find(file => file.id === exact.id), exact);
});

test('Undo never supplies a deletion number the page did not pass', async t => {
  const { made, initial, calls, event } = binding(t);
  initial.reply({ rev: 1, files: [change(0, 1, companion(0))] });
  await made.ready;
  event(change(0, 2, null));
  const result = Promise.resolve().then(() => made.restore(id(0)));
  const rejected = assert.rejects(result);
  await setImmediate();
  if (calls.length > 0) {
    assert.equal(calls[0].method, 'restore');
    assert.equal(calls[0].args[1], undefined);
    calls[0].refuse(Object.assign(new Error('Undo needs a deletion number'), { code: 'changed' }));
  }
  await rejected;
  assert.equal(made.rev(id(0)), 2);
  assert.deepEqual(made.all(), []);
});

test('other kinds and later files survive unrelated edits in both browser tabs', async () => {
  const store = browser();
  const foreign = [SKIN, ANIMATION, LATER, UNKNOWN].map((text, slot) => change(slot, slot + 1, text));
  for (const { id, rev, text } of foreign) store.values.set(`made.${id}`, `${rev} ${text}`);
  const before = new Map(store.values);
  const first = store.tab(), second = store.tab();
  const fresh = await first.kept.save(id(foreign.length), draft('First draft'), 0);
  const edited = await second.kept.save(fresh.id, draft('Second draft'), fresh.rev);
  assert.ok(edited.rev > fresh.rev);
  const gone = await first.kept.remove(edited.id, edited.rev);
  assert.ok(gone.rev > edited.rev);
  const back = await first.kept.restore(gone.id, gone.rev);
  assert.ok(back.rev > gone.rev);
  await agree([first, second, store.tab()], [...foreign, back]);
  for (const [key, text] of before) assert.equal(store.values.get(key), text);
});

test('quota refuses a save and delete without broadcasting either change', async () => {
  const store = browser();
  const first = store.tab(), second = store.tab();
  const saved = await first.kept.save(id(0), draft('Last kept edit'), 0);
  await agree([first, second], [saved]);
  const heard = [first.heard.slice(), second.heard.slice()];
  store.fill(true);
  for (const run of [
    () => first.kept.save(saved.id, draft('While full'), saved.rev),
    () => second.kept.remove(saved.id, saved.rev),
  ]) {
    const error = await refusedWithoutWriting(store, run, 'write-failed');
    assert.deepEqual(error.now, saved);
    await agree([first, second], [saved]);
  }
  assert.deepEqual([first.heard, second.heard], heard);
  store.fill(false);
  await agree([store.tab()], [saved]);
});
