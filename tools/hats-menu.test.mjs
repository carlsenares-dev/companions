// A person's own hats on a companion's page (ui/hats-menu.js, ui/menu/pages/looks.js), and among everything that is theirs: what stands where, the
// ways into the editor and out of it, and what is copied, deleted and brought back, with the menu's own Undo. With real files on both hosts.
//   node --test tools/hats-menu.test.mjs
import { settle, skinsPage } from './lib/skins-page.mjs';     // (first: it sets up a page without a browser)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { quietly, world as worldOf } from './lib/skin-hosts.mjs';
import { design } from './live-runtime.mjs';
import { placeOf } from '../engine/hat-place.js';
import { EVERYONE } from '../engine/made-file.js';
import { bringHats, OUTFITS } from '../engine/outfits.js';
import { writeHat } from '../engine/own-file.js';
import { theirsOf } from '../ui/menu/pages/make-yours.js';
import { STRINGS } from '../ui/strings.js';

mock.timers.enable({ apis: ['setTimeout'] });
const id = n => `my-${String(n).padStart(12, '0')}`, STRAW = { name: 'Straw hat', colors: { a: '#E9C46A', b: '#2A9D8F' }, rows: ['aaaaaaaa', '..bbbb..'] };
const file = (n, { for: whose = EVERYONE, ...more } = {}) => writeHat({ for: whose, hat: { ...STRAW, ...more, id: id(n) } });
const OURS = Object.keys(OUTFITS.head).filter(key => key !== 'none').map(key => `hat:${key}`);
const both = (name, run) => { for (const host of ['preview', 'app']) test(`${name} (${host})`, t => quietly(async () => {
  const w = worldOf(host), open = async window => {
    const { runtime } = window, hand = hats => bringHats(hats, placeOf);
    runtime.setHats = hand; hand(runtime.hats);
    t.after(() => bringHats([]));
    const page = skinsPage(t, window, { looks: 'hat' });
    page.keys = () => page.row.querySelectorAll('[data-focus^="hat"]').map(one => one.dataset.focus).filter(key => /^hat:|^hats:make$/.test(key));
    page.wears = who => runtime.getCompanion(who).outfit.head;
    await settle();
    return page;
  };
  await run({ w, window: await w.open(), open });
})); };

both('nothing first, then theirs with the way to a new one, then ours; what is on is marked, and a press on nothing takes it off', async ({ window, open }) => {
  const page = await open(window);
  assert.deepEqual(page.keys(), ['hat:none', 'hats:make', ...OURS]);
  await window.made.takeIn(file(1)); await window.made.takeIn(file(2, { name: 'Bow', for: 'ghost' })); await window.made.takeIn(file(3, { name: 'Cap', for: 'bit' }));
  await settle();
  assert.deepEqual(page.keys(), ['hat:none', `hat:${id(1)}`, `hat:${id(3)}`, 'hats:make', ...OURS]);
  assert.deepEqual([page.tiles(), page.label(), page.lines()], [['Straw hat', 'Cap'], 'None', []]);
  await page.click(`hat:${id(1)}`);
  assert.deepEqual([page.wears('bit'), page.tiles(), page.label()], [id(1), ['Straw hat (on)', 'Cap'], 'Straw hat']);
  assert.deepEqual(page.lines(), [{ text: 'Straw hat', buttons: ['Change', 'Copy', 'Delete'] }]);
  await page.click('hat:none');
  assert.deepEqual([page.wears('bit'), page.label(), page.lines()], ['none', 'None', []]);
});

both('a new one is made over the companion whose page it is, and is on that one alone', async ({ w, window, open }) => {
  const page = await open(window);
  await page.click('hats:make');
  const { given } = page.editor;
  assert.deepEqual([given.design.id, given.for, given.isKept, given.hat, given.mirror], ['bit', EVERYONE, false, null, undefined]);
  assert.deepEqual(given.people().map(one => one.id), ['bit', 'ghost']);
  const hat = { ...STRAW, id: given.id, for: EVERYONE, over: 'bit', start: 'cap', mirror: false };
  given.onMirror(false);                                      // (the editor says so with every step)
  page.editor.color(hat, 'Sunday');
  await page.editor.use();
  await settle();
  assert.deepEqual([page.isOpen(), page.wears('bit'), page.wears('ghost'), page.tiles(), page.focus()], [false, given.id, 'none', ['Sunday (on)'], `hat:${given.id}`]);
  assert.equal(page.heard(), 'Bit wears “Sunday” now.');
  // The next one colors both halves, or not, as this one did.
  await page.click('hats:make');
  assert.equal(page.editor.given.mirror, false);
  await page.editor.goBack(); await settle();
  assert.deepEqual([page.isOpen(), w.made().size, w.drafts().size], [false, 1, 0]);
});

