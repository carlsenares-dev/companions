// Files that somebody hands on, taken in (takeIn in maker/companions.js), by two pages: tabs of a browser and windows of
// the desktop app. Nothing that is there is ever written over, and nothing that was deleted is in the way of its coming
// back: whatever two pages do to the same files, no text is lost.
//   node --test tools/take-in.test.mjs                  named cases, and 200 orders of events by chance: seconds
//   TAKE_RUNS=20000 node --test tools/take-in.test.mjs  so many (TAKE_START: the first one's number)
import test from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFileSync } from 'node:fs';
import { app, tabs } from './lib/two-pages.mjs';               // (first: it brings what the engine needs of a page while it loads)
import { ANIMATION, SKIN } from './lib/own-files.mjs';
import { applyPlan } from '../engine/plans.js';
import { isMadeId, LIMITS, newMadeId, readKept, readMade, THING, withId, writeMade } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { MOST_OF } from '../runtime/made.js';
import { STRINGS } from '../ui/strings.js';

const RUNS = Number(process.env.TAKE_RUNS) || 200, START = Number(process.env.TAKE_START) || 0;
const file = path => readFileSync(new URL(path, import.meta.url), 'utf8').trim();
const DRAWN = file('./maker/saved-free-1.json'), PLAYER = file('./skin/saved-1.json'), BASE = JSON.parse(DRAWN);
const KINDS = ['companion', 'companion-skin', 'companion-animation'];
const idOf = n => `my-${String(n).padStart(12, '0')}`, A = idOf(1), B = idOf(2);
// One of each kind with this id, name, and color: which one it is shows in the color.
const color = n => `#${n.toString(16).padStart(6, '0')}`;
const LETTER = Object.keys(BASE.design.body.palette)[0];
const make = {
  companion: (id, name = 'Nova', n = 1) => withId(writeMade({ design: { ...BASE.design, name, body: { ...BASE.design.body, palette: { ...BASE.design.body.palette, [LETTER]: color(n) } } } }), id),
  'companion-skin': (id, name = 'Sunset', n = 1, of = 'bit') => writeSkin({ for: of, skin: { ...SKIN.skin, id, name, inks: { ...SKIN.skin.inks, a: color(n) } } }),
  'companion-animation': (id, name = 'Wave', n = 1, of = 'bit') => writeAnimation({ ...ANIMATION, for: of, colors: { ...ANIMATION.colors, a: color(n) }, play: { ...ANIMATION.play, id, name } }),
};
const NAMES = { companion: 'Nova', 'companion-skin': 'Sunset', 'companion-animation': 'Wave' };
const more = text => text.replace(/\}$/, ',"later":{"id":"my-zzzzzzzzzzzz","n":1e999}}');
const later = kind => `{"format":"${kind}","version":2}`;
const partOf = text => { const read = readKept(text); return read[THING[read.kind]]; };

const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };
const words = code => STRINGS[`made.take.no.${code}`] ?? STRINGS[`made.no.${code}`];
const refused = (answer, code, key) => assert.deepEqual(answer, { refused: { code, text: key ? STRINGS[key] : words(code) } });
const saves = page => page.asked.filter(([what]) => what === 'save').length;
// The same with both hosts.
const both = (name, run) => { for (const start of [tabs, app]) test(`${name} (${start === tabs ? 'tabs' : 'the app'})`, () => quietly(() => run(start))); };
// Every page knows what is there, and shows and lists that.
async function agree(world) {
  await world.heard();
  for (const page of world.pages) {
    const known = [...new Set([...world.ids(), ...page.files.problems().map(({ id }) => id)])];
    for (const id of known) {
      await page.files.settled(id);
      const text = world.text(id), read = text === null ? {} : readKept(text, { id });
      assert.equal(page.files.now(id).text, text, `page ${page.n} knows ${id}`);
      if (!read.problem) assert.deepEqual([page.files.file(id)?.text ?? null, page.files.kept(id)?.text ?? null], [text, read.kind === 'companion' ? text : null]);
      if (!read.problem) assert.equal(page.nameOf(id), read.kind === 'companion' ? read.design.name : undefined);
    }
  }
}

