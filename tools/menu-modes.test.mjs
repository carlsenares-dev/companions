import { openPage, press } from './lib/pretend-page.mjs';
import { draw } from '../ui/menu/tree.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { createHistory } from '../ui/menu/history.js';
const { createChanges } = await import('../ui/menu/changes.js');
const { menuModes } = await import('../ui/menu/modes.js');

const { everyone } = await import('../ui/menu/pages/everyone.js');
const { activity } = await import('../ui/menu/pages/moves.js');
const { createPlace } = await import('../ui/menu/place.js');
function page(modes, reducedMotion = true) {
  const place = createPlace(), saved = [];
  place.go('everyone');
  const does = {
    modes, place, onScreen: () => [], isHidden: () => false, isNarrow: () => false, shows() {}, notices: () => [],
    isPlaying: () => false, host: { settings: {} }, has: { together: true, animations: true },
    runtime: { inspect: { all: {} }, getCompanion: () => ({}), getOptions: () => ({ size: 4, activity: 'normal', gatherings: 'normal', events: {}, reducedMotion }) },
    setAll: change => saved.push(change), set: (id, change) => saved.push(change), lay(tree) { this.menu = tree; },
  };
  return { place, does, saved, all: () => everyone(place, does), one: () => activity({ tab: 'moves', id: 'bit' }, does) };
}
const nodes = tree => [tree, ...(tree.children ?? []).flatMap(nodes)];
const texts = tree => nodes(tree).filter(node => typeof node === 'string');
const focuses = tree => nodes(tree).map(node => node.props?.['data-focus']).filter(Boolean);

function setup(chosen = true) {
  let state = { mode: 'lively', chosen }, own = null, clock = 0, steps = 0;
  const said = [], history = createHistory({ changed: () => steps++ });
  const runtime = { inspect: { all: { bit: { design: { id: 'bit', name: 'Bit' } } } } };
  const does = { runtime, ...createChanges({ runtime, history, say: text => said.push(text), redraw() {} }) };
  const host = {
    now: () => state, of: () => own,
    set: async mode => {
      state = { mode, chosen: true, ...(mode === 'wild' && { back: state.mode, until: ++clock }) };
      return true;
    },
    stay: async on => { state.until = on ? null : ++clock; return true; },
    setOf: async (id, mode) => { own = mode; return true; },
  };
  return { modes: menuModes(host, does), host, history, said, steps: () => steps, expire: () => host.set(state.back) };
}

test('the first choice counts even on Lively and has no Undo', async () => {
  const { modes, history, steps } = setup(false);
  modes.set('lively');
  assert.equal(await history.undo(), null);
  assert.equal(modes.now().chosen, true);
  modes.set('lively');
  modes.set('relaxed');
  await history.undo();
  assert.equal(steps(), 1);
  assert.equal(modes.now().mode, 'lively');
});

test('refused changes leave the choice and say why', async () => {
  const { modes, host, history, said } = setup();
  await host.set('wild');
  host.set = host.stay = host.setOf = async () => false;
  modes.set('ambient');
  modes.stay(true);
  modes.setOf('bit', 'still');
  assert.equal(await history.undo(), null);
  assert.equal(modes.now().mode, 'wild');
  assert.equal(modes.of('bit'), null);
  assert.deepEqual(said, Array(3).fill('That didn’t work. Try again.'));
});

test('menu clicks wait for each answer, but a menu bar choice supersedes a late answer', async () => {
  for (const outside of [true, false]) {
    const { modes, host, steps, history } = setup();
    const set = host.set;
    let answer;
    host.set = mode => { set(mode); return new Promise(resolve => { answer = resolve; }); };
    modes.set('ambient');
    host.set = set;
    if (outside) await set('relaxed'); else modes.set('relaxed');
    answer(true);
    await setImmediate();
    assert.equal(steps(), outside ? 0 : 2);
    assert.equal(modes.now().mode, 'relaxed');
    await history.undo();
    assert.equal(modes.now().mode, outside ? 'relaxed' : 'ambient');
    await history.undo();
    assert.equal(modes.now().mode, outside ? 'relaxed' : 'lively');
  }
});

