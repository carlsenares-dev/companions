import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFileSync } from 'node:fs';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { crc32, deflateSync } from 'node:zlib';
import { test } from 'node:test';
import { readKept } from '../engine/made-file.js';
import { app, tabs } from './lib/two-pages.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const fixture = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const drawnText = fixture('./maker/saved-free-1.json');
const playerText = fixture('./skin/saved-1.json');
const playerBytes = Buffer.from(JSON.parse(playerText).source.skin, 'base64');
const id = 'my-000000000001';
const otherId = 'my-000000000002';
const absent = 'ghost';
const idFor = n => 'my-' + String(n).padStart(12, '0');
const companion = 'companion';
const skin = 'companion-skin';
const animation = 'companion-animation';
const partOf = { [companion]: 'design', [skin]: 'skin', [animation]: 'play' };
const fileLimit = 262_144;
const newer = '{"format":"companion","version":2}';
const unknown = '{"format":"later","version":1}';
const damaged = '{';
const refusedSkin = '{"format":"companion-skin","version":1}';

function file(kind, fileId = id, name = 'Original', owner = absent) {
  switch (kind) {
    case companion: {
      const object = JSON.parse(drawnText);
      Object.assign(object.design, { id: fileId, name });
      return object;
    }
    case skin:
      return {
        format: kind, version: 1, for: owner,
        skin: {
          id: fileId, name, palette: { W: '#f4f1ff' }, colors: { W: '#e8854a' }, inks: { a: '#ff5fa2' },
          drawings: { front: { on: ['.WWW.', 'WWWWW'], ink: ['.aaa.', '.....'] } },
        },
      };
    case animation:
      return {
        format: kind, version: 1, for: owner,
        colors: { a: '#3f8f6b' }, follows: { a: 'G' },
        on: { view: 'front', palette: { G: '#3f8f6b' }, art: ['.GGG.', 'GGGGG'] },
        play: { id: fileId, name, as: 'idle', view: 'front', times: 3, pictures: [{ art: ['.aaa.', 'aaaaa'], ms: 130 }] },
      };
  }
  throw new Error(`unknown fixture kind ${kind}`);
}

const encoded = (...args) => JSON.stringify(file(...args));

function refused(answer, code) {
  assert.equal(answer?.refused?.code, code, JSON.stringify(answer));
  assert.equal(typeof answer.refused.text, 'string');
  assert.ok(answer.refused.text.trim());
}

async function settle(world, fileIds = [id]) {
  await world.heard();
  await Promise.all(world.pages.flatMap(page => fileIds.map(fileId => page.files.settled(fileId))));
}

function store(world) {
  return new Map(world.ids().sort().map(fileId => [fileId, world.text(fileId)]));
}

function took(answer, kind, fileId = id) {
  assert.equal(answer.id, fileId, JSON.stringify(answer));
  assert.equal(answer.kind, kind);
  assert.equal(answer.refused, undefined);
  assert.equal(answer.ask, undefined);
  assert.equal(answer.same, undefined);
}

function asked(answer, ask, kind, name, was, fileId = id) {
  assert.equal(answer.ask, ask, JSON.stringify(answer));
  assert.equal(answer.id, fileId);
  assert.equal(answer.kind, kind);
  assert.equal(answer.name, name);
  assert.deepEqual(answer.was, was);
}

function pad(text, size) {
  return text + ' '.repeat(size - Buffer.byteLength(text));
}

function withUnknown(kind, fileId = id, name = 'Original') {
  const object = file(kind, fileId, name);
  object[partOf[kind]].future = { detail: 'keep every byte', level: [1, null] };
  return '\n ' + JSON.stringify(object, null, 2) + '\r\n';
}

test('reader shares the desktop envelope cases, including decoded duplicate names and numeric versions', () => {
  for (const { text, is } of JSON.parse(fixture('./made-texts.json'))) {
    assert.equal(readKept(text).problem, is === 'good' ? 'refused' : is, JSON.stringify(text));
  }
  const usable = encoded(skin);
  for (const version of ['1', '1.0', '1e0']) {
    assert.equal(readKept(usable.replace('"version":1', `"version":${version}`)).kind, skin);
  }
  const nested = usable.replace('"name":"Original"', '"name":"First","na\\u006de":"Last"');
  assert.equal(readKept(nested).skin.name, 'Last');
  const half = usable.replace('{', '{"\\ud800":1,"\\uD800":2,');
  assert.equal(readKept(half).problem, 'damaged');
});

test('reader applies the UTF-8 size ceiling before parsing, including at the last byte', () => {
  const text = pad(encoded(skin, id, 'é🟢'), fileLimit);
  assert.equal(Buffer.byteLength(text), fileLimit);
  assert.ok(text.length + 1 < fileLimit);
  assert.equal(readKept(text).kind, skin);
  assert.equal(readKept(text + ' ').problem, 'too-big');
  assert.equal(readKept(pad('[', fileLimit)).problem, 'damaged');
  assert.equal(readKept(pad('[', fileLimit + 1)).problem, 'too-big');
  assert.equal(readKept(pad(newer, fileLimit)).problem, 'newer');
  assert.equal(readKept(pad(newer, fileLimit + 1)).problem, 'too-big');
});

