// Drawings somebody still works on (maker/drafts.js): kept while they are colored, used, discarded and brought back,
// with windows that work on the same one and a host that fails, answers late, twice, in another order or never.
//   node --test tools/drafts.test.mjs                                   named cases, and some sequences by chance: seconds
//   DRAFT_RUNS=3000 node --test tools/drafts.test.mjs                   so many (DRAFT_START: the first one's number)
import { pretendRuntime } from './lib/pretend-runtime.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOST_MADE, markOf, newMadeId, readDraft, readMade, writeDraft, writeMade } from '../engine/made-file.js';
import { createMade } from '../maker/companions.js';
import { drawingMarks } from '../maker/drawing-marks.js';
import { createDrafts } from '../maker/drafts.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import { emptySource } from '../maker/source.js';
import { encodePng } from '../maker/skin/index.js';
import { createKept } from '../preview/kept.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { bindMade } from '../runtime/made.js';
import { STRINGS } from '../ui/strings.js';
import { TEST_SKINS } from './skin/test-skins.mjs';

const RUNS = Number(process.env.DRAFT_RUNS) || 60, START = Number(process.env.DRAFT_START) || 0;
mock.timers.enable({ apis: ['setTimeout'] });
const turn = () => new Promise(resolve => setImmediate(resolve));
const settle = async (turns = 12) => { while (turns--) await turn(); };
const pass = async ms => { mock.timers.tick(ms); await settle(); };

// An unused color tells the drawings apart without changing the design.
const bit = JSON.parse(readFileSync(new URL('./maker/bit.json', import.meta.url), 'utf8')), { design } = build(bit), LETTER = 'Z';
const colored = n => ({ ...bit, colors: { ...bit.colors, [LETTER]: `#${n.toString(16).padStart(6, '0')}` } });
const which = source => (source ? parseInt(source.colors[LETTER].slice(1), 16) : null);
const inDraft = text => (text === null || text === undefined ? null : which(readDraft(text).source));
const inCompanion = text => (text === null || text === undefined ? null : which(JSON.parse(text).source));
const companion = (id, n, name = 'Pebble') => writeMade({ design: { ...design, id, name, group: 'Yours' }, source: colored(n) });
const words = code => STRINGS[`made.draft.no.${code}`] ?? STRINGS[`made.no.${code}`];

// What is on the disk, and the windows that are open. hook(go, what, args, window): what becomes of a request, "drafts.save"
// or "made.setOnScreen"; go() does it. tells(give, window): when a window hears of a change.
function world({ hook = go => go(), tells = give => give() } = {}) {
  const disk = createKept({ setOnScreen() {} }), files = { made: new Map(), drafts: new Map() }, windows = [], changes = [];
  const stores = { made: disk, drafts: disk.drafts };
  for (const kind of ['made', 'drafts']) stores[kind].subscribe(({ id, rev, text }) => {
    changes.push({ kind, id, before: files[kind].get(id) ?? null, text });
    if (text === null) files[kind].delete(id); else files[kind].set(id, text);
  });
  function open() {
    const window = { hook: null, asked: [], closed: false, n: windows.length }, runtime = window.runtime = pretendRuntime(), stops = [];
    const side = kind => ({
      ...Object.fromEntries(['list', 'save', 'remove', 'restore'].map(name => [name, async (...args) => {
        window.asked.push([`${kind}.${name}`, ...args]);
        return (window.hook ?? hook)(() => stores[kind][name](...args), `${kind}.${name}`, args, window);
      }])),
      subscribe(fn) { const stop = stores[kind].subscribe(change => tells(() => { if (!window.closed) fn(change); }, window)); stops.push(stop); return stop; },
    });
    window.host = { ...side('made'), drafts: side('drafts'), setOnScreen: async (id, on) => (window.hook ?? hook)(async () => runtime.setOnScreen(id, on), 'made.setOnScreen', [id, on], window) };
    window.made = createMade({ runtime, host: window.host });
    window.drafts = createDrafts({ host: window.host, made: window.made });
    window.close = () => { window.closed = true; window.drafts.stop(); bindMade(runtime, window.host).stop(); for (const stop of stops) stop(); };
    window.isOn = id => runtime.getOptions().companions.includes(id);
    windows.push(window);
    return window;
  }
  return { disk, files, changes, windows, open,
    async start() { const window = open(); await window.drafts.ready; await settle(); return window; },
    draft: id => inDraft(files.drafts.get(id)), companion: id => inCompanion(files.made.get(id)) };
}
const refusal = (code, now) => Object.assign(new Error(code), { code, ...(now && { now }) });
const failing = (what, code, now) => (go, name) => { if (name === what) throw refusal(code, now); return go(); };
const saves = window => window.asked.filter(([what]) => what === 'drafts.save').map(([, , text]) => inDraft(text));
function refused(answer, code) {
  assert.deepEqual([answer.became ?? 'refused', answer.refused?.code, answer.refused?.text], ['refused', code, words(code)], JSON.stringify(answer));
}

// ---------- keeping ----------
test('a drawing is kept while it is colored: the newest state, at the latest 0.8 seconds after a change', async () => {
  const { start, draft, files } = world(), { drafts, asked } = await start(), id = newMadeId(), answers = [];
  drafts.keep(id, emptySource(), null).then(answer => answers.push(answer));
  await pass(800);
  assert.deepEqual([answers, drafts.all(), drafts.unsent(), draft(id)], [[{ id, became: 'empty' }], [], [], null], 'nothing before the first square is colored');
  answers.length = 0;
  for (let n = 1; n <= 9; n++) { drafts.keep(id, colored(n), null).then(answer => answers.push(answer.became)); await pass(100); }
  assert.deepEqual([draft(id), answers], [8, Array(8).fill('kept')], 'coloring on and on puts it off no further');
  assert.deepEqual(drafts.unsent(), [{ id, text: null }]);
  await pass(800);
  assert.deepEqual([draft(id), drafts.unsent(), saves({ asked })], [9, [], [8, 9]]);
  assert.deepEqual(drafts.all(), [{ id, name: null, new: true, locked: false, source: colored(9) }]);
  // Everything taken away again is a state like any other.
  drafts.keep(id, emptySource(), 'Moss');
  await pass(800);
  assert.deepEqual(readDraft(files.drafts.get(id)), { name: 'Moss', was: null, source: emptySource() });
});

test('one save at a time, and after it only the newest state', async () => {
  let go;
  const { start, draft } = world(), window = await start(), { drafts } = window, id = newMadeId(), answers = [];
  window.hook = async (ask, name) => { if (name === 'drafts.save' && !go) await new Promise(resolve => { go = resolve; }); return ask(); };
  drafts.keep(id, colored(1)).then(answer => answers.push(['1', answer.became]));
  await pass(800);
  for (const n of [2, 3, 4]) { drafts.keep(id, colored(n)).then(answer => answers.push([String(n), answer.became])); await pass(900); }
  assert.deepEqual([saves(window), answers, drafts.unsent()], [[1], [], [{ id, text: null }]]);
  go();
  await settle();
  assert.deepEqual([saves(window), draft(id), answers.map(([n]) => n).join(''), drafts.unsent()], [[1, 4], 4, '1234', []]);
});

test('flush sends everything now, and says what could not be sent', async () => {
  const { start, draft } = world(), window = await start(), { drafts } = window, [a, b] = [newMadeId(), newMadeId()];
  drafts.keep(a, colored(1));
  drafts.keep(b, colored(2));
  assert.deepEqual(await drafts.flush(), []);
  assert.deepEqual([draft(a), draft(b)], [1, 2]);
  window.hook = (go, name, [id]) => { if (name === 'drafts.save' && id === a) throw refusal('write-failed'); return go(); };
  const answer = drafts.keep(a, colored(3));
  drafts.keep(b, colored(4));
  assert.deepEqual(await drafts.flush(), [{ id: a, text: words('write-failed') }]);
  refused(await answer, 'write-failed');
  assert.deepEqual([draft(a), draft(b)], [1, 4], 'the last one that was kept stays');
  const before = window.asked.length;
  assert.equal((await drafts.flush({ refused: false })).length, 1);
  assert.equal(window.asked.length, before, 'without asking for it again');
});

test('an error in one who listens stops neither the others nor what is kept', async t => {
  const { start, draft } = world(), { drafts } = await start(), id = newMadeId(), heard = [], said = t.mock.method(console, 'error', () => {});
  drafts.on(() => { throw new Error('a list that breaks'); });
  drafts.on((of, answer) => { if (answer) heard.push([of, answer.became]); });
  for (const n of [1, 2]) {
    const kept = drafts.keep(id, colored(n));
    await pass(800);
    assert.deepEqual([await kept, draft(id), drafts.unsent()], [{ id, became: 'kept', rev: n }, n, []]);
  }
  assert.deepEqual(heard, [[id, 'kept'], [id, 'kept']]);
  assert.ok(said.mock.calls.length >= 2 && said.mock.calls.every(call => call.arguments[0].message === 'a list that breaks'));
});

test('what was refused stays here, and is tried again until it is kept', async () => {
  const { start, draft } = world(), window = await start(), { drafts } = window, id = newMadeId(), heard = [];
  drafts.on((of, answer) => { if (answer) heard.push([of, answer.became]); });
  window.hook = failing('drafts.save', 'write-failed');
  const answer = drafts.keep(id, colored(1), 'Moss');
  await pass(800);
  refused(await answer, 'write-failed');
  assert.deepEqual([drafts.unsent(), drafts.all()], [[{ id, text: words('write-failed') }], [{ id, name: 'Moss', new: true, locked: false, source: colored(1) }]]);
  assert.deepEqual(await drafts.open(id), { source: colored(1), name: 'Moss', from: 'draft' }, 'also when the editor was closed and opened again');
  await pass(5000);
  assert.deepEqual(saves(window), [1, 1]);
  window.hook = null;
  await pass(5000);
  assert.deepEqual([draft(id), drafts.unsent(), heard], [1, [], [[id, 'refused'], [id, 'refused'], [id, 'kept']]]);
});