test('events describe the screen without locking the switch or hiding an existing veto', async () => {
  const { readFileSync } = await import('node:fs');
  const design = JSON.parse(readFileSync(new URL('../companions/bit/design.json', import.meta.url)));
  const { all, does } = page(setup().modes);
  const me = { design, chosen: { does: {} } };
  does.runtime.inspect.all.bit = me;
  does.around = { onScreen: () => ({}) };
  does.runtime.inspect.whyNot = (id, what) => {
    assert.equal(id, null);
    return what === 'bugs' ? [{ why: 'mode', mode: 'ambient' }] : null;
  };
  assert.ok(!texts(all()).includes('Not in Ambient'));
  does.onScreen = () => ['bit'];
  assert.ok(texts(all()).includes('Not in Ambient'));
  assert.equal(button(all(), 'event:bugs')['aria-disabled'], null);
  me.chosen.does.pests = false;
  assert.ok(texts(all()).includes('Off on their own pages'));
  assert.ok(!texts(all()).includes('Not in Ambient'));
});

test('move hints use the catalog, play name or moment and never replace a refusal', async () => {
  const { wordsOf } = await import('../ui/menu/pages/moves.js');
  const at = page(setup().modes);
  at.place.go('one', { id: 'bit' });
  at.does.cannotShow = () => false;
  const inspect = at.does.runtime.inspect, row = { id: 'attack', key: 'pests:bug' };
  assert.equal(wordsOf(at, row), null);
  for (const reasons of [null, [], [{ why: 'one' }], [{ why: 'everyone' }], [{ why: 'still' }]]) {
    inspect.whyNot = () => reasons;
    assert.equal(wordsOf(at, row), null);
  }
  const asked = [];
  inspect.whyNot = (id, what) => {
    asked.push([id, what]);
    return [{ why: 'one' }, { why: 'mode', mode: 'ambient' }, { why: 'mode', mode: 'relaxed' }];
  };
  const play = 'bit.my-000000000001';
  for (const move of [row, { id: 'jetpack' }, { own: {}, as: 'idle', key: play }, { own: {}, as: 'sleep', key: 'nap' }]) {
    assert.equal(wordsOf(at, move), 'Not in Ambient');
  }
  for (const other of [{ run() {} }, { own: { isNew: true } }, { own: { isChanged: true } }]) assert.equal(wordsOf(at, other), null);
  assert.equal(wordsOf(at, { ...row, words: 'Not in Gold' }), 'Not in Gold');
  at.does.cannotShow = () => true;
  assert.equal(wordsOf(at, row), 'No preview');
  assert.deepEqual(asked, ['attack', 'jetpack', play, 'sleep'].map(id => ['bit', id]));
});

test('Still follows the screen only for a companion without its own choice', async () => {
  const { stillInMode } = await import('../ui/menu/modes.js');
  const { modes, history } = setup(false), { one, does, place } = page(modes);
  place.pop = 'mode';
  assert.deepEqual(texts(one()), ['Mode', 'Same as everyone (Still)']);
  assert.deepEqual(does.menu.children.map(node => node.props.key), ['null', 'line 1', 'ambient', 'relaxed', 'lively', 'still']);
  assert.ok(stillInMode(does, 'bit'));
  modes.setOf('bit', 'relaxed');
  assert.equal(stillInMode(does, 'bit'), false);
  await history.undo();
  assert.ok(stillInMode(does, 'bit'));
  modes.set('lively');
  modes.setOf('bit', 'still');
  assert.ok(stillInMode(does, 'bit'));
  assert.deepEqual(texts(one()), ['Mode', 'Still']);
});

test('Enter and Space choose the highlighted first mode', () => {
  for (const key of ['Enter', ' ']) {
    const { modes } = setup(false), { all } = page(modes, false);
    const { body, find } = openPage();
    draw(body, [nodes(all()).find(node => node.props?.role === 'radiogroup')]);
    const lively = find('[data-focus="mode:lively"]');
    lively.focus();
    press(lively, key);
    assert.ok(modes.now().chosen);
  }
});

