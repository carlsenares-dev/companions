// What somebody else made stays out: only a player skin (PNG) comes in (engine/from-others.js, off as in the app). Every way in,
// what a refusal leaves as it was, and that nothing of a person's own is ever asked where it's from. What the pages of a browser do:
// desktop/tests/only-player-skins.test.mjs. What is done with the switch on: tools/take-in.test.mjs, made-files.test.mjs and the others
// that import lib/files-from-others.mjs.
//   node --test tools/only-player-skins.test.mjs
import { Node, nodesIn } from './lib/remembered-page.mjs';   // (first: what follows needs a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { colored, settle } from './lib/skin-windows.mjs';
import { SAMPLES } from './lib/made-samples.mjs';
import { file, menuOn, words } from './lib/menu-on.mjs';
import { quietly, world as worldOf } from './lib/skin-hosts.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { opensOthers, openOthers } from '../engine/from-others.js';
import { KINDS, readKept, THING, withId, writeDraft, writeMade } from '../engine/made-file.js';
import { encodePng, openSkin } from '../maker/skin/index.js';
import { STRINGS } from '../ui/strings.js';
const { createAround } = await import('../ui/around.js'), { createUndo } = await import('../ui/undo.js');

const A = 'my-000000000001', B = 'my-000000000002', NO = STRINGS['made.take.no.from-others'], REFUSED = { refused: { code: 'from-others', text: NO } };
const PNG = await encodePng(TEST_SKINS.keeper.draw()), OTHER = await encodePng(TEST_SKINS.courier.draw());
const PLAYER = readFileSync(new URL('./skin/saved-1.json', import.meta.url), 'utf8').trim();                  // (a companion made of a player skin: its picture is in it)
const figure = await openSkin(PNG, { painted: { front: { head: ['a.......', ...Array(7).fill('........')] } }, colors: { a: '#e5484d' } });
const PAINTED = writeMade({ design: { ...figure.design, id: A, name: 'Kim', group: 'Yours' }, source: figure.source });
const FILES = { ...Object.fromEntries(Object.entries(SAMPLES).map(([kind, { text }]) => [kind, text(A, 'Nova')])), 'a player skin’s companion': withId(PLAYER, A) };
const HOSTS = ['preview', 'app'];
// Runs on both hosts, whose windows are closed at the end.
const both = (name, run) => { for (const host of HOSTS) test(`${name} (${host})`, () => quietly(async () => { const w = worldOf(host); try { await run(w, await w.open()); } finally { for (const window of [...w.windows]) window.close(); } })); };
const asks = window => window.asked.length, there = w => [[...w.made()], [...w.drafts()]];
// As it was kept by a version that opened it, before this one was there.
async function keptBefore(w, window, texts) { for (const [id, text] of Object.entries(texts)) await window.host.save(id, text, 0); await settle(); return w.restart(); }
const menuFor = (t, { made, drafts, runtime }) => { const { remove, restore, deleted, restoreDeleted } = drafts; return menuOn(t, { made: { ...made, remove, restore, deleted, restoreDeleted }, runtime }); };
const withSwitch = async run => { openOthers(true); try { return await run(); } finally { openOthers(false); } };

test('the switch is off, and there is a sample of each kind', () => {
  assert.equal(opensOthers(), false);
  assert.deepEqual(Object.keys(SAMPLES), Object.keys(KINDS));
});

// ---------- takeIn ----------
both('a file that isn’t said to be a person’s own is refused, of every kind, before the host is asked anything', async (w, window) => {
  const before = asks(window);
  for (const [what, text] of Object.entries(FILES)) for (const how of [undefined, {}, { own: false }, { own: undefined }, { own: null }, { own: 'yes' }, { own: 1 }, { how: 'both' }, { how: 'both', like: 'bit' }, { how: 'replace' }, { forMenu: true, file: 'nova.png' }]) {
    assert.deepEqual(await window.made.takeIn(text, how), REFUSED, `${what}, ${JSON.stringify(how)}`);
  }
  // Nor is it looked at: whatever is in it, the answer is the same.
  for (const text of ['', 'Hello', '{', FILES.companion.slice(0, -20), JSON.stringify({ ...JSON.parse(FILES.companion), version: 9 }), writeDraft({ source: JSON.parse(FILES.companion).source }), null, undefined, { get length() { throw new Error('read'); } }]) {
    assert.deepEqual(await window.made.takeIn(text), REFUSED);
  }
  assert.deepEqual([asks(window), there(w), window.made.otherFiles(), window.made.problems(), Object.keys(window.runtime.inspect.all)], [before, [[], []], [], [], ['bit', 'ghost']]);
});