test('too many, and too big: the words are those for a drawing, and what was kept stays', async () => {
  const { start, disk, draft } = world();
  for (let n = 0; n < MOST_MADE; n++) await disk.drafts.save(`my-${String(n).padStart(12, '0')}`, writeDraft({ source: colored(n) }), 0);
  const { drafts } = await start(), first = 'my-000000000000', id = newMadeId();
  assert.equal(drafts.all().length, MOST_MADE);
  let answer = drafts.keep(id, colored(100));
  await pass(800);
  refused(await answer, 'too-many');
  assert.deepEqual(drafts.all().at(-1), { id, name: null, new: true, locked: false, source: colored(100) });
  await drafts.discard(first);
  await pass(5000);
  assert.equal(draft(id), 100, 'there is room again');
  refused(await drafts.undoDiscard(first), 'too-many');
  await drafts.discard(id);
  assert.deepEqual(await drafts.undoDiscard(first), { id: first }, 'and the undo still works then');
  // (No drawing of the editor's gets that big: a source with a field that long stands in for one.)
  await drafts.open(first);
  answer = drafts.keep(first, { ...colored(1), more: 'ä'.repeat(131072) });
  await pass(800);
  refused(await answer, 'too-big');
  assert.equal(draft(first), 0);
});

// ---------- opening ----------
test('open gives the drawing of a companion, or its draft, or says why not', async () => {
  const { start, disk, files, draft } = world(), [a, b, odd] = Array.from({ length: 3 }, () => newMadeId());
  await disk.save(a, companion(a, 1), 0);
  await disk.save(b, companion(b, 2, 'Moss'), 0);
  await disk.drafts.save(b, writeDraft({ was: markOf(colored(2)), source: colored(3) }), 0);
  await disk.save(odd, JSON.stringify({ ...JSON.parse(companion(odd, 5)), source: { plan: 'free', by: 7 } }), 0);
  const { made, drafts } = await start();
  const added = await made.addSkin(await encodePng(TEST_SKINS.keeper.draw()), 'nova.png');
  assert.ok(added.id);
  assert.deepEqual(await drafts.open(a), { source: colored(1), name: 'Pebble', from: 'companion' });
  assert.deepEqual(await drafts.open(b), { source: colored(3), name: 'Moss', from: 'draft' }, 'without a name of its own it has its companion\'s');
  refused(await drafts.open(newMadeId()), 'gone');
  refused(await drafts.open('bit'), 'gone');
  refused(await drafts.open(added.id), 'no-drawing');
  refused(await drafts.open(odd), 'locked');
  assert.deepEqual(files.drafts.size, 1, 'opening alone keeps nothing');
  assert.equal(draft(b), 3);
});

test('a companion kept before anything was known of mouths opens as it was, and has its mouth once it is changed', async () => {
  const saved = JSON.parse(readFileSync(new URL('./maker/saved-free-1.json', import.meta.url), 'utf8')), { start, disk, files } = world();
  const { mouth, ...front } = bit.front, unmarked = { ...bit, front };
  // In one somebody has said where its mouth is, in the other nobody has. The design of neither says anything.
  const without = { design: { ...build(unmarked).design, id: newMadeId(), name: 'Pebble', group: 'Yours' }, source: unmarked }, both = [saved, without];
  assert.ok(mouth && saved.source.front.mouth && both.every(({ design: { body } }) => !body.mouths && !body.side.mouths));
  for (const file of both) await disk.save(file.design.id, writeMade(file), 0);
  const { made, drafts, runtime } = await start();
  for (const { design: { id, name }, source } of both) {
    const text = files.made.get(id), steps = [], first = source.front.art.findIndex(row => /[^.]/.test(row));
    assert.ok(runtime.inspect.all[id] && !made.get(id).locked, 'it is there, and can be changed');
    assert.deepEqual(await drafts.open(id), { source, name, from: 'companion' });
    const work = createWork({ source, name }, { kept: now => steps.push(now) });
    assert.deepEqual([work.now().source, steps, drafts.all(), files.drafts.size, files.made.get(id)], [source, [], [], 0, text], 'opened, it is no change');
    // One square is rubbed out at its top, in front.
    work.tool('eraser'); work.down([source.front.art[first].search(/[^.]/), first]); work.up();
    const next = work.now().source;
    assert.deepEqual([steps.length, next.front.mouth], [1, name === 'Pebble' ? { how: 'auto', boxes: [mouth] } : source.front.mouth]);
    assert.equal((await drafts.use(id, { design: build(next).design, source: next, name })).became, 'kept', name);
    assert.deepEqual([JSON.parse(files.made.get(id)).design.body.mouths?.length, made.drawing(id), drafts.all()], [1, { name, source: next, locked: false, kept: { into: id, rev: made.get(id).rev } }, []]);
  }
});

test('a draft that says the same as its companion goes away: at the start, or when it is opened', async () => {
  const { start, disk, files, draft } = world(), ids = Array.from({ length: 4 }, () => newMadeId()), [a, b, c, d] = ids;
  for (const id of ids) await disk.save(id, companion(id, 1), 0);
  const same = { was: markOf(colored(9)), source: colored(1) };
  await disk.drafts.save(a, writeDraft(same), 0);
  await disk.drafts.save(b, writeDraft({ ...same, name: 'Pebble' }), 0);
  await disk.drafts.save(c, writeDraft({ ...same, name: 'Moss' }), 0);
  await disk.drafts.save(d, writeDraft({ ...same, source: colored(2) }), 0);
  const window = await start(), { drafts } = window;
  assert.deepEqual([...files.drafts.keys()], [c, d], 'another name is something of its own');
  assert.deepEqual(drafts.all().map(one => one.id), [c, d]);
  assert.deepEqual([...files.made.keys()], ids);
  // Colored, and then back to how the companion looks.
  await drafts.open(d);
  drafts.keep(d, colored(1), 'Pebble');
  await drafts.flush();
  assert.deepEqual([draft(d), drafts.all().map(one => one.id)], [1, [c]], 'it is kept, but there is nothing to go on with');
  assert.deepEqual(await drafts.open(d), { source: colored(1), name: 'Pebble', from: 'companion' });
  assert.deepEqual([...files.drafts.keys()], [c]);
  drafts.keep(d, colored(5), 'Pebble');
  await drafts.flush();
  assert.deepEqual([draft(d), files.drafts.size], [5, 2], 'and coloring goes on under the same id');
});

test('what a newer version wrote is listed and left alone; what is damaged is named', async () => {
  const [mine, newer, unread] = [newMadeId(), newMadeId(), newMadeId()], { disk, open, files } = world();
  await disk.save(unread, companion(unread, 7, 'Moss'), 0);
  await disk.drafts.save(mine, writeDraft({ source: colored(1) }), 0);
  const window = open(), { list } = window.host.drafts, text = JSON.stringify({ ...JSON.parse(writeDraft({ name: 'Old', source: colored(2) })), mood: 'happy' });
  window.close();
  // An app that gives a file only this page can't read whole, and names those it left alone or put aside itself.
  const host = { ...window.host, drafts: { ...window.host.drafts, list: async () => { const now = await list(); return { ...now, files: [...now.files, { id: newer, rev: 1, text }],
    problems: [{ id: unread, problem: 'newer', file: `${unread}.json` }, { id: mine, problem: 'damaged', file: `${mine}.damaged.json` }] }; } } };
  const made = createMade({ runtime: pretendRuntime(), host }), drafts = createDrafts({ host, made }), heard = new Map();
  drafts.on(one => heard.set(one, drafts.all().some(({ id }) => id === one)));
  await drafts.ready;
  assert.deepEqual([heard.get(unread), heard.has(mine)], [true, true], 'who shows the list hears of them as soon as they are known');
  assert.deepEqual(drafts.problems().map(({ id, problem }) => [id, problem]), [[unread, 'newer'], [mine, 'damaged'], [newer, 'newer']]);
  assert.deepEqual(new Set(drafts.all()), new Set([
    { id: unread, name: 'Moss', new: false, locked: true, source: null },
    { id: mine, name: null, new: true, locked: false, source: colored(1) },
    { id: newer, name: 'Old', new: true, locked: true, source: colored(2) },
  ]));
  const before = files.drafts.size;
  for (const id of [newer, unread]) {
    refused(await drafts.open(id), 'locked');
    refused(await drafts.discard(id), 'locked');
  }
  assert.equal(files.drafts.size, before);
  // One that is colored all the same goes on as one of its own.
  const answer = drafts.keep(newer, colored(3), 'Old');
  await drafts.flush();
  assert.equal((await answer).became, 'as-new');
  assert.equal(files.drafts.has(newer), false);
  // Its companion can be deleted; the drawing stays where it is.
  assert.equal((await drafts.remove(unread)).id, unread);
  assert.ok(drafts.all().some(one => one.id === unread && one.locked && one.new));
  drafts.stop();
});