test('reader checks the id in each kind and rejects missing or unusable parts', () => {
  for (const kind of [companion, skin, animation]) {
    const object = file(kind);
    const text = JSON.stringify(object);
    assert.equal(readKept(text, { id, source: true }).kind, kind);
    assert.equal(readKept(text, { id: otherId }).problem, 'refused', kind);
    assert.equal(readKept(text).kind, kind);
    for (const value of [undefined, [], null]) {
      assert.equal(readKept(JSON.stringify({ ...object, [partOf[kind]]: value })).problem, 'refused', kind);
    }
    object[partOf[kind]].id = 'my-00000000000';
    assert.equal(readKept(JSON.stringify(object)).problem, 'refused', kind);
  }
  assert.equal(readKept(unknown).problem, 'newer');
});

test('reader leaves unknown top-level and nested information locked for each kind', () => {
  for (const kind of [companion, skin, animation]) {
    const clean = readKept(encoded(kind), { source: true });
    assert.equal(clean.kind, kind);
    assert.ok(!clean.locked, kind);
    const top = JSON.stringify({ ...file(kind), future: { tag: true } });
    for (const text of [top, withUnknown(kind)]) {
      const read = readKept(text, { source: true });
      assert.equal(read.kind, kind);
      assert.equal(read.locked, true, kind);
      assert.equal(Object.hasOwn(read, 'future'), false);
      assert.equal(Object.hasOwn(read[partOf[kind]], 'future'), false);
    }
  }
  const futureSource = file(companion);
  futureSource.source.by += 1;
  const read = readKept(JSON.stringify(futureSource), { source: true });
  assert.equal(read.kind, companion);
  assert.equal(read.locked, true);
});

test('animations must fit their saved drawing by width parity and fly by both dimensions', () => {
  const object = file(animation);
  const first = object.play.pictures[0];
  const check = () => readKept(JSON.stringify(object));
  first.art = ['aaa'];
  assert.equal(check().kind, animation, 'odd width can change by two');
  first.art = ['aaaa'];
  assert.equal(check().problem, 'refused', 'opposite width parity');
  object.play.as = 'fly';
  delete object.play.times;
  object.play.pictures.push(structuredClone(first));
  const setArt = art => { for (const picture of object.play.pictures) picture.art = art; };
  setArt(['.aaa.', 'aaaaa']);
  assert.equal(check().kind, animation, 'same dimensions');
  setArt(['.aaa.']);
  assert.equal(check().problem, 'refused', 'wrong height');
  setArt(['aaa', 'aaa']);
  assert.equal(check().problem, 'refused', 'wrong width even with matching parity');
});

test('hostile envelope and parts return promptly without throwing or polluting prototypes', () => {
  const text = encoded(skin);
  const before = Reflect.ownKeys(Object.prototype);
  const cases = [
    [text.replace('{', `{"future":${'['.repeat(60_000)}0${']'.repeat(60_000)},`), undefined],
    [text.replace('{', `{"future":${'{"x":'.repeat(30_000)}0${'}'.repeat(30_000)},`), undefined],
    [text.replace('"version":1', `"version":${'9'.repeat(100_000)}`), 'newer'],
    [text.replace('"version":1', '"version":-1e9999'), 'damaged'],
    [text.replace('{', '{"__proto__":{"outsidePollution":true},'), undefined],
    [text.replace('"colors":{', '"colors":{"__proto__":{"outsidePollution":true},'), undefined],
    [text.replace('{', '{"\\ud800":"\\udc00",'), undefined],
    [text.replace('"name":"Original"', '"name":"half \\ud800"'), undefined],
    [JSON.stringify({ ...file(skin), skin: [] }), 'refused'],
    [JSON.stringify({ ...file(animation), on: [] }), 'refused'],
    ['é'.repeat(fileLimit / 2), 'damaged'],
    ['x'.repeat(fileLimit + 1), 'too-big'],
  ];
  for (const [input, problem] of cases) {
    const start = performance.now();
    const result = readKept(input, { source: true });
    assert.ok(performance.now() - start < 1_000, `slow read of ${Buffer.byteLength(input)} bytes`);
    if (problem) assert.equal(result.problem, problem);
  }
  assert.deepEqual(Reflect.ownKeys(Object.prototype), before);
  assert.equal(({}).outsidePollution, undefined);
});

test('both saved companion formats can still be read with their source', () => {
  for (const [text, plan] of [[drawnText, 'free'], [playerText, 'player']]) {
    const original = JSON.parse(text);
    const read = readKept(text, { id: original.design.id, source: true });
    assert.equal(read.kind, companion);
    assert.equal(read.design.name, original.design.name);
    assert.equal(read.source.plan, plan);
  }
});

function pauseOnce(match) {
  let entered, resume, used = false;
  const paused = new Promise(resolve => { entered = resolve; });
  const held = new Promise(resolve => { resume = resolve; });
  return {
    paused, resume,
    wait(page, name, when) {
      if (used || !match(page, name, when)) return;
      used = true;
      entered();
      return held;
    },
  };
}