both('one whose place is taken is refused as well, and never asked about: what is there stays, also what a newer version made', async (w, first) => {
  const newer = JSON.stringify({ ...JSON.parse(SAMPLES['companion-hat'].text(B, 'Crown')), version: KINDS['companion-hat'].version + 1 });
  const window = await keptBefore(w, first, { [A]: FILES.companion, [B]: newer }), was = there(w), before = asks(window), said = () => window.made.problems().map(({ id, problem }) => [id, problem]);
  assert.deepEqual([was[0].length, said()], [2, [[B, 'newer']]]);
  for (const text of [FILES.companion, SAMPLES.companion.text(A, 'Another'), SAMPLES['companion-skin'].text(A, 'Sunset'), newer, SAMPLES['companion-hat'].text(B, 'Crown')]) for (const how of [undefined, { how: 'both' }]) assert.deepEqual(await window.made.takeIn(text, how), REFUSED);
  await settle();
  assert.deepEqual([there(w), asks(window), said()], [was, before, [[B, 'newer']]]);
});

// ---------- the menu ----------
both('dropped or chosen: a file is what is in it, whatever it’s called, and the answer has no button', async (w, window, t) => {
  const stops = [], m = menuFor({ after: fn => stops.push(fn) }, window);
  try {
    const names = ['nova.companion.json', 'skin.png', 'SKIN.PNG', 'photo.jpg', 'no ending', 'nova.json'], texts = Object.values(FILES);
    for (const name of names) for (const text of texts) {
      await m.take(file(name, text));
      assert.deepEqual(m.rows().map(({ file: its, says, buttons }) => [its, says, buttons]), [[name, NO, []]]);
    }
    assert.deepEqual([m.shown.at(-1), [...new Set(m.shown)], there(w)], ['make', ['make'], [[], []]]);
    // Beside a player skin that one comes in, also when it's called something else.
    await m.take(file('one.png', FILES.companion), file('Remy.json', PNG), file('two.png', FILES['companion-block']));
    assert.deepEqual(m.rows().map(({ file: its, says }) => [its, says]), [['one.png', NO], ['Remy.json', 'Remy.json is on screen'], ['two.png', NO]]);
    const [[id, text], ...more] = w.made();
    assert.deepEqual([more, readKept(text).design.plan, window.runtime.inspect.all[id].design.name], [[], 'player', 'Remy.json']);
  } finally { for (const stop of stops.reverse()) stop(); }
});

both('“Use another file” of a player skin takes a picture and nothing else: refused, all of it stays; taken, its paint, its name and what is chosen stay, and there is a way back', async (w, first) => {
  const { made, runtime } = await keptBefore(w, first, { [A]: PAINTED });
  runtime.setCompanion(A, { outfit: { body: 'none', head: 'tophat' } });
  await settle();
  const kept = w.made().get(A), look = () => { const { design, source } = JSON.parse(w.made().get(A)); return { design, source }; }, before = look(), chosen = JSON.stringify(runtime.getCompanion(A));
  assert.ok(before.source.painted, 'something is painted on it');
  for (const text of Object.values(FILES)) assert.equal((await made.useFile(A, new TextEncoder().encode(text), { confirmed: true })).refused?.text, words('made.no.not-png'));
  await settle();
  assert.deepEqual([[...w.made()], JSON.stringify(runtime.getCompanion(A))], [[[A, kept]], chosen]);
  assert.equal((await made.useFile(A, OTHER, { confirmed: true })).refused, undefined);
  await settle();
  const after = look();
  assert.notEqual(after.source.skin, before.source.skin);
  assert.deepEqual([after.source.painted, after.source.colors, after.design.name, JSON.stringify(runtime.getCompanion(A))], [before.source.painted, before.source.colors, before.design.name, chosen]);
  assert.equal((await made.putLook(A, before, after)).refused, undefined);
  assert.deepEqual(look().source, before.source);
});

test('the button for a file asks for pictures only, and no card offers a file', () => quietly(async () => {
  const w = worldOf('preview'), window = await keptBefore(w, await w.open(), { [A]: FILES.companion }), stops = [], t = { after: fn => stops.push(fn) };
  const chooser = m => [...nodesIn(m.container)].find(node => node.attributes?.['data-files'] === 'new').attributes.accept, buttons = m => [...nodesIn(m.card(A))].map(node => node.attributes?.['data-focus']).filter(Boolean);
  try {
    const m = menuFor(t, window);
    assert.equal(chooser(m), 'image/png,.png');
    assert.deepEqual(buttons(m), ['made:name', 'made:delete']);
    await withSwitch(() => {
      const on = menuFor(t, window);
      assert.equal(chooser(on), 'image/png,.png,application/json,.json');
      assert.deepEqual(buttons(on), ['made:name', 'made:save', 'made:delete']);
    });
  } finally { for (const stop of stops.reverse()) stop(); for (const one of [...w.windows]) one.close(); }
}));