// ---------- taken in ----------
both('each kind is kept to the letter, under its own id; a companion comes on screen, the others are only there', async start => {
  const world = start(), page = await world.open(), other = await world.open();
  const texts = { companion: make.companion(A), 'companion-skin': make['companion-skin'](B, 'Sunset', 1, 'ghost'), 'companion-animation': make['companion-animation'](idOf(3)) };
  assert.deepEqual(await page.made.takeIn(texts.companion), { id: A, kind: 'companion', onScreen: true });
  assert.deepEqual(await page.made.takeIn(texts['companion-skin']), { id: B, kind: 'companion-skin' });
  assert.deepEqual(await page.made.takeIn(texts['companion-animation']), { id: idOf(3), kind: 'companion-animation' });
  assert.deepEqual([A, B, idOf(3)].map(world.text), KINDS.map(kind => texts[kind]));
  await agree(world);
  for (const one of world.pages) {
    assert.deepEqual([one.nameOf(A), one.made.isMade(A), one.made.isMade(B), Object.keys(one.runtime.inspect.all)], ['Nova', true, false, [A]]);
    // One for a companion that isn't here lies under that one's id all the same.
    assert.deepEqual([one.files.of('ghost').skins.map(({ skin }) => skin.id), one.files.of('bit').animations.map(({ play }) => play.id)], [[B], [idOf(3)]]);
  }
  assert.deepEqual([page.isOn(A), page.asked.map(([what]) => what)], [true, ['save', 'setOnScreen', 'save', 'save']]);
  // Once more, by either: it's there already.
  for (const one of [page, other]) for (const kind of KINDS) {
    const { id } = partOf(texts[kind]);
    assert.deepEqual(await one.made.takeIn(texts[kind]), { id, kind, same: true });
  }
  assert.deepEqual([saves(page), saves(other)], [3, 0]);
});

both('files that were saved in the first version open as before, and can be changed', async start => {
  for (const text of [DRAWN, PLAYER]) {
    const { made, runtime, files } = await start().open(), { id } = partOf(text), before = readMade(text, { id, source: true });
    assert.deepEqual(await made.takeIn(text), { id, kind: 'companion', onScreen: true });
    const { design, source, locked } = files.kept(id);
    assert.deepEqual([design, source, locked], [before.design, before.source, false]);
    assert.ok(source);
    assert.equal(writeMade({ design: runtime.inspect.all[id].design }), writeMade({ design: applyPlan(before.design) }));
    assert.deepEqual(await made.change(id, { name: 'Ada' }), { id });
    assert.deepEqual([files.kept(id).design, files.kept(id).source], [{ ...before.design, name: 'Ada' }, before.source]);
  }
});

both('a file with something in it that isn\'t known here: to the letter, also under a new id', async start => {
  for (const kind of KINDS) {
    const world = start(), { made, files } = await world.open(), text = more(make[kind](A));
    assert.equal((await made.takeIn(text)).id, A);
    assert.deepEqual([world.text(A), files.file(A).locked], [text, true]);
    const copy = await made.takeIn(text, { how: 'both' });
    assert.ok(isMadeId(copy.id) && copy.id !== A);
    assert.deepEqual([world.text(copy.id), world.text(A), files.file(copy.id).locked], [text.replace(`"id":"${A}"`, `"id":"${copy.id}"`), text, true]);
    if (kind === 'companion') { assert.equal(copy.onScreen, true); await assertLocked(made, copy.id); }
    await agree(world);
  }
});
const assertLocked = async (made, id) => refused(await made.change(id, { name: 'Ada' }), 'newer');

// ---------- something is there already ----------
// What can be there: its text, what the question says it is, and which question it is.
const there = incoming => KINDS.flatMap(kind => [
  [`another ${kind}`, make[kind](A, 'Old', 7), { kind, name: 'Old' }, incoming === 'companion' && kind === 'companion' ? 'replace' : 'both'],
  [`a locked ${kind}`, more(make[kind](A, 'Old', 7)), { kind, name: 'Old' }, 'newer'],
]);
both('all nine pairs of file kinds ask before writing, only two companions offer Replace', async start => {
  for (const kind of KINDS) for (const [what, old, was, ask] of there(kind)) {
    const world = start(), page = await world.open(), other = await world.open(), text = make[kind](A), says = `${kind} and ${what}`;
    await other.made.takeIn(old);
    await agree(world);
    const wasOn = page.isOn(A);
    const menu = await page.made.takeIn(text, { forMenu: true });
    assert.deepEqual([menu.ask, menu.on?.rev], [ask, ask === 'replace' ? page.files.rev(A) : undefined], says);
    // (Whatever else it's asked for, there is no way to write over it.)
    for (const options of [undefined, { how: 'replace', on: page.files.rev(A) }]) assert.deepEqual(await page.made.takeIn(text, options), { ask, id: A, kind, name: NAMES[kind], was }, says);
    assert.deepEqual([page.asked, world.text(A), page.isOn(A)], [[], old, wasOn], says);
    const answer = await page.made.takeIn(text, { how: 'both' });
    assert.ok(isMadeId(answer.id) && answer.id !== A, says);
    assert.deepEqual([world.text(answer.id), world.text(A), partOf(world.text(answer.id)).name], [withId(text, answer.id), old, NAMES[kind]], says);
    assert.deepEqual(answer, { id: answer.id, kind, ...(kind === 'companion' && { onScreen: true }) }, says);
    await agree(world);
  }
});