for (const [hostName, makeWorld] of [['browser', tabs], ['desktop', app]]) {
  test(`${hostName}: each kind is taken byte for byte, and only companions go on screen`, async () => {
    const world = makeWorld();
    const first = await world.open();
    const second = await world.open();
    const expected = new Map();
    for (const [index, kind] of [companion, skin, animation].entries()) {
      const fileId = idFor(index + 10);
      const text = withUnknown(kind, fileId);
      const answer = await first.made.takeIn(text);
      took(answer, kind, fileId);
      expected.set(fileId, text);
      assert.equal(answer.onScreen === true, kind === companion);
      assert.equal(first.isOn(fileId), kind === companion);
      assert.equal(first.asked.some(([command, target]) => command === 'setOnScreen' && target === fileId), kind === companion);
      await settle(world, [fileId]);
      for (const page of [first, second]) {
        assert.equal(page.files.file(fileId).text, text);
        assert.equal(page.files.file(fileId).locked, true);
        assert.equal(page.nameOf(fileId), kind === companion ? 'Original' : undefined);
      }
      const commands = second.asked.length;
      assert.deepEqual(await second.made.takeIn(text), { id: fileId, kind, same: true });
      assert.equal(second.asked.length, commands);
      assert.deepEqual(store(world), expected);
    }
    assert.equal(second.files.of(absent).skins[0].skin.id, idFor(11));
    assert.equal(second.files.of(absent).animations[0].play.id, idFor(12));
  });

  test(`${hostName}: invalid imports and host failures leave the store untouched`, async () => {
    const world = makeWorld();
    const page = await world.open();
    for (const [text, code] of [[damaged, 'damaged'], [newer, 'newer'], [unknown, 'newer'],
      [refusedSkin, 'refused'], ['x'.repeat(fileLimit + 1), 'too-big']]) {
      refused(await page.made.takeIn(text), code);
    }
    assert.deepEqual(page.asked, []);
    assert.deepEqual(world.ids(), []);
    world.fill(true);
    refused(await page.made.takeIn(encoded(skin)), 'write-failed');
    assert.deepEqual(world.ids(), []);
  });

  test(`${hostName}: a collision asks before writing, and a file with the id of something that is here never changes that`, async () => {
    const writes = [];
    const world = makeWorld({ wrote: (...args) => writes.push(args) });
    const first = await world.open();
    const second = await world.open();
    const old = encoded(skin);
    const middle = encoded(animation, id, 'Other window');
    const incoming = encoded(companion, id, 'Incoming');
    took(await first.made.takeIn(old), skin);
    await settle(world);
    const before = first.asked.length;
    for (const options of [undefined, {}, { how: 'replace', on: first.files.rev(id) }]) {
      asked(await first.made.takeIn(incoming, options), 'both', companion, 'Incoming', { kind: skin, name: 'Original' });
    }
    assert.equal(first.asked.length, before);
    assert.equal(world.text(id), old);
    assert.equal(writes.length, 1);

    await second.files.save(id, middle, second.files.rev(id));
    asked(await first.made.takeIn(incoming), 'both', companion, 'Incoming', { kind: animation, name: 'Other window' });
    assert.equal(writes.length, 2);
    const beside = await first.made.takeIn(incoming, { how: 'both' });
    took(beside, companion, beside.id);
    assert.notEqual(beside.id, id);
    assert.equal(world.text(id), middle);
    assert.equal(first.isOn(beside.id), true);
    await settle(world, [id, beside.id]);
    assert.equal(second.nameOf(beside.id), 'Incoming');
    assert.equal(second.files.of(absent).animations[0].text, middle);
    assert.equal(writes.length, 3);

    const mine = world.text(beside.id);
    await first.made.setOnScreen(beside.id, false);
    const another = encoded(companion, beside.id, 'Another');
    asked(await first.made.takeIn(another), 'replace', companion, 'Another', { kind: companion, name: 'Incoming' }, beside.id);
    const third = await first.made.takeIn(another, { how: 'both' });
    took(third, companion, third.id);
    assert.equal(first.isOn(third.id), true);
    assert.equal(first.isOn(beside.id), false);
    assert.equal(world.text(beside.id), mine);
  });

  for (const kind of [companion, skin, animation]) {
    test(`${hostName}: Keep both changes only the ${partOf[kind]}.id string`, async () => {
      const world = makeWorld();
      const page = await world.open();
      const old = encoded(skin);
      await page.made.takeIn(old);
      const part = partOf[kind];
      const incomingFile = file(kind, id, id);
      const own = incomingFile[part];
      delete own.id;
      // Preserve repeated and escaped spellings, and strings that look like the id field.
      own.future = { colors: { A: id }, drawings: [id, `"id": "${id}"`], nested: { id } };
      let incoming = JSON.stringify(incomingFile, null, 2).replace(`"${part}": {`, `"${part}": {\r\n    "i\\u0064" : "my-00000000000\\u0031",`);
      incoming = '\t' + incoming.replace('"version": 1', '"version": 1e0') + '\r\n';
      const question = await page.made.takeIn(incoming);
      asked(question, 'both', kind, id, { kind: skin, name: 'Original' });
      assert.deepEqual(store(world), new Map([[id, old]]));
      const answer = await page.made.takeIn(incoming, { how: 'both' });
      assert.match(answer.id ?? '', /^my-[a-z0-9]{12}$/);
      assert.notEqual(answer.id, id);
      took(answer, kind, answer.id);
      const expected = incoming.replace('"my-00000000000\\u0031"', JSON.stringify(answer.id));
      assert.ok(world.text(answer.id) === expected, 'only the id token may change');
      assert.deepEqual(store(world), new Map([[id, old], [answer.id, expected]].sort(([a], [b]) => a.localeCompare(b))));
      assert.equal(JSON.parse(world.text(answer.id))[part].name, id);
    });
  }

  test(`${hostName}: a locked collision only offers Keep both`, async () => {
    const world = makeWorld();
    const page = await world.open();
    const old = withUnknown(skin);
    const incoming = encoded(animation, id, 'Incoming');
    await page.made.takeIn(old);
    asked(await page.made.takeIn(incoming), 'newer', animation, 'Incoming', { kind: skin, name: 'Original' });
    assert.deepEqual(store(world), new Map([[id, old]]));
    const both = await page.made.takeIn(incoming, { how: 'both' });
    took(both, animation, both.id);
    assert.notEqual(both.id, id);
    assert.equal(world.text(id), old);
    assert.equal(world.text(both.id), incoming.replace(`"id":"${id}"`, `"id":"${both.id}"`));
  });

  test(`${hostName}: a newer or oversized unreported file still occupies its id`, async () => {
    for (const old of [newer, unknown, 'x'.repeat(fileLimit + 1)]) {
      const world = makeWorld();
      const page = await world.open();
      world.write(id, old);
      const incoming = encoded(skin, id, 'Incoming');
      const question = await page.made.takeIn(incoming);
      asked(question, 'newer', skin, 'Incoming', null);
      assert.deepEqual(store(world), new Map([[id, old]]));
      const answer = await page.made.takeIn(incoming, { how: 'both' });
      took(answer, skin, answer.id);
      assert.notEqual(answer.id, id);
      assert.equal(world.text(id), old);
      assert.equal(world.text(answer.id), incoming.replace(`"id":"${id}"`, `"id":"${answer.id}"`));
    }
  });

  test(`${hostName}: two calls for the same text on one page write it once`, async () => {
    const writes = [];
    const world = makeWorld({ wrote: (...args) => writes.push(args) });
    const page = await world.open();
    const text = encoded(skin);
    const [first, second] = await Promise.all([page.made.takeIn(text), page.made.takeIn(text)]);
    took(first, skin);
    assert.deepEqual(second, { id, kind: skin, same: true });
    assert.equal(writes.length, 1);
    assert.equal(world.text(id), text);
    const spaced = await page.made.takeIn(text + '\n');
    asked(spaced, 'both', skin, 'Original', { kind: skin, name: 'Original' });
    assert.equal(writes.length, 1);
    assert.equal(world.text(id), text);
  });

  for (const identical of [true, false]) {
    test(`${hostName}: two pages racing for an empty id with ${identical ? 'the same' : 'different'} text`, async t => {
      const gate = pauseOnce((page, name, when) => page.n === 0 && name === 'save' && when === 'asked');
      const world = makeWorld({ wait: gate.wait });
      const first = await world.open();
      const second = await world.open();
      const incoming = encoded(skin, id, identical ? 'Winner' : 'Loser');
      const winner = encoded(skin, id, 'Winner');
      const pending = first.made.takeIn(incoming);
      t.after(gate.resume);
      await reachedGate(gate, pending);
      try {
        took(await second.made.takeIn(winner), skin);
      } finally {
        gate.resume();
      }
      const answer = await pending;
      if (identical) assert.deepEqual(answer, { id, kind: skin, same: true });
      else asked(answer, 'both', skin, 'Loser', { kind: skin, name: 'Winner' });
      assert.deepEqual(store(world), new Map([[id, winner]]));
      await settle(world);
      assert.equal(first.files.file(id).text, winner);
    });
  }

  for (const [kind, limit] of [[companion, 50], [skin, 100], [animation, 50]]) {
    test(`${hostName}: ${limit} ${kind} files including a save in flight fill just that kind`, async t => {
      const gate = pauseOnce((page, name, when) => page.asked.at(-1)?.[1] === idFor(limit) && name === 'save' && when === 'asked');
      const world = makeWorld({ wait: gate.wait });
      const page = await world.open();
      const expected = new Map();
      for (let n = 1; n < limit; n++) {
        const fileId = idFor(n);
        const text = encoded(kind, fileId);
        took(await page.made.takeIn(text), kind, fileId);
        expected.set(fileId, text);
      }
      const last = encoded(kind, idFor(limit));
      const pending = page.made.takeIn(last);
      t.after(gate.resume);
      await reachedGate(gate, pending);
      try {
        refused(await page.made.takeIn(encoded(kind, idFor(limit + 1))), 'too-many');
        assert.deepEqual(store(world), expected);
      } finally {
        gate.resume();
      }
      took(await pending, kind, idFor(limit));
      expected.set(idFor(limit), last);
      refused(await page.made.takeIn(encoded(kind, idFor(limit + 1))), 'too-many');
      assert.deepEqual(await page.made.takeIn(expected.get(id)), { id, kind, same: true });
      const replacement = encoded(kind, id, 'At capacity');
      asked(await page.made.takeIn(replacement), kind === companion ? 'replace' : 'both', kind, 'At capacity', { kind, name: 'Original' });
      refused(await page.made.takeIn(replacement, { how: 'both' }), 'too-many');
      const nextKind = kind === skin ? animation : skin;
      const next = encoded(nextKind, idFor(limit + 1));
      took(await page.made.takeIn(next), nextKind, idFor(limit + 1));
      expected.set(idFor(limit + 1), next);
      assert.deepEqual(store(world), expected);
    });
  }

  test(`${hostName}: the host counts all 2000 occupants even when the requested kind has space`, async () => {
    const limit = 2000;
    // Everything is on the disk before the page opens: 2000 saves would each look at all the files before them. Most are of a later kind, which
    // take a place like any other and are quick to read.
    const expected = new Map(Array.from({ length: limit }, (_, i) => [idFor(i + 1), i < 200 ? encoded(skin, idFor(i + 1)) : unknown]));
    const world = makeWorld({ files: new Map(expected) });     // (the app reads what is there when it starts, and a tab when it's opened)
    for (const [fileId, text] of expected) world.write(fileId, text);
    const page = await world.open();
    const incoming = encoded(animation, idFor(limit + 1));
    refused(await page.made.takeIn(incoming), 'too-many');
    assert.deepEqual(store(world), expected);
    await page.files.remove(id, page.files.rev(id));
    took(await page.made.takeIn(incoming), animation, idFor(limit + 1));
    expected.delete(id);
    expected.set(idFor(limit + 1), incoming);
    assert.deepEqual(store(world), expected);
  });

  test(`${hostName}: useFile captures its revision at the call and a fresh call can proceed`, async t => {
    const gate = pauseOnce((page, name, when) => page.n === 0 && name === 'save' && when === 'asked');
    const world = makeWorld({ wait: gate.wait });
    const first = await world.open();
    const second = await world.open();
    const object = JSON.parse(playerText);
    object.design.id = id;
    const original = JSON.stringify(object);
    await second.made.takeIn(original);
    await settle(world);
    const otherPlayerBytes = png(TEST_SKINS.gardener.draw());
    const one = first.made.useFile(id, otherPlayerBytes, { confirmed: true });
    const two = first.made.useFile(id, playerBytes, { confirmed: true });
    t.after(gate.resume);
    // The second call already has the old revision when the first is allowed to save.
    await reachedGate(gate, one);
    gate.resume();
    assert.equal((await one).id, id);
    const newest = world.text(id);
    assert.notEqual(newest, original);
    refused(await two, 'changed');
    assert.equal(world.text(id), newest);
    await settle(world);

    const on = first.files.rev(id);
    assert.equal((await second.made.change(id, { name: 'Newer name' })).id, id);
    const changed = world.text(id);
    const priorCalls = first.asked.length;
    refused(await first.made.useFile(id, playerBytes, { confirmed: true, on }), 'changed');
    assert.equal(world.text(id), changed);
    assert.equal(first.asked.length, priorCalls);
    assert.equal((await first.made.useFile(id, playerBytes, { confirmed: true })).id, id);
    assert.equal(JSON.parse(world.text(id)).design.name, 'Newer name');
  });

  for (const becomesSkin of [false, true]) {
    test(`${hostName}: remove racing with ${becomesSkin ? 'a change of kind' : 'an edit'} makes Undo match what was deleted`, async t => {
      const gate = pauseOnce((page, name, when) => page.n === 0 && name === 'remove' && when === 'asked');
      const world = makeWorld({ wait: gate.wait });
      const first = await world.open();
      const second = await world.open();
      const original = encoded(companion);
      const latest = encoded(becomesSkin ? skin : companion, id, 'Newer');
      await first.made.takeIn(original);
      await settle(world);
      const pending = first.made.remove(id);
      t.after(gate.resume);
      await reachedGate(gate, pending);
      try {
        await second.files.save(id, latest, second.files.rev(id));
      } finally {
        gate.resume();
      }
      const answer = await pending;
      await settle(world);
      if (becomesSkin) {
        refused(answer, 'gone');
        assert.equal(first.nameOf(id), undefined);
        assert.equal(first.isOn(id), false);
        assert.equal(answer.rev, undefined);
        assert.equal(world.text(id), latest);
        assert.equal(first.files.of(absent).skins[0].text, latest);
      } else {
        // Nobody asked to delete what the other page has just made of it: it stays, and asked again it goes.
        refused(answer, 'not-deleted');
        assert.equal(world.text(id), latest);
        assert.equal(first.nameOf(id), 'Newer');
        const again = await first.made.remove(id);
        assert.equal(again.id, id, JSON.stringify(again));
        assert.ok(again.rev > 0);
        assert.equal(world.text(id), null);
        assert.equal(first.nameOf(id), undefined);
        assert.equal(first.isOn(id), false);
        assert.equal((await first.made.restore(id, again.rev)).id, id);
        await settle(world);
        assert.equal(world.text(id), latest);
        assert.equal(second.nameOf(id), 'Newer');
      }
    });
  }

  test(`${hostName}: Undo refuses an older deletion and restores only the named deletion`, async () => {
    const world = makeWorld();
    const first = await world.open();
    const second = await world.open();
    await first.made.takeIn(encoded(companion));
    const earlier = await first.made.remove(id);
    assert.ok(earlier.rev > 0, JSON.stringify(earlier));
    const laterText = encoded(companion, id, 'After deletion');
    await first.files.save(id, laterText, earlier.rev);
    const later = await first.made.remove(id);
    assert.ok(later.rev > earlier.rev, JSON.stringify(later));
    await assert.rejects(first.files.restore(id, earlier.rev), { code: 'changed' });
    assert.equal(world.text(id), null);
    assert.equal((await first.made.restore(id, later.rev)).id, id);
    await settle(world);
    assert.equal(world.text(id), laterText);
    assert.equal(second.nameOf(id), 'After deletion');
  });

  test(`${hostName}: a save reply arriving after a newer event cannot roll a page back`, async t => {
    const gate = pauseOnce((page, name, when) => page.n === 0 && name === 'save' && when === 'done');
    const world = makeWorld({ wait: gate.wait });
    const first = await world.open();
    const second = await world.open();
    const original = encoded(companion);
    const pending = first.files.save(id, original, 0);
    t.after(gate.resume);
    await reachedGate(gate, pending);
    const latest = encoded(skin, id, 'Took its place');
    let rev;
    try {
      await settle(world);
      rev = await second.files.save(id, latest, second.files.rev(id));
      await settle(world);
      assert.equal(first.files.file(id).text, latest);
    } finally {
      gate.resume();
    }
    await pending;
    await settle(world);
    assert.equal(first.files.rev(id), rev);
    assert.equal(first.files.file(id).text, latest);
    assert.equal(first.nameOf(id), undefined);
    assert.equal(world.text(id), latest);
  });

  test(`${hostName}: a small edit after changed builds on the new companion`, async t => {
    const gate = pauseOnce((page, name, when) => page.n === 0 && name === 'save' && when === 'asked');
    const world = makeWorld({ wait: gate.wait });
    const first = await world.open();
    const second = await world.open();
    const original = encoded(companion);
    await second.made.takeIn(original);
    await settle(world);
    const pending = first.made.change(id, { name: 'Rename only' });
    t.after(gate.resume);
    await reachedGate(gate, pending);
    const updated = file(companion);
    // Make a recognizable edit to the drawing as well as a concurrent name change.
    const oldColor = updated.design.body.palette.R;
    assert.equal(typeof oldColor, 'string');
    updated.design.body.palette.R = '#102938';
    updated.source.colors.R = '#102938';
    updated.design.name = 'Second page';
    const newerDrawing = JSON.stringify(updated);
    try {
      await second.files.save(id, newerDrawing, second.files.rev(id));
    } finally {
      gate.resume();
    }
    assert.equal((await pending).id, id);
    const saved = JSON.parse(world.text(id));
    assert.equal(saved.design.name, 'Rename only');
    assert.equal(saved.design.body.palette.R, '#102938');
    assert.equal(saved.source.colors.R, '#102938');
    await settle(world);
    assert.equal(second.nameOf(id), 'Rename only');
  });

  test(`${hostName}: changing the owner moves a file and tells both owners`, async () => {
    const world = makeWorld();
    const first = await world.open();
    const second = await world.open();
    const notices = [];
    const stop = second.files.on(owner => notices.push(owner));
    try {
      const earlier = encoded(skin, id, 'Earlier');
      const later = encoded(skin, otherId, 'Later');
      await first.made.takeIn(later);
      await first.made.takeIn(earlier);
      await settle(world, [id, otherId]);
      const old = second.files.of(absent).skins;
      assert.deepEqual(old.map(entry => entry.skin.id), [id, otherId]);
      assert.strictEqual(second.files.of(absent).skins[0], old[0]);
      notices.length = 0;
      const moved = encoded(skin, id, 'Earlier', 'bit');
      await first.files.save(id, moved, first.files.rev(id));
      await settle(world, [id, otherId]);
      assert.deepEqual([...new Set(notices)].sort(), ['bit', absent].sort());
      assert.deepEqual(second.files.of(absent).skins.map(entry => entry.skin.id), [otherId]);
      assert.strictEqual(second.files.of(absent).skins[0], old[1]);
      assert.notStrictEqual(second.files.of('bit').skins[0], old[0]);
      assert.equal(second.files.of('bit').skins[0].text, moved);
      assert.deepEqual(Object.keys(second.runtime.inspect.all), []);
    } finally {
      stop();
    }
  });
}

