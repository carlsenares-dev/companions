// Files that somebody hands on, taken in (takeIn in maker/companions.js), by two pages: tabs of a browser and windows of
// the desktop app. Nothing that is there gives way without the person's word, and whatever two pages do to the same
// files, no text is lost that nobody deleted.
//   node --test tools/take-in.test.mjs                  named cases, and 200 orders of events by chance: seconds
//   TAKE_RUNS=20000 node --test tools/take-in.test.mjs  so many (TAKE_START: the first one's number)
import test from 'node:test';
import assert from 'node:assert/strict';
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
// What can be there: its text, what the question says it is, and whether it can be replaced.
const there = kind => [
  [`another ${kind}`, make[kind](A, 'Old', 7), { kind, name: 'Old' }, true],
  [`a locked ${kind}`, more(make[kind](A, 'Old', 7)), { kind, name: 'Old' }, false],
];
both('its id is taken: nothing is done before the person answered, and then as they said', async start => {
  for (const kind of KINDS) for (const [what, old, was, replaces] of KINDS.flatMap(there)) for (const choice of ['replace', 'both']) {
    const world = start(), page = await world.open(), other = await world.open(), text = make[kind](A), says = `${kind} over ${what}, ${choice}`;
    await other.made.takeIn(old);
    await agree(world);
    const wasOn = page.isOn(A), asks = await page.made.takeIn(text), rev = page.files.rev(A);
    assert.deepEqual(asks, { ask: replaces ? 'replace' : 'both', id: A, kind, name: NAMES[kind], was, on: rev }, says);
    assert.deepEqual([page.asked, world.text(A), page.isOn(A)], [[], old, wasOn], says);
    const answer = await page.made.takeIn(text, { how: choice, on: asks.on });
    if (choice === 'both') {
      assert.ok(isMadeId(answer.id) && answer.id !== A, says);
      assert.deepEqual([world.text(answer.id), world.text(A), partOf(world.text(answer.id)).name], [withId(text, answer.id), old, NAMES[kind]], says);
      assert.deepEqual(answer, { id: answer.id, kind, ...(kind === 'companion' && { onScreen: true }) }, says);
    } else if (replaces) {
      assert.deepEqual([answer, world.text(A)], [{ id: A, kind, ...(kind === 'companion' && { onScreen: true }) }, text], says);
      assert.equal(page.isOn(A), kind === 'companion', says);
    } else {
      refused(answer, 'newer');
      assert.deepEqual([page.asked, world.text(A)], [[], old], says);
    }
    await agree(world);
  }
});

test('what is there can\'t be read: a damaged one can be replaced, all else stays beside it', () => quietly(async () => {
  const cases = [['{ broken', null, true], ...KINDS.map(kind => [later(kind), null, false]), [later('companion-song'), null, false], ['{"format":"companion-skin","version":1}', null, false], ['x'.repeat(LIMITS.file + 1), null, false]];
  for (const kind of KINDS) for (const [old, , replaces] of cases) for (const shown of [false, true]) {
    // Read once before, or never.
    const world = tabs(), page = await world.open(), text = make[kind](A), says = `${kind} over ${old.slice(0, 50)}`;
    if (shown) await page.made.takeIn(make.companion(A, 'Old'));
    world.write(A, old);
    await world.heard();
    page.asked.length = 0;
    const asks = await page.made.takeIn(text), isStill = shown && !['companion-skin', 'companion-animation', 'companion-song'].some(other => old.includes(`"${other}"`));
    assert.deepEqual(asks, { ask: replaces ? 'replace' : 'both', id: A, kind, name: NAMES[kind], was: isStill ? { kind: 'companion', name: 'Old' } : null, on: page.files.rev(A) }, says);
    const answer = await page.made.takeIn(text, { how: 'replace', on: asks.on });
    if (replaces) assert.deepEqual([answer.id, world.text(A)], [A, text], says); else { refused(answer, 'newer'); assert.deepEqual([page.asked, world.text(A)], [[], old], says); }
    const copy = await page.made.takeIn(text, { how: 'both' });
    assert.deepEqual([world.text(copy.id), world.text(A)], [withId(text, copy.id), replaces ? text : old], says);
    await agree(world);
  }
}));