test('what is there can\'t be read: it stays, also a damaged one', () => quietly(async () => {
  const cases = ['{ broken', ...KINDS.map(later), later('companion-song'), '{"format":"companion-skin","version":1}', 'x'.repeat(LIMITS.file + 1)];
  for (const kind of KINDS) for (const old of cases) for (const shown of [false, true]) {
    // Read once before, or never.
    const world = tabs(), page = await world.open(), text = make[kind](A), says = `${kind} over ${old.slice(0, 50)}`;
    if (shown) await page.made.takeIn(make.companion(A, 'Old'));
    world.write(A, old);
    await world.heard();
    page.asked.length = 0;
    const asks = await page.made.takeIn(text), isStill = shown && !['companion-skin', 'companion-animation', 'companion-song'].some(other => old.includes(`"${other}"`));
    assert.deepEqual(asks, { ask: 'newer', id: A, kind, name: NAMES[kind], was: isStill ? { kind: 'companion', name: 'Old' } : null }, says);
    assert.deepEqual(page.asked, [], says);
    const copy = await page.made.takeIn(text, { how: 'both' });
    assert.deepEqual([world.text(copy.id), world.text(A)], [withId(text, copy.id), old], says);
    await agree(world);
  }
}));

test('the app has a file there that it didn\'t tell of: the same question', () => quietly(async () => {
  for (const kind of KINDS) {
    const text = make[kind](A), old = make['companion-skin'](A, 'Old', 7);
    // One it can't read itself: only beside it, and nothing is known of it.
    for (const newer of [later('companion'), later('companion-song'), 'x'.repeat(LIMITS.file + 1)]) {
      const world = app({ files: new Map([[A, newer]]) }), page = await world.open(), asks = await page.made.takeIn(text);
      assert.deepEqual(asks, { ask: 'newer', id: A, kind, name: NAMES[kind], was: null });
      assert.deepEqual([world.text(A), page.nameOf(A), page.files.file(A), page.isOn(A)], [newer, undefined, null, false]);
      const copy = await page.made.takeIn(text, { how: 'both' });
      assert.deepEqual([world.text(copy.id), world.text(A)], [withId(text, copy.id), newer]);
    }
    // One that came since the start: the refusal says what it is.
    const world = app(), page = await world.open();
    world.write(A, old);
    const asks = await page.made.takeIn(text);
    assert.deepEqual(asks, { ask: 'both', id: A, kind, name: NAMES[kind], was: { kind: 'companion-skin', name: 'Old' } });
    assert.deepEqual([world.text(A), page.nameOf(A), saves(page)], [old, undefined, 1]);
    // The very same one came since: it's there.
    const next = app(), again = await next.open();
    next.write(A, text);
    assert.deepEqual(await again.made.takeIn(text), { id: A, kind, same: true });
    // A damaged one goes aside there, and is still in the folder.
    const last = app({ files: new Map([[A, '{ broken']]) });
    assert.equal((await (await last.open()).made.takeIn(text)).id, A);
    assert.deepEqual([last.text(A), last.aside], [text, ['{ broken']]);
  }
}));

