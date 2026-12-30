// One skin or one animation as a file (saveFile and canSave of maker/own-skins.js and own-animations.js), on both hosts: what goes out is exactly
// what is kept, never somebody else's and never an unfinished one; it goes there and back to another computer; what it's called; and each
// refusal, by a way a person can get there.
//   node --test tools/own-files-out-from-outside.test.mjs
import { BIT, JELLY, accepted, drawn, fileOf, idFor, inFile, inEditor, later, listOf, numberOf, refused, rowOf } from './lib/animation-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import { CLAWD, cleanName, colored, fileOut, hostWorld, insideOf, madeFile, madeSource, numberOfSkin, onBoth, settle, skinFile } from './lib/own-hosts-outside.mjs';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFileSync } from 'node:fs';
import { LIMITS, readKept, withId } from '../engine/made-file.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { STRINGS } from '../ui/strings.js';

const FILE = import.meta.url, both = (name, run, how) => onBoth(FILE, name, run, how);
const ONE = idFor(1), TWO = idFor(2), PEBBLE = idFor(7001), COPY = idFor(7002), ICON = idFor(7003), KINDS = ['skins', 'animations'];
// A file of that kind.
const fileFor = (what, n, id, { name = what === 'skins' ? 'Sunset' : 'Hop', companion = BIT, as = 'idle' } = {}) => (what === 'skins' ? skinFile(n, id, name, companion) : fileOf(n, { id, name, companion, as }));
const numberIn = (what, text) => (what === 'skins' ? numberOfSkin(readKept(text).skin, readKept(text).for) : inFile(text).number);
const takes = async (finish, window, text, how) => accepted(await finish(window.made.takeIn(text, how)));
const asksForFiles = (w, window) => window.asked.filter(([what]) => what === 'made.saveFile').length + w.savedAs.length;
// It is refused with that code, in words, nothing goes out, and whoever asks before is told so, too.
async function no(finish, w, window, what, companion, id, code) {
  const before = asksForFiles(w, window);
  assert.equal(window[what].canSave(companion, id), false, `${what}: canSave`);
  const answer = await finish(window[what].saveFile(companion, id));
  const text = refused(answer, code);
  assert.deepEqual([answer.text, answer.saved, asksForFiles(w, window)], [undefined, undefined, before], 'the host isn’t even asked');
  return text;
}

// ---------- exactly what is kept ----------
both('The file of a skin or an animation is to the letter what is kept, for Bit and for Clawd, whatever it’s worn, picked or called.', async ({ finish, w }) => {
  const window = await finish(w.open());
  for (const [i, companion] of [BIT, CLAWD].entries()) for (const what of KINDS) {
    const id = idFor(10 * i + (what === 'skins' ? 1 : 2));
    await takes(finish, window, fileFor(what, 40 + i, id, { companion }));
    assert.equal(window[what].canSave(companion, id), true);
    const first = await finish(fileOut(w, window, what, companion, id));
    assert.equal(first.text, w.made().get(id));
    accepted(await finish(window[what].rename(companion, id, 'Big wave')), id);
    const second = await finish(fileOut(w, window, what, companion, id));
    assert.equal(second.text, w.made().get(id));
    assert.notEqual(second.text, first.text);
    if (!w.app) assert.equal(second.file, what === 'skins' ? 'Big wave.skin.json' : 'Big wave.animation.json');
  }
});

both('What somebody is still changing isn’t in the file, and goes on as it was.', async ({ finish, w }) => {
  const window = await finish(w.open());
  for (const what of KINDS) {
    const id = what === 'skins' ? ONE : TWO;
    await takes(finish, window, fileFor(what, 5, id));
    const opened = accepted(await finish(window[what].open(BIT, { [what === 'skins' ? 'skin' : 'animation']: id })), id);
    accepted(await finish(window[what].keep(BIT, id, what === 'skins' ? colored(6, id) : later(inEditor(opened), 6), 'Other')), id);
    const drafts = [...w.drafts().values()];
    assert.equal(window[what].canSave(BIT, id), true);
    const { text } = await finish(fileOut(w, window, what, BIT, id));
    assert.deepEqual([text, numberIn(what, text), [...w.drafts().values()]], [w.made().get(id), 5, drafts]);
  }
});

both('One with something in it that this version doesn’t know goes out to the letter, too.', async ({ finish, w }) => {
  const window = await finish(w.open());
  for (const what of KINDS) {
    const id = what === 'skins' ? ONE : TWO, file = JSON.parse(fileFor(what, 5, id)), text = JSON.stringify({ ...file, glitter: { much: true } });
    await finish(window.host.save(id, text, 0));
    await settle();
    assert.equal(rowOf(window, BIT, id)?.locked ?? window.skins.list(BIT).skins.find(row => row.id === id)?.locked, true, 'it can’t be changed here');
    assert.equal(window[what].canSave(BIT, id), true);
    assert.equal((await finish(fileOut(w, window, what, BIT, id))).text, text);
  }
});

