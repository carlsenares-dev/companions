// Undo and Redo (⌘Z, ⇧⌘Z) for a person's own skins (ui/skins-menu.js, ui/menu/history.js), and what a page that draws itself is told of
// them. Whatever is deleted or discarded here comes back as it was, to the letter, on both hosts and with two windows open, and nothing
// that somebody did since is lost to it.
//   node --test tools/menu-own-skins.test.mjs
import { A, B, C, pretendSkins, settle, skinsPage } from './lib/skins-page.mjs';   // (first: it sets up a page without a browser)
import { colored } from './lib/skin-windows.mjs';
import { quietly, world } from './lib/skin-hosts.mjs';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { design } from './live-runtime.mjs';
import { openColoring } from '../maker/coloring.js';
import { STRINGS } from '../ui/strings.js';

mock.timers.enable({ apis: ['setTimeout'] });
const BIT = 'bit', both = (name, run) => { for (const kind of ['preview', 'app']) test(`${name} (${kind})`, t => run(t, kind)); };

// A window with Bit's page, and what is kept on the disk: every skin and every unfinished one, letter by letter.
async function begin(t, kind) {
  const w = world(kind), window = await w.open(), page = skinsPage(t, window), what = files => Object.fromEntries([...files].sort(([a], [b]) => (a < b ? -1 : 1)));
  t.after(() => { for (const one of [...w.windows]) one.close(); });
  return { w, window, page, worn: (id = BIT) => window.chosen(id), files: () => ({ made: what(w.made()), drafts: what(w.drafts()) }) };
}
// One for another companion than Bit, with its main color changed.
function ghostly(id, name) {
  const { skins, ...bare } = design('ghost'), coloring = openColoring(bare, { id, name });
  coloring.choose([Object.keys(bare.body.palette)[0]], '#7a5cff');
  return coloring.result();
}
// Somebody brings it back from "Recently deleted" in that window.
async function bringsBack(window, id) {
  const { rows } = await window.drafts.deleted();
  assert.equal((await window.drafts.restoreDeleted(rows.find(row => row.id === id && row.rev !== null))).refused, undefined);
  await settle();
}
// One is colored and used; left with Back it stays unfinished.
async function colors(page, n, name, { key = 'skins:make', uses = true, skin = colored } = {}) {
  await page.click(key);
  const { id } = page.editor.given;
  page.editor.color(skin === colored ? colored(n, id, name) : skin(id, name), name);
  await settle();
  if (uses) await page.editor.use(); else page.editor.goBack();
  await settle();
  mock.timers.tick(800);
  await settle();
  return id;
}

both('one is put on, and goes off and on again with Undo and Redo', async (t, kind) => {
  const { page, worn } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset'), moss = await colors(page, 2, 'Moss');
  assert.equal(worn(), moss);
  await page.click(`own:${sunset}`);
  assert.deepEqual([worn(), await page.back(), worn(), await page.again(), worn()], [sunset, 'Bit: Sunset', moss, 'Bit: Sunset', sunset]);
  await page.click(`own:${sunset}`);
  assert.deepEqual([await page.back(), worn()], ['Bit: Sunset', moss], 'pressed once more, it was on already: that is no step');
});

both('from one of its own colors to theirs, and back', async (t, kind) => {
  const { page, window, worn } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset');
  window.runtime.setCompanion(BIT, { skin: 'gold' });
  await settle();
  await page.click(`own:${sunset}`);
  assert.deepEqual([await page.back(), worn(), await page.again(), worn()], ['Bit: Sunset', 'gold', 'Bit: Sunset', sunset]);
});

both('a newer choice stays: neither Undo nor Redo puts another on over it', async (t, kind) => {
  const { page, window, worn } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset'), moss = await colors(page, 2, 'Moss');
  await page.click(`own:${sunset}`);
  window.runtime.setCompanion(BIT, { skin: 'gold' });
  await settle();
  assert.deepEqual([await page.back(), worn()], [null, 'gold']);
  await page.click(`own:${sunset}`);
  await page.click(`own:${moss}`);
  await page.back();
  window.runtime.setCompanion(BIT, { skin: 'blue' });
  await settle();
  assert.deepEqual([await page.again(), worn()], [null, 'blue']);
});

both('one that was deleted meanwhile is never put on again', async (t, kind) => {
  const { page, w, worn } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset'), moss = await colors(page, 2, 'Moss'), other = await w.open();
  await page.click(`own:${sunset}`);
  await other.skins.remove(BIT, moss);
  await settle();
  assert.deepEqual([await page.back(), worn()], [null, sunset]);
});