// The page doesn't know it yet: it hears of it only by the refusal.
both('somebody was faster, and the page only hears of it when it saves', async start => {
  for (const [kind, act] of KINDS.flatMap(kind => ['add', 'add and delete'].map(act => [kind, act]))) {
    let deaf = false;
    const held = [], world = start({ later: (tell, page) => { if (deaf && page.n === 0) held.push(tell); else tell(); }, wait: async (page, name, when) => { if (page.n === 0 && name === 'save' && when === 'asked') { const go = meanwhile; meanwhile = null; await go?.(); } } });
    let meanwhile = null;
    const page = await world.open(), other = await world.open(), text = make[kind](A), theirs = make['companion-animation'](A, 'Theirs', 8), says = `${kind}, ${act}`;
    let gone;
    deaf = true;
    meanwhile = async () => { await other.made.takeIn(theirs); if (act !== 'add') gone = await other.files.remove(A); };
    const answer = await page.made.takeIn(text);
    if (act === 'add') {
      assert.deepEqual(answer, { ask: 'both', id: A, kind, name: NAMES[kind], was: { kind: 'companion-animation', name: 'Theirs' } }, says);
      assert.deepEqual([world.text(A), saves(page)], [theirs, 1], says);
    } else {
      // What was deleted there can still come back.
      assert.ok(isMadeId(answer.id) && answer.id !== A, says);
      assert.deepEqual([world.text(answer.id), world.text(A), saves(page)], [withId(text, answer.id), null, 2], says);
      await other.files.restore(A, gone);
      assert.equal(world.text(A), theirs, says);
    }
    deaf = false;
    for (const tell of held) tell();
    await agree(world);
  }
});

// A host keeps one deleted file for an id: something else under it, and that one can't come back.
both('what was deleted keeps its id: the same file, or another one with it, comes in under a new one, without a question', async start => {
  for (const kind of KINDS) for (const by of ['page', 'other']) {
    const world = start(), page = await world.open(), other = await world.open(), old = make.companion(A, 'Old');
    await page.made.takeIn(old);
    const { rev } = await page.made.remove(A);
    await world.heard();
    for (const text of [make[kind](A), old]) {
      const { made } = by === 'page' ? page : other, answer = await made.takeIn(text), is = partOf(text);
      assert.ok(isMadeId(answer.id) && answer.id !== A, `${kind}, ${by}`);
      assert.deepEqual([world.text(answer.id), world.text(A), partOf(world.text(answer.id)).name], [withId(text, answer.id), null, is.name]);
    }
    assert.deepEqual(await page.made.restore(A, rev), { id: A, onScreen: true });
    assert.equal(world.text(A), old);
    await agree(world);
  }
});

test('only the list of the host says that it was deleted: before this page was opened', () => quietly(async () => {
  for (const kind of KINDS) {
    const world = app(), first = await world.open(), text = make[kind](A), old = make.companion(A, 'Old');
    await first.made.takeIn(old);
    await first.made.remove(A);
    const page = await world.open(), answer = await page.made.takeIn(text);
    assert.equal(page.files.rev(A), 0, 'this page never heard of it');
    assert.ok(isMadeId(answer.id) && answer.id !== A, kind);
    assert.deepEqual([world.text(answer.id), page.asked.filter(([what, id]) => what === 'save' && id === A)], [withId(text, answer.id), []]);
    const { rows: [row] } = await page.made.deleted();
    assert.equal((await page.made.restoreDeleted(row)).id, A);
    assert.equal(world.text(A), old);
  }
}));

test('a host that has such a list and does not say what is in it: a new id; one without a list: the id of the file', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await quietly(async () => {
    const lists = { 'no list': [undefined, true], 'an empty one': [async () => ({ all: [], more: false }), true], 'others in it': [async () => ({ all: [{ id: B, rev: 0, text: make.companion(B), at: 1 }], more: false }), true],
      'not all of them': [async () => ({ all: [{ id: B, rev: 0, text: make.companion(B), at: 1 }], more: true }), false],
      'it is in it': [async () => ({ all: [{ id: A, rev: 0, text: make.companion(A, 'Old'), at: 1 }], more: false }), false],
      refused: [async () => { throw { code: 'failed' }; }, false], broken: [() => { throw new Error('no'); }, false], nonsense: [async () => null, false], 'never answers': [() => new Promise(() => {}), false] };
    for (const [what, [deleted, isFree]] of Object.entries(lists)) {
      const world = tabs(), page = await world.open(), text = make.companion(A);
      page.host.deleted = deleted;
      let answer = null;
      page.made.takeIn(text).then(one => { answer = one; });
      const wait = async () => { for (let n = 0; n < 20; n++) await new Promise(setImmediate); };
      await wait();
      if (what === 'never answers') { t.mock.timers.tick(1999); await wait(); assert.equal(answer, null, 'two seconds'); t.mock.timers.tick(1); await wait(); }
      assert.equal(answer?.id === A, isFree, what);
      assert.equal(world.text(answer.id), withId(text, answer.id), what);
    }
  });
});