test('the moves somebody picked go wherever their drawing goes: its draft, Undo, another window, "Use it" and Edit', async () => {
  const { start, files } = world(), { drafts, made } = await start(), id = newMadeId(), picks = { sleep: 'dig', idle: ['peekaboo', 'topple', 'colorcycle', 'constellation'] };
  const work = createWork({ source: { ...colored(1), picks: {} }, name: 'Moss' }, { kept: ({ source, name }) => drafts.keep(id, source, name) }), inFile = () => readDraft(files.drafts.get(id)).source.picks;
  work.animate('sleep', 'dig');
  await pass(800);
  assert.deepEqual(inFile(), { sleep: 'dig' }, 'without a square that is different');
  work.animate('idle', 'constellation');
  await pass(800);
  work.undo();
  await pass(800);
  assert.deepEqual(inFile(), { sleep: 'dig' });
  work.redo();
  await pass(800);
  assert.deepEqual((await (await start()).drafts.open(id)).source.picks, picks);
  const { source, name } = work.now();
  await drafts.use(id, { ...build(source, { name }), source, name });
  const { design: mine } = JSON.parse(files.made.get(id));
  assert.deepEqual([files.drafts.size, made.drawing(id).source.picks, mine.moves.sleep, mine.moves.idle], [0, picks, 'dig', picks.idle]);
  // Another pick is a draft of it, and the same one again says nothing new.
  const { source: opened } = await drafts.open(id), again = createWork({ source: opened, name }, { kept: about => drafts.keep(id, about.source, about.name) });
  again.animate('sleep', 'bed');
  await pass(800);
  assert.equal(inFile().sleep, 'bed');
  again.animate('sleep', 'dig');
  await drafts.flush();
  assert.equal((await (await start()).drafts.open(id)).from, 'companion');
});

test('how it plays with the pointer goes along too: its draft, "Use it", Edit again, and back to what everyone does', async () => {
  const { start, files } = world(), { drafts, made } = await start(), id = newMadeId(), inFile = () => readDraft(files.drafts.get(id)).source.picks, inDesign = () => JSON.parse(files.made.get(id)).design.moves.pointer;
  const edit = (source, name) => createWork({ source, name }, { kept: about => drafts.keep(id, about.source, about.name) }), use = ({ source, name }) => drafts.use(id, { ...build(source, { name }), source, name });
  const work = edit({ ...colored(1), picks: {} }, 'Moss');
  work.animate('pointer', 'nekochase');
  await pass(800);
  assert.deepEqual(inFile(), { pointer: 'nekochase' });
  await use(work.now());
  assert.deepEqual([files.drafts.size, inDesign(), made.drawing(id).source.picks], [0, 'nekochase', { pointer: 'nekochase' }]);
  const { source, name } = await (await start()).drafts.open(id), again = edit(source, name);
  assert.deepEqual(source.picks, { pointer: 'nekochase' }, 'opened again it is still picked');
  again.animate('pointer', null);
  await pass(800);
  assert.deepEqual([inFile(), inDesign()], [{}, 'nekochase'], 'the companion changes only with "Use it"');
  await use(again.now());
  assert.deepEqual([files.drafts.size, inDesign(), made.drawing(id).source.picks], [0, undefined, {}]);
});

test('a list that can not draw one of them still gets the others', async () => {
  const { open, disk } = world(), ids = [newMadeId(), newMadeId(), newMadeId()], heard = [];
  for (const [n, id] of ids.entries()) await disk.drafts.save(id, writeDraft({ source: colored(n) }), 0);
  const { drafts } = open(), { error } = console;
  console.error = () => {};
  try {
    drafts.on(id => { heard.push(id); if (id === ids[0]) throw new Error('no picture'); });
    await drafts.ready;
  } finally { console.error = error; }
  assert.deepEqual([heard, drafts.all().map(({ id }) => id), drafts.problems()], [ids, ids, []]);
});

test('without a list there are no drafts, and that is said', async () => {
  const { open } = world({ hook: failing('drafts.list', 'unreadable') }), { drafts } = open();
  await drafts.ready;
  assert.deepEqual([drafts.all(), drafts.problems().map(({ id, problem }) => [id, problem])], [[], [[null, 'unreadable']]]);
});

// ---------- Use it ----------
test('a new one becomes a companion on screen, and then its draft goes', async () => {
  const { start, files, changes, companion: kept } = world(), window = await start(), { drafts, made } = window, id = newMadeId();
  drafts.keep(id, colored(1), 'Moss');
  const answer = await drafts.use(id, { design, source: colored(2), name: 'Moss' });
  assert.deepEqual(answer, { id, became: 'kept', onScreen: true });
  assert.deepEqual([kept(id), made.drawing(id).name, window.isOn(id), files.drafts.size], [2, 'Moss', true, 0]);
  assert.deepEqual(changes.map(({ kind, text }) => [kind, kind === 'made' ? inCompanion(text) : inDraft(text)]), [['drafts', 2], ['made', 2], ['drafts', null]]);
  assert.deepEqual(drafts.unsent(), []);
  // Coloring goes on: a draft of that companion now, and used it changes that one. It stays off the screen if it was.
  await made.setOnScreen(id, false);
  drafts.keep(id, colored(3), 'Moss');
  await drafts.flush();
  assert.deepEqual([kept(id), drafts.all()], [2, [{ id, name: 'Moss', new: false, locked: false, source: colored(3) }]]);
  assert.deepEqual(await drafts.use(id, { design, source: colored(4), name: 'Fern' }), { id, became: 'kept' });
  assert.deepEqual([kept(id), made.drawing(id).name, window.isOn(id), files.made.size, files.drafts.size], [4, 'Fern', false, 1, 0]);
});

test('a drawing nobody named gets a name when it is used', async () => {
  const { start } = world(), { drafts, made } = await start(), names = [];
  for (let n = 0; n < 2; n++) { const { id } = await drafts.use(newMadeId(), { design, source: colored(n) }); names.push(made.drawing(id).name); }
  assert.deepEqual(names, [STRINGS['made.myDrawing'], `${STRINGS['made.myDrawing']} 2`]);
});

test('a name that was taken away stays away: in the list, opened again, used, and when it goes on as a new one', async () => {
  const { start, disk, files } = world(), [fresh, id, gone] = Array.from({ length: 3 }, () => newMadeId()), nameIn = one => readDraft(files.drafts.get(one)).name;
  await disk.drafts.save(fresh, writeDraft({ name: 'Moss', source: colored(1) }), 0);
  let rev;
  for (const one of [id, gone]) {
    ({ rev } = await disk.save(one, companion(one, 1), 0));
    await disk.drafts.save(one, writeDraft({ name: 'Moss', was: markOf(colored(1)), source: colored(2) }), 0);
  }
  const window = await start(), { drafts, made } = window, listed = one => drafts.all().find(other => other.id === one).name;
  for (const one of [fresh, id, gone]) assert.equal((await drafts.open(one)).name, 'Moss');
  drafts.keep(fresh, colored(1), '');
  assert.deepEqual([listed(fresh), (await drafts.open(fresh)).name], [null, ''], 'before it is sent');
  drafts.keep(id, colored(2), '');
  await drafts.flush();
  // (A companion always has a name: without one of its own a draft is called what its companion is called.)
  assert.deepEqual([nameIn(fresh), listed(fresh), (await drafts.open(fresh)).name], [null, null, null]);
  assert.deepEqual([nameIn(id), listed(id), (await drafts.open(id)).name], [null, 'Pebble', 'Pebble']);
  for (const [one, n, name] of [[fresh, 1, STRINGS['made.myDrawing']], [id, 2, 'Pebble']]) {
    await drafts.open(one);
    assert.equal((await drafts.use(one, { design, source: colored(n), name: '' })).id, one);
    assert.equal(made.drawing(one).name, name);
  }
  // Its companion is changed elsewhere, or its draft.
  await disk.save(gone, companion(gone, 7), rev);
  const used = await drafts.use(gone, { design, source: colored(3), name: '' });
  assert.deepEqual([used.became, /Moss|Pebble/.test(made.drawing(used.id).name)], ['as-new', false]);
  const shared = newMadeId(), other = await start();
  await disk.drafts.save(shared, writeDraft({ name: 'Moss', source: colored(1) }), 0);
  for (const one of [drafts, other.drafts]) await one.open(shared);
  other.drafts.keep(shared, colored(5), 'Moss');
  await other.drafts.flush();
  const answer = drafts.keep(shared, colored(6), '');
  await drafts.flush();
  const { id: beside, became } = await answer;
  assert.deepEqual([became, nameIn(beside), nameIn(shared)], ['as-new', null, 'Moss']);
});

test('a companion renamed on its page meanwhile keeps that name, unless the drawing got one of its own', async () => {
  const { start, disk } = world(), [a, b] = [newMadeId(), newMadeId()];
  for (const id of [a, b]) await disk.save(id, companion(id, 1), 0);
  const { drafts, made } = await start();
  for (const [id, name] of [[a, 'Pebble'], [b, 'Moss']]) {
    await drafts.open(id);
    drafts.keep(id, colored(2), name);
    await drafts.flush();
    await made.change(id, { name: 'Fern' });
    assert.equal((await drafts.use(id, { design, source: colored(3), name })).became, 'kept');
  }
  assert.deepEqual([a, b].map(id => made.drawing(id).name), ['Fern', 'Moss']);
});

test('whatever fails, the draft stays and the companion is as it was', async () => {
  for (const [what, code, says = code] of [['drafts.save', 'write-failed'], ['made.save', 'write-failed'], ['made.save', undefined, 'not-saved']]) {
    const { start, disk, draft, companion: kept } = world(), id = newMadeId();
    await disk.save(id, companion(id, 1), 0);
    const window = await start(), { drafts } = window;
    await drafts.open(id);
    drafts.keep(id, colored(2), 'Pebble');
    await drafts.flush();
    window.hook = failing(what, code);
    const answer = await drafts.use(id, { design, source: colored(3), name: 'Pebble' });
    assert.deepEqual([answer.id, answer.became, answer.refused.code], [id, 'refused', says]);
    assert.deepEqual([kept(id), draft(id)], [1, what === 'drafts.save' ? 2 : 3]);
    window.hook = null;
    assert.equal((await drafts.use(id, { design, source: colored(3), name: 'Pebble' })).became, 'kept');
    assert.deepEqual([kept(id), draft(id)], [3, null]);
  }
});

