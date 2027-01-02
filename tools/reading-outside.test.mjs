// A file from somebody, asked from outside: whoever reads it says the same of it, whatever is in it, and what was taken in can be
// opened again when the page is loaded the next time.
//   node --test tools/reading-outside.test.mjs            READ_RUNS=5000 tries more files, READ_SEED=17 only that one
import { bringBack, browser, deep, DRAFT_KINDS, everything, failedAt, good, goodObject, idOf, isDraft, keyOf, KINDS, LONGEST, rowOf, settled, throwAway, troubleIn, windowOf, withField } from './lib/broken-files.mjs';   // (first: it brings what the engine needs of a page)
import assert from 'node:assert/strict';
import test from 'node:test';
import { file as fileOf } from './lib/menu-on.mjs';
import { inOrder, markOf, readDraft, readKept, readMade, writeMade } from '../engine/made-file.js';
import { cleanSource, same } from '../engine/made-source.js';

const MOST = 64;                                              // lists and objects one inside the other, the file itself is the first
const ID = idOf(1), THING = { companion: 'design', skin: 'skin', animation: 'play', dance: 'play', hat: 'hat', color: 'color', block: 'block' };
// Lists, objects, or both by turns.
const SHAPES = {
  lists: n => deep(n), objects: n => '{"x":'.repeat(n) + '0' + '}'.repeat(n),
  both: n => Array.from({ length: n }, (_, i) => (i % 2 ? '[' : '{"x":')).join('') + 'null' + Array.from({ length: n }, (_, i) => (i % 2 ? ']' : '}')).reverse().join(''),
};
// The text with one more field, `levels` deep counted from the outside, in the file or in one of its parts. isFirst: before all others there, else behind.
function nested(kind, path, levels, shape = 'lists', { name = 'later', isFirst = true } = {}) {
  const file = goodObject(kind, ID, 'Mark 1');
  let at = file;
  for (const key of path) at = at[key];
  const all = { ...at }, value = '@here@';
  for (const key of Object.keys(at)) delete at[key];
  Object.assign(at, isFirst ? { [name]: value, ...all } : { ...all, [name]: value });
  return JSON.stringify(file).replace(`"${value}"`, () => SHAPES[shape](levels - path.length - 1));
}
const PLACES = kind => (isDraft(kind) ? [[], ['source']] : [[], [THING[kind]], ...(kind === 'companion' ? [['source'], ['design', 'body'], ['source', 'front']] : [])]);
// What each reader says of it, in one word: its problem, or "locked" or "whole".
const word = ({ problem, locked }) => problem ?? (locked ? 'locked' : 'whole');
// isTwice: the file itself has a field twice. Such a file never gets in; readMade, which only sees what got in, takes the last one.
function readings(text, isTwice) {
  const all = { kept: readKept(text), 'kept, with its source': readKept(text, { source: true }), 'kept, under its id': readKept(text, { id: ID }), 'kept, under its id with its source': readKept(text, { id: ID, source: true }) };
  if (!isTwice && (readKept(text).kind === 'companion' || text.includes('"format":"companion",'))) Object.assign(all, { made: readMade(text), 'made, with its source': readMade(text, { source: true, id: ID }) });
  return Object.fromEntries(Object.entries(all).map(([who, answer]) => [who, word(answer)]));
}
// What all of them say; it's an error when they don't agree. (readMade has no word of its own for a whole file that can't be used: it calls that damaged.)
function verdict(text, what, isTwice = false) {
  const all = readings(text, isTwice), isRefused = all.kept === 'refused', words = new Set(Object.entries(all).map(([who, says]) => (isRefused && who.startsWith('made') && says === 'damaged' ? 'refused' : says)));
  assert.equal(words.size, 1, `${what}: ${JSON.stringify(all)}`);
  return [...words][0];
}

test('nothing we write comes near the limit, and each of our files is read alike by everybody', () => {
  for (const kind of KINDS) assert.equal(verdict(good(kind, ID, 'Mark 1'), kind), 'whole');
  for (const kind of DRAFT_KINDS) assert.equal(word(readDraft(good(kind, ID, 'Mark 1'))), 'whole');
});

