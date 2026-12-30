import { settle, skinsPage } from './lib/skins-page.mjs';
import { quietly, world } from './lib/skin-hosts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFileSync } from 'node:fs';
import { testDesign } from './skin/test-design.mjs';
import { writeColor, writeHat } from '../engine/own-file.js';
import { bindMade } from '../runtime/made.js';
import { createBlocksMenu } from '../ui/blocks-menu.js';
import { createColorsMenu } from '../ui/colors-menu.js';
import { createUndo } from '../ui/undo.js';
import { theirsOf } from '../ui/menu/pages/make-yours.js';

const example = name => readFileSync(new URL('./blocks/' + name + '.json', import.meta.url), 'utf8');
const stripe = example('stripe'), { id } = JSON.parse(stripe).block, choice = 'block:' + id;
const HAT = { id: 'my-000000000003', name: 'Cap', colors: { a: '#112233' }, rows: ['aaaa', 'aaaa'] };
const builder = testDesign('gardener'), chosen = builder.id;
async function open(t, host, onBlock) {
  const w = world(host, { designs: { [chosen]: builder } }), window = await w.open();
  t.after(window.close);
  const page = skinsPage(t, window, { chosen, looks: 'blocks', blocks: window.blocks, onBlock });
  await window.made.takeIn(stripe);
  await settle();
  return { w, window, page };
}

for (const host of ['app', 'preview']) test(host + ' offers yours first, replaces the picture, and keeps the choice across delete and Undo', async t => {
  const { w, page, window } = await open(t, host), { runtime, made } = window;
  const choices = () => page.row.querySelectorAll('[data-focus^="block:"]').map(el => el.dataset.focus);
  assert.deepEqual(choices(), [choice, ...Object.keys(builder.blocks).map(kind => 'block:' + kind)]);
  assert.equal(page.find('blocks:make'), null);
  runtime.later.set('cat', {});
  runtime.setPreference('companion.cat', JSON.stringify({ block: choice }));
  await page.click(choice);
  assert.equal(runtime.getCompanion(chosen).block, choice);
  assert.equal(page.find(choice).getAttribute('aria-pressed'), 'true');
  assert.match(page.lines()[0].text, /Used by .+, cat/);
  assert.deepEqual(page.lines()[0].buttons, ['Copy', 'Save as a file', 'Delete']);
  const before = page.find(choice).querySelector('canvas'), changed = stripe.replace('#b5483a', '#123456');
  assert.ok(before);
  await bindMade(runtime, window.host).save(id, changed, made.otherFiles().find(file => file.id === id).rev);
  await settle();
  assert.notEqual(page.find(choice).querySelector('canvas'), before);
  await page.click('blocks:save:' + id);
  assert.equal(w.app ? w.app.savedAs.at(-1) : page.log.at(-1), changed);
  await page.click('blocks:copy:' + id);
  assert.equal(choices().filter(kind => kind.startsWith('block:my-')).length, 2);
  assert.equal(runtime.getCompanion(chosen).block, choice);
  await page.click('blocks:delete:' + id);
  assert.equal(page.find(choice), null);
  assert.match(page.find('kind:blocks').getAttribute('aria-label'), /Not here right now/);
  const [gone] = (await window.drafts.deleted()).rows;
  assert.equal(gone.id, id);
  assert.ok(page.blocks.pictureOf(gone, { w: 40, h: 40 }));
  await page.click('blocks:undo:' + id);
  assert.equal(page.find(choice).getAttribute('aria-pressed'), 'true');
  await page.click('block:linen');
  assert.equal(runtime.getCompanion(chosen).block, 'linen');
});

test('New and Change only call the supplied block editor', async t => {
  const visits = [], { page } = await open(t, 'preview', (...args) => visits.push(args));
  await page.click('blocks:make');
  await page.click(choice);
  await page.click('blocks:change:' + id);
  page.blocks.theirs()[0].rows[0].does.open();
  assert.deepEqual(visits, [[chosen, { block: null }], [chosen, { block: id }], [chosen, { block: id }]]);
});

test('Make your own shows both pictures without a player skin and says who builds with them once', async t => {
  const window = await world('preview').open();
  t.after(window.close);
  const page = skinsPage(t, window, { blocks: window.blocks });
  await window.made.takeIn(stripe);
  await window.made.takeIn(example('pip').replace('"version"', '"later": true, "version"'));
  await settle();
  const mine = { theirs: () => ({ rows: [], lines: [] }) };
  const { rows, lines } = theirsOf({ still: (_, make) => make() }, { around: { mine, ownBlocks: page.blocks } });
  assert.deepEqual(lines.map(one => one.text), ['Player skins build with these blocks.']);
  assert.deepEqual(rows.map(row => row.name).sort(), ['Pip', 'Stripe']);
  for (const row of rows) {
    assert.equal(row.home, null);
    assert.ok(row.picture({ w: 32, h: 32 }));
    assert.equal(row.does.open, undefined);
    assert.equal(!!row.does.copy, row.name === 'Stripe');
  }
  assert.equal(page.find('kind:blocks'), null);
});

test('on Make your own the keyboard is on a block or a color again when Undo has brought it back', async t => {
  const { window } = await open(t, 'preview'), color = 'my-000000000002', asked = [];
  await window.made.takeIn(writeColor({ color: { id: color, name: 'Pink', colors: ['#ff6fa8'] } }));
  await settle();
  const container = document.createElement('div');
  document.body.append(container);
  const undo = createUndo({ container, redraw() {} });
  const ctx = { runtime: window.runtime, blocks: window.blocks, colors: window.colors, undo, redraw() {}, deletedChanged() {}, did() {}, sees: () => true,
    visits: { during: job => job, tell: assert.fail }, focus: (...keys) => asked.push(keys) };
  for (const [part, its] of [[createBlocksMenu(ctx), id], [createColorsMenu(ctx), color]]) {
    const row = () => part.theirs()[0].rows.find(one => one.id === its || one.gone);
    await row().does.remove(true); await settle();
    await row().gone.undo.does(); await settle();
    assert.equal(row().focus, 'yours:' + its);
    assert.ok(asked.at(-1).includes(row().focus), `${asked.at(-1)}`);
    part.destroy();
  }
  undo.destroy();
});

test('what can be had is given when a list beside it can’t be, and that one has its turn again', () => quietly(async () => {
  const window = await world('preview').open(), { setBlocks } = window.runtime, hats = [], { setHats } = window.runtime;
  window.runtime.setHats = list => { hats.push(list.length); return setHats?.(list); };
  window.runtime.setBlocks = async () => { throw new Error('its code can’t be had'); };
  await window.made.takeIn(stripe);
  await window.made.takeIn(writeHat({ for: 'everyone', hat: HAT }));
  await settle();
  assert.equal(hats.at(-1), 1);
  let given = 0;
  window.runtime.setBlocks = list => { given = list.length; return setBlocks?.(list); };
  await window.made.takeIn(writeHat({ for: 'everyone', hat: { ...HAT, id: 'my-000000000004' } }));
  await settle();
  assert.deepEqual([given, hats.at(-1)], [1, 2]);
  window.close();
}));
