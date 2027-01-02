import { settle, skinsPage } from './lib/skins-page.mjs';
import { on, press, send, type } from './lib/pretend-page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { quietly, world } from './lib/skin-hosts.mjs';
import { bringColors, colorId } from '../engine/skins.js';
import { writeColor } from '../engine/own-file.js';
import { chooseColor } from '../maker/editor/chooser.js';
import { skinName } from '../ui/content.js';

async function choosing(t) {
  const window = await world('preview').open();
  window.runtime.setColors = bringColors;
  const page = skinsPage(t, window, { colors: window.colors, choose: chooseColor });
  t.after(() => { window.close(); bringColors([]); });
  await page.click('colors:make');
  type(page.find('code'), '#FF6FA8');
  return { window, page };
}

test('Undo says why a deleted color cannot come back when a file with the same color was opened', async t => {
  const { window, page } = await choosing(t);
  await page.click('chooser:done');
  const id = colorId(window.chosen('bit'));
  await page.click('colors:delete:' + id);
  await window.made.takeIn(writeColor({ color: { id: 'my-000000000001', name: 'Pink', colors: ['#ff6fa8'] } }));
  await page.click('colors:undo:' + id);
  assert.ok(page.words().some(text => text.includes('Pink is here already.')));
  assert.equal(window.colors.get(id), null);
});

test('Done can be undone and redone without taking away the color', async t => {
  const { window, page } = await choosing(t);
  window.runtime.setCompanion('bit', { skin: 'blue' });
  await page.click('chooser:done');
  const skin = window.chosen('bit');
  assert.ok(colorId(skin));
  assert.match(await page.back(), /Pink/);
  assert.equal(window.chosen('bit'), 'blue');
  assert.equal(window.colors.get(colorId(skin)).colors[0], '#FF6FA8');
  await page.again();
  assert.equal(window.chosen('bit'), skin);
});

test('Escape and a click outside leave a pending Done alone', async t => {
  const { window, page } = await choosing(t);
  const pending = Promise.withResolvers(), use = window.colors.use, trial = page.trial;
  window.colors.use = async (...args) => { await pending.promise; return use(...args); };
  await page.click('chooser:done');
  press(on(), 'Escape');
  await settle();
  assert.equal(page.trial, trial);
  send(page.row, 'pointerdown');
  send(page.row, 'click');
  await settle();
  assert.equal(page.trial, trial);
  pending.resolve();
  await settle();
  assert.equal(page.trial, null);
  assert.equal(page.focus(), 'skin:' + window.chosen('bit'));
});

test('Done works again after a rejected save', async t => {
  const { window, page } = await choosing(t), use = window.colors.use;
  window.colors.use = async () => { throw new Error('disk'); };
  await quietly(() => page.click('chooser:done'));
  window.colors.use = use;
  await page.click('chooser:done');
  assert.ok(colorId(window.chosen('bit')));
});

test('without a color of one’s own there is no empty place for its line, and with one there is', async t => {
  const window = await world('preview').open(), page = skinsPage(t, window, { colors: window.colors, choose: chooseColor }), place = () => page.row.querySelectorAll('.own-colors').length;
  t.after(() => { window.close(); bringColors([]); });
  window.runtime.setColors = bringColors;
  assert.equal(place(), 0);
  await page.click('colors:make');
  assert.equal(place(), 1, 'where one is chosen');
  type(page.find('code'), '#FF6FA8');
  await page.click('chooser:done');
  assert.equal(place(), 1);
  window.runtime.setCompanion('bit', { skin: 'blue' });
  await page.again();
  assert.equal(place(), 1, 'nothing moves when another one is worn');
});

test('an outside dot stays put until the click and gets that very click', async t => {
  const { window, page } = await choosing(t), dot = page.find('skin:red');
  send(dot, 'pointerdown');
  await settle();
  assert.ok(page.trial);
  send(dot, 'click', { detail: 1 });
  await settle();
  assert.equal(page.trial, null);
  assert.equal(window.chosen('bit'), 'red');
});