test('at every depth, in every place and of every shape: all readers say the same, readable up to 64 levels and damaged beyond', () => {
  for (const kind of [...KINDS, ...DRAFT_KINDS]) for (const path of PLACES(kind)) for (const shape of Object.keys(SHAPES)) for (const isFirst of [true, false]) {
    for (const levels of [8, 20, 40, 60, 62, 63, 64, 65, 66, 67, 70, 100, 500, 5000, 30_000]) {
      const text = nested(kind, path, levels, shape, { isFirst });
      if (text.length > LONGEST) continue;
      const what = `${kind}, ${levels} levels of ${shape} in ${['the file', ...path].join('.')}, ${isFirst ? 'first' : 'last'}`, says = isDraft(kind) ? word(readDraft(text)) : verdict(text, what);
      if (levels > MOST) assert.equal(says, 'damaged', what);
      else assert.ok(says === 'locked' || (path.length && says === 'refused'), `${what}: ${says}`);
    }
  }
});

test('brackets in a text don’t count, and lists side by side aren’t one inside the other', () => {
  for (const kind of KINDS) {
    const text = good(kind, ID, 'Mark 1');
    const brackets = '[{'.repeat(3000);
    for (const written of [brackets, `\\"${brackets}`, `\\\\\\"${brackets}`, `${brackets}\\\\`, `\\u0022${brackets}`]) assert.equal(verdict(withField(text, 'later', `"${written}"`), `${kind}, ${written.slice(0, 8)}`), 'locked');
    assert.equal(verdict(withField(text, 'later', `[${Array(4000).fill('[[{}]]').join()}]`), kind), 'locked');
  }
});

// How a file can say what it is and which version wrote it: the beginning of its text, or its beginning and its end.
const HEADS = {
  'a newer version': f => `"format":"${f}","version":2`, 'a much newer one': f => `"format":"${f}","version":1e3`, 'its version last': f => [`"format":"${f}"`, '"version":2'],
  'a kind nobody knows': () => '"format":"companion-song","version":1',
  'a newer version only inside': f => `"format":"${f}","version":1,"inside":{"version":9}`, 'a version that is a text': f => `"format":"${f}","version":"2"`, 'no version': f => `"format":"${f}"`, 'no kind': () => '"version":9',
  'a version below one': f => `"format":"${f}","version":0`, 'a version between two': f => `"format":"${f}","version":1.5`, 'a version without an end': f => `"format":"${f}","version":1e999`,
};
// The same with two answers in one file.
const TWICE = {
  'two versions, the newer one last': f => [`"version":1,"format":"${f}"`, '"version":7'], 'two versions, the newer one first': f => [`"version":7,"format":"${f}"`, '"version":1'],
  'a second version in other letters': f => [`"format":"${f}","version":1`, '"vers\\u0069on":3'], 'two kinds, the one nobody knows last': f => [`"format":"${f}","version":1`, '"format":"companion-song"'],
};
const headed = (format, head, levels) => { const [first, last = null] = [head(format)].flat(); return `{${first},"later":${deep(levels)}${last ? `,${last}` : ''}}`; };
const FORMATS = ['companion', 'companion-skin', 'companion-animation', 'companion-hat', 'companion-color', 'companion-block', 'companion-object', 'companion-scene'];

test('a newer version’s file stays a newer version’s, however deep it is, and nothing else becomes one by its depth', () => {
  for (const format of [...FORMATS, 'companion-draft']) for (const [name, head] of Object.entries({ ...HEADS, ...TWICE })) {
    const text = levels => headed(format, head, levels), what = `${format}, ${name}`;
    const read = format === 'companion-draft' ? text => { const { problem, locked } = readDraft(text); return problem ?? (locked ? 'newer' : 'whole'); } : text => verdict(text, what, name in TWICE);
    const flat = read(text(3));
    for (const levels of [70, 500, 5000, 100_000]) assert.equal(read(text(levels)), flat === 'newer' ? 'newer' : 'damaged', `${what}, ${levels} levels; without them it is ${flat}`);
  }
});