both('A name that was just given is in the file, also when nobody waited for it; one that couldn’t be saved isn’t.', async ({ finish, w }) => {
  const window = await finish(w.open());
  for (const what of KINDS) {
    const id = what === 'skins' ? ONE : TWO;
    await takes(finish, window, fileFor(what, 5, id, { name: 'Before' }));
    const [renamed, answer] = await finish(Promise.all([window[what].rename(BIT, id, 'After'), window[what].saveFile(BIT, id)]));
    accepted(renamed, id);
    assert.equal(answer.refused, undefined);
    // (Whichever comes first: it is a whole one, one of the two that were ever kept.)
    const text = w.app ? w.savedAs.at(-1) : answer.text;
    assert.ok([fileFor(what, 5, id, { name: 'Before' }), w.made().get(id)].includes(text));
    w.refuse.add('made.save');
    refused(await finish(window[what].rename(BIT, id, 'Never')));
    w.refuse.clear();
    assert.equal((await finish(fileOut(w, window, what, BIT, id))).text, w.made().get(id));
    assert.ok(!w.made().get(id).includes('Never'));
  }
});

// ---------- never another one's ----------
both('A copied companion has skins and animations with the very ids of ours: neither’s goes out for the other, and nothing is asked of the host for theirs.', async ({ finish, w }) => {
  const window = await finish(w.open()), theirs = { skins: [{ id: ONE, n: 71, name: 'Theirs' }], animations: [{ id: TWO, n: 72, name: 'Their hop' }] };
  await takes(finish, window, skinFile(5, ONE, 'Ours'));
  await takes(finish, window, fileOf(6, { id: TWO, name: 'Our hop' }));
  for (const [id, name] of [[PEBBLE, 'Pebble'], [COPY, 'Pebble two']]) await takes(finish, window, madeFile(id, name, theirs));
  assert.deepEqual(insideOf(w.made().get(PEBBLE)), { skins: [[ONE, 'Theirs']], animations: [[TWO, 'Their hop']] });
  for (const [what, id, name] of [['skins', ONE, 'Ours'], ['animations', TWO, 'Our hop']]) {
    for (const [companion, its] of [[PEBBLE, 'Pebble'], [COPY, 'Pebble two']]) assert.ok((await no(finish, w, window, what, companion, id, 'in-companion')).includes(its), 'it says which companion’s file has it');
    const { text } = await finish(fileOut(w, window, what, BIT, id));
    assert.deepEqual([text, (readKept(text).skin ?? readKept(text).play).name], [w.made().get(id), name]);
    // Ours is gone: then nothing goes out for that id at all.
    accepted(await finish(window[what].remove(BIT, id)), id);
    await no(finish, w, window, what, BIT, id, 'gone');
    await no(finish, w, window, what, PEBBLE, id, 'in-companion');
  }
  // And the companion's own file has both.
  const answer = await finish(window.made.saveFile(PEBBLE)), text = w.app ? w.savedAs.at(-1) : answer.text;
  assert.deepEqual(insideOf(text), { skins: [[ONE, 'Theirs']], animations: [[TWO, 'Their hop']] });
});

both('Whoever asks for one under another companion’s name, or for the wrong kind, gets nothing.', async ({ finish, w }) => {
  const window = await finish(w.open());
  await takes(finish, window, skinFile(5, ONE));
  await takes(finish, window, fileOf(6, { id: TWO }));
  await takes(finish, window, madeFile(PEBBLE, 'Pebble'));
  for (const [what, companion, id] of [['skins', CLAWD, ONE], ['animations', CLAWD, TWO], ['animations', JELLY, TWO], ['skins', BIT, TWO], ['animations', BIT, ONE], ['skins', BIT, PEBBLE], ['animations', BIT, PEBBLE], ['skins', BIT, idFor(99)],
    ['animations', BIT, idFor(99)], ['skins', 'nobody', ONE], ['animations', 'nobody', TWO], ['skins', BIT, 'gold'], ['skins', BIT, undefined], ['animations', BIT, null]]) await no(finish, w, window, what, companion, id);
});

