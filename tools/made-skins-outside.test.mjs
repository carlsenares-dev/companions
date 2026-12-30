import { pretendRuntime } from './lib/pretend-runtime.mjs';
import { earlierApp } from './lib/earlier-app.mjs';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import test from 'node:test';
import { atRest } from '../engine/at-rest.js';
import { cleanDesign } from '../engine/design-check.js';
import { isTooLong, markOf, readDraft, readKept, readMade, writeDraft, writeMade } from '../engine/made-file.js';
import { PAINT_LETTERS } from '../engine/made-source.js';
import { cleanOwnSkin } from '../engine/own-file.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { openColoring } from '../maker/coloring.js';
import { createMade } from '../maker/companions.js';
import { createDrafts } from '../maker/drafts.js';
import { createFigures } from '../maker/editor/figure.js';
import { build } from '../maker/plans/free.js';
import { hasRoom } from '../maker/room.js';
import * as draw from '../maker/source.js';
import { createKept } from '../preview/kept.js';

const madeId = 'my-000000000001';
const skinId = 'my-000000000002';
const idAt = number => `my-${String(number).padStart(12, '0')}`;
const name = 'Été 東京';
const rose = '#e83c70', blue = '#385ee3', grass = '#429951', yellow = '#efbe51';
const baseColors = { A: '#876048', B: '#4f5269', C: '#f1ead8' };
const noPart = { how: 'none' };
const limit = 262144;
const bytes = text => Buffer.byteLength(text, 'utf8');
const read = text => readMade(text, { id: madeId, source: true });
const inSource = { inFile: false };
const turn = () => new Promise(resolve => setImmediate(resolve));

const front = [
  '............',
  '............',
  '...ABABAB...',
  '..AABBAABB..',
  '..AABBAABB..',
  '..BBAABBAA..',
  '..BBAABBAA..',
  '..AABBAABB..',
  '..AABBAABB..',
  '...BABABA...',
  '............',
  '............',
];

function sourceOf(art = front, { side = art, colors = baseColors, kind = 'noLegs' } = {}) {
  const view = rows => ({ art: rows, eyes: noPart, arms: noPart, legs: noPart, hanging: noPart });
  const source = draw.cleanSource({
    plan: 'free', by: 1, kind, colors, front: view(art),
    side: side ? { from: 'drawn', ...view(side) } : { from: 'front' },
  });
  assert.ok(source, 'the drawing can be opened');
  return source;
}

function built(source, title = name) {
  const answer = build(source, { name: title });
  assert.ok(answer.design, `the drawing can be used (${answer.problem ?? 'no design'})`);
  return answer;
}

function checked(design) {
  const { notes } = cleanDesign(design, { made: true });
  assert.deepEqual(notes, [], 'the engine accepts every field of the design');
}

function colored(source, id = skinId, title = 'Néon 🐾', { both = true, pattern = false } = {}) {
  const { design } = built(source);
  const editor = openColoring({ ...design, id: madeId }, { id, name: title });
  for (const { key: view, on } of editor.drawings().filter(one => one.key === 'front' || both && one.key === 'side')) {
    if (!pattern) {
      const row = on.findIndex(line => /[^.]/.test(line));
      assert.ok(editor.paint(view, [[on[row].search(/[^.]/), row]], view === 'front' ? rose : blue));
      continue;
    }
    const strokes = [[], []];
    for (const [row, line] of on.entries()) {
      for (const [col, ch] of [...line].entries()) {
        if (ch !== '.' && (row + col) % 2 === 0) strokes[row % 2].push([col, row]);
      }
    }
    for (const [index, squares] of strokes.entries()) {
      if (squares.length) editor.paint(view, squares, index ? blue : rose);
    }
  }
  const skin = editor.result();
  assert.ok(!skin.problem, skin.problem);
  assert.deepEqual(cleanOwnSkin(skin, inSource), { skin, left: false });
  return skin;
}

function withSkin(source = sourceOf(), options) {
  return draw.addSkin(source, colored(source, skinId, undefined, options));
}

// (With a design of its own it's somebody's file: it doesn't say what its build gave.)
function companion(source, title = name, design = null) {
  return writeMade({ source, design: { ...(design ?? built(source, title).design), id: madeId }, built: !design });
}

const draft = (source, title = name, was = null) => writeDraft({ name: title, source, was });
const skinOf = design => design.skins?.[skinId];

function altered(source, alter) {
  const changed = structuredClone(source);
  alter(changed.skins[0], changed);
  return changed;
}

function expectLock(source, changed, label) {
  const text = companion(changed, name, built(source).design);
  const got = read(text), kept = readKept(text, { id: madeId, source: true });
  assert.ok(got.design && got.locked, `${label}: companion file must lock`);
  assert.ok(kept.design && kept.locked, `${label}: menu reader must lock`);
  assert.equal(readDraft(draft(changed)).locked, true, `${label}: draft must lock`);
}

test('A companion and its draft keep the same text through reading and saving again.', () => {
  let source = withSkin();
  source = draw.addSkin(source, colored(source, idAt(3), '二色'));
  const text = companion(source), got = read(text);
  assert.ok(!got.locked && !got.problem);
  assert.equal(writeMade(got), text);
  assert.deepEqual(got.source.skins, source.skins);
  const working = draft(source, name, markOf(source)), opened = readDraft(working);
  assert.ok(!opened.locked && !opened.problem);
  assert.equal(writeDraft(opened), working);
  assert.deepEqual(opened.source.skins, source.skins);
});

