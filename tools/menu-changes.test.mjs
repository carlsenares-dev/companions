// What is changed in the menu, and the way back of each (ui/menu/changes.js), with the real runtime: Undo puts back what was changed
// and nothing beside it.
//   node --test tools/menu-changes.test.mjs
import { live } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { createStore, KEYS } from '../desktop/app/store.js';
const { actionsFor, canByDefault, hasSwitch } = await import('../engine/catalog.js'), { snowsAlways } = await import('../engine/weather-options.js');
const { createChanges } = await import('../ui/menu/changes.js'), { createHistory } = await import('../ui/menu/history.js'), { readLook } = await import('../ui/theme.js');

async function begin(t, { everyone = null, weather = null, store = null, changed } = {}) {
  const saved = new Map(), world = await live(['bit', 'clawd'], { weather, storage: store?.storage ?? { get: key => saved.get(key) ?? null, set: (key, value) => { saved.set(key, String(value)); } } }), { runtime } = world, said = [];
  store?.bind(runtime);
  t.after(() => world.close());
  let drawn = 0;
  const { createAround } = await import('../ui/around.js');
  const around = createAround({ runtime, focus: {}, redraw() {} });
  t.after(() => around.destroy());
  const does = createChanges({ runtime, around, everyone, history: createHistory({ confirm: store?.confirm, changed }), say: text => said.push(text), redraw: () => { drawn++; } });
  return { world, runtime, around, does, said, drawn: () => drawn, on: () => runtime.getOptions().companions, of: id => runtime.getCompanion(id) };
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

test('a refused Undo shows what the app has and can be tried again, even if saving to disk must wait', async t => {
  const overlay = createStore({ send: assert.fail }), disk = new Map(), errors = [];
  let refuses = false, full = false;
  const store = createStore({ report: e => errors.push(e.message), send: async (key, value) => {
    if (refuses) throw new Error('Refused');
    overlay.apply(key, value);
    if (!full) disk.set(key, value);
  } });
  const { does, of, said } = await begin(t, { store }), skin = () => of('bit').skin, first = skin();
  const at = page => JSON.parse(page.get('companion.bit')).skin;
  does.set('bit', { skin: 'gold' }, 'Gold');
  await store.allSent();
  refuses = true;
  await does.undo();
  await store.allSent();
  assert.deepEqual([errors, skin(), at(store), at(overlay), store.refused(), said.at(-1)],
    [['Refused'], 'gold', 'gold', 'gold', [], 'That didn’t work. Try again.']);
  await does.redo();
  assert.equal(said.at(-1), 'Nothing to redo');
  refuses = false;
  full = true;
  await does.undo();
  assert.deepEqual([skin(), at(overlay), at(disk), said.at(-1)], [first, first, 'gold', 'Undone: Bit: Gold']);
  await does.redo();
  assert.deepEqual([skin(), at(overlay)], ['gold', 'gold']);
});

test('when the app refuses only the last key of a snow Undo, the whole press can be tried again', async t => {
  let refuses = true;
  const app = new Map(), store = createStore({ report() {}, send: async (key, value) => {
    if (refuses && key === 'weather' && value === 'off') throw new Error('Refused');
    app.set(key, value);
  } });
  const { runtime, does, said } = await begin(t, { store, weather: () => import('../engine/weather/index.js') });
  const now = () => runtime.getOptions().weather, before = now();
  does.setAll({ weather: { kind: 'snow', often: 'often' } }, 'Snow');
  await store.allSent();
  const snow = now();
  await does.undo();
  assert.deepEqual([now(), app.get('weather.started'), app.get('weather.often'), said.at(-1)],
    [snow, String(snow.started), 'often', 'That didn’t work. Try again.']);
  refuses = false;
  await does.undo();
  assert.deepEqual([now(), said.at(-1)], [before, 'Undone: Snow']);
});

test('a late refusal of Undo leaves a newer choice alone and waits for no other key', async t => {
  const answer = Promise.withResolvers(), other = Promise.withResolvers();
  let delay = false;
  const store = createStore({ report() {}, send: async key => {
    if (key === 'other') return other.promise;
    if (delay) { delay = false; return answer.promise; }
  } });
  const { does, of, said } = await begin(t, { store });
  does.set('bit', { skin: 'gold' }, 'Gold');
  await store.allSent();
  store.set('other', 'waiting');
  delay = true;
  const undo = does.undo();
  await setImmediate();
  assert.deepEqual(said, []);
  does.set('bit', { skin: 'blue' }, 'Blue');
  answer.reject(new Error('Refused'));
  await undo;
  assert.deepEqual([of('bit').skin, said.at(-1)], ['blue', 'That didn’t work. Try again.']);
  other.resolve();
  await store.allSent();
  assert.equal(JSON.parse(store.get('companion.bit')).skin, 'blue');
});

test('Undo of a pull waits for its last sample and uses the last size the app accepted', async t => {
  const answer = Promise.withResolvers();
  const store = createStore({ report() {}, send: (key, value) => key === KEYS.size && value === '7' ? answer.promise : undefined });
  const { does, runtime, said } = await begin(t, { store });
  for (const size of [5, 6, 7]) does.setAll({ size }, 'Size', { pull: 'size' });
  const back = does.undo();
  await setImmediate();
  assert.deepEqual([runtime.getOptions().size, said], [7, []]);
  answer.reject(new Error('Refused'));
  await back;
  assert.deepEqual([runtime.getOptions().size, said.at(-1)], [4, 'Undone: Size']);
  await does.redo();
  assert.equal(runtime.getOptions().size, 5, 'the middle sample never went to the app');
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
  const text = JSON.stringify({ does: { drip: 'sometimes', chair: 'rarely' }, plays: { walk: 'skip', swim: 'float' } });
  runtime.setPreference(key, text);
  runtime.readCompanion('bit', text);
  does.set('bit', { does: { drip: null }, plays: { walk: null } }, 'Reset');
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

test('a tray choice that looks like an older Hide leaves neither Hide nor Show to undo', async t => {
  const { hiding } = await import('../desktop/app/menu-rows.js');
  const everyone = hiding({ isNow: false, ask: async on => everyone.heard(on) });
  const { does, said } = await begin(t, { everyone });
  await does.hide();
  await does.hide();
  everyone.heard(true);
  await does.undo();
  assert.deepEqual([everyone.hidden(), said.at(-1)], [true, 'Nothing to undo']);
});

test('an outside skin retires the older choices for that skin alone, even on Redo', async t => {
  const { does, runtime, of, said } = await begin(t);
  does.setAll({ size: 5 }, 'Size');
  does.set('bit', { skin: 'gold' }, 'Gold');
  does.set('clawd', { skin: 'gold' }, 'Gold');
  does.set('bit', { skin: 'blue' }, 'Blue');
  runtime.setCompanion('bit', { skin: 'gold' });
  await does.undo();
  await does.undo();
  assert.deepEqual([of('bit').skin, of('clawd').skin, said.at(-1)], ['gold', 'original', 'Undone: Size']);
  does.set('bit', { skin: 'blue' }, 'Blue');
  does.set('bit', { skin: 'original' }, 'Original');
  await does.undo();
  await does.undo();
  runtime.setCompanion('bit', { skin: 'blue' });
  await does.redo();
  assert.deepEqual([of('bit').skin, said.at(-1)], ['blue', 'Nothing to redo']);
});

test('a choice seen between two presses stays newer than the first, even if its value comes back', async t => {
  const { does, runtime, of, said } = await begin(t);
  does.set('bit', { skin: 'gold' }, 'Gold');
  runtime.setCompanion('bit', { skin: 'blue' });
  does.set('bit', { skin: 'original' }, 'Original');
  await does.undo();
  runtime.setCompanion('bit', { skin: 'gold' });
  await does.undo();
  assert.deepEqual([of('bit').skin, said.at(-1)], ['gold', 'Nothing to undo']);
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

test('a skin whose file wasn’t there when another one was chosen is chosen again by Undo', async t => {
  const { does, runtime, of, said } = await begin(t), mine = 'my-000000000001';
  runtime.setCompanion('bit', { skin: mine, parachute: { color: mine } });
  does.set('bit', { skin: 'red' }, 'Red');
  does.set('bit', { skin: 'original' }, 'Original');
  does.set('bit', { parachute: { color: 'match' } }, 'Same as skin');
  await does.undo();
  assert.deepEqual([of('bit').parachute.color, of('bit').skin], [mine, 'original']);
  await does.undo();
  assert.equal(of('bit').skin, 'red');
  await does.undo();
  assert.deepEqual([of('bit').skin, said], [mine, ['Undone: Bit: Same as skin', 'Undone: Bit: Original', 'Undone: Bit: Red']]);
  await does.redo();
  assert.equal(of('bit').skin, 'red');
});

test('a hat, clothes and a pattern that weren’t there when others were chosen are chosen again by Undo', async t => {
  const { does, runtime, of, said } = await begin(t), chosen = () => { const { outfit: { head, body }, parachute: { pattern } } = of('clawd'); return [head, body, pattern]; };
  runtime.setCompanion('clawd', { outfit: { head: 'halo', body: 'spacesuit' }, parachute: { pattern: 'stars' } });
  does.set('clawd', { outfit: { head: 'crown' } }, 'Crown');
  does.set('clawd', { outfit: { body: 'cape' } }, 'Hero cape');
  does.set('clawd', { parachute: { pattern: 'stripes' } }, 'Stripes');
  assert.deepEqual(chosen(), ['crown', 'cape', 'stripes']);
  for (let i = 0; i < 3; i++) await does.undo();
  assert.deepEqual([chosen(), said], [['halo', 'spacesuit', 'stars'], ['Undone: Clawd: Stripes', 'Undone: Clawd: Hero cape', 'Undone: Clawd: Crown']]);
  await does.redo();
  assert.deepEqual(chosen(), ['crown', 'spacesuit', 'stars']);
});

test('clothes that have gone since are not put back', async t => {
  const { does, world, of, said } = await begin(t), { design } = world.me('clawd'), its = design.clothes;
  t.after(() => { design.clothes = its; });
  design.clothes = { ...its, 'my-suit': 'Suit' };
  does.set('clawd', { outfit: { body: 'my-suit' } }, 'Suit');
  does.set('clawd', { outfit: { body: 'cape' } }, 'Hero cape');
  design.clothes = its;
  await does.undo();
  assert.deepEqual([of('clawd').outfit.body, said.at(-1)], ['cape', 'Nothing to undo']);
});

test('a block that has gone since is not put back, one that is here is', async t => {
  const { does, runtime, of, said } = await begin(t), builder = testDesign('gardener'), { block } = JSON.parse(readFileSync(new URL('./blocks/stripe.json', import.meta.url), 'utf8'));
  await runtime.addDesign(builder);
  runtime.setBlocks([block]);
  const set = (choice, name) => does.set(builder.id, { block: choice }, name), chosen = () => of(builder.id).block;
  set(`block:${block.id}`, 'Stripe'); set('linen', 'Linen'); set('own', 'Its own');
  await does.undo();
  assert.equal(chosen(), 'linen');
  await does.undo();
  assert.equal(chosen(), `block:${block.id}`);
  await does.redo();
  runtime.setBlocks([]);
  await does.undo();
  assert.notEqual(chosen(), `block:${block.id}`);
  assert.notEqual(said.at(-1), 'Undone: Gardener: Linen');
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

for (const order of [['stop', 'rarely'], ['rarely', 'stop']]) test(`snow without a break is back after Undo of another choice, and still stopped where somebody stopped it (always, ${order.join(', ')})`, async t => {
  const { does, runtime } = await begin(t, { weather: () => import('../engine/weather/index.js') }), now = () => runtime.getOptions().weather;
  const choose = often => does.setAll({ weather: { kind: 'snow', often } }, 'Snow');
  choose('always');
  assert.equal(snowsAlways(now()), true);
  const { started } = now();
  for (const step of order) if (step === 'stop') assert.equal(runtime.commands.stopSnow(), true); else choose(step);
  for (const turn of ['Undo', 'Undo once more, after Redo']) {
    await does.undo();
    assert.deepEqual([now().often, now().started, snowsAlways(now())], ['always', started, false], turn);
    await does.redo();
    assert.equal(now().often, 'rarely');
  }
  // What wasn't stopped snows again.
  choose('always');
  choose('often');
  await does.undo();
  assert.deepEqual([now().often, snowsAlways(now())], ['always', true]);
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

test('a switch that goes back because the screen gave no answer, or a refusal, says so, and not when somebody has pressed it again', async t => {
  const { runtime, around, does, said, on } = await begin(t);
  runtime.setOnScreen('bit', false);
  // (As in the app: shown at once, and the screen's own list again when it says otherwise.)
  const answers = [];
  around.toggleOnScreen = (me, to) => {
    runtime.setOnScreen('bit', to);
    const { promise, resolve } = Promise.withResolvers();
    answers.push((answer, now) => { runtime.setOnScreen('bit', now); resolve(answer); });
    return promise;
  };
  let putting = does.put('bit', true);
  answers.shift()({ id: 'bit' }, false);
  await putting;
  assert.deepEqual([on(), said.splice(0)], [['clawd'], ['That didn’t work. Try again.']]);
  putting = does.put('bit', true);
  answers.shift()({ refused: { text: 'The disk is full.' } }, false);
  await putting;
  assert.deepEqual([on(), said.splice(0)], [['clawd'], ['The disk is full.']]);
  // It is there, and only that isn't kept: the host says that itself (its notice).
  putting = does.put('bit', true);
  answers.shift()({ refused: { text: 'Not saved' } }, true);
  await putting;
  assert.deepEqual([on().includes('bit'), said], [true, []]);
  runtime.setOnScreen('bit', false);
  const first = does.put('bit', true), second = does.put('bit', false);
  answers.shift()({ id: 'bit' }, false);
  answers.shift()({ id: 'bit' }, false);
  await Promise.all([first, second]);
  assert.deepEqual([on(), said], [['clawd'], []], 'it is as the last press wants it');
});

test('a Show me visitor is still off until Undo brings it back as a member', async t => {
  const { world, runtime, around, does, on } = await begin(t), bit = world.me('bit');
  const membership = () => [around.onScreen(bit).on, on().includes('bit'), JSON.parse(runtime.getPreference('onScreen')).includes('bit')];
  await does.put('bit', false);
  assert.deepEqual(membership(), [false, false, false]);
  let answer;
  runtime.showMe.play('bit', 'poppixel', { puff: true }).then(done => { answer = done; });
  await world.until(() => runtime.inspect.cast.includes(bit));
  assert.deepEqual(membership(), [false, false, false]);
  await does.undo();
  assert.deepEqual(membership(), [true, true, true]);
  await world.until(() => answer);
  assert.ok(answer.played);
  assert.deepEqual(membership(), [true, true, true]);
  around.stopped('bit');
  assert.ok(around.onScreen(bit).waits, 'a member stopped on another screen still counts');
});

test('putting Bit on screen takes its place before Gold, even with its answer still to come', async t => {
  const { runtime, around, does, on, of } = await begin(t), skin = () => of('bit').skin, first = skin();
  runtime.setOnScreen('bit', false);
  const answer = Promise.withResolvers();
  around.toggleOnScreen = (me, to) => { runtime.setOnScreen(me.design.id, to); if (to) return answer.promise; };
  const putting = does.put('bit', true);
  does.set('bit', { skin: 'gold' }, 'Gold');
  await does.undo();
  assert.deepEqual([on().includes('bit'), skin()], [true, first]);
  answer.resolve();
  await putting;
  await does.redo();
  assert.equal(skin(), 'gold', 'the earlier answer leaves the later Redo');
  await does.undo();
  assert.deepEqual([on().includes('bit'), skin()], [true, first]);
  await does.undo();
  assert.deepEqual(on(), ['clawd']);
  const again = does.put('bit', true);
  does.set('bit', { skin: 'gold' }, 'Gold');
  await again;
  await does.undo();
  assert.deepEqual([on().includes('bit'), skin()], [true, first]);
  await does.undo();
  assert.deepEqual(on(), ['clawd']);
});

test('Undo waits for a temporary switch without saving the menu lists', async t => {
  let on = false, writes = 0;
  const { does, said } = await begin(t, { changed: () => { writes++; } }), answer = Promise.withResolvers();
  const row = () => ({ key: 'letMove', label: 'Move', temporary: true, on, set: async to => { await answer.promise; on = to; } });
  const setting = does.setRow(row, true), back = does.undo();
  await setImmediate();
  assert.deepEqual(said, []);
  answer.resolve();
  await Promise.all([setting, back]);
  assert.deepEqual([on, said, writes], [false, ['Undone: Move'], 0]);
  await does.redo();
  assert.deepEqual([on, writes], [true, 0]);
  does.setAll({ size: 5 }, 'Size');
  assert.equal(writes, 1);
});

test('Undo waits for a host switch and a refused press leaves the earlier Redo', async t => {
  const { runtime, does, said } = await begin(t), answer = Promise.withResolvers();
  let on = false;
  const row = () => ({ key: 'dock', label: 'Dock', on, set: async to => { if (to) await answer.promise; on = to; } });
  does.setAll({ size: 5 }, 'Size');
  const setting = does.setRow(row, true), back = does.undo();
  await setImmediate();
  assert.deepEqual([runtime.getOptions().size, said], [5, []]);
  answer.resolve();
  await Promise.all([setting, back]);
  assert.deepEqual([on, said], [false, ['Undone: Dock']]);
  const no = Promise.withResolvers();
  let value = 'all';
  does.change('All off', { read: () => value, write: to => { value = to; } }, () => { value = 'none'; return no.promise; });
  value = 'all';
  no.resolve(false);
  await does.redo();
  assert.deepEqual([on, said.at(-1)], [true, 'Redone: Dock']);
});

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
