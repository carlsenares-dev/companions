import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { setImmediate as nextTurn } from 'node:timers/promises';
import test from 'node:test';
import { newRuntime, tabs } from './lib/two-pages.mjs';
import { keptApp } from './lib/kept-app.mjs';
import { file, menuOn } from './lib/menu-on.mjs';
import { writeDraft, writeMade } from '../engine/made-file.js';
import { createMade } from '../maker/companions.js';
import { createDrafts } from '../maker/drafts.js';
import { fileNameFor } from '../maker/file-name.js';
import { build } from '../maker/plans/free.js';
import { emptySource, paint } from '../maker/source.js';
import { bindMade } from '../runtime/made.js';

const idFor = n => `my-${String(n).padStart(12, '0')}`;
const drawnName = text => JSON.parse(text).design.name;
const named = (n, name = `Tile ${n}`) => {
  const outline = [[3, 2], [4, 2], [2, 3], [3, 3], [4, 3], [5, 3], [2, 4], [3, 4], [4, 4], [5, 4], [3, 5], [4, 5]];
  const color = `#${(0x3c7480 + n * 283).toString(16).padStart(6, '0')}`;
  const source = paint(paint(emptySource('floats', 8, 8), 'front', outline, color), 'front', [[3, 3], [4, 3]], '#19263a');
  const { design, problem } = build(source, { name });
  assert.ok(design, JSON.stringify(problem));
  return { design: { ...design, name, group: 'Yours' }, source, name };
};
const drawing = (id, n, name) => {
  const { design, source } = named(n, name);
  return writeMade({ design: { ...design, id }, source });
};
const underId = (text, old, id) => text.replace(`"id":"${old}"`, `"id":"${id}"`);

function refusal(answer, code) {
  assert.equal(answer?.refused?.code, code, JSON.stringify(answer));
  assert.ok(answer.refused.text?.trim());
}

function accepted(answer, id) {
  assert.equal(answer.refused, undefined, JSON.stringify(answer));
  assert.equal(answer.ask, undefined, JSON.stringify(answer));
  assert.equal(answer.id, id, JSON.stringify(answer));
}

function deferred() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
}

// Lets the menu take this file for something that is here, and presses Replace.
async function replaceWith(menu, text, name) {
  await menu.take(file('incoming.json', text));
  await menu.press(menu.rows().at(-1), `Replace ${name}`);
  return menu.rows().at(-1);
}

async function beforeTurn(promise, message) {
  const waiting = Symbol('waiting');
  const result = await Promise.race([promise, nextTurn(waiting)]);
  assert.notEqual(result, waiting, message);
  return result;
}

const endings = { companion: '.companion.json', 'companion-skin': '.skin.json', 'companion-animation': '.animation.json' };
const devices = ['CON', 'PRN', 'AUX', 'NUL', ...['COM', 'LPT'].flatMap(port => [...'123456789¹²³'].map(n => port + n))];