test('A drawing saved before it had any skins still opens and saves as it was.', () => {
  const source = sourceOf(), text = companion(source), got = read(text);
  assert.ok(!got.locked && !got.problem);
  assert.equal(got.source.skins, undefined);
  assert.equal(writeMade(got), text);
});

test('Twelve skins can be saved but a thirteenth or a list of the wrong type locks a stranger’s file.', () => {
  const one = withSkin();
  const skins = Array.from({ length: 12 }, (_, n) => ({ ...one.skins[0], id: idAt(n + 2) }));
  const full = { ...one, skins };
  const got = read(companion(full));
  assert.ok(!got.locked && !got.problem);
  assert.equal(got.source.skins.length, 12);
  assert.equal(Object.keys(got.design.skins).length, 12);
  const extra = { ...skins[0], id: idAt(14) };
  assert.strictEqual(draw.addSkin(full, extra), full);
  for (const value of [[...skins, extra], null, {}, 'skins']) {
    expectLock(one, { ...one, skins: value }, 'invalid skin list');
  }
});

test('A skin with a short, long, malformed, or non-text identifier locks a stranger’s file.', () => {
  const source = withSkin();
  assert.equal(cleanOwnSkin(source.skins[0], inSource)?.left, false);
  for (const value of ['my-00000000000', 'my-0000000000000', 'my-00000000000A', 'original', 1, null]) {
    expectLock(source, altered(source, skin => { skin.id = value; }), `skin id ${JSON.stringify(value)}`);
  }
});

test('A second skin with the same identifier cannot silently replace the first.', () => {
  const source = withSkin(), copy = { ...source.skins[0], name: 'Other' };
  assert.strictEqual(draw.addSkin(source, copy), source);
  expectLock(source, { ...source, skins: [...source.skins, copy] }, 'duplicate skin id');
});

test('Twenty-four visible characters fit a skin name and a repaired name locks the original file.', () => {
  const source = withSkin(), title = '👩‍🎨'.repeat(24);
  const accepted = altered(source, skin => { skin.name = title; });
  assert.equal(read(companion(accepted)).source.skins[0].name, title);
  for (const value of [title + 'é', '', 24, ['Sunset']]) {
    const changed = altered(source, skin => { skin.name = value; });
    const cleaned = cleanOwnSkin(changed.skins[0], inSource);
    if (value === title + 'é') assert.equal(cleaned?.skin.name, title);
    if (value === '') assert.equal(cleaned?.skin.name, 'Unnamed');
    expectLock(source, changed, 'repaired skin label');
  }
});

test('A made skin locks the file if it claims to start from another skin.', () => {
  const source = withSkin(), skin = source.skins[0];
  assert.equal(cleanOwnSkin(skin, inSource)?.left, false);
  for (const value of ['original', skinId, '', 'x'.repeat(256), 1, null]) {
    expectLock(source, altered(source, entry => { entry.from = value; }), `from ${JSON.stringify(value)}`);
  }
});

test('A made skin locks the file if it claims to be for any companion outside its own file.', () => {
  const source = withSkin();
  for (const value of ['a' + 'z'.repeat(23), 'a' + 'z'.repeat(24), madeId, 1, null]) {
    expectLock(source, altered(source, skin => { skin.for = value; }), `for ${JSON.stringify(value)}`);
  }
});

test('A separate skin file accepts a 24-character companion name and refuses a longer or wrongly typed one.', () => {
  const skin = withSkin().skins[0];
  const readFor = value => readKept(JSON.stringify({ format: 'companion-skin', version: 1, for: value, skin }));
  assert.ok(!readFor('a' + 'z'.repeat(23)).problem);
  for (const value of ['a' + 'z'.repeat(24), madeId, '', 24, ['ghost']]) {
    assert.ok(readFor(value).problem, `invalid companion name ${JSON.stringify(value)}`);
  }
});

test('A stranger can keep 64 paint letters but adding a 65th or giving a letter the wrong value locks the file.', () => {
  const source = withSkin();
  const inks = Object.fromEntries([...PAINT_LETTERS].map((letter, n) => [letter, `#${(0x230000 + n).toString(16)}`]));
  assert.equal(Object.keys(inks).length, 64);
  const full = altered(source, skin => { skin.inks = inks; });
  assert.equal(cleanOwnSkin(full.skins[0], inSource)?.left, false);
  const extra = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ÀéΩЖ'].find(letter => !Object.hasOwn(inks, letter));
  assert.ok(extra);
  for (const value of [{ ...inks, [extra]: grass }, { ...inks, [PAINT_LETTERS[0]]: 3 }, { ...inks, [PAINT_LETTERS[0]]: '#12345678' }, []]) {
    expectLock(source, altered(full, skin => { skin.inks = value; }), 'invalid inks');
  }
});

test('A letter can name a translucent original color but a person’s new color must be solid and belong to the drawing.', () => {
  const source = withSkin();
  const accepted = altered(source, skin => { skin.palette.A = '#11223380'; skin.colors.A = grass; });
  assert.equal(cleanOwnSkin(accepted.skins[0], inSource)?.left, false);
  for (const alter of [
    skin => { skin.palette.A = false; },
    skin => { skin.palette.AA = grass; },
    skin => { skin.palette = []; },
    skin => { skin.colors.A = '#11223380'; },
    skin => { skin.colors.A = 1; },
    skin => { skin.colors.Z = grass; },
    skin => { skin.colors = []; },
  ]) expectLock(source, altered(source, alter), 'invalid color or palette');
});