both('one whose file wasn’t there when another was put on is chosen again by Undo', async (t, kind) => {
  const { page, window, worn } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset');
  window.runtime.setCompanion(BIT, { skin: C });
  await settle();
  await page.click(`own:${sunset}`);
  assert.deepEqual([worn(), await page.back(), worn(), await page.again(), worn()], [sunset, 'Bit: Sunset', C, 'Bit: Sunset', sunset]);
});

both('deleted, back, deleted again and back: the same to the letter, with its unfinished changes, and on as it was', async (t, kind) => {
  const { page, files, worn } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset');
  await colors(page, 2, 'Dusk', { key: `skin:change:bit:${sunset}`, uses: false });
  const before = files();
  assert.deepEqual([Object.keys(before.made), Object.keys(before.drafts).length], [[sunset], 1]);
  await page.click(`skin:delete:bit:${sunset}`);
  assert.deepEqual([files(), page.tiles()], [{ made: {}, drafts: {} }, []]);
  for (const time of ['once', 'twice']) {
    assert.equal(await page.back(), 'Delete Sunset', time);
    assert.deepEqual([files(), worn(), page.tiles()], [before, sunset, ['Sunset (unfinished) (on)']], time);
    assert.deepEqual([await page.again(), files(), page.tiles()], [null, before, ['Sunset (unfinished) (on)']], `${time}: Redo leaves it there`);
    await page.click(`skin:delete:bit:${sunset}`);
    assert.deepEqual([files(), page.tiles(), page.lines()], [{ made: {}, drafts: {} }, [], [{ text: 'Sunset was deleted', buttons: ['Undo'] }]], time);
  }
  // The button in its line is the same Undo: after it there is nothing left to take back twice.
  await page.click(`skin:undo:bit:${sunset}`);
  assert.deepEqual([files(), await page.back(), files()], [before, null, before]);
});

both('the line with its Undo is gone after a while, and ⌘Z still brings it back', async (t, kind) => {
  const { page, files } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset'), before = files();
  await page.click(`skin:delete:bit:${sunset}`);
  mock.timers.tick(60000);
  await settle();
  assert.deepEqual([page.lines(), await page.back(), files()], [[], 'Delete Sunset', before]);
});

both('discarded: the unfinished changes come back, and so does one that was never used', async (t, kind) => {
  const { page, files } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset');
  await colors(page, 2, 'Dusk', { key: `skin:change:bit:${sunset}`, uses: false });
  const half = await colors(page, 3, 'Half', { uses: false }), before = files();
  for (const [id, name] of [[sunset, 'Discard Sunset'], [half, 'Discard Half']]) {
    await page.click(`skin:discard:bit:${id}`);
    const less = files();
    assert.deepEqual([Object.keys(less.drafts).length, less.made], [1, before.made]);
    assert.deepEqual([await page.back(), files()], [name, before]);
    assert.deepEqual([await page.again(), files()], [null, before], 'Redo doesn’t throw them away again');
    await page.click(`skin:discard:bit:${id}`);
    assert.deepEqual([files(), await page.back(), files()], [less, name, before], 'whoever wants that discards them again');
  }
});

both('unfinished changes that were discarded before all of it was deleted come back after it', async (t, kind) => {
  const { page, files } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset');
  await colors(page, 2, 'Dusk', { key: `skin:change:bit:${sunset}`, uses: false });
  const before = files();
  await page.click(`skin:discard:bit:${sunset}`);
  const less = files();
  await page.click(`skin:delete:bit:${sunset}`);
  assert.deepEqual([await page.back(), files(), await page.back(), files()], ['Delete Sunset', less, 'Discard Sunset', before]);
  assert.deepEqual([await page.again(), files()], [null, before], 'and there is no Redo of either');
});

both('what was chosen before and after a Discard is still there for Redo, in its order, and the Discard isn’t', async (t, kind) => {
  const { page, files, worn } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset');
  await colors(page, 2, 'Dusk', { key: `skin:change:bit:${sunset}`, uses: false });
  const moss = await colors(page, 3, 'Moss'), before = files();
  await page.click(`own:${sunset}`);
  await page.click(`skin:discard:bit:${sunset}`);
  await page.click(`own:${moss}`);
  assert.deepEqual([await page.back(), await page.back(), await page.back(), worn()], ['Bit: Moss', 'Discard Sunset', 'Bit: Sunset', moss]);
  assert.deepEqual([await page.again(), worn(), await page.again(), worn(), await page.again(), files()], ['Bit: Sunset', sunset, 'Bit: Moss', moss, null, before]);
});