test('one countdown follows the page and stops on hiding, leaving and expiry', t => {
  const timers = new Map(), state = { mode: 'wild', back: 'lively', chosen: true, until: 1800000 };
  let now = 0, visible = true;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'setTimeout', (fn, delay) => { const timer = {}; timers.set(timer, delay); return timer; });
  t.mock.method(globalThis, 'clearTimeout', timer => timers.delete(timer));
  const { all, place, does } = page({ now: () => state });
  does.pageVisible = () => visible;
  does.redraw = () => {};
  assert.ok(texts(all()).includes('Back to Lively in 30 min'));
  now = 1000;
  all();
  assert.deepEqual([...timers.values()], [59000]);
  visible = false;
  all();
  assert.equal(timers.size, 0);
  visible = true;
  now = 60000;
  assert.ok(texts(all()).includes('Back to Lively in 29 min'));
  place.end();
  assert.equal(timers.size, 0);
  now = 1800000;
  assert.ok(!texts(all()).some(word => word.startsWith('Back to')));
  assert.ok(focuses(all()).includes('stay'));
  assert.equal(timers.size, 0);
});

const { countdown } = await import('../ui/menu/modes.js');
test('the countdown changes on minute boundaries and goes away at the deadline', () => {
  for (const [seconds, minutes, wait] of [[1800, 30, 60], [1799, 30, 59], [60, 1, 60], [1, 1, 1], [0], [-1]]) {
    assert.deepEqual(countdown(2000000, () => 2000000 - seconds * 1000), minutes ? { minutes, wait: wait * 1000 } : null);
  }
});
const button = (tree, focus) => nodes(tree).find(node => node.props?.['data-focus'] === focus).props;
test('only reduced motion begins without a marked mode, and either can choose Lively', () => {
  for (const reduced of [true, false]) {
    const { modes } = setup(false), { all } = page(modes, reduced);
    assert.equal(texts(all()).includes('Choose a mode to let them move.'), reduced);
    assert.equal(button(all(), 'mode:lively')['aria-checked'], String(!reduced));
    assert.ok(!focuses(all()).some(key => ['letMove', 'level', 'together'].includes(key)));
    button(all(), 'mode:lively').onclick();
    assert.equal(modes.now().chosen, true);
    assert.equal(button(all(), 'mode:lively')['aria-checked'], 'true');
  }
});


test('the rows and words without modes stay as they were', () => {
  const { all, one, does, place, saved } = page(null);
  const nobody = ['Nobody on screen can', 'Nobody on screen can'];
  assert.deepEqual(focuses(all()), ['size', 'letMove', 'level', 'together', ...['parties', 'fights', 'bugs', 'evil', 'pointer'].flatMap(id => ['show:' + id, 'event:' + id])]);
  assert.deepEqual(texts(all()), ['Everyone', 'General', 'Size', 'Let them move', 'Your device asks for less motion', 'Activity', 'Still',
    'Getting together', 'Parties, games and visits', 'Normal', 'Events', 'Parties', 'They dance together', ...nobody,
    'Fights', 'Two fight for fun', ...nobody, 'Bugs', 'They turn up and get beaten', ...nobody, 'Evil', 'One chases the others', ...nobody,
    'Pointer play', 'They play when the pointer rests', ...nobody]);
  assert.deepEqual(focuses(one()), ['level']);
  assert.deepEqual(texts(one()), ['Activity', 'Same as everyone (Still)']);
  does.pop = () => {};
  for (const [focus, tree, choice] of [['level', all, 'normal'], ['together', all, 'often'], ['level', one, 'still']]) {
    place.pop = focus;
    tree();
    does.menu.children.find(node => node.props.key === choice).props.onclick();
  }
  assert.deepEqual(saved, [{ activity: 'normal' }, { gatherings: 'often' }, { activity: 'still' }]);
});

test('Wild starts again on Undo, Redo and turning Stay back off', async () => {
  const { modes, history } = setup();
  modes.set('wild');
  await history.undo();
  assert.equal(modes.now().mode, 'lively');
  await history.redo();
  assert.equal(modes.now().until, 2);
  modes.stay(true);
  await history.undo();
  assert.equal(modes.now().until, 3);
  modes.set('ambient');
  await history.undo();
  assert.deepEqual(modes.now(), { mode: 'wild', back: 'ambient', chosen: true, until: 4 });
});

test('expiry retires a step that expects Wild on either side', async () => {
  for (const redo of [false, true]) {
    const { modes, history, expire } = setup();
    modes.set('wild');
    if (redo) { await setImmediate(); modes.set('ambient'); await history.undo(); }
    await expire();
    assert.equal(await (redo ? history.redo() : history.undo()), null);
    assert.equal(modes.now().mode, redo ? 'ambient' : 'lively');
  }
});