test('used again after it was saved but could be neither shown nor put back, it is still the same companion', async () => {
  const { start, disk, files, companion: kept } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const window = await start(), { drafts, runtime } = window;
  await drafts.open(id);
  let saved = 0;
  runtime.refuses.add('Moss');
  window.hook = (go, name) => { if (name === 'made.save' && ++saved > 1) throw refusal('write-failed'); return go(); };
  const half = await drafts.use(id, { design, source: colored(2), name: 'Moss' });
  assert.deepEqual([half.became, half.refused.code, kept(id)], ['refused', 'half', 2]);
  runtime.refuses.clear();
  window.hook = null;
  const answer = await drafts.use(id, { design, source: colored(3), name: 'Moss' });
  assert.deepEqual([answer.became, answer.id, kept(id), files.made.size, files.drafts.size], ['kept', id, 3, 1, 0]);
});

test('the name it was used with before is not a new one: a companion renamed since keeps its name', async () => {
  const { start, disk } = world(), id = newMadeId(), window = await start(), { drafts, made } = window;
  await drafts.use(id, { design, source: colored(1), name: 'Moss' });
  await made.change(id, { name: 'Nova' });
  await drafts.use(id, { design, source: colored(2), name: 'Moss' });
  assert.equal(made.drawing(id).name, 'Nova');
  await drafts.use(id, { design, source: colored(3), name: 'Moss' });
  assert.equal(made.drawing(id).name, 'Nova', 'however often');
  await drafts.use(id, { design, source: colored(4), name: 'Fern' });
  assert.equal(made.drawing(id).name, 'Fern');
});

test('fifty companions are enough, but drafts beside them are kept', async () => {
  const { start, disk, draft, files } = world(), id = newMadeId();
  for (let n = 0; n < MOST_MADE; n++) { const one = `my-${String(n).padStart(12, '0')}`; await disk.save(one, companion(one, n), 0); }
  const { drafts, made } = await start(), answer = await drafts.use(id, { design, source: colored(99) });
  assert.deepEqual([answer.became, answer.refused], ['refused', { code: 'too-many', text: STRINGS['made.no.too-many'] }]);
  assert.deepEqual([draft(id), files.made.size], [99, MOST_MADE]);
  await made.remove('my-000000000003');
  assert.equal((await drafts.use(id, { design, source: colored(99) })).became, 'kept');
});

test('one that can not be shown stays a draft, and its companion looks as before', async () => {
  const { start, disk, draft, companion: kept } = world(), [old, id] = [newMadeId(), newMadeId()];
  await disk.save(old, companion(old, 1), 0);
  const { drafts, runtime } = await start();
  runtime.refuses.add('Moss');
  await drafts.open(old);
  for (const one of [old, id]) {
    const answer = await drafts.use(one, { design, source: colored(2), name: 'Moss' });
    assert.deepEqual([answer.became, answer.refused], ['refused', { code: 'not-shown', text: STRINGS['made.draft.use.not-shown'] }]);
    assert.equal(draft(one), 2);
  }
  assert.deepEqual([kept(old), kept(id)], [1, null]);
});

test('a companion that could not be put on screen keeps its draft until the next start, and that is not shown', async () => {
  const { start, disk, draft, companion: kept, files } = world(), window = await start(), { drafts } = window, id = newMadeId();
  window.hook = failing('made.setOnScreen', 'write-failed');
  assert.deepEqual(await drafts.use(id, { design, source: colored(1) }), { id, became: 'kept', onScreen: false });
  assert.deepEqual([kept(id), draft(id), drafts.all()], [1, 1, []]);
  window.close();
  await start();
  assert.deepEqual([files.drafts.size, (await disk.list()).files.length], [0, 1]);
});

test('what is colored while it is used is a draft of the companion as it is then', async () => {
  const { start, disk, draft, companion: kept, files } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const window = await start(), { drafts } = window;
  for (const [when, n] of [['made.save', 2], ['drafts.remove', 4]]) {
    await drafts.open(id);
    window.hook = async (go, name) => { if (name === when) { window.hook = null; drafts.keep(id, colored(n + 1), 'Pebble'); if (when === 'made.save') await drafts.flush(); } return go(); };
    assert.equal((await drafts.use(id, { design, source: colored(n), name: 'Pebble' })).became, 'kept');
    await pass(800);
    const { body, acts, touched } = readDraft(files.drafts.get(id));
    assert.deepEqual([kept(id), draft(id), { body, acts }, touched], [n, n + 1, drawingMarks(colored(n)), false], when);
  }
  assert.equal((await drafts.use(id, { design, source: colored(9), name: 'Pebble' })).id, id, 'so the next use changes the same one');
  assert.deepEqual([files.made.size, kept(id), files.drafts.size], [1, 9, 0]);
});

test('what is colored while "Use it" still waits for something else is newer, and stays', async () => {
  const { start, disk, draft, companion: kept } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const window = await start(), { drafts, made } = window;
  await drafts.open(id);
  let go;
  window.hook = async (ask, name) => { if (name === 'made.save' && !go) await new Promise(resolve => { go = resolve; }); return ask(); };
  const first = drafts.use(id, { design, source: colored(2), name: 'Pebble' });
  await settle();
  const second = drafts.use(id, { design, source: colored(3), name: 'Pebble' });
  drafts.keep(id, colored(4), 'Pebble');
  go();
  assert.deepEqual([(await first).became, (await second).became], ['kept', 'kept']);
  await drafts.flush();
  assert.deepEqual([kept(id), draft(id), drafts.all().map(one => which(one.source)), which(made.drawing(id).source)], [3, 4, [4], 3]);
});

test('"Use it" takes the drawing as it was when it was pressed, also when everything is erased before that could be sent', async () => {
  const { open, files, companion: kept } = world(), window = open(), { drafts } = window, id = newMadeId();
  drafts.keep(id, colored(1), 'Moss');
  const used = drafts.use(id, { design, source: colored(1), name: 'Moss' });   // (the list of drafts isn't there yet)
  const later = drafts.keep(id, emptySource(), 'Moss');
  const answer = await used;
  assert.deepEqual([answer.id, answer.became, kept(id), files.drafts.size], [id, 'kept', 1, 0]);
  await pass(800);
  assert.deepEqual([(await later).became, readDraft(files.drafts.get(id)).source, drafts.unsent()], ['kept', emptySource(), []], 'the empty grid is a draft of that companion');
});

test('used and colored on while its companion was changed elsewhere: what is newer is a draft of the new one only', async () => {
  const { start, disk, files, draft, companion: kept } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const { drafts } = await start();
  await drafts.open(id);
  await disk.save(id, companion(id, 7), 1);
  const used = drafts.use(id, { design, source: colored(2), name: 'Pebble' });
  drafts.keep(id, colored(3), 'Pebble');
  const { id: own, became } = await used;
  await pass(800);
  assert.deepEqual([became, kept(id), kept(own), draft(own), [...files.drafts.keys()]], ['as-new', 7, 2, 3, [own]]);
});

test('a page that is closed right after "Use it" sends what was colored since then too', async () => {
  const { start, draft, companion: kept } = world(), window = await start(), { drafts } = window, id = newMadeId();
  drafts.keep(id, colored(1));
  await drafts.flush();
  const used = drafts.use(id, { design, source: colored(2), name: '' });
  drafts.keep(id, colored(3));
  assert.deepEqual(await drafts.flush(), []);
  assert.deepEqual([saves(window), draft(id)], [[1, 2, 3], 3], 'the drawing that was pressed goes first');
  assert.deepEqual([(await used).became, kept(id)], ['kept', 2]);
});

// Pressed, colored on and left, all while the first save is on its way: what becomes of the later one is its own matter.
test('a later drawing that is refused does not stop a "Use it" whose own drawing was kept', async () => {
  for (const isNew of [true, false]) {
    const { start, disk, draft, companion: kept } = world(), id = newMadeId();
    if (!isNew) await disk.save(id, companion(id, 1), 0);
    const window = await start(), { drafts } = window;
    if (!isNew) await drafts.open(id);
    let go;
    window.hook = async (ask, name, args) => {
      if (name === 'drafts.save' && inDraft(args[1]) === 3) throw refusal('write-failed');
      if (name === 'drafts.save') await new Promise(resolve => { go = resolve; });
      return ask();
    };
    const used = drafts.use(id, { design, source: colored(2), name: 'Pebble' });
    drafts.keep(id, colored(3), 'Pebble');
    await settle();
    const flushed = drafts.flush();
    go();
    assert.deepEqual([(await used).became, kept(id)], ['kept', 2]);
    assert.deepEqual((await flushed).map(one => one.id), [id], 'the later one is still only here');
    window.hook = null;
    await pass(5000);
    assert.deepEqual([draft(id), drafts.unsent()], [3, []], 'and kept as soon as that works');
  }
});

test('a later drawing that was kept before "Use it" made a companion of its own is a draft of that one only', async () => {
  for (const fails of [false, true]) {
    const { start, disk, files, draft, companion: kept } = world(), id = newMadeId();
    await disk.save(id, companion(id, 1), 0);
    const window = await start(), { drafts } = window;
    await drafts.open(id);
    await disk.save(id, companion(id, 7), 1);
    let go;
    window.hook = async (ask, name, args) => {
      if (name === 'drafts.save' && args[0] === id && inDraft(args[1]) === 2) await new Promise(resolve => { go = resolve; });
      if (name === 'drafts.save' && args[0] !== id && fails) throw refusal('write-failed');
      return ask();
    };
    const used = drafts.use(id, { design, source: colored(2), name: 'Pebble' });
    drafts.keep(id, colored(3), 'Pebble');
    await settle();
    drafts.flush();
    go();
    const { id: own, became } = await used;
    assert.deepEqual([became, kept(id), kept(own)], ['as-new', 7, 2]);
    if (fails) assert.deepEqual([draft(id), draft(own)], [3, null], 'it stays where it is until the new place has it');
    window.hook = null;
    await pass(5000); await pass(5000);
    assert.deepEqual([draft(own), [...files.drafts.keys()]], [3, [own]]);
  }
});