both('Of a companion made from an app’s icon nothing goes out, and the words say why; what is made for Bit does.', async ({ finish, w }) => {
  const window = await finish(w.open()), its = { skins: [{ id: ONE, n: 71 }], animations: [{ id: TWO, n: 72 }], more: { icon: true } };
  await finish(window.host.save(ICON, madeFile(ICON, 'Lantern', its), 0));
  await settle();
  assert.equal(window.made.isFromIcon(ICON), true);
  assert.equal(await no(finish, w, window, 'skins', ICON, ONE, 'icon'), STRINGS['made.save.no.icon']);
  assert.equal(await no(finish, w, window, 'animations', ICON, TWO, 'icon'), STRINGS['made.save.no.icon']);
  await takes(finish, window, skinFile(5, ONE));
  assert.equal((await finish(fileOut(w, window, 'skins', BIT, ONE))).text, w.made().get(ONE));
});

// ---------- what isn't finished ----------
both('One that was never used has no file, and the words name it; once it’s used it has one.', async ({ finish, w }) => {
  const window = await finish(w.open());
  for (const what of KINDS) {
    const { id } = accepted(await finish(window[what].open(BIT, { as: 'idle' }))), out = what === 'skins' ? colored(5, id) : drawn(5, { id });
    await no(finish, w, window, what, BIT, id);                            // (nothing was colored yet)
    accepted(await finish(window[what].keep(BIT, id, out, 'Dawn')), id);
    assert.ok((await no(finish, w, window, what, BIT, id, 'unfinished')).includes('Dawn'));
    accepted(await finish(window[what].use(BIT, id, what === 'skins' ? { skin: out, name: 'Dawn' } : { ...out, name: 'Dawn' })), id);
    assert.equal((await finish(fileOut(w, window, what, BIT, id))).text, w.made().get(id));
  }
});

both('A skin or an animation of a companion that was never used has no file, and the words name that companion; of one that was begun with an app’s icon they say that.', async ({ finish, w }) => {
  const window = await finish(w.open()), its = { skins: [{ id: ONE, n: 71 }], animations: [{ id: TWO, n: 72 }] };
  await takes(finish, window, skinFile(5, ONE));               // (Bit has one with the same id.)
  for (const [id, name, more] of [[PEBBLE, 'Moss', {}], [ICON, 'Lantern', { icon: true }]]) await finish(Promise.all([window.drafts.keep(id, madeSource({ ...its, more }), name), window.drafts.flush()]));
  assert.equal(w.made().size, 1);
  for (const [what, id] of [['skins', ONE], ['animations', TWO]]) {
    assert.ok((await no(finish, w, window, what, PEBBLE, id, 'unfinished')).includes('Moss'), what);
    assert.equal(await no(finish, w, window, what, ICON, id, 'icon'), STRINGS['made.save.no.icon']);
  }
});

// ---------- gone, newer, damaged ----------
both('One that was deleted a moment ago, here or in another window, has no file; brought back it has the same one again.', async ({ finish, w }) => {
  const window = await finish(w.open());
  for (const what of KINDS) {
    const id = what === 'skins' ? ONE : TWO;
    await takes(finish, window, fileFor(what, 5, id));
    const { text } = await finish(fileOut(w, window, what, BIT, id)), { rev } = accepted(await finish(window[what].remove(BIT, id)), id);
    await no(finish, w, window, what, BIT, id, 'gone');
    accepted(await finish(window[what].restore(BIT, id, rev)), id);
    assert.equal((await finish(fileOut(w, window, what, BIT, id))).text, text);
    if (w.app) continue;
    const other = await finish(w.open());
    accepted(await finish(other[what].remove(BIT, id)), id);
    await settle();
    await no(finish, w, window, what, BIT, id, 'gone');
    other.close();
  }
});

both('One that a newer version of the app has written since doesn’t go out, and the words say what to do; after a start it isn’t in the list, and doesn’t go out either.', async ({ finish, w }) => {
  let window = await finish(w.open());
  const newer = text => JSON.stringify({ ...JSON.parse(text), version: 2 });
  for (const what of KINDS) {
    const id = what === 'skins' ? ONE : TWO, text = fileFor(what, 5, id);
    await takes(finish, window, text);
    accepted(await finish(window[what].rename(BIT, id, 'Mine')), id);
    await finish(window.host.save(id, newer(text), w.revs.get(id)));
    await settle();
    assert.equal(await no(finish, w, window, what, BIT, id, 'newer'), STRINGS['made.save.no.newer']);
  }
  window = await finish(w.restart());
  assert.deepEqual([listOf(window, BIT).animations, window.skins.list(BIT).skins], [[], []]);
  for (const what of KINDS) await no(finish, w, window, what, BIT, what === 'skins' ? ONE : TWO);
});