test('A palette with 256 distinct letters can be kept and a 257th locks a stranger’s file.', () => {
  const source = withSkin(), kept = source.skins[0];
  const letters = new Set(Object.keys(kept.palette).filter(letter => letter.length === 1));
  for (let code = 33; code < 0x400 && letters.size <= 256; code++) {
    const letter = String.fromCharCode(code);
    if (letters.has(letter) || Object.hasOwn(kept.palette, letter)) continue;
    const palette = { ...kept.palette, [letter]: grass };
    if (cleanOwnSkin({ ...kept, palette }, inSource)?.left === false) letters.add(letter);
  }
  assert.equal(letters.size, 257, 'there are at least 257 individually valid palette letters');
  const extra = [...letters].at(-1);
  const full = altered(source, skin => {
    for (const letter of [...letters].slice(0, 256)) skin.palette[letter] ??= grass;
  });
  assert.equal(cleanOwnSkin(full.skins[0], inSource)?.left, false);
  expectLock(source, altered(full, skin => { skin.palette[extra] = grass; }), '257 palette letters');
});

for (const word of ['__proto__', 'constructor', 'toString']) {
  test(`A stranger’s ${word} can be text on a label but cannot act as a letter or drawing key.`, () => {
    const source = withSkin();
    for (const field of ['palette', 'colors', 'inks', 'drawings']) {
      const value = field === 'drawings' ? { on: ['A'], plain: true } : grass;
      const changed = altered(source, skin => {
        Object.defineProperty(skin[field], word, { value, enumerable: true });
      });
      const cleaned = cleanOwnSkin(changed.skins[0], inSource);
      assert.ok(!cleaned || cleaned.left && !Object.hasOwn(cleaned.skin[field], word), field);
      expectLock(source, changed, `${word} in ${field}`);
    }
    const literal = draw.renameSkin(source, skinId, word);
    assert.equal(literal.skins[0].name, word);
    assert.equal(read(companion(literal)).source.skins[0].name, word);
  });
}

test('A 48-by-48 old drawing fits but an overlong, ragged, or wrongly typed row locks the file.', () => {
  const source = withSkin(), rows = Array(48).fill('A'.repeat(48));
  const saved = altered(source, skin => { skin.drawings['front.old'] = { on: rows, plain: true }; });
  assert.equal(cleanOwnSkin(saved.skins[0], inSource)?.left, false);
  for (const value of [[...rows, rows[0]], ['A'.repeat(49)], ['AA', 'A'], [48], 'A']) {
    expectLock(source, altered(saved, skin => { skin.drawings['front.old'].on = value; }), 'invalid drawing rows');
  }
});

test('A skin can keep 160 drawings but one more locks the file even when none of the extras is worn.', () => {
  const source = withSkin(), count = Object.keys(source.skins[0].drawings).length;
  const full = altered(source, skin => {
    for (let n = count; n < 160; n++) skin.drawings[`front.old${n}`] = { on: ['A'], plain: true };
  });
  assert.equal(cleanOwnSkin(full.skins[0], inSource)?.left, false);
  expectLock(source, altered(full, skin => { skin.drawings['front.extra'] = { on: ['A'], plain: true }; }), '161 drawings');
});

test('A skin can keep 100,000 old squares but a single square more locks the file.', () => {
  const source = withSkin();
  const full = altered(source, skin => {
    skin.drawings = { front: { on: ['A'], plain: true } };
    const rows = Array(48).fill('A'.repeat(48));
    for (let n = 0; n < 43; n++) skin.drawings[`front.old${n}`] = { on: rows, plain: true };
    skin.drawings['front.last'] = { on: Array(19).fill('A'.repeat(48)), plain: true };
    skin.drawings['front.end'] = { on: ['A'.repeat(15)], plain: true };
  });
  assert.equal(cleanOwnSkin(full.skins[0], inSource)?.left, false);
  expectLock(source, altered(full, skin => { skin.drawings['front.end'].on = ['A'.repeat(16)]; }), '100,001 old squares');
});

test('A stranger’s paint cannot spill onto empty squares, refer to absent ink, or be both painted and plain.', () => {
  const source = withSkin(), ink = Object.keys(source.skins[0].inks)[0];
  for (const value of [
    { on: ['A.'], ink: ['.' + ink] }, { on: ['AA'], ink: ['?A'] }, { on: ['AA'], ink: [ink] },
    { on: ['A'], ink: [ink], plain: true }, { on: ['A'], plain: 1 }, { on: ['A'], ink: true },
  ]) expectLock(source, altered(source, skin => { skin.drawings['front.old'] = value; }), 'invalid ink grid');
});

test('One wrong skin among good ones or one future field in a skin locks the whole file.', () => {
  const source = withSkin(), good = { ...source.skins[0], id: idAt(3) };
  for (const bad of [null, 3, { ...good, future: { shade: 'lilac' } }]) {
    expectLock(source, { ...source, skins: [...source.skins, bad] }, 'one unknown entry');
  }
});