test('browser: after reported damage, the file comes in beside it and the damaged one stays', async () => {
  const world = tabs();
  const first = await world.open();
  const second = await world.open();
  await first.made.takeIn(encoded(companion));
  world.write(id, damaged);
  await settle(world);
  const incoming = encoded(skin, id, 'Incoming');
  asked(await second.made.takeIn(incoming), 'newer', skin, 'Incoming', { kind: companion, name: 'Original' });
  assert.equal(world.text(id), damaged);
  const beside = await second.made.takeIn(incoming, { how: 'both' });
  took(beside, skin, beside.id);
  await settle(world, [id, beside.id]);
  assert.equal(world.text(beside.id), incoming.replace(`"id":"${id}"`, `"id":"${beside.id}"`));
  assert.equal(world.text(id), damaged);
  assert.equal(first.nameOf(id), 'Original');
});

test('browser: an unusable skin has the place of an animation: both can be kept, and nothing is written over', async () => {
  const world = tabs();
  world.write(id, refusedSkin);
  const page = await world.open();
  const incoming = encoded(animation, id, 'Incoming');
  asked(await page.made.takeIn(incoming), 'newer', animation, 'Incoming', null);
  assert.equal(world.text(id), refusedSkin);
  const answer = await page.made.takeIn(incoming, { how: 'both' });
  assert.notEqual(answer.id, id);
  assert.equal(world.text(answer.id), incoming.replace(id, answer.id));
  assert.equal(world.text(id), refusedSkin);
});