both('A damaged one doesn’t go out.', async ({ finish, w }) => {
  let window = await finish(w.open());
  for (const what of KINDS) await takes(finish, window, fileFor(what, 5, what === 'skins' ? ONE : TWO));
  for (const id of [ONE, TWO]) w.made().set(id, '{"format":"compan');                 // (written there by something else, while nothing is open)
  if (!w.app) for (const id of [ONE, TWO]) await finish(window.host.save(id, '{"format":"compan', w.revs.get(id)).catch(() => {}));
  window = await finish(w.restart());
  for (const what of KINDS) {
    const id = what === 'skins' ? ONE : TWO;
    if (readKept(w.made().get(id)).problem) await no(finish, w, window, what, BIT, id);
  }
});

// ---------- what the app says ----------
both('Whatever goes wrong while the app saves it, the answer has its code and words of its own, and nothing about the skin or the animation changes; a closed window is no failure.', async ({ finish, w }) => {
  if (!w.app) return;
  const window = await finish(w.open());
  for (const what of KINDS) {
    const id = what === 'skins' ? ONE : TWO;
    await takes(finish, window, fileFor(what, 5, id));
    const texts = [...w.made()];
    for (const [says, code] of [['no-space', 'no-space'], ['no-rights', 'no-rights'], ['place-gone', 'place-gone'], ['bad-place', 'bad-place'], ['write-failed', 'not-saved'], ['anything-else', 'not-saved'], ['newer', 'newer'], ['not-found', 'gone']]) {
      w.saving = says;
      const answer = await finish(window[what].saveFile(BIT, id));
      assert.equal(answer.refused?.code, code, says);
      assert.equal(refused(answer), STRINGS[`made.save.no.${code}`] ?? STRINGS['made.no.gone'], says);
    }
    w.saving = 'closed';
    const answer = await finish(window[what].saveFile(BIT, id));
    assert.deepEqual([answer.id, answer.saved, answer.refused], [id, false, undefined]);
    w.saving = 'saved';
    assert.deepEqual([[...w.made()], w.savedAs.length], [texts, KINDS.indexOf(what)]);
    assert.equal((await finish(fileOut(w, window, what, BIT, id))).text, w.made().get(id));
  }
});

// ---------- there and back ----------
for (const other of ['preview', 'app']) both(`Saved here and taken in on another computer (${other}) it is the same to the letter, and can be put on or picked there at once.`, async ({ finish, w }) => {
  const window = await finish(w.open()), there = hostWorld(other);
  try {
    const guest = await finish(there.open());
    let n = 0;
    for (const companion of [BIT, CLAWD, JELLY]) for (const [what, as] of [['skins'], ['animations', companion === JELLY ? 'fly' : 'walk'], ['animations', 'sleep'], ['animations', 'attack'], ['animations', 'idle'], ['animations', 'dance']]) {
      const id = idFor(++n), made = fileFor(what, 200 + n, id, { companion, as, name: `Nr ${n}` });
      await takes(finish, window, made);
      const { text } = await finish(fileOut(w, window, what, companion, id));
      accepted(await finish(guest.made.takeIn(text)), id);
      assert.equal(there.made().get(id), text);
      if (what === 'skins') {
        assert.equal(there.chosen(companion).skin, 'original', 'it is only kept, until somebody puts it on');
        accepted(await finish(guest.skins.wear(companion, id)), id);
        assert.deepEqual([there.chosen(companion).skin, guest.skins.list(companion).skins.map(row => [row.id, row.worn, row.look])], [id, [[id, true, null]]]);
      } else if (as === 'idle' || as === 'dance') {
        // (One for now and then and a dance play as soon as they're here, and can be switched off.)
        assert.deepEqual([rowOf(guest, companion, id).on, guest.playing(companion, as)], [true, [id]]);
        accepted(await finish(guest.animations.turn(companion, id, false)), id);
        assert.deepEqual([rowOf(guest, companion, id).on, guest.playing(companion, as)], [false, []]);
      } else {
        assert.deepEqual(guest.playing(companion, as), [], 'until somebody picks it');
        const answer = accepted(await finish(guest.animations.pick(companion, as, id)), id);
        assert.deepEqual([answer.on, answer.why, guest.playing(companion, as)], [true, null, [id]]);
      }
      // From there it goes on as the same file.
      assert.equal((await finish(fileOut(there, guest, what, companion, id))).text, text);
    }
  } finally { for (const one of [...there.windows]) one.close(); there.app?.restart(); }
});

