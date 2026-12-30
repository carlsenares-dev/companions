// A person's animations for companions that are there already: made, kept, played, changed, renamed, switched off, deleted and brought back
// (maker/own-animations.js). From outside: what each call answers, which files there are then, and what the app has as chosen, over a host
// that refuses, answers late or never answers.
//   node --test tools/own-animations-from-outside.test.mjs            OWN_ANIMATIONS=<a file>: the module from there
import { BIT, JELLY, MOMENTS, PICKED, accepted, createAnimations, designOf, draftRowOf, drawn, fileOf, flightless, gate, idFor, inDraft, inEditor, inFile, isSwitched, later, listOf, moduleTest, redrawn, refused, restsOf, rowOf, scenario, settle, whoHas, words } from './lib/animation-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { isMadeId, readDraft, readKept, writeDraft } from '../engine/made-file.js';
import { cleanAnimation, writeAnimation, writeSkin } from '../engine/own-file.js';
import { fitPlay, restsIn } from '../engine/own-play.js';
import { mainOf } from '../engine/at-rest.js';
import { openColoring } from '../maker/coloring.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { emptySource, paint } from '../maker/source.js';
import { madeOf, sixOf } from './lib/our-plays.mjs';

const FILE = import.meta.url, scene = (name, run, options) => scenario(FILE, name, run, options);
const sorted = ids => [...ids].sort(), [first, second, third] = [idFor(1), idFor(2), idFor(3)];
const NAME = { walk: 'When it walks', fly: 'When it flies', sleep: 'When it sleeps', attack: 'When a bug turns up', fight: 'In a fight', idle: 'Now and then', dance: 'When it dances',
  hop: 'When it hops', travel: 'When it goes far', pointer: 'When it plays with the pointer', win: 'When it wins', lose: 'When it loses' };
const pencil = '#c04020';

// ---------- what a person does ----------
// A file from somebody, taken in: an animation with that number.
async function take(finish, window, n, { id = idFor(n), as = 'idle', name = `Move ${n}`, companion = whoHas(as), ...how } = {}) {
  return accepted(await finish(window.made.takeIn(fileOf(n, { id, as, name, companion, ...how }))), id).id;
}
// A new one with one step in it, which is kept as a draft: { id, out, name, companion }.
async function begin(finish, window, n, { as = 'idle', name = 'Hop', companion = whoHas(as) } = {}) {
  const { id } = accepted(await finish(window.animations.open(companion, { as }))), out = drawn(n, { companion, as, id });
  accepted(await finish(window.animations.keep(companion, id, out, name)), id);
  return { id, out, name, companion };
}
// One that is there is opened again and changed in one step.
async function change(finish, window, id, n, { companion = BIT, name } = {}) {
  const opened = accepted(await finish(window.animations.open(companion, { animation: id })), id), out = later(inEditor(opened), n);
  accepted(await finish(window.animations.keep(companion, id, out, name ?? opened.editor.name)), id);
  return { id, out, name: name ?? opened.editor.name, companion };
}
const use = (window, { id, out, name, companion = BIT }) => window.animations.use(companion, id, { ...out, name });
const choose = (window, companion, as, id) => (isSwitched(as) ? window.animations.turn(companion, id, true) : window.animations.pick(companion, as, id));
const slot = (as, id) => (isSwitched(as) ? id : as), valueOf = (as, id) => (isSwitched(as) ? true : id);

// What the app has, what this window has and what the list says about it are one thing.
function chosen(world, window, companion, as, id, isOn = true) {
  const has = isSwitched(as) ? isOn : isOn ? id : null;
  assert.deepEqual([world.chosen(companion, slot(as, id)), window.chosen(companion, slot(as, id))], [has, has], `${NAME[as]}: the app and the window`);
  const row = rowOf(window, companion, id);
  if (row) assert.equal(row.on, isOn, `${NAME[as]}: the list says whether it's on`);
}
const writesIn = window => window.asked.map(([what]) => what).filter(what => /\.(save|remove|restore)$/.test(what));
const skinOf = (id, color, name = 'Sunset') => { const coloring = openColoring(designOf(BIT), { id, name }); coloring.choose(['B'], color); return coloring.result(); };

// ---------- the calls ----------
moduleTest(FILE, 'It has every call, and for the same runtime it’s the same one again.', {}, async () => {
  const { animationWindows } = await import('./lib/animation-windows.mjs'), world = animationWindows(), one = await world.start(), two = await world.start();
  try {
    for (const call of ['canHave', 'list', 'open', 'keep', 'use', 'beforeUse', 'pick', 'turn', 'rename', 'remove', 'removeForGood', 'restore', 'replace', 'discard', 'undoDiscard', 'unfinished', 'unsent', 'flush', 'on']) assert.equal(typeof one.animations[call], 'function', call);
    assert.equal(createAnimations(one.parts), one.animations);
    assert.notEqual(one.animations, two.animations);
  } finally { for (const window of world.windows) window.close(); }
});

scene('The menu offers animations for Bit, a jellyfish and Clawd. A used drawing can also start one.', async ({ finish, world }) => {
  const window = await world({ here: [BIT, JELLY, 'clawd'] }).start(), { id } = await window.made.addDrawn(idFor(70), await drawing(1));
  assert.deepEqual([BIT, JELLY, 'clawd', id, 'nobody'].map(one => window.animations.canHave(one)), [true, true, true, false, false]);
  for (const one of [id, 'nobody']) {
    const { animations, drafts } = listOf(window, one);
    assert.deepEqual([animations, drafts], [[], []]);
    const opened = await finish(window.animations.open(one));
    if (one === id) accepted(opened); else refused(opened);
    const cleared = await finish(window.animations.pick(one, 'walk', null));
    if (one === id) assert.equal(cleared.refused, undefined); else refused(cleared);
  }
});

async function drawing(number) {
  const { build } = await import('../maker/plans/free.js'), name = `Pebble ${number}`, squares = [2, 3, 4].flatMap(r => [2, 3, 4, 5].map(c => [c, r])), source = paint(emptySource('floats', 8, 8), 'front', squares, '#527b90');
  return { name, source, design: build(source, { name }).design };
}

scene('A day with a hop: begun, left in the middle, finished the next day, played, changed, renamed, switched off, deleted and brought back.', async ({ finish, world: make }) => {
  const world = make();
  let window = await world.start();
  const opened = accepted(await finish(window.animations.open(BIT, { as: 'idle' }))), { id } = opened;
  assert.equal(opened.from, 'new');
  assert.deepEqual(opened.editor.design, designOf(BIT));
  let work = createPlayWork(opened.editor);
  assert.equal(work.id, id, 'the editor makes it under the id it was opened with');
  work.begin('hop');
  const colorOne = (i, color) => { work.show(i); const { art } = work.picture(), r = art.findIndex(row => /[^.]/.test(row)); work.choose(color); work.press([art[r].search(/[^.]/), r]); };
  const partsOf = ({ play: { name, ...play }, colors, follows, on }) => ({ play, colors, follows, on });
  colorOne(0, pencil);
  accepted(await finish(window.animations.keep(BIT, id, work.result().out, 'Hop')), id);
  colorOne(1, '#20a040');
  const half = work.result().out;
  accepted(await finish(window.animations.keep(BIT, id, half, 'Hop')), id);
  assert.deepEqual([world.files.made.size, listOf(window, BIT).animations, listOf(window, BIT).drafts.map(({ id: its, name, as }) => [its, name, as ?? 'idle'])], [0, [], [[id, 'Hop', 'idle']]]);

  window.close();
  window = await world.start();
  assert.deepEqual(listOf(window, BIT).drafts.map(({ id: its, name }) => [its, name]), [[id, 'Hop']]);
  const again = accepted(await finish(window.animations.open(BIT, { animation: id })), id);
  assert.deepEqual([again.from, again.editor.name], ['draft', 'Hop']);
  assert.deepEqual(partsOf(inEditor(again)), partsOf(half));
  work = createPlayWork(again.editor);
  assert.deepEqual(partsOf(work.result().out), partsOf(half), 'the editor goes on with just what was kept');
  colorOne(2, '#4040c0');
  const whole = work.result().out;
  accepted(await finish(window.animations.keep(BIT, id, whole, 'Hop')), id);
  const used = accepted(await finish(use(window, { id, out: whole, name: 'Hop' })), id);
  assert.deepEqual([used.on, used.why, used.pushed], [true, null, []]);
  assert.deepEqual([world.files.drafts.size, [...world.files.made.keys()]], [0, [id]]);
  assert.deepEqual([partsOf(world.fileOf(id)), world.fileOf(id).name, world.fileOf(id).for], [partsOf(whole), 'Hop', BIT]);
  const check = ({ name = 'Hop', on = true, draft = false }) => {
    const { animations, drafts, missing } = listOf(window, BIT);
    assert.deepEqual([animations.map(row => [row.id, row.name, row.as, row.on, restsOf(row), row.draft, row.locked]), drafts, missing], [[[id, name, 'idle', on, null, draft, false]], [], []]);
    chosen(world, window, BIT, 'idle', id, on);
    assert.deepEqual(window.playing(BIT, 'idle'), on ? [id] : []);
  };
  check({});

  const next = accepted(await finish(window.animations.open(BIT, { animation: id })), id);
  assert.equal(next.from, 'kept');
  work = createPlayWork(next.editor);
  colorOne(0, '#808000');
  const changed = work.result().out;
  accepted(await finish(window.animations.keep(BIT, id, changed, 'Hop')), id);
  check({ draft: true });
  assert.deepEqual(partsOf(world.fileOf(id)), partsOf(whole), 'what Bit does stays as it was until it’s used');
  accepted(await finish(use(window, { id, out: changed, name: 'Hop' })), id);
  assert.deepEqual(partsOf(world.fileOf(id)), partsOf(changed));
  check({});
  accepted(await finish(window.animations.rename(BIT, id, 'Leap')), id);
  check({ name: 'Leap' });
  accepted(await finish(window.animations.turn(BIT, id, false)), id);
  check({ name: 'Leap', on: false });
  accepted(await finish(window.animations.turn(BIT, id, true)), id);
  check({ name: 'Leap' });
  const text = world.files.made.get(id), gone = accepted(await finish(window.animations.remove(BIT, id)), id);
  assert.deepEqual([listOf(window, BIT).animations, world.files.made.size, window.playing(BIT, 'idle')], [[], 0, []]);
  accepted(await finish(window.animations.restore(BIT, id, gone.rev)), id);
  assert.equal(world.files.made.get(id), text);
  check({ name: 'Leap' });
});