test('desktop sets aside an unreported damaged file when taking in at the same id', async () => {
  const world = app({ files: new Map([[id, damaged]]) });
  const page = await world.open();
  const incoming = encoded(skin);
  took(await page.made.takeIn(incoming), skin);
  assert.deepEqual(world.aside, [damaged]);
  assert.equal(world.text(id), incoming);
});

for (const [label, later, problem] of [
  ['a higher version', newer, 'newer'],
  ['an unusable companion', '{"format":"companion","version":1,"design":[]}', 'refused'],
  ['an unusable skin', refusedSkin, 'refused'],
  ['a damaged file', damaged, 'damaged'],
]) {
  test(`browser: after another program writes ${label}, shown and newest states stay distinct`, async () => {
    const world = tabs();
    const first = await world.open();
    const second = await world.open();
    const original = encoded(companion);
    await first.made.takeIn(original);
    await settle(world);
    const priorRev = first.files.rev(id);
    world.write(id, later);
    await settle(world);
    for (const page of [first, second]) {
      const current = page.files.now(id);
      assert.ok(current.rev > priorRev);
      assert.equal(current.text, later);
      assert.equal(current.problem, problem);
      assert.equal(page.files.problems().find(entry => entry.id === id)?.problem, problem);
      if (later === refusedSkin) {
        assert.equal(page.nameOf(id), undefined);
        assert.equal(page.files.kept(id), null);
      } else {
        assert.equal(page.nameOf(id), 'Original');
        const shown = page.files.kept(id);
        assert.equal(shown.rev, priorRev);
        assert.equal(shown.text, original);
        assert.equal(Boolean(shown.locked), problem !== 'damaged');
      }
    }
    const incoming = encoded(animation, id, 'Incoming');
    const answer = await first.made.takeIn(incoming);
    if (problem === 'damaged') {
      asked(answer, 'newer', animation, 'Incoming', { kind: companion, name: 'Original' });
      assert.equal(world.text(id), later);
      assert.equal((await first.made.change(id, { name: 'Repair' })).id, id);
      assert.equal(JSON.parse(world.text(id)).design.name, 'Repair');
    } else {
      const before = first.asked.length;
      refused(await first.made.change(id, { name: 'Must not land' }), later === refusedSkin ? 'gone' : 'newer');
      assert.equal(first.asked.length, before);
      assert.equal(world.text(id), later);
    }
  });
}