test('used twice at once, it is one companion', async () => {
  const { start, files } = world(), { drafts } = await start(), id = newMadeId(), used = { design, source: colored(1) };
  const answers = await Promise.all([drafts.use(id, used), drafts.use(id, used)]);
  assert.deepEqual([answers.map(one => [one.id, one.became]), files.made.size, files.drafts.size], [[[id, 'kept'], [id, 'kept']], 1, 0]);
});

// Stopped after each request in turn, before it reaches the disk or after it, and started again.
test('a stop anywhere in between leaves the drawing whole, and using it again changes the same companion', async () => {
  for (const isNew of [true, false]) for (const reaches of [true, false]) for (let stop = 1; stop <= 5; stop++) {
    const { start, disk, files, draft, companion: kept } = world(), id = newMadeId(), what = `${isNew ? 'new' : 'changed'}, stopped ${reaches ? 'after' : 'before'} request ${stop}`;
    if (!isNew) await disk.save(id, companion(id, 1), 0);
    let window = await start();
    if (!isNew) await window.drafts.open(id);
    window.drafts.keep(id, colored(2), 'Pebble');
    await window.drafts.flush();
    let n = 0;
    window.hook = async go => { if (++n >= stop) { if (n === stop && reaches) await go(); return new Promise(() => {}); } return go(); };
    window.drafts.use(id, { design, source: colored(3), name: 'Pebble' });
    await settle(30);
    window.close();
    assert.ok([draft(id), kept(id)].some(one => one === 3 || (one === 2 && stop === 1 && !reaches)), what);
    window = await start();
    const again = await window.drafts.open(id);
    assert.ok(again.source, what);
    assert.deepEqual(await window.drafts.use(id, { design, source: colored(3), name: 'Pebble' }).then(({ id, became }) => [id, became]), [id, 'kept'], what);
    assert.deepEqual([kept(id), files.made.size, files.drafts.size], [3, 1, 0], what);
  }
});

// ---------- somebody else ----------
test('two windows with the same drawing: the later one goes on as one of its own', async () => {
  const { start, disk, draft, files, companion: kept } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const [one, other] = [await start(), await start()];
  for (const { drafts } of [one, other]) assert.equal((await drafts.open(id)).from, 'companion');
  one.drafts.keep(id, colored(2), 'Pebble');
  await one.drafts.flush();
  const answer = other.drafts.keep(id, colored(3), 'Pebble');
  other.drafts.flush();
  const { id: own, ...rest } = await answer;
  assert.deepEqual([rest.became, rest.from, rest.text], ['as-new', id, STRINGS['made.draft.keptAsNew']]);
  assert.deepEqual([draft(id), draft(own), readDraft(files.drafts.get(own)).name], [2, 3, 'Pebble']);
  // A page that hasn't noticed yet goes on with the old id.
  other.drafts.keep(id, colored(4), 'Pebble');
  await other.drafts.flush();
  assert.deepEqual([draft(id), draft(own), files.drafts.size], [2, 4, 2]);
  assert.deepEqual(await other.drafts.use(id, { design, source: colored(4), name: 'Pebble' }).then(({ id, became, from }) => [id, became, from]), [own, 'as-new', id]);
  assert.deepEqual([kept(id), kept(own), draft(id)], [1, 4, 2]);
  assert.deepEqual(await other.drafts.open(id), { source: colored(2), name: 'Pebble', from: 'draft' }, 'and the old one, opened anew, is the other window\'s');
});

test('a draft this window has not read is never written over', async () => {
  const { start, draft } = world(), id = newMadeId(), one = await start(), other = await start();
  one.drafts.keep(id, colored(1));
  await one.drafts.flush();
  const answer = other.drafts.keep(id, colored(2));
  await other.drafts.flush();
  assert.equal((await answer).became, 'as-new');
  assert.equal(draft(id), 1);
});

// The app looks at the file before it changes it. What another program wrote there is told then, and the request refused.
test('a draft that another program changed stays, and this drawing goes on as one of its own', async () => {
  const { start, disk, draft, files, companion: kept } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const window = await start(), { drafts } = window;
  const changedBefore = (what, n) => { window.hook = async (go, name) => {
    if (name !== what) return go();
    window.hook = null;
    const { rev } = (await disk.drafts.list()).files.find(file => file.id === id);
    throw refusal('changed', await disk.drafts.save(id, writeDraft({ source: colored(n) }), rev));
  }; };
  await drafts.open(id);
  drafts.keep(id, colored(2));
  await drafts.flush();
  changedBefore('drafts.save', 7);
  const answer = drafts.keep(id, colored(3));
  await drafts.flush();
  const { id: own, became } = await answer;
  assert.deepEqual([became, draft(id), draft(own), drafts.unsent()], ['as-new', 7, 3, []]);
  // Discarded: only the one that was seen.
  await drafts.open(id);
  changedBefore('drafts.remove', 8);
  refused(await drafts.discard(id), 'changed');
  assert.deepEqual([draft(id), files.drafts.size], [8, 2]);
  // Deleted with its companion: that goes at once, whatever it is, and what this page still held stays.
  await drafts.open(id);
  drafts.keep(id, colored(9));
  await drafts.flush();
  drafts.keep(id, colored(10));
  changedBefore('drafts.remove', 11);
  assert.equal((await drafts.remove(id)).id, id);
  await drafts.flush();
  assert.deepEqual([kept(id), [...files.drafts.values()].map(inDraft).sort((a, b) => a - b)], [null, [3, 10]]);
  assert.equal((await drafts.restore(id)).id, id);
  assert.deepEqual([kept(id), draft(id)], [1, 11]);
});

test('deleted with a draft another program changed: the drawing that was kept there goes on as one of its own', async () => {
  for (const n of [5, 2]) {                                    // (2: the other program wrote what was there already)
    const { start, disk, draft, files, companion: kept } = world(), id = newMadeId(), all = () => [...files.drafts.values()].map(inDraft).sort((a, b) => a - b);
    await disk.save(id, companion(id, 1), 0);
    const window = await start(), { drafts } = window;
    await drafts.open(id);
    drafts.keep(id, colored(2));
    await drafts.flush();
    window.hook = async (go, name) => {
      if (name !== 'drafts.remove') return go();
      window.hook = null;
      const { rev } = (await disk.drafts.list()).files.find(file => file.id === id);
      throw refusal('changed', await disk.drafts.save(id, writeDraft({ source: colored(n) }), rev));
    };
    assert.equal((await drafts.remove(id)).id, id);
    await drafts.flush();
    const own = n === 2 ? [] : [2];
    assert.deepEqual([kept(id), draft(id), all(), drafts.unsent()], [null, null, own, []], 'the companion and what the other program wrote are gone');
    assert.equal((await drafts.restore(id)).id, id);
    await drafts.flush();
    assert.deepEqual([kept(id), draft(id), all(), drafts.unsent()], [1, n, [...own, n], []]);
    // Its own goes on by itself, and what is colored since then isn't mixed up with the other one.
    if (!own.length) continue;
    const mine = [...files.drafts.keys()].find(key => key !== id);
    await drafts.open(mine);
    drafts.keep(mine, colored(3));
    await drafts.flush();
    assert.deepEqual([draft(mine), draft(id)], [3, n]);
  }
});

test('a draft another window has kept since, and then another program changed, brings back nothing older', async () => {
  const { start, disk, files } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const window = await start(), { drafts } = window, other = (await start()).drafts;
  await drafts.open(id);
  drafts.keep(id, colored(2));
  await drafts.flush();
  await other.open(id);
  other.keep(id, colored(4));
  await other.flush();
  window.hook = async (go, name) => {
    if (name !== 'drafts.remove') return go();
    window.hook = null;
    const { rev } = (await disk.drafts.list()).files.find(file => file.id === id);
    throw refusal('changed', await disk.drafts.save(id, writeDraft({ source: colored(5) }), rev));
  };
  assert.equal((await drafts.remove(id)).id, id);
  await drafts.flush();
  assert.deepEqual([...files.drafts.values()].map(inDraft).filter(n => n === 2), [], 'the older one stays gone');
});

test('discarded or used in another window, this drawing goes on as one of its own', async () => {
  for (const how of ['discard', 'use', 'remove']) {
    const { start, disk, files, draft, companion: kept } = world(), id = newMadeId();
    await disk.save(id, companion(id, 1), 0);
    const one = await start();
    await one.drafts.open(id);
    one.drafts.keep(id, colored(2), 'Pebble');
    await one.drafts.flush();
    const other = await start();
    await other.drafts.open(id);
    if (how === 'use') await other.drafts.use(id, { design, source: colored(5), name: 'Pebble' }); else await other.drafts[how](id);
    const answer = one.drafts.keep(id, colored(3), 'Pebble');
    await one.drafts.flush();
    const { id: own, became } = await answer;
    assert.deepEqual([became, own === id, draft(own), draft(id)], ['as-new', false, 3, null], how);
    assert.equal(kept(id), { discard: 1, use: 5, remove: null }[how]);
    assert.equal(files.drafts.size, 1);
  }
});

test('used again under its new id while the first use is still under way, it is one companion', async () => {
  const { start, disk, files } = world(), id = newMadeId(), one = await start(), other = await start();
  one.drafts.keep(id, colored(1));
  await one.drafts.flush();
  let go;
  other.hook = async (ask, name) => { if (name === 'made.save' && !go) await new Promise(resolve => { go = resolve; }); return ask(); };
  const kept = other.drafts.keep(id, colored(2)), first = other.drafts.use(id, { design, source: colored(2) }), { id: own } = await kept;
  assert.notEqual(own, id);
  await settle();
  const second = other.drafts.use(own, { design, source: colored(3) });
  await settle();
  go();
  assert.deepEqual([await first, await second].map(({ id, became }) => [id, became]), [[own, 'as-new'], [own, 'kept']]);
  assert.deepEqual([[...files.made.keys()], [...files.drafts.keys()]], [[own], [id]]);
});