both('Undo after something else took the id: it\'s gone, and what is there stays as it is, also off the screen', async start => {
  for (const kind of KINDS) for (const when of ['taken in here', 'taken in there', 'taken in there while Undo is under way']) {
    let meanwhile = null;
    const world = start({ wait: async (page, name, at) => { if (page.n === 0 && name === 'restore' && at === 'asked') { const go = meanwhile; meanwhile = null; await go?.(); } } });
    const page = await world.open(), other = await world.open(), text = make[kind](A, 'New', 5);
    await page.made.takeIn(make.companion(A, 'Old'));
    assert.ok(page.isOn(A));
    await agree(world);
    const { rev } = await page.made.remove(A), by = when === 'taken in here' ? page : other;
    await world.heard();
    // (No file from somebody does that any more. The host still allows it: another version of the page, say.)
    const take = async () => { await by.files.save(A, text, by.files.rev(A)); await world.heard(); };
    if (when.endsWith('under way')) meanwhile = take; else await take();
    const asked = page.asked.length, says = `${kind}, ${when}`;
    for (let n = 0; n < 2; n++) refused(await page.made.restore(A, rev), 'gone', 'made.no.gone');
    assert.deepEqual([world.text(A), page.isOn(A), page.asked.slice(asked).filter(([what]) => what !== 'restore')], [text, false, []], says);
    if (kind === 'companion') assert.equal(page.nameOf(A), 'New', says);
    await agree(world);
  }
});

both('a file too long to be read took its id: Delete leaves that, says so, and goes on showing the companion', async start => {
  for (const kind of KINDS) {
    const world = start(), page = await world.open(), text = make[kind](A, 'New'), long = text + ' '.repeat(LIMITS.file);
    await page.made.takeIn(make.companion(A, 'Old'));
    world.write(A, long);
    await world.heard();
    refused(await page.made.remove(A), 'not-deleted', 'made.no.not-deleted');
    assert.deepEqual([world.text(A), page.nameOf(A), page.isOn(A), page.made.isMade(A)], [long, 'Old', true, true], kind);
  }
});

both('Undo after somebody else brought back the very same one: that is what was asked for', async start => {
  const world = start(), page = await world.open(), other = await world.open(), text = make.companion(A);
  await page.made.takeIn(text);
  const { rev } = await page.made.remove(A);
  await world.heard();
  await other.files.save(A, text, other.files.rev(A));
  await world.heard();
  assert.deepEqual(await page.made.restore(A, rev), { id: A, onScreen: true });
  assert.deepEqual([world.text(A), page.isOn(A)], [text, true]);
  await agree(world);
});

both('a page opened after a delete takes the same file in again: under a new id, and one refusal at most says so', async start => {
  for (const kind of KINDS) {
    const world = start(), first = await world.open(), text = make[kind](A);
    await first.made.takeIn(text);
    // (Something else changes after the delete: the list a new page gets has a higher number than that.)
    if (kind === 'companion') await first.made.remove(A); else await first.files.remove(A);
    await first.made.takeIn(make.companion(B, 'Other'));
    const page = await world.open(), answer = await page.made.takeIn(text);
    assert.ok(isMadeId(answer.id) && ![A, B].includes(answer.id), kind);
    assert.deepEqual([world.text(answer.id), world.text(A)], [withId(text, answer.id), null], kind);
    assert.ok(saves(page) <= 2, `${kind}: ${saves(page)} saves`);
    await agree(world);
  }
});