test('browser: damaging a previously locked file preserves its lock and its displayed identity', async () => {
  const world = tabs();
  const page = await world.open();
  const original = withUnknown(companion);
  await page.made.takeIn(original);
  const oldRev = page.files.rev(id);
  world.write(id, damaged);
  await settle(world);
  assert.equal(page.nameOf(id), 'Original');
  assert.equal(page.files.kept(id).rev, oldRev);
  assert.equal(page.files.kept(id).locked, true);
  refused(await page.made.change(id, { name: 'Do not repair' }), 'newer');
  const incoming = encoded(companion, id, 'Incoming');
  asked(await page.made.takeIn(incoming), 'newer', companion, 'Incoming', { kind: companion, name: 'Original' });
  assert.equal(world.text(id), damaged);
});

test('browser: a refused skin can be removed and undone with its exact text', async () => {
  const world = tabs();
  const first = await world.open();
  const second = await world.open();
  world.write(id, refusedSkin);
  await settle(world);
  const problem = first.files.problems().find(entry => entry.id === id);
  assert.equal(problem?.kind, skin);
  assert.equal(problem.problem, 'refused');
  const rev = await first.files.remove(id, problem.rev);
  assert.equal(world.text(id), null);
  await first.files.restore(id, rev);
  await settle(world);
  assert.equal(world.text(id), refusedSkin);
  assert.equal(second.files.problems().find(entry => entry.id === id)?.problem, 'refused');
  assert.equal(second.nameOf(id), undefined);
});