// The app answers after the click. Its event can reach the menu before the answer.
const { live } = await import('./lib/live.mjs');
const { createStore } = await import('../desktop/app/store.js');
const { createModes } = await import('../desktop/app/modes.js');
const settle = async () => { for (let i = 0; i < 30; i++) await setImmediate(); };

async function open(t, { kept = {}, options = {}, refuse = () => false } = {}) {
  const halfHour = 30 * 60000;
  let state = { mode: 'lively', until: null, back: null, chosen: !!kept.mode, rev: 0, ...JSON.parse(kept.mode ?? '{}') };
  function change(mode) {
    state = { until: null, back: null, ...mode, chosen: true, rev: state.rev + 1 };
    modes.hear(state);
    return state;
  }
  function select(mode) {
    if (mode !== 'wild') return change({ mode });
    return state.mode === 'wild' ? state : change({ mode, until: Date.now() + halfHour, back: state.mode });
  }
  async function invoke(command, { mode, on }) {
    await setImmediate();
    if (refuse(mode)) throw new Error('refused');
    if (command === 'set_mode') return select(mode);
    if (command !== 'stay_in_wild' || state.mode !== 'wild') throw new Error('only Wild can stay');
    return change({ mode: 'wild', back: state.back, until: on ? null : Date.now() + halfHour });
  }
  const store = createStore({ values: {}, report() {}, async send(key, value) {
    await setImmediate();
    if (refuse(value)) throw new Error('refused');
  } });
  const world = await live(['bit', 'clawd', 'tux'], {
    alive: true, storage: store.storage, weather: () => import('../engine/weather/index.js'),
    options: { mode: state.mode, modeChosen: state.chosen, snowByMode: true, looks: store.looks(), ...options },
  });
  t.after(() => world.close());
  const { runtime } = world;
  store.bind(runtime);
  const modes = createModes({ mode: state, store, runtime, invoke, report() {} });
  const history = createHistory({ confirm: store.confirm }), said = [];
  const { does, all } = page(null);
  const around = { onScreen: me => ({ on: runtime.inspect.cast.includes(me), waits: false }), notices: () => [] };
  const redraw = () => queueMicrotask(() => history.observe());
  Object.assign(does, { runtime, around, redraw, pageVisible: () => false, onScreen: () => runtime.getOptions().companions,
    ...createChanges({ runtime, around, history, say: text => said.push(text), redraw }) });
  does.has.snow = true;
  does.modes = menuModes(modes.calls, does);
  does.modes.on(redraw);
  runtime.on('change', redraw);
  const on = focus => button(all(), focus);
  const line = name => texts(nodes(all()).find(node => node.props?.['data-line'] === name)).join(' ');
  await settle();
  return { modes, does, said, on, line, isOn: focus => on(focus)['aria-checked'] === 'true',
    async press(focus) { on(focus).onclick({ stopPropagation() {} }); await settle(); },
    async undo() { await does.undo(); await settle(); },
    async redo() { await does.redo(); await settle(); },
    async outside(mode) { select(mode); await settle(); },
  };
}

const mode = m => m.modes.calls.now().mode;
const start = to => ({ kept: { mode: JSON.stringify({ mode: to }) } });
test('two clicks before the first answer: Undo goes back one step, not two', async t => {
  const m = await open(t, start('ambient'));
  m.does.modes.set('relaxed'); m.does.modes.set('lively'); await settle();
  assert.equal(mode(m), 'lively');
  await m.undo(); assert.equal(mode(m), 'relaxed');
  await m.undo(); assert.equal(mode(m), 'ambient');
});
test('there and back before the first answer: the last click counts', async t => {
  const m = await open(t, start('ambient'));
  m.does.modes.set('relaxed'); m.does.modes.set('ambient'); await settle();
  assert.equal(mode(m), 'ambient');
});
test('the arrow keys, right and left again', async t => {
  const m = await open(t, start('ambient'));
  m.on('mode:relaxed').onclick(); m.on('mode:ambient').onclick(); await settle();
  assert.equal(mode(m), 'ambient');
});
test('each quick choice of a companion mode has its own Undo, even before the answers', async t => {
  const m = await open(t);
  const own = () => m.does.modes.of('bit');
  m.does.modes.setOf('bit', 'relaxed');
  m.does.modes.setOf('bit', 'still');
  m.does.modes.setOf('bit', null);
  await m.undo(); assert.equal(own(), 'still');
  await m.undo(); assert.equal(own(), 'relaxed');
  await m.undo(); assert.equal(own(), null);
  await m.redo(); assert.equal(own(), 'relaxed');
});