test('a failed as-new holds the drawing under its old id, and tries again', async () => {
  const { start, draft } = world(), id = newMadeId(), one = await start(), other = await start();
  one.drafts.keep(id, colored(1));
  await one.drafts.flush();
  await other.drafts.open(id);
  one.drafts.keep(id, colored(2));
  await one.drafts.flush();
  other.hook = (go, name, [on]) => { if (name === 'drafts.save' && on !== id) throw refusal('write-failed'); return go(); };
  const answer = other.drafts.keep(id, colored(3));
  await other.drafts.flush();
  assert.deepEqual([(await answer).id, (await answer).refused.code, other.drafts.unsent().map(one => one.id)], [id, 'write-failed', [id]]);
  other.hook = null;
  await pass(5000);
  assert.deepEqual([other.drafts.unsent(), draft(id), other.drafts.all().map(({ source }) => which(source))], [[], 2, [2, 3]]);
});

test('used after its companion was changed or deleted elsewhere, it is a companion of its own', async () => {
  // elsewhere: before this window hears of anything, or right between its requests.
  for (const how of ['change', 'remove']) for (const when of ['before', 'made.save']) {
    const { start, disk, files, companion: kept } = world(), id = newMadeId();
    const { rev } = await disk.save(id, companion(id, 1), 0), window = await start(), { drafts, made } = window;
    const elsewhere = () => (how === 'change' ? disk.save(id, companion(id, 7), rev) : disk.remove(id, rev));
    await drafts.open(id);
    if (when === 'before') { await elsewhere(); await settle(); }
    else window.hook = async (go, name) => { if (name === when) { window.hook = null; await elsewhere(); } return go(); };
    const answer = await drafts.use(id, { design, source: colored(2), name: 'Pebble' });
    assert.deepEqual([answer.became, answer.from, answer.text, answer.onScreen], ['as-new', id, STRINGS['made.draft.usedAsNew'], true], `${how} ${when}`);
    assert.deepEqual([kept(id), kept(answer.id), made.drawing(answer.id).name, files.drafts.size], [how === 'change' ? 7 : null, 2, 'Pebble', 0], `${how} ${when}`);
    // From here on it's that one.
    assert.equal((await drafts.use(answer.id, { design, source: colored(3), name: 'Pebble' })).became, 'kept');
    assert.deepEqual([kept(id), kept(answer.id)], [how === 'change' ? 7 : null, 3]);
  }
});

test('a save that somebody overtakes right after it was confirmed: the drawing is not lost', async () => {
  const { start, disk, files, companion: kept } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const window = await start(), { drafts } = window;
  await drafts.open(id);
  window.hook = async (go, name) => {
    const answer = await go();
    if (name === 'made.save') { window.hook = null; await disk.save(id, companion(id, 7), answer.rev); }
    return answer;
  };
  const answer = await drafts.use(id, { design, source: colored(2), name: 'Pebble' });
  assert.deepEqual([answer.became, kept(id), kept(answer.id), files.drafts.size], ['as-new', 7, 2, 0]);
});

test('an answer that is lost, or an error that says what is there now, makes no second drawing', async () => {
  const { start, draft, files } = world(), window = await start(), { drafts } = window, id = newMadeId();
  for (const [n, now] of [[1, true], [2, false], [3, true]]) {
    window.hook = async (go, name) => { const answer = await go(); if (name !== 'drafts.save') return answer; window.hook = null; throw Object.assign(new Error('no answer'), now && { now: answer }); };
    const answer = drafts.keep(id, colored(n));
    await drafts.flush();
    assert.equal((await answer).became, now ? 'kept' : 'refused');
    drafts.keep(id, colored(n + 10));
    await drafts.flush();
    assert.deepEqual([draft(id), files.drafts.size, drafts.unsent()], [n + 10, 1, []]);
  }
});

// ---------- discarding, deleting, and undo ----------
// The host brings back what went last. After Use that is what the companion shows already.
test('a discarded drawing can not be brought back once the next one is used, and Undo says so', async () => {
  const { start, draft, companion: shown, disk } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const { drafts } = await start();
  await drafts.open(id);
  const kept = drafts.keep(id, colored(2), 'Pebble');
  await pass(800);
  assert.equal((await kept).became, 'kept');
  assert.deepEqual(await drafts.discard(id), { id });
  await drafts.open(id);
  const used = drafts.use(id, { design, source: colored(3), name: 'Pebble' });
  await pass(800);
  assert.equal((await used).became, 'kept');
  refused(await drafts.undoDiscard(id), 'gone');
  assert.deepEqual([draft(id), shown(id)], [null, 3]);
});

test('a discarded draft comes back with what had not been sent yet', async () => {
  const { start, disk, draft, companion: kept, files } = world(), [id, fresh] = [newMadeId(), newMadeId()];
  await disk.save(id, companion(id, 1), 0);
  const { drafts } = await start();
  await drafts.open(id);
  drafts.keep(id, colored(2), 'Pebble');
  await drafts.flush();
  const late = drafts.keep(id, colored(3), 'Pebble');
  assert.deepEqual(await drafts.discard(id), { id });
  assert.deepEqual([(await late).became, draft(id), kept(id), drafts.all(), drafts.unsent()], ['discarded', null, 1, [], []]);
  assert.deepEqual(await drafts.undoDiscard(id), { id });
  await settle();
  assert.deepEqual([draft(id), drafts.unsent()], [3, []]);
  refused(await drafts.undoDiscard(id), 'gone');
  // One that was never sent at all.
  drafts.keep(fresh, colored(4));
  await drafts.discard(fresh);
  await pass(5000);
  assert.equal(files.drafts.has(fresh), false);
  await drafts.undoDiscard(fresh);
  await settle();
  assert.equal(draft(fresh), 4);
  refused(await drafts.discard(newMadeId()), 'gone');
});

test('a draft that somebody changed meanwhile is not discarded unseen', async () => {
  const { start, disk, draft } = world(), id = newMadeId(), window = await start(), { drafts } = window;
  drafts.keep(id, colored(1));
  await drafts.flush();
  window.hook = async (go, name) => { if (name === 'drafts.remove') { window.hook = null; await disk.drafts.save(id, writeDraft({ source: colored(2) }), 1); } return go(); };
  refused(await drafts.discard(id), 'changed');
  assert.equal(draft(id), 2);
  assert.deepEqual(await drafts.discard(id), { id });
});

test('a discard that fails says that it could not be deleted, and the draft is still there', async () => {
  const { start, draft } = world(), id = newMadeId(), window = await start(), { drafts } = window;
  drafts.keep(id, colored(1));
  await drafts.flush();
  window.hook = failing('drafts.remove', 'write-failed');
  const answer = await drafts.discard(id);
  refused(answer, 'not-deleted');
  assert.equal(answer.refused.text, STRINGS['made.no.not-deleted']);
  assert.equal(draft(id), 1);
  window.hook = null;
  assert.deepEqual(await drafts.discard(id), { id });
});

test('a deleted companion takes its draft along, draft first, and both come back, draft first', async () => {
  const { start, disk, changes, draft, companion: kept, files } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const window = await start(), { drafts, made } = window;
  await made.setOnScreen(id, true);
  await drafts.open(id);
  drafts.keep(id, colored(2), 'Pebble');
  await drafts.flush();
  drafts.keep(id, colored(3), 'Pebble');
  changes.length = 0;
  assert.deepEqual(await drafts.remove(id), { id, rev: 2 }, 'the number of the deletion, for its undo');
  assert.deepEqual([files.made.size, files.drafts.size], [0, 0]);
  assert.deepEqual(await drafts.restore(id), { id, onScreen: true });
  assert.deepEqual(changes.map(({ kind, text }) => `${kind} ${text === null ? 'gone' : 'there'}`).filter((one, i, all) => one !== all[i - 1]), ['drafts there', 'drafts gone', 'made gone', 'drafts there', 'made there'],
    'written first: that it goes along');
  await pass(800);
  assert.deepEqual([kept(id), draft(id), window.isOn(id)], [1, 3, true]);
  assert.equal((await drafts.use(id, { design, source: colored(4), name: 'Pebble' })).became, 'kept', 'and they still belong together');
  assert.equal(kept(id), 4);
});

test('a draft that was discarded before does not come back with its companion', async () => {
  const { start, disk, files } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const { drafts } = await start();
  await drafts.open(id);
  drafts.keep(id, colored(2), 'Pebble');
  await drafts.discard(id);
  await drafts.remove(id);
  assert.deepEqual(await drafts.restore(id), { id, onScreen: false });
  assert.deepEqual([files.made.size, files.drafts.size], [1, 0]);
});

test('a companion that can not be deleted keeps its draft, and one without a draft is just deleted', async () => {
  const { start, disk, draft, companion: kept, files } = world(), [id, other] = [newMadeId(), newMadeId()];
  for (const one of [id, other]) await disk.save(one, companion(one, 1), 0);
  const window = await start(), { drafts } = window;
  await drafts.open(id);
  drafts.keep(id, colored(2), 'Pebble');
  await drafts.flush();
  for (const what of ['drafts.remove', 'made.remove']) {
    window.hook = failing(what, 'write-failed');
    assert.equal((await drafts.remove(id)).refused.code, 'not-deleted');
    assert.deepEqual([kept(id), draft(id)], [1, 2], what);
  }
  window.hook = null;
  assert.equal((await drafts.remove(other)).id, other);
  assert.deepEqual([...files.made.keys()], [id]);
});