for (const as of MOMENTS) scene(`${NAME[as]}: an animation begun for it is played at that moment, and opened again the editor gives back just what was kept.`, async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), companion = whoHas(as), others = PICKED.filter(one => one !== as), isDance = as === 'dance';
  const opened = accepted(await finish(window.animations.open(companion, { as }))), { id } = opened;
  assert.deepEqual([isDance ? as : createPlayWork(opened.editor).state().as, opened.editor.id], [as, id]);   // (the editor itself has no dances yet)
  const out = drawn(5, { companion, as, id }), answer = accepted(await finish(use(window, { id, out, name: 'Mine', companion })), id);
  assert.deepEqual([answer.on, answer.why, answer.pushed], [true, null, []]);
  chosen(world, window, companion, as, id);
  assert.deepEqual([window.playing(companion, as), others.map(other => world.chosen(companion, other))], [[id], others.map(() => null)]);
  const [row] = listOf(window, companion).animations;
  assert.deepEqual([row.id, row.name, row.as, row.on, restsOf(row)], [id, 'Mine', as, true, null]);
  const again = accepted(await finish(window.animations.open(companion, { animation: id })), id), { play, colors, follows, on } = world.fileOf(id);
  assert.equal(again.from, 'kept');
  assert.deepEqual({ ...inEditor(again), play: { ...inEditor(again).play, name: play.name } }, { play, colors, follows, on });
  const { out: given, problem } = createPlayWork(again.editor).result();
  if (isDance) assert.deepEqual([again.editor.play.as, given.play.pictures], [as, play.pictures]);
  else assert.deepEqual([problem, given.colors, given.follows, given.on, given.play.pictures], [null, colors, follows, on, play.pictures]);
  assert.equal(world.files.drafts.size, 0, 'nothing is kept of looking at it');
});

scene('The editor gets the companion as we made it, without the skin and the animations a person has for it.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  accepted(await finish(window.made.takeIn(writeSkin({ for: BIT, skin: skinOf(idFor(50), '#b56132') }))));
  accepted(await finish(window.skins.wear(BIT, idFor(50))));
  await take(finish, window, 1, { as: 'walk' });
  await take(finish, window, 2);
  accepted(await finish(window.animations.pick(BIT, 'walk', first)), first);
  assert.ok(window.runtime.inspect.all[BIT].design.plays.length, 'the companion itself has them');
  for (const how of [{ as: 'sleep' }, { animation: first }, { animation: second }]) assert.deepEqual(accepted(await finish(window.animations.open(BIT, how))).editor.design, designOf(BIT));
});

// ---------- a draft ----------
scene('As long as nobody has begun there is no draft, and one that was begun and undone again leaves nothing.', async ({ finish, tick, world: make }) => {
  const world = make(), window = await world.start(), { id } = accepted(await finish(window.animations.open(BIT, { as: 'idle' })));
  const empty = () => assert.deepEqual([world.files.drafts.size, listOf(window, BIT).drafts, listOf(window, BIT).animations, window.animations.unsent()], [0, [], [], []]);
  accepted(await finish(window.animations.keep(BIT, id, null, '', 'none')), id);
  empty();
  accepted(await finish(window.animations.keep(BIT, id, drawn(3, { id }), 'Hop')), id);
  assert.equal(world.draftsOf(BIT, id)[0]?.number, 3);
  accepted(await finish(window.animations.keep(BIT, id, null, 'Hop', 'none')), id);
  await tick(6000);
  empty();
  // It goes on from there as before.
  accepted(await finish(window.animations.keep(BIT, id, drawn(4, { id }), 'Hop')), id);
  assert.deepEqual(world.draftsOf(BIT, id).map(({ number }) => number), [4]);
});

for (const why of ['empty', 'room', 'size', 'kind', 'wrong']) scene(`With pictures that can’t be kept (“${why}”) the last good state stays the draft, also after the next start.`, async ({ finish, tick, world: make }) => {
  const world = make(), window = await world.start(), { id } = await begin(finish, window, 7);
  accepted(await finish(window.animations.keep(BIT, id, null, 'Hop', why)), id);
  await tick(6000);
  assert.deepEqual(world.draftsOf(BIT, id).map(({ number }) => number), [7]);
  window.close();
  const opened = accepted(await finish((await world.start()).animations.open(BIT, { animation: id })), id);
  assert.deepEqual([opened.from, inFile(JSON.stringify(inEditor(opened))).number], ['draft', 7]);
});

scene('A draft from the day before isn’t taken away when an editor says that nobody has begun.', async ({ finish, tick, world: make }) => {
  const world = make(), window = await world.start(), { id } = await begin(finish, window, 7);
  window.close();
  const next = await world.start();
  accepted(await finish(next.animations.open(BIT, { animation: id })), id);
  await finish(next.animations.keep(BIT, id, null, 'Hop', 'none'));
  await tick(6000);
  assert.deepEqual(world.draftsOf(BIT, id).map(({ number }) => number), [7]);
});

scene('An editor that says nothing changes nothing about an animation that is kept.', async ({ finish, tick, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1);
  const text = world.files.made.get(first);
  accepted(await finish(window.animations.open(BIT, { animation: first })), first);
  for (const why of ['none', 'room', undefined]) accepted(await finish(window.animations.keep(BIT, first, null, 'Move 1', why)), first);
  await tick(6000);
  assert.deepEqual([world.files.made.get(first), world.files.drafts.size, rowOf(window, BIT, first).draft], [text, 0, false]);
});

scene('Drafts touch neither the file nor what the companion does, and a window says what it hasn’t sent yet.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), told = [];
  await take(finish, window, 1, { as: 'walk' });
  accepted(await finish(window.animations.pick(BIT, 'walk', first)), first);
  const text = world.files.made.get(first), settings = JSON.stringify(window.valueOf(BIT)), off = window.animations.on((...args) => told.push(args));
  const opened = accepted(await finish(window.animations.open(BIT, { animation: first })), first);
  const pending = window.animations.keep(BIT, first, later(inEditor(opened), 9), 'Stroll');
  await settle();
  assert.ok(window.animations.unsent().some(one => one.for === BIT && one.id === first));
  await finish(window.animations.flush());
  accepted(await finish(pending), first);
  assert.deepEqual([window.animations.unsent(), world.files.made.get(first), JSON.stringify(window.valueOf(BIT)), window.playing(BIT, 'walk')], [[], text, settings, [first]]);
  assert.deepEqual([world.draftsOf(BIT, first).map(({ number }) => number), rowOf(window, BIT, first).draft], [[9], true]);
  assert.ok(told.some(([companion]) => companion === BIT), 'whoever listens hears of it');
  off();
});

scene('A draft says whose it is and what is in it, is checked like the file, and is read as an animation’s.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), { id } = await begin(finish, window, 7, { as: 'walk' }), [{ draft, text, source, was }] = world.draftsOf(BIT, id);
  assert.ok(isMadeId(draft) && draft !== id, 'its id is its own');
  assert.deepEqual([source.plan, source.by, source.for, source.id, source.play.id, was], ['animation', 1, BIT, id, id, null]);
  assert.deepEqual(Object.keys(source).sort(), ['by', 'colors', 'follows', 'for', 'id', 'on', 'plan', 'play']);
  const read = readDraft(text);
  assert.deepEqual([read.problem, !!read.locked, read.source, writeDraft(read)], [undefined, false, source, text]);
  const wrongs = [it => { it.source.play.pictures[0].art[0] = '?'.repeat(it.source.play.pictures[0].art[0].length); }, it => { it.source.play.as = 'swim'; }, it => { it.source.by = 2; }, it => { it.source.more = 1; }, it => { it.source.play.id = first; }, it => { delete it.source.on; }, it => { it.source.for = 'Nobody'; }];
  for (const spoil of wrongs) {
    const it = JSON.parse(text);
    spoil(it);
    const { locked, problem } = readDraft(JSON.stringify(it));
    assert.ok(locked || problem, `${spoil}: nothing may write over it`);
  }
  assert.equal(readKept(text).problem !== undefined, true, 'it is no file of an animation');
});

// ---------- Use it, step by step ----------
const STEPS = [
  { command: 'made.save', label: 'the animation’s file', kept: false, on: false },
  { command: 'settings.save', label: 'the choice', kept: true, on: false },
  { command: 'drafts.remove', label: 'the draft’s end', kept: true, on: true },
];
for (const as of ['walk', 'idle', 'dance']) for (const step of STEPS) for (const mode of ['refused', 'late', 'never']) {
  if (isSwitched(as) && step.command === 'settings.save') continue;   // (it's on as soon as its file is there)
  scene(`“Use it”, ${NAME[as].toLowerCase()}, with ${step.label} ${{ refused: 'refused: what was made is still there, and the answer says so', late: 'answered late: the draft stays until then', never: 'never answered: after the next start all of it is still there' }[mode]}.`, async ({ finish, observed, tick, world: make }) => {
    const world = make(), window = await world.start(), entry = await begin(finish, window, 7, { as }), { id } = entry, barrier = gate(window, step.command, mode);
    const pending = use(window, entry), state = observed(pending), isOn = step.on || (step.kept && isSwitched(as));
    await tick();
    assert.ok(barrier.calls, `“Use it” should ask for ${step.label}`);
    assert.deepEqual([world.draftsOf(BIT, id).map(({ number }) => number), world.fileOf(id)?.number], [[7], step.kept ? 7 : undefined]);
    if (!isSwitched(as)) assert.equal(world.chosen(BIT, as), isOn ? id : null);
    if (mode === 'never') {
      if (state.done) refused(state.value);
      window.close();
      const next = await world.start(), opened = accepted(await finish(next.animations.open(BIT, { animation: id })), id);
      assert.equal(inFile(JSON.stringify(inEditor(opened))).number, 7);
      const { animations, drafts } = listOf(next, BIT);
      assert.deepEqual([...animations, ...drafts].map(row => row.id), [id], 'it’s in the list, once');
      if (!isSwitched(as)) assert.equal(next.chosen(BIT, as), isOn ? id : null);
    } else if (mode === 'refused' && step.command === 'drafts.remove') {
      // Everything a person wanted is done, and what is left says nothing new.
      const answer = accepted(await finish(pending), id);
      assert.equal(answer.on, true);
      chosen(world, window, BIT, as, id);
      assert.equal(rowOf(window, BIT, id).draft, false);
      window.close();
      await world.start();
      assert.equal(world.files.drafts.size, 0, 'it goes at the next start');
    } else if (mode === 'refused') {
      const answer = await finish(pending);
      refused(answer);
      if (step.kept) assert.equal(answer.id, id, 'the answer names the one that is kept already');
      assert.notEqual(answer.on, true);
      if (!isSwitched(as)) { assert.deepEqual([world.chosen(BIT, as), window.chosen(BIT, as)], [null, null]); if (step.kept) assert.equal(rowOf(window, BIT, id).on, false); }
      assert.deepEqual(world.draftsOf(BIT, id).map(({ number }) => number), [7]);
      window.hook = null;
      assert.equal(accepted(await finish(use(window, entry)), id).on, true, 'and the next try does it');
      chosen(world, window, BIT, as, id);
      assert.equal(world.files.drafts.size, 0);
    } else {
      assert.equal(state.done, false, '“Use it” should wait for it');
      barrier.release();
      assert.equal(accepted(await finish(pending), id).on, true);
      assert.deepEqual([world.files.drafts.size, world.fileOf(id).number], [0, 7]);
      chosen(world, window, BIT, as, id);
    }
  });
}