test('a refused choice between two others is reported and skipped by Undo', async t => {
  const m = await open(t, { ...start('ambient'), refuse: value => value === 'lively' });
  for (const own of [false, true]) {
    const pick = mode => own ? m.does.modes.setOf('bit', mode) : m.does.modes.set(mode);
    const current = () => own ? m.does.modes.of('bit') : mode(m);
    pick('relaxed'); pick('lively'); pick('ambient');
    await settle();
    assert.equal(current(), 'ambient');
    assert.equal(m.said.at(-1), 'That didn’t work. Try again.');
    await m.undo(); assert.equal(current(), 'relaxed');
    await m.undo(); assert.equal(current(), own ? null : 'ambient');
  }
});

test('only the first of two quick choices lets them move without an Undo', async t => {
  const m = await open(t);
  m.does.modes.set('ambient'); m.does.modes.set('relaxed');
  await m.undo(); assert.equal(mode(m), 'ambient');
  await m.undo(); assert.equal(mode(m), 'ambient');
});

test('a refused last choice leaves the last accepted one on screen and on the companion', async t => {
  const m = await open(t, { ...start('ambient'), refuse: value => value === 'lively' });
  m.does.modes.set('relaxed'); m.does.modes.set('lively');
  m.does.modes.setOf('bit', 'still'); m.does.modes.setOf('bit', 'lively');
  await settle();
  assert.equal(mode(m), 'relaxed');
  assert.equal(m.does.modes.of('bit'), 'still');
  assert.deepEqual(m.said, Array(2).fill('That didn’t work. Try again.'));
  await m.undo(); assert.equal(m.does.modes.of('bit'), null);
  await m.undo(); assert.equal(mode(m), 'ambient');
});

test('the marked companion mode can be picked again while another choice waits', async t => {
  const m = await open(t);
  const { does, one, place } = page(m.does.modes);
  does.pop = name => { place.pop = name; };
  function pick(mode) {
    place.pop = 'mode';
    one();
    does.menu.children.find(node => node.props.key === mode).props.onclick();
  }
  pick('relaxed'); pick('still'); pick('relaxed');
  await settle(); assert.equal(does.modes.of('bit'), 'relaxed');
  await m.undo(); assert.equal(does.modes.of('bit'), 'still');
});

test('Undo twice, Redo twice: Stay in Wild is on again', async t => {
  const m = await open(t, start('lively'));
  await m.press('mode:wild'); await m.press('stay');
  await m.undo(); await m.undo(); assert.equal(mode(m), 'lively');
  await m.redo(); assert.equal(mode(m), 'wild');
  await m.redo(); assert.equal(m.modes.calls.now().until, null);
});

test('a fresh Wild from the menu bar does not bring back a waiting Stay', async t => {
  const m = await open(t, start('lively'));
  await m.press('mode:wild'); await m.press('stay');
  await m.undo(); await m.undo();
  await m.outside('wild');
  await m.redo();
  assert.equal(mode(m), 'wild');
  assert.ok(m.modes.calls.now().until > 0);
});

test('a new Wild after expiry does not pick up an old Undo of Stay off', async t => {
  const m = await open(t, start('lively'));
  await m.press('mode:wild'); await m.press('stay'); await m.press('stay');
  await m.outside('lively'); await m.outside('wild');
  await m.undo();
  assert.equal(mode(m), 'wild');
  assert.ok(m.modes.calls.now().until > 0);
});

test('less motion, nobody has chosen: no row says a mode that is marked nowhere', async t => {
  const m = await open(t, { options: { reducedMotion: true } });
  assert.match(m.line('choose'), /Choose a mode/);
  assert.equal(['ambient', 'relaxed', 'lively', 'wild'].some(one => m.isOn('mode:' + one)), false);
  assert.doesNotMatch(m.line('evil'), /Not in/);
});

test('less motion allows the row to name Lively once it is chosen', async t => {
  const m = await open(t, { options: { reducedMotion: true } });
  await m.press('mode:lively');
  assert.ok(m.isOn('mode:lively'));
  assert.match(m.line('evil'), /Not in Lively/);
});