test('when only the draft can not come back, its companion does, and the draft can be asked for again', async () => {
  const { start, disk, draft, companion: kept } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const window = await start(), { drafts } = window;
  await drafts.open(id);
  drafts.keep(id, colored(2), 'Pebble');
  await drafts.flush();
  await drafts.remove(id);
  window.hook = failing('drafts.restore', 'write-failed');
  assert.deepEqual(await drafts.restore(id), { id, onScreen: false, draft: { code: 'write-failed', text: words('write-failed') } });
  assert.deepEqual([kept(id), draft(id)], [1, null]);
  window.hook = null;
  assert.deepEqual(await drafts.restore(id), { id, onScreen: false });
  assert.equal(draft(id), 2);
});

// What this page goes on with after an undo has to be what its work was painted on. The rest of these are about that.
const asNew = async ({ drafts }, does) => {                    // what is said to go on as a new one while `does` runs, [from, id, text]
  const said = [], stop = drafts.on((id, answer) => { if (answer?.became === 'as-new') said.push([answer.from, id, answer.text]); });
  const answer = await does();
  await settle();
  stop();
  return [answer, said];
};
const colors = ({ drafts }) => drafts.all().map(({ source }) => which(source)).sort((a, b) => a - b);

test('discarding takes the draft that was open here, not a newer one that was only heard of', async () => {
  const { start, draft } = world(), id = newMadeId(), one = await start();
  one.drafts.keep(id, colored(1));
  await one.drafts.flush();
  const two = await start();
  await two.drafts.open(id);
  two.drafts.keep(id, colored(2));
  await two.drafts.flush();
  await settle();
  refused(await one.drafts.discard(id), 'changed');
  assert.equal(draft(id), 2);
  // Nothing is open any more, so it's the one in the list now.
  assert.deepEqual([colors(one), await one.drafts.discard(id), draft(id)], [[2], { id }, null]);
  assert.deepEqual([await one.drafts.undoDiscard(id), draft(id)], [{ id }, 2]);
  // Work that wasn't sent yet goes on beside the newer one.
  await one.drafts.open(id);
  two.drafts.keep(id, colored(3));
  await two.drafts.flush();
  await settle();
  one.drafts.keep(id, colored(4));
  const [answer, said] = await asNew(one, () => one.drafts.discard(id));
  refused(answer, 'changed');
  assert.deepEqual([said.map(([from]) => from), draft(id), colors(one)], [[id], 3, [3, 4]]);
});

test('Undo with another draft in its place: that one stays, and the discarded one comes back as a new one', async () => {
  const { start, disk, draft } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const one = await start(), two = await start();
  // With what one had sent, and with something newer.
  for (const [n, late] of [[2, null], [3, 4]]) {
    await one.drafts.open(id);
    one.drafts.keep(id, colored(n), 'Moss');
    await one.drafts.flush();
    if (late) one.drafts.keep(id, colored(late), 'Moss');
    assert.deepEqual(await one.drafts.discard(id), { id });
    await two.drafts.open(id);
    two.drafts.keep(id, colored(9));
    await two.drafts.flush();
    await settle();
    const [answer, said] = await asNew(one, () => one.drafts.undoDiscard(id));
    assert.deepEqual([answer.became, answer.from, answer.text], ['as-new', id, STRINGS['made.draft.backAsNew']]);
    assert.deepEqual([draft(id), draft(answer.id), said], [9, late ?? n, [[id, answer.id, answer.text]]]);
    assert.equal(one.drafts.all().find(one => one.id === answer.id).name, 'Moss');
    refused(await one.drafts.undoDiscard(id), 'gone');
    await one.drafts.discard(answer.id);
    assert.deepEqual(await one.drafts.discard(id), { id });
  }
});

test('what was begun here since stays too, and what comes back goes on beside it', async () => {
  const { start, disk, draft } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const window = await start(), { drafts } = window;
  await drafts.open(id);
  drafts.keep(id, colored(2));
  await drafts.flush();
  drafts.keep(id, colored(3));
  await drafts.discard(id);
  await drafts.open(id);
  drafts.keep(id, colored(4));
  await drafts.flush();
  const [answer, said] = await asNew(window, () => drafts.undoDiscard(id));
  assert.deepEqual([answer.became, said.length, draft(id), draft(answer.id), drafts.unsent()], ['as-new', 1, 4, 3, []]);
  drafts.keep(id, colored(5));
  await drafts.flush();
  assert.deepEqual([draft(id), draft(answer.id)], [5, 3], 'and each goes on on its own');
});

test('when what comes back is newer than what this page had painted on, both stay', async () => {
  const late = [], { start, disk, draft, companion: kept } = world({ tells: (give, window) => (window.deaf ? late.push(give) : give()) }), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const one = await start(), two = await start();
  await one.drafts.open(id);
  one.drafts.keep(id, colored(2));
  await one.drafts.flush();
  await settle();
  await two.drafts.open(id);
  one.deaf = true;                                             // (it hears of the other window's change only later)
  two.drafts.keep(id, colored(7));
  await two.drafts.flush();
  one.drafts.keep(id, colored(3));
  // (What only this page has is kept before anything goes, and the other window's drawing has its place by then.)
  const [gone, said] = await asNew(one, () => one.drafts.remove(id));
  assert.deepEqual([gone.id, draft(id)], [id, null]);
  const answer = await one.drafts.restore(id);
  one.deaf = false;
  for (const give of late) give();
  assert.deepEqual([answer, kept(id), draft(id), said.length], [{ id, onScreen: false }, 1, 7, 1]);
  assert.deepEqual([said[0][0], draft(said[0][1])], [id, 3]);
  assert.deepEqual([colors(one), one.drafts.unsent()], [[3, 7], []]);
});

test('a draft that came back is still the one this page works on', async () => {
  const { start, disk, draft, files } = world(), id = newMadeId();
  await disk.save(id, companion(id, 1), 0);
  const { drafts } = await start();
  await drafts.open(id);
  let n = 1;
  for (const [away, back] of [['discard', 'undoDiscard'], ['remove', 'restore']]) {
    drafts.keep(id, colored(++n));
    await drafts.flush();
    await drafts[away](id);
    await drafts[back](id);
    const kept = drafts.keep(id, colored(++n));
    await drafts.flush();
    assert.deepEqual([(await kept).became, draft(id), files.drafts.size], ['kept', n, 1], back);
  }
});

test('what an undo is bringing back counts as not kept until the answer is there, and a closing window waits for it', async () => {
  for (const [away, back] of [['discard', 'undoDiscard']]) {   // (what goes with its companion is kept before that)
    const { start, disk, draft } = world(), id = newMadeId();
    await disk.save(id, companion(id, 1), 0);
    const window = await start(), { drafts } = window;
    await drafts.open(id);
    drafts.keep(id, colored(2));
    await drafts.flush();
    drafts.keep(id, colored(3));                               // (never sent: it's only on this page)
    await drafts[away](id);
    assert.deepEqual(drafts.unsent(), [], `${away}: nothing is held back for one that is gone`);
    let answers;
    window.hook = (go, name) => (name === 'drafts.restore' ? new Promise(resolve => { answers = resolve; }).then(go) : go());
    const undone = drafts[back](id);
    await settle();
    assert.deepEqual(drafts.unsent().map(one => one.id), [id], back);
    let left = null;
    drafts.flush().then(unsent => { left = unsent; });
    await settle();
    assert.equal(left, null, `${back}: it waits for the answer`);
    answers();
    assert.deepEqual([(await undone).id, await settle(), left, draft(id)], [id, undefined, [], 3], back);
  }
});

test('when a draft can not come back, what was never sent is still kept here, and sent as soon as that works', async () => {
  for (const [away, back] of [['discard', 'undoDiscard'], ['remove', 'restore']]) {
    const { start, disk, draft, files } = world(), id = newMadeId();
    await disk.save(id, companion(id, 1), 0);
    const window = await start(), { drafts } = window;
    await drafts.open(id);
    drafts.keep(id, colored(2));
    await drafts.flush();
    drafts.keep(id, colored(3));
    await drafts[away](id);
    window.hook = (go, name) => { if (['drafts.restore', 'drafts.save'].includes(name)) throw refusal('write-failed'); return go(); };
    const answer = await drafts[back](id);
    assert.equal((answer.refused ?? answer.draft).code, 'write-failed', back);
    // (What goes with its companion is kept before that, so then the host has it.)
    const isOnlyHere = away === 'discard';
    assert.deepEqual([drafts.unsent().map(one => one.id), (await drafts.flush()).length, colors(window)], isOnlyHere ? [[id], 1, [3]] : [[], 0, []], back);
    window.hook = null;
    await pass(5000);
    assert.deepEqual([draft(id), files.drafts.size, drafts.unsent()], isOnlyHere ? [3, 1, []] : [null, 0, []], back);
    assert.equal((await drafts[back](id)).id, id);
    assert.equal(draft(id), 3);
  }
});

test('Delete that fails halfway and can not put the draft back: it is not lost, also with a second Delete', async () => {
  for (const late of [null, 3]) {
    const { start, disk, draft, companion: kept } = world(), id = newMadeId();
    await disk.save(id, companion(id, 1), 0);
    const window = await start(), { drafts } = window;
    await drafts.open(id);
    drafts.keep(id, colored(2));
    await drafts.flush();
    if (late) drafts.keep(id, colored(late));
    window.hook = (go, name) => { if (['made.remove', 'drafts.restore', 'drafts.save'].includes(name)) throw refusal('write-failed'); return go(); };
    const answer = await drafts.remove(id);
    // (A newer stroke that can't be kept: nothing goes at all.)
    assert.deepEqual([answer.refused.code, answer.draft?.code, kept(id), draft(id)], ['not-deleted', ...late ? [undefined, 1, 2] : ['write-failed', 1, null]]);
    assert.deepEqual(drafts.unsent().map(one => one.id), late ? [id] : []);
    window.hook = null;
    assert.equal((await drafts.remove(id)).id, id);
    assert.deepEqual([kept(id), draft(id), drafts.unsent()], [null, null, []]);
    assert.deepEqual(await drafts.restore(id), { id, onScreen: false });
    assert.deepEqual([kept(id), draft(id)], [1, late ?? 2]);
  }
});