async function reachedGate(gate, operation) {
  await Promise.race([
    gate.paused,
    operation.then(answer => assert.fail(`operation answered before reaching host: ${JSON.stringify(answer)}`)),
  ]);
}

function randomInt(seed) {
  let state = seed >>> 0;
  return count => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return Math.floor(state / 2 ** 32 * count);
  };
}

for (const [hostName, makeWorld] of [['browser', tabs], ['desktop', app]]) {
  test(`${hostName}: seeded two-page save, take in, change of kind, delete and Undo preserve each authorized text`, async t => {
    const seed = Number(process.env.TAKE_IN_SEED ?? 0x293d1bb3) >>> 0;
    const steps = Number(process.env.TAKE_IN_STEPS ?? 200);
    const replay = `TAKE_IN_SEED=${seed} TAKE_IN_STEPS=${steps}`;
    t.diagnostic(replay);
    const random = randomInt(seed);
    const ids = Array.from({ length: 5 }, (_, n) => idFor(n + 10));
    const kinds = [companion, skin, animation];
    const model = new Map();
    const deleted = new Map();
    const everDeleted = new Set();
    const writes = [];
    let waits = [];
    const world = makeWorld({
      wrote: (fileId, before, after, page) => writes.push({ fileId, before, after, page }),
      wait: (page, command, when) => {
        if (when === 'asked' && command !== 'setOnScreen' && waits[page.n]) return nextTurn();
      },
      later: (tell, page) => waits[page.n] ? nextTurn().then(tell) : tell(),
    });
    const pages = [await world.open(), await world.open()];
    const successes = new Set();

    for (let step = 0; step < steps; step++) {
      waits = [random(2), random(2)];
      const target = ids[random(ids.length)];
      const intents = [];
      for (const page of pages) {
        const fileId = random(3) ? target : ids[random(ids.length)];
        const old = model.get(fileId) ?? null;
        const tombstone = deleted.get(fileId);
        const choice = random(5);
        const kind = kinds[random(kinds.length)];
        const on = page.files.rev(fileId);
        const name = `Work ${step}.${page.n}`;
        const text = '\n' + JSON.stringify(file(kind, fileId, name), null, 2) + '\r\n';

        if (old && choice === 0) {
          intents.push({ page, fileId, old, how: 'delete', run: () => page.files.remove(fileId, on) });
        } else if (!old && tombstone?.page === page && choice < 3) {
          intents.push({
            page, fileId, old, text: tombstone.text, how: 'undo',
            run: () => page.files.restore(fileId, tombstone.rev),
          });
        } else if (old && choice === 1) {
          intents.push({ page, fileId, old, text, how: 'save', run: () => page.files.save(fileId, text, on) });
        } else if (model.size >= 90) {
          continue;                          // (no kind may be full: that is another test)
        } else if (old && (choice === 2 || choice === 3)) {
          const question = await page.made.takeIn(text);
          const was = JSON.parse(old);
          asked(question, kind === companion && was.format === companion ? 'replace' : 'both', kind, name, { kind: was.format, name: was[partOf[was.format]].name }, fileId);
          assert.equal(writes.length, 0, 'a question cannot change the store');
          intents.push({ page, fileId, old, text, how: 'both', run: () => page.made.takeIn(text, { how: 'both' }) });
        } else {
          intents.push({ page, fileId, old, text, how: 'import', run: () => page.made.takeIn(text) });
        }
      }

      if (random(2)) intents.reverse();
      const results = await Promise.allSettled(intents.map(intent => intent.run()));
      await settle(world, [...ids, ...writes.map(write => write.fileId)]);
      const context = `${replay}, step ${step}, ${intents.map(intent => intent.how).join('/')}`;
      const matched = new Set();
      for (const { fileId, before, after, page } of writes.splice(0)) {
        const index = intents.findIndex(intent => intent.page === page);
        assert.ok(index >= 0 && !matched.has(index), context);
        const intent = intents[index];
        const result = results[index];
        assert.equal(result.status, 'fulfilled', context);
        assert.equal(before, model.get(fileId) ?? null, context);
        if (intent.how === 'both' || (intent.how === 'import' && fileId !== intent.fileId)) {
          assert.equal(before, null, context);
          assert.notEqual(fileId, intent.fileId, context);
          if (intent.how === 'import') assert.ok(everDeleted.has(intent.fileId), context);
          assert.equal(result.value.id, fileId, context);
          assert.equal(after, intent.text.replace(`"id": "${intent.fileId}"`, `"id": "${fileId}"`), context);
        } else {
          assert.equal(fileId, intent.fileId, context);
          assert.equal(before, intent.old, context);
          if (intent.how === 'delete') {
            assert.equal(after, null, context);
            assert.ok(Number.isInteger(result.value), context);
            deleted.set(fileId, { page, text: before, rev: result.value });
            everDeleted.add(fileId);
          } else {
            if (intent.how === 'import') assert.ok(before === null && !deleted.has(fileId), `${context}: a file cannot hide what was deleted`);
            assert.equal(after, intent.text, context);
          }
        }
        if (after === null) model.delete(fileId);
        else {
          model.set(fileId, after);
          deleted.delete(fileId);
        }
        matched.add(index);
        successes.add(intent.how);
      }

      for (const [index, result] of results.entries()) {
        const { how, fileId } = intents[index];
        if (result.status === 'rejected') {
          assert.ok(['changed', 'not-found'].includes(result.reason?.code), `${context}: ${result.reason}`);
        } else if (typeof result.value === 'number' || (result.value?.id && !result.value.ask && !result.value.same)) {
          assert.ok(matched.has(index), `${context}: success without a write`);
        } else {
          assert.ok(result.value?.refused?.code === 'changed' || (how === 'import' && ['replace', 'both'].includes(result.value?.ask)),
            `${context}: ${fileId} ${JSON.stringify(result.value)}`);
        }
      }
      assert.deepEqual(store(world), model, context);
    }
    if (!process.env.TAKE_IN_SEED && steps === 200) {
      assert.deepEqual([...successes].sort(), ['both', 'delete', 'import', 'save', 'undo']);
    }

    await settle(world, [...ids, ...model.keys()]);
    const owners = { skins: [], animations: [] };
    const companions = [];
    for (const [fileId, text] of [...model].sort(([a], [b]) => a.localeCompare(b))) {
      const object = JSON.parse(text);
      if (object.format === companion) companions.push(fileId);
      else owners[object.format === skin ? 'skins' : 'animations'].push(text);
      for (const page of pages) {
        assert.equal(page.files.file(fileId).text, text, replay);
        assert.equal(page.nameOf(fileId), object.format === companion ? object.design.name : undefined, replay);
      }
    }
    for (const page of pages) {
      assert.deepEqual(page.files.all().sort(), companions, replay);
      const own = page.files.of(absent);
      for (const type of ['skins', 'animations']) assert.deepEqual(own[type].map(entry => entry.text), owners[type], replay);
      assert.deepEqual(page.files.problems(), [], replay);
    }
    for (const fileId of new Set([...ids, ...model.keys()])) {
      assert.equal(pages[0].files.rev(fileId), pages[1].files.rev(fileId), replay);
    }
    for (const [fileId, { page, text, rev }] of deleted) {
      await page.files.restore(fileId, rev);
      assert.equal(world.text(fileId), text, `${replay}: whatever was deleted can still come back`);
    }
  });
}

function png({ width, height, data }) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // Eight bits per channel.
  header[9] = 6; // RGBA.
  const rowLength = width * 4;
  const rows = Buffer.alloc((rowLength + 1) * height);
  for (let y = 0; y < height; y++) {
    rows.set(data.subarray(y * rowLength, (y + 1) * rowLength), y * (rowLength + 1) + 1);
  }
  function chunk(name, content) {
    const bytes = Buffer.concat([Buffer.from(name), content]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(content.length);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(bytes));
    return Buffer.concat([length, bytes, checksum]);
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