// What somebody makes of one after it came back. (Another name comes from another window: given here it would be the newest step itself.)
const NEWER = {
  'left as it was': () => {},
  'used': (page, id) => colors(page, 4, 'Dawn', { key: `skin:change:bit:${id}` }),
  'left unfinished': (page, id) => colors(page, 5, 'Dusk', { key: `skin:change:bit:${id}`, uses: false }),
  'renamed': async (page, id, other) => { assert.equal((await other.skins.rename(BIT, id, 'Dawn')).refused, undefined); await settle(); },
};
for (const [what, makes] of Object.entries(NEWER)) for (const [press, name] of [['delete', 'Delete Sunset'], ['discard', 'Discard Sunset']]) both(`Redo takes nothing away: ${what} since it came back, after ${press}`, async (t, kind) => {
  const { page, files, w } = await begin(t, kind), other = await w.open(), sunset = await colors(page, 1, 'Sunset');
  await colors(page, 2, 'Sunset', { key: `skin:change:bit:${sunset}`, uses: false });
  const before = files();
  await page.click(`skin:${press}:bit:${sunset}`);
  assert.deepEqual([await page.back(), files()], [name, before]);
  await makes(page, sunset, other);
  const now = files();
  if (what !== 'left as it was') assert.notDeepEqual(now, before);
  assert.deepEqual([await page.again(), files()], [null, now]);
});

test('one that comes back as another one is no step for Redo: what has its place by then is somebody else’s', async t => {
  const p = pretendSkins(), fern = { id: A, name: 'Fern', worn: true, look: null, draft: true, locked: false };
  p.is.skins = [fern];
  p.runtime.inspect.all.bit.design = { ...design(BIT), skins: { [A]: { label: 'Fern', colors: { B: '#e5484d' } } } };
  p.wears(BIT, A);
  const page = skinsPage(t, p);
  p.does.discard = () => { p.is.skins = [{ ...fern, draft: false }]; return { id: A }; };
  p.does.undoDiscard = () => { Object.assign(p.is, { skins: [fern], drafts: [{ id: B, name: 'Fern', locked: false, skin: null }] }); return { id: B, became: 'as-new', from: A, text: 'One of its own.' }; };
  await page.click(`skin:discard:bit:${A}`);
  assert.equal(await page.back(), 'Discard Fern');
  p.did();
  assert.deepEqual([await page.again(), p.did()], [null, []]);
});

// (Worn or not: one that isn't worn has no line of its own else.)
for (const isWorn of [true, false]) both(`what came back without its unfinished changes says so until they are back, too, ${isWorn ? 'worn' : 'not worn'}`, async (t, kind) => {
  const { page, files, w, window } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset'), notBack = STRINGS['made.draft.notBack'];
  await colors(page, 2, 'Dusk', { key: `skin:change:bit:${sunset}`, uses: false });
  const before = files(), half = { text: `Sunset | ${notBack}`, buttons: ['Try again', 'Change', 'Delete'] };
  await page.click(`skin:delete:bit:${sunset}`);
  if (!isWorn) { window.runtime.setCompanion(BIT, { skin: 'gold' }); await settle(); }
  await quietly(async () => {
    for (const what of ['drafts.restore', 'drafts.save']) w.refuse.add(what);
    await page.back();
    assert.deepEqual([page.lines(), page.words(), Object.keys(files().drafts)], [[half], [`Sunset: ${notBack}`], []]);
    await page.click(`skin:again:bit:${sunset}`);
    assert.deepEqual([page.lines().map(({ buttons }) => buttons), page.focus()], [[half.buttons], `skin:again:bit:${sunset}`], 'still not');
  });
  w.refuse.clear();
  await page.click(`skin:again:bit:${sunset}`);
  assert.deepEqual([files(), page.lines().map(({ buttons }) => buttons)], [before, isWorn ? [['Change', 'Discard', 'Delete']] : []]);
});