// ---------- from somebody's file to the next start ----------
const window = async (t, b) => windowOf(t, b.tab());
// What the next start has to find of a file that was taken in.
async function opensAgain(t, b, id, text, what) {
  const now = await everything(b);
  assert.deepEqual([now.lines, now.onPage], [[], []], `${what}: no line for it`);
  assert.deepEqual(now.made.find(([at]) => at === id), [id, text], `${what}: it is there, letter by letter`);
}

for (const kind of KINDS) test(`${kind}: what is taken in, kept beside, put in the place of another or brought back can be opened after the next start, and what isn’t taken leaves nothing`, async t => {
  for (const path of PLACES(kind)) for (const shape of ['lists', 'both']) for (const levels of [10, 63, 64, 65, 66, 200, 5000]) {
    const text = nested(kind, path, levels, shape), what = `${kind}, ${levels} levels of ${shape} in ${['the file', ...path].join('.')}`;
    // Taken in where nothing is.
    const b = browser(), before = new Map(b.values), answer = await (await window(t, b)).made.takeIn(text), isIn = !answer.refused;
    assert.ok(isIn ? levels <= MOST : levels > MOST || path.length, `${what}: ${JSON.stringify(answer)}`);
    if (!isIn) assert.deepEqual([...b.texts()], [...before], `${what}: nothing is left of it`);
    if (levels > MOST) assert.equal(answer.refused.code, 'damaged', what);
    if (isIn) {
      await opensAgain(t, b, ID, text, what);
      // Deleted, and brought back after a start.
      assert.equal((await throwAway(await window(t, b), ID)).refused, undefined, `${what}: deleted`);
      assert.deepEqual((await everything(b)).made, [], `${what}: deleted`);
      assert.equal((await bringBack(await window(t, b), ID)).refused, undefined, `${what}: brought back`);
      await opensAgain(t, b, ID, text, `${what}, brought back`);
    }
    // Where one with its id is already: kept beside it, or in its place.
    for (const way of ['Keep both', 'Replace']) {
      const b = browser(), old = good(kind, ID, 'Old one'), page = await window(t, b);
      assert.equal((await page.made.takeIn(old)).refused, undefined);
      await page.menu.take(fileOf('incoming.json', text));
      const row = page.menu.rows().at(-1), button = row?.buttons.find(one => one.startsWith(way));
      assert.equal(!!row?.buttons.includes('Keep both'), isIn, `${what}: ${row?.text}`);
      // (Not every file can take the place of the one that is there.)
      if (isIn && !button) { assert.equal(way, 'Replace', what); continue; }
      if (button) await page.press(row, button);
      await settled();
      const now = await everything(b), others = now.made.filter(([, one]) => one !== old);
      assert.deepEqual([now.lines, now.onPage], [[], []], `${what}, ${way}: no line`);
      assert.equal(others.length, isIn ? 1 : 0, `${what}, ${way}: it is there`);
      if (isIn) assert.equal(others[0][1].replace(others[0][0], ID), text, `${what}, ${way}`);
      if (way === 'Keep both' || !isIn) assert.ok(now.made.some(([, one]) => one === old), `${what}, ${way}: the old one, too`);
    }
  }
});

test('what an earlier version kept or deleted, and is nested too deeply: it never comes back as something that can’t be opened', async t => {
  for (const kind of [...KINDS, ...DRAFT_KINDS]) for (const path of PLACES(kind)) for (const levels of [65, 5000]) {
    const b = browser(), text = nested(kind, path, levels), what = `${kind}, ${levels} levels in ${['the file', ...path].join('.')}`;
    b.write(keyOf(kind, ID), `-5 1000 ${text}`);
    b.write(`made.${idOf(9)}`, `3 ${good('hat', idOf(9), 'A hat')}`);
    const page = await window(t, b);
    assert.deepEqual((await page.made.deleted()).rows, [], `${what}: nothing that could be brought back`);
    for (const store of [page.kept, page.kept.drafts]) await store.restore(ID, 5).catch(error => assert.equal(typeof error.code, 'string', what));
    await page.made.restore(ID, 5);
    const now = await everything(b);
    assert.deepEqual([now.lines, now.onPage, now.made], [[], [], [[idOf(9), good('hat', idOf(9), 'A hat')]]], what);
  }
});