test('the app has a file there that it didn\'t tell of: the same question', () => quietly(async () => {
  for (const kind of KINDS) {
    const text = make[kind](A), old = make['companion-skin'](A, 'Old', 7);
    // One it can't read itself: only beside it, and nothing is known of it.
    for (const newer of [later('companion'), later('companion-song'), 'x'.repeat(LIMITS.file + 1)]) {
      const world = app({ files: new Map([[A, newer]]) }), page = await world.open(), asks = await page.made.takeIn(text);
      assert.deepEqual(asks, { ask: 'both', id: A, kind, name: NAMES[kind], was: null, on: 0 });
      assert.deepEqual([world.text(A), page.nameOf(A), page.files.file(A), page.isOn(A)], [newer, undefined, null, false]);
      refused(await page.made.takeIn(text, { how: 'replace', on: asks.on }), 'newer');
      const copy = await page.made.takeIn(text, { how: 'both' });
      assert.deepEqual([world.text(copy.id), world.text(A)], [withId(text, copy.id), newer]);
    }
    // One that came since the start: the refusal says what it is.
    const world = app(), page = await world.open();
    world.write(A, old);
    const asks = await page.made.takeIn(text);
    assert.deepEqual(asks, { ask: 'replace', id: A, kind, name: NAMES[kind], was: { kind: 'companion-skin', name: 'Old' }, on: page.files.rev(A) });
    assert.deepEqual([world.text(A), page.nameOf(A), saves(page)], [old, undefined, 1]);
    assert.equal((await page.made.takeIn(text, { how: 'replace', on: asks.on })).id, A);
    assert.equal(world.text(A), text);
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

both('replaced is only what the person was asked about', async start => {
  for (const kind of KINDS) {
    const world = start(), page = await world.open(), other = await world.open(), text = make[kind](A), next = make['companion-skin'](A, 'Newer', 9);
    await other.made.takeIn(make.companion(A, 'Old'));
    await agree(world);
    const first = await page.made.takeIn(text);
    // Somebody else was faster.
    await other.made.takeIn(next, { how: 'replace', on: (await other.made.takeIn(next)).on });
    await world.heard();
    for (const on of [first.on, undefined, 0]) refused(await page.made.takeIn(text, { how: 'replace', on }), 'changed');
    assert.deepEqual([world.text(A), saves(page)], [next, 0]);
    // Asked again about what is there now, and gone by the time they answer.
    const second = await page.made.takeIn(text);
    assert.deepEqual([second.was, second.on > first.on], [{ kind: 'companion-skin', name: 'Newer' }, true]);
    await other.files.remove(A);
    await world.heard();
    refused(await page.made.takeIn(text, { how: 'replace', on: second.on }), 'changed');
    assert.equal(world.text(A), null);
    // Then nothing is in its way.
    assert.equal((await page.made.takeIn(text)).id, A);
    await agree(world);
  }
});

// The page doesn't know it yet: it hears of it only by the refusal.
both('somebody was faster, and the page only hears of it when it saves', async start => {
  for (const [kind, act] of KINDS.flatMap(kind => ['add', 'replace', 'delete'].map(act => [kind, act]))) {
    let deaf = false;
    const held = [], world = start({ later: (tell, page) => { if (deaf && page.n === 0) held.push(tell); else tell(); }, wait: async (page, name, when) => { if (page.n === 0 && name === 'save' && when === 'asked') { const go = meanwhile; meanwhile = null; await go?.(); } } });
    let meanwhile = null;
    const page = await world.open(), other = await world.open(), text = make[kind](A), theirs = make['companion-animation'](A, 'Theirs', 8), says = `${kind}, ${act}`;
    if (act !== 'add') { await other.made.takeIn(make.companion(A, 'Old')); await agree(world); }
    const asks = act === 'add' ? null : await page.made.takeIn(text);
    deaf = true;
    meanwhile = async () => { if (act === 'delete') await other.made.remove(A); else await other.made.takeIn(theirs, act === 'replace' ? { how: 'replace', on: other.files.rev(A) } : {}); };
    const answer = await page.made.takeIn(text, asks ? { how: 'replace', on: asks.on } : {});
    if (act === 'add') assert.deepEqual(answer, { ask: 'replace', id: A, kind, name: NAMES[kind], was: { kind: 'companion-animation', name: 'Theirs' }, on: page.files.rev(A) }, says);
    else refused(answer, 'changed');
    assert.deepEqual([world.text(A), saves(page)], [act === 'delete' ? null : theirs, 1], says);
    deaf = false;
    for (const tell of held) tell();
    await agree(world);
  }
});

both('the id of one that was deleted is free again', async start => {
  for (const kind of KINDS) {
    const world = start(), page = await world.open(), other = await world.open();
    await page.made.takeIn(make.companion(A, 'Old'));
    const { rev } = await page.made.remove(A);
    await world.heard();
    assert.equal((await other.made.takeIn(make[kind](A))).id, A);
    // Its Undo has nothing to bring back any more, and touches nothing.
    await world.heard();
    refused(await page.made.restore(A, rev), 'gone', 'made.no.gone');
    assert.equal(world.text(A), make[kind](A));
    await agree(world);
  }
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
    // (Put away again: an Undo that put it back on the screen would show.)
    const take = async () => { assert.equal((await by.made.takeIn(text)).id, A); if (kind === 'companion') await by.made.setOnScreen(A, false); await world.heard(); };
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
  await other.made.takeIn(text);
  await other.made.setOnScreen(A, false);
  await world.heard();
  assert.deepEqual(await page.made.restore(A, rev), { id: A, onScreen: true });
  assert.deepEqual([world.text(A), page.isOn(A)], [text, true]);
  await agree(world);
});

both('a page opened after a delete takes the same file in again: one refusal says what the save builds on', async start => {
  for (const kind of KINDS) {
    const world = start(), first = await world.open(), text = make[kind](A);
    await first.made.takeIn(text);
    // (Something else changes after the delete: the list a new page gets has a higher number than that.)
    if (kind === 'companion') await first.made.remove(A); else await first.files.remove(A);
    await first.made.takeIn(make.companion(B, 'Other'));
    const page = await world.open(), answer = await page.made.takeIn(text);
    assert.deepEqual([answer.id, answer.refused, world.text(A)], [A, undefined, text], kind);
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
  ]) for (const options of [undefined, { how: 'both' }, { how: 'replace', on: 0 }]) {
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
    for (const id of [B, idOf(3)]) refused(await page.made.takeIn(make[kind](id), { how: 'replace', on: page.files.rev(id) }), 'write-failed');
  }
  assert.deepEqual([world.ids().sort(), page.nameOf(A), page.nameOf(B), page.isOn(B), Object.keys(page.runtime.inspect.all)], [[B, idOf(3)], undefined, 'Old', true, [B]]);
  assert.deepEqual([world.text(B), world.text(idOf(3))], [make.companion(B, 'Old'), make['companion-skin'](idOf(3), 'Old')]);
  world.fill(false);
  assert.equal((await page.made.takeIn(make.companion(A))).id, A);
  await agree(world);
});

both('a companion that can\'t be shown: a new one isn\'t kept, and the one it was to replace is back', async start => {
  for (const old of [null, make.companion(A, 'Old'), make['companion-skin'](A, 'Old')]) {
    const world = start(), page = await world.open(), text = make.companion(A, 'Broken');
    if (old) await page.made.takeIn(old);
    page.runtime.refuses.add('Broken');
    refused(await page.made.takeIn(text, old ? { how: 'replace', on: page.files.rev(A) } : {}), 'not-shown');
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
    const text = make[kind](A, 'Other'), { on } = await page.made.takeIn(text);
    refused(await page.made.takeIn(text, { how: 'both' }), 'too-many', key);
    // In the place of one of its kind there is room, and for the other kinds; in the place of another kind there is none.
    assert.equal((await page.made.takeIn(text, { how: 'replace', on })).id, A);
    assert.equal((await page.made.takeIn(make[other](idOf(900)))).id, idOf(900));
    refused(await page.made.takeIn(make[kind](idOf(900)), { how: 'replace', on: page.files.rev(idOf(900)) }), 'too-many', key);
    assert.equal(world.ids().length, most + 1);
    if (kind === 'companion') continue;
    await page.files.remove(A);
    assert.equal((await page.made.takeIn(text)).id, A);
  }
});

both('the host has no more room for files of any kind', async start => {
  const world = start(), page = await world.open();
  for (let n = 0; n < LIMITS.count; n++) world.write(idOf(n + 1), n < 60 ? make['companion-skin'](idOf(n + 1)) : later('companion-song'));
  await world.heard();
  for (const kind of KINDS) refused(await page.made.takeIn(make[kind](idOf(500))), 'too-many', 'made.take.no.no-room');
  assert.deepEqual([world.ids().length, page.nameOf(idOf(500))], [LIMITS.count, undefined]);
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
  const world = start(), { made } = await world.open(), texts = [make.companion(A, 'One'), make['companion-skin'](A, 'Two'), make.companion(A, 'One')];
  const [one, two, three, renamed, gone, four] = await Promise.all([...texts.map(text => made.takeIn(text)), made.change(A, { name: 'Ada' }), made.remove(A), made.takeIn(texts[1])]);
  assert.deepEqual([one, three], [{ id: A, kind: 'companion', onScreen: true }, { id: A, kind: 'companion', same: true }]);
  assert.deepEqual([two.ask, two.was], ['replace', { kind: 'companion', name: 'One' }]);
  assert.deepEqual([renamed, gone.id, four], [{ id: A }, A, { id: A, kind: 'companion-skin' }]);
  assert.equal(world.text(A), texts[1]);
  await agree(world);
});

// ---------- by chance ----------
// Two pages, three ids. Each page does one thing after the other for an id, as a person does; the two go on side by side,
// and hear of each other late. `wrote` looks at each change of what is there: who made it has to have known exactly what
// was there before, and has to have been told to put something else in its place.
const chanced = async (seed, start) => {
  const chance = randomFrom(seedOf(`take ${seed}`)), below = n => Math.floor(chance() * n), pick = list => list[below(list.length)];
  const pause = async (most = 6) => { for (let n = below(most); n > 0; n--) await new Promise(setImmediate); };
  const IDS = [A, B, idOf(3)], log = [], says = () => `run ${seed}, ${start.name}\n${log.join('\n')}`;
  const markOf = text => { const read = readKept(text); return read.problem ?? (read.design?.body.palette[LETTER] ?? read.skin?.inks.a ?? read.colors.a); };
  const tell = text => (text === null ? 'nothing' : `${readKept(text).kind ?? ''} ${markOf(text)} ${partOf(text)?.name ?? ''}`);
  const wrongs = [];
  const wrote = (id, before, after, page) => {
    if (!page) return log.push(`somebody: ${id.at(-1)} ${tell(before)} -> ${tell(after)}`);
    const act = page.acts.get(id) ?? { did: 'new id' };
    log.push(`${page.n} ${act.did}: ${id.at(-1)} ${tell(before)} -> ${tell(after)}`);
    const need = (is, what) => { if (!is) wrongs.push(`${what}: ${log.at(-1)}`); };
    if (before === null) { if (act.did === 'undo') need(after === act.text, 'an Undo brings back what was deleted'); return; }
    // An old file is back where a new one couldn't be shown.
    if (act.wrote === before && after === act.over) return;
    need(page.files.now(id)?.text === before, 'done to something the page had not seen');
    const { problem, locked } = readKept(before, { id });
    if (act.did === 'remove') need(after === null, 'deleted');
    else if (act.did === 'change') need(!locked && (problem === 'damaged' || (!problem && after !== null && markOf(after) === markOf(before))), 'a change is made on what was there');
    else need(act.did === 'replace' && act.over === before && !locked && (!problem || problem === 'damaged') && after === act.text, 'replaced only with a yes to exactly that');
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
      if (!answer.ask) { assert.ok(answer.id === id || answer.refused, says()); return; }
      const over = textAt.get(`${id} ${answer.on}`);           // (what they were asked about, whatever has come since)
      assert.ok(over, says());
      await pause();
      const how = pick(['replace', 'both', 'replace', 'neither']);
      if (how === 'neither') return;
      page.acts.set(id, { did: how, over, text });
      const done = await page.made.takeIn(text, { how, on: answer.on });
      if (answer.ask === 'both' && how === 'replace') assert.ok(done.refused, says());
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