scene('Whoever goes on while “Use it” is saving keeps the new step as unfinished, and Bit does what was there when it was pressed.', async ({ finish, tick, world: make }) => {
  const world = make(), window = await world.start(), entry = await begin(finish, window, 7, { as: 'walk' }), barrier = gate(window, 'made.save'), pending = use(window, entry);
  await tick();
  assert.ok(barrier.calls);
  const more = window.animations.keep(BIT, entry.id, later(entry.out, 8), entry.name);
  await tick();
  barrier.release();
  accepted(await finish(pending), entry.id);
  accepted(await finish(more), entry.id);
  assert.deepEqual([world.fileOf(entry.id).number, world.draftsOf(BIT, entry.id).map(({ number }) => number), rowOf(window, BIT, entry.id).draft], [7, [8], true]);
  chosen(world, window, BIT, 'walk', entry.id);
});

scene('“Use it” with nothing to use is refused in words, and what was there stays.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), { id } = await begin(finish, window, 7);
  for (const nothing of [{ name: 'Hop' }, { play: null, name: 'Hop' }, undefined]) refused(await finish(window.animations.use(BIT, id, nothing)));
  assert.deepEqual([world.draftsOf(BIT, id).map(({ number }) => number), world.files.made.size], [[7], 0]);
});

scene('One without a name is called “My animation”, the next one “My animation 2”, and never what the editor calls it inside.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), names = () => listOf(window, BIT).animations.map(({ name }) => name).sort();
  const one = await begin(finish, window, 1, { name: '' });
  assert.notEqual(draftRowOf(window, BIT, one.id).name, 'Unnamed');
  accepted(await finish(use(window, one)));
  assert.deepEqual(names(), ['My animation']);
  accepted(await finish(use(window, await begin(finish, window, 2, { name: '', as: 'sleep' }))));
  assert.deepEqual(names(), ['My animation', 'My animation 2']);
  // The name beside it counts, whatever stands inside.
  const { id } = await begin(finish, window, 3, { name: 'Bow' });
  accepted(await finish(use(window, { id, out: drawn(3, { id }), name: 'Deep bow' })), id);
  assert.deepEqual([rowOf(window, BIT, id).name, world.fileOf(id).name], ['Deep bow', 'Deep bow']);
});

// ---------- another moment ----------
for (const [was, is] of [['walk', 'idle'], ['idle', 'sleep'], ['sleep', 'attack'], ['attack', 'walk'], ['walk', 'dance'], ['dance', 'sleep'], ['idle', 'dance'], ['dance', 'idle']]) {
  const other = async (finish, world, window) => {
    await take(finish, window, 1, { as: was });
    if (!isSwitched(was)) accepted(await finish(window.animations.pick(BIT, was, first)), first);
    // (The same work, for another moment now.)
    accepted(await finish(window.animations.open(BIT, { animation: first })), first);
    const out = drawn(8, { as: is, id: first });
    accepted(await finish(window.animations.keep(BIT, first, out, 'Move 1')), first);
    return { id: first, out, name: 'Move 1', companion: BIT };
  };
  scene(`An animation changed from “${NAME[was]}” to “${NAME[is]}” is played there from “Use it” on, and Bit does the other by itself again.`, async ({ finish, world: make }) => {
    const world = make(), window = await world.start(), entry = await other(finish, world, window);
    chosen(world, window, BIT, was, first);
    const answer = accepted(await finish(use(window, entry)), first);
    assert.deepEqual([answer.on, world.fileOf(first).as, rowOf(window, BIT, first).as], [true, is, is]);
    chosen(world, window, BIT, is, first);
    if (!isSwitched(was)) assert.deepEqual([world.chosen(BIT, was), window.chosen(BIT, was)], [null, null]);
    assert.deepEqual([window.playing(BIT, was), window.playing(BIT, is), listOf(window, BIT).missing], [[], [first], []]);
  });
  if (!isSwitched(was)) scene(`Changed from “${NAME[was]}” to “${NAME[is]}”, it leaves alone another animation that is picked there.`, async ({ finish, world: make }) => {
    const world = make(), window = await world.start(), entry = await other(finish, world, window);
    await take(finish, window, 2, { as: was });
    accepted(await finish(window.animations.pick(BIT, was, second)), second);
    assert.equal(accepted(await finish(use(window, entry)), first).on, true);
    chosen(world, window, BIT, is, first);
    chosen(world, window, BIT, was, second);
  });
  if (!isSwitched(is)) scene(`Changed from “${NAME[was]}” to “${NAME[is]}” with the choice refused, both moments stay as they were chosen.`, async ({ finish, world: make }) => {
    const world = make(), window = await world.start(), entry = await other(finish, world, window);
    await take(finish, window, 2, { as: is });
    accepted(await finish(window.animations.pick(BIT, is, second)), second);
    gate(window, 'settings.save', 'refused');
    const answer = await finish(use(window, entry));
    refused(answer);
    assert.equal(answer.id, first);
    chosen(world, window, BIT, is, second);
    if (!isSwitched(was)) assert.deepEqual([world.chosen(BIT, was), window.chosen(BIT, was)], [first, first]);
    assert.equal(world.draftsOf(BIT, first)[0]?.number ?? world.fileOf(first)?.number, 8, 'the work is still there');
    window.hook = null;
    assert.equal(accepted(await finish(use(window, entry)), first).on, true);
    chosen(world, window, BIT, is, first);
    if (!isSwitched(was)) assert.equal(world.chosen(BIT, was), null, 'and once it’s done the old moment is free');
  });
}

// ---------- what plays ----------
for (const as of PICKED) scene(`${NAME[as]}: what was picked last plays, nothing means what the companion does by itself, and one for another moment is refused.`, async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), companion = whoHas(as), another = PICKED.find(one => one !== as && one !== 'fly' && one !== 'walk');
  await take(finish, window, 1, { as });
  await take(finish, window, 2, { as });
  await take(finish, window, 3, { as: another, companion });
  for (const id of [first, second, null, second, first]) {
    const answer = await finish(window.animations.pick(companion, as, id));
    assert.equal(answer.refused, undefined);
    if (id) assert.deepEqual([answer.id, answer.why, answer.pushed], [id, null, []]);
    assert.deepEqual([world.chosen(companion, as), window.chosen(companion, as), window.playing(companion, as)], [id, id, id ? [id] : []]);
    assert.deepEqual(listOf(window, companion).animations.filter(row => row.as === as).map(row => row.on), [id === first, id === second]);
  }
  const { id: draft } = await begin(finish, window, 4, { as, companion });
  for (const no of [third, draft, idFor(99)]) refused(await finish(window.animations.pick(companion, as, no)));
  refused(await finish(window.animations.pick(companion, another, first)));
  assert.deepEqual([world.chosen(companion, as), window.chosen(companion, as), world.chosen(companion, another)], [first, first, null]);
});

for (const as of ['idle', 'dance']) scene(`${NAME[as]}: one can’t be picked for a moment, and only those for now and then and dances have a switch.`, async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1, { as });
  await take(finish, window, 2, { as: 'walk' });
  accepted(await finish(window.animations.pick(BIT, 'walk', second)), second);
  refused(await finish(window.animations.pick(BIT, 'walk', first)));
  refused(await finish(window.animations.pick(BIT, as, first)));
  refused(await finish(window.animations.pick(BIT, as, null)));
  refused(await finish(window.animations.turn(BIT, idFor(99), false)));
  await finish(window.animations.turn(BIT, second, false));
  chosen(world, window, BIT, 'walk', second);
  accepted(await finish(window.animations.turn(BIT, first, false)), first);
  chosen(world, window, BIT, as, first, false);
  chosen(world, window, BIT, 'walk', second);
});

// Two that are chosen in the same moment.
for (const [companion, ...pairs] of [[BIT, ['walk', 'sleep'], ['sleep', 'attack'], ['attack', 'walk'], ['idle', 'walk'], ['sleep', 'idle'], ['idle', 'idle'], ['dance', 'walk'], ['idle', 'dance'], ['dance', 'dance']], [JELLY, ['fly', 'sleep'], ['attack', 'fly'], ['idle', 'fly'], ['fly', 'idle']]]) for (const [one, two] of pairs) {
  const both = async (finish, window) => {
    await take(finish, window, 1, { as: one, companion });
    await take(finish, window, 2, { as: two, companion });
    // (Those for now and then are off before, so that switching one on is a choice.)
    for (const [as, id] of [[one, first], [two, second]]) if (isSwitched(as)) accepted(await finish(window.animations.turn(companion, id, false)), id);
    return () => [choose(window, companion, one, first), choose(window, companion, two, second)];
  };
  scene(`${companion}: “${NAME[one]}” and “${NAME[two]}” chosen in the same moment are both there, however late the app answers.`, async ({ finish, tick, world: make }) => {
    const world = make(), window = await world.start(), go = await both(finish, window), barrier = gate(window, 'settings.save'), pending = go();
    await tick();
    assert.ok(barrier.calls);
    barrier.release();
    for (const [i, id] of [first, second].entries()) accepted(await finish(pending[i]), id);
    chosen(world, window, companion, one, first);
    chosen(world, window, companion, two, second);
  });
  for (const no of [first, second]) scene(`${companion}: when ${no === first ? 'the first' : 'the second'} of “${NAME[one]}” and “${NAME[two]}” can’t be saved, only that one is taken back.`, async ({ finish, world: make }) => {
    const world = make(), window = await world.start(), go = await both(finish, window), [as, its] = no === first ? [one, first] : [two, second];
    let isRefused = false;
    // (The first save that has it.)
    gate(window, 'settings.save', 'refused', ([, value]) => {
      const has = isSwitched(as) ? value.does[`${companion}.${its}`] !== false : value.plays[as] === its;
      if (isRefused || !has) return false;
      return isRefused = true;
    });
    const answers = [];
    for (const it of go()) answers.push(await finish(it));
    const [bad, good] = no === first ? answers : [...answers].reverse(), [other, otherId] = no === first ? [two, second] : [one, first];
    accepted(good, otherId);
    // (A later save can have brought it along after all. Then the answer has to say so.)
    if (bad.refused) refused(bad); else accepted(bad, no);
    chosen(world, window, companion, as, no, !bad.refused);
    chosen(world, window, companion, other, otherId);
  });
}