test('twenty-one of them, one after the other: none is taken in, and the storage is as empty as before', async t => {
  const b = browser(), page = await window(t, b), before = b.sizeOf();
  for (let n = 1; n <= 21; n++) {
    const text = withField(good('companion', idOf(n), `Mark ${n}`), 'later', deep(100_000));
    assert.equal((await page.made.takeIn(text)).refused?.code, 'damaged');
  }
  assert.equal(b.sizeOf(), before);
  assert.deepEqual((await everything(b)).lines, []);
});

// ---------- files with anything in them ----------
function random(seed) {
  let state = seed >>> 0;
  return length => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor(state / 0x100000000 * length); };
}
const HOSTILE = ['null', '-0', '1e999', '-1e308', '9007199254740993', '""', '"\\ud800"', `"${'x'.repeat(9000)}"`, '[]', '{}', '[[]]', 'true', '"my-000000000001"', '"__proto__"',
  '{"toString":1,"valueOf":1}', '[{"toString":null}]', '{"toJSON":1}', '{"__proto__":{"x":1}}', '{"__proto__":null}', '{"constructor":{"prototype":1}}', '{"length":1e9}', '{"length":-1,"0":1}', '{"hasOwnProperty":1}', '{"then":1}',
  deep(30), deep(50), deep(56), deep(58), deep(60), deep(62), deep(64), deep(2000), SHAPES.objects(40), SHAPES.objects(57), SHAPES.both(59), SHAPES.both(63), SHAPES.objects(3000), `[${Array(3000).fill('{}').join()}]`];
const NAMES = ['later', '__proto__', 'constructor', 'toString', 'toJSON', 'length', 'then', 'id', 'name', 'for', 'format', 'version', 'source', 'built', 'skins', 'plays', 'colors', '', ' ', '\u0000'];
// A whole file with one to three things changed in it: a value becomes something else, or a field is added (also a second one of its name).
// isTwice: the file itself has one twice then.
function oddFile(pick, kind) {
  const file = goodObject(kind, ID, 'Mark 1'), raws = [], put = raw => `@${raws.push(raw) - 1}@`, names = Object.keys(file);
  for (let n = 1 + pick(3); n > 0; n--) {
    let at = file, key = null;
    for (let deeper = pick(6); deeper >= 0; deeper--) {
      const keys = Object.keys(at).filter(one => !(typeof at[one] === 'string' && /^@\d+@$/.test(at[one])));
      if (!keys.length) break;
      key = keys[pick(keys.length)];
      if (!deeper || typeof at[key] !== 'object' || at[key] === null) break;
      at = at[key]; key = null;
    }
    const raw = HOSTILE[pick(HOSTILE.length)];
    if (key !== null && pick(3)) at[key] = put(raw);
    else if (Array.isArray(at)) at.splice(pick(at.length + 1), 0, put(raw));
    else {
      const name = NAMES[pick(NAMES.length)];
      at[`@@${put(JSON.stringify(name))}`] = put(raw);
      if (at === file) names.push(name);
    }
  }
  return { text: JSON.stringify(file).replace(/"(?:@@)?@(\d+)@"/g, (_, n) => raws[n]), isTwice: new Set(names).size < names.length };
}
const RUNS = Number(process.env.READ_RUNS) || 1500, SEEDS = process.env.READ_SEED ? [Number(process.env.READ_SEED)] : Array.from({ length: RUNS }, (_, n) => n + 1);
const says = async (promise, what) => { const answer = await promise.catch(error => assert.fail(`${what}: it ends with ${error?.stack ?? error}`)); return answer; };