async function hostPage(t, { text, working, make = createMade } = {}) {
  const host = createKept({ setOnScreen() {} }), writes = [], requests = [];
  if (text) await host.save(madeId, text, 0);
  // A file placed on disk by a different version need not pass the host's save checks.
  const seededDraft = working && { id: madeId, rev: 1, text: working };
  function observe(store, label) {
    return {
      ...store,
      ...Object.fromEntries(['save', 'remove', 'restore'].map(method => [method, async (...args) => {
        writes.push(`${label}.${method}`);
        requests.push({ label, method, id: args[0] });
        if (label === 'draft' && seededDraft && args[0] === madeId) throw { code: 'newer', now: seededDraft };
        return store[method](...args);
      }])),
    };
  }
  const draftHost = observe(host.drafts, 'draft');
  if (seededDraft) draftHost.list = async () => {
    const snapshot = await host.drafts.list();
    return { ...snapshot, rev: Math.max(snapshot.rev, seededDraft.rev), files: [seededDraft, ...snapshot.files] };
  };
  const port = { ...observe(host, 'companion'), drafts: draftHost };
  const runtime = pretendRuntime();
  port.setOnScreen = async (id, on) => runtime.setOnScreen(id, on);
  const made = make({ runtime, host: port });
  const drafts = make === createMade ? createDrafts({ host: port, made }) : null;
  t.after(() => drafts?.stop());
  await Promise.all([made.ready, drafts?.ready]);
  await turn();
  const stored = async () => (await host.list()).files.find(entry => entry.id === madeId)?.text;
  const storedDraft = async () => (await draftHost.list()).files.find(entry => entry.id === madeId)?.text;
  return { made, drafts, writes, requests, stored, storedDraft };
}

const futureFile = source => companion(
  altered(source, skin => { skin.future = { colors: ['é'], version: 2 }; }), name, built(source).design,
);

test('A future skin field stays in the exact bytes that the menu exports and blocks a rename.', async t => {
  const text = futureFile(withSkin());
  const { made, writes, stored } = await hostPage(t, { text });
  assert.equal(made.get(madeId)?.locked, true);
  assert.ok((await made.change(madeId, { name: 'Different' })).refused);
  assert.equal((await made.saveFile(madeId)).text, text);
  assert.equal(await stored(), text);
  assert.deepEqual(writes, []);
});

test('Pressing Use on a locked companion cannot overwrite it with a drawing that lacks its future skin field.', async t => {
  const source = withSkin(), text = futureFile(source);
  const { drafts, stored } = await hostPage(t, { text });
  assert.ok((await drafts.open(madeId)).refused);
  const answer = await drafts.use(madeId, { design: built(source).design, source, name });
  assert.ok(answer.refused || answer.id !== madeId);
  assert.equal(await stored(), text);
});

test('A locked draft cannot be opened, discarded, or replaced by a stroke that lacks the unknown field.', async t => {
  const source = withSkin();
  const working = draft(altered(source, skin => { skin.future = true; }));
  const { drafts, requests, storedDraft } = await hostPage(t, { working });
  assert.ok((await drafts.open(madeId)).refused);
  assert.ok((await drafts.discard(madeId)).refused);
  const keeping = drafts.keep(madeId, source, name);
  await drafts.flush();
  const answer = await keeping;
  assert.ok(answer.refused || answer.became === 'as-new' && answer.id !== madeId);
  assert.equal(await storedDraft(), working);
  assert.deepEqual(requests.filter(call => call.label === 'draft' && call.id === madeId), []);
});

test('Undo of deletion brings back a locked companion with all its original bytes.', async t => {
  const text = futureFile(withSkin());
  const { made, drafts, writes, stored } = await hostPage(t, { text });
  assert.equal((await drafts.remove(madeId)).id, madeId);
  assert.equal(await stored(), undefined);
  assert.equal((await drafts.restore(madeId)).id, madeId);
  assert.equal(await stored(), text);
  assert.equal((await made.saveFile(madeId)).text, text);
  assert.deepEqual(writes.filter(call => call.endsWith('.save')), []);
});

// EARLIER=<a commit from before skins like these>: which version that is. Without it these are left out.
async function historicalApp(t) {
  const app = process.env.EARLIER ? await earlierApp(process.env.EARLIER, ['engine/made-file.js', 'maker/companions.js']) : null;
  if (!app) return null;
  t.after(app.close);
  return { ...(await app.load('engine/made-file.js')), ...(await app.load('maker/companions.js')) };
}

test('An older app leaves the locked file intact and this app exports every skin in its original bytes.', async t => {
  let source = withSkin();
  source = draw.addSkin(source, colored(source, idAt(3), 'Ciel'));
  const text = companion(source), previous = await historicalApp(t);
  if (!previous) return t.skip('name an earlier version with EARLIER');
  const old = previous.readMade(text, { id: madeId, source: true });
  assert.ok(old.design && old.locked);
  assert.equal(old.source?.skins, undefined);
  const { made, writes, stored } = await hostPage(t, { text, make: previous.createMade });
  assert.equal(made.get(madeId)?.locked, true);
  assert.ok((await made.change(madeId, { name: 'Changed' })).refused);
  assert.deepEqual(writes, []);
  const unchanged = await stored();
  assert.equal(unchanged, text);
  const current = await hostPage(t, { text: unchanged });
  const exported = await current.made.saveFile(madeId);
  assert.equal(exported.text, text);
  const after = read(exported.text);
  assert.equal(after.locked, undefined);
  assert.deepEqual(after.source.skins, source.skins);
  assert.deepEqual(Object.keys(after.design.skins).sort(), [skinId, idAt(3)]);
});

for (const what of ['gone', 'other']) {
  test(`Opening a drawing whose companion has ${what === 'gone' ? 'a skin that isn\'t in it' : 'another name for a skin'} writes nothing, and using it ${what === 'gone' ? 'leaves that one as it is and names the skin' : 'changes it in place'}.`, async t => {
    const source = withSkin(), { design } = built(source);
    const changed = what === 'gone' ? sourceOf() : draw.renameSkin(source, skinId, 'Other name');
    const text = companion(changed, name, design);
    const { drafts, writes, stored } = await hostPage(t, { text });
    const opened = await drafts.open(madeId);
    assert.ok(!opened.refused);
    assert.equal(await stored(), text);
    assert.deepEqual(writes, []);
    const next = draw.paint(opened.source, 'front', [[2, 2]], '#1fa3a0'), answer = await drafts.use(madeId, { design: built(next).design, source: next, name }), { label } = design.skins[skinId];
    assert.deepEqual([answer.became, answer.text?.includes(`(${label})`)], what === 'gone' ? ['as-new', true] : ['kept', undefined]);
    if (what === 'gone') assert.equal(await stored(), text);
  });
}