scene('A choice that can’t be saved goes back to the last one that was, not to one that was refused before it.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  for (const n of [1, 2, 3]) await take(finish, window, n, { as: 'sleep' });
  accepted(await finish(window.animations.pick(BIT, 'sleep', first)), first);
  let refusals = 2;
  gate(window, 'settings.save', 'refused', ([, { plays }]) => [second, third].includes(plays.sleep) && refusals-- > 0);
  const pending = [second, third].map(id => window.animations.pick(BIT, 'sleep', id));
  for (const it of pending) refused(await finish(it));
  chosen(world, window, BIT, 'sleep', first);
});

for (const mode of ['late', 'refused']) scene(`Of two picked for the same moment one after the other the second plays, also when the first is ${mode === 'late' ? 'answered late' : 'refused'}.`, async ({ finish, tick, world: make }) => {
  const world = make(), window = await world.start();
  for (const n of [1, 2]) await take(finish, window, n, { as: 'walk' });
  const barrier = gate(window, 'settings.save', mode, ([, { plays }]) => plays.walk === first), one = window.animations.pick(BIT, 'walk', first);
  await tick();
  const two = window.animations.pick(BIT, 'walk', second);
  await tick();
  barrier.release();
  const answer = await finish(one);
  if (mode === 'refused') refused(answer);
  accepted(await finish(two), second);
  chosen(world, window, BIT, 'walk', second);
  assert.equal(rowOf(window, BIT, first).on, false);
});

// While "Use it" still saves its file.
const LATER = {
  'another one picked for the same moment stays': { as: 'walk', later: window => window.animations.pick(BIT, 'walk', second), has: () => [second, null] },
  'and what the companion does by itself, chosen meanwhile, stays': { as: 'walk', was: second, later: window => window.animations.pick(BIT, 'walk', null), has: () => [null, null] },
  'and another one picked for sleeping: both play': { as: 'walk', later: window => window.animations.pick(BIT, 'sleep', third), has: id => [id, third] },
  'and one switched off for now and then: that is off, and this one plays': { as: 'walk', later: window => window.animations.turn(BIT, idFor(4), false), has: id => [id, null], off: idFor(4) },
};
for (const [what, { as, was = null, later: then, has, off }] of Object.entries(LATER)) for (const n of [1, 2]) scene(`“Use it” that takes long, ${what}${n === 2 ? ', also when that was chosen in another window' : ''}.`, async ({ finish, tick, world: make }) => {
  const world = make(), window = await world.start(), other = n === 2 ? await world.start() : window;
  await take(finish, window, 2, { as: 'walk' });
  await take(finish, window, 3, { as: 'sleep' });
  await take(finish, window, 4);
  if (was) accepted(await finish(window.animations.pick(BIT, as, was)), was);
  const entry = await begin(finish, window, 7, { as }), barrier = gate(window, 'made.save'), pending = use(window, entry);
  await tick();
  assert.ok(barrier.calls);
  assert.equal((await finish(then(other))).refused, undefined);
  barrier.release();
  const answer = accepted(await finish(pending), entry.id), [walk, sleep] = has(entry.id);
  for (const one of [window, other]) assert.deepEqual([one.chosen(BIT, 'walk'), one.chosen(BIT, 'sleep'), off ? one.chosen(BIT, off) : false], [walk, sleep, false]);
  assert.deepEqual([world.chosen(BIT, 'walk'), world.chosen(BIT, 'sleep'), world.fileOf(entry.id).number, answer.on], [walk, sleep, 7, walk === entry.id]);
});

scene('One for now and then that is switched off while “Use it” still saves it stays off, and one that was off goes on with “Use it”.', async ({ finish, tick, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1);
  const entry = await change(finish, window, first, 8), barrier = gate(window, 'made.save'), pending = use(window, entry);
  await tick();
  accepted(await finish(window.animations.turn(BIT, first, false)), first);
  barrier.release();
  assert.equal(accepted(await finish(pending), first).on, false);
  chosen(world, window, BIT, 'idle', first, false);
  assert.equal(accepted(await finish(use(window, await change(finish, window, first, 9))), first).on, true);
  chosen(world, window, BIT, 'idle', first);
  assert.deepEqual(window.playing(BIT, 'idle'), [first]);
});

// ---------- a skin and an animation in the same moment ----------
for (const order of ['the skin first', 'the animation first']) for (const no of [null, 'the skin', 'the animation']) scene(`A skin and an animation chosen in the same moment, ${order}${no ? `, with ${no} refused: only that is taken back` : ': both are there'}.`, async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), skin = idFor(50);
  accepted(await finish(window.made.takeIn(writeSkin({ for: BIT, skin: skinOf(skin, '#b56132') }))), skin);
  await take(finish, window, 1, { as: 'walk' });
  let isRefused = !no;
  gate(window, 'settings.save', 'refused', ([, value]) => {
    const has = no === 'the skin' ? value.skin === skin : value.plays.walk === first;
    if (isRefused || !has) return false;
    return isRefused = true;
  });
  const calls = [['the skin', () => window.skins.wear(BIT, skin)], ['the animation', () => window.animations.pick(BIT, 'walk', first)]];
  if (order === 'the animation first') calls.reverse();
  const pending = calls.map(([what, go]) => [what, go()]);
  for (const [what, it] of pending) { const answer = await finish(it); if (what === no) refused(answer); else assert.equal(answer.refused, undefined, what); }
  const has = [no === 'the skin' ? 'original' : skin, no === 'the animation' ? null : first];
  assert.deepEqual([[world.chosen(BIT, 'skin'), world.chosen(BIT, 'walk')], [window.chosen(BIT, 'skin'), window.chosen(BIT, 'walk')]], [has, has]);
});

scene('“Use it” of a skin and “Use it” of an animation in the same moment: both are kept and both are on.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), { id: skin } = accepted(await finish(window.skins.open(BIT))), entry = await begin(finish, window, 7, { as: 'sleep' });
  const pending = [window.skins.use(BIT, skin, { skin: skinOf(skin, '#b56132'), name: 'Sunset' }), use(window, entry)];
  const [worn, played] = [accepted(await finish(pending[0]), skin), accepted(await finish(pending[1]), entry.id)];
  assert.deepEqual([worn.worn, played.on, world.chosen(BIT, 'skin'), world.chosen(BIT, 'sleep'), world.files.drafts.size, sorted(world.files.made.keys())], [true, true, skin, entry.id, 0, sorted([skin, entry.id])]);
});

scene('What somebody sets for the companion besides stays, also when a choice is taken back in that moment.', async ({ finish, tick, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1, { as: 'walk' });
  await take(finish, window, 2);
  let release;
  const held = new Promise(done => { release = done; });
  // (No save with this choice in it gets through, also not the one that brings the other settings along.)
  window.hook = async (go, what, [, value]) => { if (what !== 'settings.save' || value.plays.walk !== first) return go(); await held; throw { code: 'write-failed', message: 'no' }; };
  const pending = window.animations.pick(BIT, 'walk', first);
  await tick();
  const { does } = window.runtime.getCompanion(BIT);
  window.runtime.setCompanion(BIT, { size: 2, outfit: { head: 'crown' }, does: { ...does, 'party.host': false } });
  release();
  refused(await finish(pending));
  accepted(await finish(window.animations.turn(BIT, second, false)), second);
  const { size, outfit, does: now, plays } = world.settings.get(BIT);
  assert.deepEqual([size, outfit.head, now['party.host'], now[`${BIT}.${second}`], plays], [2, 'crown', false, false, {}]);
});

// ---------- not on screen, not loaded ----------
scene('For a companion that isn’t on screen, and for one whose drawing isn’t loaded yet, the choice is saved too.', async ({ finish, world: make }) => {
  const world = make({ here: [BIT], later: [JELLY] }), window = await world.start();
  assert.deepEqual(window.runtime.getOptions().companions, []);
  await take(finish, window, 1, { as: 'walk' });
  await take(finish, window, 2, { as: 'fly' });
  await take(finish, window, 3, { companion: JELLY });
  accepted(await finish(window.animations.pick(BIT, 'walk', first)), first);
  assert.equal(window.runtime.isReady(JELLY), false);
  accepted(await finish(window.animations.pick(JELLY, 'fly', second)), second);
  accepted(await finish(window.animations.turn(JELLY, third, false)), third);
  assert.deepEqual([world.chosen(BIT, 'walk'), world.chosen(JELLY, 'fly'), world.chosen(JELLY, third)], [first, second, false]);
  assert.deepEqual(window.runtime.getOptions().companions, [], 'nobody comes on screen because of it');
});

scene('An animation of a companion whose drawing isn’t loaded yet can be opened, changed and used.', async ({ finish, world: make }) => {
  const world = make({ here: [BIT], later: [JELLY] }), window = await world.start();
  await take(finish, window, 1, { as: 'fly' });
  const entry = await change(finish, window, first, 8, { companion: JELLY }), answer = accepted(await finish(use(window, entry)), first);
  assert.deepEqual([answer.on, answer.why, world.chosen(JELLY, 'fly'), world.fileOf(first).number], [true, null, first, 8]);
});