test('files with anything in them: no reader fails, and all of them say the same', () => {
  const found = {};
  for (const seed of SEEDS) {
    const pick = random(seed), kinds = [...KINDS, ...DRAFT_KINDS], kind = kinds[pick(kinds.length)], { text, isTwice } = oddFile(pick, kind), what = `READ_SEED=${seed}, ${kind}`;
    let one;
    try {
      one = isDraft(kind) ? word(readDraft(text)) : verdict(text, what, isTwice);
      const file = JSON.parse(text), again = JSON.parse(text);
      if (one !== 'damaged') {
        // Whatever a file that is read can hold goes through all that reads and writes it.
        for (const [part, twin] of [[file, again], ...['design', 'source', 'skin', 'play', 'hat'].map(name => [file[name], again[name]])]) {
          cleanSource(part);
          if (part === undefined || part === null) continue;
          assert.equal(same(part, twin), true, `${what}: the same as itself`);
          markOf(part);
          if (typeof part === 'object') inOrder(part);
        }
        const { design, source } = readKept(text, { source: true });
        if (design) writeMade({ design, source });
      }
    } catch (error) { throw failedAt(what, error); }
    found[one] = (found[one] ?? 0) + 1;
  }
  if (SEEDS.length > 100) for (const [kind, least] of Object.entries({ locked: 6, refused: 6, damaged: 6, whole: 1 })) assert.ok(found[kind] >= least, `there are such: ${JSON.stringify(found)}`);
});

// Says no to it when somebody opens it, and says the same when it already lies in the storage at the start.
async function isRefusedAlike(text, what) {
  const page = await windowOf(null, browser().tab()), answer = await says(page.made.takeIn(text), what);
  page.stop();
  if (!answer.refused) return false;
  const b = browser();
  b.write(`made.${ID}`, `3 ${text}`);
  const next = await windowOf(null, b.tab()), trouble = await troubleIn(next.kept);
  next.stop();
  assert.deepEqual(trouble.map(({ key, problem }) => [key, problem]), [[`made.${ID}`, answer.refused.code]], `${what}: a line, and it says the same`);
  assert.equal(b.values.get(`made.${ID}`).endsWith(text), true, `${what}: its text stays`);
  return true;
}

test('what a page doesn’t take in, the next start can’t open either, and both say the same of it', async () => {
  for (const format of FORMATS) for (const [name, head] of Object.entries({ ...HEADS, ...TWICE })) for (const levels of [3, 70, 5000]) {
    assert.equal(await isRefusedAlike(headed(format, head, levels), `${format}, ${name}, ${levels} levels`), true, `${format}, ${name}, ${levels} levels`);
  }
  let refused = 0;
  for (const seed of SEEDS.slice(0, Math.ceil(SEEDS.length / 3))) {
    const pick = random(seed + 55_000), kind = KINDS[pick(KINDS.length)];
    refused += await isRefusedAlike(oddFile(pick, kind).text, `READ_SEED=${seed}, ${kind}`);
  }
  if (SEEDS.length > 100) assert.ok(refused > 20, `some were refused: ${refused}`);
});

// A whole file with one of its fields twice: a second value before or behind the right one.
function doubled(kind, path, name, value, isFirst) {
  const file = goodObject(kind, ID, 'Mark 1'), key = '@twice@';
  let at = file;
  for (const step of path) at = at[step];
  const all = { ...at };
  for (const one of Object.keys(at)) delete at[one];
  Object.assign(at, isFirst ? { [key]: 0, ...all } : { ...all, [key]: 0 });
  return JSON.stringify(file).replace(`"${key}":0`, () => `${JSON.stringify(name)}:${value ?? JSON.stringify(all[name])}`);
}
for (const kind of [...KINDS, ...DRAFT_KINDS]) test(`${kind}: with a field twice in it, whatever gets in can be opened after the next start, and what can’t be opened doesn’t get in`, async () => {
  const seen = { in: 0, out: 0 };
  for (const path of isDraft(kind) ? [[], ['source']] : [[], [THING[kind]], ...(kind === 'companion' ? [['source'], ['design', 'body']] : [])]) {
    let at = goodObject(kind, ID, 'Mark 1');
    for (const step of path) at = at[step];
    // (The same value again, another one, none, and one that is too deep.)
    for (const name of Object.keys(at)) for (const value of [null, '"another"', '7', 'null', deep(3), deep(5000)]) for (const isFirst of [true, false]) {
      const text = doubled(kind, path, name, value, isFirst), what = `${kind}, ${['the file', ...path].join('.')}: ${name} twice, ${String(value).slice(0, 12)} ${isFirst ? 'first' : 'last'}`;
      assert.equal(text.split(`${JSON.stringify(name)}:`).length > 2, true, what);
      // Somebody hands a file on, and a drawing is written by the page's store. (That one looks at a drawing, but not at a file: whoever takes it in did.)
      const b = browser(), before = [...b.values], page = await windowOf(null, b.tab());
      const answer = await says(isDraft(kind) ? page.kept.drafts.save(ID, text, 0).then(() => ({ id: ID }), ({ code }) => ({ refused: { code } })) : page.made.takeIn(text), what);
      page.stop();
      if (answer.refused) {
        seen.out++;
        assert.deepEqual([...b.values], before, `${what}: ${answer.refused.code}, and nothing is left of it`);
        if (!isDraft(kind)) assert.equal(await isRefusedAlike(text, what), true, what);
        continue;
      }
      seen.in++;
      const now = await everything(b), found = isDraft(kind) ? now.drafts : now.made;
      assert.deepEqual([now.lines, now.onPage, found.map(([id]) => id)], [[], [], [answer.id]], `${what}: it can be opened`);
    }
  }
  assert.ok(seen.in && seen.out, `some got in, some didn’t: ${JSON.stringify(seen)}`);
});

