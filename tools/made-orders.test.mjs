// What is kept, whatever comes first: a host's list, what it tells and its answers can come in any order and more than
// once (runtime/README.md: Where a person's own companions are kept), and two pages can change the same companion.
// The end is the same each time. With a runtime that only remembers what it was asked to show.
// node --test tools/made-orders.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './live-runtime.mjs';                                  // (what the engine needs of a page while it loads)
import { newMadeId, readMade, writeMade } from '../engine/made-file.js';
import { createMade } from '../maker/companions.js';
import { encodePng, openSkin } from '../maker/skin/index.js';
import { createKept } from '../preview/kept.js';
import { bindMade } from '../runtime/made.js';
import { STRINGS } from '../ui/strings.js';
import { TEST_SKINS } from './skin/test-skins.mjs';

const png = await encodePng(TEST_SKINS.keeper.draw()), { design, source } = await openSkin(png);
const file = (id, name) => writeMade({ design: { ...design, id, name }, source });

// refuses: the names of designs it can't show.
function pretendRuntime() {
  const all = Object.create(null), companions = new Set(), refuses = new Set();
  const show = (id, design) => { if (refuses.has(design.name)) throw new Error(`${design.name} can't be shown`); all[id] = { design }; return true; };
  return {
    inspect: { all }, refuses, on: () => () => {}, getOptions: () => ({ companions: [...companions] }), getPreference: (key, otherwise) => otherwise,
    addDesign: async design => show(design.id, design), replaceDesign: async (id, design) => show(id, design),
    removeDesign(id) { if (!all[id]) throw new Error(`no ${id}`); delete all[id]; companions.delete(id); },
    setOnScreen(id, on) { if (on && !all[id]) throw new Error(`no ${id}`); if (on) companions.add(id); else companions.delete(id); },
  };
}
const nameIn = (runtime, id) => runtime.inspect.all[id]?.design.name ?? null;

// Every order of these; the same thing twice in the list counts once per place.
function* orders(things) {
  if (!things.length) yield [];
  for (const first of new Set(things)) {
    const rest = [...things];
    rest.splice(rest.indexOf(first), 1);
    for (const order of orders(rest)) yield [first, ...order];
  }
}

// ---------- a page that only listens ----------
const id = newMadeId();
// Added, changed, deleted, brought back. (Another companion's changes have the numbers between.)
const LIFE = [{ id, rev: 2, text: file(id, 'Kim') }, { id, rev: 3, text: file(id, 'Ada') }, { id, rev: 5, text: null }, { id, rev: 8, text: file(id, 'Ada') }];
const NAMES = ['Kim', 'Ada', null, 'Ada'];

async function follow(order, listed) {
  const list = Promise.withResolvers(), runtime = pretendRuntime();
  let tell;
  const made = bindMade(runtime, { subscribe: fn => { tell = fn; return () => {}; }, list: () => list.promise });
  for (const thing of order) {
    if (thing !== 'list') { tell(thing); continue; }
    const newest = LIFE[listed - 1];
    list.resolve({ rev: newest?.rev ?? 1, files: newest?.text ? [newest] : [] });
    await made.ready;
  }
  await made.settled(id);
  return { shown: nameIn(runtime, id), kept: made.kept(id)?.text ?? null };
}
test('added, changed, deleted, brought back: every order of these and of the list, as old as it may be', async () => {
  let n = 0;
  for (let happened = 1; happened <= LIFE.length; happened++) for (let listed = 0; listed <= happened; listed++) {
    for (const order of orders([...LIFE.slice(0, happened), 'list'])) {
      assert.deepEqual(await follow(order, listed), { shown: NAMES[happened - 1], kept: LIFE[happened - 1].text }, `${order.map(c => c.rev ?? `list after ${listed}`)}`);
      n++;
    }
  }
  assert.equal(n, 2 * 2 + 6 * 3 + 24 * 4 + 120 * 5);
});
test('the same when each comes twice', async () => {
  let n = 0;
  for (let listed = 0; listed <= 3; listed++) for (const order of orders([...LIFE.slice(0, 3), ...LIFE.slice(0, 3), 'list'])) {
    assert.deepEqual(await follow(order, listed), { shown: null, kept: null }, `${order.map(c => c.rev ?? `list after ${listed}`)}`);
    n++;
  }
  for (const order of orders([...LIFE, ...LIFE])) {
    assert.deepEqual(await follow(['list', ...order], 0), { shown: 'Ada', kept: LIFE[3].text }, `${order.map(c => c.rev)}`);
    n++;
  }
  assert.equal(n, 630 * 4 + 2520);
});
test('a list without it says that it is gone, whether what was before comes late or came first', async () => {
  for (const order of [['list', LIFE[0], LIFE[1]], [LIFE[0], LIFE[1], 'list'], [LIFE[1], 'list', LIFE[0]]]) {
    assert.deepEqual(await follow(order, 3), { shown: null, kept: null });
  }
});