// ---------- a name ----------
scene('Another name is only that: the pictures, what plays and what is unfinished stay, and no name is no change.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1, { as: 'walk', name: 'Stroll' });
  accepted(await finish(window.animations.pick(BIT, 'walk', first)), first);
  const { play: { name, ...play }, ...parts } = JSON.parse(world.files.made.get(first)), settings = JSON.stringify(window.valueOf(BIT)), saves = world.saves.length;
  accepted(await finish(window.animations.rename(BIT, first, '  Long walk ')), first);
  const { play: { name: called, ...pictures }, ...rest } = JSON.parse(world.files.made.get(first));
  assert.deepEqual([called, pictures, rest, rowOf(window, BIT, first).name, JSON.stringify(window.valueOf(BIT)), world.saves.length], ['Long walk', play, parts, 'Long walk', settings, saves]);
  const text = world.files.made.get(first);
  for (const nothing of ['', '   ', undefined, 'Long walk']) await finish(window.animations.rename(BIT, first, nothing));
  assert.equal(world.files.made.get(first), text);
  await change(finish, window, first, 9);
  accepted(await finish(window.animations.rename(BIT, first, 'Parade')), first);
  assert.deepEqual([world.fileOf(first).name, world.fileOf(first).number, world.draftsOf(BIT, first).map(({ number }) => number)], ['Parade', 1, [9]]);
  const entry = accepted(await finish(window.animations.open(BIT, { animation: first })), first);
  assert.deepEqual([entry.from, entry.editor.name], ['draft', 'Parade'], 'its unfinished changes are called that, too');
  const unused = await begin(finish, window, 5, { name: 'Bow' });
  accepted(await finish(window.animations.rename(BIT, unused.id, 'Curtsy')), unused.id);
  assert.deepEqual([draftRowOf(window, BIT, unused.id).name, world.draftsOf(BIT, unused.id).map(({ number }) => number)], ['Curtsy', [5]]);
  refused(await finish(window.animations.rename(BIT, idFor(99), 'Nobody')));
});

scene('A name that can’t be saved is refused in words, and the old one stays.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1);
  const text = world.files.made.get(first);
  gate(window, 'made.save', 'refused');
  refused(await finish(window.animations.rename(BIT, first, 'Leap')));
  assert.deepEqual([world.files.made.get(first), rowOf(window, BIT, first).name], [text, 'Move 1']);
});

// ---------- deleted, and brought back ----------
for (const as of MOMENTS) scene(`${NAME[as]}: a deleted one that was chosen stays chosen, is named as long as it’s away, and plays again after Undo.`, async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), companion = whoHas(as);
  await take(finish, window, 1, { as, name: 'Mine' });
  if (!isSwitched(as)) accepted(await finish(window.animations.pick(companion, as, first)), first);
  await change(finish, window, first, 9, { companion });
  const text = world.files.made.get(first), settings = JSON.stringify(window.valueOf(companion)), gone = accepted(await finish(window.animations.remove(companion, first)), first);
  assert.equal(typeof gone.rev, 'number', 'the number of the deletion is for its Undo');
  const { animations, drafts, missing } = listOf(window, companion);
  assert.deepEqual([animations, drafts, world.files.made.size, world.files.drafts.size, window.playing(companion, as)], [[], [], 0, 0, []]);
  assert.deepEqual([JSON.stringify(window.valueOf(companion)), world.chosen(companion, slot(as, first))], [settings, valueOf(as, first)]);
  if (!isSwitched(as)) { assert.deepEqual(missing.map(({ id, name }) => [id, name]), [[first, 'Mine']]); if (Object.hasOwn(missing[0], 'as')) assert.equal(missing[0].as, as); }
  const back = accepted(await finish(window.animations.restore(companion, first, gone.rev)), first);
  assert.deepEqual([back.why, back.pushed], [null, []]);
  assert.deepEqual([world.files.made.get(first), window.playing(companion, as), listOf(window, companion).missing], [text, [first], []]);
  chosen(world, window, companion, as, first);
  assert.deepEqual([world.draftsOf(companion, first).map(({ number }) => number), rowOf(window, companion, first).draft], [[9], true], 'with what was unfinished of it');
});

scene('When another one was picked since the deletion, or it was off, that stays so after Undo.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1, { as: 'walk' });
  await take(finish, window, 2, { as: 'walk' });
  await take(finish, window, 3);
  accepted(await finish(window.animations.pick(BIT, 'walk', first)), first);
  accepted(await finish(window.animations.turn(BIT, third, false)), third);
  const [one, two] = [await finish(window.animations.remove(BIT, first)), await finish(window.animations.remove(BIT, third))];
  accepted(await finish(window.animations.pick(BIT, 'walk', second)), second);
  for (const [id, { rev }] of [[first, one], [third, two]]) accepted(await finish(window.animations.restore(BIT, id, rev)), id);
  assert.deepEqual(sorted(world.files.made.keys()), [first, second, third]);
  chosen(world, window, BIT, 'walk', second);
  assert.equal(rowOf(window, BIT, first).on, false);
  chosen(world, window, BIT, 'idle', third, false);
});

for (const [command, mode] of [['made.remove', 'refused'], ['made.remove', 'never'], ['drafts.remove', 'refused'], ['drafts.remove', 'never']]) scene(`A deletion with ${command === 'made.remove' ? 'the file' : 'what is unfinished'} ${mode === 'refused' ? 'refused' : 'never answered'} loses nothing.`, async ({ finish, observed, tick, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1, { as: 'walk' });
  accepted(await finish(window.animations.pick(BIT, 'walk', first)), first);
  await change(finish, window, first, 9);
  const text = world.files.made.get(first), barrier = gate(window, command, mode), pending = window.animations.remove(BIT, first), state = observed(pending);
  await tick();
  assert.ok(barrier.calls);
  if (mode === 'refused') {
    refused(await finish(pending));
    window.hook = null;
    await tick(6000);
    assert.deepEqual([world.files.made.get(first), world.draftsOf(BIT, first).map(({ number }) => number)], [text, [9]]);
    chosen(world, window, BIT, 'walk', first);
    assert.equal(rowOf(window, BIT, first).draft, true);
    return;
  }
  if (state.done) refused(state.value);
  window.close();
  const next = await world.start(), gone = await world.gone();
  assert.equal(world.files.made.get(first), text);
  assert.ok([...world.files.drafts.values(), ...gone.drafts].some(one => inDraft(one)?.number === 9));
  assert.equal(next.chosen(BIT, 'walk'), first);
});

for (const mode of ['refused', 'late', 'never']) scene(`An Undo ${{ refused: 'that is refused says so, and works the next time', late: 'that is answered late works when the answer comes', never: 'that is never answered works after the next start' }[mode]}.`, async ({ finish, observed, tick, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1, { as: 'sleep' });
  accepted(await finish(window.animations.pick(BIT, 'sleep', first)), first);
  const text = world.files.made.get(first), { rev } = accepted(await finish(window.animations.remove(BIT, first)), first), barrier = gate(window, 'made.restore', mode);
  const pending = window.animations.restore(BIT, first, rev), state = observed(pending);
  await tick();
  assert.ok(barrier.calls);
  assert.ok((await world.gone()).made.includes(text), 'it’s still among what can come back');
  let its = window;
  if (mode === 'refused') { refused(await finish(pending)); window.hook = null; accepted(await finish(window.animations.restore(BIT, first, rev)), first); }
  if (mode === 'late') { assert.equal(state.done, false); barrier.release(); accepted(await finish(pending), first); }
  if (mode === 'never') { window.close(); its = await world.start(); accepted(await finish(its.animations.restore(BIT, first, rev)), first); }
  assert.equal(world.files.made.get(first), text);
  chosen(world, its, BIT, 'sleep', first);
});

scene('An Undo that is asked for twice, or after the same one was made again, takes nothing away.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1);
  const text = world.files.made.get(first), { rev } = accepted(await finish(window.animations.remove(BIT, first)), first);
  accepted(await finish(window.animations.restore(BIT, first, rev)), first);
  await finish(window.animations.restore(BIT, first, rev));
  assert.equal(world.files.made.get(first), text);
  accepted(await finish(use(window, await change(finish, window, first, 9))), first);
  await finish(window.animations.restore(BIT, first, rev));
  assert.equal(world.fileOf(first).number, 9, 'what was made since stays');
  refused(await finish(window.animations.restore(BIT, idFor(99))));
  refused(await finish(window.animations.remove(BIT, idFor(99))));
});

scene('Deleted for good it is gone from the list, and the others and the choices stay.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  for (const n of [1, 2]) await take(finish, window, n, { as: 'walk' });
  accepted(await finish(window.animations.pick(BIT, 'walk', second)), second);
  accepted(await finish(window.animations.removeForGood(BIT, first)), first);
  assert.deepEqual([listOf(window, BIT).animations.map(({ id }) => id), [...world.files.made.keys()]], [[second], [second]]);
  chosen(world, window, BIT, 'walk', second);
  refused(await finish(window.animations.removeForGood(BIT, first)));
});

scene('Discarding takes only what is unfinished, and its Undo brings just that back.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1, { as: 'walk' });
  accepted(await finish(window.animations.pick(BIT, 'walk', first)), first);
  await change(finish, window, first, 9);
  const unused = await begin(finish, window, 5), text = world.files.made.get(first);
  for (const [id, number] of [[first, 9], [unused.id, 5]]) {
    accepted(await finish(window.animations.discard(BIT, id)), id);
    assert.deepEqual([world.draftsOf(BIT, id), rowOf(window, BIT, id)?.draft ?? false, draftRowOf(window, BIT, id)], [[], false, undefined]);
    assert.ok((await world.gone()).drafts.some(one => inDraft(one)?.number === number), 'it’s among what can come back');
    refused(await finish(window.animations.discard(BIT, id)));
    accepted(await finish(window.animations.undoDiscard(BIT, id)), id);
    assert.deepEqual(world.draftsOf(BIT, id).map(one => one.number), [number]);
    refused(await finish(window.animations.undoDiscard(BIT, id)));
    assert.equal(inFile(JSON.stringify(inEditor(accepted(await finish(window.animations.open(BIT, { animation: id })), id)))).number, number);
  }
  assert.equal(world.files.made.get(first), text);
  chosen(world, window, BIT, 'walk', first);
});

for (const mode of ['refused', 'late']) scene(`A discard that is ${mode === 'late' ? 'answered late' : 'refused'} loses nothing.`, async ({ finish, tick, world: make }) => {
  const world = make(), window = await world.start(), { id } = await begin(finish, window, 5), barrier = gate(window, 'drafts.remove', mode), pending = window.animations.discard(BIT, id);
  await tick();
  if (mode === 'late') barrier.release(); else window.hook = null;
  const answer = await finish(pending);
  if (mode === 'refused') refused(answer); else { accepted(answer, id); accepted(await finish(window.animations.undoDiscard(BIT, id)), id); }
  assert.deepEqual(world.draftsOf(BIT, id).map(({ number }) => number), [5]);
});