// ---------- refused ----------
both('files that can\'t be used, in words, and nothing is touched', async start => {
  const world = start(), page = await world.open(), good = make['companion-skin'](A), json = JSON.parse(good);
  for (const [text, code, key] of [
    [null, 'damaged'], [undefined, 'damaged'], [new Uint8Array(4), 'damaged'], ['', 'damaged'], ['hello', 'damaged'], ['{}', 'damaged'], [good.slice(0, -1), 'damaged'], [good.replace('{', '{"version":1,'), 'damaged'],
    ['x'.repeat(LIMITS.file + 1), 'too-big'], [good.replace(/\}$/, `,"x":"${'é'.repeat(LIMITS.file / 2)}"}`), 'too-big'],
    ...[...KINDS, 'companion-song'].map(kind => [later(kind), 'newer', 'made.problemNewer']), ['{"format":"companion-song","version":1}', 'newer', 'made.problemNewer'],
    ...KINDS.map(kind => [`{"format":"${kind}","version":1}`, 'refused']), [JSON.stringify({ ...json, for: A }), 'refused'], [JSON.stringify({ ...json, skin: { ...json.skin, id: 'bit' } }), 'refused'],
  ]) for (const options of [undefined, { how: 'both' }]) {
    const answer = await page.made.takeIn(text, options);
    refused(answer, code, key);
    assert.ok(answer.refused.text.length > 10);
  }
  assert.deepEqual([page.asked, world.ids()], [[], []]);
});

both('when it can\'t be saved, everything is as it was', async start => {
  const world = start(), page = await world.open();
  await page.made.takeIn(make.companion(B, 'Old'));
  await page.made.takeIn(make['companion-skin'](idOf(3), 'Old'));
  world.fill(true);
  for (const kind of KINDS) {
    refused(await page.made.takeIn(make[kind](A)), 'write-failed');
    refused(await page.made.takeIn(make[kind](A), { how: 'both' }), 'write-failed');
  }
  assert.deepEqual([world.ids().sort(), page.nameOf(A), page.nameOf(B), page.isOn(B), Object.keys(page.runtime.inspect.all)], [[B, idOf(3)], undefined, 'Old', true, [B]]);
  assert.deepEqual([world.text(B), world.text(idOf(3))], [make.companion(B, 'Old'), make['companion-skin'](idOf(3), 'Old')]);
  world.fill(false);
  assert.equal((await page.made.takeIn(make.companion(A))).id, A);
  await agree(world);
});

both('a companion that can\'t be shown isn\'t kept, and what is there stays', async start => {
  for (const old of [null, make.companion(A, 'Old'), make['companion-skin'](A, 'Old')]) {
    const world = start(), page = await world.open(), text = make.companion(A, 'Broken');
    if (old) await page.made.takeIn(old);
    page.runtime.refuses.add('Broken');
    if (!old) refused(await page.made.takeIn(text), 'not-shown');
    refused(await page.made.takeIn(text, { how: 'both' }), 'not-shown');
    assert.deepEqual([world.text(A), world.ids(), page.nameOf(A), page.isOn(A)], [old, old ? [A] : [], old && partOf(old).body ? 'Old' : undefined, !!old && !!partOf(old).body]);
    await agree(world);
  }
});

both('the most there may be, by kind, and those that are just coming count', async start => {
  for (const kind of KINDS) {
    const world = start(), page = await world.open(), most = MOST_OF[kind], other = KINDS.find(one => one !== kind);
    const answers = await Promise.all(Array.from({ length: most + 3 }, (_, n) => page.made.takeIn(make[kind](idOf(n + 1), `N${n}`))));
    assert.equal(answers.filter(({ id }) => id).length, most);
    const key = { companion: 'made.no.too-many', 'companion-skin': 'made.take.no.too-many-skins', 'companion-animation': 'made.take.no.too-many-animations' }[kind];
    for (const answer of answers.filter(({ id }) => !id)) refused(answer, 'too-many', key);
    assert.ok(STRINGS[key].includes(String(most)));
    const text = make[kind](A, 'Other');
    refused(await page.made.takeIn(text, { how: 'both' }), 'too-many', key);
    // For the other kinds there is room, and for this one once one of them is deleted.
    assert.equal((await page.made.takeIn(make[other](idOf(900)))).id, idOf(900));
    assert.equal(world.ids().length, most + 1);
    await page.files.remove(A);
    assert.ok((await page.made.takeIn(text)).id);
    assert.equal(world.ids().length, most + 1);
  }
});

both('the host has no more room for files of any kind', async start => {
  const world = start(), page = await world.open();
  for (let n = 0; n < LIMITS.count; n++) world.write(idOf(n + 1), n < 60 ? make['companion-skin'](idOf(n + 1)) : later('companion-song'));
  await world.heard();
  const NEW = idOf(LIMITS.count + 1);
  for (const kind of KINDS) refused(await page.made.takeIn(make[kind](NEW)), 'too-many', 'made.take.no.no-room');
  assert.deepEqual([world.ids().length, page.nameOf(NEW)], [LIMITS.count, undefined]);
});