test('file names have safe stems and preserve the kind ending through every cut', () => {
  const unsafe = /[\p{Cc}\p{Bidi_Control}<>:"/\\|?*]/u;
  const nasty = [
    '', ' . . ', '\u0000\u001f\u007f\u0085\u009f', '<>:"/\\|?*', ' \t .sprig  stone. . ',
    'é e\u0301 🪸', '東'.repeat(90), '🪸'.repeat(90), '東'.repeat(66) + '🪸 edge',
    'A'.repeat(79) + '.end', 'A'.repeat(79) + ' end', '🪸'.repeat(49) + '..東 edge',
    ...[...('\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069')].map(mark => `left${mark}right`),
    ...devices.flatMap(name => [name, `${name.toLowerCase()} .notes`, `..${name}.`]),
  ];
  for (const [kind, suffix] of Object.entries(endings)) {
    for (const name of nasty) {
      const actual = fileNameFor(kind, name);
      const note = `${kind} with ${JSON.stringify(name)} gave ${JSON.stringify(actual)}`;
      assert.ok(actual.endsWith(suffix), note);
      const stem = actual.slice(0, -suffix.length);
      assert.ok(stem && !unsafe.test(stem) && !/^[. ]|[. ]$| {2}/u.test(stem), note);
      assert.ok(!devices.includes(stem.split('.')[0].trimEnd().toUpperCase()), note);
      assert.ok([...stem].length <= 80 && Buffer.byteLength(stem) <= 200, note);
      assert.equal(Buffer.from(stem).toString(), stem, note);
    }
    for (const name of devices) {
      const spaced = `${name.toLowerCase()} .notes`;
      assert.equal(fileNameFor(kind, spaced), `_${spaced}${suffix}`);
    }
    const kindWord = suffix.split('.')[1];
    assert.equal(fileNameFor(kind, ' .<>|. '), kindWord + suffix);
    assert.equal(fileNameFor(kind, 'a'.repeat(79) + '.trim'), 'a'.repeat(79) + suffix);
    assert.equal(fileNameFor(kind, '東'.repeat(66) + '🪸trim'), '東'.repeat(66) + suffix);
  }
  for (const prefix of ['a'.repeat(80), '🪸'.repeat(50), 'CON.' + 'a'.repeat(75)]) {
    const names = Object.entries(endings).map(([kind, suffix]) => {
      const left = fileNameFor(kind, `${prefix} left`);
      const right = fileNameFor(kind, `${prefix} right`);
      assert.equal(left, right);
      assert.ok(left.endsWith(suffix));
      return left;
    });
    assert.equal(new Set(names.map(name => name.normalize('NFD').toLowerCase())).size, names.length);
  }
});

test('a host can omit both optional file services', async t => {
  const world = tabs(), tab = await world.open();
  const runtime = newRuntime(), { deleted: _deleted, drafts: draftHost, ...store } = tab.host;
  const { deleted: _draftDeleted, ...draftStore } = draftHost;
  const host = { ...store, drafts: draftStore, setOnScreen: (id, on) => runtime.setOnScreen(id, on) };
  const made = createMade({ runtime, host }), drafts = createDrafts({ host, made });
  t.after(() => { drafts.stop(); bindMade(runtime, host).stop(); });
  await drafts.ready;
  const id = idFor(10), text = drawing(id, 10, 'Mica shard');
  accepted(await made.takeIn(text), id);
  assert.deepEqual(await made.saveFile(id), { id, text, file: 'Mica shard.companion.json' });
  const removed = await drafts.remove(id);
  accepted(removed, id);
  assert.equal(await drafts.deleted(), null);
  accepted(await drafts.restore(id), id);
  assert.equal(world.text(id), text);
});

test('a slow native save leaves other files free and reports only the host outcome', async t => {
  const world = keptApp(), { made } = await world.open();
  const id = idFor(11), other = idFor(12), original = drawing(id, 11);
  accepted(await made.takeIn(original), id);
  const native = deferred(), entered = deferred();
  t.after(() => native.release('closed'));
  const written = [];
  world.answers.save_as_file = async ({ id: target }) => {
    entered.release(target);
    const outcome = await native.promise;
    if (outcome === 'saved') written.push(world.made.files.get(target));
    return outcome;
  };
  const pending = made.saveFile(id);
  assert.equal(await beforeTurn(entered.promise, 'the save should reach the host'), id);
  accepted(await beforeTurn(made.takeIn(drawing(other, 12)), 'a save dialog must not block importing another file'), other);
  assert.equal(await Promise.race([pending, nextTurn('waiting')]), 'waiting');
  native.release('closed');
  assert.deepEqual(await pending, { id, saved: false });
  assert.deepEqual(written, []);

  world.answers.save_as_file = ({ id: target }) => { written.push(world.made.files.get(target)); return 'saved'; };
  assert.deepEqual(await made.saveFile(id), { id, saved: true });
  assert.deepEqual(written, [original]);
  world.refuses = command => command === 'save_as_file' ? 'write-failed' : null;
  const rejected = await made.saveFile(id);
  assert.deepEqual(written, [original]);
  assert.equal(world.made.files.get(id), original);
  refusal(rejected, 'not-saved');
});

test('file rows stay in input order while the host is slow, and each file gets its answer', async t => {
  const entered = deferred(), resume = deferred();
  const slow = idFor(13), next = idFor(14), bad = idFor(15);
  const world = tabs({
    wait(page, method, phase) {
      if (method === 'save' && phase === 'asked' && page.asked.at(-1)[1] === slow) {
        entered.release();
        return resume.promise;
      }
    },
  });
  t.after(() => resume.release());
  const page = await world.open(), menu = menuOn(t, page);
  const names = ['missing.png', 'drawing.png', 'short.json'];
  const finished = menu.take(file(names[0], drawing(slow, 13)), file(names[1], drawing(next, 14)), file(names[2], drawing(bad, 15).slice(0, -1)));
  await beforeTurn(entered.promise, 'the first import should reach the host');
  assert.equal(world.text(slow), null);
  resume.release();
  await finished;
  assert.deepEqual([slow, next, bad].map(id => !!world.text(id)), [true, true, false]);
  assert.deepEqual(menu.rows().map(row => row.file), names);
  assert.equal(menu.shown.at(-1), 'make', 'what is wrong with the third file has to be seen first');
});

test('a file that asks something holds up none of the others', async t => {
  const world = keptApp(), page = await world.open(), menu = menuOn(t, page);
  const asks = idFor(33), next = idFor(34), original = drawing(asks, 33);
  accepted(await page.made.takeIn(original), asks);
  await beforeTurn(menu.take(file('other.json', drawing(asks, 35)), file('next.json', drawing(next, 34))), 'nobody has answered yet, and the files are through');
  assert.equal(world.made.files.get(asks), original);
  assert.ok(world.made.files.has(next));
  const [first, second] = menu.rows();
  assert.deepEqual([first.file, second.file], ['other.json', 'next.json']);
  assert.ok(first.buttons.includes('Keep both'), first.text);
  assert.ok(!second.buttons.includes('Keep both'), second.text);
});

test('a late reply for a file kept beside another one cannot revive it once another page has deleted it', async t => {
  const entered = deferred(), resume = deferred();
  const id = idFor(16);
  const world = tabs({ wait(page, method, phase) {
    if (page.n === 0 && method === 'save' && phase === 'done') {
      entered.release();
      return resume.promise;
    }
  } });
  t.after(() => resume.release());
  const first = await world.open(), other = await world.open();
  const old = drawing(id, 16), incoming = drawing(id, 17);
  accepted(await other.made.takeIn(old), id);
  await world.heard();
  assert.equal((await first.made.takeIn(incoming)).ask, 'replace');
  const pending = first.made.takeIn(incoming, { how: 'both' });
  let answer, beside;
  try {
    await beforeTurn(entered.promise, 'the host should have saved the file');
    beside = world.ids().find(one => one !== id);
    assert.equal(world.text(beside), underId(incoming, id, beside));
    await world.heard();
    accepted(await other.made.remove(beside), beside);
    await world.heard();
  } finally {
    resume.release();
    answer = await pending;
  }
  assert.notEqual(answer.onScreen, true, JSON.stringify(answer));
  assert.equal(world.text(beside), null);
  assert.equal(first.isOn(beside), false);
  assert.equal(world.text(id), old);
  const list = await other.made.deleted();
  const row = list.rows.find(one => one.id === beside);
  assert.equal(row?.name, drawnName(incoming));
  accepted(await other.made.restoreDeleted(row), beside);
  assert.equal(world.text(beside), underId(incoming, id, beside));
});

test('Replace deletes nothing when the file cannot be kept, and says so when the old one cannot be deleted', async t => {
  const world = keptApp(), page = await world.open(), menu = menuOn(t, page), id = idFor(18);
  const old = drawing(id, 18), incoming = drawing(id, 19);
  accepted(await page.made.takeIn(old), id);
  world.refuses = command => command === 'made_save' ? 'write-failed' : null;
  const failed = await replaceWith(menu, incoming, 'Tile 18');
  assert.deepEqual(world.made.files, new Map([[id, old]]));
  assert.equal(world.made.deleted.size, 0);
  assert.ok(!failed.text.includes('was replaced'), failed.text);
  world.refuses = command => command === 'made_delete' ? 'write-failed' : null;
  const both = await replaceWith(menu, incoming, 'Tile 18');
  const beside = [...world.made.files.keys()].find(one => one !== id);
  assert.deepEqual(world.made.files, new Map([[id, old], [beside, underId(incoming, id, beside)]]));
  assert.ok(!both.text.includes('was replaced') && both.text.includes('Tile 18 is still here'), both.text);
});

test('the Undo of the delete brings the old one back beside the new one, also after another page edits that', async t => {
  const world = keptApp(), first = await world.open(), other = await world.open(), menu = menuOn(t, first), id = idFor(32);
  const old = drawing(id, 32), incoming = drawing(id, 33);
  accepted(await first.made.takeIn(old), id);
  await replaceWith(menu, incoming, 'Tile 32');
  const [beside] = world.made.files.keys();
  assert.notEqual(beside, id);
  assert.equal(world.made.deleted.get(id).text, old);
  accepted(await other.made.change(beside, { name: 'Fresh glaze' }), beside);
  const current = world.made.files.get(beside);
  assert.equal(drawnName(current), 'Fresh glaze');
  const [gone] = menu.menu.deletedRows();
  assert.equal(gone.id, id);
  gone.button.click();
  await menu.menu.finish();
  assert.deepEqual(world.made.files, new Map([[beside, current], [id, old]]));
});

for (const undo of [false, true]) {
  test(`${undo ? 'Use it after the replaced one came back edits that' : 'Replace takes the unfinished drawing along, to Recently deleted'}`, async t => {
    const world = keptApp(), page = await world.open(), { made, drafts, isOn } = page, menu = menuOn(t, page);
    const id = idFor(20), old = drawing(id, 20), incoming = drawing(id, 21), work = named(22, 'Painted shell');
    accepted(await made.takeIn(old), id);
    await made.setOnScreen(id, false);
    assert.equal(isOn(id), false);
    await drafts.open(id);
    const pending = drafts.keep(id, work.source, work.name);
    assert.deepEqual(await drafts.flush(), []);
    assert.equal((await pending).became, 'kept');
    const keptDraft = world.drafts.files.get(id);
    assert.ok(keptDraft);
    await replaceWith(menu, incoming, 'Tile 20');
    const [beside] = world.made.files.keys();
    assert.deepEqual(world.made.files, new Map([[beside, underId(incoming, id, beside)]]));
    assert.equal(world.drafts.files.size, 0);
    assert.equal(isOn(beside), false, 'the old one was off the screen');
    const [row] = (await drafts.deleted()).rows;
    assert.equal(row.id, id);
    assert.equal(row.draft.text.replace(',"wentAlong":true', ''), keptDraft);
    if (!undo) return;
    accepted(await drafts.restoreDeleted(row), id);
    assert.equal(world.made.files.get(id), old);
    assert.equal(isOn(id), false, 'it comes back to its place, off the screen');
    assert.equal(world.drafts.files.get(id), keptDraft);
    const opened = await drafts.open(id);
    assert.deepEqual(opened.source, work.source);
    const used = await drafts.use(id, work);
    assert.equal(used.refused, undefined, JSON.stringify(used));
    assert.equal(used.id, id);
    assert.equal(world.made.files.get(id), writeMade({ design: { ...work.design, id }, source: work.source, built: true }));
  });
}

test('a drawing consumed by Use it is absent from Recently deleted', async () => {
  const world = keptApp(), { drafts } = await world.open();
  const id = idFor(23), work = named(23, 'Painted tile');
  const pending = drafts.keep(id, work.source, work.name);
  assert.deepEqual(await drafts.flush(), []);
  assert.equal((await pending).became, 'kept');
  accepted(await drafts.use(id, work), id);
  assert.deepEqual([world.drafts.files.has(id), world.drafts.deleted.has(id)], [false, false], 'its companion has all of it');
  // One that a host remembers all the same.
  world.drafts.deleted.set(id, { text: writeDraft({ source: work.source, name: work.name }), at: world.now, wasOn: false });
  world.restart();
  const reopened = await world.open();
  assert.ok(world.made.files.has(id));
  assert.deepEqual((await reopened.drafts.deleted()).rows, []);
});

test('the deleted list brings back paired and standalone drawings after a restart', async () => {
  const world = keptApp(), { made, drafts } = await world.open();
  const pair = idFor(24), alone = idFor(25), original = drawing(pair, 24);
  accepted(await made.takeIn(original), pair);
  await drafts.open(pair);
  const work = [[pair, named(25, 'Blue glaze')], [alone, named(26, 'Clay sketch')]];
  for (const [id, { source, name }] of work) {
    const pending = drafts.keep(id, source, name);
    assert.deepEqual(await drafts.flush(), []);
    assert.equal((await pending).became, 'kept');
  }
  const draftTexts = new Map(world.drafts.files);
  const earlier = world.now;
  accepted(await drafts.remove(pair), pair);
  world.now += 1_000;
  accepted(await drafts.discard(alone), alone);
  world.restart();
  const fresh = await world.open();
  const listed = await fresh.drafts.deleted();
  assert.equal(listed.days, fresh.host.keepsDeleted);
  assert.equal(listed.more, false);
  assert.deepEqual(listed.rows.map(row => [row.id, row.at]), [[alone, world.now], [pair, earlier]]);
  const [single, joined] = listed.rows;
  assert.equal(single.rev, null);
  assert.equal(single.draft.text, draftTexts.get(alone));
  assert.equal(joined.name, drawnName(original));
  assert.equal(joined.design.id, pair);
  assert.equal(joined.draft.text.replace(',"wentAlong":true', ''), draftTexts.get(pair));
  accepted(await fresh.drafts.restoreDeleted(joined), pair);
  accepted(await fresh.drafts.restoreDeleted(single), alone);
  assert.deepEqual(world.made.files, new Map([[pair, original]]));
  assert.deepEqual(world.drafts.files, draftTexts);
  assert.equal(fresh.isOn(pair), false);                       // (who was on screen is known only as long as the app runs)
  assert.deepEqual((await fresh.drafts.deleted()).rows, []);
});

test('an older Recently deleted row cannot restore a newer deletion', async () => {
  const world = keptApp(), first = await world.open(), other = await world.open();
  const id = idFor(27), original = drawing(id, 27);
  accepted(await first.made.takeIn(original), id);
  accepted(await first.drafts.remove(id), id);
  const [stale] = (await first.drafts.deleted()).rows;
  accepted(await other.drafts.restoreDeleted((await other.drafts.deleted()).rows[0]), id);
  accepted(await other.made.change(id, { name: 'Tile 28' }), id);
  const latest = world.made.files.get(id);
  assert.notEqual(latest, original);
  accepted(await other.drafts.remove(id), id);
  const rejected = await first.drafts.restoreDeleted(stale);
  assert.equal(world.made.files.has(id), false);
  const [fresh] = (await first.drafts.deleted()).rows;
  assert.ok(fresh.rev > stale.rev);
  assert.equal(fresh.name, drawnName(latest));
  accepted(await first.drafts.restoreDeleted(fresh), id);
  assert.equal(world.made.files.get(id), latest);
  refusal(rejected, 'gone');                    // (that deletion isn't the last one any more)
});

test('unreadable imports leave the store intact and the size ceiling counts bytes', async () => {
  const world = tabs(), { made } = await world.open();
  const id = idFor(1), kept = drawing(id, 1);
  const fresh = drawing(idFor(2), 2);
  const limit = 256 * 1024;
  const pad = '　'.repeat(Math.floor((limit - Buffer.byteLength(fresh)) / 3));
  const unicode = fresh.replace('"Tile 2"', JSON.stringify(pad + 'Tile 2'));
  const edge = unicode + ' '.repeat(limit - Buffer.byteLength(unicode));
  assert.equal(Buffer.byteLength(edge), limit);
  assert.ok(edge.length < limit);
  accepted(await made.takeIn(kept), id);
  for (const [text, code] of [
    ['', 'damaged'], [fresh.slice(0, -1), 'damaged'], [edge + ' ', 'too-big'],
    [fresh.replace('"companion"', '"companion-animation"'), 'refused'],
    [fresh.replace('"companion"', '"companion-pattern"'), 'newer'],
    [fresh.replace('"version":1', '"version":9'), 'newer'],
  ]) {
    refusal(await made.takeIn(text), code);
    assert.deepEqual(world.ids(), [id]);
    assert.equal(world.text(id), kept);
  }
  accepted(await made.takeIn(edge), idFor(2));
  assert.equal(world.text(idFor(2)), edge);
});

test('a different kind occupying an id survives Keep both, the only way in there is', async () => {
  const world = keptApp(), first = await world.open(), other = await world.open();
  const id = idFor(3), owner = 'clay-tile';
  const skin = color => JSON.stringify({
    format: 'companion-skin', version: 1, for: owner,
    skin: { id, name: 'Tin glaze', palette: { T: '#9b6e4a' }, colors: { T: color }, inks: {}, drawings: { front: { on: ['.TT.', 'TTTT'], plain: true } } },
  });
  const original = skin('#41858b'), newer = skin('#538a72'), incoming = drawing(id, 3);
  const stored = await other.made.takeIn(original);
  accepted(stored, id);
  assert.equal(stored.kind, 'companion-skin');
  const question = await first.made.takeIn(incoming);
  assert.equal(question.ask, 'both');
  assert.deepEqual(question.was, { kind: 'companion-skin', name: 'Tin glaze' });
  await other.host.save(id, newer, bindMade(other.runtime, other.host).rev(id));
  assert.equal(world.made.files.get(id), newer);
  const both = await first.made.takeIn(incoming, { how: 'both' });
  assert.match(both.id ?? '', /^my-[a-z0-9]{12}$/);
  assert.notEqual(both.id, id);
  accepted(both, both.id);
  assert.deepEqual(world.made.files, new Map([[id, newer], [both.id, underId(incoming, id, both.id)]]));
});

test('foreign kinds stay off screen, say what they are in Recently deleted, and hide no companions', async () => {
  const world = keptApp(), { made, drafts, runtime, host } = await world.open();
  const id = idFor(29), animationId = idFor(30), unusable = idFor(31);
  const text = drawing(id, 29);
  const animation = JSON.stringify({
    format: 'companion-animation', version: 1, for: 'clay-tile', colors: { a: '#eb9859' }, follows: { a: 'T' },
    on: { view: 'front', palette: { T: '#9b6e4a' }, art: ['.TT.', 'TTTT'] },
    play: { id: animationId, name: 'Glow', as: 'idle', view: 'front', times: 2, pictures: [{ art: ['.aa.', 'aaaa'], ms: 120 }] },
  });
  const answer = await made.takeIn(animation);
  accepted(answer, animationId);
  assert.equal(answer.kind, 'companion-animation');
  assert.notEqual(answer.onScreen, true);
  assert.equal(runtime.inspect.all[animationId], undefined);
  assert.equal(world.made.files.get(animationId), animation);
  accepted(await made.takeIn(text), id);
  accepted(await drafts.remove(id), id);
  world.now += 1_000;
  const animationRev = bindMade(runtime, host).rev(animationId);
  assert.ok(animationRev > 0);
  assert.equal((await host.remove(animationId, animationRev)).text, null);
  const bad = JSON.stringify({ format: 'companion', version: 1, design: { id: unusable, name: 'Worn tile', body: [] } });
  const badEntry = await host.save(unusable, bad, 0);
  await host.remove(unusable, badEntry.rev);
  assert.ok((await host.deleted()).all.some(row => row.id === animationId));
  assert.ok((await host.deleted()).all.some(row => row.id === unusable));
  const { rows } = await drafts.deleted();
  assert.equal(rows.find(row => row.id === animationId)?.kind, 'companion-animation');
  assert.ok(rows.every(row => row.id === animationId || !row.kind));
  assert.equal(rows.find(row => row.id === id)?.design?.id, id);
  const row = rows.find(row => row.id === unusable);
  assert.equal(row?.name, 'Worn tile');
  assert.equal(row.design, null);
});

test('download uses the host bytes, including unknown fields and excluding the unfinished drawing', async () => {
  const world = tabs(), page = await world.open();
  const { made, host } = page;
  const id = idFor(5), ordinary = idFor(6), newer = idFor(7), damaged = idFor(8);
  const text = '\n\t' + JSON.stringify({ ...JSON.parse(drawing(id, 5, 'Copper tile')), extra: { gloss: '青🪸' } }, null, 2)
    .replace('"version": 1', '"version": 1e0').replaceAll('\n', '\r\n') + '\r\n';
  const complete = drawing(ordinary, 6, 'Blue shell');
  await host.save(ordinary, complete, 0);
  const { source, name } = named(7, 'Unfinished shell');
  const drafts = createDrafts({ host, made });
  try {
    await drafts.ready;
    await drafts.open(ordinary);
    const kept = drafts.keep(ordinary, source, name);
    assert.deepEqual(await drafts.flush(), []);
    assert.equal((await kept).became, 'kept');
    accepted(await made.takeIn(text), id);
    assert.equal(made.get(id).locked, true);
    for (const [target, bytes, file] of [[id, text, 'Copper tile.companion.json'], [ordinary, complete, 'Blue shell.companion.json']]) {
      assert.equal(made.canSave(target), true);
      assert.deepEqual(await made.saveFile(target), { id: target, text: bytes, file });
    }
    world.write(newer, drawing(newer, 7).replace('"version":1', '"version":2'));
    world.write(damaged, '{"format":');
    await world.heard();
    for (const target of [newer, damaged, idFor(9)]) {
      assert.equal(made.canSave(target), false);
      assert.ok((await made.saveFile(target)).refused);
    }
    assert.equal(world.text(id), text);
    assert.equal(world.text(ordinary), complete);
  } finally {
    drafts.stop();
  }
});

test('two pages preserve every modeled file and its advertised path back', async () => {
  const seen = new Set();
  for (const seed of [13, 61, 143, 251]) {
    let noise = seed, number = 30;
    const pick = choices => {
      noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
      return choices[Math.floor(noise / 2 ** 32 * choices.length)];
    };
    const world = keptApp(), pages = [await world.open(), await world.open()];
    const live = new Map(), deleted = new Map(), had = new Map();
    const trace = [];

    // Whatever somebody had is kept, or in the list of the deleted ones by a deletion of that very one.
    async function check() {
      for (const [id, text] of live) had.set(id, text);
      for (const [id, text] of had) assert.equal(world.made.files.get(id) ?? world.made.deleted.get(id)?.text, text, `${id} is lost`);
      assert.deepEqual(world.made.files, live);
      const expected = [...deleted].reverse().map(([id, { text, at }]) => [id, drawnName(text), at]);
      for (const page of pages) {
        const { rows, more } = await page.drafts.deleted();
        assert.equal(more, false);
        assert.deepEqual(rows.map(({ id, name, at }) => [id, name, at]), expected);
        for (const row of rows) {
          const { design, source } = JSON.parse(deleted.get(row.id).text);
          assert.equal(row.design.id, design.id);
          assert.deepEqual(row.source, source);
        }
      }
    }

    async function restore(page, id) {
      const row = (await page.drafts.deleted()).rows.find(item => item.id === id);
      assert.ok(row, 'a deleted file must be offered by id');
      const { text } = deleted.get(id);
      accepted(await page.drafts.restoreDeleted(row), id);
      deleted.delete(id);
      live.set(id, text);
    }

    function besides(answer, id, text) {
      accepted(answer, answer.id);
      assert.match(answer.id ?? '', /^my-[a-z0-9]{12}$/);
      assert.ok(!live.has(answer.id) && !deleted.has(answer.id));
      live.set(answer.id, underId(text, id, answer.id));
    }

    async function remove(page, id) {
      accepted(await page.drafts.remove(id), id);
      deleted.delete(id);
      deleted.set(id, { text: live.get(id), at: world.now });
      live.delete(id);
    }

    try {
      for (let step = 0; step < 32; step++) {
        world.now += 1_000;
        const page = pick(pages), other = pages.find(one => one !== page);
        const options = ['import', ...(live.size ? ['save', 'both', 'delete', 'replace', 'stale'] : []), ...(deleted.size ? ['restore', 'import again'] : [])];
        const action = pick(options);
        const id = action === 'import' ? idFor(number++) : pick([...(['restore', 'import again'].includes(action) ? deleted : live).keys()]);
        trace.push(`${pages.indexOf(page)} ${action} ${id}`);
        seen.add(action);
        switch (action) {
          case 'import': {
            const text = drawing(id, number++);
            const answer = await page.made.takeIn(text);
            accepted(answer, id);
            assert.equal(answer.kind, 'companion');
            if (answer.onScreen) assert.equal(page.isOn(id), true);
            live.set(id, text);
            break;
          }
          case 'save': {
            const bytes = live.get(id);
            world.answers.save_as_file = args => {
              assert.equal(args.id, id);
              assert.equal(world.made.files.get(id), bytes);
              return 'saved';
            };
            assert.deepEqual(await page.made.saveFile(id), { id, saved: true });
            break;
          }
          case 'both': {
            const text = drawing(id, number++);
            const question = await page.made.takeIn(text);
            assert.equal(question.ask, 'replace');
            assert.equal(question.was.name, drawnName(live.get(id)));
            besides(await page.made.takeIn(text, { how: 'both' }), id, text);
            break;
          }
          case 'import again': {
            // The very file that was deleted, or another one with its id: no question, and that one can still come back.
            const text = pick([deleted.get(id).text, drawing(id, number++)]);
            besides(await page.made.takeIn(text), id, text);
            break;
          }
          case 'delete':
            await remove(page, id);
            break;
          case 'restore':
            await restore(page, id);
            break;
          case 'replace':
          case 'stale': {
            const text = drawing(id, number++), old = live.get(id);
            const question = await page.made.takeIn(text);
            assert.equal(question.ask, 'replace');
            assert.equal(question.was.name, drawnName(old));
            assert.equal(world.made.files.get(id), old);
            if (action === 'stale') {
              await remove(other, id);
              await check();
            }
            // As the menu does it: first the new one, then the old one goes.
            besides(await page.made.takeIn(text, { how: 'both', like: id }), id, text);
            await check();
            if (action === 'stale') refusal(await page.drafts.remove(id), 'gone'); else await remove(page, id);
            break;
          }
        }
        await check();
      }
      for (const id of deleted.keys()) {
        await restore(pick(pages), id);
        await check();
      }
    } catch (error) {
      throw new Error(`Seed ${seed}\n${trace.join('\n')}`, { cause: error });
    } finally {
      world.restart();
    }
  }
  assert.deepEqual([...seen].sort(), ['both', 'delete', 'import', 'import again', 'replace', 'restore', 'save', 'stale']);
});