// ---------- one in the place of another ----------
async function pair(finish, window, as) {
  await take(finish, window, 1, { as, name: 'Old' });
  const { id } = accepted(await finish(window.made.takeIn(fileOf(2, { id: first, as, name: 'New', companion: BIT }), { how: 'both' })));
  if (isSwitched(as)) { accepted(await finish(window.animations.turn(BIT, first, false)), first); } else accepted(await finish(window.animations.pick(BIT, as, first)), first);
  return id;
}
for (const as of ['walk', 'idle', 'dance']) scene(`${NAME[as]}: one that takes another’s place takes ${isSwitched(as) ? 'its switch' : 'its pick'} along, and Undo gives both back.`, async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), by = await pair(finish, window, as), text = world.files.made.get(first), isOn = !isSwitched(as);
  const answer = accepted(await finish(window.animations.replace(BIT, first, by)), by);
  assert.deepEqual([[...world.files.made.keys()], (await world.gone()).made.includes(text)], [[by], true]);
  chosen(world, window, BIT, as, by, isOn);
  accepted(await finish(window.animations.restore(BIT, first, answer.rev)), first);
  assert.deepEqual([world.files.made.get(first), world.fileOf(by).number], [text, 2]);
  chosen(world, window, BIT, as, first, isOn);
  if (!isSwitched(as)) { accepted(await finish(window.animations.pick(BIT, as, by)), by); const { rev } = accepted(await finish(window.animations.remove(BIT, first)), first); accepted(await finish(window.animations.restore(BIT, first, rev)), first); chosen(world, window, BIT, as, by); }
});

for (const as of ['walk', 'idle', 'dance']) for (const [command, what] of [['settings.save', 'the choice'], ['made.remove', 'the old one’s deletion']]) for (const mode of ['refused', 'never']) scene(`${NAME[as]}: one takes another’s place, with ${what} ${mode === 'refused' ? 'refused: both are still there, and the answer says so' : 'never answered: after the next start both are still there'}.`, async ({ finish, observed, tick, world: make }) => {
  const world = make(), window = await world.start(), by = await pair(finish, window, as), files = new Map(world.files.made), isOn = !isSwitched(as), barrier = gate(window, command, mode);
  const pending = window.animations.replace(BIT, first, by), state = observed(pending);
  await tick();
  assert.ok(barrier.calls, `it should ask for ${what}`);
  assert.deepEqual(world.files.made, files);
  let its = window;
  if (mode === 'refused') refused(await finish(pending)); else { if (state.done) refused(state.value); window.close(); its = await world.start(); }
  assert.deepEqual(sorted(listOf(its, BIT).animations.map(({ id }) => id)), sorted([first, by]));
  const has = command === 'settings.save' ? first : by;
  if (isSwitched(as)) chosen(world, its, BIT, as, has, isOn); else { chosen(world, its, BIT, as, has); assert.equal(world.chosen(BIT, as), has); }
});

scene('For another moment, or when it can’t play, one takes nobody’s place, and nothing has changed.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1, { as: 'walk' });
  await take(finish, window, 2, { as: 'sleep' });
  accepted(await finish(window.animations.pick(BIT, 'walk', first)), first);
  const old = redrawn(), other = drawn(3, { as: 'walk', id: third, base: old });
  accepted(await finish(window.made.takeIn(writeAnimation({ for: BIT, ...other, play: { ...other.play, name: 'Another Bit' } }))), third);
  assert.equal(fitPlay(other, designOf(BIT)).why, 'redrawn');
  const files = new Map(world.files.made), saves = world.saves.length;
  for (const by of [second, third, first, idFor(99)]) refused(await finish(window.animations.replace(BIT, first, by)));
  refused(await finish(window.animations.replace(BIT, idFor(99), first)));
  assert.deepEqual([world.files.made, world.saves.length], [files, saves]);
  chosen(world, window, BIT, 'walk', first);
});

scene('What is unfinished of one whose place is taken comes back with it.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), by = await pair(finish, window, 'sleep');
  await change(finish, window, first, 9);
  const { rev } = accepted(await finish(window.animations.replace(BIT, first, by)), by);
  assert.ok([...world.files.drafts.values(), ...(await world.gone()).drafts].some(text => inDraft(text)?.number === 9));
  accepted(await finish(window.animations.restore(BIT, first, rev)), first);
  assert.deepEqual([world.fileOf(first).number, world.draftsOf(BIT, first).map(({ number }) => number)], [1, [9]]);
});

// ---------- two windows ----------
const MEANWHILE = {
  'deleted it': { go: (finish, other) => other.animations.remove(BIT, first), isNew: true, stays: null },
  'changed and used it': { go: async (finish, other) => use(other, await change(finish, other, first, 20)), isNew: true, stays: 20 },
  'renamed it': { go: (finish, other) => other.animations.rename(BIT, first, 'Evening'), isNew: false, stays: 9 },
  'switched its moment': { go: async (finish, other) => { accepted(await finish(other.animations.open(BIT, { animation: first })), first); return use(other, { id: first, out: drawn(21, { as: 'sleep', id: first }), name: 'Move 1' }); }, isNew: true, stays: 21 },
};
for (const [what, { go, isNew, stays }] of Object.entries(MEANWHILE)) scene(`When somebody in another window has ${what} meanwhile, “Use it” writes over nothing${isNew ? ', and the work goes on as an animation of its own' : ''}.`, async ({ finish, world: make }) => {
  const world = make(), one = await world.start(), two = await world.start();
  await take(finish, one, 1, { as: 'walk' });
  const mine = await change(finish, one, first, 9), did = accepted(await finish(go(finish, two)), first), answer = accepted(await finish(use(one, mine)));
  if (isNew) { assert.deepEqual([answer.became, answer.id === first], ['as-new', false]); words(answer.text); } else assert.equal(answer.id, first);
  assert.deepEqual([world.fileOf(answer.id).number, answer.on, world.fileOf(first)?.number ?? null], [9, true, stays]);
  for (const window of [one, two]) chosen(world, window, BIT, 'walk', answer.id);
  if (what === 'deleted it') { accepted(await finish(two.animations.restore(BIT, first, did.rev)), first); assert.equal(world.fileOf(first).number, 1); }
  await settle();
  assert.deepEqual(listOf(one, BIT).animations.map(({ id, name, on }) => [id, name, on]), listOf(two, BIT).animations.map(({ id, name, on }) => [id, name, on]));
});

scene('Two windows with unfinished changes to the same animation both keep theirs, and each is in the list.', async ({ finish, tick, world: make }) => {
  const world = make(), one = await world.start(), two = await world.start();
  await take(finish, one, 1);
  const opened = [accepted(await finish(one.animations.open(BIT, { animation: first })), first), accepted(await finish(two.animations.open(BIT, { animation: first })), first)];
  const pending = [one.animations.keep(BIT, first, later(inEditor(opened[0]), 11), 'Move 1'), two.animations.keep(BIT, first, later(inEditor(opened[1]), 12), 'Move 1')];
  for (const it of pending) accepted(await finish(it));
  await tick(6000);
  const numbers = () => [...world.files.drafts.values()].map(text => inDraft(text)?.number).sort();
  assert.deepEqual(numbers(), [11, 12]);
  for (const window of [one, two]) {
    const { animations, drafts } = listOf(window, BIT);
    assert.equal(animations.filter(({ draft }) => draft).length + drafts.length, 2, 'both can be found');
    assert.equal(new Set([...animations, ...drafts].map(({ id }) => id)).size, animations.length + drafts.length, 'each once');
  }
  // After the next start too, and each opens with its own.
  for (const window of [one, two]) window.close();
  const next = await world.start(), { animations, drafts } = listOf(next, BIT), found = [];
  for (const { id } of [...animations.filter(({ draft }) => draft), ...drafts]) found.push(inFile(JSON.stringify(inEditor(accepted(await finish(next.animations.open(BIT, { animation: id })), id)))).number);
  assert.deepEqual([found.sort(), world.fileOf(first).number], [[11, 12], 1]);
});

scene('A file taken in beside an open animation, and one deleted in the window it’s open in: nothing is mixed up.', async ({ finish, world: make }) => {
  const world = make(), one = await world.start(), two = await world.start();
  await take(finish, one, 1);
  const mine = await change(finish, one, first, 9), beside = accepted(await finish(two.made.takeIn(fileOf(30, { id: first }), { how: 'both' }))).id;
  accepted(await finish(use(one, mine)), first);
  assert.deepEqual([world.fileOf(first).number, world.fileOf(beside).number], [9, 30]);
  const open = await change(finish, one, first, 10), gone = accepted(await finish(one.animations.remove(BIT, first)), first), kept = accepted(await finish(one.animations.keep(BIT, first, later(open.out, 40), 'Move 1')));
  assert.notEqual(kept.id, first, 'what is made of it after that is one of its own');
  const back = await finish(one.animations.restore(BIT, first, gone.rev));
  accepted(back, first);
  const drafts = [...world.files.drafts.values()].map(text => inDraft(text)?.number).sort();
  assert.deepEqual([world.fileOf(first).number, drafts], [9, [10, 40]]);
});

// ---------- how one rests ----------
scene('One of a companion we have drawn anew since rests, is listed, renamed, switched, deleted and brought back, and nothing of that touches its pictures.', async ({ finish, world: make }) => {
  const world = make(), before = await world.start();
  await take(finish, before, 1, { as: 'walk', name: 'Stroll' });
  await take(finish, before, 2, { name: 'Hop' });
  accepted(await finish(before.animations.pick(BIT, 'walk', first)), first);
  before.close();
  const today = redrawn(), window = await world.start({ bases: { [BIT]: today } });
  const rests = () => listOf(window, BIT).animations.map(row => [row.id, restsOf(row), row.on]);
  assert.deepEqual([rests(), window.playing(BIT, 'walk'), window.playing(BIT, 'idle')], [[[first, 'redrawn', true], [second, 'redrawn', true]], [], []]);
  const text = world.files.made.get(first), opened = accepted(await finish(window.animations.open(BIT, { animation: first })), first);
  assert.deepEqual([opened.editor.design, world.files.made.get(first), world.files.drafts.size, inFile(JSON.stringify(inEditor(opened))).number], [today, text, 0, 1], 'opening it throws nothing away');
  assert.equal(createPlayWork(opened.editor).result().problem, null, 'the editor takes it');
  const { on } = JSON.parse(text), out = later(inEditor(opened), 8);
  accepted(await finish(window.animations.keep(BIT, first, out, 'Stroll')), first);
  accepted(await finish(window.animations.rename(BIT, first, 'Long walk')), first);
  assert.deepEqual([JSON.parse(world.files.made.get(first)).on, world.draftsOf(BIT, first).map(({ source }) => source.on)], [on, [on]], 'only “Use it” says that it’s for the companion of today');
  assert.deepEqual(rests()[0], [first, 'redrawn', true]);
  // Choosing it is no “Use it”: it rests as before, and the answer says why. Asked before “Use it”, it’s said that it will play then.
  for (const pending of [window.animations.pick(BIT, 'walk', first), window.animations.turn(BIT, second, true)]) assert.equal(accepted(await finish(pending)).why, 'redrawn');
  assert.equal((await finish(window.animations.beforeUse(BIT, { ...out, name: 'Long walk' }))).why, null);
  accepted(await finish(window.animations.turn(BIT, second, false)), second);
  const { rev } = accepted(await finish(window.animations.remove(BIT, second)), second);
  accepted(await finish(window.animations.restore(BIT, second, rev)), second);
  assert.deepEqual([rests(), JSON.parse(world.files.made.get(first)).on], [[[first, 'redrawn', true], [second, 'redrawn', false]], on]);
});