both('another companion’s page is open by then: the one that comes back is Bit’s, and nobody else changes', async (t, kind) => {
  const { page, files, worn, window } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset');
  page.chosen = 'ghost';
  page.redraw();
  await settle();
  const grim = await colors(page, 2, 'Grim', { skin: ghostly }), before = files();
  page.chosen = BIT;
  page.redraw();
  await settle();
  await page.click(`skin:delete:bit:${sunset}`);
  page.chosen = 'ghost';
  page.redraw();
  await settle();
  assert.deepEqual([page.tiles(), await page.back(), page.tiles(), page.chosen], [['Grim (on)'], 'Delete Sunset', ['Grim (on)'], 'ghost']);
  assert.deepEqual([files(), worn(), window.chosen('ghost')], [before, sunset, grim]);
  assert.deepEqual([await page.again(), files(), worn('ghost')], [null, before, grim]);
});

both('two windows: what the other one brought back or colored since stays as it is there', async (t, kind) => {
  const { page, files, w } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset'), other = await w.open(), theirs = skinsPage(t, other), before = files();
  await page.click(`skin:delete:bit:${sunset}`);
  await bringsBack(other, sunset);
  assert.deepEqual([files(), await page.back(), files()], [before, null, before], 'it’s back already, and there is one of it');
  await theirs.click(`own:${sunset}`);                        // (whoever has it on there can change it)
  await colors(theirs, 2, 'Sunset', { key: `skin:change:bit:${sunset}` });
  const newer = files();
  assert.notDeepEqual(newer, before);
  assert.deepEqual([await page.back(), await page.again(), files()], [null, null, newer]);
});

both('it can’t be brought back just now: that is said, nothing is lost, and the next press does it', async (t, kind) => {
  const { page, files, window } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset'), before = files(), { hook } = window;
  await page.click(`skin:delete:bit:${sunset}`);
  window.hook = (go, what) => { if (what === 'made.restore') throw Object.assign(new Error('write-failed'), { code: 'write-failed' }); return go(); };
  assert.equal(await quietly(() => page.back()), false);
  assert.deepEqual([files().made, page.lines()[0].buttons], [{}, ['Undo']]);
  window.hook = hook;
  assert.deepEqual([await page.back(), files()], ['Delete Sunset', before]);
});

both('its companion went for good: its skins aren’t looked for any more', async (t, kind) => {
  const { page, window } = await begin(t, kind), sunset = await colors(page, 1, 'Sunset');
  await page.click(`skin:delete:bit:${sunset}`);
  delete window.runtime.inspect.all.bit;
  assert.equal(await page.back(), null);
});

test('what a page is told: every skin, every line with its buttons, and why there can’t be one more', async t => {
  const kept = (id, name, more = {}) => ({ id, name, worn: false, look: null, draft: false, locked: false, ...more }), p = pretendSkins();
  Object.assign(p.is, { skins: [kept(A, 'Fern', { draft: true }), kept(B, 'Moss')], drafts: [{ id: C, name: 'Half', locked: false, skin: null }], noMore: { code: 'too-many', text: 'You have 100.' } });
  p.runtime.inspect.all.bit.design = { ...design(BIT), skins: { [A]: { label: 'Fern', colors: { B: '#e5484d' } }, [B]: { label: 'Moss', colors: { B: '#4caf50' } } } };
  p.wears(BIT, A);
  const page = skinsPage(t, p), its = page.menu.about(page.all[BIT]);
  assert.deepEqual(its.skins.map(({ wear, ...one }) => one), [{ id: A, name: 'Fern', isOn: true, mark: STRINGS['made.unfinishedChanges'] }, { id: B, name: 'Moss', isOn: false, mark: null }]);
  assert.deepEqual(its.lines.map(({ name, says, isNew, buttons }) => [name, says, isNew, buttons.map(({ focus, text }) => [focus, text])]), [
    ['Fern', [STRINGS['made.unfinishedChanges']], false, [[`skin:change:bit:${A}`, 'Change'], [`skin:discard:bit:${A}`, 'Discard'], [`skin:delete:bit:${A}`, 'Delete']]],
    ['Half', [STRINGS['made.unfinished']], true, [[`skin:continue:bit:${C}`, 'Continue'], [`skin:discard:bit:${C}`, 'Discard']]]]);
  assert.equal(its.full, 'You have 100.');
  its.make();
  await settle();
  assert.deepEqual([p.did(), page.heard()], [[], 'You have 100.'], 'pressed all the same, it says so and asks for nothing');
  its.skins[1].wear();
  await settle();
  assert.deepEqual(p.did(), [`wear bit ${B}`]);
  p.is.can = () => false;
  assert.equal(page.menu.about(page.all[BIT]), null);
});