test('Keeping both companions gives the copy its own identifier and keeps the identifiers of its skins.', async t => {
  const source = withSkin(), text = companion(source);
  const { made, stored } = await hostPage(t, { text });
  const otherSource = draw.renameSkin(source, skinId, 'Other name');
  const copy = await made.takeIn(companion(otherSource), { how: 'both' });
  assert.ok(copy.id && copy.id !== madeId && !copy.refused);
  const saved = await made.saveFile(copy.id);
  const other = readMade(saved.text, { id: copy.id, source: true });
  assert.deepEqual(other.source?.skins, otherSource.skins);
  assert.equal(await stored(), text);
});

function sized(write, wanted) {
  const original = withSkin();
  const make = wideCount => {
    const skins = Array.from({ length: 3 }, (_, n) => {
      const skin = structuredClone(original.skins[0]);
      skin.id = idAt(n + 2);
      skin.palette['À'] = '#496079';
      for (let drawing = 0; drawing < 24; drawing++) {
        const on = Array.from({ length: 48 }, () => {
          const wide = Math.min(48, wideCount);
          wideCount -= wide;
          return 'À'.repeat(wide) + 'A'.repeat(48 - wide);
        });
        skin.drawings[`front.old${drawing}`] = { on, plain: true };
      }
      return skin;
    });
    return { ...original, skins };
  };
  const base = make(0);
  const extra = wanted - bytes(write(base));
  assert.ok(extra > 0 && extra < 3 * 24 * 48 * 48);
  const source = make(extra);
  assert.equal(bytes(write(source)), wanted, 'the fixture differs by exactly the requested number of UTF-8 bytes');
  assert.ok(source.skins.every(skin => cleanOwnSkin(skin, inSource)?.left === false));
  return source;
}

test('The companion writer and room check agree one byte below, at, and one byte above the UTF-8 limit.', () => {
  for (const offset of [-1, 0, 1]) {
    const source = sized(companion, limit + offset), text = companion(source);
    assert.ok(text.length < limit);
    assert.equal(isTooLong(text), offset > 0);
    assert.equal(isTooLong(draft(source)), false);
    assert.equal(hasRoom(source, name, sourceOf()), offset <= 0, `companion at ${offset} bytes from the limit`);
    assert.equal(Boolean(readKept(text, { id: madeId, source: true }).problem), offset > 0);
  }
});

test('The draft writer counts the last UTF-8 byte and room requires both files to fit.', () => {
  for (const offset of [-1, 0, 1]) {
    const source = sized(draft, limit + offset), text = draft(source);
    assert.ok(text.length < limit);
    assert.equal(isTooLong(text), offset > 0);
    const full = isTooLong(companion(source));
    assert.equal(hasRoom(source, name, sourceOf()), !full && offset <= 0, `draft at ${offset} bytes from the limit`);
    assert.equal(!!readDraft(text).locked, offset > 0, `a draft at ${offset} bytes from the limit is locked`);
  }
});

test('A skin edit with no room leaves the drawing, its skins, and Undo exactly as they were.', () => {
  const source = sized(companion, limit), history = draw.createHistory(source);
  const before = companion(source), next = draw.renameSkin(source, skinId, 'Néon 🐾!');
  assert.notStrictEqual(next, source);
  assert.equal(bytes(companion(next)), limit + 2);
  assert.equal(hasRoom(next, name, source), false);
  if (hasRoom(next, name, source)) history.push(next);
  assert.strictEqual(history.now(), source);
  history.undo();
  assert.strictEqual(history.now(), source);
  assert.equal(companion(history.now()), before);
});

test('A skin edit that makes an already oversized file smaller can go ahead before it fits.', () => {
  const source = sized(companion, limit + 5), next = draw.renameSkin(source, skinId, 'Néon 🐾');
  const shorter = draw.renameSkin(next, skinId, 'Néon🐾');
  assert.equal(bytes(companion(shorter)), limit + 3);
  assert.equal(isTooLong(companion(shorter)), true);
  assert.equal(hasRoom(shorter, name, source), true);
});

function paintGrid(design, view) {
  const ink = skinOf(design)?.ink;
  const rows = ink?.drawings?.[view];
  return rows?.map(row => [...row].map(letter => letter === '.' ? null : ink.colors[letter])) ?? null;
}

function paintedSquares(grid) {
  assert.ok(grid, 'the drawing has visible paint');
  return grid.flatMap((row, y) => row.flatMap((color, x) => color ? [{ x, y, color }] : []));
}

function sameStored(before, after) {
  assert.strictEqual(after.skins, before.skins, 'every unchanged skin is shared');
  assert.equal(JSON.stringify(after.skins), JSON.stringify(before.skins));
}