test('one file that can\'t be read never keeps the others from coming, and is named', async () => {
  const names = ['Kim', 'Ada', 'Lou', 'Max'], ids = names.map(() => newMadeId()), good = names.map((name, i) => file(ids[i], name));
  // In the drawing beside a design: a place that is no number, and more parts than can be counted at once.
  const drawing = JSON.parse(await readFile(new URL('./maker/saved-free-1.json', import.meta.url), 'utf8')), hung = (id, parts) => JSON.stringify({ ...drawing, design: { ...drawing.design, id }, source: { ...drawing.source, front: { ...drawing.source.front, hanging: { how: 'added', parts } } } });
  const odd = [[newMadeId(), [{ at: [0, { toString: 0, valueOf: 0 }], art: ['K'] }]], [newMadeId(), Array(125000).fill(0)]], runtime = pretendRuntime(), nonsense = newMadeId();
  const list = [[ids[0], good[0]], [nonsense, '{'], [ids[1], good[1]], [odd[0][0], hung(...odd[0])], [ids[2], good[2]], [odd[1][0], hung(...odd[1])], [ids[3], good[3]]].map(([id, text], i) => ({ id, rev: i + 1, text }));
  const made = bindMade(runtime, { subscribe: () => () => {}, list: async () => ({ rev: 9, files: list }) });
  await made.ready;
  assert.deepEqual(ids.map(id => nameIn(runtime, id)), names);
  assert.deepEqual(made.problems().map(({ id, problem }) => [id, problem]), [[nonsense, 'damaged']]);
  for (const [id] of odd) assert.deepEqual([nameIn(runtime, id), made.kept(id).locked], [drawing.design.name, true], 'its companion comes, and its file stays as it is');
});

// ---------- a page that changes them ----------
// A page on this host. heard: 'now' tells it each change at once, before the answer; 'later' keeps what it's told in
// `told` until tell(). before[name](): what happens (and is waited for) when a request of this page is on its way, just
// before it reaches the host.
function openPage(kept, runtime = pretendRuntime()) {
  const page = { runtime, before: {}, heard: 'now', told: [] };
  let hear;
  const host = { ...kept, setOnScreen: async (id, on) => runtime.setOnScreen(id, on),
    subscribe: fn => { hear = fn; return kept.subscribe(change => (page.heard === 'now' ? fn(change) : page.told.push(change))); } };
  for (const name of ['save', 'remove', 'restore']) host[name] = async (...args) => { await page.before[name]?.(); return kept[name](...args); };
  page.tell = (changes = page.told.splice(0)) => { for (const change of changes) hear(change); };
  page.made = createMade({ runtime, host });
  page.files = bindMade(runtime, host);
  page.name = id => nameIn(runtime, id);
  // The next request of this kind lets `act` happen first.
  page.meanwhile = (name, act) => { page.before[name] = () => { delete page.before[name]; return act(); }; };
  return page;
}
const openKept = () => createKept({ setOnScreen: () => {} });
const textIn = async (kept, id) => (await kept.list()).files.find(file => file.id === id)?.text ?? null;

test('one page adds, changes, deletes, undoes: the same whenever each change is told, never or twice', async () => {
  // When change i (0 to 3) is told: 'before' its answer, after the answer number i, i + 1 … 3, 'never', or 'twice':
  // before its answer and again at the end.
  const whens = [0, 1, 2, 3].map(i => ['before', ...[0, 1, 2, 3].slice(i), 'never', 'twice']);
  let n = 0;
  for (const a of whens[0]) for (const b of whens[1]) for (const c of whens[2]) for (const d of whens[3]) {
    const when = [a, b, c, d], kept = openKept(), page = openPage(kept), { made } = page, all = [];
    page.heard = 'later';
    kept.subscribe(change => { const i = all.push(change) - 1; if (when[i] === 'before' || when[i] === 'twice') page.tell([change]); });
    const told = async i => {                                  // what is told after answer i
      page.tell(all.filter((_, of) => when[of] === i || (i === 3 && when[of] === 'twice')));
      await page.files.settled(id);
    };
    const { id, onScreen } = await made.addSkin(png, 'Kim.png');
    const is = name => assert.deepEqual([page.name(id), page.files.kept(id)?.design.name ?? null, page.runtime.getOptions().companions.length], [name, name, name ? 1 : 0], `told ${when}`);
    assert.equal(onScreen, true);
    is('Kim'); await told(0); is('Kim');
    assert.deepEqual(await made.change(id, { name: 'Ada' }), { id });
    is('Ada'); await told(1); is('Ada');
    const gone = await made.remove(id);
    assert.deepEqual(gone, { id, rev: 3 });
    is(null); await told(2); is(null);
    assert.deepEqual(await made.restore(id, gone.rev), { id, onScreen: true });
    is('Ada'); await told(3); is('Ada');
    assert.deepEqual([all.length, readMade(await textIn(kept, id)).design.name], [4, 'Ada']);
    n++;
  }
  assert.equal(n, 7 * 6 * 5 * 4);
});