for (const as of ['walk', 'sleep', 'attack', 'idle', 'dance']) scene(`${NAME[as]}: one that rests because we have drawn the companion anew plays again after “Use it”, for good.`, async ({ finish, world: make }) => {
  const world = make(), before = await world.start();
  await take(finish, before, 1, { as });
  if (!isSwitched(as)) accepted(await finish(before.animations.pick(BIT, as, first)), first);
  before.close();
  const today = redrawn(), window = await world.start({ bases: { [BIT]: today } }), was = world.fileOf(first), opened = accepted(await finish(window.animations.open(BIT, { animation: first })), first), out = later(inEditor(opened), 8);
  accepted(await finish(window.animations.keep(BIT, first, out, 'Move 1')), first);
  const answer = accepted(await finish(use(window, { id: first, out, name: 'Move 1' })), first), { view } = was.play;
  assert.deepEqual([answer.on, answer.why, answer.pushed], [true, null, []]);
  const { on, follows, colors, play, number } = world.fileOf(first), gone = ch => ['H', 'p'].includes(was.follows[ch]);
  assert.deepEqual([on.view, on.art], [view, mainOf(today, view).map(row => row.replaceAll(' ', '.'))], 'it has the drawing of today');
  assert.ok(Object.keys(was.follows).some(gone), '(a letter that follows one that is gone is among them)');
  assert.deepEqual([follows, number, play.pictures], [Object.fromEntries(Object.entries(was.follows).filter(([ch]) => !gone(ch))), 8, was.play.pictures]);
  for (const ch of Object.keys(was.colors)) if (ch !== 'z') assert.equal(colors[ch], was.colors[ch], 'every color stays');
  assert.deepEqual([readKept(world.files.made.get(first), { id: first }).locked, restsOf(rowOf(window, BIT, first)), rowOf(window, BIT, first).draft, world.files.drafts.size, window.playing(BIT, as)], [false, null, false, 0, [first]]);
  // Another change, and another start: it goes on playing.
  accepted(await finish(use(window, await change(finish, window, first, 10))), first);
  window.close();
  const next = await world.start({ bases: { [BIT]: today } });
  assert.deepEqual([restsOf(rowOf(next, BIT, first)), next.playing(BIT, as), world.fileOf(first).number, next.chosen(BIT, slot(as, first))], [null, [first], 10, valueOf(as, first)]);
});

scene('One that can’t play on this body is kept all the same, and its row says why it rests.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), { id } = accepted(await finish(window.animations.open(BIT, { as: 'idle' }))), out = flightless(6, id);
  const said = await finish(window.animations.beforeUse(BIT, { ...out, name: 'Take off' })), answer = accepted(await finish(use(window, { id, out, name: 'Take off' })), id);
  assert.deepEqual([said.why, answer.why, world.fileOf(id).number, world.files.drafts.size], ['kind', 'kind', 6, 0]);
  // (Whether it's picked all the same is open: the answer, the list and the settings have to say the same.)
  const isPicked = world.chosen(BIT, 'fly') === id;
  assert.deepEqual([answer.on, rowOf(window, BIT, id).on, window.playing(BIT, 'fly')], [isPicked, isPicked, []]);
  if (isPicked) assert.equal(restsOf(rowOf(window, BIT, id)), 'kind');
});

scene('A row names the skins of ours in which an animation rests.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1);
  const row = JSON.stringify(rowOf(window, BIT, first)), design = designOf(BIT), keys = restsIn(design, world.fileOf(first).play.view);
  assert.ok(keys.length);
  for (const key of keys) assert.ok(row.includes(JSON.stringify(key)) || row.includes(design.skins[key].label), `${key} is named`);
});

// ---------- room for twelve ----------
const last = n => `my-zzzzzzzzzz${String(n).padStart(2, '0')}`;
async function twelve(finish, window, idOf = last, as = 'idle') { for (let n = 1; n <= 12; n++) await take(finish, window, 100 + n, { id: idOf(n), as, name: `Full ${n}` }); }
// Does it, and says who doesn't play any more: [{ id, name }].
async function pushedBy(window, go, as = 'idle') {
  const names = new Map(listOf(window, BIT).animations.map(({ id, name }) => [id, name])), before = window.playing(BIT, as), answer = await go(), now = window.playing(BIT, as);
  return { answer, out: before.filter(id => !now.includes(id)).map(id => ({ id, name: names.get(id) })) };
}
const named = pushed => pushed.map(({ id, name }) => ({ id, name }));

for (const as of ['idle', 'dance']) scene(`${NAME[as]}: a thirteenth is kept and never refused; who has no room beside it any more is named before and after “Use it”.`, async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await twelve(finish, window, last, as);
  assert.equal(window.playing(BIT, as).length, 12);
  const entry = await begin(finish, window, 7, { as }), asked = writesIn(window).length, settings = JSON.stringify(window.valueOf(BIT));
  const said = await finish(window.animations.beforeUse(BIT, { ...entry.out, name: entry.name }));
  assert.deepEqual([writesIn(window).length, JSON.stringify(window.valueOf(BIT)), world.files.made.size, world.files.drafts.size], [asked, settings, 12, 1], 'asking does nothing');
  const { answer, out } = await pushedBy(window, () => finish(use(window, entry)), as);
  accepted(answer, entry.id);
  assert.deepEqual([out, answer.on, answer.why, named(answer.pushed)], [[{ id: last(12), name: 'Full 12' }], true, null, out]);
  assert.deepEqual([said.why, named(said.pushed)], [null, out]);
  assert.deepEqual([rowOf(window, BIT, last(12)).on, restsOf(rowOf(window, BIT, last(12))), restsOf(rowOf(window, BIT, entry.id))], [true, 'room', null]);
});

scene('A thirteenth that comes after all others by its id rests itself, is on, and pushes nobody out.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await twelve(finish, window, n => idFor(n));
  const entry = await begin(finish, window, 7), { answer, out } = await pushedBy(window, () => finish(use(window, entry)));
  accepted(answer, entry.id);
  assert.deepEqual([out, answer.on, answer.why, answer.pushed, restsOf(rowOf(window, BIT, entry.id)), world.fileOf(entry.id).number], [[], true, 'room', [], 'room', 7]);
});

for (const [what, go] of Object.entries({
  'switched on again': (finish, window) => finish(window.animations.turn(BIT, first, true)),
  'used again': async (finish, window) => finish(use(window, await change(finish, window, first, 9))),
})) scene(`One that was off and is ${what} pushes out the last one, and the answer says so.`, async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1);
  accepted(await finish(window.animations.turn(BIT, first, false)), first);
  await twelve(finish, window);
  assert.deepEqual([window.playing(BIT, 'idle').length, rowOf(window, BIT, first).on], [12, false]);
  const { answer, out } = await pushedBy(window, () => go(finish, window));
  accepted(answer, first);
  assert.deepEqual([out, answer.why, named(answer.pushed)], [[{ id: last(12), name: 'Full 12' }], null, out]);
  chosen(world, window, BIT, 'idle', first);
});

scene('One that is on already, and is changed and used again, pushes out nobody anew.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1);
  await twelve(finish, window);
  assert.equal(restsOf(rowOf(window, BIT, last(12))), 'room');
  const entry = await change(finish, window, first, 9), said = await finish(window.animations.beforeUse(BIT, { ...entry.out, name: entry.name })), { answer, out } = await pushedBy(window, () => finish(use(window, entry)));
  assert.deepEqual([out, accepted(answer, first).pushed, said.pushed, answer.why], [[], [], [], null]);
});

scene('One for now and then takes the room of a dance, and never the other way round.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  for (let n = 1; n <= 7; n++) accepted(await finish(window.made.takeIn(sixPictures(n, { id: last(n), name: `Full ${n}`, as: n === 7 ? 'dance' : 'idle' }))), last(n));
  assert.deepEqual([window.playing(BIT, 'idle').length, window.playing(BIT, 'dance')], [6, [last(7)]], '(Bit’s room is full)');
  const idle = await pushedBy(window, () => finish(window.made.takeIn(sixPictures(8, { id: last(9), name: 'Later' }))), 'dance');
  assert.deepEqual([idle.out, window.playing(BIT, 'idle').at(-1)], [[{ id: last(7), name: 'Full 7' }], last(9)], 'also with an id that comes after its');
  const dance = await pushedBy(window, () => finish(window.made.takeIn(sixPictures(9, { id: first, name: 'First', as: 'dance' }))));
  assert.deepEqual([dance.out, window.playing(BIT, 'dance'), restsOf(rowOf(window, BIT, first))], [[], [], 'room']);
});

scene('One that comes back by Undo says too whom it pushes out.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await take(finish, window, 1);
  const { rev } = accepted(await finish(window.animations.remove(BIT, first)), first);
  await twelve(finish, window);
  const back = await pushedBy(window, () => finish(window.animations.restore(BIT, first, rev)));
  assert.deepEqual([back.out, back.answer.why, named(back.answer.pushed)], [[{ id: last(12), name: 'Full 12' }], null, back.out]);
});

// Twelve is for those for now and then. What fills a companion's room is how many pictures they have: seven with six each are as many as Bit
// can have from the front. So one with six for another moment takes the place of one of them.
function sixPictures(n, { id, name, as = 'idle' }) {
  const { play: { times, ...play }, ...file } = sixOf(madeOf(designOf(BIT), 'hop', 'idle'), n);
  const got = cleanAnimation({ for: BIT, ...file, play: { ...play, id, name, as, ...(as === 'walk' ? { stride: 9 } : as === 'idle' && { times }) } });
  assert.ok(got && !got.left, 'a clean file');
  return writeAnimation({ for: BIT, colors: got.colors, follows: got.follows, on: got.on, play: got.play });
}
scene('One with many pictures that is picked for walking pushes out one for now and then, and the answer says whom.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  for (let n = 1; n <= 8; n++) accepted(await finish(window.made.takeIn(sixPictures(n, { id: last(n), name: `Full ${n}` }))), last(n));
  accepted(await finish(window.made.takeIn(sixPictures(9, { id: second, name: 'Stroll', as: 'walk' }))), second);
  assert.equal(restsOf(rowOf(window, BIT, last(8))), 'room', '(Bit’s room is full)');
  const said = await finish(window.animations.beforeUse(BIT, { ...inFile(world.files.made.get(second)), name: 'Stroll' }));
  const walk = await pushedBy(window, () => finish(window.animations.pick(BIT, 'walk', second)));
  assert.deepEqual([walk.answer.why, named(walk.answer.pushed), named(said.pushed)], [null, walk.out, walk.out]);
  assert.ok(walk.out.length, 'the walk takes somebody’s room');
  assert.deepEqual(window.playing(BIT, 'walk'), [second]);
});