test('selecting the code and releasing outside leaves the chooser open', async t => {
  const { page } = await choosing(t), trial = page.trial;
  send(page.find('code'), 'pointerdown', { pointerId: 7 });
  send(page.row, 'pointerup', { pointerId: 7 });
  send(page.row, 'click', { pointerId: 7, detail: 1 });
  await settle();
  assert.equal(page.trial, trial);
});

for (const dots of ['dots', 'pictures']) test('choose, cancel, wear and bring back with ' + dots, async t => {
  const window = await world('preview').open(), { runtime, colors } = window;
  runtime.setColors = bringColors;
  const page = skinsPage(t, window, { dots, colors, choose: chooseColor });
  t.after(() => { window.close(); bringColors([]); });
  await page.click('colors:make');
  assert.equal(page.focus(), 'shades');
  assert.equal(page.find('colors:make').getAttribute('aria-label'), 'New color');
  assert.equal(page.trial.colors[0], page.all.bit.look.main);
  const field = on(), trial = page.trial.id;
  field.box = [0, 0, 100, 100];
  send(field, 'pointerdown', { pointerId: 7, clientX: 0, clientY: 0 });
  assert.equal(page.trial.colors[0], '#FFFFFF');
  send(field, 'pointermove', { pointerId: 7, clientX: 0, clientY: 100 });
  assert.equal(page.trial.colors[0], '#000000');
  assert.equal(page.trial.id, trial);
  send(field, 'pointerup', { pointerId: 7 });
  press(on(), 'ArrowLeft');
  assert.equal(window.chosen('bit'), 'original');
  type(page.find('code'), '#FF6FA8');
  assert.equal(page.trial.colors[0], '#FF6FA8');
  const cast = [{ id: 'bit', settings: runtime.getCompanion('bit') }];
  assert.deepEqual(page.colors.prepare(cast), [page.trial]);
  assert.equal(cast[0].trial(page.all.bit.design, {}).skinColor, '#FF6FA8');
  assert.equal(colors.list().colors.length, 0);
  assert.equal(window.chosen('bit'), 'original');
  runtime.setCompanion('bit', { skin: 'blue' });
  press(on(), 'Escape');
  await settle();
  assert.equal(page.focus(), 'colors:make');
  assert.equal(page.trial, null);
  assert.equal(window.chosen('bit'), 'blue');
  await page.click('colors:make');
  send(page.row, 'pointerdown');
  send(page.row, 'click');
  await settle();
  assert.equal(page.trial, null);
  assert.equal(colors.list().colors.length, 0);
  await page.click('colors:make');
  type(page.find('code'), '#FF6FA8');
  await page.click('chooser:done');
  const skin = window.chosen('bit'), id = colorId(skin);
  assert.ok(id);
  assert.equal(page.focus(), 'skin:' + skin);
  assert.deepEqual([skinName(page.all.bit.design, skin), page.find(page.focus()).getAttribute('aria-label')], ['Pink', 'Pink #FF6FA8'], 'a short name to read, all of it to hear');
  assert.equal(page.find(page.focus()).getAttribute('aria-pressed'), 'true');
  assert.deepEqual(page.lines()[0].buttons, ['Save as a file', 'Delete']);
  runtime.setCompanion('ghost', { parachute: { color: skin } });
  page.redraw(); await settle();
  assert.match(page.lines()[0].text, /Used by one other/);
  const [its] = page.colors.theirs()[0].rows, colorOf = picture => picture?.children[0]?.style.background;
  assert.deepEqual(Object.keys(its.does), ['save', 'remove']);
  assert.deepEqual([colorOf(its.picture()), colorOf(page.colors.pictureOf({ id: its.id, value: '#FF6FA8' })), page.colors.pictureOf({ id: 'my-000000000009', value: false })], ['#FF6FA8', '#FF6FA8', null],
    'its tile shows the color, among the deleted ones too, and nothing of one that only a newer version knows');
  await page.click('colors:save:' + id);
  assert.ok(page.log.some(text => text.includes('companion-color')));
  await page.key('colors:delete:' + id);
  assert.equal(colors.get(id), null);
  assert.equal(window.chosen('bit'), skin);
  await page.back();
  assert.equal(colors.get(id).colors[0], '#FF6FA8');
  assert.equal(page.find('skin:' + skin).getAttribute('aria-pressed'), 'true');
});