test('while files are held over the menu it says what can be dropped, and never a companion somebody gave you', () => {
  // (The host with apps can look for those on the computer.)
  const says = more => {
    const container = new Node('div'), undo = createUndo({ container, redraw() {} });
    const around = createAround({ runtime: { inspect: { all: {}, cast: [] }, getOptions: () => ({ companions: [], alive: true }), on: () => () => {} }, container, main: container, undo, focus: { lost() {}, goTo() {} }, redraw() {}, hold() {},
      made: { on: () => () => {}, isMade: () => true }, drawing: { menu: () => ({ destroy() {} }) }, frame: {}, ...more });
    try { return around.dropWords(); } finally { around.destroy(); undo.destroy(); }
  };
  const APPS = { apps: {}, appIcons: { read: null, menu: () => ({ left() {} }) } }, both = () => [says(), says(APPS)], now = both(), sign = key => [words('made.dropNow'), words(key)];
  assert.deepEqual(now, ['made.dropNowSkin', 'made.dropNowSkinApps'].map(sign));
  openOthers(true);
  try { assert.deepEqual(both(), ['made.dropNowSub', 'made.dropNowSubApps'].map(sign)); } finally { openOthers(false); }
});

// ---------- what is a person's own ----------
for (const [kind, { text: textOf, keeper }] of Object.entries(SAMPLES)) both(`${kind}: one that is kept from before is there, is changed, deleted and brought back as always`, async (w, first) => {
  const { thing, immutable } = KINDS[kind], text = textOf(A, 'Nova'), window = await keptBefore(w, first, { [A]: text }), its = keeper(window);
  assert.deepEqual([its.list(), window.made.nameOf(A), w.made().get(A)], [[A], 'Nova', text]);
  if (!immutable) await its.rename(A, 'Nova Two');
  const kept = w.made().get(A);
  assert.equal(readKept(kept)[thing].name, immutable ? 'Nova' : 'Nova Two');
  assert.equal((await its.remove(A)).refused, undefined);
  await settle();
  assert.equal(w.made().has(A), false);
  const next = await w.restart(), { rows: [gone] } = await next.drafts.deleted(), back = await next.drafts.restoreDeleted(gone);
  assert.deepEqual([back.id, back.refused], [A, undefined]);
  await settle();
  assert.deepEqual([w.made().get(A), keeper(next).list()], [kept, [A]]);
});

both('what is unfinished from before is there, of every kind that can be, and is used', async (w, first) => {
  const kinds = Object.keys(KINDS).filter(kind => KINDS[kind].work);
  assert.ok(kinds.length >= 3);
  for (const [n, kind] of kinds.entries()) {
    const id = `my-00000000001${n}`, draft = `my-00000000002${n}`;
    await first.host.drafts.save(draft, writeDraft({ name: 'Begun', source: KINDS[kind].work(readKept(SAMPLES[kind].text(id, 'Begun'), { source: true })) }), 0);
  }
  await settle();
  const was = [...w.drafts()], window = await w.restart();
  assert.deepEqual([[...w.drafts()], was.length], [was, kinds.length]);
  assert.deepEqual(window.skins.list('bit').drafts.map(({ name }) => name), ['Begun']);
  const { id } = window.skins.list('bit').drafts[0], opened = await window.skins.open('bit', { draft: id }), used = await window.skins.use('bit', opened.id, { skin: colored(5, opened.id), name: 'Done' });
  await settle();
  assert.deepEqual([used.refused, readKept(w.made().get(used.id)).skin.name], [undefined, 'Done']);
});

both('a color a person mixes and the copy of a block of their own are kept: they never came from outside', async (w, first) => {
  const window = await keptBefore(w, first, { [A]: FILES['companion-block'] });
  const mixed = await window.colors.use('bit', '#123456');
  assert.equal(mixed.refused, undefined);
  const copy = await window.blocks.copy('bit', A);
  assert.equal(copy.refused, undefined);
  await settle();
  const kinds = [...w.made().values()].map(text => readKept(text).kind).sort();
  assert.deepEqual(kinds, ['companion-block', 'companion-block', 'companion-color']);
});

// ---------- the switch ----------
both('with the switch on a file comes in, and off again it’s refused again', async (w, window) => {
  await withSwitch(async () => assert.deepEqual(await window.made.takeIn(FILES['companion-skin']), { id: A, kind: 'companion-skin' }));
  assert.deepEqual(await window.made.takeIn(SAMPLES['companion-hat'].text(B, 'Crown')), REFUSED);
  assert.deepEqual([...w.made().keys()], [A]);
});