test('a drawing whose squares were all erased comes back with its companion, sent before or not', async () => {
  for (const sent of [true, false]) {
    const { start, disk, files, companion: kept } = world(), id = newMadeId();
    await disk.save(id, companion(id, 1), 0);
    const { drafts } = await start();
    await drafts.open(id);
    drafts.keep(id, emptySource(), 'Pebble');
    if (sent) await drafts.flush();
    await drafts.remove(id);
    assert.deepEqual(await drafts.restore(id), { id, onScreen: false });
    await drafts.flush();
    assert.deepEqual([kept(id), readDraft(files.drafts.get(id) ?? null).source, drafts.all().map(one => one.id)], [1, emptySource(), [id]], `sent: ${sent}`);
  }
});

// ---------- by chance ----------
// Up to three windows on one disk color, use, discard, undo, delete and restore, while requests fail, are answered late,
// in another order or never, and changes are told late and twice. Any window can be closed at any moment, and all of them.
// Every color is painted on what its window had: after each step, all that was confirmed as kept has to be on the disk,
// itself or what somebody painted on it, unless a person threw it away. And a companion changes only while it's used.
async function byChance(seed) {
  const random = randomFrom(seedOf(`drafts ${seed}`)), chance = p => random() < p, one = list => list[Math.floor(random() * list.length)];
  const never = chance(0.5) ? 0.04 : 0, trail = [];
  let calm = false;
  const waiting = [];                                          // { key, go }: what happens next is one of these; those with the same key in order
  const sometime = (key = null) => (calm && !waiting.length ? Promise.resolve() : new Promise(go => waiting.push({ key, go })));
  const next = () => {
    const first = waiting.filter(({ key }, i) => key === null || waiting.findIndex(other => other.key === key) === i), it = one(first);
    waiting.splice(waiting.indexOf(it), 1);
    it.go();
  };
  const { disk, files, open, windows, changes } = world({
    async hook(go, name, [id], window) {
      await sometime(`${window.n} ${name.split('.')[0]} ${id}`);
      if (window.closed) return new Promise(() => {});
      const now = () => { const kind = name.split('.')[0], last = changes.findLast(change => change.kind === kind && change.id === id); return last && { id, rev: revs[kind].get(id), text: last.text }; };
      if (!calm && name !== 'made.list' && name !== 'drafts.list' && chance(0.12)) { await sometime(); throw refusal('write-failed', now()); }
      let error = null;
      const answer = await go().catch(e => { error = e; });
      if (!calm && chance(never)) return new Promise(() => {});
      if (!calm && !error && name === 'drafts.save' && chance(0.05)) error = Object.assign(new Error('no answer'), chance(0.5) && { now: now() });
      await sometime();
      if (error) throw error;
      return answer;
    },
    tells(give) { for (let times = chance(0.15) ? 2 : 1; times; times--) sometime().then(give); },
  });
  const revs = { made: new Map(), drafts: new Map() };
  disk.subscribe(({ id, rev }) => revs.made.set(id, rev));
  disk.drafts.subscribe(({ id, rev }) => revs.drafts.set(id, rev));

  const parent = new Map(), confirmed = new Set(), thrown = new Set(), using = new Map(), throwing = [];   // colors
  const wrong = [];
  let colors = 0;
  const paint = on => { parent.set(++colors, on); return colors; };
  const isOn = (n, of) => { for (; n != null; n = parent.get(n)) if (n === of) return true; return false; };
  // Every change as it happens: what is asked for right then says whether it may.
  function judge(kind, { id }) {
    const { before, text } = changes.at(-1), [was, now] = [before, text].map(kind === 'made' ? inCompanion : inDraft);
    if (now === null) { if (throwing.some(one => one.id === id)) thrown.add(was); }
    else if (was !== null && !isOn(now, was)) wrong.push(`${kind} ${id}: ${now} was written over ${was}, which it isn't painted on`);
    if (kind === 'made' && now !== null && now !== was && !using.get(now) && !thrown.has(now)) wrong.push(`the companion ${id} changed to ${now}, which nobody uses`);
  }
  disk.subscribe(change => judge('made', change));
  disk.drafts.subscribe(change => judge('drafts', change));
  function check() {
    assert.deepEqual(wrong, []);
    const there = [...[...files.drafts.values()].map(inDraft), ...[...files.made.values()].map(inCompanion), ...thrown];
    for (const color of confirmed) assert.ok(there.some(n => isOn(n, color)), `${color} was kept, and is gone`);
  }

  // A person at a window: what the editor has open, and what they do next.
  function sit(window) {
    const { drafts } = window;
    let has = null;                                            // { id, color, name }
    const follow = (mine, answer) => { if (answer?.became === 'as-new' && mine.id === answer.from) mine.id = answer.id; };
    // (`throwing` lasts as long as it's asked for: what is taken away meanwhile was thrown away by somebody.)
    const asking = (id, promise) => { const it = { id }; throwing.push(it); return promise.finally(() => throwing.splice(throwing.indexOf(it), 1)); };
    const color = () => {
      const mine = has, painted = mine.color = paint(mine.color);
      drafts.keep(mine.id, colored(painted), mine.name).then(answer => { follow(mine, answer); if (['kept', 'as-new'].includes(answer.became)) confirmed.add(painted); });
    };
    return {
      fresh() { has = { id: newMadeId(), color: null, name: one([null, 'Pebble', 'Moss']) }; color(); },
      color() { if (has) color(); },
      open() {
        const id = one([...files.drafts.keys(), ...files.made.keys(), null]);
        if (id) { has = null; drafts.open(id).then(({ source, name }) => { if (source) has = { id, color: which(source), name }; }); }
      },
      use() {
        if (!has) return;
        const mine = has, used = mine.color;
        using.set(used, (using.get(used) ?? 0) + 1);
        drafts.use(mine.id, { design, source: colored(used), name: mine.name }).then(answer => {
          follow(mine, answer);
          if (['kept', 'as-new'].includes(answer.became)) confirmed.add(used);
          using.set(used, using.get(used) - 1);
        });
      },
      discard() { const id = has?.id ?? one([...files.drafts.keys(), null]); if (!id) return; if (has?.id === id) has = null; asking(id, drafts.discard(id)); },
      undoDiscard() { drafts.undoDiscard(one([...revs.drafts.keys(), newMadeId()])); },
      remove() { const id = one([...files.made.keys(), null]); if (id) asking(id, drafts.remove(id)); },
      restore() { drafts.restore(one([...revs.made.keys(), newMadeId()])); },
      flush() { drafts.flush(); },
    };
  }
  const people = new Map(), start = () => { const window = open(); people.set(window, sit(window)); };
  const still = () => windows.filter(window => !window.closed);
  const { error } = console;
  console.error = () => {};                                    // (what fails is said there)
  try {
    start();
    for (let step = 0; step < 220; step++) {
      const here = still(), luck = random();
      if (waiting.length && luck < 0.6) { trail.push('next'); next(); } else if (luck < 0.68) { trail.push('time'); mock.timers.tick(one([100, 800, 5000])); }
      else if (luck < 0.69 && here.length) { trail.push('close'); one(here).close(); } else if (luck < 0.695) { trail.push('stop'); for (const window of here) window.close(); }
      else if ((luck < 0.71 && here.length < 3) || !here.length) { trail.push('start'); start(); } else {
        const window = one(here), does = one(['fresh', 'open', 'open', 'color', 'color', 'color', 'color', 'use', 'use', 'discard', 'undoDiscard', 'remove', 'restore', 'flush']);
        trail.push(`${window.n} ${does}`);
        people.get(window)[does]();
      }
      await settle(4);
      check();
    }
    // Nothing fails any more: everything a window still has gets to the disk, unless an answer never came.
    calm = true;
    const calmDown = async () => { for (let i = 0; i < 40; i++) { while (waiting.length) { next(); await settle(3); } mock.timers.tick(5000); await settle(4); } };
    await calmDown();
    check();
    for (const { drafts } of still()) if (!never) assert.deepEqual(drafts.unsent(), []);
    // After another start, what is there is listed: every draft that says something else than its companion.
    for (const window of still()) window.close();
    start();
    await calmDown();
    check();
    const { drafts } = windows.at(-1), listed = new Set(drafts.all().map(({ id }) => id));
    for (const [id, text] of files.drafts) assert.equal(listed.has(id), true, `${id} (${inDraft(text)}) is hidden`);
  } catch (e) {
    throw new Error(`sequence ${seed} (DRAFT_START=${seed} DRAFT_RUNS=1): ${e.message}\nafter ${trail.slice(-40).join(', ')}
files: ${changes.map(({ kind, id, before, text }) => `${kind} ${id.slice(-3)} ${[before, text].map(kind === 'made' ? inCompanion : inDraft).join('>')}`).join(', ')}
painted on: ${[...parent].map(([n, on]) => `${n}<${on}`).join(' ')}; thrown away: ${[...thrown]}`, { cause: e });
  } finally {
    console.error = error;
    for (const window of still()) window.close();
  }
  return { kept: confirmed.size, companions: changes.filter(({ kind, text }) => kind === 'made' && text).length };
}
test(`${RUNS} sequences by chance, from number ${START}: nothing that was kept is lost, and companions change only when used`, async () => {
  const seen = { kept: 0, companions: 0 };
  for (let seed = START; seed < START + RUNS; seed++) for (const [what, n] of Object.entries(await byChance(seed))) seen[what] += n;
  if (RUNS >= 20) assert.ok(seen.kept > RUNS * 5 && seen.companions > RUNS, JSON.stringify(seen));   // (it does what it says)
});