// ---------- two pages, the same companion ----------
// Each with the other page's changes told at once and told only at the end: until then a refusal says what is kept.
function both(name, run) {
  for (const heard of ['now', 'later']) test(`${name} (told ${heard === 'now' ? 'at once' : 'late'})`, async () => {
    const kept = openKept(), a = openPage(kept), b = openPage(kept);
    const { id } = await a.made.addSkin(png, 'Kim.png');
    await b.files.settled(id);
    a.heard = heard;
    const all = {
      kept, a, b, id,
      // Both pages show the same, and it's what is kept.
      async end(name, arms = 'auto') {
        a.tell();
        await Promise.all([a.files.settled(id), b.files.settled(id)]);
        const text = await textIn(kept, id), file = text && readMade(text, { id, source: true });
        assert.deepEqual([a.name(id), b.name(id), file?.design.name ?? null], [name, name, name]);
        if (name) assert.deepEqual([a, b].map(page => page.made.get(id).source.arms), [arms, arms]);
      },
    };
    await run(all);
  });
}
const refused = (answer, code) => assert.deepEqual(answer, { refused: { code, text: STRINGS[`made.no.${code}`] } });
const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };

both('both change something else about it: both changes are kept', async ({ a, b, id, end }) => {
  a.meanwhile('save', async () => assert.deepEqual(await b.made.change(id, { arms: 'slim' }), { id }));
  assert.deepEqual(await a.made.change(id, { name: 'Ada' }), { id });
  await end('Ada', 'slim');
});
both('deleted by one while the other changes it: it stays deleted, until it is brought back', async ({ a, b, id, end }) => {
  let gone;
  a.meanwhile('save', async () => { gone = await b.made.remove(id); assert.equal(gone.id, id); });
  refused(await a.made.change(id, { name: 'Ada' }), 'gone');
  await end(null);
  assert.deepEqual(await b.made.restore(id, gone.rev), { id, onScreen: false });
  await end('Kim');
});
both('deleted and brought back by one while the other changes it: the change is made on what is back', async ({ a, b, id, end }) => {
  a.meanwhile('save', async () => b.made.restore(id, (await b.made.remove(id)).rev));
  assert.deepEqual(await a.made.change(id, { name: 'Ada' }), { id });
  await end('Ada');
});
both('deleted by both: once, and either Undo finds it', async ({ a, b, id, end }) => {
  let first;
  a.meanwhile('remove', async () => { first = await b.made.remove(id); });
  const second = await quietly(() => a.made.remove(id));
  assert.deepEqual([first.id, second], [id, first], 'both know the one deletion');
  await end(null);
  assert.deepEqual(await a.made.restore(id, second.rev), { id, onScreen: true });
  assert.equal((await b.made.restore(id, first.rev)).id, id);
  await end('Kim');
});
both('changed by one while the other deletes it: it stays, and the next delete and its Undo are about what is kept now', async ({ a, b, id, end }) => {
  a.meanwhile('remove', () => b.made.change(id, { name: 'Ada' }));
  refused(await quietly(() => a.made.remove(id)), 'not-deleted');
  await end('Ada');
  const gone = await a.made.remove(id);
  assert.equal(gone.id, id);
  await end(null);
  assert.deepEqual(await a.made.restore(id, gone.rev), { id, onScreen: true });
  await end('Ada');
});
both('deleted, brought back and deleted again: an Undo is for its own deletion only', async ({ a, b, id, end }) => {
  const first = await a.made.remove(id);
  await b.files.settled(id);
  await b.files.restore(id, first.rev);
  await b.files.settled(id);
  const second = await b.made.remove(id);
  assert.ok(second.rev > first.rev);
  await end(null);
  refused(await quietly(() => a.made.restore(id, first.rev)), 'gone');
  await end(null);
  assert.equal((await b.made.restore(id, second.rev)).id, id);
  await end('Kim');
});
both('one that can not be shown is taken back, unless somebody has changed or deleted it since', async ({ a, b, id, end }) => {
  a.runtime.refuses.add('Broken');
  refused(await a.made.change(id, { name: 'Broken' }), 'not-shown');
  await end('Kim');
  // The other page is faster than the second save, which takes it back.
  const since = act => {
    a.meanwhile('save', () => a.meanwhile('save', act));
    return a.made.change(id, { name: 'Broken' });
  };
  assert.deepEqual(await since(() => b.made.change(id, { name: 'Ada' })), { id });
  await end('Ada');
  refused(await since(() => b.made.remove(id)), 'gone');
  await end(null);
});
both('a file that a newer version has written meanwhile is left alone', async ({ a, kept, id }) => {
  const { rev, text } = (await kept.list()).files[0], newer = JSON.stringify({ ...JSON.parse(text), mood: 'happy' });
  a.meanwhile('save', () => kept.save(id, newer, rev));
  refused(await a.made.change(id, { name: 'Ada' }), 'newer');
  assert.equal(await textIn(kept, id), newer);
});
both('changed by somebody else twice in a row: it says so, and theirs stays', async ({ a, b, id, end }) => {
  a.meanwhile('save', () => { a.meanwhile('save', () => b.made.change(id, { name: 'Two' })); return b.made.change(id, { name: 'One' }); });
  refused(await quietly(() => a.made.change(id, { arms: 'slim' })), 'changed');
  await end('Two');
  assert.deepEqual(await a.made.change(id, { arms: 'slim' }), { id });
  await end('Two', 'slim');
});