both('the place of the line about what is on is there with nothing on, too, also over the one of an unfinished hat', async ({ window, open }) => {
  const page = await open(window), its = () => ['.draft-room', '.draft'].map(what => page.row.querySelectorAll(what).length);
  assert.deepEqual(its(), [1, 0]);
  await page.click('hat:crown');
  assert.deepEqual(its(), [0, 1]);
  await page.click('hat:none');
  assert.deepEqual(its(), [1, 0]);
  await page.click('hats:make');
  page.editor.color({ ...STRAW, id: page.editor.given.id, for: EVERYONE, over: 'bit', start: 'cap', mirror: true }, null);
  await page.editor.goBack(); mock.timers.tick(5000); await settle();
  assert.deepEqual(its(), [1, 1]);
  await page.click('hat:crown');
  assert.deepEqual([its(), page.lines().map(({ text }) => text)], [[0, 2], ['Crown', 'Straw hat | Unfinished']]);
  // A copy has a line of its own, and keeps that one when it's put on.
  await page.click('hats:copy:crown');
  assert.deepEqual(its(), [0, 3]);
  await page.click(`hat:${window.hats.list().hats[0].id}`);
  assert.deepEqual(its(), [1, 2]);
});

both('who else wears it is said beside Change and Delete', async ({ window, open }) => {
  const page = await open(window);
  await window.made.takeIn(file(1));
  window.runtime.setCompanion('ghost', { outfit: { body: 'none', head: id(1) } });
  await settle();
  await page.click(`hat:${id(1)}`);
  assert.deepEqual(page.lines(), [{ text: 'Straw hat | Worn by one other', buttons: ['Change', 'Copy', 'Delete'] }]);
});

both('one that is deleted is off at once and stays chosen, with an Undo in its place; then nothing is marked', async ({ window, open }) => {
  const page = await open(window);
  await window.made.takeIn(file(1)); await settle();
  await page.click(`hat:${id(1)}`);
  await page.click(`hats:delete:${id(1)}`);
  assert.deepEqual([page.wears('bit'), page.label(), page.lines(), page.tiles()], [id(1), 'Original', [{ text: 'Straw hat was deleted', buttons: ['Undo'] }], []]);
  assert.deepEqual(page.keys(), ['hat:none', 'hats:make', ...OURS]);
  await page.click(`hats:undo:${id(1)}`);
  assert.deepEqual([page.label(), page.tiles(), page.lines()[0].buttons], ['Straw hat', ['Straw hat (on)'], ['Change', 'Copy', 'Delete']]);
  // And by the menu's own Undo.
  await page.click(`hats:delete:${id(1)}`);
  assert.equal((await page.back()), 'Delete Straw hat');
  assert.deepEqual([page.wears('bit'), page.tiles()], [id(1), ['Straw hat (on)']]);
});

both('a copy of one of ours, and of one of theirs: under Yours at once, on nobody, and ready to be changed', async ({ window, open }) => {
  const page = await open(window);
  await page.click('hat:crown');
  assert.deepEqual(page.lines(), [{ text: 'Crown', buttons: [STRINGS['made.copyThis']] }]);
  await page.click('hats:copy:crown');
  const [copy] = window.hats.list().hats;
  assert.deepEqual([page.wears('bit'), copy.name, copy.for, page.tiles()], ['crown', 'Crown', EVERYONE, ['Crown']]);
  assert.deepEqual(page.lines().map(({ buttons }) => buttons), [[STRINGS['made.copyThis']], ['Change', 'Copy', 'Delete']]);
  await page.click(`hats:copy:${copy.id}`);
  assert.deepEqual(page.tiles().sort(), ['Crown', 'Crown 2']);
  await page.click(`hats:change:${copy.id}`);
  assert.deepEqual([page.editor.given.id, page.editor.given.isKept, page.editor.given.design.id], [copy.id, true, 'bit']);
});