const preservedEdits = [
  ['Painting a stroke', source => draw.paint(source, 'front', [[4, 4]], grass)],
  ['Filling an area', source => draw.fill(source, 'front', [4, 4], grass)],
  ['Erasing a square', source => draw.paint(source, 'front', [[4, 4]], null)],
  ['Shifting the canvas', source => draw.shift(source, 'front', 1, 0)],
  ['Resizing the canvas', source => draw.resize(source, 'front', { right: 1 })],
  ['Flipping the drawing', source => draw.flip(source, 'front', [0, 0, 11, 11], 'across')],
  ['Moving a selection', source => draw.move(source, 'front', [2, 3, 3, 4], 0, 1)],
  ['Laying down a drawing', source => draw.lay(source, 'front', { cells: [[0, 0, grass]] }, [4, 4])],
  ['Changing the body kind', source => draw.setKind(source, 'floats')],
  ['Marking a part', source => draw.setPart(source, 'front', 'eyes', { how: 'painted', boxes: [[3, 3, 3, 3]] })],
  ['Changing where the side comes from', source => draw.setSide(source, { from: 'front' })],
  ['Facing right', source => draw.setFacing(source, true)],
  ['Turning off squash and stretch', source => draw.setFirm(source, true)],
  ['Picking an idle move', source => draw.pickMove(source, 'idle', ['constellation'])],
];