test('files with anything in them: what is taken in can be opened, renamed, deleted and brought back, and is there after the next start; what isn’t leaves nothing', async t => {
  let taken = 0;
  for (const seed of SEEDS.slice(0, Math.ceil(SEEDS.length / 3))) {
    const pick = random(seed + 77_000), kind = KINDS[pick(KINDS.length)], { text } = oddFile(pick, kind), what = `READ_SEED=${seed}, ${kind}`, b = browser(), before = [...b.values], page = await windowOf(null, b.tab());
    const answer = await says(page.made.takeIn(text), what);
    if (answer.refused) assert.deepEqual([...b.values], before, `${what}: ${answer.refused.code}, and nothing is left of it`);
    else {
      taken++;
      const { id } = answer;
      await opensAgain(t, b, id, b.texts().get(`made.${id}`), what);
      const next = await windowOf(null, b.tab());
      await says(Promise.resolve(next.made.nameOf(id)), what);
      await says(next.made.saveFile(id, rowOf(next, id)), what);
      if (kind === 'companion') { await says(next.drafts.open(id), what); await says(next.made.change(id, { name: 'Another name' }), what); }
      const kept = b.texts().get(`made.${id}`), gone = await says(throwAway(next, id), what);
      assert.equal(gone.refused, undefined, `${what}: deleted`);
      assert.equal((await says(bringBack(next, id), what)).refused, undefined, `${what}: brought back`);
      await opensAgain(t, b, id, kept, `${what}, brought back`);
      next.stop();
    }
    page.stop();
  }
  if (SEEDS.length > 100) assert.ok(taken > 20, `some were taken in: ${taken}`);
});

test('drawings with anything in them that lie in the storage: a page opens with them, reads the others beside them, and opens none it can’t', async () => {
  for (const seed of SEEDS.slice(0, Math.ceil(SEEDS.length / 5))) {
    const pick = random(seed + 99_000), kind = DRAFT_KINDS[pick(DRAFT_KINDS.length)], { text } = oddFile(pick, kind), what = `READ_SEED=${seed}, ${kind}`, b = browser();
    b.write(`draft.${ID}`, `4 ${text}`);
    b.write(`draft.${idOf(2)}`, `5 ${good('drawing draft', idOf(2), 'Beside it')}`);
    const page = await says(windowOf(null, b.tab()), what), { problem, locked } = readDraft(text);
    if (kind === 'drawing draft') { const opened = await says(page.drafts.open(ID), what); if (!problem && locked) assert.ok(opened.refused, `${what}: it isn’t ours to open`); }
    assert.equal((await says(page.drafts.open(idOf(2)), what)).name, 'Beside it', what);
    page.stop();
    const now = await everything(b);
    assert.equal([...b.values.values()].some(entry => entry.includes(text)), true, `${what}: its text is still there`);
    assert.deepEqual([now.lines.length, now.drafts.length], problem || locked ? [1, 1] : [0, 2], `${what}: ${problem ?? (locked ? 'locked' : 'whole')}`);
  }
});