scene('One that threw an error rests, and isn’t counted when somebody asks who is pushed out.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  await twelve(finish, window);
  window.broken.add(last(3));
  window.runtime.setOwn(BIT, {});
  assert.equal(restsOf(rowOf(window, BIT, last(3))), 'wrong');
  const entry = await begin(finish, window, 7), said = await finish(window.animations.beforeUse(BIT, { ...entry.out, name: entry.name })), { answer, out } = await pushedBy(window, () => finish(use(window, entry)));
  assert.deepEqual([out, answer.why, answer.pushed, said.why, said.pushed], [[], null, [], null, []]);
});

// ---------- as many as there may be ----------
scene('The fifty places for what is unfinished are for all three kinds together, and whoever hears that they’re full sees all of them.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), mine = await begin(finish, window, 7), { id: skin } = accepted(await finish(window.skins.open(BIT)));
  accepted(await finish(window.skins.keep(BIT, skin, skinOf(skin, '#b56132'), 'Sunset')), skin);
  const { source } = await drawing(1);
  for (let n = 1; n <= 48; n++) await finish(window.host.drafts.save(idFor(200 + n), writeDraft({ name: `Pebble ${n}`, source }), 0));
  assert.equal(world.files.drafts.size, 50);
  const { id } = accepted(await finish(window.animations.open(BIT, { as: 'sleep' }))), out = drawn(8, { as: 'sleep', id }), answer = await finish(window.animations.keep(BIT, id, out, 'Nap'));
  refused(answer, 'too-many');
  const kindsIn = list => Object.fromEntries(['companion', 'companion-skin', 'companion-animation'].map(kind => [kind, list.filter(one => one.kind === kind).length]));
  for (const list of [window.animations.unfinished(), window.skins.unfinished(), ...(answer.refused.unfinished ? [answer.refused.unfinished] : [])]) {
    const { 'companion-animation': animations, ...others } = kindsIn(list);
    assert.deepEqual(others, { companion: 48, 'companion-skin': 1 });
    assert.ok(animations >= 1 && list.some(one => one.kind === 'companion-animation' && one.for === BIT && one.id === mine.id && one.name === 'Hop'));
  }
  // Once one is gone the last step is kept.
  accepted(await finish(window.drafts.discard(idFor(201))), idFor(201));
  accepted(await finish(window.animations.keep(BIT, id, out, 'Nap')), id);
  assert.deepEqual(world.draftsOf(BIT, id).map(({ number }) => number), [8]);
});

scene('There can be fifty animations in all. One more is refused in words and stays unfinished until one is deleted.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start();
  for (let n = 1; n <= 50; n++) await finish(window.host.save(idFor(n), fileOf(n, { id: idFor(n), companion: n % 2 ? BIT : JELLY }), 0));
  const entry = await begin(finish, window, 90, { as: 'walk' });
  refused(await finish(use(window, entry)));
  assert.deepEqual([world.files.made.size, world.draftsOf(BIT, entry.id).map(({ number }) => number), world.chosen(BIT, 'walk')], [50, [90], null]);
  // (One that is there already can still be changed.)
  accepted(await finish(use(window, await change(finish, window, first, 91))), first);
  accepted(await finish(window.animations.remove(BIT, first)), first);
  accepted(await finish(use(window, entry)), entry.id);
  chosen(world, window, BIT, 'walk', entry.id);
});

// ---------- the others leave it alone ----------
scene('A draft of an animation is none of the unfinished companions or skins, and can’t be opened, used or thrown away as one.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), { id } = await begin(finish, window, 7), [{ draft, text }] = world.draftsOf(BIT, id);
  assert.deepEqual([window.drafts.all(), window.skins.list(BIT).drafts, window.skins.list(BIT).skins], [[], [], []]);
  refused(await finish(window.drafts.open(draft)));
  refused(await finish(window.drafts.discard(draft)));
  refused(await finish(window.skins.open(BIT, { skin: id })));
  refused(await finish(window.skins.discard(BIT, id)));
  await finish(window.drafts.use(draft, await drawing(1)));
  await finish(window.drafts.keep(draft, (await drawing(2)).source, 'Pebble 2'));
  assert.equal(world.files.drafts.get(draft), text);
  // The other way round, too.
  const { id: skin } = accepted(await finish(window.skins.open(BIT)));
  accepted(await finish(window.skins.keep(BIT, skin, skinOf(skin, '#b56132'), 'Sunset')), skin);
  assert.deepEqual(listOf(window, BIT).drafts.map(row => row.id), [id]);
  refused(await finish(window.animations.open(BIT, { animation: skin })));
  refused(await finish(window.animations.discard(BIT, skin)));
});

scene('An animation of a companion that isn’t here waits, and is there again with it.', async ({ finish, world: make }) => {
  const world = make(), before = await world.start();
  await take(finish, before, 1, { as: 'fly' });
  accepted(await finish(before.animations.pick(JELLY, 'fly', first)), first);
  const { id } = await begin(finish, before, 7, { companion: JELLY }), files = [new Map(world.files.made), new Map(world.files.drafts)];
  before.close();
  const without = await world.start({ here: [BIT] });
  assert.deepEqual([without.animations.canHave(JELLY), listOf(without, JELLY).animations, listOf(without, BIT).animations, listOf(without, BIT).drafts], [false, [], [], []]);
  for (const animation of [first, id]) refused(await finish(without.animations.open(JELLY, { animation })));
  assert.deepEqual([world.files.made, world.files.drafts], files);
  without.close();
  const back = await world.start();
  assert.deepEqual([rowOf(back, JELLY, first).on, draftRowOf(back, JELLY, id)?.id], [true, id]);
});

scene('A file from a newer version is shown and locked: it can’t be opened, renamed or written over, and can still be picked.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), file = JSON.parse(fileOf(1, { as: 'walk' }));
  file.play.sound = 'boing';
  const text = JSON.stringify(file);
  await finish(window.host.save(first, text, 0));
  assert.equal(rowOf(window, BIT, first).locked, true);
  refused(await finish(window.animations.rename(BIT, first, 'Boing')));
  refused(await finish(window.animations.open(BIT, { animation: first })));
  const answer = await finish(use(window, { id: first, out: drawn(9, { as: 'walk', id: first }), name: 'Mine' }));
  assert.equal(world.files.made.get(first), text, 'nothing is written over it');
  if (!answer.refused) assert.equal(world.fileOf(answer.id).number, 9);
  accepted(await finish(window.animations.pick(BIT, 'walk', first)), first);
  chosen(world, window, BIT, 'walk', first);
});

// ---------- whatever is asked ----------
scene('Whatever a call is given, it answers and never throws, and nothing that was kept changes.', async ({ finish, world: make }) => {
  const world = make(), window = await world.start(), { animations } = window;
  await take(finish, window, 1, { as: 'walk', name: 'Stroll' });
  accepted(await finish(animations.pick(BIT, 'walk', first)), first);
  const { id, out } = await begin(finish, window, 7), files = [new Map(world.files.made), [...world.files.drafts.values()].map(text => inDraft(text)?.number)], settings = JSON.stringify(window.valueOf(BIT));
  const odd = [undefined, null, '', 'nobody', 7, {}, idFor(99), '__proto__', 'constructor'], broken = [{}, { play: {} }, { ...out, play: { ...out.play, pictures: [] } }, { ...out, colors: null }, { ...out, on: null }, { ...out, play: { ...out.play, as: 'swim' } }, { ...out, play: { ...out.play, pictures: [{ art: ['??'], ms: 200 }] } }, { play: 'x', colors: [], follows: 1, on: 2 }];
  const asked = [];
  const ask = async (name, ...args) => {
    let promise;
    try { promise = animations[name](...args); } catch (error) { assert.fail(`${name}(${JSON.stringify(args)?.slice(0, 80)}) throws: ${error.message}`); }
    const answer = await finish(promise);
    asked.push(name);
    assert.ok(answer && typeof answer === 'object', `${name} answers`);
    if (answer.refused) { assert.equal(typeof answer.refused.code, 'string'); words(answer.refused.text); } else assert.ok(name === 'beforeUse' ? Array.isArray(answer.pushed) : Object.hasOwn(answer, 'id'), `${name} answers with an id`);
    return answer;
  };
  for (const it of odd) {
    assert.doesNotThrow(() => { animations.canHave(it); animations.list(it); });
    assert.equal(animations.canHave(it), false);
    for (const name of ['open', 'keep', 'use', 'beforeUse', 'pick', 'turn', 'rename', 'remove', 'removeForGood', 'restore', 'replace', 'discard', 'undoDiscard']) refused(await ask(name, it, first, out, 'x'));
    if (it === undefined) continue;
    refused(await ask('open', BIT, { animation: it ?? idFor(98) }));
    for (const name of ['rename', 'remove', 'removeForGood', 'discard', 'undoDiscard', 'restore']) refused(await ask(name, BIT, it, 'x'));
    refused(await ask('turn', BIT, it, false));
    refused(await ask('replace', BIT, first, it));
    if (it !== null) { refused(await ask('pick', BIT, 'walk', it)); refused(await ask('pick', BIT, it, first)); }
  }
  for (const it of broken) {
    refused(await ask('use', BIT, id, { ...it, name: 'Broken' }));
    const answer = await ask('keep', BIT, id, it, 'Broken');
    if (!answer.refused) assert.ok(['empty', 'kept'].includes(answer.became));
    await ask('beforeUse', BIT, it);
  }
  assert.ok(asked.length > 100);
  for (const text of world.files.drafts.values()) assert.ok(!readDraft(text).problem && !readDraft(text).locked, 'nothing broken is kept');
  assert.deepEqual([[new Map(world.files.made), [...world.files.drafts.values()].map(text => inDraft(text)?.number)], JSON.stringify(window.valueOf(BIT))], [files, settings]);
});