test('Every drawing command leaves the saved skins byte for byte and shares them with Undo.', () => {
  const source = withSkin(), original = JSON.stringify(source.skins);
  const problems = [];
  for (const [label, edit] of preservedEdits) {
    try {
      const next = edit(source);
      assert.ok(next, 'the command returns a source');
      assert.notStrictEqual(next, source, 'the command makes a drawing change');
      sameStored(source, next);
      assert.equal(JSON.stringify(source.skins), original);
    } catch (error) {
      problems.push(`${label}: ${error.message}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('Replacing and renaming a skin changes only that skin and Undo restores the previous object.', () => {
  const source = withSkin(), second = colored(source, idAt(3)), start = draw.addSkin(source, second);
  const editor = openColoring({ ...built(start).design, id: madeId }, { skin: start.skins[0] });
  editor.paint('front', [[2, 2]], yellow);
  const edited = editor.result();
  assert.notDeepEqual(edited, start.skins[0]);
  const replaced = draw.replaceSkin(start, edited);
  assert.deepEqual(replaced.skins[0], edited);
  assert.strictEqual(replaced.skins[1], start.skins[1]);
  const renamed = draw.renameSkin(replaced, skinId, 'Renamed');
  assert.deepEqual(renamed.skins[0], { ...edited, name: 'Renamed' });
  const removed = draw.removeSkin(renamed, skinId);
  assert.deepEqual(removed.skins, [second]);
  const history = draw.createHistory(source);
  for (const step of [start, replaced, renamed, removed]) history.push(step);
  for (const step of [renamed, replaced, start, source]) {
    history.undo();
    assert.strictEqual(history.now(), step);
  }
});

function random(seed) {
  let state = seed >>> 0;
  return length => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 0x100000000 * length);
  };
}

test('Undo visits every saved state after 300 steps mixing skin changes with drawing strokes.', () => {
  const pick = random(0x51c1), start = withSkin(), history = draw.createHistory(start, { steps: 300 });
  const states = [start], texts = [JSON.stringify(start)], seen = new Set();
  for (let attempt = 0; states.length <= 300 && attempt < 1200; attempt++) {
    const source = history.now(), skins = source.skins ?? [];
    const which = pick(5), chosen = skins[pick(skins.length)];
    let next = source;
    if (which === 0 && skins.length < 6) {
      next = draw.addSkin(source, { ...start.skins[0], id: idAt(attempt + 3) });
    } else if (chosen && which === 1) {
      next = draw.replaceSkin(source, { ...chosen, inks: Object.fromEntries(Object.keys(chosen.inks).map(letter => [letter, yellow])) });
    } else if (chosen && which === 2) {
      next = draw.renameSkin(source, chosen.id, `Skin ${attempt}`);
    } else if (chosen && which === 3) {
      next = draw.removeSkin(source, chosen.id);
    } else if (which === 4) {
      next = draw.paint(source, pick(2) ? 'front' : 'side', [[2 + pick(8), 3 + pick(6)]], [grass, yellow, baseColors.A][pick(3)]);
      if (skins.length) sameStored(source, next);
    }
    if (next === source) continue;
    seen.add(which);
    assert.deepEqual(draw.cleanSource(next), next, `step ${states.length} can be saved`);
    history.push(next);
    states.push(next);
    texts.push(JSON.stringify(next));
  }
  assert.equal(states.length, 301);
  assert.equal(seen.size, 5);
  for (let index = 299; index >= 0; index--) {
    history.undo();
    assert.ok(history.now() === states[index], `Undo gives back state ${index}`);
    assert.equal(JSON.stringify(history.now()), texts[index], `state ${index} was never mutated`);
  }
});

for (const [label, change] of [
  ['Giving a color a new shade', source => draw.changeColor(source, 'A', grass)],
  ['Merging two colors', source => draw.mergeColors(source, 'A', 'B')],
]) {
  test(`${label} leaves all hand-colored squares on both drawings exactly where they were.`, () => {
    const source = withSkin(sourceOf(), { pattern: true });
    const before = built(source), next = change(source);
    assert.notStrictEqual(next, source);
    sameStored(source, next);
    const after = built(next);
    checked(after.design);
    for (const view of ['front', 'side']) {
      const expected = paintGrid(before.design, view);
      assert.ok(paintedSquares(expected).length > 8);
      assert.deepEqual(paintGrid(after.design, view), expected, view);
    }
    if (label.startsWith('Merging')) {
      assert.ok(after.skins?.some(entry => entry.id === skinId && entry.again.includes('front')));
    }
  });
}

function belly(source) {
  const squares = Array.from({ length: 16 }, (_, index) => [4 + index % 4, 4 + Math.floor(index / 4)]);
  return draw.paint(source, 'front', squares, grass);
}

test('Painting a broad belly keeps the surrounding paint and names just the front among the main drawings.', () => {
  const source = withSkin(sourceOf(), { pattern: true }), before = built(source);
  const next = belly(source), after = built(next);
  sameStored(source, next);
  checked(after.design);
  const oldGrid = paintGrid(before.design, 'front'), nextGrid = paintGrid(after.design, 'front');
  assert.ok(nextGrid);
  let covered = 0, survived = 0;
  for (const { x, y, color } of paintedSquares(oldGrid)) {
    if (after.design.body.art[y][x] === before.design.body.art[y][x]) {
      assert.equal(nextGrid[y][x], color, `old square ${x},${y}`);
      survived++;
    } else {
      assert.equal(nextGrid[y][x], null, `new belly square ${x},${y}`);
      covered++;
    }
  }
  assert.ok(covered >= 6 && survived >= 12);
  assert.deepEqual(paintGrid(after.design, 'side'), paintGrid(before.design, 'side'));
  const note = after.skins?.find(entry => entry.id === skinId);
  assert.ok(note?.again.includes('front'));
  assert.ok(!note.again.includes('side'));
});

test('Erasing a painted edge square keeps the paint on all remaining squares.', () => {
  const source = withSkin(sourceOf(), { pattern: true }), before = built(source);
  const next = draw.paint(source, 'front', [[4, 2]], null), after = built(next);
  assert.notStrictEqual(next, source);
  sameStored(source, next);
  const oldGrid = paintGrid(before.design, 'front'), newGrid = paintGrid(after.design, 'front');
  assert.ok(newGrid);
  for (const { x, y, color } of paintedSquares(oldGrid)) {
    assert.equal(newGrid[y][x], after.design.body.art[y][x] === '.' ? null : color, `square ${x},${y}`);
  }
  assert.notDeepEqual(before.design.body.art, after.design.body.art);
});

test('Filling one whole connected patch with a new color keeps its paint and paint on the patches beside it.', () => {
  const source = withSkin(sourceOf(), { pattern: true }), before = built(source);
  const next = draw.fill(source, 'front', [4, 4], grass), after = built(next);
  assert.notStrictEqual(next, source);
  sameStored(source, next);
  assert.deepEqual(paintGrid(after.design, 'front'), paintGrid(before.design, 'front'));
  assert.ok(after.skins?.some(entry => entry.id === skinId && entry.again.includes('front')));
});

test('Shifting the drawing and adding empty canvas leave every visible painted square where it was.', () => {
  const source = withSkin(sourceOf(), { pattern: true }), before = built(source);
  const shifted = draw.shift(source, 'front', 1, 0);
  const larger = draw.resize(shifted, 'front', { top: 1, right: 1 });
  assert.notDeepEqual(shifted.front.art, source.front.art);
  assert.notDeepEqual(larger.front.art, shifted.front.art);
  for (const step of [shifted, larger]) {
    sameStored(source, step);
    const after = built(step);
    assert.deepEqual(paintGrid(after.design, 'front'), paintGrid(before.design, 'front'));
    assert.ok(!after.skins?.some(entry => entry.id === skinId && entry.again.includes('front')));
  }
});

test('Flipping the entire front drawing mirrors each painted square and leaves the side alone.', () => {
  const source = withSkin(sourceOf(), { pattern: true }), before = built(source);
  const next = draw.flip(source, 'front', [0, 0, 11, 11], 'across'), after = built(next);
  sameStored(source, next);
  assert.deepEqual(after.design.body.art, before.design.body.art.map(row => [...row].reverse().join('')));
  assert.deepEqual(paintGrid(after.design, 'side'), paintGrid(before.design, 'side'));
  const expected = paintGrid(before.design, 'front').map(row => [...row].reverse());
  const actual = paintGrid(after.design, 'front');
  for (const [y, row] of expected.entries()) {
    for (const [x, color] of row.entries()) assert.equal(actual?.[y]?.[x], color, `mirrored paint at ${x},${y}`);
  }
});

test('Merging away a letter with its own chosen color names that letter beside the skin.', () => {
  const source = sourceOf();
  const editor = openColoring({ ...built(source).design, id: madeId }, { id: skinId, name });
  assert.equal(editor.choose(['A'], rose), true);
  const saved = draw.addSkin(source, editor.result());
  const after = built(draw.mergeColors(saved, 'A', 'B'));
  assert.ok(after.skins?.find(entry => entry.id === skinId)?.colors.includes('A'));
});

test('Taking back an edit restores the exact worn skin and its file.', () => {
  const source = withSkin(sourceOf(), { pattern: true }), history = draw.createHistory(source);
  const before = built(source), changed = belly(source);
  history.push(changed);
  assert.notDeepEqual(skinOf(built(history.now()).design), skinOf(before.design));
  history.undo();
  const after = built(history.now());
  assert.deepEqual(skinOf(after.design), skinOf(before.design));
  assert.equal(companion(history.now()), companion(source));
});

test('The skin editor opens on the same surviving paint that the changed companion wears.', () => {
  const source = withSkin(sourceOf(), { pattern: true }), next = belly(source), { design } = built(next);
  const editor = openColoring({ ...design, id: madeId }, { skin: source.skins[0] });
  assert.deepEqual(editor.worn(), skinOf(design));
  assert.deepEqual(editor.result(), source.skins[0]);
  const after = draw.replaceSkin(next, editor.result());
  assert.deepEqual(skinOf(built(after).design), skinOf(design));
});

test('A skin can wait through a redraw and come back when the old companion is drawn again.', () => {
  const source = withSkin();
  const veryDifferent = sourceOf(Array(24).fill('C'.repeat(24)));
  const changed = { ...veryDifferent, skins: source.skins }, after = built(changed);
  assert.equal(skinOf(after.design), undefined);
  assert.ok(after.skins?.some(entry => entry.id === skinId && entry.why === 'another'));
  sameStored(source, changed);
  assert.deepEqual(skinOf(built({ ...source, skins: changed.skins }).design), skinOf(built(source).design));
});

function rig(design, view, skin, figures) {
  const figure = figures.at(view, skin);
  assert.ok(figure?.squares.length, `${view} has a drawing`);
  assert.equal(figures.colors(view, skin).length, figure.squares.length, `${view} colors all its pixels`);
  if (!['front', 'side', 'left'].includes(view)) return;
  const standing = atRest(design, view);
  assert.ok(standing, `${view} has a drawing`);
  const drawn = buildCompanion(standing.design, { ...standing.pose, ink: skin?.ink }, 0);
  assert.ok(drawn && Array.isArray(drawn.px) && drawn.px.length, 'the rig draws visible pixels');
  assert.ok(drawn.px.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)), 'the rig puts every pixel somewhere finite');
  return drawn;
}

test('The rig carries the hand-colored letters on the pixels that survived a belly stroke.', () => {
  const source = withSkin(sourceOf(), { pattern: true }), { design } = built(belly(source));
  const skin = skinOf(design);
  const figures = createFigures(design, skinId);
  const figure = figures.at('front', skin), colors = figures.colors('front', skin);
  const paint = paintedSquares(paintGrid(design, 'front'));
  assert.ok(paint.length);
  for (const { x, y, color } of paint) {
    const index = figure.squares.findIndex(square => square.key === 'front' && square.col === x && square.row === y);
    assert.ok(index >= 0, `painted square ${x},${y} is visible`);
    assert.equal(colors[index], color, `visible paint at ${x},${y}`);
  }
});

function stranger(pick, index) {
  const w = 5 + pick(10), h = 5 + pick(10);
  const rows = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) =>
    (r === 0 || r === h - 1) && (c === 0 || c === w - 1) ? '.' : 'AABC'[pick(4)]).join(''));
  const source = sourceOf(rows, { side: pick(2) ? [...rows].reverse() : null, kind: pick(2) ? 'noLegs' : 'floats' });
  const [ink] = PAINT_LETTERS;
  const skins = Array.from({ length: 1 + pick(3) }, (_, n) => {
    const on = pick(4) ? rows : rows.map(row => row.replaceAll('A', 'B'));
    const marks = on.map(row => [...row].map(ch => ch !== '.' && pick(5) === 0 ? ink : '.').join(''));
    return {
      id: idAt(n + 2), name: `Étranger ${index}`, palette: baseColors, colors: { B: yellow }, inks: { [ink]: rose },
      drawings: { front: { on, ink: marks } },
    };
  });
  if (index % 5 === 0) skins[0] = { ...skins[0], future: [1] };
  if (index % 7 === 0) skins[0] = { ...skins[0], id: 1 };
  if (index % 13 === 0) skins[0] = { ...skins[0], drawings: { front: { on: rows, ink: ['?'] } } };
  const offered = { ...source, skins };
  if (index % 17 === 0) offered.front = { ...source.front, art: [...rows, 17] };
  if (index % 19 === 0) offered.by = 2;
  return { source, offered };
}

test('One thousand strangers’ drawings and skins are refused, locked, or wearable in every pose they bring.', () => {
  const count = Number(process.env.MADE_SKINS_OUTSIDE ?? 1000);
  assert.ok(Number.isSafeInteger(count) && count >= 1);
  let worn = 0, quarantined = 0, refused = 0;
  const failures = [];
  for (let index = 1; index <= count; index++) {
    let stage = 'opening';
    try {
      const { source, offered } = stranger(random(index), index);
      const cleaned = draw.cleanSource(offered);
      if (!cleaned) {
        refused++;
        continue;
      }
      const result = build(cleaned, { name });
      if (result.problem) {
        refused++;
        continue;
      }
      checked(result.design);
      const got = read(companion(offered, name, result.design ?? built(source).design));
      if (got.problem) {
        refused++;
        continue;
      }
      if (got.locked) {
        quarantined++;
        continue;
      }
      assert.equal(got.source.skins.length, offered.skins.length);
      const ids = Object.keys(got.design.skins ?? {});
      stage = 'finding poses';
      const coloring = openColoring(got.design, { id: skinId, name });
      const views = coloring.drawings().map(entry => entry.key).filter(view => /^(front|side|left)(?:[.@]|$)/.test(view));
      assert.ok(views.includes('front'));
      for (const id of ['original', ...ids]) {
        stage = `opening the look ${id}`;
        const look = lookFor(got.design, id);
        assert.equal(typeof look.color, 'function', 'the skin resolves the color of a pixel');
        const figures = createFigures(got.design, id);
        const skin = got.design.skins?.[id] ?? coloring.worn();
        for (const view of views) {
          stage = `drawing ${view} with ${id}`;
          rig(got.design, view, skin, figures);
        }
      }
      if (ids.length) worn++;
    } catch (error) {
      if (failures.length < 4) failures.push(`seed ${index}, ${stage}: ${error.message}`);
    }
  }
  assert.deepEqual(failures, []);
  assert.ok(worn > 0);
  assert.ok(quarantined + refused > 0 || count < 5);
});