both('a name that is taken stays: it is their name', async start => {
  const { made, nameOf } = await start().open();
  await made.takeIn(make.companion(A));
  await made.takeIn(make.companion(B));
  const { id } = await made.takeIn(make.companion(A), { how: 'both' });
  assert.deepEqual([A, B, id].map(nameOf), ['Nova', 'Nova', 'Nova']);
});

// ---------- one after the other ----------
both('several at once for one id: in the order they came, and the first is what the others are asked about', async start => {
  const world = start(), { made } = await world.open(), texts = [make.companion(A, 'One'), make['companion-skin'](A, 'Two'), make.companion(A, 'One'), make.companion(A, 'Other')];
  const [one, skin, same, other, renamed, gone, later] = await Promise.all([...texts.map(text => made.takeIn(text)), made.change(A, { name: 'Ada' }), made.remove(A), made.takeIn(texts[1])]);
  assert.deepEqual([one, same], [{ id: A, kind: 'companion', onScreen: true }, { id: A, kind: 'companion', same: true }]);
  assert.deepEqual([skin.ask, skin.was], ['both', { kind: 'companion', name: 'One' }]);
  assert.deepEqual([other.ask, other.was], ['replace', skin.was]);
  assert.deepEqual([renamed, gone.id, later], [{ id: A }, A, { id: later.id, kind: 'companion-skin' }]);
  assert.deepEqual([later.id === A, world.text(A), world.text(later.id)], [false, null, withId(texts[1], later.id)], 'deleted by then');
  await agree(world);
});