both('what isn\'t finished has a line with a picture, and goes on where it was left', async ({ window, open }) => {
  const page = await open(window);
  await page.click('hats:make');
  const { id: its } = page.editor.given;
  page.editor.color({ ...STRAW, id: its, name: 'Cap', for: EVERYONE, over: 'ghost', start: 'cap', mirror: true }, null);
  await page.editor.goBack();
  mock.timers.tick(5000); await settle();
  assert.deepEqual(page.lines(), [{ text: 'Cap | Unfinished', buttons: ['Continue', 'Discard'] }]);
  await page.click(`hats:continue:${its}`);
  assert.deepEqual([page.editor.given.id, page.editor.given.hat.start, page.editor.given.mirror, page.editor.given.isKept], [its, 'cap', true, false]);
  await page.editor.goBack(); await settle();
  await page.click(`hats:discard:${its}`);
  assert.deepEqual([page.lines()[0].buttons, window.hats.list().drafts.length], [['Undo'], 0]);
  await page.click(`hats:undo:${its}`);
  assert.equal(window.hats.list().drafts.length, 1);
});

both('among everything that is theirs each hat is there once, also one whose companion isn\'t', async ({ window, open }) => {
  const page = await open(window), still = new Map(), place = { still: (key, first) => { if (!still.has(key)) still.set(key, first()); return still.get(key); } };
  await window.made.takeIn(file(1)); await window.made.takeIn(file(2, { name: 'Bow', for: 'cat' })); await window.made.takeIn(file(3, { name: 'Cap', for: 'ghost' }));
  window.runtime.setCompanion('ghost', { outfit: { body: 'none', head: id(1) } });
  await settle();
  const { rows } = theirsOf(place, { around: { mine: { theirs: () => ({ rows: [], lines: [] }) }, maker: null, ownHats: page.hats } });
  assert.deepEqual(rows.map(({ kind, name, home, says }) => [kind, name, home, says]), [['hat', 'Straw hat', 'bit', 'Worn by one'], ['hat', 'Bow', null, STRINGS['made.no.companion']], ['hat', 'Cap', 'ghost', 'Only for Mallow']]);
  assert.ok(rows.every(({ does }) => ['open', 'rename', 'copy', 'save', 'remove'].every(what => does[what])));
  await rows[0].does.rename('Sunday'); await settle();
  assert.equal(window.hats.get(id(1)).name, 'Sunday');
  await rows[1].does.open('here'); await settle();
  assert.deepEqual([page.editor.given.design.id, page.editor.given.for], ['bit', 'cat']);
});

both('a draft for everybody of one that was for one alone opens with that one, who is among those it is shown on', async ({ window, open }) => {
  window.runtime.inspect.all.ziggy = { design: design('ziggy') };             // (who isn't on the screen, nor one of those that are always shown)
  const page = await open(window), change = async () => { await page.hats.theirs()[0].rows[0].does.open('here'); await settle(); return page.editor.given; };
  await window.made.takeIn(file(1, { for: 'ziggy' })); await settle();
  const first = await change();
  assert.deepEqual([first.design.id, first.for, first.keptFor], ['ziggy', 'ziggy', 'ziggy']);
  page.editor.color({ ...first.hat, for: EVERYONE, over: 'bit' }, null);
  await page.editor.goBack(); mock.timers.tick(5000); await settle();
  const again = await change();
  assert.deepEqual([again.design.id, again.for, again.keptFor, again.people().map(one => one.id)], ['bit', EVERYONE, 'ziggy', ['ziggy', 'bit', 'ghost']]);
});

both('who wears them is asked for once for all that is shown', async ({ window, open }) => {
  const page = await open(window), { wearers } = window.hats;
  let asked = 0;
  window.hats.wearers = () => { asked++; return wearers(); };
  for (const n of [1, 2, 3]) await window.made.takeIn(file(n));
  for (const [who, n] of [['bit', 1], ['ghost', 1]]) window.runtime.setCompanion(who, { outfit: { body: 'none', head: id(n) } });
  await settle();
  asked = 0;
  const [{ rows }] = page.hats.theirs();
  assert.deepEqual([rows.map(({ says }) => says), asked], [['Worn by 2', null, null], 1]);
  window.runtime.setCompanion('ghost', { outfit: { body: 'none', head: id(2) } });
  assert.deepEqual([page.hats.theirs()[0].rows.map(({ says }) => says), asked], [['Worn by one', 'Worn by one', null], 2], 'and anew each time');
});

both('with a hundred of them the way to a new one says why it can\'t be used', async ({ window, open }) => {
  const page = await open(window);
  for (let n = 1; n <= 100; n++) await window.made.takeIn(file(n));
  await settle();
  const make = page.find('hats:make');
  assert.equal(make.getAttribute('aria-disabled'), 'true');
  assert.ok(make.getAttribute('title').includes('100'));
  await page.click('hats:make');
  assert.equal(page.isOpen(), false);
});
