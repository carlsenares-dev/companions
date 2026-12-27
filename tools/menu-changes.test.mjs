// What is changed in the menu, and the way back of each (ui/menu/changes.js), with the real runtime: Undo puts back what was changed
// and nothing beside it.
//   node --test tools/menu-changes.test.mjs
import { live } from './lib/live.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
const { actionsFor, canByDefault, hasSwitch } = await import('../engine/catalog.js');
const { createChanges } = await import('../ui/menu/changes.js'), { createHistory } = await import('../ui/menu/history.js'), { readLook } = await import('../ui/theme.js');

async function begin(t, { everyone = null, refuses = false, weather = null } = {}) {
  const saved = new Map(), world = await live(['bit', 'clawd'], { weather, storage: { get: key => saved.get(key) ?? null, set: (key, value) => { saved.set(key, String(value)); } } }), { runtime } = world, said = [];
  t.after(() => world.close());
  let drawn = 0;
  const around = { onScreen: me => ({ on: runtime.inspect.cast.includes(me) }), toggleOnScreen: (me, on) => (refuses ? null : runtime.setOnScreen(me.design.id, on)) };
  const does = createChanges({ runtime, around, everyone, history: createHistory(), say: text => said.push(text), redraw: () => { drawn++; } });
  return { world, runtime, does, said, drawn: () => drawn, on: () => runtime.getOptions().companions, of: id => runtime.getCompanion(id) };
}

test('a skin goes back and forth, and it is said whose it was', async t => {
  const { does, of, said, drawn } = await begin(t), before = of('bit').skin;
  does.set('bit', { skin: 'gold' }, 'Gold');
  assert.equal(of('bit').skin, 'gold');
  assert.ok(drawn() > 0, 'the menu is drawn again');
  await does.undo();
  assert.equal(of('bit').skin, before);
  await does.redo();
  assert.equal(of('bit').skin, 'gold');
  assert.deepEqual(said, ['Undone: Bit: Gold', 'Redone: Bit: Gold']);
  await does.redo();
  assert.equal(said.at(-1), 'Nothing to redo');
});

test('one switch goes back to what it does by itself, and the others stay', async t => {
  const { does, of, world } = await begin(t), { design } = world.me('bit'), [one, other] = actionsFor(design).map(({ id }) => id).filter(id => hasSwitch(id) && canByDefault(design, id));
  assert.deepEqual(of('bit').does, {}, 'nothing was chosen');
  does.set('bit', { does: { [one]: false } }, 'One');
  does.set('bit', { does: { [other]: false } }, 'Other');
  assert.deepEqual(of('bit').does, { [one]: false, [other]: false });
  await does.undo();
  assert.deepEqual(of('bit').does, { [one]: false });
  await does.undo();
  assert.deepEqual(of('bit').does, {});
  does.set('bit', { does: { [one]: false } }, 'One');
  does.set('bit', { does: { [one]: null } }, 'Back to its own');
  assert.deepEqual(of('bit').does, {}, 'null takes one out');
});

test('choosing the default clears only the named switches and picks in storage', async t => {
  const { does, runtime, of } = await begin(t), key = 'companion.bit';
  const text = JSON.stringify({ does: { jetpack: 'sometimes', chair: 'rarely' }, plays: { walk: 'skip', swim: 'float' } });
  runtime.setPreference(key, text);
  runtime.readCompanion('bit', text);
  does.set('bit', { does: { jetpack: null }, plays: { walk: null } }, 'Reset');
  const saved = JSON.parse(runtime.getPreference(key));
  assert.deepEqual([of('bit').does, of('bit').plays], [{}, {}]);
  assert.deepEqual([saved.does, saved.plays], [{ chair: 'rarely' }, { swim: 'float' }]);
});

test('a hat goes back, and what is worn beside it since stays', async t => {
  const { does, runtime, of } = await begin(t), before = of('clawd').outfit;
  does.set('clawd', { outfit: { head: 'crown' } }, 'Crown');
  runtime.setCompanion('clawd', { outfit: { body: 'cape' }, skin: 'blue' });      // (another window)
  await does.undo();
  assert.deepEqual([of('clawd').outfit.head, of('clawd').outfit.body, of('clawd').skin], [before.head, 'cape', 'blue']);
});

test('a newer choice from elsewhere is never overwritten', async t => {
  const { does, runtime, of, said } = await begin(t);
  does.setAll({ size: 5 }, 'Size');
  does.set('bit', { skin: 'gold' }, 'Gold');
  runtime.setCompanion('bit', { skin: 'blue' });
  await does.undo();
  assert.equal(of('bit').skin, 'blue');
  assert.deepEqual([runtime.getOptions().size, said.at(-1)], [4, 'Undone: Size'], 'the one before it is taken');
});

test('a skin somebody has deleted since is not put back', async t => {
  const { does, runtime, world, of, said } = await begin(t), { design } = world.me('bit'), its = design.skins;
  t.after(() => { design.skins = its; });
  design.skins = { ...its, 'my-000000000001': { label: 'Sunset', colors: {} } };
  runtime.setCompanion('bit', { skin: 'my-000000000001' });
  does.set('bit', { skin: 'gold' }, 'Gold');
  design.skins = its;
  await does.undo();
  assert.deepEqual([of('bit').skin, said.at(-1)], ['gold', 'Nothing to undo']);
});

test('a press that comes when its companion is gone changes nothing, and nothing breaks', async t => {
  const { does, said, on } = await begin(t);
  does.set('my-000000000001', { skin: 'gold' }, 'Gold');
  await does.put('my-000000000001', true);
  assert.deepEqual(on(), ['bit', 'clawd']);
  await does.undo();
  assert.equal(said.at(-1), 'Nothing to undo');
});