// ---------- by chance ----------
// Two pages, three ids. Each page does one thing after the other for an id, as a person does; the two go on side by side,
// and hear of each other late. `wrote` looks at each change of what is there: who made it has to have known exactly what
// was there before, and has to have been told to change or delete just that. Nothing takes the id of one that was deleted.
const chanced = async (seed, start) => {
  const chance = randomFrom(seedOf(`take ${seed}`)), below = n => Math.floor(chance() * n), pick = list => list[below(list.length)];
  const pause = async (most = 6) => { for (let n = below(most); n > 0; n--) await new Promise(setImmediate); };
  const IDS = [A, B, idOf(3)], log = [], says = () => `run ${seed}, ${start.name}\n${log.join('\n')}`;
  const markOf = text => { const read = readKept(text); return read.problem ?? (read.design?.body.palette[LETTER] ?? read.skin?.inks.a ?? read.colors.a); };
  const tell = text => (text === null ? 'nothing' : `${readKept(text).kind ?? ''} ${markOf(text)} ${partOf(text)?.name ?? ''}`);
  const wrongs = [], gone = new Set();                         // the ids of those whose last change was a deletion
  const wrote = (id, before, after, page) => {
    const wasGone = gone.delete(id);
    if (after === null) gone.add(id);
    if (!page) return log.push(`somebody: ${id.at(-1)} ${tell(before)} -> ${tell(after)}`);
    const act = page.acts.get(id) ?? { did: 'new id' };
    log.push(`${page.n} ${act.did}: ${id.at(-1)} ${tell(before)} -> ${tell(after)}`);
    const need = (is, what) => { if (!is) wrongs.push(`${what}: ${log.at(-1)}`); };
    if (before === null) { if (act.did === 'undo') need(after === act.text, 'an Undo brings back what was deleted'); else need(!wasGone, 'in the place of one that was deleted'); return; }
    // An old file is back where a new one couldn't be shown.
    if (act.wrote === before && after === act.over) return;
    need(page.files.now(id)?.text === before, 'done to something the page had not seen');
    const { problem, locked } = readKept(before, { id });
    if (act.did === 'remove') need(after === null, 'deleted');
    else need(act.did === 'change' && !locked && (problem === 'damaged' || (!problem && after !== null && markOf(after) === markOf(before))), 'a change is made on what was there');
    act.wrote = after;
  };
  const world = start({ later: async (fn, page) => { await pause(12); fn(page); }, wait: () => pause(4), wrote });
  const pages = [await world.open(), await world.open()];
  let made = 0;
  for (const page of pages) Object.assign(page, { acts: new Map(), turns: new Map(), undos: [] });
  const does = {
    async take(page, id) {
      const kind = pick(KINDS), n = ++made, given = make[kind](id, chance() < 0.1 ? 'Broken' : `T${n}`, n, pick(['bit', 'ghost'])), text = chance() < 0.15 ? more(given) : given;
      page.acts.set(id, { did: 'take' });
      const answer = await page.made.takeIn(text);
      if (!answer.ask) { assert.ok(answer.id || answer.refused, says()); return; }
      await pause();
      const how = pick(['replace', 'both', 'replace', 'neither']);
      if (how === 'neither') return;
      const beside = await page.made.takeIn(text, { how: 'both', ...(how === 'replace' && { like: id }) });
      assert.ok((beside.id && beside.id !== id) || beside.refused, says());
      if (how === 'replace' && answer.ask === 'replace' && beside.id) await does.remove(page, id);
    },
    async rename(page, id) { page.acts.set(id, { did: 'change', over: page.files.kept(id)?.text }); await page.made.change(id, { name: pick(['Kim', 'Ada', 'Broken', `R${++made}`]) }); },
    async remove(page, id) {
      const text = page.files.now(id)?.text ?? null, isCompanion = page.made.isMade(id);
      page.acts.set(id, { did: 'remove' });
      if (text === null) return;
      const answer = isCompanion ? await page.made.remove(id) : await page.files.remove(id).then(rev => ({ id, rev }), () => ({}));
      if (answer.rev !== undefined) page.undos.push({ id, rev: answer.rev, isCompanion });
    },
    async undo(page, id) {
      const at = page.undos.findLastIndex(one => one.id === id);
      if (at < 0) return;
      const [{ rev, isCompanion }] = page.undos.splice(at, 1);
      page.acts.set(id, { did: 'undo', text: deletedAs.get(`${id} ${rev}`) });
      if (isCompanion) await page.made.restore(id, rev); else await page.files.restore(id, rev).catch(() => {});
    },
    async spoil(page, id) { if (start === tabs) world.write(id, pick(['{ broken', later('companion'), later('companion-skin'), '{"format":"companion","version":1}'])); },
  };
  // Each text by its number, and what each deletion took away by the deletion's.
  const textAt = new Map(), deletedAs = new Map();
  for (const page of pages) {
    page.runtime.refuses.add('Broken');
    const note = ({ id, rev, text }) => textAt.set(`${id} ${rev}`, text), { host } = page;
    host.subscribe(note);
    for (const what of ['save', 'remove', 'restore']) {
      const ask = host[what];
      host[what] = async (...args) => {
        try {
          const answer = await ask(...args), [id, on] = args;
          note(answer);
          if (what === 'remove') deletedAs.set(`${id} ${answer.rev}`, textAt.get(`${id} ${on}`));
          return answer;
        } catch (error) { if (error.now) note(error.now); throw error; }
      };
    }
  }
  const all = [];
  for (let step = 0; step < 16; step++) {
    const page = pick(pages), id = pick(IDS), what = pick(['take', 'take', 'take', 'rename', 'rename', 'remove', 'remove', 'undo', 'undo', 'spoil']);
    const turn = (page.turns.get(id) ?? Promise.resolve()).then(() => does[what](page, id));
    page.turns.set(id, turn.catch(() => {}));
    all.push(turn);
    if (chance() < 0.5) await pause(20);
  }
  await Promise.all(all);
  assert.deepEqual(wrongs, [], says());
  try { await agree(world); } catch (error) { throw new Error(says(), { cause: error }); }
  // (Of what can't be read by now, only the page that could read it before shows something.)
  const ids = [...new Set([...IDS, ...world.ids()])].filter(id => world.text(id) === null || !readKept(world.text(id), { id }).problem);
  const [one, two] = pages.map(page => ({ of: ['bit', 'ghost'].map(id => Object.values(page.files.of(id)).map(list => list.filter(({ text }) => ids.includes(partOf(text).id)))), files: ids.map(id => [page.files.now(id), page.files.file(id), page.nameOf(id)]) }));
  assert.deepEqual(one, two, says());
  return log.length;
};
for (const start of [tabs, app]) test(`two pages save, delete, undo and take in, in any order (${start.name})`, () => quietly(async () => {
  let changes = 0;
  for (let seed = START; seed < START + RUNS / 2; seed++) changes += await chanced(seed, start);
  assert.ok(changes > RUNS * 2, `only ${changes} changes`);
}));