both('The same file taken in twice is there once; after it was changed here both can be kept, each with its own.', async ({ finish, w }) => {
  const window = await finish(w.open());
  for (const what of KINDS) {
    const id = what === 'skins' ? ONE : TWO;
    await takes(finish, window, fileFor(what, 5, id));
    const { text } = await finish(fileOut(w, window, what, BIT, id)), size = w.made().size;
    const again = await finish(window.made.takeIn(text));
    assert.equal(again.refused, undefined);
    assert.deepEqual([w.made().size, w.made().get(id)], [size, text]);
    accepted(await finish(window[what].rename(BIT, id, 'Mine')), id);
    const mine = w.made().get(id), asked = await finish(window.made.takeIn(text));
    assert.equal(asked.ask, 'both');
    assert.deepEqual([w.made().size, w.made().get(id)], [size, mine], 'only a question so far');
    const { id: second } = accepted(await finish(window.made.takeIn(text, { how: 'both' })));
    assert.deepEqual([w.made().get(id), w.made().get(second), second !== id], [mine, withId(text, second), true]);
    assert.equal((await finish(fileOut(w, window, what, BIT, second))).text, w.made().get(second));
  }
});

both('One for a companion that isn’t here is kept to the letter, and belongs to nobody else.', async ({ finish, w }) => {
  const window = await finish(w.open()), text = fileOf(5, { id: ONE, companion: CLAWD, as: 'walk' }), skin = skinFile(6, TWO, 'Night', CLAWD);
  for (const one of [text, skin]) { const answer = await finish(window.made.takeIn(one)); assert.equal(answer.refused, undefined, JSON.stringify(answer.refused)); }
  assert.deepEqual([w.made().get(ONE), w.made().get(TWO)], [text, skin]);
  assert.deepEqual([listOf(window, BIT).animations, window.skins.list(BIT).skins], [[], []]);
  await no(finish, w, window, 'animations', BIT, ONE);
  await no(finish, w, window, 'skins', BIT, TWO);
}, { here: [BIT, JELLY] });

both('A file from a newer version of the app is refused in words when it’s taken in, and nothing is kept of it.', async ({ finish, w }) => {
  const window = await finish(w.open());
  for (const what of KINDS) {
    const text = JSON.stringify({ ...JSON.parse(fileFor(what, 5, ONE)), version: 2 });
    refused(await finish(window.made.takeIn(text)));
    assert.equal(w.made().size, 0);
  }
});

// ---------- names ----------
// What no system allows in a file's name, and what hides or turns it.
const NEVER = /[<>:"/\\|?*\p{Cc}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u, DEVICE = /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(\.|$)/i;
function goodName(file, ending, name) {
  const about = `${JSON.stringify(name)} → ${JSON.stringify(file)}`;
  assert.ok(file.endsWith(ending) && file.length > ending.length, about);
  assert.ok(!NEVER.test(file) && !DEVICE.test(file) && !/^[. ]/.test(file) && file.isWellFormed(), about);
  assert.ok(new TextEncoder().encode(file).length <= 255 && file.length <= 255, about);
}
both('Whatever somebody calls a skin or an animation, its file has a name that every system takes.', async ({ finish, w }) => {
  if (w.app) return;                                           // (The app names them in its own code, by the same list of cases.)
  const window = await finish(w.open()), cases = JSON.parse(readFileSync(new URL('./file-names.json', FILE), 'utf8')), random = randomFrom(seedOf('names')), signs = [...'aB9 .-_/\\:*?"<>|\u0000\u202e\u200fé💛ねCONnul¹'];
  const names = [...cases.map(({ name }) => name), ...Array.from({ length: 150 }, () => Array.from({ length: 1 + Math.floor(random() * 9) }, () => signs[Math.floor(random() * signs.length)]).join(''))];
  for (const what of KINDS) {
    const id = what === 'skins' ? ONE : TWO, word = what === 'skins' ? 'skin' : 'animation';
    await takes(finish, window, fileFor(what, 5, id));
    for (const name of names) {
      if (!cleanName(name)) continue;                          // (without a name nothing is renamed)
      accepted(await finish(window[what].rename(BIT, id, name)), id);
      const { file, text } = await finish(fileOut(w, window, what, BIT, id));
      goodName(file, `.${word}.json`, name);
      assert.equal(text, w.made().get(id));
      const known = cases.find(one => one.name === name && cleanName(name) === name);
      if (known) assert.equal(file, known.file.replace(/\.(companion|skin|animation|hat|color|block)\.json$/, `.${word}.json`).replace(/^(companion|skin|animation|hat|color|block)(?=\.)/, known.file.startsWith(`${known.kind.replace('companion-', '')}.`) ? word : '$1'));
    }
  }
}, { timeout: 120000 });