test('a slider that is pulled is one step, however many it passes', async t => {
  const { does, runtime } = await begin(t), size = () => runtime.getOptions().size;
  for (const step of [5, 6, 7]) does.setAll({ size: step }, 'Size', { pull: 'size' });
  assert.equal(size(), 7);
  await does.undo();
  assert.equal(size(), 4);
  await does.redo();
  assert.equal(size(), 7);
});

test('of the weather only what was changed goes back', async t => {
  const { does, runtime } = await begin(t, { weather: () => import('../engine/weather/index.js') }), now = () => runtime.getOptions().weather;
  const before = now(), key = Object.keys(before).find(one => typeof before[one] === 'boolean');
  assert.ok(key, 'the weather has something to switch');
  does.setAll({ weather: { [key]: !before[key] } }, 'Snow');
  assert.equal(now()[key], !before[key]);
  await does.undo();
  assert.deepEqual(now(), before);
});

test('how the menu looks goes back, too', async t => {
  const { does, runtime } = await begin(t);
  does.setLook('density', 'compact', 'Compact list');
  assert.equal(readLook(runtime).density, 'compact');
  await does.undo();
  assert.equal(readLook(runtime).density, 'comfortable');
  does.setLook('density', 'huge', 'No such thing');
  assert.equal(readLook(runtime).density, 'comfortable');
});

test('who is on the screen: off, back on, and nothing to undo when it is as it was or didn’t happen', async t => {
  const { does, on, said } = await begin(t);
  await does.put('bit', true);
  await does.undo();
  assert.equal(said.at(-1), 'Nothing to undo');
  await does.put('bit', false);
  assert.deepEqual(on(), ['clawd']);
  await does.undo();
  assert.deepEqual([[...on()].sort(), said.at(-1)], [['bit', 'clawd'], 'Undone: Bit: Not on screen']);
  await does.redo();
  assert.deepEqual(on(), ['clawd']);
  const stuck = noHost();
  await stuck.does.put('bit', false);
  await stuck.does.undo();
  assert.equal(stuck.said.at(-1), 'Nothing to undo');
});
// (A host that doesn’t do it. There is one runtime at a time, so this one is pretended.)
function noHost() {
  const said = [], bit = { design: { id: 'bit', name: 'Bit', group: 'Pets' } }, runtime = { inspect: { all: { bit } } };
  return { said, does: createChanges({ runtime, around: { onScreen: () => ({ on: true }), toggleOnScreen: async () => { throw new Error('No'); } }, everyone: null, history: createHistory(), say: text => said.push(text), redraw() {} }) };
}

test('everyone is hidden and shown, once the host has done it; when it can’t, that is said', async t => {
  let isHidden = false, works = true;
  const everyone = { hidden: () => isHidden, hide: async on => { if (works) isHidden = on; } }, { does, said } = await begin(t, { everyone });
  await does.hide();
  assert.equal(isHidden, true);
  await does.undo();
  assert.deepEqual([isHidden, said.at(-1)], [false, 'Undone: Hide everyone']);
  works = false;
  await does.hide();
  assert.equal(said.at(-1), 'That didn’t work. Try again.');
  await does.undo();
  assert.equal(said.at(-1), 'Nothing to undo', 'what didn’t happen has no way back');
});

test('a switch of the host’s: what is so is asked for again each time, and one that is gone stays gone', async t => {
  const saved = { login: true, dock: true }, rows = () => Object.entries(saved).map(([key, on]) => ({ key, label: key, on, set: async to => { await null; saved[key] = to; } })), row = key => () => rows().find(one => one.key === key), { does, said } = await begin(t);
  await does.setRow(row('login'), false);
  assert.equal(saved.login, false);
  await does.undo();
  assert.deepEqual([saved.login, said.at(-1)], [true, 'Undone: login']);
  await does.redo();
  assert.equal(saved.login, false);
  saved.login = true;                                            // (switched back somewhere else)
  await does.setRow(row('dock'), false);
  delete saved.dock;
  await does.undo();
  assert.deepEqual([saved, said.at(-1)], [{ login: true }, 'Nothing to undo']);
});

test('a host that answers later that it couldn’t: what it put back is seen, it is said, and there is no Undo for it', async t => {
  const { does, said, drawn } = await begin(t);
  let is = 'before', answer;
  const how = { read: () => is, write: to => { is = to; return Promise.resolve(false); } };
  does.setAll({ size: 5 }, 'Size');
  does.change('All on', how, () => { is = 'all'; return new Promise(done => { answer = done; }); });
  assert.deepEqual([is, said], ['all', []], 'it is seen at once');
  is = 'before';
  const before = drawn();
  answer(false);
  await setImmediate();
  assert.equal(said.length, 1);
  assert.ok(drawn() > before, 'the menu is drawn again');
  await does.undo();
  assert.equal(said.at(-1), 'Undone: Size', 'the step before it is the next');
  // One that says nothing, or that it was done, is as ever.
  for (const says of [undefined, true, Promise.resolve(true), Promise.resolve()]) does.change('One', { read: () => is, write: to => { is = to; } }, () => { is = {}; return says; });
  await setImmediate();
  assert.equal(said.length, 2);
  // And an Undo the host can't do says so, and stays.
  is = 'before';
  does.change('Other', how, () => { is = 'other'; });
  await does.undo();
  assert.equal(said.at(-1), said[0]);
});

test('something done elsewhere that has its own way back joins in', async t => {
  const { does, said } = await begin(t), done = [];
  does.did({ name: 'Delete Pip', back: async () => { done.push('back'); }, again: async () => { done.push('again'); }, untouched: () => true });
  await does.undo();
  await does.redo();
  assert.deepEqual([done, said], [['back', 'again'], ['Undone: Delete Pip', 'Redone: Delete Pip']]);
});
